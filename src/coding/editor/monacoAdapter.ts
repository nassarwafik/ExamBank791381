import type { EditorEngine, EditorEngineCreateOptions, EditorEngineHandle } from "./editorEngine";
import type { Completer, CompletionKind } from "./completion";
import { MONACO_ENGINE_KIND } from "./editorEngine";
import { EDITOR_LINE_MARKS_OPTIONS, EDITOR_STUDIO_COMPLETION_OFF, EDITOR_STUDIO_COMPLETION_ON, SMARTASSESS_EDITOR_THEME, SMARTASSESS_EDITOR_THEME_DARK, editorCreateOptions, editorPreferenceOptions } from "./editorOptions";
import { isDarkScheme } from "../../ui/themeColor";
import { markEnd } from "../compilerMessages";

// Phase 17F-C1 — the Monaco ADAPTER: turns the Monaco API into the small EditorEngine handle that CodingEditor drives. It is a
// factory over a structural `MonacoLike` type so the unit tests prove it against a fake API (no worker, no layout); the engine
// module (monacoEngine.ts) is the only place the real `monaco-editor` is imported and instantiates this factory once.
//
// Contract: SmartAssess is the authority. Every user edit is offered through `accept(fullText)`; a refused edit (UTF-8 byte limit)
// is reverted to the last accepted text with the caret back at the edit point. A controlled `setValue` (draft restore, starter
// reset) replaces the model silently and is never echoed back. Nothing is persisted, executed, completed or sent anywhere.
//
// Review Fix 1: create() never leaks. Every Monaco allocation (model, editor, listeners, observer) is tracked; a failure anywhere
// during creation releases all of it and RETHROWS, so CodingEditor falls back to the native editor. Programming errors are never
// hidden here. The input also carries the browser-level anti-assist attributes of the native textarea and keeps them.

type Position = { lineNumber: number; column: number };
type Disposable = { dispose(): void };
type ContentChange = { rangeOffset: number; rangeLength: number; text: string };
export type MonacoModelLike = { getValue(): string; setValue(value: string): void; setEOL(eol: number): void; getPositionAt(offset: number): Position; getOffsetAt(position: Position): number; getLanguageId(): string; dispose(): void;
  getWordUntilPosition?(position: Position): { word: string; startColumn: number; endColumn: number } };   // L4 — the studio's completion only
export type MonacoEditorLike = {
  updateOptions(options: Record<string, unknown>): void;
  getModel(): MonacoModelLike | null;
  onDidChangeModelContent(listener: (e: { changes: ContentChange[] }) => void): Disposable;
  onKeyDown(listener: (e: { keyCode: number }) => void): Disposable;
  onDidBlurEditorWidget(listener: () => void): Disposable;
  focus(): void;
  hasTextFocus(): boolean;
  setPosition(position: Position): void;
  getPosition(): Position | null;
  revealPositionInCenterIfOutsideViewport(position: Position): void;
  layout(): void;
  dispose(): void;
  // CE3 — used only by the course book's C# editor (onRun / onToggleLine); optional so every other use and test fake stays valid
  addAction?(action: { id: string; label: string; keybindings: number[]; run: () => void }): Disposable;
  onMouseDown?(listener: (e: { target: { type: number; position: Position | null } }) => void): Disposable;
  createDecorationsCollection?(): { set(decorations: { range: { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number }; options: Record<string, unknown> }[]): void; clear(): void };
  revealLineInCenterIfOutsideViewport?(line: number): void;
  onDidChangeCursorPosition?(listener: (e: { position: Position }) => void): Disposable;   // CE11 — the C# studio's status bar only
};
export type MonacoLike = {
  editor: {
    defineTheme(name: string, data: unknown): void;
    setTheme?(name: string): void;
    createModel(value: string, language?: string): MonacoModelLike;
    setModelLanguage(model: MonacoModelLike, languageId: string): void;
    create(host: HTMLElement, options: Record<string, unknown>): MonacoEditorLike;
    EndOfLineSequence?: { LF: number };
    MouseTargetType?: { GUTTER_GLYPH_MARGIN: number; GUTTER_LINE_NUMBERS: number };
  };
  KeyCode: { Escape: number; Tab: number; Enter?: number; F9?: number };
  KeyMod?: { CtrlCmd: number; Shift: number };
  /** L4 — used only by the C# studio's engine (created with `completion`); an exam's engine never touches it. */
  languages?: {
    registerCompletionItemProvider(language: string, provider: CompletionProviderLike): Disposable;
    CompletionItemKind: Record<string, number>;
  };
};
type CompletionProviderLike = {
  triggerCharacters: string[];
  provideCompletionItems(model: MonacoModelLike, position: Position): Promise<{ suggestions: Record<string, unknown>[] }>;
};
/** L4 — a name's kind as Monaco's list shows it (its icon). */
const MONACO_KIND: Readonly<Record<CompletionKind, string>> = Object.freeze({ local: "Variable", parameter: "Variable", field: "Field", constant: "Constant", enumMember: "EnumMember",
  property: "Property", event: "Event", method: "Method", typeParameter: "TypeParameter", class: "Class", struct: "Struct", interface: "Interface", enum: "Enum", delegate: "Function",
  namespace: "Module", other: "Text" });
let editors = 0;   // CE3: each editor's actions get their own ids

const INPUT_SELECTOR = "textarea.inputarea, .native-edit-context";
/** Review Fix 1 (RF2) — the browser-level anti-assist contract of the native textarea, enforced on Monaco's own input too and
 *  restored whenever Monaco rewrites it. IME / composition, keyboard entry, copy and paste are untouched. */
export const INPUT_ANTI_ASSIST_ATTRIBUTES: readonly (readonly [string, string])[] = Object.freeze([
  ["aria-autocomplete", "none"], ["autocomplete", "off"], ["autocorrect", "off"], ["autocapitalize", "off"], ["spellcheck", "false"]
]);

/** UX-R18c — the editor's theme follows the ground it sits on: dark where the host's computed color-scheme is dark (the dark theme),
 *  light everywhere else (the light theme, the exam paper's light island, environments without computed styles). */
export function editorThemeFor(host: Element): string {
  return isDarkScheme(host) ? SMARTASSESS_EDITOR_THEME_DARK.name : SMARTASSESS_EDITOR_THEME.name;
}

/** `completion` — L4 (docs/enterprise-csharp-lab-live-plan.md §3): ONLY the C# studio's engine (monacoStudioEngine.ts, which also
 *  loads Monaco's suggest contribution) is made with it; its editors then take a completer (setCompleter). The exam's engine
 *  (monacoEngine.ts) is made without it: no provider is ever registered, no editor has setCompleter. */
export function createMonacoEngine(monaco: MonacoLike, opts: { completion?: boolean } = {}): EditorEngine {
  let themed = false, themedDark = false;
  // L4: one provider for C#, registered the first time a studio editor is given a completer; it answers ONLY for the models of the
  // editors that hold one now (any other model on the page — another editor, an exam's — gets nothing).
  const completers = new Map<MonacoModelLike, Completer>();
  let provider: Disposable | null = null;
  const ensureProvider = () => {
    if (provider || !monaco.languages) return;
    const languages = monaco.languages;
    provider = languages.registerCompletionItemProvider("csharp", {
      triggerCharacters: ["."],
      async provideCompletionItems(model, position) {
        const complete = completers.get(model);
        if (!complete) return { suggestions: [] };
        let entries: Awaited<ReturnType<Completer>> = null;
        try { entries = await complete(position.lineNumber, position.column, model.getValue()); } catch { entries = null; }
        if (!entries || completers.get(model) !== complete) return { suggestions: [] };
        const word = model.getWordUntilPosition?.(position) ?? { word: "", startColumn: position.column, endColumn: position.column };
        const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
        return { suggestions: entries.map(e => ({ label: e.label, kind: languages.CompletionItemKind[MONACO_KIND[e.kind]] ?? languages.CompletionItemKind.Text, detail: e.detail, insertText: e.label, range })) };
      },
    });
  };
  const ensureTheme = () => { if (!themed) { monaco.editor.defineTheme(SMARTASSESS_EDITOR_THEME.name, SMARTASSESS_EDITOR_THEME.data); themed = true; } };
  // UX-R18c — the dark theme is registered only the first time an editor sits on a dark ground (so the light path is unchanged).
  const themeFor = (host: HTMLElement) => {
    const name = editorThemeFor(host);
    if (name === SMARTASSESS_EDITOR_THEME_DARK.name && !themedDark) { monaco.editor.defineTheme(SMARTASSESS_EDITOR_THEME_DARK.name, SMARTASSESS_EDITOR_THEME_DARK.data); themedDark = true; }
    return name;
  };

  return {
    kind: MONACO_ENGINE_KIND,
    create(host: HTMLElement, o: EditorEngineCreateOptions): EditorEngineHandle {
      ensureTheme();
      const model = monaco.editor.createModel(o.value, o.languageMode);
      // Everything allocated after the model is tracked here so that a failure anywhere in build() releases it all before rethrowing.
      let editor: MonacoEditorLike | undefined, observer: MutationObserver | null = null, released = false;
      const subscriptions: Disposable[] = [];
      // Review Fix 2: cleanup is BEST-EFFORT and complete — every tracked resource is attempted even when an earlier step throws,
      // so one misbehaving Monaco dispose() can neither leak the rest nor crash the exam page on unmount. Cleanup errors are
      // reported once, locally; during a create() failure the ORIGINAL setup error is the one rethrown. Idempotent.
      const release = () => {
        if (released) return;
        released = true;
        const failures: unknown[] = [];
        const attempt = (step: () => void) => { try { step(); } catch (error) { failures.push(error); } };
        for (const s of subscriptions.splice(0)) attempt(() => s.dispose());
        attempt(() => observer?.disconnect());
        observer = null;
        attempt(() => editor?.dispose());
        editor = undefined;
        attempt(() => model.dispose());
        attempt(() => host.replaceChildren());
        if (failures.length) console.error("[CodingEditor] releasing the editor engine reported " + failures.length + " error(s); every resource was still released best-effort.", ...failures);
      };
      try {
        return build();
      } catch (error) {
        release();
        throw error;
      }

      function build(): EditorEngineHandle {
        model.setEOL(monaco.editor.EndOfLineSequence?.LF ?? 0);                   // LF, exactly like the textarea it replaces
        const theme = themeFor(host);
        const created = monaco.editor.create(host, { ...editorCreateOptions({ value: o.value, languageMode: o.languageMode, label: o.label, readOnly: o.readOnly, indentUnit: o.indentUnit }), ...(theme === SMARTASSESS_EDITOR_THEME.name && !themedDark ? {} : { theme }), model });   // CE9: once dark was used on this page, light is said too (the theme is global)
        editor = created;
        // UX-R18c — the switch flips <html data-theme> on a live page: the editor follows (Monaco's theme is global to the page).
        if (typeof MutationObserver === "function" && typeof document !== "undefined" && monaco.editor.setTheme) {
          const themeObserver = new MutationObserver(() => monaco.editor.setTheme?.(themeFor(host)));
          themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
          // CE9 — the C# studio's own light / dark switch (data-ide-theme on the studio, which sets its color-scheme): followed the same way
          const studio = typeof host.closest === "function" ? host.closest("[data-ide-theme]") : null;
          if (studio) themeObserver.observe(studio, { attributes: true, attributeFilter: ["data-ide-theme"] });
          subscriptions.push({ dispose: () => themeObserver.disconnect() });
        }
        let accepted = model.getValue(), applying = false, armed = false, invalid = false, disposed = false;

        // Our attributes on Monaco's input: the anti-assist contract (no autocomplete announced or offered by the browser — there
        // is none), the on-screen hint describes the editor and the byte-limit refusal flags it invalid. Monaco rewrites some of
        // these on option changes / focus, so they are re-applied after every option update and restored by a MutationObserver.
        const input = () => host.querySelector<HTMLElement>(INPUT_SELECTOR);
        let completing = false;   // L4: while the studio's completion is on, Monaco announces its own list (aria-autocomplete is its)
        const harden = () => {
          const el = input();
          if (!el) return;
          for (const [name, expected] of INPUT_ANTI_ASSIST_ATTRIBUTES) if (!(completing && name === "aria-autocomplete") && el.getAttribute(name) !== expected) el.setAttribute(name, expected);
          if (el.getAttribute("aria-describedby") !== o.describedBy) el.setAttribute("aria-describedby", o.describedBy);
          if (invalid) { if (el.getAttribute("aria-invalid") !== "true") el.setAttribute("aria-invalid", "true"); }
          else if (el.hasAttribute("aria-invalid")) el.removeAttribute("aria-invalid");
        };
        harden();
        observer = typeof MutationObserver === "function" ? new MutationObserver(harden) : null;
        const observed = input();
        if (observer && observed) observer.observe(observed, { attributes: true, attributeFilter: [...INPUT_ANTI_ASSIST_ATTRIBUTES.map(([name]) => name), "aria-describedby", "aria-invalid"] });
        const update = (options: Record<string, unknown>) => { created.updateOptions(options); harden(); };
        const disarm = () => { armed = false; update({ tabFocusMode: false }); };

        // Review Fix 2: each registration is tracked IMMEDIATELY after it succeeds (one push per listener). A single
        // multi-argument push would evaluate every registration before storing any, so a throw in the second registration
        // would leave the first listener alive and untracked.
        subscriptions.push(created.onDidChangeModelContent(e => {
            if (applying || disposed) return;
            const next = model.getValue();
            if (o.accept(next)) { accepted = next; return; }
            // Refused: revert to the last accepted text, caret back at the edit point. Deferred — a model is never edited inside
            // its own change event — and guarded so the revert can never re-enter accept().
            const at = e.changes.length ? Math.min(...e.changes.map(c => c.rangeOffset)) : 0;
            queueMicrotask(() => {
              if (disposed) return;
              applying = true;
              try {
                model.setValue(accepted);
                const position = model.getPositionAt(Math.min(at, accepted.length));
                created.setPosition(position);
                created.revealPositionInCenterIfOutsideViewport(position);
              } finally { applying = false; }
            });
          }));
        // Esc arms tab-focus mode (Monaco's own escape hatch, also on Ctrl+M): the NEXT Tab moves browser focus instead of
        // indenting; any other key or leaving the editor disarms it so Tab indents again.
        subscriptions.push(created.onKeyDown(e => {
          if (e.keyCode === monaco.KeyCode.Escape) { armed = true; update({ tabFocusMode: true }); }
          else if (e.keyCode !== monaco.KeyCode.Tab && armed) disarm();
        }));
        subscriptions.push(created.onDidBlurEditorWidget(() => { if (armed) disarm(); }));

        // CE3 (docs/enterprise-csharp-editor-review-ce.md §12) — the course book's C# editor only (an exam passes neither): its own
        // keys as this editor's actions (ids of their own, never in a menu), the breakpoint margin, a click on it or on a line number.
        const mine = "smartassess.ce3." + (++editors) + ".";
        const keys = monaco.KeyMod, code = monaco.KeyCode;
        if (o.onRun && created.addAction && keys && code.Enter !== undefined) {
          const onRun = o.onRun;
          subscriptions.push(created.addAction({ id: mine + "run", label: "تشغيل", keybindings: [keys.CtrlCmd | code.Enter], run: () => onRun("run") }));
          subscriptions.push(created.addAction({ id: mine + "trace", label: "تشغيل مرئي", keybindings: [keys.CtrlCmd | keys.Shift | code.Enter], run: () => onRun("trace") }));
        }
        type Marks = ReturnType<NonNullable<MonacoEditorLike["createDecorationsCollection"]>>;
        let marks: Marks | null = null;
        let errorMarks: Marks | null = null;   // CE2
        if (o.onToggleLine) {
          const toggle = o.onToggleLine;
          update({ ...EDITOR_LINE_MARKS_OPTIONS });
          const gutter = monaco.editor.MouseTargetType ?? { GUTTER_GLYPH_MARGIN: 2, GUTTER_LINE_NUMBERS: 3 };
          if (created.onMouseDown) subscriptions.push(created.onMouseDown(e => {
            if ((e.target.type === gutter.GUTTER_GLYPH_MARGIN || e.target.type === gutter.GUTTER_LINE_NUMBERS) && e.target.position) toggle(e.target.position.lineNumber);
          }));
          if (created.addAction && code.F9 !== undefined) subscriptions.push(created.addAction({ id: mine + "breakpoint", label: "نقطة توقّف", keybindings: [code.F9], run: () => toggle(created.getPosition()?.lineNumber ?? 1) }));
          marks = created.createDecorationsCollection?.() ?? null;
        }

        if (o.onCursor && created.onDidChangeCursorPosition) {   // CE11
          const said = o.onCursor;
          subscriptions.push(created.onDidChangeCursorPosition(e => said(e.position.lineNumber, e.position.column)));
        }

        return {
          getValue: () => model.getValue(),
          setValue(next) {
            if (next === model.getValue()) return;                                  // no churn: the undo stack survives equal renders
            applying = true;
            try { model.setValue(next); } finally { applying = false; }
            accepted = model.getValue();
          },
          setLanguage(mode) { if (model.getLanguageId() !== mode) monaco.editor.setModelLanguage(model, mode); },
          setReadOnly(readOnly) { update({ readOnly, domReadOnly: readOnly }); },
          setLabel(label) { update({ ariaLabel: label }); },
          setInvalid(flag) { invalid = flag; harden(); },
          focus() { created.focus(); },
          hasFocus: () => created.hasTextFocus(),
          setCursorOffset(offset) { const position = model.getPositionAt(Math.max(0, Math.min(offset, model.getValue().length))); created.setPosition(position); created.revealPositionInCenterIfOutsideViewport(position); },
          getCursorOffset() { const p = created.getPosition(); return p ? model.getOffsetAt(p) : 0; },
          layout() { created.layout(); },
          // Phase 18B — presentation only (font size / line height, wrap, minimap, line numbers): never the model, never accept().
          setPreferences(preferences) { if (!disposed) update(editorPreferenceOptions(preferences)); },
          // CE2 — the compiler's errors after a run (the book's editor only): a wavy line under the word at each one, the line number
          // red. Their own collection, made the first time (an exam's editor never calls this, so never has one).
          setErrors(errors) {
            if (disposed) return;
            if (!errorMarks) { if (!errors.length) return; errorMarks = created.createDecorationsCollection?.() ?? null; if (!errorMarks) return; }
            const lines = model.getValue().split("\n");
            errorMarks.set(errors.filter(e => e.line >= 1 && e.line <= lines.length).map(e => {
              const { start, end } = markEnd(lines[e.line - 1], e.column);
              return { range: { startLineNumber: e.line, startColumn: start, endLineNumber: e.line, endColumn: end }, options: { inlineClassName: "cx-error-mark", lineNumberClassName: "cx-error-line", stickiness: 1 } };
            }));
          },
          // CE3 — a dot in the margin for each breakpoint; the player's line lit across the whole line, and brought into sight
          setLineMarks(breakpoints, current) {
            if (disposed || !marks) return;
            const last = model.getValue().split("\n").length, at = (line: number) => ({ startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 });
            const lines = breakpoints.filter(l => l >= 1 && l <= last);
            const now = current !== null && current >= 1 && current <= last ? current : null;
            marks.set([
              ...lines.map(l => ({ range: at(l), options: { glyphMarginClassName: "cx-breakpoint", stickiness: 1 } })),
              ...(now !== null ? [{ range: at(now), options: { isWholeLine: true, className: "cx-trace-line", linesDecorationsClassName: "cx-trace-pc" } }] : []),
            ]);
            if (now !== null) created.revealLineInCenterIfOutsideViewport?.(now);
          },
          // L4 — the C# studio's engine only: the names offered after «.» and on Ctrl+Space (null: none, the exam's values back)
          ...(opts.completion ? {
            setCompleter(completer: Completer | null) {
              if (disposed) return;
              if (completer) { ensureProvider(); completers.set(model, completer); completing = true; update({ ...EDITOR_STUDIO_COMPLETION_ON }); }
              else { completers.delete(model); completing = false; update({ ...EDITOR_STUDIO_COMPLETION_OFF }); }
            },
          } : {}),
          dispose() {
            if (disposed) return;
            disposed = true;
            completers.delete(model);
            release();
          }
        };
      }
    }
  };
}

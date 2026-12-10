// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createMonacoEngine, type MonacoLike, type MonacoModelLike } from "./monacoAdapter";
import type { EditorEngineCreateOptions } from "./editorEngine";
import { EDITOR_ASSISTANCE_OFF, EDITOR_STUDIO_COMPLETION_OFF, EDITOR_STUDIO_COMPLETION_ON } from "./editorOptions";
import type { Completer } from "./completion";

// L4 (docs/enterprise-csharp-lab-live-plan.md §3) — the Monaco adapter's completion: ONLY an engine made with `completion` (the C#
// studio's) offers setCompleter; one provider, registered once, answering only for the models of editors holding a completer.

type Provider = { triggerCharacters: string[]; provideCompletionItems(model: MonacoModelLike, p: { lineNumber: number; column: number }): Promise<{ suggestions: Record<string, unknown>[] }> };
function fake() {
  const none = { dispose() {} };
  const models: MonacoModelLike[] = [];
  const updates: Record<string, unknown>[] = [];
  const providers: Provider[] = [];
  const register = vi.fn((_lang: string, p: Provider) => { providers.push(p); return none; });
  const monaco: MonacoLike = {
    editor: {
      defineTheme() {},
      createModel: (value: string) => {
        const m = { getValue: () => value, setValue() {}, setEOL() {}, getPositionAt: () => ({ lineNumber: 1, column: 1 }), getOffsetAt: () => 0, getLanguageId: () => "csharp", dispose() {},
          getWordUntilPosition: (p: { column: number }) => ({ word: "Wr", startColumn: p.column - 2, endColumn: p.column }) };
        models.push(m);
        return m;
      },
      setModelLanguage() {},
      create: () => {
        const model = models[models.length - 1];
        return { updateOptions: (o: Record<string, unknown>) => { updates.push(o); }, getModel: () => model, onDidChangeModelContent: () => none, onKeyDown: () => none,
          onDidBlurEditorWidget: () => none, focus() {}, hasTextFocus: () => false, setPosition() {}, getPosition: () => null, revealPositionInCenterIfOutsideViewport() {}, layout() {}, dispose() {} };
      },
    },
    KeyCode: { Escape: 9, Tab: 2 },
    languages: { registerCompletionItemProvider: register, CompletionItemKind: { Text: 18, Method: 0, Field: 3, Variable: 4, Class: 5, Property: 9 } },
  } as unknown as MonacoLike;
  return { monaco, models, updates, providers, register };
}
const opts = (value = "x"): EditorEngineCreateOptions => ({ value, languageMode: "csharp", label: "كود C#", readOnly: false, describedBy: "h", indentUnit: "    ", accept: () => true });
const ask = (p: Provider, m: MonacoModelLike, lineNumber = 3, column = 9) => p.provideCompletionItems(m, { lineNumber, column });

describe("L4 — the adapter's completion is the studio's only", () => {
  it("PIN: an engine made without `completion` (the exam's) has no setCompleter and registers no provider", () => {
    const f = fake();
    const h = createMonacoEngine(f.monaco).create(document.createElement("div"), opts());
    expect(h.setCompleter).toBeUndefined();
    expect(f.register).not.toHaveBeenCalled();
  });
  it("the studio's engine registers ONE C# provider (trigger «.») the first time a completer is given, and turns the list on", () => {
    const f = fake();
    const engine = createMonacoEngine(f.monaco, { completion: true });
    const a = engine.create(document.createElement("div"), opts("a")), b = engine.create(document.createElement("div"), opts("b"));
    expect(f.register).not.toHaveBeenCalled();
    a.setCompleter!(async () => []);
    b.setCompleter!(async () => []);
    expect(f.register).toHaveBeenCalledTimes(1);
    expect(f.register.mock.calls[0][0]).toBe("csharp");
    expect(f.providers[0].triggerCharacters).toEqual(["."]);
    expect(f.updates).toContainEqual(EDITOR_STUDIO_COMPLETION_ON);
  });
  it("answers only the models holding a completer, with the compiler's names, kinds and the word's range; null turns it off with the exam's values", async () => {
    const f = fake();
    const engine = createMonacoEngine(f.monaco, { completion: true });
    const a = engine.create(document.createElement("div"), opts("class P {}")), b = engine.create(document.createElement("div"), opts("other"));
    void b;
    const complete: Completer = vi.fn(async () => [{ label: "WriteLine", kind: "method" as const, detail: "void Console.WriteLine() (+17 overloads)" }, { label: "Name", kind: "field" as const, detail: "string" }]);
    a.setCompleter!(complete);
    const [ma, mb] = f.models;
    const got = await ask(f.providers[0], ma);
    expect(complete).toHaveBeenCalledWith(3, 9, "class P {}");
    expect(got.suggestions).toEqual([
      { label: "WriteLine", kind: 0, detail: "void Console.WriteLine() (+17 overloads)", insertText: "WriteLine", range: { startLineNumber: 3, endLineNumber: 3, startColumn: 7, endColumn: 9 } },
      { label: "Name", kind: 3, detail: "string", insertText: "Name", range: { startLineNumber: 3, endLineNumber: 3, startColumn: 7, endColumn: 9 } },
    ]);
    expect((await ask(f.providers[0], mb)).suggestions).toEqual([]);
    a.setCompleter!(null);
    expect(f.updates[f.updates.length - 1]).toEqual(EDITOR_STUDIO_COMPLETION_OFF);
    expect((await ask(f.providers[0], ma)).suggestions).toEqual([]);
  });
  it("a failed or null answer, or a completer replaced meanwhile, offers nothing; a disposed editor's model is forgotten", async () => {
    const f = fake();
    const engine = createMonacoEngine(f.monaco, { completion: true });
    const a = engine.create(document.createElement("div"), opts());
    const [m] = f.models;
    a.setCompleter!(async () => { throw new Error("lab"); });
    expect((await ask(f.providers[0], m)).suggestions).toEqual([]);
    a.setCompleter!(async () => null);
    expect((await ask(f.providers[0], m)).suggestions).toEqual([]);
    let release!: () => void;
    a.setCompleter!(() => new Promise(r => { release = () => r([{ label: "Old", kind: "local", detail: "" }]); }));
    const pending = ask(f.providers[0], m);
    a.setCompleter!(async () => []);
    release();
    expect((await pending).suggestions).toEqual([]);
    a.setCompleter!(async () => [{ label: "x", kind: "local", detail: "" }]);
    a.dispose();
    expect((await ask(f.providers[0], m)).suggestions).toEqual([]);
  });
  it("OFF is exactly the exam's assistance-off values for the same keys", () => {
    expect(Object.keys(EDITOR_STUDIO_COMPLETION_OFF).sort()).toEqual(Object.keys(EDITOR_STUDIO_COMPLETION_ON).sort());
    for (const [k, v] of Object.entries(EDITOR_STUDIO_COMPLETION_OFF)) expect(v, k).toEqual((EDITOR_ASSISTANCE_OFF as Record<string, unknown>)[k]);
    expect(EDITOR_STUDIO_COMPLETION_ON).toMatchObject({ quickSuggestions: false, wordBasedSuggestions: "off", snippetSuggestions: "none", tabCompletion: "off", suggestOnTriggerCharacters: true });
    expect((EDITOR_STUDIO_COMPLETION_ON as { suggest: Record<string, unknown> }).suggest).toMatchObject({ showWords: false, showSnippets: false, showKeywords: false, preview: false });
    expect(EDITOR_STUDIO_COMPLETION_ON).not.toHaveProperty("parameterHints");
    expect(EDITOR_STUDIO_COMPLETION_ON).not.toHaveProperty("inlineSuggest");
    expect(EDITOR_STUDIO_COMPLETION_ON).not.toHaveProperty("hover");
  });
  it("while completion is on the input's aria-autocomplete is Monaco's; off, the anti-assist value is restored", async () => {
    const f = fake();
    const host = document.createElement("div");
    const ta = document.createElement("textarea"); ta.className = "inputarea"; host.appendChild(ta);
    const h = createMonacoEngine(f.monaco, { completion: true }).create(host, opts());
    const fixed = ta.getAttribute("aria-autocomplete");
    expect(fixed).toBeTruthy();
    h.setCompleter!(async () => []);
    ta.setAttribute("aria-autocomplete", "list");
    await new Promise(r => setTimeout(r, 0));
    expect(ta.getAttribute("aria-autocomplete")).toBe("list");
    h.setCompleter!(null);
    await new Promise(r => setTimeout(r, 0));
    expect(ta.getAttribute("aria-autocomplete")).toBe(fixed);
  });
});

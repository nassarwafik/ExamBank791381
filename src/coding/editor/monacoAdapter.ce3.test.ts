// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createMonacoEngine, type MonacoLike } from "./monacoAdapter";
import type { EditorEngineCreateOptions } from "./editorEngine";

// CE3 (docs/enterprise-csharp-editor-review-ce.md §12) — the Monaco adapter's additions for the COURSE BOOK's C# editor, against a fake:
//   • PIN — without onRun / onToggleLine (every exam and assignment editor): no action, no mouse listener, no decorations, the
//     glyph margin stays off, setLineMarks does nothing;
//   • onRun: Ctrl+Enter / Ctrl+Shift+Enter as this editor's own actions (ids of its own), released with the editor;
//   • onToggleLine: the glyph margin on; a click on the margin or a line number, or F9 (the cursor's line), toggles; setLineMarks
//     draws a dot per breakpoint within the program and lights the player's line, keeping it in sight.

const KEY = { CtrlCmd: 2048, Shift: 1024 }, CODE = { Escape: 9, Tab: 2, Enter: 3, F9: 67 }, GUTTER = { GUTTER_GLYPH_MARGIN: 2, GUTTER_LINE_NUMBERS: 3 };
function fake(lines = 6) {
  const actions: { id: string; keybindings: number[]; run: () => void; disposed: boolean }[] = [];
  const mouse: ((e: { target: { type: number; position: { lineNumber: number; column: number } | null } }) => void)[] = [];
  const decorations = { set: vi.fn(), clear: vi.fn() };
  const updates: Record<string, unknown>[] = [];
  let cursor = 1;
  const model = { value: Array.from({ length: lines }, (_, i) => "l" + (i + 1)).join("\n"), getValue: () => model.value, setValue(v: string) { model.value = v; }, setEOL() {}, getPositionAt: () => ({ lineNumber: 1, column: 1 }), getOffsetAt: () => 0, getLanguageId: () => "csharp", dispose() {} };
  const none = { dispose() {} };
  const editor = {
    updateOptions: (o: Record<string, unknown>) => { updates.push(o); }, getModel: () => model,
    onDidChangeModelContent: () => none, onKeyDown: () => none, onDidBlurEditorWidget: () => none,
    focus() {}, hasTextFocus: () => false, setPosition() {}, getPosition: () => ({ lineNumber: cursor, column: 1 }),
    revealPositionInCenterIfOutsideViewport() {}, layout() {}, dispose() {},
    addAction: vi.fn((a: { id: string; keybindings: number[]; run: () => void }) => { const entry = { ...a, disposed: false }; actions.push(entry); return { dispose() { entry.disposed = true; } }; }),
    onMouseDown: vi.fn((cb: (typeof mouse)[number]) => { mouse.push(cb); return none; }),
    createDecorationsCollection: vi.fn(() => decorations),
    revealLineInCenterIfOutsideViewport: vi.fn(),
  };
  const created: Record<string, unknown>[] = [];
  const monaco: MonacoLike = {
    editor: { defineTheme() {}, createModel: () => model, setModelLanguage() {}, create: (_h, o) => { created.push(o); return editor; }, MouseTargetType: GUTTER },
    KeyCode: CODE, KeyMod: KEY,
  };
  return { monaco, editor, actions, decorations, updates, created, click: (type: number, line: number | null) => mouse.forEach(cb => cb({ target: { type, position: line ? { lineNumber: line, column: 1 } : null } })), at: (l: number) => { cursor = l; } };
}
const opts = (over: Partial<EditorEngineCreateOptions> = {}): EditorEngineCreateOptions => ({ value: "x", languageMode: "csharp", label: "كود C#", readOnly: false, describedBy: "h", indentUnit: "    ", accept: () => true, ...over });

describe("CE3 — the adapter", () => {
  it("PIN: an exam's editor (no onRun, no onToggleLine) gets no action, no mouse listener, no decorations, no glyph margin", () => {
    const f = fake();
    const h = createMonacoEngine(f.monaco).create(document.createElement("div"), opts());
    expect(f.editor.addAction).not.toHaveBeenCalled();
    expect(f.editor.onMouseDown).not.toHaveBeenCalled();
    expect(f.editor.createDecorationsCollection).not.toHaveBeenCalled();
    expect(f.created[0].glyphMargin).toBe(false);
    expect(f.updates.some(u => "glyphMargin" in u)).toBe(false);
    h.setLineMarks?.([2], 3);
    expect(f.decorations.set).not.toHaveBeenCalled();
  });
  it("onRun: Ctrl+Enter runs, Ctrl+Shift+Enter runs visually — this editor's own actions, released with it", () => {
    const f = fake(), onRun = vi.fn();
    const engine = createMonacoEngine(f.monaco);
    const h = engine.create(document.createElement("div"), opts({ onRun }));
    expect(f.actions.map(a => a.keybindings)).toEqual([[KEY.CtrlCmd | CODE.Enter], [KEY.CtrlCmd | KEY.Shift | CODE.Enter]]);
    f.actions[0].run(); f.actions[1].run();
    expect(onRun.mock.calls).toEqual([["run"], ["trace"]]);
    engine.create(document.createElement("div"), opts({ onRun }));
    expect(new Set(f.actions.map(a => a.id)).size).toBe(4);                                   // a second editor: ids of its own
    h.dispose();
    expect(f.actions.slice(0, 2).every(a => a.disposed)).toBe(true);
  });
  it("onToggleLine: the margin on; a click on it or on a line number toggles; elsewhere nothing; F9 toggles the cursor's line", () => {
    const f = fake(), toggle = vi.fn();
    createMonacoEngine(f.monaco).create(document.createElement("div"), opts({ onToggleLine: toggle }));
    expect(f.updates).toContainEqual({ glyphMargin: true });
    f.click(GUTTER.GUTTER_GLYPH_MARGIN, 3); f.click(GUTTER.GUTTER_LINE_NUMBERS, 5); f.click(6, 2); f.click(GUTTER.GUTTER_GLYPH_MARGIN, null);
    expect(toggle.mock.calls).toEqual([[3], [5]]);
    const f9 = f.actions.find(a => a.keybindings[0] === CODE.F9)!;
    f.at(4); f9.run();
    expect(toggle).toHaveBeenLastCalledWith(4);
  });
  it("setLineMarks: a dot for each breakpoint inside the program, the player's line lit and kept in sight", () => {
    const f = fake(6);
    const h = createMonacoEngine(f.monaco).create(document.createElement("div"), opts({ onToggleLine: () => {} }));
    h.setLineMarks!([2, 99], 5);
    const set = f.decorations.set.mock.calls[0][0] as { range: { startLineNumber: number }; options: Record<string, unknown> }[];
    expect(set.map(d => [d.range.startLineNumber, d.options.glyphMarginClassName ?? d.options.className])).toEqual([[2, "cx-breakpoint"], [5, "cx-trace-line"]]);
    expect(f.editor.revealLineInCenterIfOutsideViewport).toHaveBeenCalledWith(5);
    h.setLineMarks!([], 40);                                                                    // a line past the program: nothing lit
    expect(f.decorations.set).toHaveBeenLastCalledWith([]);
  });
});

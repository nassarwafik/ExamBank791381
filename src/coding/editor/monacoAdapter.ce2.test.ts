// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createMonacoEngine, type MonacoLike } from "./monacoAdapter";
import type { EditorEngineCreateOptions } from "./editorEngine";

// CE2 (docs/enterprise-csharp-editor-review-ce.md §13) — the adapter marks the compiler's errors only when told (the book's editor after a
// run): its own decorations, made the first time there is something to mark; an exam's editor is never told, so has none.

function fake(text: string) {
  const collections: { set: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> }[] = [];
  const model = { value: text, getValue: () => model.value, setValue(v: string) { model.value = v; }, setEOL() {}, getPositionAt: () => ({ lineNumber: 1, column: 1 }), getOffsetAt: () => 0, getLanguageId: () => "csharp", dispose() {} };
  const none = { dispose() {} };
  const editor = { updateOptions() {}, getModel: () => model, onDidChangeModelContent: () => none, onKeyDown: () => none, onDidBlurEditorWidget: () => none,
    focus() {}, hasTextFocus: () => false, setPosition() {}, getPosition: () => null, revealPositionInCenterIfOutsideViewport() {}, layout() {}, dispose() {},
    createDecorationsCollection: vi.fn(() => { const c = { set: vi.fn(), clear: vi.fn() }; collections.push(c); return c; }) };
  const monaco: MonacoLike = { editor: { defineTheme() {}, createModel: () => model, setModelLanguage() {}, create: () => editor }, KeyCode: { Escape: 9, Tab: 2 } };
  return { monaco, editor, collections };
}
const opts = (): EditorEngineCreateOptions => ({ value: "x", languageMode: "csharp", label: "كود C#", readOnly: false, describedBy: "h", indentUnit: "    ", accept: () => true });

describe("CE2 — the adapter's error marks", () => {
  it("PIN: an editor never told has no decorations; told nothing to mark, it makes none", () => {
    const f = fake("int x\n");
    const h = createMonacoEngine(f.monaco).create(document.createElement("div"), opts());
    expect(f.editor.createDecorationsCollection).not.toHaveBeenCalled();
    h.setErrors!([]);
    expect(f.editor.createDecorationsCollection).not.toHaveBeenCalled();
  });
  it("a wavy mark under the word at each error inside the program, the line number red; [] clears them", () => {
    const f = fake("class P\n{\n    int x = 1\n}\n");
    const h = createMonacoEngine(f.monaco).create(document.createElement("div"), opts());
    h.setErrors!([{ line: 3, column: 5 }, { line: 3, column: 40 }, { line: 99, column: 1 }]);
    const set = f.collections[0].set.mock.calls[0][0] as { range: Record<string, number>; options: Record<string, unknown> }[];
    expect(set.map(d => d.range)).toEqual([
      { startLineNumber: 3, startColumn: 5, endLineNumber: 3, endColumn: 8 },           // «int»
      { startLineNumber: 3, startColumn: 13, endLineNumber: 3, endColumn: 14 },         // past the end: the last character
    ]);
    expect(set[0].options).toMatchObject({ inlineClassName: "cx-error-mark", lineNumberClassName: "cx-error-line" });
    h.setErrors!([]);
    expect(f.collections[0].set).toHaveBeenLastCalledWith([]);
    expect(f.collections).toHaveLength(1);
  });
});

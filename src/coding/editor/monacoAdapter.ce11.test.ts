// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createMonacoEngine, type MonacoLike } from "./monacoAdapter";
import type { EditorEngineCreateOptions } from "./editorEngine";

// CE11 (docs/enterprise-csharp-editor-review-ce.md §21) — the Monaco adapter tells the C# studio where the caret is (its status bar).
// PIN: an editor created without `onCursor` (every exam, assignment and question editor) listens to nothing more.

function fake() {
  const listeners: ((e: { position: { lineNumber: number; column: number } }) => void)[] = [];
  const disposed: boolean[] = [];
  const none = { dispose() {} };
  const model = { getValue: () => "x", setValue() {}, setEOL() {}, getPositionAt: () => ({ lineNumber: 1, column: 1 }), getOffsetAt: () => 0, getLanguageId: () => "csharp", dispose() {} };
  const editor = {
    updateOptions() {}, getModel: () => model, onDidChangeModelContent: () => none, onKeyDown: () => none, onDidBlurEditorWidget: () => none,
    focus() {}, hasTextFocus: () => false, setPosition() {}, getPosition: () => null, revealPositionInCenterIfOutsideViewport() {}, layout() {}, dispose() {},
    onDidChangeCursorPosition: vi.fn((cb: (typeof listeners)[number]) => { listeners.push(cb); const i = disposed.push(false) - 1; return { dispose() { disposed[i] = true; } }; }),
  };
  const monaco: MonacoLike = { editor: { defineTheme() {}, createModel: () => model, setModelLanguage() {}, create: () => editor }, KeyCode: { Escape: 9, Tab: 2 } };
  return { monaco, editor, move: (lineNumber: number, column: number) => listeners.forEach(cb => cb({ position: { lineNumber, column } })), disposed };
}
const opts = (over: Partial<EditorEngineCreateOptions> = {}): EditorEngineCreateOptions => ({ value: "x", languageMode: "csharp", label: "كود C#", readOnly: false, describedBy: "h", indentUnit: "    ", accept: () => true, ...over });

describe("CE11 — the caret's place from Monaco", () => {
  it("PIN: no onCursor → no cursor listener", () => {
    const f = fake();
    createMonacoEngine(f.monaco).create(document.createElement("div"), opts());
    expect(f.editor.onDidChangeCursorPosition).not.toHaveBeenCalled();
  });
  it("onCursor: every move said as (line, column); released with the editor", () => {
    const f = fake(), onCursor = vi.fn();
    const h = createMonacoEngine(f.monaco).create(document.createElement("div"), opts({ onCursor }));
    f.move(7, 12);
    expect(onCursor).toHaveBeenCalledWith(7, 12);
    h.dispose();
    expect(f.disposed).toEqual([true]);
  });
});

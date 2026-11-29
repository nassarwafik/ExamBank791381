// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import CodingEditor from "./CodingEditor";
import { setEditorEngineLoader, type EditorEngine, type EditorEngineHandle } from "./editor/editorEngine";

// CE2 (docs/enterprise-csharp-editor-review-ce.md §13) — CodingEditor's optional `errors` / `reveal` (the book's editor after a run):
//   • PIN: without them (every exam / assignment editor) the gutter is plain numbers and the engine is never given errors;
//   • errors: an error's line number red (native) / setErrors on mount and on change (rich); reveal: the caret at the place, focused.

afterEach(() => { cleanup(); setEditorEngineLoader(undefined); });
const SRC = "class P\n{\n    int x = 1\n}\n";
const input = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;

describe("CE2 — the native editor", () => {
  it("PIN: no errors → plain numbers", () => {
    setEditorEngineLoader(null);
    render(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" />);
    expect(document.querySelector(".cx-gutter-line")).toBeNull();
  });
  it("an error's line number is red; «go to» puts the caret there, focused; a new reveal of the same place moves it again", () => {
    setEditorEngineLoader(null);
    const { rerender } = render(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" errors={[{ line: 3, column: 5 }]} />);
    expect(document.querySelector('.cx-gutter-line[data-line="3"]')!.classList.contains("is-error")).toBe(true);
    expect(document.querySelector('.cx-gutter-line[data-line="2"]')!.classList.contains("is-error")).toBe(false);
    rerender(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" errors={[{ line: 3, column: 5 }]} reveal={{ line: 3, column: 9, id: 1 }} />);
    expect(document.activeElement).toBe(input());
    expect(input().selectionStart).toBe(SRC.indexOf("x = 1"));
    input().setSelectionRange(0, 0);
    rerender(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" errors={[{ line: 3, column: 5 }]} reveal={{ line: 3, column: 9, id: 2 }} />);
    expect(input().selectionStart).toBe(SRC.indexOf("x = 1"));
  });
});

function fakeEngine() {
  const errors: (readonly { line: number; column: number }[])[] = [];
  const cursor: number[] = [];
  let focused = 0;
  const engine: EditorEngine = { kind: "fake", create(_h, o) {
    let v = o.value;
    const h: EditorEngineHandle = { getValue: () => v, setValue: n => { v = n; }, setLanguage() {}, setReadOnly() {}, setLabel() {}, setInvalid() {}, focus() { focused++; }, hasFocus: () => false,
      setCursorOffset: n => { cursor.push(n); }, getCursorOffset: () => 0, layout() {}, dispose() {}, setErrors: e => { errors.push(e); } };
    return h;
  } };
  return { loader: () => Promise.resolve(engine), errors, cursor, focused: () => focused };
}

describe("CE2 — the rich editor", () => {
  it("PIN: an exam's editor is never given errors", async () => {
    const f = fakeEngine(); setEditorEngineLoader(f.loader);
    render(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" />);
    await waitFor(() => expect(document.querySelector("[data-editor-engine=fake]")).not.toBeNull());
    expect(f.errors).toEqual([]);
  });
  it("errors reach the engine at once and on change; «go to» focuses it at the place's offset", async () => {
    const f = fakeEngine(); setEditorEngineLoader(f.loader);
    const { rerender } = render(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" errors={[{ line: 3, column: 5 }]} />);
    await waitFor(() => expect(f.errors).toEqual([[{ line: 3, column: 5 }]]));
    rerender(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" errors={[]} reveal={{ line: 3, column: 9, id: 1 }} />);
    await waitFor(() => expect(f.errors.at(-1)).toEqual([]));
    expect(f.focused()).toBe(1);
    expect(f.cursor).toEqual([SRC.indexOf("x = 1")]);
  });
});

// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import CodingEditor, { type LineMarks } from "./CodingEditor";
import { setEditorEngineLoader, type EditorEngine, type EditorEngineCreateOptions, type EditorEngineHandle } from "./editor/editorEngine";

// CE3 (docs/enterprise-csharp-editor-review-ce.md §12) — CodingEditor's two OPTIONAL additions for the course book's C# editor:
//   • PIN — without them (every exam / assignment editor) Ctrl+Enter and F9 are not taken, the gutter is plain text, and the rich
//     engine is created without onRun / onToggleLine;
//   • onRun: Ctrl+Enter → "run", Ctrl+Shift+Enter → "trace" (⌘ too); lineMarks: the native gutter's numbers toggle, F9 toggles the
//     caret's line, a breakpoint and the current line are marked; the rich engine gets both and is told every change of the marks.

afterEach(() => { cleanup(); setEditorEngineLoader(undefined); });
const SRC = "class P\n{\n    static void Main()\n    {\n    }\n}\n";
const input = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
const gutterLine = (n: number) => document.querySelector<HTMLElement>(`.cx-gutter-line[data-line="${n}"]`);

function Host({ onRun, withMarks = true, current = null }: { onRun?: (k: "run" | "trace") => void; withMarks?: boolean; current?: number | null }) {
  const [value, setValue] = useState(SRC);
  const [bp, setBp] = useState<ReadonlySet<number>>(new Set());
  const marks: LineMarks | undefined = withMarks ? { breakpoints: bp, current, onToggle: l => setBp(b => { const n = new Set(b); if (n.has(l)) n.delete(l); else n.add(l); return n; }) } : undefined;
  return <CodingEditor value={value} onChange={setValue} language="csharp" label="كود C#" onRun={onRun} lineMarks={marks} />;
}

describe("CE3 — the native editor", () => {
  it("PIN: without onRun / lineMarks, Ctrl+Enter and F9 are not taken and the gutter is plain numbers", () => {
    setEditorEngineLoader(null);
    render(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" />);
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true });
    input().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    const f9 = new KeyboardEvent("keydown", { key: "F9", bubbles: true, cancelable: true });
    input().dispatchEvent(f9);
    expect(f9.defaultPrevented).toBe(false);
    expect(document.querySelector(".cx-gutter-line")).toBeNull();
    expect(screen.getByTestId("code-gutter").textContent).toBe("1\n2\n3\n4\n5\n6\n7");
    expect(document.body.textContent).not.toContain("Ctrl+Enter");
  });
  it("onRun: Ctrl+Enter runs, Ctrl+Shift+Enter runs visually, ⌘+Enter too; a plain Enter is still a new line", () => {
    setEditorEngineLoader(null);
    const onRun = vi.fn();
    render(<Host onRun={onRun} withMarks={false} />);
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(input(), { key: "Enter", metaKey: true });
    expect(onRun.mock.calls).toEqual([["run"], ["trace"], ["run"]]);
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(onRun).toHaveBeenCalledTimes(3);
    expect(document.body.textContent).toContain("Ctrl+Enter للتشغيل");
  });
  it("lineMarks: a click on a number or F9 (the caret's line) toggles; breakpoints and the current line are marked", () => {
    setEditorEngineLoader(null);
    render(<Host current={3} />);
    fireEvent.click(gutterLine(2)!);
    expect(gutterLine(2)!.classList.contains("is-breakpoint")).toBe(true);
    const ta = input();
    ta.focus();
    ta.setSelectionRange(SRC.indexOf("static"), SRC.indexOf("static"));                     // line 3
    fireEvent.keyDown(ta, { key: "F9" });
    expect(gutterLine(3)!.classList.contains("is-breakpoint")).toBe(true);
    expect(gutterLine(3)!.classList.contains("is-current")).toBe(true);
    fireEvent.click(gutterLine(2)!);
    expect(gutterLine(2)!.classList.contains("is-breakpoint")).toBe(false);
    expect(ta.value).toBe(SRC);                                                             // the text never changes
  });
});

function fakeEngine() {
  const created: EditorEngineCreateOptions[] = [];
  const marks: [readonly number[], number | null][] = [];
  const engine: EditorEngine = {
    kind: "fake",
    create(_host, o) {
      created.push(o);
      let v = o.value;
      const h: EditorEngineHandle = { getValue: () => v, setValue: n => { v = n; }, setLanguage() {}, setReadOnly() {}, setLabel() {}, setInvalid() {}, focus() {}, hasFocus: () => false,
        setCursorOffset() {}, getCursorOffset: () => 0, layout() {}, dispose() {}, setLineMarks: (b, c) => { marks.push([b, c]); } };
      return h;
    },
  };
  return { loader: () => Promise.resolve(engine), created, marks };
}

describe("CE3 — the rich editor", () => {
  it("PIN: an exam's editor is created without onRun / onToggleLine and is never given marks", async () => {
    const f = fakeEngine(); setEditorEngineLoader(f.loader);
    render(<CodingEditor value={SRC} onChange={() => {}} language="csharp" label="كود C#" />);
    await waitFor(() => expect(f.created).toHaveLength(1));
    expect("onRun" in f.created[0]).toBe(false);
    expect("onToggleLine" in f.created[0]).toBe(false);
    expect(f.marks).toEqual([]);
  });
  it("the book's editor: its keys and margin reach the engine, which is told the marks at once and on every change", async () => {
    const f = fakeEngine(); setEditorEngineLoader(f.loader);
    const onRun = vi.fn();
    const { rerender } = render(<Host onRun={onRun} current={null} />);
    await waitFor(() => expect(f.created).toHaveLength(1));
    f.created[0].onRun!("trace");
    expect(onRun).toHaveBeenCalledWith("trace");
    expect(f.marks.at(-1)).toEqual([[], null]);
    f.created[0].onToggleLine!(4);
    await waitFor(() => expect(f.marks.at(-1)).toEqual([[4], null]));
    rerender(<Host onRun={onRun} current={2} />);
    await waitFor(() => expect(f.marks.at(-1)).toEqual([[4], 2]));
  });
});

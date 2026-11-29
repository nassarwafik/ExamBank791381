// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner } from "./csharpToolRun";
import type { CodeExecutionResult } from "../codingContract";
import type { LabTraceResult } from "./labTrace";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE2 (docs/enterprise-csharp-editor-review-ce.md §13) — after a run that did not compile, in the course book's C# editor:
//   • each message about the learner's program is a button to its place (the caret there; the folded program opens);
//   • those places are marked in the program while it is the program that was run — changed, the marks go and the list says so;
//   • the same for a visual run that did not compile; nothing for a run-time error; none of it without a runner (exam / assignment).

beforeEach(() => setEditorEngineLoader(null));
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); vi.restoreAllMocks(); });

const STDERR = "Program.cs(7,9): error CS0103: The name 'Consol' does not exist in the current context\nProgram.cs(7,40): error CS1002: ; expected";
const input = () => screen.getByRole("textbox", { name: "كود C#", hidden: true }) as HTMLTextAreaElement;
const errorLine = (n: number) => document.querySelector(`.cx-gutter-line[data-line="${n}"]`)?.classList.contains("is-error") ?? false;
const runner = (run: CodeExecutionResult, traced?: LabTraceResult): CSharpToolRunner => ({ available: async () => true, run: async () => run, ...(traced ? { trace: async () => traced } : {}) });
const ready = (name = "تشغيل") => waitFor(() => expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(false));

describe("CE2 — the compiler's messages, placed", () => {
  it("a button per message; its place marked; a click puts the caret there", async () => {
    render(<CSharpEditorTool runner={runner({ status: "compile-error", stdout: "", stderr: STDERR })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    const list = await screen.findByTestId("csharp-diagnostics");
    const buttons = within(list).getAllByRole("button");
    expect(buttons.map(b => b.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "السطر 7، العمود 9 The name 'Consol' does not exist in the current context CS0103", "السطر 7، العمود 40 ; expected CS1002"]);
    expect(errorLine(7)).toBe(true);
    expect(errorLine(6)).toBe(false);
    fireEvent.click(buttons[0]);
    expect(document.activeElement).toBe(input());
    const lines = input().value.split("\n");
    expect(input().selectionStart).toBe(lines.slice(0, 6).join("\n").length + 1 + 8);
    expect(screen.getByTestId("csharp-errors").textContent).toBe(STDERR);                    // the compiler's own text stays
  });

  it("once the program is changed the marks go and the list says the places may have moved", async () => {
    render(<CSharpEditorTool runner={runner({ status: "compile-error", stdout: "", stderr: STDERR })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await screen.findByTestId("csharp-diagnostics");
    fireEvent.change(input(), { target: { value: "// x\n" + input().value } });
    expect(errorLine(7)).toBe(false);
    expect(screen.getByTestId("csharp-diagnostics").textContent).toContain("عدّلتَ البرنامج بعد التشغيل");
  });

  it("a visual run that did not compile: the same list and marks, and the program is in sight (only a recorded run folds it)", async () => {
    const ok: LabTraceResult = { status: "success", stdout: "", stderr: "", clipped: false, trace: { lines: ["x"], steps: [{ line: 1, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "", error: false }] } };
    let traced: LabTraceResult = ok;
    render(<CSharpEditorTool runner={{ available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }), trace: async () => traced }} />);
    await ready("تشغيل مرئي");
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(screen.getByTestId("csharp-editor-program").hidden).toBe(true));   // a recorded run folds it (V15)
    traced = { status: "compile-error", stdout: "", stderr: STDERR, clipped: false, trace: null };
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    const list = await screen.findByTestId("csharp-diagnostics");
    expect(screen.getByTestId("csharp-editor-program").hidden).toBe(false);
    expect(within(list).getAllByRole("button")).toHaveLength(2);
    expect(errorLine(7)).toBe(true);
  });

  it("a run-time error — even one whose program wrote a compiler-like line itself — no list, no marks; no runner (write only): never", async () => {
    // the program's OWN error output (Console.Error) in the compiler's very form: it is the program's text, never the compiler's
    const { unmount } = render(<CSharpEditorTool runner={runner({ status: "runtime-error", stdout: "", stderr: STDERR + "\nUnhandled exception. System.Exception" })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await screen.findByTestId("csharp-errors");
    expect(screen.queryByTestId("csharp-diagnostics")).toBeNull();
    expect(document.querySelector(".cx-gutter-line")).toBeNull();
    unmount();
    render(<CSharpEditorTool />);
    expect(document.querySelector(".cx-gutter-line")).toBeNull();
  });
});

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner, ToolRunResult } from "./csharpToolRun";
import type { LabTraceResult } from "./labTrace";
import type { DsStep } from "../learning/activities/ds";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE8c / CE8d (docs/enterprise-csharp-editor-review-ce.md §18) — the course book's C# editor:
//   • CE8c: the time compiling took is said apart from the program's own run, when this device's lab says it (a run; a program that
//     did not compile; a visual run, with its recorded run); the server's Runner does not say it, and the line stays as before;
//   • CE8d: the visual run says how the program used its input, as «تشغيل» does (CE6d); not once the program or its input changed.

beforeEach(() => setEditorEngineLoader(null));
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); vi.restoreAllMocks(); });
let now = 0;
beforeEach(() => { now = 0; vi.spyOn(performance, "now").mockImplementation(() => now); });
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));
const timing = () => screen.getByTestId("csharp-timing").textContent!.replace(/\s+/g, " ").trim();
const LINES = ["using System;", "", "public class Program", "{", "    public static void Main()", "    {", "        Console.WriteLine(\"مرحبا\");", "    }", "}"];
const step = (line: number): DsStep => ({ line, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "", error: false });
const TRACED: LabTraceResult = { status: "success", stdout: "", stderr: "", clipped: false, trace: { lines: LINES, steps: [step(5), step(7)] } };
function deviceRunner(result: ToolRunResult, traced: LabTraceResult = TRACED): CSharpToolRunner {
  return { where: "device", available: async () => true, run: async () => { now = 420; return result; }, trace: async () => { now = 1500; return traced; } };
}

describe("CE8c — the compile time, apart", () => {
  it("a run: from «تشغيل», of which compiling, and the program itself", async () => {
    render(<CSharpEditorTool runner={deviceRunner({ status: "success", stdout: "1", stderr: "", durationMs: 12, compileMs: 300 })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(timing()).toBe("استغرق 420 ملّي ثانية من الضغط إلى النتيجة (مع الترجمة على جهازك)، منها الترجمة 300 ملّي ثانية، وعمل البرنامج نفسه 12 ملّي ثانية."));
  });
  it("a program that did not compile: the compiling, and no program time", async () => {
    render(<CSharpEditorTool runner={deviceRunner({ status: "compile-error", stdout: "", stderr: "Program.cs(1,1): error CS1002: ; expected", durationMs: 0, compileMs: 2100 })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(timing()).toBe("استغرق 420 ملّي ثانية من الضغط إلى النتيجة (مع الترجمة على جهازك)، منها الترجمة 2.1 ثانية."));
  });
  it("a visual run: the compiling and the run with every step recorded", async () => {
    render(<CSharpEditorTool runner={deviceRunner({ status: "success", stdout: "", stderr: "" }, { ...TRACED, compileMs: 900, runMs: 40 })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(timing()).toBe("استغرق 1.5 ثانية من الضغط إلى النتيجة (مع الترجمة على جهازك)، منها الترجمة 900 ملّي ثانية، والتشغيل مع تسجيل الخطوات 40 ملّي ثانية."));
  });
  it("no compile time given (the server's Runner, an older lab): the line as before", async () => {
    render(<CSharpEditorTool runner={deviceRunner({ status: "success", stdout: "1", stderr: "", durationMs: 12 })} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(timing()).toBe("استغرق 420 ملّي ثانية من الضغط إلى النتيجة (مع الترجمة على جهازك)، وعمل البرنامج نفسه 12 ملّي ثانية."));
  });
});

describe("CE8d — the visual run says how the input was used", () => {
  const INPUT = { lines: 3, read: 2, missed: 0, chars: false };
  it("said after the recorded run; gone once the input changed", async () => {
    render(<CSharpEditorTool runner={deviceRunner({ status: "success", stdout: "", stderr: "" }, { ...TRACED, input: INPUT })} />);
    await ready();
    fireEvent.change(screen.getByRole("textbox", { name: /المدخلات/ }), { target: { value: "5\n7\n9" } });
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(screen.getByTestId("csharp-input-use").textContent).toBe("قرأ البرنامج 2 من 3 أسطر المدخلات؛ الباقي لم يُستعمل."));
    fireEvent.click(screen.getByTestId("csharp-editor-fold"));                             // the program is folded away during a visual run (V15)
    await act(async () => { fireEvent.change(screen.getByRole("textbox", { name: /المدخلات/ }), { target: { value: "5\n7" } }); });
    expect(screen.queryByTestId("csharp-input-use")).toBeNull();
  });
  it("a line asked for that was not given: the warning, as for «تشغيل»", async () => {
    render(<CSharpEditorTool runner={deviceRunner({ status: "success", stdout: "", stderr: "" }, { ...TRACED, input: { lines: 1, read: 1, missed: 1, chars: false } })} />);
    await ready();
    fireEvent.change(screen.getByRole("textbox", { name: /المدخلات/ }), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(screen.getByTestId("csharp-input-use").className).toBe("stt-cs-hint"));
  });
});

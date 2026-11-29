// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner, LabDownload } from "./csharpToolRun";
import type { CodeExecutionResult } from "../codingContract";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE6 (docs/enterprise-csharp-editor-review-ce.md §15) — in the editor:
//   • while a run on this device downloads the lab's runtime: a progress bar and how much came IN THIS RUN (what was fetched before
//     is not counted) — not in the status line (a screen reader is told the one sentence, not every chunk); gone with the answer;
//   • after the answer: how long from «تشغيل» to it, and how long the program itself ran when the runner says — not for a program
//     that did not compile; the server's Runner says «with the transport».

beforeEach(() => setEditorEngineLoader(null));
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); vi.restoreAllMocks(); });
const MB = 1024 * 1024;
function deviceRunner() {
  let tell: (d: LabDownload) => void = () => {};
  let answer: (r: CodeExecutionResult) => void = () => {};
  const runner: CSharpToolRunner = {
    where: "device", available: async () => true,
    progress: l => { tell = l; l({ bytes: 3 * MB, files: 9, active: 0 }); return () => { tell = () => {}; }; },   // 3 MB fetched earlier
    run: () => new Promise(r => { answer = r; }),
  };
  return { runner, tell: (d: LabDownload) => act(() => tell(d)), answer: (r: CodeExecutionResult) => act(() => answer(r)) };
}
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));
// a clock the test sets (React's scheduler reads performance.now too: queued values would go to it)
let now = 0;
beforeEach(() => { now = 0; vi.spyOn(performance, "now").mockImplementation(() => now); });

describe("CE6 — the first download", () => {
  it("a bar and how much came in this run, not announced; gone with the answer", async () => {
    const d = deviceRunner();
    render(<CSharpEditorTool runner={d.runner} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    expect(screen.queryByTestId("csharp-download")).toBeNull();                             // nothing downloading yet
    d.tell({ bytes: 3 * MB, files: 9, active: 1 });
    d.tell({ bytes: 5.5 * MB, files: 9, active: 1 });
    const bar = screen.getByTestId("csharp-download");
    expect(bar.textContent).toContain("حُمّل 2.5 ميغابايت");
    expect(bar.querySelector("progress")?.getAttribute("aria-label")).toBe("تحميل المترجم");
    expect(bar.closest("[role=status], [aria-live]")).toBeNull();
    expect(screen.getAllByRole("status").some(s => s.textContent?.includes("ميغابايت"))).toBe(false);
    await d.answer({ status: "success", stdout: "1", stderr: "" });
    expect(screen.queryByTestId("csharp-download")).toBeNull();
  });
});

describe("CE6 — how long it took", () => {
  it("from «تشغيل» to the answer, and the program itself when the runner says", async () => {
    const d = deviceRunner();
    render(<CSharpEditorTool runner={d.runner} />);
    await ready();
    now = 1000;
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    now = 1420;
    await d.answer({ status: "success", stdout: "1", stderr: "", durationMs: 12 });
    expect(screen.getByTestId("csharp-timing").textContent!.replace(/\s+/g, " ").trim()).toBe("استغرق 420 ملّي ثانية من الضغط إلى النتيجة (مع الترجمة على جهازك)، وعمل البرنامج نفسه 12 ملّي ثانية.");
  });
  it("a program that did not compile: no program time; seconds past a second; the server's Runner says the transport", async () => {
    const d = deviceRunner();
    const first = render(<CSharpEditorTool runner={d.runner} />);
    await ready();
    now = 0;
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    now = 2345;
    await d.answer({ status: "compile-error", stdout: "", stderr: "Program.cs(1,1): error CS1002: ; expected", durationMs: 0 });
    expect(screen.getByTestId("csharp-timing").textContent!.replace(/\s+/g, " ").trim()).toBe("استغرق 2.3 ثانية من الضغط إلى النتيجة (مع الترجمة على جهازك).");
    first.unmount();
    render(<CSharpEditorTool runner={{ available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }) }} />);
    await ready();
    now = 0;
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    now = 800;
    await waitFor(() => expect(screen.getByTestId("csharp-timing").textContent!.replace(/\s+/g, " ").trim()).toBe("استغرق 800 ملّي ثانية من الضغط إلى النتيجة (مع الترجمة والانتقال إلى المشغّل)."));
    expect(screen.queryByTestId("csharp-download")).toBeNull();
  });
});

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner, ToolRunResult } from "./csharpToolRun";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE6d (docs/enterprise-csharp-editor-review-ce.md §16) — the editor says how the program used its input, from the lab's count:
// a line asked for that was not given (a warning); lines left unused; all read; nothing for character reads or no input; the
// server's Runner (no count) keeps the old guess from the text, and the count replaces that guess.

beforeEach(() => setEditorEngineLoader(null));
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); });
const runner = (result: ToolRunResult): CSharpToolRunner => ({ where: "device", available: async () => true, run: async () => result });
async function runWith(r: CSharpToolRunner, stdin = "", source?: string) {
  render(<CSharpEditorTool runner={r} />);
  await waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));
  if (source !== undefined) fireEvent.change(screen.getByRole("textbox", { name: "كود C#" }), { target: { value: source } });
  if (stdin) fireEvent.change(screen.getByRole("textbox", { name: /المدخلات/ }), { target: { value: stdin } });
  fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
  await waitFor(() => expect(document.querySelector(".stt-cs-status")?.textContent).not.toMatch(/جارٍ/));
}
const note = () => screen.queryByTestId("csharp-input-use");
const ok = (input: ToolRunResult["input"], status: ToolRunResult["status"] = "success"): ToolRunResult => ({ status, stdout: "", stderr: "", ...(input ? { input } : {}) });

describe("CE6d — how the program used its input", () => {
  it("a line asked for that was not given: said as a warning", async () => {
    await runWith(runner(ok({ lines: 2, read: 2, missed: 1, chars: false }, "runtime-error")), "1\n2");
    expect(note()!.textContent).toBe("طلب البرنامج سطر مدخلات لم يُكتب: قرأ 2 من 2، ثم طلب سطرًا آخر.");
    expect(note()!.className).toBe("stt-cs-hint");
  });
  it("lines left unused; all read", async () => {
    await runWith(runner(ok({ lines: 3, read: 2, missed: 0, chars: false })), "5\n7\n9");
    expect(note()!.textContent).toBe("قرأ البرنامج 2 من 3 أسطر المدخلات؛ الباقي لم يُستعمل.");
    cleanup();
    await runWith(runner(ok({ lines: 2, read: 2, missed: 0, chars: false })), "5\n7");
    expect(note()!.textContent).toBe("قرأ البرنامج أسطر المدخلات كلها (2).");
  });
  it("nothing for character reads, or when no input was given and none asked", async () => {
    await runWith(runner(ok({ lines: 2, read: 1, missed: 0, chars: true })), "x\ny");
    expect(note()).toBeNull();
    cleanup();
    await runWith(runner(ok({ lines: 0, read: 0, missed: 0, chars: false })));
    expect(note()).toBeNull();
  });
  it("the count replaces the old guess; without a count (the server's Runner) the guess stays", async () => {
    const READS = "class P { static void Main() { Console.ReadLine(); } }";
    await runWith(runner(ok({ lines: 0, read: 0, missed: 1, chars: false }, "runtime-error")), "", READS);
    expect(note()!.textContent).toContain("طلب البرنامج سطر مدخلات لم يُكتب");
    expect(screen.queryByText(/ولم تكتب شيئًا في مربع المدخلات/)).toBeNull();
    cleanup();
    await runWith({ available: async () => true, run: async () => ok(undefined, "runtime-error") }, "", READS);
    expect(note()).toBeNull();
    expect(screen.getByText(/ولم تكتب شيئًا في مربع المدخلات/)).toBeTruthy();
  });
});

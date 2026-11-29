// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner } from "./csharpToolRun";
import type { LabTraceResult } from "./labTrace";
import type { DsStep } from "../learning/activities/ds";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE3 (docs/enterprise-csharp-editor-review-ce.md §12) — the course book's C# editor and its visual run share ONE set of breakpoints:
//   • a breakpoint set in the program's margin before a visual run is the player's (and the player's toggles show in the margin);
//   • the line the player shows is lit in the program — not once the program changed since it was recorded;
//   • Ctrl+Enter runs, Ctrl+Shift+Enter runs visually — only when a run may start; no margin without a visual run; nothing of it
//     without a runner (an exam / assignment: write only).

beforeEach(() => setEditorEngineLoader(null));
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); vi.restoreAllMocks(); });

const STARTER_LINES = ["using System;", "", "public class Program", "{", "    public static void Main()", "    {", "        Console.WriteLine(\"مرحبا\");", "    }", "}"];
const step = (line: number): DsStep => ({ line, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "", error: false });
const TRACED: LabTraceResult = { status: "success", stdout: "", stderr: "", clipped: false, trace: { lines: STARTER_LINES, steps: [step(5), step(7), step(8)] } };
const runner = (over: Partial<CSharpToolRunner> = {}): CSharpToolRunner & { run: ReturnType<typeof vi.fn>; trace: ReturnType<typeof vi.fn> } => ({
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "مرحبا\n", stderr: "" })),
  trace: vi.fn(async () => TRACED),
  ...over,
}) as never;
const input = () => screen.getByRole("textbox", { name: "كود C#", hidden: true }) as HTMLTextAreaElement;   // folded away during a visual run (V15)
const gutterLine = (n: number) => document.querySelector<HTMLElement>(`.cx-gutter-line[data-line="${n}"]`)!;
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));

describe("CE3 — the program and the player", () => {
  it("a breakpoint set in the margin before the visual run is the player's; the player's toggle shows in the margin", async () => {
    render(<CSharpEditorTool runner={runner()} />);
    await ready();
    fireEvent.click(gutterLine(7));
    expect(gutterLine(7).classList.contains("is-breakpoint")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    const bp7 = await screen.findByRole("button", { name: "نقطة توقّف على السطر 7" });
    expect(bp7.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "نقطة توقّف على السطر 8" }));
    expect(gutterLine(8).classList.contains("is-breakpoint")).toBe(true);
    fireEvent.click(bp7);
    expect(gutterLine(7).classList.contains("is-breakpoint")).toBe(false);
  });

  it("the breakpoints are the program's: one set in the player stays for the next visual run (until it is removed)", async () => {
    // before CE3 every recording started with none; the real-site check (scripts/check-csharp-lab-browser.mjs) relies on this too
    render(<CSharpEditorTool runner={runner()} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    fireEvent.click(await screen.findByRole("button", { name: "نقطة توقّف على السطر 5" }));
    fireEvent.change(input(), { target: { value: input().value + "// another program\n" } });
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "نقطة توقّف على السطر 5" }).getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(screen.getByRole("button", { name: "نقطة توقّف على السطر 5" }));
    expect(screen.getByRole("button", { name: "نقطة توقّف على السطر 5" }).getAttribute("aria-pressed")).toBe("false");
    expect(gutterLine(5).classList.contains("is-breakpoint")).toBe(false);
  });

  it("the line the player shows is lit in the program; not once the program changed since it was recorded", async () => {
    render(<CSharpEditorTool runner={runner()} />);
    await ready();
    expect(document.querySelector(".cx-gutter-line.is-current")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(gutterLine(5).classList.contains("is-current")).toBe(true));
    fireEvent.click(screen.getAllByRole("button", { name: "الخطوة التالية" })[0]);
    await waitFor(() => expect(gutterLine(7).classList.contains("is-current")).toBe(true));
    expect(gutterLine(5).classList.contains("is-current")).toBe(false);
    fireEvent.change(input(), { target: { value: input().value + "// changed\n" } });
    await waitFor(() => expect(document.querySelector(".cx-gutter-line.is-current")).toBeNull());
  });

  it("Ctrl+Enter runs, Ctrl+Shift+Enter runs visually — only when a run may start", async () => {
    let finish: () => void = () => {};
    const r = runner({ run: vi.fn(() => new Promise(res => { finish = () => res({ status: "success", stdout: "1", stderr: "" }); })) as never });
    render(<CSharpEditorTool runner={r} />);
    await ready();
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });
    expect(r.run).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });                               // still running: not a second run
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true, shiftKey: true });
    expect(r.run).toHaveBeenCalledTimes(1);
    expect(r.trace).not.toHaveBeenCalled();
    finish();
    await screen.findByTestId("csharp-output");
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(r.trace).toHaveBeenCalledTimes(1));
  });

  it("no visual run (the server's Runner): no margin, Ctrl+Enter still runs; no runner (write only): neither", async () => {
    const { run } = runner();
    const { unmount } = render(<CSharpEditorTool runner={{ available: async () => true, run }} />);
    await ready();
    expect(document.querySelector(".cx-gutter-line")).toBeNull();
    fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });
    expect(run).toHaveBeenCalledTimes(1);
    unmount();
    render(<CSharpEditorTool />);
    expect(document.querySelector(".cx-gutter-line")).toBeNull();
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true });
    input().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
  });
});

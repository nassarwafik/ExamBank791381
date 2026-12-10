// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests, STUDIO_PREFS_KEY } from "./csharpStudioPrefs";
import type { ToolRunResult } from "./csharpToolRun";

// L3 (docs/enterprise-csharp-lab-live-plan.md §4; owner decisions 2026-12-10) — the INTERACTIVE console in the studio, by replay:
//   • «تشغيل» runs the program until it asks for a line not given; an input line shows after what it printed;
//   • a line typed runs it again from its start with one line more; each line read is echoed where it was read;
//   • the console before stays in sight while a replay goes; a changed program, «إنهاء المدخلات», a program that printed something
//     else before the new line; turned off from «عرض»; nothing where the runner has no console or outside the studio.

const KEY = CSHARP_DRAFT_PREFIX + "l3";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const PROGRAM = "class P\n{\n    static void Main()\n    {\n        Console.Write(\"Name? \");\n        string n = Console.ReadLine();\n    }\n}\n";
type Answer = { result: ToolRunResult; waiting: boolean; at: number[] };
/** The program, as the lab would run it: «Name? » → «Hello <name>», «Age? » → «Next year <age+1>». */
function play(stdin: string, roll = ""): Answer {
  const lines = stdin === "" ? [] : stdin.replace(/\n$/, "").split("\n");
  let out = roll + "Name? ";
  const at: number[] = [];
  const wait = (): Answer => ({ result: { status: "success", stdout: out, stderr: "", input: { lines: lines.length, read: at.length, missed: 0, chars: false } }, waiting: true, at: [...at] });
  if (lines.length < 1) return wait();
  at.push(out.length); out += "Hello " + lines[0] + "\nAge? ";
  if (lines.length < 2) return wait();
  at.push(out.length); out += "Next year " + (Number(lines[1]) + 1) + "\n";
  return { result: { status: "success", stdout: out, stderr: "", input: { lines: lines.length, read: 2, missed: 0, chars: false } }, waiting: false, at };
}
const runner = (interactive: ((source: string, stdin: string, signal?: AbortSignal) => Promise<Answer>) | null = async (_s, stdin) => play(stdin)) => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async (_s: string, stdin: string) => ({ status: "success" as const, stdout: "plain:" + JSON.stringify(stdin), stderr: "" })),
  ...(interactive ? { interactive: vi.fn(interactive) } : {}),
});
type R = ReturnType<typeof runner>;
const studio = (r: R = runner(), full = true) => {
  render(<CSharpEditorTool runner={r} full={full} draftKey={KEY} />);
  fireEvent.change(screen.getByRole("textbox", { name: "كود C#" }), { target: { value: PROGRAM } });
  return r;
};
const replays = (r: R) => (r as { interactive?: ReturnType<typeof vi.fn> }).interactive!;
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: /تشغيل$/ }) as HTMLButtonElement).disabled).toBe(false));
const press = async () => { await ready(); fireEvent.click(screen.getByRole("button", { name: /تشغيل$/ })); };
const term = () => screen.queryByTestId("csharp-console");
const input = () => screen.queryByTestId("csharp-console-input") as HTMLInputElement | null;
const enter = (text: string) => { fireEvent.change(input()!, { target: { value: text } }); fireEvent.submit(input()!.closest("form")!); };
const typedShown = () => [...document.querySelectorAll(".stt-cs-typed")].map(e => e.textContent);

describe("L3 — the interactive console", () => {
  it("runs until the program asks for a line; each line typed runs it again with it, echoed where it was read; then it ends", async () => {
    const r = studio();
    await press();
    await waitFor(() => expect(term()?.textContent).toBe("Name? "));
    expect(replays(r)).toHaveBeenLastCalledWith(PROGRAM, "", expect.any(AbortSignal));
    expect(r.run).not.toHaveBeenCalled();
    expect(screen.getByText(/البرنامج ينتظر سطر مدخلات/)).toBeTruthy();
    enter("Ali");
    await waitFor(() => expect(term()?.textContent).toBe("Name? Ali\nHello Ali\nAge? "));
    expect(replays(r)).toHaveBeenLastCalledWith(PROGRAM, "Ali\n", expect.any(AbortSignal));
    expect(typedShown()).toEqual(["Ali\n"]);
    expect(input()!.value).toBe("");
    enter("16");
    await waitFor(() => expect(term()?.textContent).toBe("Name? Ali\nHello Ali\nAge? 16\nNext year 17\n"));
    expect(replays(r)).toHaveBeenLastCalledWith(PROGRAM, "Ali\n16\n", expect.any(AbortSignal));
    expect(typedShown()).toEqual(["Ali\n", "16\n"]);
    expect(input()).toBeNull();                                                 // it ended: no line to type
    expect(screen.getByText("انتهى التشغيل بنجاح.")).toBeTruthy();
  });

  it("the input box's lines are given first (and echoed); the console asks only for what they do not cover", async () => {
    const r = studio();
    fireEvent.change(screen.getByRole("textbox", { name: /المدخلات/ }), { target: { value: "Sara" } });
    await press();
    await waitFor(() => expect(term()?.textContent).toBe("Name? Sara\nHello Sara\nAge? "));
    expect(replays(r)).toHaveBeenLastCalledWith(PROGRAM, "Sara\n", expect.any(AbortSignal));
    enter("9");
    await waitFor(() => expect(replays(r)).toHaveBeenLastCalledWith(PROGRAM, "Sara\n9\n", expect.any(AbortSignal)));
  });

  it("while a replay goes, the console before it stays in sight and takes no line; «إيقاف» gives it up", async () => {
    let release: (a: Answer) => void = () => {};
    const r = studio(runner(async (_s, stdin) => (stdin === "" ? play(stdin) : new Promise(res => { release = res; }))));
    await press();
    await waitFor(() => expect(input()).not.toBeNull());
    enter("Ali");
    await waitFor(() => expect(replays(r)).toHaveBeenCalledTimes(2));
    expect(term()?.textContent).toBe("Name? ");                                 // still in sight
    expect(input()!.readOnly).toBe(true);
    enter("again");
    expect(replays(r)).toHaveBeenCalledTimes(2);                                // no line taken while it goes
    const signal = replays(r).mock.calls[1][2] as AbortSignal;
    fireEvent.click(screen.getByRole("button", { name: /إيقاف/ }));
    expect(signal.aborted).toBe(true);
    release(play("Ali\n"));
    await new Promise(res => setTimeout(res, 20));
    expect(term()).toBeNull();                                                  // a given-up replay never shows
  });

  it("the program changed while it waits: no line is taken, and the console says to run again", async () => {
    const r = studio();
    await press();
    await waitFor(() => expect(input()).not.toBeNull());
    fireEvent.change(screen.getByRole("textbox", { name: "كود C#" }), { target: { value: PROGRAM + "// changed\n" } });
    expect(input()!.readOnly).toBe(true);
    expect(screen.getByText(/عدّلتَ البرنامج بعد التشغيل/)).toBeTruthy();
    enter("Ali");
    expect(replays(r)).toHaveBeenCalledTimes(1);
  });

  it("«إنهاء المدخلات»: one plain run with the lines given (a line asked past them is null, as in a run)", async () => {
    const r = studio();
    await press();
    await waitFor(() => expect(input()).not.toBeNull());
    enter("Ali");
    await waitFor(() => expect(term()?.textContent).toContain("Age? "));
    fireEvent.click(screen.getByRole("button", { name: "إنهاء المدخلات" }));
    await waitFor(() => expect(r.run).toHaveBeenCalledWith(PROGRAM, "Ali\n", expect.any(AbortSignal)));
    await waitFor(() => expect(screen.getByTestId("csharp-output").textContent).toBe('plain:"Ali\\n"'));
    expect(term()).toBeNull();
  });

  it("a replay that printed something else before the new line (randomness, time) says so", async () => {
    let n = 0;
    const r = studio(runner(async (_s, stdin) => play(stdin, "Roll " + (++n) + "\n")));
    await press();
    await waitFor(() => expect(input()).not.toBeNull());
    expect(screen.queryByTestId("csharp-console-changed")).toBeNull();
    enter("Ali");
    await waitFor(() => expect(replays(r)).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("csharp-console-changed")).toBeTruthy());
  });

  it("turned off from «عرض»: «تشغيل» is the plain run; turned on again: the console", async () => {
    const r = studio();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: /^عرض/ }));
    fireEvent.click(within(screen.getByRole("menu", { name: "خيارات العرض" })).getByRole("menuitemcheckbox", { name: /الطرفية التفاعلية/ }));
    expect(JSON.parse(localStorage.getItem(STUDIO_PREFS_KEY)!)).toMatchObject({ console: false });
    await press();
    await waitFor(() => expect(r.run).toHaveBeenCalledTimes(1));
    expect(replays(r)).not.toHaveBeenCalled();
    expect(term()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^عرض/ }));
    fireEvent.click(within(screen.getByRole("menu", { name: "خيارات العرض" })).getByRole("menuitemcheckbox", { name: /الطرفية التفاعلية/ }));
    await press();
    await waitFor(() => expect(term()?.textContent).toBe("Name? "));
  });

  it("where the runner has no console (the server's Runner): the plain run, and no menu item", async () => {
    const r = studio(runner(null));
    await press();
    await waitFor(() => expect(r.run).toHaveBeenCalledTimes(1));
    expect(term()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^عرض/ }));
    expect(within(screen.getByRole("menu", { name: "خيارات العرض" })).queryByRole("menuitemcheckbox", { name: /الطرفية التفاعلية/ })).toBeNull();
  });

  it("the stacked layout (the book's side dock) keeps the plain run", async () => {
    const r = studio(runner(), false);
    await press();
    await waitFor(() => expect(r.run).toHaveBeenCalledTimes(1));
    expect(replays(r)).not.toHaveBeenCalled();
  });
});

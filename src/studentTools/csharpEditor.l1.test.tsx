// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { readLabTrace } from "./labTrace";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests, STUDIO_PREFS_KEY } from "./csharpStudioPrefs";

// L1 (docs/enterprise-csharp-lab-live-plan.md §2; owner decision 2026-12-10) — the compile errors marked WHILE WRITING, in the studio:
//   • only where the runner can check (the on-device lab where the visual run is), and only once the lab has answered a run (checking
//     never downloads the compiler by itself);
//   • 600 ms after the last keystroke, one check for the latest program; an answer for an older program is never shown;
//   • the marks (the line's gutter, the file's tab) and the status bar («خطأ واحد», and the message of an error on the caret's line);
//   • turned off from «عرض»; a run is never delayed by it.

const KEY = CSHARP_DRAFT_PREFIX + "l1";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const BROKEN = "class P\n{\n    static void Main()\n    {\n        int x = 1\n    }\n}\n";
const FINE = "class P\n{\n    static void Main()\n    {\n        int x = 1;\n    }\n}\n";
const said = (source: string) => (source.includes("int x = 1\n") ? { errors: "Program.cs(5,18): error CS1002: ; expected" } : { errors: "" });
const runner = (check: ((source: string, signal?: AbortSignal) => Promise<{ errors: string } | null>) | null = async s => said(s)) => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
  ...(check ? { check: vi.fn(check) } : {}),
});
type R = ReturnType<typeof runner>;
const studio = (r: R = runner()) => { render(<CSharpEditorTool runner={r} full draftKey={KEY} />); return r; };
const code = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
const write = (text: string) => fireEvent.change(code(), { target: { value: text } });
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));
const runOnce = async (r: R) => { await ready(); fireEvent.click(screen.getByRole("button", { name: "تشغيل" })); await waitFor(() => expect(r.run).toHaveBeenCalled()); await ready(); };
const live = () => screen.queryByTestId("csharp-live");
const errorLines = () => [...document.querySelectorAll(".cx-gutter-line.is-error")].map(e => e.getAttribute("data-line"));
const pause = (ms: number) => new Promise(res => setTimeout(res, ms));
const checks = (r: R) => (r as { check?: ReturnType<typeof vi.fn> }).check!;

describe("L1 — the compile errors while writing", () => {
  it("never before the lab has answered a run (the compiler is not downloaded for it); after a run: checked, marked and counted", async () => {
    const r = studio();
    await ready();
    write(BROKEN);
    await pause(900);
    expect(checks(r)).not.toHaveBeenCalled();
    expect(live()).toBeNull();
    await runOnce(r);
    write(BROKEN + "\n");
    await waitFor(() => expect(live()?.textContent).toMatch(/^خطأ واحد/), { timeout: 2000 });
    expect(checks(r)).toHaveBeenLastCalledWith(BROKEN + "\n", expect.any(AbortSignal));
    expect(errorLines()).toEqual(["5"]);
    expect(live()!.className).toContain("has-errors");
    write(FINE);
    expect(live()).toBeNull();                                                  // at once: that count and its marks were for the program before
    expect(errorLines()).toEqual([]);
    await waitFor(() => expect(live()?.textContent).toBe("لا أخطاء"), { timeout: 2000 });
    expect(errorLines()).toEqual([]);
  });

  it("the message of an error on the caret's line, in the status bar", async () => {
    const r = studio();
    await runOnce(r);
    write(BROKEN);
    await waitFor(() => expect(live()?.textContent).toMatch(/^خطأ واحد/), { timeout: 2000 });
    expect(live()!.textContent).toBe("خطأ واحد");
    const at = BROKEN.indexOf("int x = 1") + 3;
    code().setSelectionRange(at, at);
    fireEvent.select(code());
    expect(live()!.textContent).toBe("خطأ واحد: ; expected");
  });

  it("typing on: one check, for the latest program, 600 ms after the last keystroke; an answer for an older program is not shown", async () => {
    let release: (v: { errors: string }) => void = () => {};
    const r = studio(runner(async s => (s === "class A { int y = }" ? new Promise(res => { release = res; }) : said(s))));
    await runOnce(r);
    checks(r).mockClear();
    write("class A");
    await pause(200);
    write("class A {");
    await pause(200);
    write("class A { int y = }");
    await pause(300);
    expect(checks(r)).not.toHaveBeenCalled();                                   // 300 ms after the last keystroke: not yet
    await waitFor(() => expect(checks(r)).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(checks(r)).toHaveBeenLastCalledWith("class A { int y = }", expect.any(AbortSignal));
    const signal = checks(r).mock.calls[0][1] as AbortSignal;
    write(FINE);                                                                // the program changes while that check is going
    expect(signal.aborted).toBe(true);                                          // it is given up (the lab is told)
    expect(live()).toBeNull();                                                  // no count said for a program that is no longer there
    release({ errors: "Program.cs(1,19): error CS1525: Invalid expression term '}'" });
    await waitFor(() => expect(live()?.textContent).toBe("لا أخطاء"), { timeout: 2000 });
    expect(errorLines()).toEqual([]);                                           // the older answer never shows
  });

  it("turned off from «عرض»: no check, no count; turned on again: checked", async () => {
    const r = studio();
    await runOnce(r);
    fireEvent.click(screen.getByRole("button", { name: /^عرض/ }));
    const item = within(screen.getByRole("menu", { name: "خيارات العرض" })).getByRole("menuitemcheckbox", { name: /الأخطاء أثناء الكتابة/ });
    expect(item.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(item);
    expect(JSON.parse(localStorage.getItem(STUDIO_PREFS_KEY)!)).toMatchObject({ liveErrors: false });
    checks(r).mockClear();
    write(BROKEN);
    await pause(900);
    expect(checks(r)).not.toHaveBeenCalled();
    expect(live()).toBeNull();
    fireEvent.click(within(screen.getByRole("menu", { name: "خيارات العرض" })).getByRole("menuitemcheckbox", { name: /الأخطاء أثناء الكتابة/ }));
    await waitFor(() => expect(live()?.textContent).toMatch(/^خطأ واحد/), { timeout: 2000 });
  });

  it("where the runner cannot check (the server's Runner; a student whose teacher did not turn the visual run on): nothing, and no menu item", async () => {
    const r = studio(runner(null));
    await runOnce(r);
    write(BROKEN);
    await pause(900);
    expect(live()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^عرض/ }));
    expect(within(screen.getByRole("menu", { name: "خيارات العرض" })).queryByRole("menuitemcheckbox", { name: /الأخطاء أثناء الكتابة/ })).toBeNull();
  });

  it("a run is never delayed: a check going is given up when «تشغيل» is pressed", async () => {
    const r = studio(runner(() => new Promise(() => {})));                     // a check that never answers
    await runOnce(r);
    write(BROKEN);
    await waitFor(() => expect(checks(r)).toHaveBeenCalled(), { timeout: 2000 });
    const signal = checks(r).mock.calls.at(-1)![1] as AbortSignal;
    r.run.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(r.run).toHaveBeenCalledTimes(1));
    expect(signal.aborted).toBe(true);
  });

  it("no check is started while a run is going", async () => {
    const r = studio();
    await runOnce(r);
    write(BROKEN);
    await waitFor(() => expect(live()?.textContent).toMatch(/^خطأ واحد/), { timeout: 2000 });
    r.run.mockImplementationOnce(() => new Promise(() => {}));                 // a run that takes its time
    checks(r).mockClear();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(r.run).toHaveBeenCalledTimes(2));
    await pause(900);                                                           // past the 600 ms a check waits for
    expect(checks(r)).not.toHaveBeenCalled();
  });

  it("the stacked layout (the book's side dock) does not check while writing", async () => {
    const r = runner();
    render(<CSharpEditorTool runner={r} draftKey={KEY} />);
    await runOnce(r);
    write(BROKEN);
    await pause(900);
    expect(checks(r)).not.toHaveBeenCalled();
  });

  it("review fix (plan §2): once a check took over 300 ms, the next one waits 1.2 s after the last keystroke, not 600 ms", async () => {
    const r = studio(runner(async s => { await pause(350); return said(s); }));
    await runOnce(r);
    write(BROKEN);
    await waitFor(() => expect(live()?.textContent).toMatch(/^خطأ واحد/), { timeout: 2500 });   // the first: 600 ms, then 350 ms to answer
    const before = checks(r).mock.calls.length;
    write(FINE);
    await pause(900);
    expect(checks(r).mock.calls.length).toBe(before);                         // not yet: that check was slow
    await waitFor(() => expect(checks(r).mock.calls.length).toBe(before + 1), { timeout: 1500 });
    await waitFor(() => expect(live()?.textContent).toBe("لا أخطاء"), { timeout: 1500 });
  });
});

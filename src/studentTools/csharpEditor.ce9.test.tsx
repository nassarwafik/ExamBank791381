// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { readLabTrace } from "./labTrace";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { editorPreferenceOptions } from "../coding/editor/editorOptions";
import { DEFAULT_EDITOR_PREFERENCES } from "../coding/workspace/editorPreferences";
import { DEFAULT_STUDIO_PREFS, normalizeStudioPrefs, resetStudioPrefsForTests, STUDIO_FONTS, STUDIO_PREFS_KEY } from "./csharpStudioPrefs";

// CE9 (docs/enterprise-csharp-editor-review-ce.md §19; owner request 2026-12-09) — the C# editor's STUDIO layout:
//   • only where there is room AND running is allowed (`full` with a runner: the offline lab page, the book's editor in full screen);
//     the narrow dock panel and an exam's write-only editor keep the stacked layout exactly as before;
//   • one tool bar: «تشغيل» / «إيقاف», «برامجي», «حفظ», «نسخ الكود», «إعادة القالب», the font, its size «− N +», light / dark;
//   • a side rail of panels: «الناتج», «تشغيل مرئي», «برامجي»; a run opens «الناتج», a visual run «تشغيل مرئي»;
//   • a divider between the program and the panel, by pointer and by keyboard;
//   • the choices are presentation only, kept on this device (one key, re-validated on read) — never the program.

const KEY = CSHARP_DRAFT_PREFIX + "studio";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const SOURCE = "static void Main()\n{\n    int x = 1;\n    Console.WriteLine(x);\n}";
const STEPS = [
  { line: 1, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "" },
  { line: 3, note: "", frames: [{ name: "Main", vars: [["x", { t: "v", s: "1" }]] }], objs: [], out: "" },
  { line: 4, note: "", frames: [{ name: "Main", vars: [["x", { t: "v", s: "1" }]] }], objs: [], out: "1\n" },
];
const runner = (over: Record<string, unknown> = {}) => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "مرحبا\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "1\n", stderr: "", steps: STEPS }, source, stdin)),
  ...over,
});
const code = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
const stored = () => JSON.parse(localStorage.getItem(STUDIO_PREFS_KEY) ?? "null");
const tool = () => screen.getByTestId("csharp-editor-tool");
const tab = (name: string) => within(screen.getByRole("tablist", { name: "اللوحات" })).getByRole("tab", { name });
const frameFont = () => (code().closest(".cx-code-frame") as HTMLElement).style;

describe("CE9 — where the studio is", () => {
  it("full screen with a runner → the studio; without full, or without a runner (write only), the stacked layout as before", () => {
    const { unmount } = render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    expect(tool().getAttribute("data-layout")).toBe("studio");
    expect(screen.getByRole("toolbar", { name: "أدوات المحرر" })).toBeTruthy();
    unmount();
    const narrow = render(<CSharpEditorTool runner={runner()} draftKey={KEY} />);
    expect(tool().getAttribute("data-layout")).toBeNull();
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(screen.getByTestId("csharp-editor-hint")).toBeTruthy();
    narrow.unmount();
    render(<CSharpEditorTool full />);                                                     // an exam's full screen: write only
    expect(tool().getAttribute("data-layout")).toBeNull();
    expect(screen.getByText("محرر لكتابة الكود فقط، بلا تشغيل: اكتب الكود هنا ثم انسخه إلى مكان الإجابة.")).toBeTruthy();
  });
  it("the rail: «الناتج» and «تشغيل مرئي» where the runner records, «برامجي» only with a device draft", () => {
    const { unmount } = render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    expect(within(screen.getByRole("tablist", { name: "اللوحات" })).getAllByRole("tab").map(t => t.textContent)).toEqual(["الناتج", "تشغيل مرئي", "بحث", "برامجي"]);   // CE12: «بحث»
    unmount();
    render(<CSharpEditorTool runner={runner({ trace: undefined })} full />);
    expect(within(screen.getByRole("tablist", { name: "اللوحات" })).getAllByRole("tab").map(t => t.textContent)).toEqual(["الناتج", "بحث"]);   // CE12: «بحث» in every studio
    expect(screen.queryByTestId("csharp-my-programs")).toBeNull();
  });
});

describe("CE9 — the tool bar's presentation choices", () => {
  it("font size «− N +»: bounded, applied to the editor, kept on this device; the program never changes", () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    const before = code().value;
    const size = screen.getByRole("combobox", { name: "حجم الخط" }) as HTMLSelectElement;
    expect(size.value).toBe(String(DEFAULT_STUDIO_PREFS.fontSize));
    fireEvent.click(screen.getByRole("button", { name: "تكبير الخط" }));
    fireEvent.click(screen.getByRole("button", { name: "تكبير الخط" }));
    expect(size.value).toBe("18");
    expect(frameFont().getPropertyValue("--cx-font-size")).toBe("18px");
    expect(stored().fontSize).toBe(18);
    fireEvent.change(size, { target: { value: "10" } });
    expect((screen.getByRole("button", { name: "تصغير الخط" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(size, { target: { value: "32" } });
    expect((screen.getByRole("button", { name: "تكبير الخط" }) as HTMLButtonElement).disabled).toBe(true);
    expect(code().value).toBe(before);
  });
  it("the font: one of the offered system fonts, applied to the editor and kept", () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.change(screen.getByTestId("csharp-font"), { target: { value: "courier" } });
    expect(frameFont().getPropertyValue("--cx-font-family")).toContain("Courier New");
    expect(stored().font).toBe("courier");
  });
  it("light / dark: dark by default, the switch flips the studio's ground and is kept", () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    const button = screen.getByTestId("csharp-theme");
    expect(tool().getAttribute("data-ide-theme")).toBe("dark");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(tool().getAttribute("data-ide-theme")).toBe("light");
    expect(stored().theme).toBe("light");
  });
  it("the divider: a separator with its value; the keyboard's Home / End move it to its limits, and it is kept", () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    const divider = screen.getByRole("separator", { name: "الحدّ بين البرنامج واللوحة" });
    expect(divider.getAttribute("aria-valuenow")).toBe(String(DEFAULT_STUDIO_PREFS.split));
    fireEvent.keyDown(divider, { key: "End" });
    expect(divider.getAttribute("aria-valuenow")).toBe("75");
    fireEvent.keyDown(divider, { key: "Home" });
    expect(divider.getAttribute("aria-valuenow")).toBe("30");
    expect(stored().split).toBe(30);
    expect((divider.parentElement as HTMLElement).style.getPropertyValue("--stt-cs-split")).toBe("30%");
  });
});

describe("CE9 — the panels follow the runs", () => {
  it("«تشغيل» opens «الناتج» with the output; «تشغيل مرئي» opens its panel with the player; the program stays in sight", async () => {
    const r = runner();
    render(<CSharpEditorTool runner={r} full draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: SOURCE } });
    fireEvent.click(tab("برامجي"));
    expect(screen.getByTestId("csharp-pane-files").hidden).toBe(false);
    const runButton = screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement;
    await waitFor(() => expect(runButton.disabled).toBe(false));                         // the runner said it is up
    fireEvent.click(runButton);
    expect((await screen.findByTestId("csharp-output")).textContent).toBe("مرحبا\n");
    expect(tab("الناتج").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("csharp-pane-output").hidden).toBe(false);
    expect(screen.getByTestId("csharp-pane-files").hidden).toBe(true);
    fireEvent.click(tab("تشغيل مرئي"));
    fireEvent.click(within(screen.getByTestId("csharp-pane-visual")).getByRole("button", { name: "▶ تشغيل مرئي" }));
    await waitFor(() => expect(r.trace).toHaveBeenCalledTimes(1));
    expect(await within(screen.getByTestId("csharp-pane-visual")).findByRole("button", { name: "الخطوة التالية" })).toBeTruthy();
    expect(tab("تشغيل مرئي").getAttribute("aria-selected")).toBe("true");
    expect(tool().classList.contains("is-tracing")).toBe(true);
    expect(screen.getByTestId("csharp-editor-program").hidden).toBe(false);          // never folded in the studio
    fireEvent.change(code(), { target: { value: SOURCE + "\n" } });                     // changed since the run: the player's copy shows again
    expect(tool().classList.contains("is-tracing")).toBe(false);
  });
  it("«تشغيل مرئي» in the tool bar too (the name the lab page's browser check clicks): it records and opens its panel", async () => {
    const r = runner();
    render(<CSharpEditorTool runner={r} full draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: SOURCE } });
    const bar = screen.getByRole("toolbar", { name: "أدوات المحرر" });
    const visual = within(bar).getByRole("button", { name: "تشغيل مرئي" }) as HTMLButtonElement;
    expect(screen.getAllByRole("button", { name: "تشغيل مرئي" })).toEqual([visual]);   // the only visible one by that exact name
    await waitFor(() => expect(visual.disabled).toBe(false));
    fireEvent.click(visual);
    await waitFor(() => expect(r.trace).toHaveBeenCalledTimes(1));
    expect(tab("تشغيل مرئي").getAttribute("aria-selected")).toBe("true");
    expect(await within(screen.getByTestId("csharp-pane-visual")).findByRole("button", { name: "الخطوة التالية" })).toBeTruthy();
  });
  it("CE9b — the studio's player is simple: step buttons and the counter; speed and every option behind ONE «خيارات…»", async () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: SOURCE } });
    const visual = within(screen.getByRole("toolbar", { name: "أدوات المحرر" })).getByRole("button", { name: "تشغيل مرئي" }) as HTMLButtonElement;
    await waitFor(() => expect(visual.disabled).toBe(false));
    fireEvent.click(visual);
    const pane = screen.getByTestId("csharp-pane-visual");
    const nav = await within(pane).findByTestId("lab-trace-nav");
    expect(within(nav).getAllByRole("button").map(b => b.textContent)).toEqual(["من البداية", "الخطوة السابقة", "الخطوة التالية", "▶ تشغيل تلقائي", "خيارات…"]);
    expect(within(nav).queryByRole("combobox", { name: /السرعة/ })).toBeNull();
    expect(within(pane).queryByTestId("csharp-table-setup-toggle")).toBeNull();          // the columns are in the player now
    const options = within(pane).getByTestId("lab-trace-options");
    expect(options.hidden).toBe(true);
    const more = within(nav).getByRole("button", { name: "خيارات…" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(options.hidden).toBe(false);
    expect(within(options).getByRole("combobox", { name: /السرعة/ })).toBeTruthy();
    expect(within(options).getByRole("checkbox", { name: /جدول التتبّع/ })).toBeTruthy();
    expect(within(options).getByRole("button", { name: "توسيع" })).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "إخفاء الخيارات" }).getAttribute("aria-expanded")).toBe("true");
  });
  it("CE9b — «إلى نقطة التوقف التالية» appears in the simple player once there is a breakpoint", async () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: SOURCE } });
    const visual = within(screen.getByRole("toolbar", { name: "أدوات المحرر" })).getByRole("button", { name: "تشغيل مرئي" }) as HTMLButtonElement;
    await waitFor(() => expect(visual.disabled).toBe(false));
    fireEvent.click(visual);
    const nav = await within(screen.getByTestId("csharp-pane-visual")).findByTestId("lab-trace-nav");
    expect(within(nav).queryByRole("button", { name: "إلى نقطة التوقف التالية" })).toBeNull();
    fireEvent.keyDown(code(), { key: "F9" });                                            // a breakpoint on the cursor's line
    expect(await within(nav).findByRole("button", { name: "إلى نقطة التوقف التالية" })).toBeTruthy();
  });
  it("no «تشغيل مرئي» in the tool bar where the runner does not record", () => {
    render(<CSharpEditorTool runner={runner({ trace: undefined })} full />);
    expect(screen.queryByTestId("csharp-bar-trace")).toBeNull();
  });
  it("the rail's arrows move between its tabs", () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.keyDown(tab("الناتج"), { key: "ArrowDown" });
    expect(tab("تشغيل مرئي").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tab("تشغيل مرئي"), { key: "ArrowUp" });
    expect(tab("الناتج").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tab("الناتج"), { key: "ArrowUp" });
    expect(tab("برامجي").getAttribute("aria-selected")).toBe("true");
  });
});

describe("CE9 — the stored choices are re-validated on read; the program is never in them", () => {
  it("junk, out of range or unknown values fall back to the defaults, field by field", () => {
    expect(normalizeStudioPrefs(null)).toEqual(DEFAULT_STUDIO_PREFS);
    expect(normalizeStudioPrefs({ fontSize: 99, font: "comic", theme: "pink", panel: "ai", split: 5, source: "class A {}" })).toEqual(DEFAULT_STUDIO_PREFS);
    expect(normalizeStudioPrefs({ fontSize: 20.5 }).fontSize).toBe(DEFAULT_STUDIO_PREFS.fontSize);
    expect(normalizeStudioPrefs({ fontSize: 12, font: "menlo", theme: "light", panel: "visual", split: 40 })).toEqual({ fontSize: 12, font: "menlo", theme: "light", panel: "visual", split: 40, wordWrap: false, minimap: false, whitespace: false, liveErrors: true, console: true, completion: false });   // CE11c: the view options default off; L3: the console on; L1: errors while writing on; L4: completion off
    expect(STUDIO_FONTS.every(f => f.stack.endsWith("monospace"))).toBe(true);
  });
  it("a stored choice is used when the studio opens; the program and its input are not in it", async () => {
    localStorage.setItem(STUDIO_PREFS_KEY, JSON.stringify({ fontSize: 22, font: "consolas", theme: "light", panel: "output", split: 60 }));
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    expect((screen.getByRole("combobox", { name: "حجم الخط" }) as HTMLSelectElement).value).toBe("22");
    expect(tool().getAttribute("data-ide-theme")).toBe("light");
    fireEvent.change(code(), { target: { value: "class Secret {}" } });
    fireEvent.click(screen.getByRole("button", { name: "تكبير الخط" }));
    expect(localStorage.getItem(STUDIO_PREFS_KEY)).not.toContain("Secret");
  });
  it("the editor's font reaches the rich editor only when the studio gives one (every other editor unchanged)", () => {
    expect(editorPreferenceOptions(DEFAULT_EDITOR_PREFERENCES)).not.toHaveProperty("fontFamily");
    expect(editorPreferenceOptions({ ...DEFAULT_EDITOR_PREFERENCES, fontFamily: "Consolas, monospace" }).fontFamily).toBe("Consolas, monospace");
  });
});

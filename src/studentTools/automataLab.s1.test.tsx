// @vitest-environment happy-dom
// AUTO-S1 (docs/enterprise-automata-lab-a4.md §27) — «مختبر الآلات» as a STUDIO on a desktop in full screen:
//   • where: full screen AND a fine pointer only — the floating panel, and a phone or a tablet even in full screen, keep the stacked
//     layout exactly (its numbered sections, the drawing inside «الانتقالات»);
//   • the studio: one tool bar (kind, alphabet, example, «آلة جديدة», the readiness badge), a rail of panels, a divider, the drawing
//     (edited once — never drawn twice in the editor — or run step by step), a status bar; the sections' rules are the same;
//   • a teacher's level hides in the studio exactly what it hides in the stacked layout;
//   • the presentation choices (panel, divider) are kept on the device under one key, validated on read, and hold no machine.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import { DEFAULT_LAB_STUDIO_PREFS, LAB_SPLIT_MAX, LAB_SPLIT_MIN, LAB_STUDIO_PREFS_KEY, normalizeLabStudioPrefs, resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

beforeEach(() => resetLabStudioPrefsForTests());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetLabStudioPrefsForTests(); });
const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const lab = () => screen.getByTestId("tool-automataLab");
const studio = (config: Parameters<typeof AutomataLabTool>[0]["config"] = ALL) => { pointer(true); render(<AutomataLabTool config={config} full />); return lab(); };
const example = () => fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));
const railTabs = () => within(screen.getByRole("tablist", { name: "اللوحات" })).getAllByRole("tab").map(t => t.textContent);
const stored = () => JSON.parse(localStorage.getItem(LAB_STUDIO_PREFS_KEY) ?? "null");

describe("S1 — where the studio is", () => {
  it("the floating panel on a desktop: the stacked layout, numbered, the drawing inside «الانتقالات»", () => {
    pointer(true); render(<AutomataLabTool config={ALL} />);
    expect(lab().getAttribute("data-layout")).toBeNull();
    expect(screen.queryByRole("toolbar", { name: "أدوات المختبر" })).toBeNull();
    expect(screen.getByRole("heading", { name: "٣. الانتقالات" }).closest("section")!.contains(screen.getByTestId("alab-canvas"))).toBe(true);
    expect(screen.getByRole("heading", { name: "١٠. أدوات الكلمات" })).toBeTruthy();
  });
  it("a phone or a tablet in full screen: the stacked layout still (no drawing editor, the table is the way)", () => {
    pointer(false); render(<AutomataLabTool config={ALL} full />);
    expect(lab().getAttribute("data-layout")).toBeNull();
    expect(screen.queryByTestId("alab-splitter")).toBeNull();
    expect(screen.queryByTestId("alab-canvas")).toBeNull();
    expect(screen.getByRole("heading", { name: "١. الآلة" })).toBeTruthy();
    expect(localStorage.getItem(LAB_STUDIO_PREFS_KEY)).toBeNull();
  });
});

describe("S1 — the studio", () => {
  it("a tool bar, the rail's panels, «البناء» open, the drawing once in the stage, headings with no number", () => {
    const root = studio();
    expect(root.getAttribute("data-layout")).toBe("studio");
    const bar = screen.getByRole("toolbar", { name: "أدوات المختبر" });
    expect(within(bar).getByLabelText("نوع الآلة")).toBeTruthy();
    expect(within(bar).getByLabelText("الأبجدية Σ")).toBeTruthy();
    expect(railTabs()).toEqual(["البناء", "الفحوص", "كلمات كثيرة", "لغة آلتي", "الخوارزميات", "أدوات الكلمات"]);
    expect(screen.getByRole("tab", { name: "البناء" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("alab-pane-build").hidden).toBe(false);
    expect(screen.getByTestId("alab-pane-checks").hidden).toBe(true);
    expect(within(screen.getByTestId("alab-pane-build")).getByRole("heading", { name: "الحالات" })).toBeTruthy();
    expect(within(screen.getByTestId("alab-pane-build")).getByRole("region", { name: "جدول الانتقالات" })).toBeTruthy();
    expect(screen.getAllByTestId("alab-canvas").length).toBe(1);
    expect(screen.getByRole("region", { name: "الرسم" }).contains(screen.getByTestId("alab-canvas"))).toBe(true);
    expect(screen.getByTestId("alab-pane-build").contains(screen.getByTestId("alab-canvas"))).toBe(false);
    expect(screen.queryByRole("heading", { name: /^[٠-٩]+\. / })).toBeNull();
  });
  it("the kind and the alphabet are changed from the tool bar; the table and the status bar follow", () => {
    studio();
    fireEvent.change(screen.getByLabelText("الأبجدية Σ"), { target: { value: "0, 1" } });
    fireEvent.click(screen.getByRole("button", { name: "اعتمد الأبجدية" }));
    expect(within(screen.getByRole("region", { name: "جدول الانتقالات" })).getAllByRole("columnheader").map(h => h.textContent)).toEqual(["الحالة", "0", "1"]);
    fireEvent.change(screen.getByLabelText("نوع الآلة"), { target: { value: "NFA" } });
    expect(screen.getByTestId("alab-status").textContent).toContain("أوتومات منتهٍ غير حتمي");
    expect(screen.getByTestId("alab-status").textContent).toContain("Σ = {0, 1}");
    fireEvent.change(screen.getByLabelText("الأبجدية Σ"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "اعتمد الأبجدية" }));
    expect(screen.getByRole("alert").textContent).not.toBe("");
  });
  it("a rail tab opens its panel (kept on the device); the arrows move along the rail", () => {
    studio();
    fireEvent.click(screen.getByRole("tab", { name: "كلمات كثيرة" }));
    expect([screen.getByTestId("alab-pane-batch").hidden, screen.getByTestId("alab-pane-build").hidden]).toEqual([false, true]);
    expect(stored()).toEqual({ panel: "batch", split: DEFAULT_LAB_STUDIO_PREFS.split });
    fireEvent.keyDown(screen.getByRole("tab", { name: "كلمات كثيرة" }), { key: "ArrowDown" });
    expect(screen.getByRole("tab", { name: "لغة آلتي" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "لغة آلتي" }), { key: "ArrowUp" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "كلمات كثيرة" }), { key: "ArrowUp" });
    expect(screen.getByRole("tab", { name: "الفحوص" }).getAttribute("aria-selected")).toBe("true");
  });
  it("many words run in their panel while the drawing stays in sight; an edit clears the result as before", () => {
    studio(); example();
    fireEvent.click(screen.getByRole("tab", { name: "كلمات كثيرة" }));
    fireEvent.change(screen.getByLabelText(/^الكلمات/), { target: { value: "aa ab a" } });
    fireEvent.click(screen.getByRole("button", { name: "شغّل الكل" }));
    const rows = within(screen.getByRole("region", { name: "نتائج الكلمات" })).getAllByRole("row").slice(1).map(r => r.textContent);
    expect(rows).toEqual(["aa✓ تُقبل", "ab✗ تُرفض", "a✗ تُرفض"]);
    expect(screen.getByTestId("alab-canvas").closest("[hidden]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "البناء" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));
    expect(screen.queryByRole("region", { name: "نتائج الكلمات" })).toBeNull();
  });
  it("the drawing's two tabs: «الرسم والتعديل» (the editor), «التشغيل خطوة خطوة» (the book's player)", () => {
    studio(); example();
    const edit = screen.getByRole("tab", { name: "الرسم والتعديل" }), run = screen.getByRole("tab", { name: "التشغيل خطوة خطوة" });
    expect([edit.getAttribute("aria-selected"), run.getAttribute("aria-selected")]).toEqual(["true", "false"]);
    expect(screen.getByRole("button", { name: "الخطوة التالية", hidden: true }).closest("[hidden]")).not.toBeNull();
    fireEvent.click(run);
    expect(screen.getByTestId("alab-canvas").closest("[hidden]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "الخطوة التالية" })).toBeTruthy();
    expect(screen.getByTestId("save-drawing")).toBeTruthy();
    fireEvent.keyDown(run, { key: "ArrowLeft" });
    expect(edit.getAttribute("aria-selected")).toBe("true");
  });
  it("the readiness badge: ready, or what is missing — it opens «الفحوص»", () => {
    studio();
    const badge = screen.getByTestId("alab-ready");
    expect(badge.textContent).toBe("✓ الآلة جاهزة");
    expect(screen.getByTestId("alab-status").textContent).toContain("جاهزة للتشغيل");
    fireEvent.change(screen.getByLabelText("نوع الآلة"), { target: { value: "PDA" } });
    fireEvent.click(screen.getByRole("button", { name: /^إضافة انتقال/ }));   // a push with nothing to push: not a machine yet
    expect(badge.textContent).toMatch(/^الآلة غير جاهزة: ملاحظة واحدة$/);
    expect(screen.getByTestId("alab-status").textContent).toContain("غير جاهزة بعد");
    expect(screen.queryByTestId("alab-canvas")).toBeNull();
    fireEvent.click(badge);
    expect(screen.getByRole("tab", { name: "الفحوص" }).getAttribute("aria-selected")).toBe("true");
    expect(within(screen.getByTestId("alab-pane-checks")).getByText("الآلة غير جاهزة بعد:")).toBeTruthy();
  });
  it("the divider: Home / End are its limits, an arrow is a step; its place is kept on the device", () => {
    studio();
    const bar = screen.getByTestId("alab-splitter");
    expect(bar.getAttribute("aria-valuenow")).toBe(String(DEFAULT_LAB_STUDIO_PREFS.split));
    fireEvent.keyDown(bar, { key: "ArrowLeft" });                      // one step, the way the arrow points
    expect(Math.abs(Number(bar.getAttribute("aria-valuenow")) - DEFAULT_LAB_STUDIO_PREFS.split)).toBe(4);
    fireEvent.keyDown(bar, { key: "ArrowRight" });                     // and back
    expect(stored().split).toBe(DEFAULT_LAB_STUDIO_PREFS.split);
    fireEvent.keyDown(bar, { key: "End" });
    expect([bar.getAttribute("aria-valuenow"), stored().split]).toEqual([String(LAB_SPLIT_MAX), LAB_SPLIT_MAX]);
    fireEvent.keyDown(bar, { key: "Home" });
    expect(stored().split).toBe(LAB_SPLIT_MIN);
    expect((bar.parentElement as HTMLElement).style.getPropertyValue("--alab-split")).toBe(LAB_SPLIT_MIN + "%");
  });
});

describe("S1 — a teacher's level and the device's choices", () => {
  it("«runOnly» hides in the studio what it hides in the stacked layout: no language, no algorithms, no word tools, no course checks", () => {
    studio({ ...ALL, level: "runOnly" });
    expect(railTabs()).toEqual(["البناء", "الفحوص", "كلمات كثيرة"]);
    expect(screen.queryByTestId("alab-pane-language")).toBeNull();
    expect(screen.queryByTestId("alab-pane-algos")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "الفحوص" }));
    expect(screen.getByTestId("alab-pane-checks").textContent).toBe("الفحوص✓ الآلة جاهزة للتشغيل.");
    expect(screen.getByTestId("alab-status").textContent).not.toContain("كامل");
  });
  it("a panel kept from a wider lab that this level does not offer: «البناء» opens", () => {
    localStorage.setItem(LAB_STUDIO_PREFS_KEY, JSON.stringify({ panel: "algos", split: 50 }));
    studio({ ...ALL, level: "runOnly" });
    expect(screen.getByRole("tab", { name: "البناء" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("alab-splitter").getAttribute("aria-valuenow")).toBe("50");
  });
  it("the stored choices are validated on read and never hold the machine", () => {
    expect(normalizeLabStudioPrefs({ panel: "x", split: 999, machine: { states: ["q0"] } })).toEqual(DEFAULT_LAB_STUDIO_PREFS);
    expect(normalizeLabStudioPrefs("junk")).toEqual(DEFAULT_LAB_STUDIO_PREFS);
    expect(normalizeLabStudioPrefs({ panel: "words", split: 41.6 })).toEqual({ panel: "words", split: 42 });
    studio(); example();
    fireEvent.click(screen.getByRole("tab", { name: "الفحوص" }));
    expect(Object.keys(stored()).sort()).toEqual(["panel", "split"]);
    expect(localStorage.length).toBe(1);
  });
});

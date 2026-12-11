// @vitest-environment happy-dom
// AUTO-S5 (docs/enterprise-automata-lab-a4.md §30) — the studio's polish: contrast, medium screens, RTL.
//   • a label's tail may leave a narrow screen (CSS), its NAME never does: the example's button, «شغّل خطوة خطوة», «إنهاء التشغيل»;
//   • two presses on the divider give the panel its first width back (kept on the device);
//   • the style sheet: every S5 rule that touches the shared drawing or its tools is the studio's own (the stacked layout, the book's
//     activity and the exam's questions keep their look); a state at rest is drawn in the arrows' colour, the state a run is in is
//     not restyled; the arrows that point stand where they point; widths are the studio's own (container queries).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import AutomataLabTool from "./AutomataLabTool";
import { DEFAULT_LAB_STUDIO_PREFS, LAB_STUDIO_PREFS_KEY, resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

beforeEach(() => resetLabStudioPrefsForTests());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetLabStudioPrefsForTests(); });
const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const studio = () => { pointer(true); render(<AutomataLabTool config={ALL} full />); };
const stored = () => JSON.parse(localStorage.getItem(LAB_STUDIO_PREFS_KEY) ?? "null");
const tail = (el: HTMLElement) => el.querySelector(".alab-more")?.textContent;

describe("S5 — a label's tail may leave the screen, its name never does", () => {
  it("the example's button: named whole, the example's title in the tail", () => {
    studio();
    const open = screen.getByRole("button", { name: "افتح مثالًا: عدد a زوجي (أوتومات كامل)" });
    expect([open.getAttribute("aria-label"), open.getAttribute("title"), open.textContent, tail(open)])
      .toEqual(["افتح مثالًا: عدد a زوجي (أوتومات كامل)", "افتح مثالًا: عدد a زوجي (أوتومات كامل)", "افتح مثالًا: عدد a زوجي (أوتومات كامل)", ": عدد a زوجي (أوتومات كامل)"]);
    fireEvent.change(screen.getByTestId("alab-kind"), { target: { value: "TM" } });
    expect(screen.getByRole("button", { name: /^افتح مثالًا: كلمات من a طولها زوجي/ })).toBeTruthy();   // the name follows the machine's kind
    expect(tail(screen.getByText(/^علامة بداية الشريط/).closest("label") as HTMLElement)).toBe(" قبل الكلمة (كما في المادة)");
  });
  it("«شغّل خطوة خطوة» and «إنهاء التشغيل»: named whole, «خطوة خطوة» and «التشغيل» in the tails", () => {
    studio();
    const go = screen.getByRole("button", { name: "شغّل خطوة خطوة" });
    expect([go.getAttribute("aria-label"), tail(go), go.textContent]).toEqual(["شغّل خطوة خطوة", " خطوة خطوة", "▶ شغّل خطوة خطوة"]);
    fireEvent.click(go);
    const end = screen.getByRole("button", { name: "إنهاء التشغيل" });
    expect([end.getAttribute("aria-label"), tail(end), end.textContent]).toEqual(["إنهاء التشغيل", " التشغيل", "إنهاء التشغيل"]);
  });
  it("the stacked layout's buttons are as before (no tail)", () => {
    pointer(true); render(<AutomataLabTool config={ALL} />);
    const open = screen.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ });
    expect([open.getAttribute("aria-label"), open.querySelector(".alab-more")]).toEqual([null, null]);
  });
});

describe("S5 — the divider", () => {
  it("two presses give the panel its first width back, kept on the device", () => {
    studio();
    const divider = screen.getByTestId("alab-splitter");
    fireEvent.keyDown(divider, { key: "End" });
    expect(stored().split).not.toBe(DEFAULT_LAB_STUDIO_PREFS.split);
    fireEvent.doubleClick(divider);
    expect([stored().split, divider.getAttribute("aria-valuenow")]).toEqual([DEFAULT_LAB_STUDIO_PREFS.split, String(DEFAULT_LAB_STUDIO_PREFS.split)]);
    expect(divider.getAttribute("title")).toContain("نقرتان");
  });
});

describe("S5 — the style sheet", () => {
  const css = readFileSync("src/studentTools/automataLab.css", "utf8");
  const s5 = css.slice(css.indexOf("/* AUTO-S5"), css.indexOf("@media (max-width: 900px)"));
  // every `selector { … }` of the S5 block, the at-rules' own lines aside
  const rules = [...s5.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(m => ({ selectors: m[1].split(",").map(x => x.trim()).filter(Boolean), body: m[2] }));
  it("is found, and holds rules", () => { expect(s5.length).toBeGreaterThan(500); expect(rules.length).toBeGreaterThan(10); });
  it("every rule that touches the shared drawing or its tools is the studio's own", () => {
    const shared = rules.flatMap(r => r.selectors).filter(sel => /\.learning-|\.alab-canvas-|\.alab-nudge/.test(sel));
    expect(shared.length).toBeGreaterThan(5);
    for (const sel of shared) expect(sel.startsWith(".alab.is-studio ") || /^\.alab-(run-form|start|bar)\b/.test(sel), sel).toBe(true);   // the run's row, the first-steps card and the bar exist in the studio only
  });
  it("a state at rest and an accept state's ring are drawn in the arrows' colour; the state a run is in is not restyled", () => {
    const rest = rules.find(r => r.selectors.some(sel => sel.includes(".learning-automaton-circle")))!;
    expect(rest.selectors).toEqual([
      ".alab.is-studio .learning-automaton-state:not(.is-active) .learning-automaton-circle",
      ".alab.is-studio .learning-automaton-state:not(.is-active) .learning-automaton-ring",
    ]);
    expect(rest.body.replace(/\s+/g, "")).toBe("stroke:var(--eb-muted);");
    const book = readFileSync("src/learning/activities/activities.css", "utf8");
    expect(book).toContain(".learning-automaton-edge{ fill:none; stroke:var(--eb-muted);");                 // the arrows' colour is that token
    expect(book).toContain(".learning-automaton-circle{ fill:var(--eb-surface); stroke:var(--eb-border-strong);");   // the book's own look is untouched
  });
  it("the arrows that point stand where they point (the studio only)", () => {
    const nudge = rules.find(r => r.selectors.includes(".alab.is-studio .alab-nudge"))!;
    expect(nudge.body).toContain("direction: ltr");
  });
  it("widths are the studio's and the stage's own (the divider moves them): container queries, not the window's width", () => {
    expect(s5).toContain(".alab.is-studio { container: alab / inline-size; }");
    expect(s5).toContain(".alab-stage { container: alab-stage / inline-size; }");
    expect(s5.match(/@container alab(-stage)? \(max-width: \d+px\)/g)!.length).toBe(3);
    expect(s5).not.toMatch(/@media \((max|min)-width/);
    for (const r of rules.filter(x => x.selectors.some(sel => sel.includes(".alab-more")))) expect(r.body.replace(/\s+/g, "")).toBe("display:none;");
  });
  it("the open tab's mark is on a logical edge (the panel's side in either direction)", () => {
    const mark = rules.find(r => r.selectors.includes(".alab-rail-tab.is-active::before"))!;
    expect(mark.body).toContain("inset-inline-end: 0");
    expect(mark.body).not.toMatch(/\b(left|right)\b/);
  });
});

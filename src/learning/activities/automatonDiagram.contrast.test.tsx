// @vitest-environment happy-dom
// AUTO-S6 (docs/enterprise-automata-lab-a4.md §31; owner decision 2026-12-11) — S5's two fixes for EVERY automaton drawing and every
// drawing editor (the book's player and «صمّم الآلة», the exam's design and trace questions, the lab in both layouts):
//   • a state at rest and an accept state's second ring are drawn at 3:1 or more on the sheet, in the light and the dark look
//     (WCAG 1.4.11: the ring is what tells an accept state) — computed here from the design tokens the style sheet names;
//   • the state a run is in keeps the primary colour;
//   • the arrows that move a state stand where they point: «←» at the left, «→» at the right, whatever the page's direction.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import AutomataLabTool from "../../studentTools/AutomataLabTool";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const book = readFileSync("src/learning/activities/activities.css", "utf8");
const light = readFileSync("src/design-tokens.css", "utf8"), dark = readFileSync("src/design-tokens-dark.css", "utf8");
/** A token's colour in the light and the dark look (the dark sheet writes both: `light-dark(#light, #dark)`). */
function token(name: string): { light: string; dark: string } {
  const both = new RegExp("--" + name + ":\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)").exec(dark);
  const base = new RegExp("--" + name + ":\\s*(#[0-9a-f]{6})").exec(light);
  if (!both || !base) throw new Error("token not found: " + name);
  expect(both[1]).toBe(base[1]);                                                  // the two sheets agree on the light look
  return { light: both[1], dark: both[2] };
}
const lum = (hex: string) => { const f = (i: number) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
/** The token a rule of the book's sheet strokes with. */
const strokeOf = (selector: string) => {
  const rule = new RegExp(selector.replace(/[.]/g, "\\$&") + "\\{([^}]*)\\}").exec(book);
  if (!rule) throw new Error("rule not found: " + selector);
  return /stroke:var\(--([a-z0-9-]+)\)/.exec(rule[1])![1];
};

describe("S6 — an automaton's drawing: its lines at 3:1 or more, everywhere", () => {
  for (const [what, selector] of [["a state at rest", ".learning-automaton-circle"], ["an accept state's second ring", ".learning-automaton-ring"]] as const) {
    it(what + " is drawn at 3:1 or more on the sheet and on the page, light and dark", () => {
      const line = token(strokeOf(selector)), sheet = token("eb-surface"), page = token("eb-bg");
      for (const look of ["light", "dark"] as const) {
        expect(ratio(line[look], sheet[look]), what + " on the sheet, " + look).toBeGreaterThanOrEqual(3);
        expect(ratio(line[look], page[look]), what + " on the page, " + look).toBeGreaterThanOrEqual(3);
      }
    });
  }
  it("a state at rest is drawn in the arrows' colour; the state a run is in keeps the primary colour", () => {
    expect([strokeOf(".learning-automaton-circle"), strokeOf(".learning-automaton-ring")]).toEqual([strokeOf(".learning-automaton-edge"), strokeOf(".learning-automaton-edge")]);
    expect([strokeOf(".learning-automaton-state.is-active .learning-automaton-circle"), strokeOf(".learning-automaton-state.is-active .learning-automaton-ring")]).toEqual(["eb-primary", "eb-primary"]);
  });
  it("the measure itself: the colour the rings had (the border's) is under 3:1 — a border's colour is not a drawing's", () => {
    const was = token("eb-border-strong"), sheet = token("eb-surface");
    expect(ratio(was.light, sheet.light)).toBeLessThan(3);
    expect(ratio(was.dark, sheet.dark)).toBeLessThan(3);
  });
});

describe("S6 — the arrows that move a state stand where they point, in every drawing editor", () => {
  it("the editor's own sheet (the lab's two layouts, the book's activity, the exam's question): «←» first, «→» last, left to right", () => {
    const editor = readFileSync("src/studentTools/automataLabCanvas.css", "utf8");
    const rule = /^\.alab-nudge \{([^}]*)\}/m.exec(editor)!;
    expect(rule[1]).toMatch(/direction:\s*ltr/);
    vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
    render(<AutomataLabTool config={{ id: "automataLab", kinds: ["DFA"] }} />);      // the stacked layout: the editor as the book and the exam mount it
    const arrows = within(screen.getByRole("group", { name: /^انقل q0 خانة/ })).getAllByRole("button").map(b => [b.getAttribute("aria-label"), b.textContent]);
    expect(arrows).toEqual([["يسارًا", "←"], ["أعلى", "↑"], ["أسفل", "↓"], ["يمينًا", "→"]]);
  });
  it("the studio adds no rule of its own for either (one rule, one place)", () => {
    const lab = readFileSync("src/studentTools/automataLab.css", "utf8");
    expect(lab).not.toMatch(/learning-automaton-(circle|ring)/);
    expect(lab).not.toMatch(/\.alab-nudge \{[^}]*direction/);
  });
});

// @vitest-environment happy-dom
// «احفظ صورة PNG» of «مختبر الآلات» (AUTO-J1, docs/enterprise-automata-lab-a4.md §34) — the symbols on the arrows are in the picture.
// Defect (owner report 2026-12-11): the saved picture showed the states and their notes, and NO symbol on any arrow. An arrow's symbol is
// drawn with a halo: a wide stroke of the background's colour UNDER its letters (`paint-order: stroke`). The picture is a copy of the SVG
// with each element's paint written on it, and that copy carried the stroke without its order — so the stroke was painted over the letters.
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { svgMarkup } from "./drawingExport";

afterEach(() => { document.body.innerHTML = ""; });

/** The declarations of one rule of the lessons' stylesheet (the selector alone, exactly). */
function ruleOf(selector: string): Map<string, string> {
  const css = readFileSync("src/learning/activities/activities.css", "utf8");
  const at = css.indexOf("\n" + selector + "{");
  if (at < 0) throw new Error("no rule " + selector);
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  return new Map(body.split(";").map(d => d.trim()).filter(Boolean).map(d => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()] as [string, string]));
}
const styleOf = (markup: string, tag: string) => new RegExp("<" + tag + "\\b[^>]*style=\"([^\"]*)\"").exec(markup)?.[1] ?? "";

describe("the saved picture — a label drawn with a halo keeps its letters", () => {
  it("the copy carries `paint-order` with the stroke (else the halo is painted over the letters)", () => {
    document.body.innerHTML = '<svg viewBox="0 0 120 40" width="120" height="40"><text x="10" y="20" style="fill: rgb(20, 20, 40); stroke: rgb(255, 255, 255); stroke-width: 4px; paint-order: stroke">a,b</text></svg>';
    const { markup } = svgMarkup(document.querySelector("svg") as SVGSVGElement, "rgb(255, 255, 255)");
    const style = styleOf(markup, "text");
    expect(style).toMatch(/(^|;)stroke:\s*rgb\(255, 255, 255\)/);
    expect(style).toMatch(/(^|;)paint-order:\s*stroke/);
    expect(markup).toContain(">a,b</text>");
  });
  it("every paint the lessons' stylesheet gives an arrow's symbol is in the copy — the rule as it is written", () => {
    const rule = ruleOf(".learning-automaton-label");
    // the rule is the halo: letters over a stroke of the surface's colour
    expect(rule.get("paint-order")).toBe("stroke");
    expect(rule.get("stroke")).toBe("var(--eb-surface)");
    const inline = [...rule].map(([p, v]) => p + ": " + v.replace(/var\(--eb-surface\)/, "rgb(255, 255, 255)").replace(/var\(--eb-text\)/, "rgb(20, 20, 40)")).join("; ");
    document.body.innerHTML = '<svg viewBox="0 0 120 40" width="120" height="40"><g><path d="M0,0 L10,10"></path><text x="10" y="20">a</text></g></svg>';
    document.querySelector("text")!.setAttribute("style", inline);
    const style = styleOf(svgMarkup(document.querySelector("svg") as SVGSVGElement, "rgb(255, 255, 255)").markup, "text");
    const copied = new Set(style.split(";").map(d => d.slice(0, d.indexOf(":")).trim()));
    expect([...rule.keys()].filter(p => !copied.has(p))).toEqual([]);
  });
});

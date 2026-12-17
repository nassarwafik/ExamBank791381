// SP1 (owner request 2026-12-17) — the student portal in the toned card design. CSS only: these guards pin that the sheet is
// loaded AFTER student-portal-v2.css (so the UX-R14 block, the L.8 coarse block and their reader guards stay in that sheet,
// untouched), that every rule is scoped to the portal, token-only and logical-side only, that it keeps the status edges (it
// never resets the border width) and that reduced motion and forced colours fall back.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const portal = readFileSync(path.join(process.cwd(), "src", "StudentPortal.tsx"), "utf8");
const css = readFileSync(path.join(process.cwd(), "src", "student", "student-portal-cards.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const selectors = Array.from(css.matchAll(/(^|\})\s*([^{}@]+)\{/g)).map(m => m[2].trim()).filter(Boolean);

describe("SP1 — the toned student cards sheet", () => {
  it("is imported by the portal right after student-portal-v2.css, which it leaves unchanged", () => {
    const v2 = portal.indexOf('import "./student/student-portal-v2.css"');
    const sp1 = portal.indexOf('import "./student/student-portal-cards.css"');
    expect(v2).toBeGreaterThan(-1);
    expect(sp1).toBeGreaterThan(v2);
    expect(readFileSync(path.join(process.cwd(), "src", "student", "student-portal-v2.css"), "utf8")).not.toContain("SP1");
  });

  it("scopes every rule to the portal (.eb-sp-v2 or the KPI cards)", () => {
    expect(selectors.length).toBeGreaterThan(5);
    for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) expect(part.trim(), sel).toMatch(/^\.eb-sp-(v2|kpis|kpi)\b/);
  });

  it("uses tokens only, logical sides only, and never resets a status edge's width", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/(margin|padding|border)-(left|right)|\b(left|right)\s*:/);
    const edged = Array.from(css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)).filter(m => /eb-sp-(task|now-item)\b/.test(m[1]));
    expect(edged.length).toBeGreaterThan(2);
    for (const [, sel, body] of edged) expect(body, sel).not.toMatch(/(^|[;\s])border(-inline-start)?(-width)?\s*:/);
    expect(css).not.toMatch(/\b(z-index|position)\s*:/);
  });

  it("tones the four KPI cards and the task states the portal already sets", () => {
    for (const k of ["is-now", "is-review", "is-average", "is-stage"]) expect(css).toContain(".eb-sp-kpi." + k);
    for (const s of ["dash-inProgress", "dash-awaitingReview", "dash-completed", "dash-scheduled", "dash-closedUnsubmitted"]) expect(css).toContain(s);
  });

  it("falls back under reduced motion and forced colours", () => {
    const rm = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(rm).toMatch(/transition:\s*none/);
    expect(rm).toMatch(/transform:\s*none/);
    expect(css).toMatch(/forced-colors:\s*active[\s\S]*CanvasText/);
  });
});

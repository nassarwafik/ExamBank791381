// SP2 (owner request 2026-12-17) — the student's «التقدّم» page and «إنجازات الصف» in the toned card design. CSS only: these
// guards pin that both components load the sheet, that every rule is scoped to the progress section or the class feed (the
// `.eb-sp-stage` name is shared with the projects' stage list, so the path is reached only through `.eb-sp-progress`), that
// the five point sources keep their order (no `order`, no dense packing), that the student's own post stays green and the
// highlighted post keeps its primary ring, that it is token-only and logical-side only, and that reduced motion and forced
// colours fall back. The pinned phone rules of student-portal-v2.css (UX-S4) are not touched.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (...p: string[]) => readFileSync(path.join(process.cwd(), "src", ...p), "utf8");
const css = read("student", "student-progress-cards.css").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = Array.from(css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)).map(m => ({ sel: m[1].trim(), body: m[2] }));
const body = (sel: string) => { const r = rules.find(x => x.sel === sel); expect(r, sel).toBeTruthy(); return r!.body; };

describe("SP2 — the toned progress sheet", () => {
  it("is loaded by the progress section and by the class feed", () => {
    expect(read("student", "StudentProgressSection.tsx")).toContain('import "./student-progress-cards.css"');
    expect(read("student", "AchievementFeed.tsx")).toContain('import "./student-progress-cards.css"');
  });

  it("scopes every rule to the progress section or the class feed; the shared stage name only through the section", () => {
    expect(rules.length).toBeGreaterThan(10);
    for (const { sel } of rules) for (const part of sel.split(/,(?![^(]*\))/)) {
      expect(part.trim(), sel).toMatch(/^\.eb-sp-v2 \.eb-sp-(progress|feed)\b/);
      if (/\.eb-sp-stage\b/.test(part)) expect(part, sel).toMatch(/\.eb-sp-progress /);
    }
  });

  it("keeps the order of the five point sources and of every list", () => {
    expect(body(".eb-sp-v2 .eb-sp-progress .eb-sp-strength-breakdown.eb-sp-strength-breakdown")).toMatch(/display:\s*grid/);
    expect(css).not.toMatch(/dense|\border\s*:/);
  });

  it("keeps the student's own post green and the highlighted post's primary ring", () => {
    expect(body(".eb-sp-v2 .eb-sp-feed .eb-sp-feed-item.is-own")).toMatch(/--fd-tone:\s*var\(--eb-success\)/);
    const hl = body(".eb-sp-v2 .eb-sp-feed .eb-sp-feed-item.eb-sp-feed-item.is-highlighted");
    expect(hl).toMatch(/border-color:\s*var\(--eb-primary\)/);
    expect(hl).toMatch(/box-shadow:\s*0 0 0 2px var\(--eb-primary-050\)/);
  });

  it("uses tokens only and logical sides only; never repeats the pinned phone rules", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/(margin|padding|border)-(left|right)|\b(left|right)\s*:/);
    expect(css).not.toMatch(/max-width:\s*639px|grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  });

  it("falls back under reduced motion and forced colours", () => {
    const rm = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(rm).toMatch(/transition:\s*none/);
    expect(rm).toMatch(/transform:\s*none/);
    expect(css).toMatch(/forced-colors:\s*active[\s\S]*CanvasText/);
  });
});

// ST1 (owner request 2026-12-17) — «أدوات الطالب» as a grid of toned cards. CSS only: these guards pin that the editor loads the
// sheet, that every rule is scoped to the tools panel, token-only and logical-side only, that the grid never reorders the tools
// (no dense packing, no `order`: the reading order is the DOM order), that a switched-on tool takes the primary tone with a start
// edge, and that reduced motion and forced colours fall back.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const editor = readFileSync(path.join(process.cwd(), "src", "studentTools", "StudentToolsEditor.tsx"), "utf8");
const css = readFileSync(path.join(process.cwd(), "src", "studentTools", "student-tools-cards.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = Array.from(css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)).map(m => ({ sel: m[1].trim(), body: m[2] }));

describe("ST1 — the student tools cards sheet", () => {
  it("is imported by the tools editor", () => {
    expect(editor).toContain('import "./student-tools-cards.css"');
  });

  it("scopes every rule to the tools panel", () => {
    expect(rules.length).toBeGreaterThan(5);
    for (const { sel } of rules) for (const part of sel.split(/,(?![^(]*\))/)) expect(part.trim(), sel).toMatch(/^\.sb-student-tools\b/);
  });

  it("lays the tools on a grid that never reorders them", () => {
    const list = rules.find(r => r.sel === ".sb-student-tools .sb-tools-list.sb-tools-list")!;
    expect(list.body).toMatch(/display:\s*grid/);
    expect(list.body).toMatch(/repeat\(auto-fill, minmax\(min\(100%, \d+px\), 1fr\)\)/);
    expect(css).not.toMatch(/dense|\border\s*:/);
  });

  it("marks a switched-on tool with the primary tone and a start edge", () => {
    const on = rules.find(r => r.sel === ".sb-student-tools .sb-tools-list > .sb-tool.sb-tool.is-on")!;
    expect(on.body).toMatch(/border-inline-start:\s*4px solid var\(--eb-primary\)/);
    expect(on.body).toMatch(/padding-inline-start:\s*calc\(var\(--eb-space-3\) - 3px\)/);
  });

  it("uses tokens only and logical sides only; falls back under reduced motion and forced colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/(margin|padding|border)-(left|right)|\b(left|right)\s*:/);
    const rm = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(rm).toMatch(/transition:\s*none/);
    expect(rm).toMatch(/transform:\s*none/);
    expect(css).toMatch(/forced-colors:\s*active[\s\S]*CanvasText/);
  });
});

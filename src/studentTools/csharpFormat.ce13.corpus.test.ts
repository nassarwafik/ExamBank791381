import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { formatCSharp } from "./csharpFormat";

// CE13 (docs/enterprise-csharp-editor-review-ce.md §23) — «تنسيق» over every C# program of the course content in the repository: it never
// adds or removes a line, never changes a line's text apart from its leading and trailing spaces, and formatting twice is formatting
// once. (A program's formatting by the book's authors may differ from this one's — those lines only move their indentation.)

const root = path.resolve(__dirname, "../..");
const dirs = ["api/src/data", "src/learning/content"].map(d => path.join(root, d));
const programs: { where: string; source: string }[] = [];
const walk = (v: unknown, where: string) => {
  if (typeof v === "string") { if (v.includes("\n") && /\b(?:class|static\s+void|static\s+int)\b/.test(v) && v.includes("{") && v.includes(";")) programs.push({ where, source: v }); }
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, where + "[" + i + "]"));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, where + "." + k);
};
for (const dir of dirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir, { recursive: true }) as string[]) {
    if (!f.endsWith(".json")) continue;
    try { walk(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), path.relative(root, path.join(dir, f))); } catch { /* not JSON content */ }
  }
}

describe("CE13 — formatCSharp over the course's C# programs", () => {
  it("there are programs to check", () => { expect(programs.length).toBeGreaterThan(100); });
  it("the same lines (only their leading / trailing spaces), the same number of lines; twice is once", () => {
    for (const p of programs) {
      const out = formatCSharp(p.source);
      const a = p.source.split("\n"), b = out.split("\n");
      expect(b.length, p.where).toBe(a.length);
      b.forEach((line, i) => expect(line.trim(), p.where + " line " + (i + 1)).toBe(a[i].trim()));
      expect(formatCSharp(out), p.where).toBe(out);
    }
  });
  it("a program its authors indented in fours from column 1 comes back as it was (only spaces at lines' ends removed)", () => {
    const fours = programs.filter(p => p.source.split("\n").every(l => !l.trim() || (l.length - l.trimStart().length) % 4 === 0 && !/^ *\t/.test(l))
      && !/^\s/.test(p.source.split("\n").find(l => l.trim()) ?? ""));
    expect(fours.length).toBeGreaterThan(500);
    for (const p of fours) expect(formatCSharp(p.source), p.where).toBe(p.source.split("\n").map(l => l.replace(/\s+$/, "")).join("\n"));
  });
});

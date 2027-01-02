import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Phase 20G — BUNDLE hygiene (§17). The certification harness, fixtures and scripted-model helpers are TEST code: no production module may
// import them (so they can never reach any bundle), the heavy surfaces stay behind lazy edges (the bundle guard proves it on every build:
// AI composer, Monaco, SmartSim runtime, composite, presentation — measured 124.1 KB baseline → 124.2 KB head gzip initial graph), and the
// initial-graph budget is NOT raised by this phase (125 KB, unchanged since Phase 8E-5).
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

describe("20G bundle hygiene", () => {
  // the guard runs main() on import (and needs a built dist/), so its source is read as text, like every other guard pin
  it("the initial JS gzip budget is unchanged (125 KB)", () => { expect(fs.readFileSync(path.join(repo, "scripts/check-bundle-budget.mjs"), "utf8")).toMatch(/^export const INITIAL_JS_GZIP_BUDGET_KB = 125;$/m); });
  it("no production module (src/** non-test, api/src/**) imports the certification harness, fixtures or the scripted-model test helpers", () => {
    const prod = [...walk(path.join(repo, "src")), ...walk(path.join(repo, "api/src"))].filter(f => /\.(t|j)sx?$/.test(f) && !/\.test\.|[\\/]testing[\\/]/.test(f));
    const TEST_CODE = /certification-20g|certification20g|aiComposer\/testing|api\/tests\/|\/testing\/composer/;
    const imports = text => text.split("\n").filter(l => /^\s*(import\b|export\b[^;]*\bfrom\b|.*\brequire\(|.*\bimport\()/.test(l));
    // FU2 — a statement split over several lines (`import {\n  a,\n} from "../api/tests/…"`, the same for `export … from`, and
    // `require(` / `import(` with the path on the next line) escaped the per-line test: its first line names no test code and its last
    // line does not start with import/export. These patterns read whole statements from the file text: a static import or re-export up
    // to its `from "…"` (no `;` inside, so it never runs past the statement), a side-effect import, and a call whose argument is a string.
    // Review Fix 1 (INFO): the gap before `from` is bounded (4000 characters, far above any import statement it scans: the longest
    // today is 116 characters) so a huge file of semicolon-free `export` lines cannot make the lazy scan quadratic.
    const STATEMENTS = [/^[ \t]*(?:import|export)\b[^;]{0,4000}?\bfrom\s*(["'`])[^"'`]*\1/gm, /^[ \t]*import\s*(["'`])[^"'`]*\1/gm, /\b(?:require|import)\s*\(\s*(["'`])[^"'`]*\1\s*\)/g];
    const statements = text => STATEMENTS.flatMap(re => [...text.matchAll(re)].map(m => m[0]));
    // TR1 — an offending import line holds one of these names, so a file whose text holds none of them cannot offend: only the
    // others are split into lines (the per-line test over ~45 MB of production source was most of this case's time).
    const offenders = prod.filter(f => { const text = fs.readFileSync(f, "utf8"); return TEST_CODE.test(text) && [...imports(text), ...statements(text)].some(l => TEST_CODE.test(l)); });
    expect(offenders.map(f => path.relative(repo, f))).toEqual([]);
  });
  it("the AI composer dialog is reached ONLY through a lazy edge (the bundle guard checks every built chunk; this pins the source edge)", () => {
    const prod = walk(path.join(repo, "src")).filter(f => /\.(t|j)sx?$/.test(f) && !/\.test\./.test(f) && !f.endsWith("AiExamComposerDialog.tsx"));
    const users = prod.filter(f => fs.readFileSync(f, "utf8").includes("AiExamComposerDialog"));
    expect(users.length).toBeGreaterThan(0);
    for (const f of users) expect(fs.readFileSync(f, "utf8"), path.relative(repo, f)).not.toMatch(/^import [^;]*from "[^"]*AiExamComposerDialog"/m);
  });
});

// BGR1 — «بجروتي+»: the engine the API will compute with (docs/enterprise-bagrut-bgr-plan.md §5: one source for the web app and
// the API, the API's result authoritative).
//
//   1. the COMPILED engine (api/src/lib/shared-finalization/bagrut/, generated from src/bagrut/ and drift-guarded by
//      shared-finalization-drift-14a) gives the expected result for every student and subject of the synthetic workbook — the same
//      expectations the TypeScript source is held to in src/bagrut/engine/fixture.bgr1.test.ts;
//   2. the engine is PURE: its sources import only each other and use no clock, randomness, environment, network or storage — so
//      the same inputs always give the same outputs, and no AI feature or I/O can be reached from it.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const engine = require("../src/lib/shared-finalization/bagrut/engine/index.js");
const { SEED_RULE_SET } = require("../src/lib/shared-finalization/bagrut/seedRuleSet.js");
const expected = JSON.parse(readFileSync(join(HERE, "fixtures", "bagrut", "expected.json"), "utf8"));

describe("BGR1 — the compiled engine (the API's)", () => {
  const C = engine.compileRuleSet(SEED_RULE_SET);
  it("every subject of every student of the synthetic workbook, from the recorded grades and statuses", () => {
    let subjects = 0;
    for (const student of expected.students) {
      const grades = {};
      for (const [key, exam] of Object.entries(student.grades)) grades[key] = [{ attemptId: "wb", status: "graded", exam }];
      for (const [key, status] of Object.entries(student.statuses)) grades[key] = [{ attemptId: "wb", status }];
      for (const [subjectId, want] of Object.entries(student.subjects)) {
        const at = student.sheet + "!" + student.row + " " + subjectId;
        const r = engine.subjectResult(C, subjectId, grades);
        expect({ at, state: r.state, final: r.final, passed: r.passed, missing: r.missing, weightedSoFarMicro: r.weightedSoFarMicro, coveredWeightPermille: r.coveredWeightPermille })
          .toEqual({ at, state: want.state, final: want.final, passed: want.passed, missing: want.missing, weightedSoFarMicro: want.weightedSoFarMicro, coveredWeightPermille: want.coveredWeightPermille });
        const required = engine.requiredGrade(C, subjectId, grades);
        expect({ at, kind: required.kind, grade: required.grade ?? null }).toEqual({ at, kind: want.required.kind, grade: want.required.grade ?? null });
        subjects++;
      }
    }
    expect(subjects).toBe(527);
  });
  it("the brief's worked example, through the compiled engine", () => {
    const alt = [{ attemptId: "b", status: "graded", exam: 85 }];
    expect(engine.subjectResult(C, "ict", { "ict.ext": [{ attemptId: "a", status: "graded", exam: 41 }], "ict.alt": alt }).final).toBe(54);
    expect(engine.subjectResult(C, "ict", { "ict.ext": [{ attemptId: "a", status: "graded", exam: 42 }], "ict.alt": alt }).final).toBe(55);
    expect(engine.requiredGrade(C, "ict", { "ict.alt": alt })).toMatchObject({ kind: "required", grade: 42 });
  });
});

describe("BGR1 — the engine is pure", () => {
  const SRC = join(ROOT, "src", "bagrut");
  const files = [];
  const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) walk(join(dir, e.name)); else if (e.name.endsWith(".ts") && !e.name.includes(".test.")) files.push(join(dir, e.name)); } };
  walk(SRC);
  const code = file => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  it("its sources import nothing but each other", () => {
    // BGR50 added assumed.ts: «what if», moved here from the teacher's screen; it reaches only grades and rules.
    // BGR53 added holds.ts: what holds a certificate back, moved here from the coordinator's dashboard; types only, from certificate and rules.
    // BGR4 added the workbook reading (import/workbook.ts): pure too, and it reaches only the engine.
    expect(files.map(f => f.slice(SRC.length + 1)).sort()).toEqual(["engine/assumed.ts", "engine/certificate.ts", "engine/grades.ts", "engine/holds.ts", "engine/index.ts", "engine/required.ts", "engine/rules.ts", "import/workbook.ts", "seedRuleSet.ts"]);
    for (const file of files) {
      const imports = [...code(file).matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map(m => m[1]);
      expect({ file: file.slice(SRC.length + 1), outside: imports.filter(i => !/^\.\/(rules|grades|required|certificate|assumed|holds|engine\/rules)$/.test(i) && !/^\.\.\/engine\/(rules|grades|certificate)$/.test(i)) }).toEqual({ file: file.slice(SRC.length + 1), outside: [] });
    }
  });
  it("no clock, randomness, environment, network, storage or dynamic code", () => {
    const FORBIDDEN = /\b(Date|Math\.random|performance|process|globalThis|window|document|fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|require|eval|Function|setTimeout|setInterval|crypto|navigator|console)\b|\bimport\s*\(/;
    for (const file of files) expect({ file: file.slice(SRC.length + 1), hit: (code(file).match(FORBIDDEN) || [null])[0] }).toEqual({ file: file.slice(SRC.length + 1), hit: null });
  });
  it("no floating-point shortcut in the arithmetic: the only divisions are the two exact ones of roundHalfUp", () => {
    const divisions = {};
    for (const name of ["grades.ts", "required.ts", "certificate.ts", "assumed.ts"]) {
      const text = code(join(SRC, "engine", name));
      expect({ name, hit: (text.match(/Math\.(round|floor|ceil|trunc)|toFixed|parseFloat|parseInt|Number\(/) || [null])[0] }).toEqual({ name, hit: null });
      divisions[name] = text.split("\n").filter(line => /\s\/\s/.test(line)).map(line => line.trim());
    }
    expect(divisions).toEqual({
      "grades.ts": ["const shifted = numerator + denominator / 2;", "return (shifted - (shifted % denominator)) / denominator;"],
      "required.ts": [], "certificate.ts": [], "assumed.ts": []
    });
  });
});

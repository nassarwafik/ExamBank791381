// H1-2 (docs/enterprise-h1-2-index-safety-framework.md §8) — the mutation campaign scripts/mutate-h12.mjs stays VALID: enough index and
// comparator mutants, unique ids, every anchor matching its file exactly once (a stale anchor would make a mutant INVALID, never
// silently «killed»), and its suite is the framework's test file. This file is deliberately OUTSIDE the campaign's suite: an anchor
// check inside it would fail for every planted mutant and kill each one without the comparator.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MUTANTS, TESTS } from "./mutate-h12.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("H1-2 — the index-safety mutation campaign is valid", () => {
  it("at least 10 index mutants and 10 comparator mutants, with unique ids", () => {
    expect(MUTANTS.filter(m => m.id.startsWith("H12-IX")).length).toBeGreaterThanOrEqual(10);
    expect(MUTANTS.filter(m => m.id.startsWith("H12-C")).length).toBeGreaterThanOrEqual(10);
    expect(new Set(MUTANTS.map(m => m.id)).size).toBe(MUTANTS.length);
  });

  it("every anchor matches its file exactly once, and every replacement changes it", () => {
    for (const m of MUTANTS) {
      expect(m.edits.length, m.id).toBeGreaterThan(0);
      for (const e of m.edits) {
        const text = readFileSync(path.join(ROOT, e.file), "utf8");
        expect(text.split(e.find).length - 1, m.id + " in " + e.file).toBe(1);
        expect(e.replace, m.id).not.toBe(e.find);
      }
    }
  });

  it("index mutants are planted in the reference index, comparator mutants in the comparator; the suite is the framework's test file only", () => {
    for (const m of MUTANTS) {
      const want = m.id.startsWith("H12-IX") ? "api/tests/helpers/index-safety/reference-index.js" : "api/src/lib/index-safety/membership-index-comparator.js";
      expect(m.edits.every(e => e.file === want), m.id).toBe(true);
    }
    expect(TESTS).toEqual(["api/tests/index-safety-framework-h12.test.js"]);
  });
});

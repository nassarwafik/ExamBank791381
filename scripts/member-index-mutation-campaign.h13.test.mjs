// H1-3 (docs/enterprise-h1-3-membership-index.md §10) — the mutation campaign scripts/mutate-h13.mjs stays VALID: the planted defect
// classes the phase requires, unique ids, every anchor matching its file exactly once (a stale anchor makes a mutant INVALID, never
// silently «killed»), and its suites are the H1-3 test files. Deliberately OUTSIDE the campaign's suites (an anchor check inside them
// would kill every mutant without the index's own tests).
import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MUTANTS, TESTS, backupDirFor, writeBackup, restoreFromBackup } from "./mutate-h13.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB = "api/src/lib/member-index.js", CMP = "api/src/lib/index-safety/membership-index-comparator.js";

describe("H1-3 — the member-index mutation campaign is valid", () => {
  it("covers every required defect class, with unique ids", () => {
    expect(new Set(MUTANTS.map(m => m.id)).size).toBe(MUTANTS.length);
    const what = MUTANTS.map(m => m.what).join("\n");
    for (const kind of ["dropped member update", "skipped ETag condition", "swallowed error", "inverted fallback", "token is ignored", "archived student is dropped", "moved out", "unwired"]) expect(what, kind).toContain(kind);
    expect(MUTANTS.filter(m => m.id.startsWith("H13-M")).length).toBeGreaterThanOrEqual(15);
    expect(MUTANTS.filter(m => m.id.startsWith("H13-W")).length).toBeGreaterThanOrEqual(3);
    expect(MUTANTS.filter(m => m.id.startsWith("H13-C")).length).toBeGreaterThanOrEqual(5);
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

  it("library mutants are planted in the library, comparator mutants in the comparator, writer mutants in api/src; the suites are the H1-3 files", () => {
    for (const m of MUTANTS) {
      if (m.id.startsWith("H13-M")) expect(m.edits.every(e => e.file === LIB), m.id).toBe(true);
      else if (m.id.startsWith("H13-C")) expect(m.edits.every(e => e.file === CMP), m.id).toBe(true);
      else expect(m.edits.every(e => e.file.startsWith("api/src/") && e.file !== LIB && e.file !== CMP), m.id).toBe(true);
    }
    expect(TESTS).toEqual(["api/tests/member-index-h13.test.js", "api/tests/member-index-handlers-h13.test.js", "api/tests/membership-comparator-recs-h13.test.js", "api/tests/member-index-bagrut-h13.test.js"]);
    for (const t of TESTS) expect(existsSync(path.join(ROOT, t)), t).toBe(true);
  });

  it("the crash backup is keyed by the checkout and restores only over the original or one of the campaign's own mutants", () => {
    const sandbox = mkdtempSync(path.join(tmpdir(), "h13-backup-test-"));
    try {
      const checkout = name => { const dir = path.join(sandbox, name); mkdirSync(path.dirname(path.join(dir, LIB)), { recursive: true }); writeFileSync(path.join(dir, LIB), readFileSync(path.join(ROOT, LIB))); return dir; };
      const a = checkout("a"), b = checkout("b"), base = path.join(sandbox, "tmp");
      expect(backupDirFor(a, base)).not.toBe(backupDirFor(b, base));
      expect(path.basename(backupDirFor(a, base))).toMatch(/^h13-member-index-mutation-backup-/);
      const original = readFileSync(path.join(a, LIB));
      const m1 = MUTANTS.find(m => m.id === "H13-M1").edits[0];
      const deadPid = spawnSync(process.execPath, ["-e", ""]).pid;
      writeBackup(a, backupDirFor(a, base), [[LIB, original]], deadPid);
      writeFileSync(path.join(a, LIB), original.toString("utf8").replace(m1.find, () => m1.replace));
      expect(restoreFromBackup(b, backupDirFor(a, base)).refused).toMatch(/another checkout/);
      expect(restoreFromBackup(a, backupDirFor(a, base))).toEqual({ restored: 1 });
      expect(readFileSync(path.join(a, LIB)).equals(original)).toBe(true);
      writeBackup(a, backupDirFor(a, base), [[LIB, original]], deadPid);
      writeFileSync(path.join(a, LIB), "// an edit the campaign never makes\n");
      expect(restoreFromBackup(a, backupDirFor(a, base)).refused).toMatch(/neither its backed-up original nor one of the campaign's mutants/);
      expect(readFileSync(path.join(a, LIB), "utf8")).toBe("// an edit the campaign never makes\n");
    } finally { rmSync(sandbox, { recursive: true, force: true }); }
  });
});

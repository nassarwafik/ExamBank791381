// H1-4 (docs/enterprise-h1-4-index-reads.md §9) — the mutation campaign scripts/mutate-h14.mjs stays VALID: the planted defect classes the
// phase requires (one fallback condition per mutant, `complete` for `settled`, a skipped per-document check, a shadow failure leaking, the
// teacher-wide listing wired, the mode parse inverted, «@unowned» not resolved, a population dropped), unique ids, every anchor matching
// its file exactly once (a stale anchor makes a mutant INVALID, never silently «killed»), and its suites are the H1-4 test files.
// Deliberately OUTSIDE the campaign's suites (an anchor check inside them would kill every mutant without the reads' own tests).
import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MUTANTS, TESTS, backupDirFor, writeBackup, restoreFromBackup } from "./mutate-h14.mjs";
import { MUTANTS as H13_MUTANTS } from "./mutate-h13.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const READS = "api/src/lib/member-index-reads.js";

describe("H1-4 — the teacher-reads mutation campaign is valid", () => {
  it("covers every required defect class, with unique ids (and none shared with H1-3)", () => {
    expect(new Set(MUTANTS.map(m => m.id)).size).toBe(MUTANTS.length);
    const ids = new Set(H13_MUTANTS.map(m => m.id));
    for (const m of MUTANTS) expect(ids.has(m.id), m.id).toBe(false);
    const what = MUTANTS.map(m => m.what).join("\n");
    for (const kind of ["fallback condition removed", "complete accepted instead of settled", "per-document check skipped", "shadow failure leaks", "listStudents wired to the index with no classId", "mode parse inverted", "@unowned not resolved", "moved-out population dropped", "archived population dropped"]) expect(what, kind).toContain(kind);
    // one fallback condition per mutant, every reason of the trust gate and the lookups
    expect(MUTANTS.filter(m => m.id.startsWith("H14-F")).length).toBeGreaterThanOrEqual(14);
    for (const reason of ["maintenanceOff", "notSettled", "repairPredatesReads", "maintenanceWasOff", "quarantined", "entryMissing", "entryMalformed", "nonCanonicalKey", "singleTenant", "nonCanonicalTenant", "stateUnavailable", "storageError"]) {
      expect(MUTANTS.some(m => m.id.startsWith("H14-F") && m.edits.some(e => e.find.includes(reason))), reason).toBe(true);
    }
  });

  it("every anchor matches its file exactly once, and every replacement changes it", () => {
    for (const m of MUTANTS) {
      expect(m.edits.length, m.id).toBe(1);
      for (const e of m.edits) {
        const text = readFileSync(path.join(ROOT, e.file), "utf8");
        expect(text.split(e.find).length - 1, m.id + " in " + e.file).toBe(1);
        expect(e.replace, m.id).not.toBe(e.find);
      }
    }
  });

  it("mutants are planted in api/src only; the suites are the H1-4 files", () => {
    for (const m of MUTANTS) expect(m.edits.every(e => e.file.startsWith("api/src/")), m.id).toBe(true);
    expect(MUTANTS.filter(m => m.edits.some(e => e.file === READS)).length).toBeGreaterThanOrEqual(18);
    expect(TESTS).toEqual(["api/tests/member-index-reads-h14.test.js", "api/tests/member-index-reads-off-h14.test.js", "api/tests/member-index-reads-owner-h14.test.js", "api/tests/read-cost-member-index-h14.test.js"]);
    for (const t of TESTS) expect(existsSync(path.join(ROOT, t)), t).toBe(true);
  });

  it("the crash backup is keyed by the checkout and restores only over the original or one of the campaign's own mutants", () => {
    const sandbox = mkdtempSync(path.join(tmpdir(), "h14-backup-test-"));
    try {
      const checkout = name => { const dir = path.join(sandbox, name); mkdirSync(path.dirname(path.join(dir, READS)), { recursive: true }); writeFileSync(path.join(dir, READS), readFileSync(path.join(ROOT, READS))); return dir; };
      const a = checkout("a"), b = checkout("b"), base = path.join(sandbox, "tmp");
      expect(backupDirFor(a, base)).not.toBe(backupDirFor(b, base));
      expect(path.basename(backupDirFor(a, base))).toMatch(/^h14-member-index-reads-mutation-backup-/);
      const original = readFileSync(path.join(a, READS));
      const f1 = MUTANTS.find(m => m.id === "H14-F1").edits[0];
      const deadPid = spawnSync(process.execPath, ["-e", ""]).pid;
      writeBackup(a, backupDirFor(a, base), [[READS, original]], deadPid);
      writeFileSync(path.join(a, READS), original.toString("utf8").replace(f1.find, () => f1.replace));
      expect(restoreFromBackup(b, backupDirFor(a, base)).refused).toMatch(/another checkout/);
      expect(restoreFromBackup(a, backupDirFor(a, base))).toEqual({ restored: 1 });
      expect(readFileSync(path.join(a, READS)).equals(original)).toBe(true);
      writeBackup(a, backupDirFor(a, base), [[READS, original]], deadPid);
      writeFileSync(path.join(a, READS), "// an edit the campaign never makes\n");
      expect(restoreFromBackup(a, backupDirFor(a, base)).refused).toMatch(/neither its backed-up original nor one of the campaign's mutants/);
      expect(readFileSync(path.join(a, READS), "utf8")).toBe("// an edit the campaign never makes\n");
    } finally { rmSync(sandbox, { recursive: true, force: true }); }
  });
});

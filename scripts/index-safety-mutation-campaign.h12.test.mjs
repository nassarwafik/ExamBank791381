// H1-2 (docs/enterprise-h1-2-index-safety-framework.md §8) — the mutation campaign scripts/mutate-h12.mjs stays VALID: enough index and
// comparator mutants, unique ids, every anchor matching its file exactly once (a stale anchor would make a mutant INVALID, never
// silently «killed»), and its suite is the framework's test file. This file is deliberately OUTSIDE the campaign's suite: an anchor
// check inside it would fail for every planted mutant and kill each one without the comparator. It also proves the campaign's crash
// backup restores only into the checkout it came from, and only over the original or one of the campaign's own mutants.
import { describe, it, expect } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MUTANTS, TESTS, backupDirFor, writeBackup, restoreFromBackup } from "./mutate-h12.mjs";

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

  it("the crash backup is keyed by the checkout and restores only its own originals over the campaign's own mutants", () => {
    const CMP = "api/src/lib/index-safety/membership-index-comparator.js", REF = "api/tests/helpers/index-safety/reference-index.js";
    const sandbox = mkdtempSync(path.join(tmpdir(), "h12-backup-test-"));
    try {
      const checkout = name => {
        const dir = path.join(sandbox, name);
        for (const file of [CMP, REF]) { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), readFileSync(path.join(ROOT, file))); }
        return dir;
      };
      const a = checkout("a"), b = checkout("b"), base = path.join(sandbox, "tmp");
      expect(backupDirFor(a, base)).toBe(backupDirFor(a, base));
      expect(backupDirFor(a, base)).not.toBe(backupDirFor(b, base));
      const original = readFileSync(path.join(a, CMP));
      const c1 = MUTANTS.find(m => m.id === "H12-C1").edits[0];
      const mutated = original.toString("utf8").replace(c1.find, () => c1.replace);
      const deadPid = spawnSync(process.execPath, ["-e", ""]).pid;                       // a campaign process that has ended
      const interrupted = () => { writeBackup(a, backupDirFor(a, base), [[CMP, original], [REF, readFileSync(path.join(a, REF))]], deadPid); writeFileSync(path.join(a, CMP), mutated); };

      interrupted();                                                                     // another checkout never takes this backup
      expect(restoreFromBackup(b, backupDirFor(a, base)).refused).toMatch(/another checkout/);
      expect(readFileSync(path.join(b, CMP)).equals(original)).toBe(true);
      expect(restoreFromBackup(b, backupDirFor(b, base))).toEqual({ restored: 0 });

      expect(restoreFromBackup(a, backupDirFor(a, base))).toEqual({ restored: 1 });     // its own checkout: the mutant is undone
      expect(readFileSync(path.join(a, CMP)).equals(original)).toBe(true);
      expect(existsSync(backupDirFor(a, base))).toBe(false);

      interrupted();                                                                     // a file edited since is neither original nor mutant
      writeFileSync(path.join(a, CMP), mutated + "// edited by hand\n");
      expect(restoreFromBackup(a, backupDirFor(a, base)).refused).toMatch(/neither its backed-up original nor one of the campaign's mutants/);
      expect(readFileSync(path.join(a, CMP), "utf8").endsWith("// edited by hand\n")).toBe(true);
      expect(existsSync(backupDirFor(a, base))).toBe(true);
      rmSync(backupDirFor(a, base), { recursive: true });

      interrupted();                                                                     // a backup copy that lost its recorded hash
      writeFileSync(path.join(backupDirFor(a, base), CMP.replace(/\//g, "__")), "tampered");
      expect(restoreFromBackup(a, backupDirFor(a, base)).refused).toMatch(/recorded SHA-256/);
      expect(readFileSync(path.join(a, CMP), "utf8")).toBe(mutated);
      rmSync(backupDirFor(a, base), { recursive: true });

      writeBackup(a, backupDirFor(a, base), [[CMP, original]], process.ppid);            // a campaign still running in this checkout
      expect(restoreFromBackup(a, backupDirFor(a, base)).refused).toMatch(/still running/);
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});

// DR1 Review Fix 1 — the dynamic half of the storage inventory guard, as a Vitest global setup (vite.config.ts `test.globalSetup`).
// Before the workers start it points TADRIS_RECORD_BLOB_NAMES at a fresh temporary directory; every test worker inherits it, and the
// in-memory storage double (api/tests/fixtures/memory-container.js) appends each name the code under test uploads. When the run ends,
// every recorded name must be classified by an entry of the protection inventory (scripts/lib/restore-verify/inventory.mjs), or the
// run FAILS with the list. It reads only names the tests drive through that double; see written-names.mjs for what it cannot see.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { RECORD_ENV, readRecordedNames, unclassifiedNames } from "../lib/restore-verify/written-names.mjs";

/** The check itself (separate from Vitest so that a test can drive it). → { names, unknown } */
export function checkRecordedNames(dir) {
  const names = readRecordedNames(dir);
  return { names, unknown: unclassifiedNames(names) };
}

export default function setup() {
  if (process.env[RECORD_ENV]) return undefined;   // an outer run already records (for example a mutation campaign's own run)
  const dir = mkdtempSync(path.join(tmpdir(), "dr1-written-names-"));
  process.env[RECORD_ENV] = dir;
  return function teardown() {
    let result;
    try { result = checkRecordedNames(dir); } finally { rmSync(dir, { recursive: true, force: true }); delete process.env[RECORD_ENV]; }
    const unknown = result.unknown;
    if (!unknown.length) {
      if (result.names.length) process.stdout.write("DR1 storage names guard: " + result.names.length + " blob names written by the code under test, all classified by the inventory.\n");
      return;
    }
    if (unknown.length) throw new Error(
      "DR1 storage inventory guard: the code under test wrote " + unknown.length + " blob name(s) that no entry of scripts/lib/restore-verify/inventory.mjs classifies. " +
      "Add an entry (or correct the name):\n  " + unknown.slice(0, 20).map(n => JSON.stringify(n)).join("\n  ") + (unknown.length > 20 ? "\n  … and " + (unknown.length - 20) + " more" : ""),
    );
  };
}

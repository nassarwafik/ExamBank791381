// DR1 Review Fix 1 — the DYNAMIC half of the storage inventory guard (docs/enterprise-dr1-restore-verifier.md §2.2). The static scanner
// (scan.mjs) reads the API's source text; this reads what the API actually WROTE during the root test run: every blob name the code under
// test passed to the in-memory storage double's upload() (api/tests/fixtures/memory-container.js records it when the run sets
// TADRIS_RECORD_BLOB_NAMES), and each name must be classified by an inventory entry. It covers every write path a test drives through
// that double, including names built at run time that no static scan can see. It sees nothing a test does not exercise, nothing written
// through another test double, and nothing outside the tests.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { INVENTORY, patternRegex } from "./inventory.mjs";

export const RECORD_ENV = "TADRIS_RECORD_BLOB_NAMES";

/**
 * Review Fix 2 — no silent pass. A guard that recorded nothing proves nothing, so the root run's teardown also checks that the recorder
 * really ran (docs/enterprise-dr1-restore-verifier.md §2.2):
 *  - the LIVE SENTINEL: one test of the root run (in `file`, named `test`) writes `name` through the API's own write helpers into the
 *    run's recording directory. When that test ran and passed, `name` must be among the recorded names; otherwise the variable did not
 *    reach the workers, the double stopped recording, or the reader lost the files, and the run FAILS. A focused run of another file
 *    (or a `-t` filter that skips the sentinel) asks nothing, so it never fails for this reason.
 *  - the FLOOR: a run in which at least FULL_RUN_FILES test files ran a test (skipped and todo tests do not count, so a whole-suite
 *    `-t` filter is not a full run; Review Fix 3) — the whole suite, about 2,150 files, records about 48,000 names — must
 *    record at least FULL_RUN_MIN_NAMES distinct names.
 */
export const LIVE_SENTINEL = Object.freeze({
  file: "scripts/storage-written-names.dr1.test.mjs",
  test: "the live recorder reaches the test workers and records what the API code writes (the guard's sentinel)",
  name: "platform/users/dr1-live-guard-sentinel.json",
});
export const FULL_RUN_FILES = 1000;
export const FULL_RUN_MIN_NAMES = 1000;

/** Why a run's recording proves nothing, or null. facts: { names, sentinelPassed, filesRun } */
export function vacuityProblem({ names, sentinelPassed, filesRun }) {
  if (sentinelPassed && !names.includes(LIVE_SENTINEL.name)) {
    return "the sentinel test passed but its name " + JSON.stringify(LIVE_SENTINEL.name) + " was not recorded (" + names.length +
      " name(s) recorded): the recording variable did not reach the test workers, or the storage double stopped recording";
  }
  if (filesRun >= FULL_RUN_FILES && names.length < FULL_RUN_MIN_NAMES) {
    return "a run of " + filesRun + " test files recorded only " + names.length + " name(s), fewer than the floor of " + FULL_RUN_MIN_NAMES;
  }
  return null;
}

/**
 * Is a written name classified? The double does not know its container, so a name counts when an entry of ANY container covers it —
 * except a whole-container entry (pattern ""), which would cover every name and prove nothing.
 */
export function isClassifiedName(name, inventory = INVENTORY) {
  return inventory.some(entry => entry.pattern !== "" && patternRegex(entry.pattern).test(String(name)));
}

/** The names no entry classifies. → [name] (sorted, unique) */
export function unclassifiedNames(names, inventory = INVENTORY) {
  return [...new Set(names)].filter(name => !isClassifiedName(name, inventory)).sort();
}

/** Every name recorded in a directory (one JSON string per line, in files written-<pid>.jsonl). → [name] (unique, sorted) */
export function readRecordedNames(dir) {
  const names = new Set();
  for (const file of readdirSync(dir)) {
    if (!/^written-\d+\.jsonl$/.test(file)) continue;
    for (const line of readFileSync(path.join(dir, file), "utf8").split("\n")) if (line.trim()) names.add(JSON.parse(line));
  }
  return [...names].sort();
}

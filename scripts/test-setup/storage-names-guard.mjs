// DR1 Review Fix 1 — the dynamic half of the storage inventory guard, as a Vitest global setup (vite.config.ts `test.globalSetup`).
// Before the workers start it points TADRIS_RECORD_BLOB_NAMES at a fresh temporary directory; every test worker inherits it, and the
// in-memory storage double (api/tests/fixtures/memory-container.js) appends each name the code under test uploads. When the run ends,
// every recorded name must be classified by an entry of the protection inventory (scripts/lib/restore-verify/inventory.mjs), or the
// run FAILS with the list. It reads only names the tests drive through that double; see written-names.mjs for what it cannot see.
// Review Fix 2: it also FAILS when the recording proves nothing (the live sentinel and the floor in written-names.mjs).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { RECORD_ENV, LIVE_SENTINEL, readRecordedNames, unclassifiedNames, vacuityProblem } from "../lib/restore-verify/written-names.mjs";

/** The check itself (separate from Vitest so that a test can drive it). → { names, unknown } */
export function checkRecordedNames(dir) {
  const names = readRecordedNames(dir);
  return { names, unknown: unclassifiedNames(names) };
}

/**
 * What the run did, from the Vitest project the global setup receives: how many test files ran, and whether the live sentinel test
 * passed. A file counts as run only when at least one of its tests (at any depth) ran to a result, passed or failed: a file whose
 * tests were all skipped by a name filter (`-t`), or are todo, does not count (Review Fix 3). Without a project (a test driving
 * setup() by itself) nothing is asked. A project whose run cannot be read fails closed: the guard would otherwise pass silently after
 * a Vitest upgrade. → { filesRun, sentinelPassed }
 */
export function runFacts(project) {
  if (!project) return { filesRun: 0, sentinelPassed: false };
  const files = project.vitest?.state?.getFiles?.();
  if (!Array.isArray(files)) throw new Error("DR1 storage names guard: cannot read which test files ran (project.vitest.state.getFiles); the guard would prove nothing");
  const sentinelFile = files.find(f => String(f.filepath || "").replace(/\\/g, "/").endsWith("/" + LIVE_SENTINEL.file));
  const passed = task => (task.type === "test" && task.name === LIVE_SENTINEL.test && task.result?.state === "pass") || (task.tasks || []).some(passed);
  const ran = task => (task.type === "test" && (task.result?.state === "pass" || task.result?.state === "fail")) || (task.tasks || []).some(ran);
  return { filesRun: files.filter(ran).length, sentinelPassed: Boolean(sentinelFile && passed(sentinelFile)) };
}

export default function setup(project) {
  if (process.env[RECORD_ENV]) return undefined;   // an outer run already records (for example a mutation campaign's own run)
  const dir = mkdtempSync(path.join(tmpdir(), "dr1-written-names-"));
  process.env[RECORD_ENV] = dir;
  return function teardown() {
    let result;
    try { result = checkRecordedNames(dir); } finally { rmSync(dir, { recursive: true, force: true }); delete process.env[RECORD_ENV]; }
    const unknown = result.unknown;
    if (unknown.length) throw new Error(
      "DR1 storage inventory guard: the code under test wrote " + unknown.length + " blob name(s) that no entry of scripts/lib/restore-verify/inventory.mjs classifies. " +
      "Add an entry (or correct the name):\n  " + unknown.slice(0, 20).map(n => JSON.stringify(n)).join("\n  ") + (unknown.length > 20 ? "\n  … and " + (unknown.length - 20) + " more" : ""),
    );
    const facts = runFacts(project);
    const problem = vacuityProblem({ names: result.names, ...facts });
    if (problem) throw new Error("DR1 storage names guard proves nothing on this run: " + problem + ".");
    // printed once, by Vitest's own run (never by a test driving setup() inside a worker)
    if (project && !process.env.VITEST_WORKER_ID) process.stdout.write("DR1 storage names guard: " + result.names.length + " blob names written by the code under test, all classified by the inventory" + (facts.sentinelPassed ? " (sentinel recorded)" : " (sentinel not run)") + ".\n");
  };
}

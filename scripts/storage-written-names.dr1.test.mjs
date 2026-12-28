import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECORD_ENV, LIVE_SENTINEL, FULL_RUN_FILES, FULL_RUN_MIN_NAMES, isClassifiedName, unclassifiedNames, readRecordedNames } from "./lib/restore-verify/written-names.mjs";
import setup, { checkRecordedNames, runFacts } from "./test-setup/storage-names-guard.mjs";

// DR1 Review Fix 1 (docs/enterprise-dr1-restore-verifier.md §2.2) — the dynamic half of the storage inventory guard: the in-memory
// storage double records every name the code under test uploads, and the root test run fails when one matches no inventory entry.

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { createMemoryContainer } = require("../api/tests/fixtures/memory-container.js");
const storage = require("../api/src/lib/platform-storage.js");   // the API's own write helpers: their upload() calls are recorded

// This file runs inside the root run, whose global setup already records into its own directory: each test swaps in a private one and
// puts the outer value back, so the names written here never reach the outer check.
const outer = process.env[RECORD_ENV];
const dirs = [];
const privateDir = () => { const d = mkdtempSync(path.join(tmpdir(), "dr1-names-test-")); dirs.push(d); return d; };
afterEach(() => {
  if (outer === undefined) delete process.env[RECORD_ENV]; else process.env[RECORD_ENV] = outer;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const upload = (mem, name) => storage.uploadJson(mem.container, name, { a: 1 });

describe("DR1 RF1 — the storage double records what the code under test writes", () => {
  it("records every name the API code uploads (plain, create-only, compare-and-set), never a seed, setJson or the test's own upload", async () => {
    const dir = privateDir();
    process.env[RECORD_ENV] = dir;
    const mem = createMemoryContainer({ "platform/seeded/s.json": { a: 1 } });
    mem.setJson("platform/test-side/t.json", { a: 1 });
    await mem.container.getBlockBlobClient("platform/test-side/direct.txt").upload("x", 1, {});   // a test writing by itself: its own name
    await upload(mem, "platform/users/u1.json");
    await storage.uploadJsonConditional(mem.container, "platform/audit/e1.json", { e: 1 }, null);
    await storage.mutateJsonWithRetry(mem.container, "platform/classes/c1.json", current => ({ ...(current || {}), n: 1 }));
    await storage.mutateJsonWithRetry(mem.container, "platform/classes/c1.json", current => ({ ...(current || {}), n: 2 }));
    expect(readRecordedNames(dir)).toEqual(["platform/audit/e1.json", "platform/classes/c1.json", "platform/users/u1.json"]);
  });

  it("records nothing when the variable is not set (every other use of the double is unchanged)", async () => {
    delete process.env[RECORD_ENV];
    const mem = createMemoryContainer();
    await upload(mem, "platform/users/u2.json");
    expect(mem.has("platform/users/u2.json")).toBe(true);
  });
});

describe("DR1 RF1 — every written name must be classified", () => {
  it("a name under an entry is classified; a new prefix is not; the whole-container entry proves nothing", () => {
    for (const name of ["platform/submissions/a1/s1.json", "platform/bagrut/data/bc_0123456789abcdef/void/ch_1.json", "sources/src1.json", "index/questions-index.json", "imports/x.pdf"]) {
      expect(isClassifiedName(name), name).toBe(true);
    }
    for (const name of ["platform/new-ledger/x.json", "ledger/1.json", "index/teacher-cache.json", "anything.png"]) expect(isClassifiedName(name), name).toBe(false);
    expect(unclassifiedNames(["ledger/1.json", "platform/users/u.json", "ledger/1.json"])).toEqual(["ledger/1.json"]);
  });

  it("the global setup records for the whole run and its teardown fails on an unclassified name (and passes on classified ones)", async () => {
    delete process.env[RECORD_ENV];
    const teardown = setup();
    const dir = process.env[RECORD_ENV];
    expect(typeof dir).toBe("string");
    const mem = createMemoryContainer();
    await upload(mem, "platform/users/u3.json");
    expect(checkRecordedNames(dir)).toEqual({ names: ["platform/users/u3.json"], unknown: [] });
    expect(() => teardown()).not.toThrow();
    expect(process.env[RECORD_ENV]).toBeUndefined();

    const teardown2 = setup();
    await upload(createMemoryContainer(), "platform/brand-new-store/" + "x\n.json");
    await upload(createMemoryContainer(), "platform/users/u4.json");
    expect(() => teardown2()).toThrow(/no entry of scripts\/lib\/restore-verify\/inventory\.mjs classifies[\s\S]*platform\/brand-new-store\/x\\n\.json/);
  });

  it("an outer recorder is respected: the setup does not replace it and returns no teardown", () => {
    process.env[RECORD_ENV] = privateDir();
    expect(setup()).toBeUndefined();
  });

  it("the root Vitest configuration runs the guard on every run", () => {
    expect(readFileSync(path.join(REPO, "vite.config.ts"), "utf8")).toMatch(/globalSetup:\s*\[[^\]]*'\.\/scripts\/test-setup\/storage-names-guard\.mjs'/);
  });
});

// DR1 Review Fix 2 (docs/enterprise-dr1-restore-verifier.md §2.2) — the guard never passes silently: a recording that proves nothing fails.
describe("DR1 RF2 — the live guard proves it recorded something", () => {
  // THE SENTINEL. Runs in the root run (or under an outer recorder): it writes through the API's own helpers into the run's directory,
  // and the global teardown then requires this very name. If the variable did not reach this worker, it fails here first.
  it(LIVE_SENTINEL.test, async () => {
    const dir = process.env[RECORD_ENV];
    expect(dir, "the root run's global setup must hand the recording directory to every test worker").toBeTruthy();
    expect(dir).toBe(outer);
    await upload(createMemoryContainer(), LIVE_SENTINEL.name);
    expect(isClassifiedName(LIVE_SENTINEL.name)).toBe(true);
    expect(readRecordedNames(dir)).toContain(LIVE_SENTINEL.name);
  });

  const sentinelPath = path.join(REPO, LIVE_SENTINEL.file);
  const testTask = (name, state) => ({ type: "test", name, result: state ? { state } : undefined });
  const fileTask = (filepath, tasks = []) => ({ type: "suite", filepath, tasks });
  const projectOf = files => ({ vitest: { state: { getFiles: () => files } } });
  const withSentinel = (state = "pass", others = 0) => projectOf([
    fileTask(sentinelPath, [{ type: "suite", name: "a describe", tasks: [testTask("another test", "pass"), testTask(LIVE_SENTINEL.test, state)] }]),
    // the other files' tests sit in a describe, half of them failed: a file counts when any test at any depth ran to a result
    ...Array.from({ length: others }, (_, i) => fileTask(path.join(REPO, "api", "tests", "f" + i + ".test.js"), [{ type: "suite", name: "d", tasks: [testTask("t", i % 2 ? "fail" : "pass")] }])),
  ]);
  // files whose every test a name filter skipped (or that are todo): collected, but no test ran
  const skippedFiles = n => Array.from({ length: n }, (_, i) => fileTask(path.join(REPO, "src", "s" + i + ".test.ts"), [
    { type: "suite", name: "d", tasks: [testTask("t", ["skip", null, "todo"][i % 3])] },
  ]));
  const runGuard = async (project, names) => {
    delete process.env[RECORD_ENV];
    const teardown = setup(project);
    for (const name of names) await upload(createMemoryContainer(), name);
    return () => teardown();
  };

  it("the vacuous case FAILS: the sentinel passed but nothing was recorded (the variable never reached the workers)", async () => {
    expect(await runGuard(withSentinel(), [])).toThrow(/proves nothing on this run: the sentinel test passed but its name "platform\/users\/dr1-live-guard-sentinel\.json" was not recorded \(0 name/);
    expect(await runGuard(withSentinel(), ["platform/users/someone-else.json"])).toThrow(/was not recorded \(1 name/);
    expect(await runGuard(withSentinel(), [LIVE_SENTINEL.name])).not.toThrow();
  });

  it("a focused run that did not run the sentinel asks nothing (another file alone, or a -t filter that skipped it)", async () => {
    expect(await runGuard(projectOf([fileTask(path.join(REPO, "api", "tests", "one.test.js"), [testTask("t", "pass")])]), [])).not.toThrow();
    expect(await runGuard(withSentinel("skip"), [])).not.toThrow();
    expect(await runGuard(withSentinel(null), [])).not.toThrow();
    expect(await runGuard(withSentinel("fail"), [])).not.toThrow();   // that run already fails on the sentinel test itself
    expect(runFacts(withSentinel())).toEqual({ filesRun: 1, sentinelPassed: true });
    expect(runFacts(projectOf([fileTask(path.join(REPO, "other", LIVE_SENTINEL.file + ".bak"), [testTask(LIVE_SENTINEL.test, "pass")])]))).toEqual({ filesRun: 1, sentinelPassed: false });
  });

  it("a whole-suite run below the floor FAILS even with the sentinel recorded", async () => {
    expect(await runGuard(withSentinel("pass", FULL_RUN_FILES - 1), [LIVE_SENTINEL.name])).toThrow(new RegExp("a run of " + FULL_RUN_FILES + " test files recorded only 1 name\\(s\\), fewer than the floor of " + FULL_RUN_MIN_NAMES));
    expect(await runGuard(withSentinel("pass", FULL_RUN_FILES - 2), [LIVE_SENTINEL.name])).not.toThrow();
    // files a filter skipped never lift a run to «full»: 999 that ran + 1,500 skipped is not a full run; 1,000 that ran still is
    const sentinelRun = withSentinel("pass", FULL_RUN_FILES - 2).vitest.state.getFiles();
    expect(await runGuard(projectOf([...sentinelRun, ...skippedFiles(1500)]), [LIVE_SENTINEL.name])).not.toThrow();
    expect(await runGuard(projectOf([...withSentinel("pass", FULL_RUN_FILES - 1).vitest.state.getFiles(), ...skippedFiles(1500)]), [LIVE_SENTINEL.name])).toThrow(/a run of 1000 test files recorded only 1 name/);
  });

  it("Review Fix 3: a whole-suite run with a name filter (-t) on one non-sentinel test passes: only files where a test ran count", async () => {
    // `npx vitest run -t "<name>"` over the whole repository: every file is collected, one test in one file runs, the rest are skipped
    const filtered = projectOf([
      fileTask(sentinelPath, [{ type: "suite", name: "a describe", tasks: [testTask("another test", "skip"), testTask(LIVE_SENTINEL.test, "skip")] }]),
      fileTask(path.join(REPO, "api", "tests", "chosen.test.js"), [{ type: "suite", name: "d", tasks: [testTask("the chosen one", "pass"), testTask("other", "skip")] }]),
      ...skippedFiles(FULL_RUN_FILES + 1166),
    ]);
    expect(runFacts(filtered)).toEqual({ filesRun: 1, sentinelPassed: false });
    expect(await runGuard(filtered, [])).not.toThrow();
  });

  it("Review Fix 3: a recording that cannot be read fails the run, even when the sentinel did not run (never read as «no names»)", async () => {
    delete process.env[RECORD_ENV];
    const teardown = setup(projectOf([fileTask(path.join(REPO, "api", "tests", "one.test.js"), [testTask("t", "pass")])]));
    writeFileSync(path.join(process.env[RECORD_ENV], "written-1.jsonl"), "\"platform/users/u.json\"\n{not json\n");
    expect(() => teardown()).toThrow(SyntaxError);
    expect(process.env[RECORD_ENV]).toBeUndefined();
  });

  it("a project whose run cannot be read fails closed (never a silent pass after a Vitest change)", async () => {
    expect(await runGuard({ vitest: {} }, [LIVE_SENTINEL.name])).toThrow(/cannot read which test files ran/);
    expect(await runGuard(undefined, [])).not.toThrow();   // setup() driven by a test, with no project: nothing to ask
  });
});

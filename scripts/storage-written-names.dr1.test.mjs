import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECORD_ENV, isClassifiedName, unclassifiedNames, readRecordedNames } from "./lib/restore-verify/written-names.mjs";
import setup, { checkRecordedNames } from "./test-setup/storage-names-guard.mjs";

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

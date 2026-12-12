// BGR27 — the «بجروتي+» mutation runner (scripts/lib/bagrut-mutation-runner.mjs; design record docs/enterprise-bagrut-bgr-plan.md §41).
// A campaign proves something only when its baseline is green, each mutant is one exact edit, a kill is a FAILED test (never a timeout
// or a suite that did not run), and every file is restored byte-for-byte. The runner is driven here with a fake test run on a temporary
// folder, so nothing in the repository is touched.
import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { campaign, readRun } from "./lib/bagrut-mutation-runner.mjs";
import { MUTANTS as M21 } from "./mutate-bgr21.mjs";
import { MUTANTS as M22 } from "./mutate-bgr22.mjs";
import { MUTANTS as M23 } from "./mutate-bgr23.mjs";
import { MUTANTS as M24 } from "./mutate-bgr24.mjs";
import { MUTANTS as M25 } from "./mutate-bgr25.mjs";
import { MUTANTS as M26 } from "./mutate-bgr26.mjs";

const SOURCE = "export const pass = mark => mark >= 55;\nexport const label = 'ok';\n";
let root, seen;
const one = (id, find, replace) => ({ id, what: id, edits: [{ file: "src.mjs", find, replace }] });
/** A fake test run: the «tests» fail exactly when the source no longer says `>= 55`; it records what it saw on disk. */
const runner = (behaviour = {}) => (tests, dir) => {
  const text = readFileSync(path.join(dir, "src.mjs"), "utf8");
  seen.push(text);
  if (behaviour.red) return { status: 1, testsFailed: true, failed: ["x > baseline"], tail: "red" };
  if (behaviour.timeout && text !== SOURCE) return { status: null, timedOut: true, testsFailed: false, failed: [] };
  if (behaviour.noSuite && text !== SOURCE) return { status: 1, timedOut: false, testsFailed: false, failed: [] };
  return text.includes(">= 55") ? { status: 0, testsFailed: false, failed: [] } : { status: 1, testsFailed: true, failed: ["src.test > pass mark"] };
};
const clean = () => "";

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "bgr27-"));
  writeFileSync(path.join(root, "src.mjs"), SOURCE);
  seen = [];
});

describe("BGR27 the mutation runner", () => {
  it("runs the baseline first; a mutant that breaks the tests is KILLED, and the file is restored byte-for-byte", () => {
    const { code, ledger } = campaign({ name: "t", title: "t", tests: ["src.test"], mutants: [one("M1", ">= 55", "> 55")], root, run: runner(), git: clean });
    expect([code, ledger.baseline, ledger.counts.KILLED, ledger.mutants[0].killedBy, ledger.restored]).toEqual([0, "green", 1, ["src.test > pass mark"], true]);
    expect(seen).toEqual([SOURCE, SOURCE.replace(">= 55", "> 55")]);                    // the baseline saw the original, the mutant run the mutant
    expect(readFileSync(path.join(root, "src.mjs"), "utf8")).toBe(SOURCE);
  });

  it("a red baseline stops the campaign before any mutant (exit 4): nothing would prove anything", () => {
    const { code, ledger } = campaign({ name: "t", title: "t", tests: ["src.test"], mutants: [one("M1", ">= 55", "> 55")], root, run: runner({ red: true }), git: clean });
    expect([code, ledger.baseline, seen.length]).toEqual([4, "red", 1]);
  });

  it("a survivor, a timeout, a suite that did not run and an edit that does not match once are each a failed campaign (exit 1)", () => {
    const cases = [
      [[one("S", "label = 'ok'", "label = 'no'")], {}, "SURVIVED"],
      [[one("T", ">= 55", "> 55")], { timeout: true }, "TIMEOUT"],
      [[one("E", ">= 55", "> 55")], { noSuite: true }, "ERROR"],
      [[one("I", "=", "!")], {}, "INVALID"]                                              // «=» is three times in the file
    ];
    for (const [mutants, behaviour, verdict] of cases) {
      const { code, ledger } = campaign({ name: "t", title: "t", tests: ["src.test"], mutants, root, run: runner(behaviour), git: clean });
      expect([verdict, code, ledger.mutants[0].verdict]).toEqual([verdict, 1, verdict]);
      expect(readFileSync(path.join(root, "src.mjs"), "utf8")).toBe(SOURCE);
    }
  });

  it("a working tree that changed during the campaign is a failed campaign", () => {
    let n = 0;
    const { code, ledger } = campaign({ name: "t", title: "t", tests: ["src.test"], mutants: [one("M1", ">= 55", "> 55")], root, run: runner(), git: () => (n++ ? " M other" : "") });
    expect([code, ledger.restored]).toEqual([1, false]);
  });

  it("the module's six campaigns are well formed: unique ids, each edit with a find and a different replacement", () => {
    const all = [...M21, ...M22, ...M23, ...M24, ...M25, ...M26];
    expect(all.length).toBe(62);
    expect(new Set(all.map(m => m.id)).size).toBe(all.length);
    for (const m of all) for (const e of m.edits) expect([m.id, typeof e.file, e.find.length > 0, e.find !== e.replace]).toEqual([m.id, "string", true, true]);
  });

  it("the verdict comes from the JSON report, never from the console text, which CI colours", () => {
    const coloured = { status: 1, stdout: "      Tests  \u001b[1m\u001b[31m1 failed\u001b[39m\u001b[22m | 4 passed", stderr: "" };
    const report = { numFailedTests: 1, testResults: [{ name: path.join(process.cwd(), "api/tests/x.test.js"), assertionResults: [{ status: "failed", fullName: "x > the guard" }, { status: "passed", fullName: "x > other" }] }] };
    const killed = readRun(coloured, report);
    expect([killed.testsFailed, killed.failed]).toEqual([true, ["api/tests/x.test.js > x > the guard"]]);
    expect(killed.tail.includes(String.fromCharCode(27))).toBe(false);                                           // what the ledger keeps is plain text
    expect(readRun(coloured, null).testsFailed).toBe(false);                             // no report: the run never got that far — no kill
    expect(readRun({ status: 1, stdout: "Error: Failed to load", stderr: "" }, { numFailedTests: 0, numFailedTestSuites: 1, testResults: [] }).testsFailed).toBe(false);
    expect(readRun({ status: null, error: { code: "ETIMEDOUT" } }, null).timedOut).toBe(true);
  });
});

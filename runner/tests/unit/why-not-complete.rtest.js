"use strict";
// The assertion message of the real-Docker content proofs when an official run does not complete (tests/docker-official/
// why-not-complete.js; docs/development/validation-matrix.md §4.2): it names the evaluation's code, the compile status, each
// case's status and time, the suite's wall clock — and says that an internal-error is an infrastructure outcome. No Docker.
const test = require("node:test");
const assert = require("node:assert/strict");
const { whyNotComplete } = require("../docker-official/why-not-complete.js");
const { evaluateOfficialCodingRun, officialCaseToken } = require("../../../api/src/lib/shared-finalization/codingContract.js");

const tests = [0, 1, 2].map(i => ({ id: "t" + i, weight: 1, input: "", expectedOutput: "x" }));
const run = statuses => ({ compile: { status: "compiled" }, cases: statuses.map((status, i) => ({ token: officialCaseToken(i), status, stdout: status === "success" ? "x" : "", stderr: "", ...(status === "success" ? { durationMs: 70 + i } : {}) })) });

test("a complete evaluation adds nothing to the message", () => {
  const r = run(["success", "success", "success"]);
  const evaluation = evaluateOfficialCodingRun({ tests, comparator: "normalizeWhitespace", run: r });
  assert.equal(evaluation.kind, "complete");
  assert.equal(whyNotComplete(r, evaluation, 1234), "");
});

test("a case whose sandbox never reached the program: the code, every case, the wall clock, and that it is infrastructure", () => {
  const r = run(["success", "internal-error", "success"]);
  const evaluation = evaluateOfficialCodingRun({ tests, comparator: "normalizeWhitespace", run: r });
  assert.deepEqual(evaluation, { kind: "technical", code: "CASE_INTERNAL_ERROR" });
  assert.equal(whyNotComplete(r, evaluation, 13456.4),
    " — not complete: technical CASE_INTERNAL_ERROR; compile compiled; cases: #0 success 70 ms, #1 internal-error, #2 success 72 ms; suite 13456 ms"
    + " — internal-error: that sandbox never reached the program (start-up past its allowance, or the docker CLI failed); an infrastructure outcome, not the program's");
});

test("an incomplete suite (a case missing) is named too, without the internal-error note", () => {
  const r = run(["success", "success"]);
  const evaluation = evaluateOfficialCodingRun({ tests, comparator: "normalizeWhitespace", run: r });
  assert.deepEqual(evaluation, { kind: "technical", code: "SUITE_INCOMPLETE" });
  assert.equal(whyNotComplete(r, evaluation, 900), " — not complete: technical SUITE_INCOMPLETE; compile compiled; cases: #0 success 70 ms, #1 success 71 ms; suite 900 ms");
});

"use strict";
// The real-Docker content proofs' retry (tests/docker-official/infra-retry.js): ONE more run only for an outcome a stalled CI runner
// can cause, never for a verdict; at most `budget` per file; every retry printed with its cause.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createInfraRetry, officialInfraWhy, practiceInfraWhy, checkInfraWhy, DEFAULT_BUDGET } = require("../docker-official/infra-retry.js");

/** A run that answers the given outcomes in turn (an Error is thrown), and counts its calls. */
const scripted = (...outcomes) => { let n = 0; const run = async () => { const o = outcomes[Math.min(n++, outcomes.length - 1)]; if (o instanceof Error) throw o; return o; }; return { run, calls: () => n }; };
const quiet = () => { const lines = []; return { log: m => lines.push(m), lines }; };
const technical = { evaluation: { kind: "technical", code: "CASE_INTERNAL_ERROR" } };
const complete = { evaluation: { kind: "complete", passedCount: 3, testCount: 3 } };
const failedVerdict = { evaluation: { kind: "complete", passedCount: 1, testCount: 3 } };

test("an infrastructure outcome is run once more and the second outcome is what the test sees; the retry is printed with its cause", async () => {
  const out = quiet(), retry = createInfraRetry({ log: out.log });
  const s = scripted(technical, complete);
  assert.equal(await retry.attempt("c04-h-q9 reference", s.run, (v, e) => officialInfraWhy(v, e)), complete);
  assert.equal(s.calls(), 2);
  assert.equal(retry.used(), 1);
  assert.deepEqual(out.lines, ["  [infra-retry 1/" + DEFAULT_BUDGET + "] c04-h-q9 reference: technical CASE_INTERNAL_ERROR — run once more"]);
  assert.deepEqual(retry.retries(), ["c04-h-q9 reference: technical CASE_INTERNAL_ERROR"]);
});

test("only ONE more run: a second infrastructure outcome stands (and fails the proof's own assertion)", async () => {
  const retry = createInfraRetry({ log: quiet().log });
  const s = scripted(technical, technical, complete);
  assert.equal(await retry.attempt("q", s.run, (v, e) => officialInfraWhy(v, e)), technical);
  assert.equal(s.calls(), 2);
});

test("a verdict is never run again: a pass, wrong output, a compile error, a known-wrong program that passes", async () => {
  const retry = createInfraRetry({ log: quiet().log });
  for (const outcome of [complete, failedVerdict, { evaluation: { kind: "complete", compileError: true, passedCount: 0, testCount: 3 } }]) {
    const s = scripted(outcome, complete);
    assert.equal(await retry.attempt("q", s.run, (v, e) => officialInfraWhy(v, e)), outcome);
    assert.equal(s.calls(), 1);
  }
  for (const status of ["success", "runtime-error", "compile-error", "output-limit"]) {
    const s = scripted({ status }, { status: "success" });
    assert.equal((await retry.attempt("q", s.run, practiceInfraWhy)).status, status);
    assert.equal(s.calls(), 1);
  }
  assert.equal(retry.used(), 0);
});

test("the budget: at most 3 retries in a file; past it, an infrastructure outcome stands at once", async () => {
  const retry = createInfraRetry({ log: quiet().log });
  for (let i = 0; i < 3; i++) assert.equal(await retry.attempt("q" + i, scripted(technical, complete).run, (v, e) => officialInfraWhy(v, e)), complete);
  const s = scripted(technical, complete);
  assert.equal(await retry.attempt("q4", s.run, (v, e) => officialInfraWhy(v, e)), technical);
  assert.equal(s.calls(), 1);
  assert.equal(retry.used(), 3);
  const two = createInfraRetry({ budget: 1, log: quiet().log });
  await two.attempt("a", scripted(technical, complete).run, (v, e) => officialInfraWhy(v, e));
  assert.equal(await two.attempt("b", scripted(technical, complete).run, (v, e) => officialInfraWhy(v, e)), technical);
});

test("a compile sandbox that failed (thrown) is run once more; any other error is thrown at once, never retried", async () => {
  const retry = createInfraRetry({ log: quiet().log });
  const s = scripted(new Error("official compile sandbox failed"), complete);
  assert.equal(await retry.attempt("q", s.run, (v, e) => officialInfraWhy(v, e)), complete);
  assert.equal(s.calls(), 2);
  const bug = scripted(new Error("official compile produced no valid artifact"), complete);
  await assert.rejects(retry.attempt("q", bug.run, (v, e) => officialInfraWhy(v, e)), /no valid artifact/);
  assert.equal(bug.calls(), 1);
  const assertion = scripted(new assert.AssertionError({ message: "the route accepts the answer" }), complete);
  await assert.rejects(retry.attempt("q", assertion.run, (v, e) => officialInfraWhy(v, e)), /the route accepts the answer/);
  assert.equal(assertion.calls(), 1);
  const twice = scripted(new Error("official compile sandbox failed"), new Error("official compile sandbox failed"));
  await assert.rejects(retry.attempt("q", twice.run, (v, e) => officialInfraWhy(v, e)), /compile sandbox failed/);
  assert.equal(twice.calls(), 2);
});

test("the classifiers: what may be the infrastructure's, and what is always a verdict", () => {
  assert.match(officialInfraWhy(technical, undefined, () => " — details"), /^technical CASE_INTERNAL_ERROR — details$/);
  assert.equal(officialInfraWhy({ evaluation: { kind: "technical", code: "SUITE_INCOMPLETE" } }), "technical SUITE_INCOMPLETE");
  assert.equal(officialInfraWhy(complete), "");
  assert.equal(officialInfraWhy(failedVerdict), "");
  // a time-out: retried for a reference program only (a known-wrong program's time-out may be its failure)
  const slow = { r: { cases: [{ status: "timeout" }, { status: "success" }] }, evaluation: { kind: "complete", passedCount: 1, testCount: 2 } };
  assert.equal(officialInfraWhy(slow, undefined, undefined, { reference: true }), "a reference program's case(s) timed out (1)");
  assert.equal(officialInfraWhy(slow), "");
  assert.equal(officialInfraWhy({ r: { cases: [{ status: "success" }, { status: "runtime-error" }] }, evaluation: failedVerdict.evaluation }, undefined, undefined, { reference: true }), "");
  assert.equal(practiceInfraWhy({ status: "internal-error" }), "practice run internal-error");
  assert.equal(practiceInfraWhy({ status: "timeout" }), "practice run timeout");
  assert.equal(practiceInfraWhy({ status: "runtime-error" }), "");
  assert.equal(practiceInfraWhy(undefined), "");
  // «افحص حلي» expected to pass: a 503 from the Runner, or a case lost to a time-out; a wrong answer or another refusal is not
  assert.equal(checkInfraWhy({ status: 503, body: { code: "EXECUTION_FAILED" } }), "the route answered 503 EXECUTION_FAILED");
  assert.equal(checkInfraWhy({ status: 503, body: { code: "EXECUTION_UNAVAILABLE" } }), "the route answered 503 EXECUTION_UNAVAILABLE");
  assert.equal(checkInfraWhy({ status: 429, body: { code: "RATE_LIMITED" } }), "");
  assert.equal(checkInfraWhy({ status: 400, body: { code: "REQUEST_INVALID" } }), "");
  assert.equal(checkInfraWhy({ status: 200, body: { check: { outcome: "failed", cases: [{ kind: "hidden", passed: false, why: "timeout" }, { kind: "hidden", passed: true }] } } }), "1 case(s) lost to a time-out");
  assert.equal(checkInfraWhy({ status: 200, body: { check: { outcome: "failed", cases: [{ kind: "hidden", passed: false, why: "wrong-output" }] } } }), "");
  assert.equal(checkInfraWhy({ status: 200, body: { check: { outcome: "passed", cases: [{ kind: "hidden", passed: true }] } } }), "");
  assert.equal(checkInfraWhy({ status: 200, body: { check: { outcome: "compile-error", cases: [] } } }), "");
  assert.equal(checkInfraWhy(undefined), "");
});

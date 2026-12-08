"use strict";
// The real-Docker content proofs (learning-solve-899371, coding-lab-899371, learning-run-899371) prove the CONTENT: a reference
// program passes, a known-wrong one fails, a book program compiles. A loaded CI runner can stall a container's start-up past the
// gateway's allowance (docs/development/validation-matrix.md §4.2: disk stalls on the shared runner); the outcome is then the
// infrastructure's, never the program's, and says nothing about the content. This helper gives such an outcome ONE more run:
//
//   • only an outcome the classifier names as possibly the infrastructure's is retried — a sandbox that never reached the program
//     (`internal-error`, an official evaluation `technical`), a compile sandbox that failed, or a practice-path `timeout` (that path
//     has no exec marker, so a stalled start-up reads as a time-out);
//   • a verdict is NEVER retried: wrong output, a compile error, a known-wrong program that passes. A program that is really too
//     slow or really broken fails twice and fails the test;
//   • at most ONE retry per outcome, and at most `budget` (3) per test file: an infrastructure that keeps failing is a failure;
//   • every retry is printed with the cause of the first outcome, so CI shows it.
//
// No timeout, allowance or assertion of the proofs changes.
const DEFAULT_BUDGET = 3;

function createInfraRetry({ budget = DEFAULT_BUDGET, log = m => console.log(m) } = {}) {
  let used = 0;
  const retries = [];
  /** Runs `run()`; when `infraWhy(outcome)` names a possible infrastructure cause and the budget allows, runs it ONCE more. */
  async function attempt(label, run, infraWhy) {
    let first;
    try { first = { value: await run() }; } catch (error) { first = { error }; }
    const why = infraWhy(first.value, first.error);
    if (why && used < budget) {
      used++;
      retries.push(label + ": " + why);
      log("  [infra-retry " + used + "/" + budget + "] " + label + ": " + why + " — run once more");
      return run();   // a second outcome stands as it is, infrastructure or not
    }
    if (first.error) throw first.error;
    return first.value;
  }
  return { attempt, used: () => used, retries: () => retries.slice() };
}

/** An official suite ({ r, evaluation, wallMs }): an evaluation `technical` (a case's sandbox never reached the program, or the
 *  suite came back incomplete), or a compile sandbox that failed (runOfficialSuite throws). `describe` adds the details.
 *  For a REFERENCE program (`reference: true`) a case's `timeout` too: a disk stall after the exec marker slows the runtime's own
 *  start (reproduced: a 60–280 ms reference read `timeout 2004 ms`); a reference that is really too slow times out again. Never
 *  for a known-wrong program, whose time-out may be its failure. */
function officialInfraWhy(res, error, describe = () => "", { reference = false } = {}) {
  if (error) return /official compile sandbox failed/.test(String(error && error.message)) ? "the compile sandbox failed (" + error.message + ")" : "";
  if (res && res.evaluation && res.evaluation.kind === "technical") return "technical " + res.evaluation.code + describe(res);
  const cases = res && res.r && Array.isArray(res.r.cases) ? res.r.cases : [];
  const slow = reference ? cases.filter(c => c && c.status === "timeout").length : 0;
  return slow ? "a reference program's case(s) timed out (" + slow + ")" : "";
}

/** A practice run (sandbox.run): it never reached the program, or a time-out the practice path cannot tell from a stalled start-up. */
function practiceInfraWhy(res) {
  const s = res && res.status;
  return s === "internal-error" || s === "timeout" ? "practice run " + s : "";
}

const RUNNER_FAULTS = ["EXECUTION_FAILED", "EXECUTION_UNAVAILABLE"];
/** A «افحص حلي» check expected to PASS ({ status, body } of the route): the route said the Runner failed (503 — it never gives a
 *  verdict then), or a case was lost to a time-out (the per-input path is a practice run, with no exec marker). */
function checkInfraWhy(res) {
  if (!res) return "";
  if (res.status === 503 && res.body && RUNNER_FAULTS.includes(res.body.code)) return "the route answered 503 " + res.body.code;
  const check = res.status === 200 && res.body ? res.body.check : null;
  const lost = check && Array.isArray(check.cases) ? check.cases.filter(c => c && c.passed === false && c.why === "timeout").length : 0;
  return lost ? lost + " case(s) lost to a time-out" : "";
}

module.exports = { createInfraRetry, officialInfraWhy, practiceInfraWhy, checkInfraWhy, DEFAULT_BUDGET };

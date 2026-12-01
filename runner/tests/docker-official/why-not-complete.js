"use strict";
// Why an official run of a REFERENCE or a known-wrong program did NOT complete — said in the assertion message of the real-Docker
// content proofs (learning-solve-899371, coding-lab-899371), so a CI failure names its cause instead of only «technical».
//
// A «technical» evaluation is never a verdict on the program: a case's sandbox reported `internal-error` (it never reached the
// program — its start-up passed the allowance of the hard wall clock, or the docker CLI failed), or the suite came back
// incomplete. Root cause of the failures seen in CI (docs/development/validation-matrix.md §4.2): disk stalls on the shared runner
// delay a container's start-up past the gateway's 10 s allowance. The message gives the evaluation's code, the compile status,
// each case's status with the program's own time, and the whole suite's wall clock.
function whyNotComplete(run, evaluation, wallMs) {
  if (!evaluation || evaluation.kind === "complete") return "";
  const cases = (run && Array.isArray(run.cases) ? run.cases : [])
    .map((c, i) => "#" + i + " " + (c && c.status) + (c && Number.isInteger(c.durationMs) && c.durationMs > 0 ? " " + c.durationMs + " ms" : ""));
  const never = cases.some(c => / internal-error/.test(c))
    ? " — internal-error: that sandbox never reached the program (start-up past its allowance, or the docker CLI failed); an infrastructure outcome, not the program's"
    : "";
  return " — not complete: technical " + evaluation.code + "; compile " + (run && run.compile ? run.compile.status : "?") + "; cases: " + (cases.join(", ") || "none")
    + "; suite " + Math.round(wallMs) + " ms" + never;
}

module.exports = { whyNotComplete };

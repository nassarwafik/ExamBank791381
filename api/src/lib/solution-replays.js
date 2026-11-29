// Phase SIM-2 (docs/enterprise-learn-then-solve-simulations-sim.md §4) — WHEN a question's private moving solution
// («شاهد الحل يتحرك», `question.solutionReplay`) reaches a student, and in which form. The student sanitizer ALWAYS removes it from
// the exam; only the review surfaces below deliver it, each through the ONE shared projection (src/solutionReplay.ts), so a stored
// value that is not a valid approved replay never leaves the server.
//
// An assignment (owner decision D3): ALL of
//   • the teacher turned «إظهار الحل المتحرك» on for this assignment (`showSolutionReplays: true`, off by default);
//   • the results are released (21G.5 — the same gate as the mark);
//   • the assignment is CLOSED for this student (due date and any late window passed): an open assignment, or one with no due
//     date, never shows a moving solution, so it cannot reach a classmate who can still submit;
//   • the exam is not an official exam (examActivityContext ≠ "exam": D1 / D2 — nothing interactive in an official exam).
// Anything unreadable withholds (fail closed). The book's self-study training review is decided in learning-training.js (with O5).
const { flattenQuestions } = require("./exam-structure");
const { resultsReleased } = require("./results-release");
const { getAssignmentAvailability } = require("./assignment-availability");
const { projectSolutionReplay } = require("./shared-finalization/solutionReplay");
const { examActivityContext } = require("./shared-finalization/assessmentActivityPolicy");

/** The valid moving solutions of an exam, in display order: [{ questionId, displayNumber, replay }]. Invalid ones are skipped. */
function solutionReplaysOf(exam) {
  if (!exam || typeof exam !== "object") return [];
  const out = [];
  let flat = [];
  try { flat = flattenQuestions(exam); } catch { return []; }
  for (const { question, questionId, displayNumber } of flat) {
    if (!question || typeof question !== "object" || question.solutionReplay === undefined) continue;
    const replay = projectSolutionReplay(question.solutionReplay, questionId);
    if (replay) out.push({ questionId, displayNumber, replay });
  }
  return out;
}

/** How many questions of an exam carry a valid moving solution (the teacher's setting is offered only when > 0). */
const solutionReplayCount = exam => solutionReplaysOf(exam).length;

/** Whether an assignment's moving solutions may be shown to this student now (see the header). */
function solutionReplaysVisible(a, submission, nowMs = Date.now()) {
  if (!a || typeof a !== "object" || a.showSolutionReplays !== true) return false;
  if (examActivityContext(a.examSnapshot, a.activityContext) === "exam") return false;
  if (!resultsReleased(a, nowMs)) return false;
  let closed = false;
  try { closed = getAssignmentAvailability(a, submission || null, nowMs).isClosed === true; } catch { closed = false; }
  return closed;
}

/** The student field of a submission state: { solutionReplays: [...] } when visible and non-empty, else {}. */
function solutionReplaysField(a, submission, nowMs = Date.now()) {
  if (!solutionReplaysVisible(a, submission, nowMs)) return {};
  const list = solutionReplaysOf(a.examSnapshot);
  return list.length ? { solutionReplays: list } : {};
}

module.exports = { solutionReplaysOf, solutionReplayCount, solutionReplaysVisible, solutionReplaysField };

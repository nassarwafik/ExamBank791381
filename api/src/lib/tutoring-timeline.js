// Tadris+ TU4 — the tutoring workspace: one student's path through the lessons of a tutoring class. docs/enterprise-individual-tutoring-tu-plan.md
// §3.5, §10. Pure projections of documents the routes have already read (lesson, assignment, that student's submission); nothing here reads
// storage, decides access or changes a mark.
//
//   studentTaskState(assignment, submission, nowMs)   what the STUDENT is told about one task of a lesson — never a mark:
//       returned    the teacher returned it for revision and the revision has not been started      { state, round }
//       revising    the revision attempt is running                                                  { state, round }
//       inProgress  an ordinary attempt is running
//       todo        nothing submitted yet and the student can still start
//       missed      nothing submitted and the window is closed
//       submitted   submitted (the marks live on the assignment page, under the results release)
//   teacherTaskChain(assignment, submission)            the TEACHER's chain of attempts: each with its mark, grading status and
//       the round it revised; plus the open request and the same state word.
const { attemptState, activeAttemptOf } = require("./assignment-availability");
const { deriveGradingStatus } = require("./grading-status");
const { openRequest } = require("./tutoring-revision");

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function studentTaskState(assignment, submission, nowMs = Date.now()) {
  const attempts = Array.isArray(submission && submission.attempts) ? submission.attempts : [];
  const active = activeAttemptOf(submission);
  const r = openRequest(submission);
  if (r) return active && active.revisionOf === r.fromAttempt ? { state: "revising", round: r.round } : { state: "returned", round: r.round };
  if (active) return { state: "inProgress" };
  if (attempts.length) return { state: "submitted" };
  const st = attemptState(assignment, submission, nowMs);
  return st.canAttempt || st.availability === "scheduled" ? { state: "todo" } : { state: "missed" };
}

function teacherTaskChain(assignment, submission, nowMs = Date.now()) {
  const attempts = (Array.isArray(submission && submission.attempts) ? submission.attempts : []).filter(x => x && typeof x === "object");
  const r = openRequest(submission);
  return {
    ...studentTaskState(assignment, submission, nowMs),
    attempts: attempts.map(x => ({
      attemptNumber: num(x.attemptNumber), submittedAt: String(x.submittedAt || ""), score: num(x.score), totalMarks: num(x.totalMarks),
      percentage: num(x.percentage), gradingStatus: deriveGradingStatus(x),
      ...(Number.isInteger(x.revisionOf) ? { revisionOf: x.revisionOf, revisionRound: num(x.revisionRound) } : {})
    })),
    ...(r ? { openRevision: { round: r.round, fromAttempt: r.fromAttempt, questionCount: r.questionIds.length } } : {})
  };
}

module.exports = { studentTaskState, teacherTaskChain };

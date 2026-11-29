import { describe, it, expect } from "vitest";
import { studentRevisionView } from "../src/lib/tutoring-revision.js";

// Tadris+ TU5 — the student's revision view names the returned questions by their display numbers, taken from the graded attempt (the
// result page shows the banner before the exam's questions are loaded). Found by the real-browser gate (docs/enterprise-individual-tutoring-
// tu-plan.md §11). A question the attempt does not number is left out, never guessed.
const doc = (questionIds, grades) => ({
  attempts: [{ attemptNumber: 1, questionGrades: grades, manualOverrides: {}, teacherFeedback: "" }],
  revisionRequest: { round: 1, fromAttempt: 1, questionIds, requestedAt: "2026-11-29T10:00:00.000Z", requestedBy: "teacher-a", reviewRevision: 1 },
});
const g = (questionId, questionNumber) => ({ questionId, questionNumber, score: 0, maxMarks: 1 });

describe("TU5 — studentRevisionView carries the display numbers of the returned questions", () => {
  it("in the order of the request, from the attempt's own numbering", () => {
    const v = studentRevisionView(doc(["q3", "q1"], [g("q1", 1), g("q2", 2), g("q3", 3)]));
    expect(v.questionIds).toEqual(["q3", "q1"]);
    expect(v.questionNumbers).toEqual([3, 1]);
  });

  it("a returned question the attempt does not number is left out (never a guessed number)", () => {
    const v = studentRevisionView(doc(["q2", "qx"], [g("q1", 1), g("q2", 2), { questionId: "qx", questionNumber: "?" }]));
    expect(v.questionNumbers).toEqual([2]);
  });
});

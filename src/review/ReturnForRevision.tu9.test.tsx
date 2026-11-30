// @vitest-environment happy-dom
//
// Tadris+ TU9 — the teacher's line in «إرجاع للتعديل» for an assignment with parametric questions (owner decision 2026-11-29: option A
// with a line for the teacher; docs/enterprise-tutoring-parametric-revision.md): shown only when the server says the assignment has
// parametric questions. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import AssignmentReview from "../AssignmentReview";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const att = { attemptNumber: 1, submittedAt: "2026-11-20T10:00:00.000Z", score: 4, totalMarks: 6, percentage: 66, manualReviewMarks: 0, finalized: true, gradingStatus: "final", startedAt: "", endedAt: "", endReason: "submitted", timedOut: false, teacherFeedback: "", reviewRevision: 1 };
const qs = [
  { questionId: "p1", questionNumber: 1, text: "احسب", marks: 4, type: "parametricNumeric", studentAnswer: { kind: "numeric", value: "12" }, expectedAnswer: null, autoGrade: { score: 4, manualReview: false }, manualScore: null, teacherComment: "" },
  { questionId: "m1", questionNumber: 2, text: "س", marks: 2, type: "shortAnswer", studentAnswer: { kind: "text", value: "أ" }, expectedAnswer: { text: "ب" }, autoGrade: { score: 0, manualReview: false }, manualScore: null, teacherComment: "" }
];
function mount(parametric: boolean | undefined) {
  globalThis.fetch = vi.fn(() => Promise.resolve({ status: 200, ok: true, json: async () => ({ ok: true, tutoring: true, revision: { open: null, roundsUsed: 0, maxRounds: 5, ...(parametric === undefined ? {} : { parametric }) }, assignment: { assignmentId: "a1", title: "واجب", totalMarks: 6 }, student: { studentId: "s1", studentName: "ليان", studentCode: "c1" }, attempt: att, attempts: [att], questions: qs }) } as Response)) as unknown as typeof fetch;
  render(<AssignmentReview token="t" assignmentId="a1" studentId="s1" initialAttempt={1} onClose={() => {}} onSaved={vi.fn()} />);
}

describe("TU9 — the teacher's line for parametric questions", () => {
  it("an assignment with parametric questions: the panel says the student revises on the same numbers", async () => {
    mount(true);
    expect((await screen.findByTestId("rv-revision-param")).textContent).toBe("في هذا الواجب أسئلة بأرقام متغيّرة: سيعدّل الطالب على الأرقام نفسها التي أجاب عليها، ولن تتغيّر أرقام الأسئلة المقبولة.");
  });
  it("without parametric questions (or an older server): no line", async () => {
    mount(false);
    await screen.findByRole("heading", { name: "إرجاع للتعديل" });
    expect(screen.queryByTestId("rv-revision-param")).toBeNull();
    cleanup();
    mount(undefined);
    await screen.findByRole("heading", { name: "إرجاع للتعديل" });
    expect(screen.queryByTestId("rv-revision-param")).toBeNull();
  });
});

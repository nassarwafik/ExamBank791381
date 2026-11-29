// @vitest-environment happy-dom
//
// Tadris+ TU5 — found by the real-browser gate (scripts/check-tutoring-browser-tu5.mjs, docs/enterprise-individual-tutoring-tu-plan.md §11):
// on the result page of a returned task the exam's questions are NOT loaded yet (the assignment card carries no exam before an attempt
// starts), so the banner could not number the returned questions and read «عدّل الأسئلة فقط». The server now sends their display numbers
// (`state.revision.questionNumbers`, taken from the graded attempt); the page uses them until the questions are loaded. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const result = { attemptNumber: 1, submittedAt: "2026-11-20T12:00:00.000Z", score: 2, totalMarks: 5, percentage: 40, manualReviewMarks: 0, finalized: true, gradingStatus: "final", teacherFeedback: "", resultsVisible: true };
const state = (revision: unknown) => ({
  attemptsUsed: 1, allowedAttempts: 2, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "2026-12-10T10:00:00.000Z", durationMinutes: 0, timed: false,
  attemptModelVersion: 2, requiresStart: true, serverNow: "2026-11-21T12:00:00.000Z", activeAttempt: null, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: true, canWrite: false, draftAnswers: {}, draftRevision: 3, latestResult: result, attempts: [result], revision
});
// As the API serves it before an attempt starts (api/src/functions/student-assignment.js): the exam WITHOUT its questions, which arrive
// only with startAttempt.
const assignment = { assignmentId: "asg1", title: "تمارين", instructions: "", openAt: "", dueAt: "2026-12-10T10:00:00.000Z", effectiveDueAt: "2026-12-10T10:00:00.000Z", maxAttempts: 1, durationMinutes: 0, requiresStart: true, timed: false, questionCount: 3, totalMarks: 5, exam: { title: "تمارين", metadata: {} } };
function mount(s: unknown) {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  (globalThis as { fetch?: unknown }).fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, state: s }) } as Response));
  return render(<StudentExamPage token="t" assignment={assignment as never} studentName="سارة" className="حصص" onBack={() => {}} onLogout={() => {}} />);
}

describe("TU5 — the result page names the returned questions before the exam is loaded", () => {
  it("one returned question: «عدّل السؤال 2 فقط», from the server's numbers", async () => {
    mount(state({ round: 1, fromAttempt: 1, questionIds: ["q2"], questionNumbers: [2], comments: {}, feedback: "", started: false }));
    expect((await screen.findByTestId("revision-banner")).textContent).toContain("عدّل السؤال 2 فقط");
  });

  it("several: «عدّل الأسئلة 1، 3 فقط»", async () => {
    mount(state({ round: 1, fromAttempt: 1, questionIds: ["q1", "q3"], questionNumbers: [1, 3], comments: {}, feedback: "", started: false }));
    expect((await screen.findByTestId("revision-banner")).textContent).toContain("عدّل الأسئلة 1، 3 فقط");
  });

  it("an older server without numbers: never an empty «الأسئلة» — it says the teacher's returned question(s)", async () => {
    mount(state({ round: 1, fromAttempt: 1, questionIds: ["q2"], comments: {}, feedback: "", started: false }));
    const text = (await screen.findByTestId("revision-banner")).textContent || "";
    expect(text).toContain("عدّل السؤال الذي أعاده معلمك فقط");
    expect(text).not.toContain("عدّل الأسئلة فقط");
  });
});

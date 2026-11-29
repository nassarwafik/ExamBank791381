// @vitest-environment happy-dom
//
// Tadris+ TU3 — the student's side of «إرجاع للتعديل» (docs/enterprise-individual-tutoring-tu-plan.md §9): the result page of a returned
// task names the questions to revise and offers «ابدأ التعديل»; inside the revision attempt each returned question shows the teacher's
// comment and stays editable, every other question says «مقبولة» and its inputs are disabled (the server enforces the same lock); the task
// card says «أُعيدت للتعديل». TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";
import StudentAssignmentCard from "./student/StudentAssignmentCard";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const result = { attemptNumber: 1, submittedAt: "2026-11-20T12:00:00.000Z", score: 2, totalMarks: 5, percentage: 40, manualReviewMarks: 0, finalized: true, gradingStatus: "final", teacherFeedback: "", resultsVisible: true };
const base = (over: Record<string, unknown> = {}) => ({
  attemptsUsed: 1, allowedAttempts: 2, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "2026-12-10T10:00:00.000Z", durationMinutes: 0, timed: false,
  attemptModelVersion: 2, requiresStart: true, serverNow: "2026-11-21T12:00:00.000Z", activeAttempt: null, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: true, canWrite: false, draftAnswers: {}, draftSavedAt: "", draftRevision: 3, latestResult: result, attempts: [result], ...over
});
const revision = (started: boolean) => ({ round: 1, fromAttempt: 1, questionIds: ["q2"], comments: { q2: "راجع تعريف الحلقة" }, feedback: "أحسنت في الأول", started });
const exam = { title: "امتحان", metadata: {}, questions: [
  { id: "q1", examQuestionId: "q1", presentationType: "shortAnswer", text: "السؤال الأول", marks: 2 },
  { id: "q2", examQuestionId: "q2", presentationType: "shortAnswer", text: "السؤال الثاني", marks: 3 }
] };
const assignment = { assignmentId: "asg1", title: "تمارين", instructions: "", openAt: "", dueAt: "2026-12-10T10:00:00.000Z", effectiveDueAt: "2026-12-10T10:00:00.000Z", maxAttempts: 1, durationMinutes: 0, requiresStart: true, timed: false, questionCount: 2, totalMarks: 5, exam };
function mount(state: unknown) {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  (globalThis as { fetch?: unknown }).fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, state }) } as Response));
  return render(<StudentExamPage token="t" assignment={assignment as never} studentName="ليان" className="حصص" onBack={() => {}} onLogout={() => {}} />);
}

describe("TU3 — a returned task on the student's exam page", () => {
  it("the result page names the question to revise, the teacher's note, and offers «ابدأ التعديل»", async () => {
    mount(base({ revision: revision(false) }));
    const banner = await screen.findByTestId("revision-banner");
    expect(banner.textContent).toContain("أعاد معلمك هذه المهمة للتعديل");
    expect(banner.textContent).toContain("عدّل السؤال 2 فقط");
    expect(banner.textContent).toContain("أحسنت في الأول");
    expect(screen.getByRole("button", { name: "ابدأ التعديل" })).toBeTruthy();
  });

  it("without a revision the result page is unchanged (pin)", async () => {
    mount(base({ allowedAttempts: 2 }));
    await screen.findByRole("button", { name: /بدء محاولة جديدة \(2 من 2\)/ });
    expect(screen.queryByTestId("revision-banner")).toBeNull();
  });

  it("inside the revision attempt: the accepted question is read only, the returned one shows the comment and is editable", async () => {
    const active = { attemptNumber: 2, startedAt: "2026-11-21T11:00:00.000Z", endsAt: "", status: "started" };
    mount(base({ attemptsUsed: 1, activeAttempt: active, canWrite: true, canStartAttempt: false, draftAnswers: { q1: { kind: "text", value: "إجابتي" }, q2: { kind: "text", value: "خطأ" } }, revision: revision(true) }));
    expect((await screen.findByTestId("revision-banner")).textContent).toContain("عدّل السؤال 2 فقط");
    const locked = await screen.findByTestId("revision-q-locked");
    expect(locked.textContent).toContain("إجابتك على هذا السؤال مقبولة");
    const field1 = document.querySelector(".iex-page textarea, .iex-page input[type=text], textarea") as HTMLTextAreaElement | HTMLInputElement | null;
    expect(field1).toBeTruthy();
    expect(field1!.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /التالي/ }));
    const returned = await screen.findByTestId("revision-q-returned");
    expect(returned.textContent).toContain("راجع تعريف الحلقة");
    const field2 = document.querySelector("textarea, input[type=text]") as HTMLTextAreaElement | HTMLInputElement;
    expect(field2.disabled).toBe(false);
  });
});

describe("TU3 — the task card", () => {
  const item = { assignmentId: "asg1", title: "تمارين", instructions: "", openAt: "", dueAt: "2026-12-10T10:00:00.000Z", questionCount: 2, totalMarks: 5, availability: "open", attemptsUsed: 1, allowedAttempts: 2, canAttempt: true, latestScore: 2, latestPercentage: 40, createdAt: "" };
  it("a returned task says so and its action is «ابدأ التعديل»; another task is unchanged", () => {
    const { unmount } = render(<StudentAssignmentCard item={{ ...item, revision: { round: 2 } } as never} busy={false} onOpen={() => {}} now={Date.parse("2026-11-21T12:00:00.000Z")} />);
    expect(screen.getByTestId("card-revision").textContent).toBe("أُعيدت للتعديل · الجولة 2");
    expect(screen.getByRole("button", { name: "ابدأ التعديل" })).toBeTruthy();
    unmount();
    render(<StudentAssignmentCard item={item as never} busy={false} onOpen={() => {}} now={Date.parse("2026-11-21T12:00:00.000Z")} />);
    expect(screen.queryByTestId("card-revision")).toBeNull();
    expect(within(document.body).queryByRole("button", { name: "ابدأ التعديل" })).toBeNull();
  });
});

// @vitest-environment happy-dom
//
// Tadris+ TU3 — «إرجاع للتعديل» in the review page (docs/enterprise-individual-tutoring-tu-plan.md §9), through the REAL AssignmentReview
// with a routed fetch mock: shown only for a tutoring class and only on the latest attempt; the questions short of full marks are
// suggested; unsaved grading edits block it; a confirmation, then ONE request with the review revision the teacher saw; an open request
// shows its state; a server refusal is shown in its own words and the page reloads. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor, fireEvent, within } from "@testing-library/react";
import AssignmentReview from "../AssignmentReview";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const att = (n: number) => ({ attemptNumber: n, submittedAt: "2026-11-20T10:00:00.000Z", score: 6, totalMarks: 10, percentage: 60, manualReviewMarks: 0, finalized: true, gradingStatus: "final", startedAt: "", endedAt: "", endReason: "submitted", timedOut: false, teacherFeedback: "عام", reviewRevision: 2 });
const qs = [
  { questionId: "q1", questionNumber: 1, text: "س1", marks: 2, type: "shortAnswer", studentAnswer: { kind: "text", value: "أ" }, expectedAnswer: { text: "أ" }, autoGrade: { score: 2, manualReview: false }, manualScore: null, teacherComment: "" },
  { questionId: "q2", questionNumber: 2, text: "س2", marks: 3, type: "shortAnswer", studentAnswer: { kind: "text", value: "ب" }, expectedAnswer: { text: "ج" }, autoGrade: { score: 0, manualReview: false }, manualScore: null, teacherComment: "راجع" },
  { questionId: "q3", questionNumber: 3, text: "س3", marks: 5, type: "shortAnswer", studentAnswer: { kind: "text", value: "د" }, expectedAnswer: { text: "د" }, autoGrade: { score: 4, manualReview: false }, manualScore: 4, teacherComment: "" }
];
type Opts = { tutoring?: boolean; open?: boolean; attempts?: number[]; returnReply?: { status: number; body: unknown } };
let posts: Record<string, unknown>[] = [];
function mount(o: Opts = {}, initialAttempt = 1) {
  posts = [];
  let open = !!o.open;
  const attempts = (o.attempts || [1]).map(att);
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init && init.method) || "GET";
    if (method === "GET") {
      const n = Number(new URL(url, "http://x").searchParams.get("attemptNumber"));
      const body = { ok: true, ...(o.tutoring === false ? { tutoring: false } : { tutoring: true, revision: { open: open ? { round: 1, fromAttempt: 1, questionIds: ["q2"], requestedAt: "2026-11-21T10:00:00.000Z" } : null, roundsUsed: open ? 1 : 0, maxRounds: 5 } }), assignment: { assignmentId: "a1", title: "واجب", totalMarks: 10 }, student: { studentId: "s1", studentName: "ليان", studentCode: "c1" }, attempt: att(n), attempts, questions: qs };
      return Promise.resolve({ status: 200, ok: true, json: async () => body } as Response);
    }
    const b = JSON.parse(String(init?.body || "{}"));
    posts.push(b);
    const reply = o.returnReply || { status: 200, body: { ok: true, revision: { open: { round: 1, fromAttempt: 1, questionIds: b.questionIds, requestedAt: "" }, roundsUsed: 1, maxRounds: 5 } } };
    if (reply.status === 200) open = true;
    return Promise.resolve({ status: reply.status, ok: reply.status < 400, headers: new Headers(), json: async () => reply.body } as Response);
  }) as unknown as typeof fetch;
  const onSaved = vi.fn();
  render(<AssignmentReview token="t" assignmentId="a1" studentId="s1" initialAttempt={initialAttempt} onClose={() => {}} onSaved={onSaved} />);
  return { onSaved };
}
const panel = async () => (await screen.findByRole("heading", { name: "إرجاع للتعديل" })).closest("section") as HTMLElement;
const confirmEl = () => waitFor(() => { const el = document.querySelector('.eb-confirm[role="dialog"]') as HTMLElement | null; if (!el) throw new Error("no confirm"); return el; });

describe("TU3 — «إرجاع للتعديل» in the review", () => {
  it("is absent in a regular class", async () => {
    mount({ tutoring: false });
    await screen.findByText(/ليان/);
    expect(screen.queryByRole("heading", { name: "إرجاع للتعديل" })).toBeNull();
  });

  it("suggests the questions short of full marks; a confirmation, then one request with the review revision seen", async () => {
    const { onSaved } = mount();
    const p = await panel();
    const box = (n: number) => within(p).getByRole("checkbox", { name: new RegExp("السؤال " + n) }) as HTMLInputElement;
    expect([box(1).checked, box(2).checked, box(3).checked]).toEqual([false, true, true]);
    fireEvent.click(box(3));
    fireEvent.click(within(p).getByRole("button", { name: /إرجاع الأسئلة المحددة للتعديل \(1\)/ }));
    const c = await confirmEl();
    expect(c.textContent).toContain("سيعدّل ليان الأسئلة: 2");
    expect(posts).toEqual([]);
    fireEvent.click(within(c).getByRole("button", { name: "إرجاع للتعديل" }));
    await waitFor(() => expect(posts).toEqual([{ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 1, questionIds: ["q2"], expectedReviewRevision: 2 }]));
    expect(await screen.findByText("✓ أُرجعت المهمة للتعديل، وأُبلغ الطالب.")).toBeTruthy();
    expect(await screen.findByTestId("rv-revision-open")).toBeTruthy();
    expect(onSaved).toHaveBeenCalled();
  });

  it("sends the new personal deadline when one is chosen", async () => {
    mount();
    const p = await panel();
    fireEvent.change(within(p).getByLabelText(/موعد جديد للطالب/), { target: { value: "2026-12-05T18:00" } });
    fireEvent.click(within(p).getByRole("button", { name: /إرجاع الأسئلة المحددة/ }));
    fireEvent.click(within(await confirmEl()).getByRole("button", { name: "إرجاع للتعديل" }));
    await waitFor(() => expect(posts[0]).toMatchObject({ dueAt: new Date("2026-12-05T18:00").toISOString() }));
  });

  it("unsaved grading edits block it until saved", async () => {
    mount();
    const p = await panel();
    fireEvent.change(screen.getByPlaceholderText(/أداء جيد/), { target: { value: "تعديل لم يُحفظ" } });
    expect(within(p).getByRole("note").textContent).toContain("احفظ التصحيح أولًا");
    expect((within(p).getByRole("button", { name: /إرجاع الأسئلة المحددة/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("an open request shows its state and no picker", async () => {
    mount({ open: true });
    const open = await screen.findByTestId("rv-revision-open");
    expect(open.textContent).toContain("الجولة 1 من 5");
    expect(open.textContent).toContain("الأسئلة المُرجَعة: 2");
    expect(screen.queryByRole("button", { name: /إرجاع الأسئلة المحددة/ })).toBeNull();
  });

  it("an earlier attempt offers nothing (only the latest can be returned)", async () => {
    mount({ attempts: [1, 2] }, 1);
    await screen.findByText(/ليان/);
    expect(screen.queryByRole("heading", { name: "إرجاع للتعديل" })).toBeNull();
  });

  it("a server refusal is shown in its own words", async () => {
    mount({ returnReply: { status: 409, body: { ok: false, code: "REVISION_DEADLINE_REQUIRED", error: "انتهى موعد هذا الواجب. حدّد موعدًا جديدًا للتعديل." } } });
    const p = await panel();
    fireEvent.click(within(p).getByRole("button", { name: /إرجاع الأسئلة المحددة/ }));
    fireEvent.click(within(await confirmEl()).getByRole("button", { name: "إرجاع للتعديل" }));
    expect(await screen.findByText("انتهى موعد هذا الواجب. حدّد موعدًا جديدًا للتعديل.")).toBeTruthy();
  });
});

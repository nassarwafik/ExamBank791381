// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import type { ReactNode } from "react";
import { render, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import Gradebook from "./Gradebook";
import AssignmentsPanel from "../AssignmentsPanel";
import { TeacherAccessContext } from "../shell/teacherAccessContext";
import type { Item, StudentResult, CodingGradingStatus } from "./types";

// Phase R1 (owner decision 2026-12-22) — the bulk «إعادة محاولة التصحيح البرمجي» button also appears when a coding answer has
// stayed 10 minutes without being sent to grading. The SERVER decides it (it reports such a target as stale, see
// api/tests/coding-retry-stuck-pending-r1.test.js); the gradebook only shows what the server reports. The button and its
// confirmation now say plainly what one click does. The summaries below are the exact shapes the server sends.
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }))));

const BULK = "إعادة محاولة التصحيح البرمجي";
const HINT = "يعيد إرسال الإجابات البرمجية المتعثرة إلى التصحيح الآلي، ومنها ما بقي عشر دقائق دون إرسال. لا تتغير الإجابات ولا العلامات المكتملة.";
const STUCK_ONLY: CodingGradingStatus = { pending: 0, retryable: 0, stale: 1 };        // one never-dispatched target, 10 minutes or more
const QUEUED_ONLY: CodingGradingStatus = { pending: 1, retryable: 0, stale: 0 };       // saved under 10 minutes ago
const MIXED: CodingGradingStatus = { pending: 2, retryable: 0, stale: 1 };
const item = { assignmentId: "a1", title: "واجب", status: "published", maxAttempts: 1, questionCount: 1, totalMarks: 10 } as unknown as Item;
const row = (id: string, name: string, codingGrading?: CodingGradingStatus): StudentResult => ({ studentId: id, studentName: name, studentCode: id, attemptsUsed: 1, allowedAttempts: 1, dueAtOverride: null, attempts: [],
  latestResult: { attemptNumber: 1, score: 0, totalMarks: 10, percentage: 0, submittedAt: "", finalized: false, manualReviewMarks: 10, ...(codingGrading ? { codingGrading } : {}) } } as unknown as StudentResult);
const access = (capabilities: string[] | null, ui: ReactNode) => <TeacherAccessContext.Provider value={capabilities ? { status: "ok", enforced: true, capabilities } : null}>{ui}</TeacherAccessContext.Provider>;
function mount(summary: CodingGradingStatus | null, { capabilities = null as string[] | null, archived = false } = {}) {
  const onBulk = vi.fn();
  render(access(capabilities, <Gradebook assignment={{ ...item, ...(archived ? { status: "archived" } : {}) } as Item} rows={[row("s1", "أحمد", summary || undefined)]} totalRows={1} gradingOf={() => "pendingReview"} busy={false} search="" onSearch={() => {}} filter="all" onFilter={() => {}} sort="name" onSort={() => {}}
    onReview={() => {}} onGrant={() => {}} onReopen={() => {}} onExtend={() => {}} onDeadline={() => {}} onEndAttempt={() => {}} fmt={v => v}
    codingSummary={summary} onBulkCodingRetry={onBulk} />));
  return { onBulk };
}
const bulkButton = () => screen.queryByRole("button", { name: BULK });

describe("R1-U — the bulk retry button for a never-dispatched answer", () => {
  it("U1 shown when the server reports a target stuck 10 minutes or more (stale); the click calls back", () => {
    const { onBulk } = mount(STUCK_ONLY);
    fireEvent.click(bulkButton()!);
    expect(onBulk).toHaveBeenCalledTimes(1);
  });

  it("U2 hidden while the only open target was saved under 10 minutes ago (pending)", () => {
    mount(QUEUED_ONLY);
    expect(bulkButton()).toBeNull();
  });

  it("U3 mixed: shown; the card keeps the queued answers «in grading» and counts the stuck one as needing a retry", () => {
    mount(MIXED);
    expect(bulkButton()).not.toBeNull();
    const card = screen.getByTestId("coding-summary-card");
    expect(card.textContent).toContain("قيد التصحيح: 2");
    expect(card.textContent).toContain("بحاجة لإعادة محاولة: 1");
  });

  it("U4 presentation follows the capability: without assignments.grading.grade no button (the server refuses anyway); with it, shown", () => {
    mount(STUCK_ONLY, { capabilities: ["assignments.schedule.set"] });
    expect(bulkButton()).toBeNull();
    cleanup();
    mount(STUCK_ONLY, { capabilities: ["assignments.grading.grade"] });
    expect(bulkButton()).not.toBeNull();
    cleanup();
    mount(STUCK_ONLY, { archived: true });
    expect(bulkButton()).toBeNull();
  });

  it("U5 the Arabic label and its plain explanation (Arabic only, no Latin text to break the right-to-left line)", () => {
    mount(STUCK_ONLY);
    const b = bulkButton()!;
    expect(b.textContent).toBe(BULK);
    expect(b.getAttribute("title")).toBe(HINT);
    expect(b.getAttribute("title")).not.toMatch(/[A-Za-z]/);
  });
});

describe("R1-C — the confirmation says what one click does", () => {
  const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true }];
  const ASSIGNMENT = { assignmentId: "a1", classId: "c1", className: "الحادي عشر", title: "واجب برمجة", instructions: "x", status: "published", openAt: "", dueAt: "2026-01-01T13:00:00.000Z", questionCount: 1, totalMarks: 10, maxAttempts: 1, durationMinutes: 0, attemptPolicy: "continuous" };
  const attempt = { attemptNumber: 1, score: 0, totalMarks: 10, percentage: 0, submittedAt: "2026-01-01T10:20:00.000Z", finalized: false, manualReviewMarks: 10, gradingStatus: "pendingReview", endReason: "submitted", codingGrading: STUCK_ONLY };
  const student = { studentId: "s1", studentName: "طالب متعثر", studentCode: "S1", attemptsUsed: 1, allowedAttempts: 1, dueAtOverride: null, attemptStatus: "submitted", gradingStatus: "pendingReview", activeAttempt: null, timed: false, attempts: [attempt], latestResult: { ...attempt, teacherFeedback: "" } };
  const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as Response);

  it("C1 it names the three kinds of stuck answers, the same version, and that answers, manual reviews and marks stay", async () => {
    (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
    const posts: unknown[] = [];
    (globalThis as { fetch?: unknown }).fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input), method = (init && init.method) || "GET";
      if (url.includes("/api/assignments") && method !== "POST") return json({ ok: true, assignments: [ASSIGNMENT] });
      if (url.includes("/api/saved-exams")) return json({ ok: true, exams: [] });
      if (url.includes("/api/assignment-results") && method !== "POST") return json({ ok: true, assignment: { assignmentId: "a1", title: "واجب برمجة", dueAt: ASSIGNMENT.dueAt, durationMinutes: 0, maxAttempts: 1, totalMarks: 10 }, stats: { students: 1, submitted: 1, pendingReview: 1, average: 0, highest: 0, lowest: 0 }, students: [student], codingSummary: STUCK_ONLY });
      if (url.includes("/api/coding/bulk-retry")) { posts.push(JSON.parse(String(init!.body))); return json({ ok: true, scheduled: 1, dispatched: 1, retryable: 0, hasMore: false }); }
      return json({ ok: true });
    }) as unknown as typeof fetch;
    const r = render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
    fireEvent.click(await r.findByRole("button", { name: "فتح" }));
    await r.findByText("طالب متعثر");
    fireEvent.click(r.getByRole("button", { name: BULK }));
    const dialog = await waitFor(() => { const el = document.querySelector('.eb-confirm[role="dialog"]') as HTMLElement | null; if (!el) throw new Error("no confirm yet"); return el; });
    expect(dialog.textContent).toContain("سيُعاد إرسال الأسئلة البرمجية المتعثرة إلى خادم التنفيذ بنفس الإصدار: ما تعذّر إرساله أو تنفيذه، وما بقي عشر دقائق دون إرسال، وما لم يصل ردّه منذ نصف ساعة.");
    expect(dialog.textContent).toContain("لن تتغير الإجابات أو المراجعات اليدوية");
    fireEvent.click(within(dialog).getByRole("button", { name: "إعادة المحاولة" }));
    await waitFor(() => expect(posts).toEqual([{ assignmentId: "a1" }]));
    await r.findByText("تمت جدولة إعادة المحاولة لـ 1 أسئلة برمجية.");
  });
});

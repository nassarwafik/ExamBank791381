// @vitest-environment happy-dom
//
// Tadris+ TU4 — «متابعة الطلاب» and «مطلوب الآن» (docs/enterprise-individual-tutoring-tu-plan.md §10), through the REAL components with a
// routed fetch mock: one request per student shown; a tab per (non-archived) student; each task's state and the chain of attempts with
// marks, the revision round and the open return; an attempt opens its grading page; the student's «مطلوب الآن» lists the tasks to act on,
// a returned one first, each once. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import StudentTimeline from "./StudentTimeline";
import StudentLessons from "../student/StudentLessons";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
const TIMELINE: Record<string, unknown> = {
  s1: { ok: true, lessons: [{ lessonId: "l1", title: "الحلقات", scheduledAt: "2026-11-20T15:00:00.000Z", status: "done", studentNote: "ملاحظة لليان", tasks: [
    { assignmentId: "a1", title: "تمارين الحلقات", status: "published", state: "submitted", attempts: [
      { attemptNumber: 1, submittedAt: "", score: 2, totalMarks: 5, percentage: 40, gradingStatus: "final" },
      { attemptNumber: 2, submittedAt: "", score: 5, totalMarks: 5, percentage: 100, gradingStatus: "final", revisionOf: 1, revisionRound: 1 }] },
    { assignmentId: "a2", title: "مسألة المصفوفة", status: "published", state: "returned", round: 2, attempts: [{ attemptNumber: 1, submittedAt: "", score: 1, totalMarks: 4, percentage: 25, gradingStatus: "pendingReview" }], openRevision: { round: 2, fromAttempt: 1, questionCount: 1 } },
    { assignmentId: "a3", title: "واجب مؤجل", status: "draft", attempts: [] }] }] },
  s2: { ok: true, lessons: [{ lessonId: "l1", title: "الحلقات", scheduledAt: "", status: "planned", tasks: [{ assignmentId: "a1", title: "تمارين الحلقات", status: "published", state: "todo", attempts: [] }] }] }
};
let urls: string[] = [];
function mountTimeline(onOpenReview = vi.fn()) {
  urls = [];
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
    const url = String(input); urls.push(url);
    return Promise.resolve(json(TIMELINE[new URL("http://x" + url).searchParams.get("studentId") || ""] || { ok: false }, 200));
  }) as unknown as typeof fetch;
  render(<StudentTimeline token="t" classId="t1" students={[{ userId: "s1", displayName: "ليان" }, { userId: "s2", displayName: "آدم" }, { userId: "s9", displayName: "مؤرشف", archived: true }]} onOpenReview={onOpenReview} />);
  return onOpenReview;
}

describe("TU4 — «متابعة الطلاب» (teacher)", () => {
  it("shows the first student's path: states, the chain with marks and the revised round, the open return, their note", async () => {
    mountTimeline();
    const chain = await screen.findByRole("list", { name: "محاولات تمارين الحلقات" });
    expect(within(chain).getAllByRole("button").map(b => b.textContent)).toEqual(["المحاولة 1: 2/5", "تعديل الجولة 1: 5/5"]);
    expect(screen.getByText("سُلِّمت")).toBeTruthy();
    expect(screen.getByText("أُرجعت للتعديل · الجولة 2")).toBeTruthy();
    expect(screen.getByText("أُرجعت للتعديل (الجولة 2)")).toBeTruthy();
    expect(screen.getByText(/بانتظار التصحيح/)).toBeTruthy();
    expect(screen.getByText("مسودة")).toBeTruthy();
    expect(screen.getByText("ملاحظة لليان")).toBeTruthy();
    expect(urls).toEqual(["/api/tutoring-timeline?classId=t1&studentId=s1"]);
  });

  it("a tab per non-archived student; switching reads that student only", async () => {
    mountTimeline();
    const tabs = await screen.findByRole("group", { name: "اختر الطالب" });
    expect(within(tabs).getAllByRole("button").map(b => b.textContent)).toEqual(["ليان", "آدم"]);
    fireEvent.click(within(tabs).getByRole("button", { name: "آدم" }));
    expect(await screen.findByText("لم يسلّم بعد")).toBeTruthy();
    expect(screen.queryByText("ملاحظة لليان")).toBeNull();
    expect(urls).toEqual(["/api/tutoring-timeline?classId=t1&studentId=s1", "/api/tutoring-timeline?classId=t1&studentId=s2"]);
  });

  it("an attempt opens its grading page with that student and attempt", async () => {
    const open = mountTimeline();
    fireEvent.click(await screen.findByRole("button", { name: /تعديل الجولة 1/ }));
    expect(open).toHaveBeenCalledWith("a1", "s1", 2);
  });
});

describe("TU4 — «مطلوب الآن» (student)", () => {
  const LESSONS = { ok: true, classes: [{ classId: "t1", className: "حصص", lessons: [
    { lessonId: "l2", classId: "t1", title: "الحصة القادمة", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [
      { assignmentId: "a5", title: "مهمة جديدة", dueAt: "", state: "todo" }, { assignmentId: "a1", title: "تمارين الحلقات", dueAt: "", state: "submitted" }] },
    { lessonId: "l1", classId: "t1", title: "الحصة السابقة", scheduledAt: "2026-11-20T15:00:00.000Z", durationMinutes: 60, status: "done", assignments: [
      { assignmentId: "a2", title: "مسألة المصفوفة", dueAt: "", state: "returned", round: 2 }, { assignmentId: "a5", title: "مهمة جديدة", dueAt: "", state: "todo" }, { assignmentId: "a4", title: "قديمة", dueAt: "", state: "missed" }] }] }] };
  it("lists the tasks to act on, a returned task first, each once; a submitted or missed task is not in it", async () => {
    globalThis.fetch = vi.fn(() => Promise.resolve(json(LESSONS))) as unknown as typeof fetch;
    const open = vi.fn();
    render(<StudentLessons token="s" onOpenAssignment={open} />);
    const list = await screen.findByRole("list", { name: "مطلوب الآن" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map(li => within(li).getByRole("button").textContent)).toEqual(["مسألة المصفوفة", "مهمة جديدة"]);
    expect(items[0].textContent).toContain("أُعيدت للتعديل · الجولة 2");
    fireEvent.click(within(items[0]).getByRole("button"));
    await waitFor(() => expect(open).toHaveBeenCalledWith("a2"));
  });

  it("no task to act on → no «مطلوب الآن» (pin)", async () => {
    globalThis.fetch = vi.fn(() => Promise.resolve(json({ ok: true, classes: [{ classId: "t1", className: "حصص", lessons: [{ lessonId: "l1", classId: "t1", title: "حصة", scheduledAt: "", durationMinutes: 0, status: "done", assignments: [{ assignmentId: "a1", title: "تم", dueAt: "", state: "submitted" }] }] }] }))) as unknown as typeof fetch;
    render(<StudentLessons token="s" onOpenAssignment={() => {}} />);
    await screen.findByRole("heading", { name: "حصصي" });
    expect(screen.queryByRole("list", { name: "مطلوب الآن" })).toBeNull();
  });
});

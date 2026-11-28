// @vitest-environment happy-dom
//
// Tadris+ TU1 — «حصصي» in the student portal: asked for (one GET) only when the dashboard flags a tutoring class of the student, and
// shown on the tasks view above «المهام والواجبات»; a student of regular classes only sends no request and sees nothing new (their
// page stays exactly as before: the request counts of the UX-7a tests are unchanged). A task of a lesson opens its assignment the same
// way its card does. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import { openStudentView } from "./student/portalViews.testkit";
import StudentPortal from "./StudentPortal";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => body } as Response);
const student = { userId: "u1", code: "C1", displayName: "ليان", classId: "t1", avatarId: "a1", shareAchievements: true };
const stats = { assigned: 1, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null };
const task = { assignmentId: "a1", title: "تمارين الحلقات", instructions: "", openAt: "", dueAt: "2026-12-10T10:00:00.000Z", effectiveDueAt: "", questionCount: 3, totalMarks: 10, durationMinutes: 0, availability: "open", attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, attemptStatus: "not_started", hasActiveAttempt: false, latestScore: null, latestPercentage: null, latestResult: null, createdAt: "" };
const LESSONS = { ok: true, classes: [{ classId: "t1", className: "حصص ليان", lessons: [{ lessonId: "l1", classId: "t1", title: "الحصة القادمة", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [{ assignmentId: "a1", title: "تمارين الحلقات", dueAt: "" }] }] }] };

function mount(tutoring: boolean) {
  const calls: { url: string; method: string }[] = [];
  const dashboard = { ok: true, student, classroom: { classId: "t1", name: "حصص ليان", grade: "12", schoolYear: "2026" }, classes: [{ classId: "t1", name: "حصص ليان", grade: "12", schoolYear: "2026", shared: false, ...(tutoring ? { tutoring: true } : {}) }], assignments: [task], stats, strength: null };
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    calls.push({ url, method });
    if (url.includes("/api/student-dashboard")) return res(200, dashboard);
    if (url.includes("/api/student-tutoring-lessons")) return res(200, LESSONS);
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/student-project-tracker")) return res(200, { ok: true, enrolled: false });
    if (url.includes("/api/student-learning-materials")) return res(200, { ok: true, materials: [] });
    if (url.includes("/api/student-assignment/") || url.includes("/api/student-assignments/")) return res(200, { ok: false });
    return res(404, { ok: false });
  }) as unknown as typeof fetch;
  render(<StudentPortal token="t" displayName="ليان" onLogout={() => {}} />);
  return calls;
}
const lessonCalls = (calls: { url: string }[]) => calls.filter(c => c.url.includes("/api/student-tutoring-lessons"));

describe("TU1 — «حصصي» in the student portal", () => {
  it("a student of regular classes only: no lessons request and no «حصصي» section", async () => {
    const calls = mount(false);
    await openStudentView("الواجبات");
    await screen.findByRole("region", { name: /المهام والواجبات/ });
    expect(lessonCalls(calls)).toEqual([]);
    expect(screen.queryByRole("region", { name: "حصصي" })).toBeNull();
  });

  it("a student of a tutoring class: one lessons request, and «حصصي» above the tasks", async () => {
    const calls = mount(true);
    await openStudentView("الواجبات");
    const region = await screen.findByRole("region", { name: "حصصي" });
    expect(region.textContent).toContain("الحصة القادمة");
    await waitFor(() => expect(lessonCalls(calls)).toHaveLength(1));
    const tasks = screen.getByRole("region", { name: /المهام والواجبات/ });
    expect(region.compareDocumentPosition(tasks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a task of a lesson opens its assignment (the same request as its card)", async () => {
    const calls = mount(true);
    await openStudentView("الواجبات");
    const region = await screen.findByRole("region", { name: "حصصي" });
    const before = calls.length;
    fireEvent.click(region.querySelector(".eb-sp-lesson-tasks button") as HTMLElement);
    await waitFor(() => expect(calls.slice(before).some(c => c.url.includes("a1"))).toBe(true));
  });
});

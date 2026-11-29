// @vitest-environment happy-dom
//
// Tadris+ P11-A fix — a student in more than one class sees the class name on each task card («الصف: …»). The dashboard sends the
// student's open classes (`classes[]`); the portal used to keep the dashboard WITHOUT that list, so `multiClass` was never true and the
// name never showed. A student in one class keeps the card exactly as before (no class line). TEST data only.
// Fail-first: on c27c1b15 (and on the TU1 head a2cb58ed) the «الصف: …» line is missing for the student in two classes.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import { openStudentView } from "./student/portalViews.testkit";
import StudentPortal from "./StudentPortal";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => body } as Response);
const student = { userId: "u1", code: "C1", displayName: "ليان", classId: "cA", avatarId: "a1", shareAchievements: true };
const stats = { assigned: 2, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null };
const task = (assignmentId: string, title: string, classId: string, className: string) => ({ assignmentId, title, classId, className, instructions: "", openAt: "", dueAt: "2026-12-10T10:00:00.000Z", effectiveDueAt: "", questionCount: 3, totalMarks: 10, durationMinutes: 0, availability: "open", attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, attemptStatus: "not_started", hasActiveAttempt: false, latestScore: null, latestPercentage: null, latestResult: null, createdAt: "" });
const CA = { classId: "cA", name: "الثاني عشر 3", grade: "12", schoolYear: "2026", shared: false };
const CB = { classId: "cB", name: "برمجة متقدمة", grade: "12", schoolYear: "2026", shared: true };

function mount(classes: unknown[], assignments: unknown[]) {
  const dashboard = { ok: true, student, classroom: { classId: "cA", name: "الثاني عشر 3", grade: "12", schoolYear: "2026" }, classes, assignments, stats, strength: null };
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/student-dashboard")) return res(200, dashboard);
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/student-project-tracker")) return res(200, { ok: true, enrolled: false });
    if (url.includes("/api/student-learning-materials")) return res(200, { ok: true, materials: [] });
    return res(404, { ok: false });
  }) as unknown as typeof fetch;
  render(<StudentPortal token="t" displayName="ليان" onLogout={() => {}} />);
}
const cardOf = (title: string) => (screen.getAllByText(title).map(n => n.closest(".student-assignment-card")).find(Boolean)) as HTMLElement;

describe("P11-A — the class name on a task card", () => {
  it("a student in two classes sees «الصف: …» on each task, with that task's own class", async () => {
    mount([CA, CB], [task("a1", "واجب الشبكات", "cA", "الثاني عشر 3"), task("b1", "مشروع الخوارزميات", "cB", "برمجة متقدمة")]);
    await openStudentView("الواجبات");
    await screen.findByRole("region", { name: /المهام والواجبات/ });
    expect(within(cardOf("واجب الشبكات")).getByTestId("card-class").textContent).toBe("الصف: الثاني عشر 3");
    expect(within(cardOf("مشروع الخوارزميات")).getByTestId("card-class").textContent).toBe("الصف: برمجة متقدمة");
  });

  it("a student in one class sees no class line (the card is unchanged)", async () => {
    mount([CA], [task("a1", "واجب الشبكات", "cA", "الثاني عشر 3")]);
    await openStudentView("الواجبات");
    await screen.findByRole("region", { name: /المهام والواجبات/ });
    expect(within(cardOf("واجب الشبكات")).queryByTestId("card-class")).toBeNull();
  });

  it("a dashboard without a class list (an older API) shows no class line", async () => {
    mount(undefined as unknown as unknown[], [task("a1", "واجب الشبكات", "cA", "الثاني عشر 3")]);
    await openStudentView("الواجبات");
    await screen.findByRole("region", { name: /المهام والواجبات/ });
    expect(within(cardOf("واجب الشبكات")).queryByTestId("card-class")).toBeNull();
  });
});

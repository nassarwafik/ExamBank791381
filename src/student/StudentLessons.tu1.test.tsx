// @vitest-environment happy-dom
//
// Tadris+ TU1 — «حصصي» on the student's tasks view (GET /api/student-tutoring-lessons): nothing at all for a student without a tutoring
// class or after a failed read; the next lesson first; a task opens its assignment; the summary and the student's own note only on a
// lesson that is done. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import StudentLessons from "./StudentLessons";

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body } as unknown as Response);
const reply = (body: unknown, status = 200) => { globalThis.fetch = vi.fn(async () => json(body, status)) as unknown as typeof fetch; };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const CLASSES = [{
  classId: "t1", className: "حصص ليان", lessons: [
    { lessonId: "old", classId: "t1", title: "الحصة السابقة", scheduledAt: "2026-11-20T15:00:00.000Z", durationMinutes: 60, status: "done", assignments: [], completedAt: "2026-11-20T16:00:00.000Z", studentSummary: "راجعنا الحلقات", myNote: "أحسنت في السؤال 2" },
    { lessonId: "later", classId: "t1", title: "بعد أسبوعين", scheduledAt: "2026-12-15T15:00:00.000Z", durationMinutes: 45, status: "planned", assignments: [] },
    { lessonId: "next", classId: "t1", title: "الحصة القادمة", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [{ assignmentId: "a1", title: "تمارين الحلقات", dueAt: "" }] }
  ]
}];

describe("TU1 — «حصصي»", () => {
  it("renders nothing for a student without a tutoring class, and nothing after a failed read", async () => {
    reply({ ok: true, classes: [] });
    const a = render(<StudentLessons token="s" onOpenAssignment={() => {}} />);
    await Promise.resolve(); await Promise.resolve();
    expect(a.container.innerHTML).toBe("");
    a.unmount();
    reply({ ok: false }, 503);
    const b = render(<StudentLessons token="s" onOpenAssignment={() => {}} />);
    await Promise.resolve(); await Promise.resolve();
    expect(b.container.innerHTML).toBe("");
  });

  it("lists the upcoming lessons first (soonest first), then the earlier ones", async () => {
    reply({ ok: true, classes: CLASSES });
    render(<StudentLessons token="s" onOpenAssignment={() => {}} />);
    await screen.findByRole("heading", { name: "حصصي" });
    const titles = [...document.querySelectorAll(".eb-sp-lesson-head strong")].map(n => n.textContent);
    expect(titles).toEqual(["الحصة القادمة", "بعد أسبوعين", "الحصة السابقة"]);
  });

  it("a task of a lesson opens its assignment", async () => {
    reply({ ok: true, classes: CLASSES });
    const open = vi.fn();
    render(<StudentLessons token="s" onOpenAssignment={open} />);
    fireEvent.click(await screen.findByRole("button", { name: "تمارين الحلقات" }));
    expect(open).toHaveBeenCalledWith("a1");
  });

  it("the summary and the student's own note appear on the lesson that is done", async () => {
    reply({ ok: true, classes: CLASSES });
    render(<StudentLessons token="s" onOpenAssignment={() => {}} />);
    const done = (await screen.findByText("الحصة السابقة")).closest("li") as HTMLElement;
    expect(within(done).getByText("راجعنا الحلقات")).toBeTruthy();
    expect(within(done).getByText("أحسنت في السؤال 2")).toBeTruthy();
    const next = screen.getByText("الحصة القادمة").closest("li") as HTMLElement;
    expect(within(next).queryByText(/ملخص الحصة/)).toBeNull();
  });
});

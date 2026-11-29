// @vitest-environment happy-dom
//
// Tadris+ TU6 — «مهمة جديدة لهذه الحصة» on a lesson card (docs/enterprise-individual-tutoring-tu-plan.md §12): offered on a lesson that
// can still take tasks, to a teacher who may both change the lesson and create an assignment, in an active class; it hands over the
// lesson's identifiers and title only (App opens the wizard; the wizard links). Presentation only: the server decides every request.
// TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import TutoringLessonsPanel from "./TutoringLessonsPanel";
import { TeacherAccessContext } from "../shell/teacherAccessContext";
import type { TeacherLesson } from "./tutoringApi";

const CLASS = { classId: "c1", name: "حصص ليان", classType: "tutoring" };
const lesson = (over: Partial<TeacherLesson> = {}): TeacherLesson => ({
  lessonId: "les-1", classId: "c1", title: "الحلقات", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [],
  teacherNote: "", studentSummary: "", studentNotes: {}, revision: 1, createdAt: "2026-11-28T10:00:00.000Z", updatedAt: "", completedAt: "", ...over
});
let lessons: TeacherLesson[];
const json = (body: unknown) => ({ ok: true, status: 200, headers: new Headers(), json: async () => body } as unknown as Response);
beforeEach(() => {
  lessons = [lesson(), lesson({ lessonId: "les-2", title: "ملغاة", status: "cancelled" }), lesson({ lessonId: "les-3", title: "تمّت", status: "done" })];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("/api/tutoring-lessons?classId=")) return json({ ok: true, classId: "c1", lessons });
    if (url.startsWith("/api/assignments?classId=")) return json({ ok: true, assignments: [] });
    return json({ ok: true });
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type Access = { enforced: boolean; capabilities: string[] } | null;
function mount(onCompose: ((t: unknown) => void) | undefined, access: Access = null, classActive = true) {
  return render(<TeacherAccessContext.Provider value={access ? { status: "ok", ...access } : null}><TutoringLessonsPanel token="t" classroom={CLASS} classActive={classActive} students={[]} onComposeForLesson={onCompose} /></TeacherAccessContext.Provider>);
}
const card = async (title: string) => (await screen.findByRole("heading", { name: title })).closest("li") as HTMLElement;
const NEW = "مهمة جديدة لهذه الحصة";

describe("TU6 — «مهمة جديدة لهذه الحصة» on a lesson card", () => {
  it("a planned lesson offers it; it hands over the lesson's class, id and title", async () => {
    const onCompose = vi.fn();
    mount(onCompose);
    fireEvent.click(within(await card("الحلقات")).getByRole("button", { name: NEW }));
    expect(onCompose).toHaveBeenCalledWith({ classId: "c1", lessonId: "les-1", lessonTitle: "الحلقات" });
  });

  it("a finished lesson can still take tasks; a cancelled one cannot", async () => {
    mount(vi.fn());
    const onCompose = vi.fn();
    cleanup(); mount(onCompose);
    fireEvent.click(within(await card("تمّت")).getByRole("button", { name: NEW }));
    expect(onCompose).toHaveBeenCalledWith({ classId: "c1", lessonId: "les-3", lessonTitle: "تمّت" });   // that lesson's own id
    expect(within(await card("ملغاة")).queryByRole("button", { name: NEW })).toBeNull();
  });

  it("not offered without the right to create an assignment, nor to change the class's lessons", async () => {
    mount(vi.fn(), { enforced: true, capabilities: ["classes.class.view", "classes.class.manage", "assignments.assignment.view"] });
    expect(within(await card("الحلقات")).queryByRole("button", { name: NEW })).toBeNull();
    cleanup();
    mount(vi.fn(), { enforced: true, capabilities: ["classes.class.view", "assignments.assignment.create"] });
    expect(within(await card("الحلقات")).queryByRole("button", { name: NEW })).toBeNull();
    cleanup();
    mount(vi.fn(), { enforced: true, capabilities: ["classes.class.view", "classes.class.manage", "assignments.ready.assign"] });
    expect(within(await card("الحلقات")).getByRole("button", { name: NEW })).toBeTruthy();   // the «assign a ready exam» right is enough
  });

  it("not offered in an archived class, nor where no one can open the wizard", async () => {
    mount(vi.fn(), null, false);
    expect(within(await card("الحلقات")).queryByRole("button", { name: NEW })).toBeNull();
    cleanup();
    mount(undefined);
    expect(within(await card("الحلقات")).queryByRole("button", { name: NEW })).toBeNull();
  });
});

// @vitest-environment happy-dom
//
// Tadris+ TU1 — the «الحصص» panel of a tutoring class (docs/enterprise-individual-tutoring-tu-plan.md §3.2), through the REAL components
// and fetch path with a routed fetch mock: shown only for a tutoring class; a new lesson; adding a task; finishing a lesson with a
// summary and a note for one student (update over the revision seen, then «done»); a stale save that reloads instead of overwriting;
// read-only views (archived class, no access). TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import LazyTutoringLessons from "./LazyTutoringLessons";
import TutoringLessonsPanel from "./TutoringLessonsPanel";
import { TeacherAccessContext } from "../shell/teacherAccessContext";
import type { TeacherLesson } from "./tutoringApi";

const CLASS = { classId: "c1", name: "حصص ليان", classType: "tutoring" };
const STUDENTS = [{ userId: "s1", displayName: "ليان سعيد" }, { userId: "s2", displayName: "آدم ناصر" }, { userId: "s3", displayName: "مؤرشف", archived: true }];
const lesson = (over: Partial<TeacherLesson> = {}): TeacherLesson => ({
  lessonId: "les-1", classId: "c1", title: "الحلقات", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [],
  teacherNote: "ركّز على for", studentSummary: "", studentNotes: {}, revision: 1, createdAt: "2026-11-28T10:00:00.000Z", updatedAt: "", completedAt: "", ...over
});

let calls: { url: string; method: string; body: Record<string, unknown> | null }[] = [];
let lessons: TeacherLesson[];
let postReply: (body: Record<string, unknown>) => Response;
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
beforeEach(() => {
  calls = []; lessons = [lesson()];
  postReply = body => {
    const current = lessons.find(l => l.lessonId === body.lessonId) || lessons[0];
    if (body.action === "linkAssignment") return json({ ok: true, lesson: { ...current, revision: current.revision + 1, assignments: [{ assignmentId: String(body.assignmentId), title: "الوظيفة 1", status: "published", dueAt: "" }] } });
    if (body.action === "update") return json({ ok: true, lesson: { ...current, revision: current.revision + 1, studentSummary: String(body.studentSummary || ""), studentNotes: (body.studentNotes || {}) as Record<string, string> } });
    if (body.action === "setStatus") return json({ ok: true, lesson: { ...current, revision: current.revision + 1, status: body.status, studentSummary: "ملخص", studentNotes: { s1: "أحسنت" } } });
    return json({ ok: true, lesson: lesson({ lessonId: "les-2", title: String(body.title) }) });
  };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, method, body });
    if (method === "POST") return postReply(body);
    if (url.startsWith("/api/tutoring-lessons?classId=")) return json({ ok: true, classId: "c1", lessons });
    if (url.startsWith("/api/assignments?classId=")) return json({ ok: true, assignments: [{ assignmentId: "a1", title: "الوظيفة 1", status: "published", dueAt: "" }, { assignmentId: "a9", title: "قديم", status: "archived", dueAt: "" }] });
    return json({ ok: false, error: "unexpected" }, 500);
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mount = (props: Partial<{ classActive: boolean }> = {}, access: { enforced: boolean; capabilities: string[] } | null = null) =>
  render(<TeacherAccessContext.Provider value={access ? { status: "ok", ...access } : null}><TutoringLessonsPanel token="t" classroom={CLASS} classActive students={STUDENTS} {...props} /></TeacherAccessContext.Provider>);
const posts = () => calls.filter(c => c.method === "POST").map(c => c.body);

describe("TU1 — the lessons panel appears only for a tutoring class", () => {
  it("a regular class (or none) renders nothing and asks the server nothing", () => {
    const { container } = render(<LazyTutoringLessons token="t" classroom={{ classId: "r1", name: "عادي" }} classActive students={[]} />);
    expect(container.innerHTML).toBe("");
    render(<LazyTutoringLessons token="t" classroom={{ classId: "r2", name: "عادي", classType: "regular" }} classActive students={[]} />);
    render(<LazyTutoringLessons token="t" classroom={null} classActive students={[]} />);
    expect(calls).toEqual([]);
  });
});

describe("TU1 — planning and running lessons", () => {
  it("lists the lessons with their time, status and the teacher's own note", async () => {
    mount();
    const item = await screen.findByRole("heading", { name: "الحلقات" });
    const card = item.closest("li") as HTMLElement;
    expect(within(card).getByText("مخطّطة")).toBeTruthy();
    expect(within(card).getByText(/ركّز على for/)).toBeTruthy();
    expect(within(card).getByText(/ساعة/)).toBeTruthy();
  });

  it("creates a lesson with a request key, the time as an ISO instant and the length", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "حصة جديدة" }));
    const dialog = await screen.findByRole("dialog", { name: "حصة جديدة" });
    fireEvent.change(within(dialog).getByLabelText("عنوان الحصة"), { target: { value: "المصفوفات" } });
    fireEvent.change(within(dialog).getByLabelText("الموعد"), { target: { value: "2026-12-05T16:30" } });
    fireEvent.change(within(dialog).getByLabelText("المدة بالدقائق"), { target: { value: "45" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "إنشاء الحصة" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = posts()[0]!;
    expect(body).toMatchObject({ action: "create", classId: "c1", title: "المصفوفات", durationMinutes: 45 });
    expect(body.scheduledAt).toBe(new Date("2026-12-05T16:30").toISOString());
    expect(typeof body.requestKey).toBe("string");
    expect(await screen.findByText("✓ أُنشئت الحصة.")).toBeTruthy();
  });

  it("adds a task from the class's assignments (archived ones are not offered)", async () => {
    mount();
    const select = await screen.findByRole("combobox", { name: /إضافة مهمة إلى الحلقات/ });
    expect(within(select).queryByText("قديم")).toBeNull();
    fireEvent.change(select, { target: { value: "a1" } });
    await waitFor(() => expect(posts()[0]).toMatchObject({ action: "linkAssignment", lessonId: "les-1", assignmentId: "a1" }));
    expect(await screen.findByText("✓ أُضيفت المهمة إلى الحصة.")).toBeTruthy();
  });

  it("finishes a lesson: the summary and a note for one student over the revision seen, then «done»; archived students get no note box", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "إنهاء الحصة" }));
    const dialog = await screen.findByRole("dialog", { name: /إنهاء الحصة/ });
    expect(within(dialog).queryByLabelText("مؤرشف")).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("ملخص الحصة للطلاب"), { target: { value: "ملخص" } });
    fireEvent.change(within(dialog).getByLabelText("ليان سعيد"), { target: { value: "أحسنت" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "حفظ وإنهاء الحصة" }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[0]).toEqual({ action: "update", classId: "c1", lessonId: "les-1", expectedRevision: 1, studentSummary: "ملخص", studentNotes: { s1: "أحسنت" } });
    expect(posts()[1]).toEqual({ action: "setStatus", classId: "c1", lessonId: "les-1", status: "done" });
    expect(await screen.findByText(/انتهت الحصة/)).toBeTruthy();
    expect(await screen.findByText("تمّت")).toBeTruthy();
  });

  it("a stale save (another device saved first) reloads the lesson instead of overwriting it", async () => {
    postReply = () => json({ ok: false, code: "LESSON_STALE", error: "stale" }, 409);
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "تعديل" }));
    const dialog = await screen.findByRole("dialog", { name: "تعديل الحصة" });
    fireEvent.change(within(dialog).getByLabelText("عنوان الحصة"), { target: { value: "عنوان من جهاز قديم" } });
    lessons = [lesson({ title: "عنوان أحدث", revision: 3 })];
    fireEvent.click(within(dialog).getByRole("button", { name: "حفظ التغييرات" }));
    expect(await screen.findByText(/حُفظت نسخة أحدث من هذه الحصة/)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "عنوان أحدث" })).toBeTruthy();
    expect(posts()).toEqual([{ action: "update", classId: "c1", lessonId: "les-1", expectedRevision: 1, title: "عنوان من جهاز قديم" }]);
  });

  it("an edit sends only the fields that changed", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "تعديل" }));
    const dialog = await screen.findByRole("dialog", { name: "تعديل الحصة" });
    fireEvent.change(within(dialog).getByLabelText(/ملاحظتي/), { target: { value: "ملاحظة جديدة" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "حفظ التغييرات" }));
    await waitFor(() => expect(posts()).toEqual([{ action: "update", classId: "c1", lessonId: "les-1", expectedRevision: 1, teacherNote: "ملاحظة جديدة" }]));
  });
});

describe("TU1 — read-only views", () => {
  it("an archived class shows its lessons without any action", async () => {
    mount({ classActive: false });
    expect(await screen.findByRole("heading", { name: "الحلقات" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "حصة جديدة" })).toBeNull();
    expect(screen.queryByRole("button", { name: "إنهاء الحصة" })).toBeNull();
    expect(calls.some(c => c.url.startsWith("/api/assignments"))).toBe(false);
  });

  it("a teacher without «manage classes» sees the lessons but no action (the server refuses anyway)", async () => {
    mount({}, { enforced: true, capabilities: ["classes.class.view", "assignments.assignment.view"] });
    expect(await screen.findByRole("heading", { name: "الحلقات" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "حصة جديدة" })).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

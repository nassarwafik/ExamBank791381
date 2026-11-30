// @vitest-environment happy-dom
//
// Tadris+ TU11 — the series actions on a lesson card and «كل أسبوعين» in the new-lesson dialog (docs/enterprise-tutoring-series-actions.md),
// through the REAL panel and fetch path; and how a «lesson_changed» item reads in the student's bell. TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import TutoringLessonsPanel, { laterPlannedInSeries } from "./TutoringLessonsPanel";
import { weeklyTimes } from "./lessonTime";
import type { TeacherLesson } from "./tutoringApi";
import { notificationItemOf, type NotificationItem } from "../notifications/notificationsClient";
import { presentNotification } from "../notifications/notificationPresentation";

const CLASS = { classId: "c1", name: "حصص ليان", classType: "tutoring" };
const DAY = 864e5, NOW = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
const lesson = (i: number, over: Partial<TeacherLesson> = {}): TeacherLesson => ({
  lessonId: "les-" + i, classId: "c1", title: "الحلقات", scheduledAt: iso(NOW + (i * 7 - 3) * DAY), durationMinutes: 60, status: "planned", assignments: [],
  teacherNote: "", studentSummary: "", studentNotes: {}, revision: 1, createdAt: "2026-11-28T10:00:00.000Z", updatedAt: "", completedAt: "",
  series: { seriesId: "ser-1", index: i, count: 4 }, ...over
});
let posts: Record<string, unknown>[];
let lessons: TeacherLesson[];
let failNext = false;
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
beforeEach(() => {
  posts = []; failNext = false;
  lessons = [lesson(1, { scheduledAt: iso(NOW - 3 * DAY), status: "done" }), lesson(2), lesson(3, { status: "cancelled" }), lesson(4)];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    if (method === "POST") {
      const body = JSON.parse(String(init?.body)); posts.push(body);
      if (failNext) { failNext = false; return json({ ok: false, error: "تعذر الحفظ الآن." }, 503); }
      return json({ ok: true, changed: 2, lessons: [], lesson: lesson(9) });
    }
    if (url.startsWith("/api/tutoring-lessons?classId=")) return json({ ok: true, classId: "c1", lessons });
    if (url.startsWith("/api/assignments?classId=")) return json({ ok: true, assignments: [] });
    return json({ ok: false }, 500);
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const mount = () => render(<TutoringLessonsPanel token="t" classroom={CLASS} classActive students={[]} />);
const card = async (i: number) => (await screen.findAllByRole("listitem")).find(li => li.classList.contains("eb-tu-lesson") && li.textContent?.includes("الحصة " + i + " من 4"))!;

describe("TU11 — which lessons a series action changes", () => {
  it("the later planned lessons still ahead of the same series; never a finished, cancelled, past or other-series one", () => {
    const other = lesson(5, { series: { seriesId: "ser-2", index: 3, count: 4 } });
    expect(laterPlannedInSeries([...lessons, other], lessons[1]!).map(l => l.lessonId)).toEqual(["les-4"]);
    expect(laterPlannedInSeries(lessons, lesson(7, { series: undefined }))).toEqual([]);
  });
});

describe("TU11 — the series actions on a lesson card", () => {
  it("«إلغاء هذه الحصة وما بعدها» says how many, then sends ONE request with a key; the finished lesson has no such action", async () => {
    mount();
    const c2 = await card(2);
    expect(within(await card(1)).queryByRole("button", { name: "إلغاء هذه الحصة وما بعدها" })).toBeNull();
    fireEvent.click(within(c2).getByRole("button", { name: "إلغاء هذه الحصة وما بعدها" }));
    const dialog = await screen.findByRole("dialog", { name: "إلغاء هذه الحصة وما بعدها؟" });
    expect(dialog.textContent).toContain("تُلغى حصتان من هذه السلسلة");
    fireEvent.click(within(dialog).getByRole("button", { name: "إلغاء الحصص" }));
    await waitFor(() => expect(posts).toEqual([{ action: "cancelSeriesFrom", classId: "c1", lessonId: "les-2", requestKey: expect.any(String) }]));
    expect(await screen.findByText("✓ أُلغيت حصتان.")).toBeTruthy();
  });

  it("«نقل هذه الحصة وما بعدها»: the new time of this lesson, the time it was seen at; a failed try is retried with the SAME key", async () => {
    mount();
    fireEvent.click(within(await card(2)).getByRole("button", { name: "نقل هذه الحصة وما بعدها" }));
    const dialog = await screen.findByRole("dialog", { name: "نقل هذه الحصة وما بعدها" });
    const input = within(dialog).getByLabelText("الموعد الجديد لهذه الحصة") as HTMLInputElement;
    expect(within(dialog).getByTestId("series-shift-hint").textContent).toBe("اختر موعدًا غير الموعد الحالي.");
    expect((within(dialog).getByRole("button", { name: "نقل الحصتين" }) as HTMLButtonElement).disabled).toBe(true);
    const target = new Date(Date.parse(lessons[1]!.scheduledAt) + DAY);
    const pad = (n: number) => String(n).padStart(2, "0");
    const value = target.getFullYear() + "-" + pad(target.getMonth() + 1) + "-" + pad(target.getDate()) + "T" + pad(target.getHours()) + ":" + pad(target.getMinutes());
    fireEvent.change(input, { target: { value } });
    expect(within(dialog).getByTestId("series-shift-hint").textContent).toMatch(/^تنتقل هذه الحصة والحصة التي بعدها بالمقدار نفسه\./);
    failNext = true;
    fireEvent.click(within(dialog).getByRole("button", { name: "نقل الحصتين" }));
    await within(dialog).findByText("تعذر الحفظ الآن.");
    fireEvent.click(within(dialog).getByRole("button", { name: "نقل الحصتين" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[0]).toMatchObject({ action: "shiftSeriesFrom", lessonId: "les-2", fromAt: lessons[1]!.scheduledAt, toAt: new Date(value).toISOString() });
    expect(posts[1]!.requestKey).toBe(posts[0]!.requestKey);
    expect(await screen.findByText("✓ نُقلت حصتان إلى مواعيدها الجديدة.")).toBeTruthy();
  });

  it("«كل أسبوعين» in the new-lesson dialog: times 14 days apart, `everyWeeks: 2`, said in the hint; the card marks such a series", async () => {
    lessons = [lesson(2, { series: { seriesId: "ser-1", index: 2, count: 4, everyWeeks: 2 } })];
    mount();
    expect((await screen.findByText(/الحصة 2 من 4 \(كل أسبوعين\)/)).className).toBe("eb-tu-when");
    fireEvent.click(screen.getByRole("button", { name: "حصة جديدة" }));
    const dialog = await screen.findByRole("dialog", { name: "حصة جديدة" });
    fireEvent.change(within(dialog).getByLabelText("عنوان الحصة"), { target: { value: "الرياضيات" } });
    fireEvent.change(within(dialog).getByLabelText("الموعد"), { target: { value: "2027-01-05T17:00" } });
    fireEvent.click(within(dialog).getByLabelText("تتكرر أسبوعيًا"));
    fireEvent.change(within(dialog).getByLabelText("التكرار"), { target: { value: "2" } });
    fireEvent.change(within(dialog).getByLabelText("عدد الحصص"), { target: { value: "3" } });
    expect(within(dialog).getByTestId("lesson-repeat-hint").textContent).toMatch(/^تُنشأ 3 حصص، كل أسبوعين في اليوم والساعة نفسيهما، آخرها /);
    fireEvent.click(within(dialog).getByRole("button", { name: "إنشاء 3 حصص" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ everyWeeks: 2, weeklyScheduledAts: weeklyTimes("2027-01-05T17:00", 3, 2) });
    const t = posts[0]!.weeklyScheduledAts as string[];
    expect(Date.parse(t[1]!) - Date.parse(t[0]!)).toBe(14 * DAY);
  });
});

describe("TU11 — «lesson_changed» in the student's bell", () => {
  const base = { id: "s-1", type: "lesson_changed", createdAt: "2026-12-01T10:00:00.000Z", unread: true, lessonId: "L1", lessonTitle: "حصة الكسور", scheduledAt: "2026-12-03T15:00:00.000Z" };
  it("parsed strictly: an unknown change or a missing lesson is dropped; a wrong count reads as 0", () => {
    expect(notificationItemOf({ ...base, change: "cancelled", count: 2 })).toMatchObject({ type: "lesson_changed", change: "cancelled", count: 2 });
    expect(notificationItemOf({ ...base, change: "deleted", count: 0 })).toBeNull();
    expect(notificationItemOf({ ...base, lessonId: "", change: "moved", count: 0 })).toBeNull();
    expect(notificationItemOf({ ...base, change: "moved", count: 99 })).toMatchObject({ count: 0 });
  });
  it("reads «أُلغيت حصة» / «تغيّر موعد حصة» with the title and time, and «و n حصص بعدها» for a series", () => {
    const p = (o: object) => presentNotification(notificationItemOf({ ...base, ...o }) as NotificationItem);
    expect(p({ change: "cancelled", count: 0 }).title).toBe("أُلغيت حصة");
    expect(p({ change: "cancelled", count: 0 }).preview).toMatch(/^«حصة الكسور» · .+$/);
    expect(p({ change: "cancelled", count: 3 })).toMatchObject({ title: "أُلغيت حصص", preview: expect.stringMatching(/ و3 حصص بعدها$/) });
    expect(p({ change: "moved", count: 0 })).toMatchObject({ title: "تغيّر موعد حصة", preview: expect.stringMatching(/^«حصة الكسور» · الموعد الجديد .+/) });
    expect(p({ change: "moved", count: 1 }).preview).toMatch(/^«حصة الكسور» وحصة واحدة بعدها · الموعد الجديد /);
  });
});

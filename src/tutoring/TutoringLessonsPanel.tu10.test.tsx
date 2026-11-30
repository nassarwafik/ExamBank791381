// @vitest-environment happy-dom
//
// Tadris+ TU10 — «تتكرر أسبوعيًا» in the new-lesson dialog (docs/enterprise-tutoring-recurring-lessons.md), through the REAL panel and
// fetch path: the weekly times are computed on this device's calendar and sent as one request with one request key; the button and
// the hint say how many lessons and the last one; a count outside 2–16 or no first time cannot be sent; a lesson of a series reads
// «الحصة n من N». Plus the pure weekly calculation across a daylight-saving change. TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import TutoringLessonsPanel from "./TutoringLessonsPanel";
import { lessonsCount, weeklyTimes } from "./lessonTime";
import type { TeacherLesson } from "./tutoringApi";

const CLASS = { classId: "c1", name: "حصص ليان", classType: "tutoring" };
const lesson = (over: Partial<TeacherLesson> = {}): TeacherLesson => ({
  lessonId: "les-1", classId: "c1", title: "الحلقات", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [],
  teacherNote: "", studentSummary: "", studentNotes: {}, revision: 1, createdAt: "2026-11-28T10:00:00.000Z", updatedAt: "", completedAt: "", ...over
});
let posts: Record<string, unknown>[];
let lessons: TeacherLesson[];
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
beforeEach(() => {
  posts = []; lessons = [lesson({ series: { seriesId: "ser-1", index: 3, count: 8 } })];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    if (method === "POST") {
      const body = JSON.parse(String(init?.body)); posts.push(body);
      const all = (body.weeklyScheduledAts as string[]).map((t, i) => lesson({ lessonId: "les-s" + i, title: String(body.title), scheduledAt: t, series: { seriesId: "ser-2", index: i + 1, count: (body.weeklyScheduledAts as string[]).length } }));
      return json({ ok: true, created: all.length, lesson: all[0], lessons: all, series: { seriesId: "ser-2", count: all.length } });
    }
    if (url.startsWith("/api/tutoring-lessons?classId=")) return json({ ok: true, classId: "c1", lessons });
    if (url.startsWith("/api/assignments?classId=")) return json({ ok: true, assignments: [] });
    return json({ ok: false }, 500);
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const mount = () => render(<TutoringLessonsPanel token="t" classroom={CLASS} classActive students={[]} />);

describe("TU10 — the weekly times", () => {
  it("one a week on this device's calendar: the same local day and hour, also across a daylight-saving change", () => {
    // A zone with daylight saving, so the change (27 March 2026) is really crossed: 15:00Z before, 14:00Z after.
    const zone = process.env.TZ;
    process.env.TZ = "Asia/Jerusalem";
    try {
      const crossing = weeklyTimes("2026-03-20T17:00", 3);
      expect(crossing).toEqual(["2026-03-20T15:00:00.000Z", "2026-03-27T14:00:00.000Z", "2026-04-03T14:00:00.000Z"]);
    } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
    const times = weeklyTimes("2026-03-20T17:00", 4);
    expect(times).toHaveLength(4);
    for (const [i, t] of times.entries()) {
      const d = new Date(t);
      expect([d.getHours(), d.getMinutes(), d.getDay()]).toEqual([17, 0, new Date("2026-03-20T17:00").getDay()]);
      if (i) expect(Math.abs(Date.parse(t) - Date.parse(times[i - 1]!) - 7 * 864e5)).toBeLessThanOrEqual(3600e3);
    }
    expect(weeklyTimes("", 4)).toEqual([]);
    expect(weeklyTimes("not a time", 4)).toEqual([]);
  });
  it("counts lessons in Arabic: «حصتان», «6 حصص», «16 حصة»", () => {
    expect([lessonsCount(2), lessonsCount(2, true), lessonsCount(3), lessonsCount(10), lessonsCount(11), lessonsCount(16)]).toEqual(["حصتان", "حصتين", "3 حصص", "10 حصص", "11 حصة", "16 حصة"]);
  });
});

describe("TU10 — «تتكرر أسبوعيًا» in the new-lesson dialog", () => {
  it("sends the weekly times in ONE request with one key, no single time; says how many and the last one", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "حصة جديدة" }));
    const dialog = await screen.findByRole("dialog", { name: "حصة جديدة" });
    fireEvent.change(within(dialog).getByLabelText("عنوان الحصة"), { target: { value: "الرياضيات" } });
    fireEvent.change(within(dialog).getByLabelText("الموعد"), { target: { value: "2026-12-01T17:00" } });
    fireEvent.click(within(dialog).getByLabelText("تتكرر أسبوعيًا"));
    fireEvent.change(within(dialog).getByLabelText("عدد الحصص"), { target: { value: "6" } });
    expect(within(dialog).getByTestId("lesson-repeat-hint").textContent).toMatch(/^تُنشأ 6 حصص، كل أسبوع في اليوم والساعة نفسيهما، آخرها .+\. يمكنك بعدها تعديل أي حصة أو إلغاؤها وحدها\.$/);
    fireEvent.click(within(dialog).getByRole("button", { name: "إنشاء 6 حصص" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    const body = posts[0]!;
    expect(body).toMatchObject({ action: "create", classId: "c1", title: "الرياضيات" });
    expect(body).not.toHaveProperty("scheduledAt");
    expect(body.weeklyScheduledAts).toEqual(weeklyTimes("2026-12-01T17:00", 6));
    expect(typeof body.requestKey).toBe("string");
    expect(await screen.findByText("✓ أُنشئت 6 حصص، واحدة كل أسبوع.")).toBeTruthy();
  });

  it("cannot be sent without a first time or with a count outside 2–16; unticked, it is one lesson as before", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "حصة جديدة" }));
    const dialog = await screen.findByRole("dialog", { name: "حصة جديدة" });
    fireEvent.change(within(dialog).getByLabelText("عنوان الحصة"), { target: { value: "الرياضيات" } });
    fireEvent.click(within(dialog).getByLabelText("تتكرر أسبوعيًا"));
    expect(within(dialog).getByTestId("lesson-repeat-hint").textContent).toBe("اختر موعد الحصة الأولى.");
    expect((within(dialog).getByRole("button", { name: "إنشاء 4 حصص" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("الموعد"), { target: { value: "2026-12-01T17:00" } });
    for (const bad of ["1", "17", "", "2.5"]) {
      fireEvent.change(within(dialog).getByLabelText("عدد الحصص"), { target: { value: bad } });
      expect(within(dialog).getByTestId("lesson-repeat-hint").textContent, bad).toBe("عدد الحصص من 2 إلى 16.");
      expect((within(dialog).getByRole("button", { name: "إنشاء الحصة" }) as HTMLButtonElement).disabled, bad).toBe(true);
    }
    fireEvent.change(within(dialog).getByLabelText("عدد الحصص"), { target: { value: "16" } });
    expect((within(dialog).getByRole("button", { name: "إنشاء 16 حصة" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(dialog).getByLabelText("تتكرر أسبوعيًا"));
    expect(within(dialog).queryByLabelText("عدد الحصص")).toBeNull();
    expect(posts).toEqual([]);
  });

  it("not offered when editing a lesson; a lesson of a series reads «الحصة n من N»", async () => {
    mount();
    expect((await screen.findByText(/الحصة 3 من 8/)).className).toBe("eb-tu-when");
    fireEvent.click(screen.getByRole("button", { name: "تعديل" }));
    const dialog = await screen.findByRole("dialog", { name: "تعديل الحصة" });
    expect(within(dialog).queryByLabelText("تتكرر أسبوعيًا")).toBeNull();
  });
});

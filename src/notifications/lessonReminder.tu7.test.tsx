// @vitest-environment happy-dom
//
// Tadris+ TU7 — the lesson reminder in the student's bell (docs/enterprise-individual-tutoring-tu-plan.md §13): parsed from the server's
// item (a malformed one is dropped), read as «تذكير بحصة» with the lesson's title and time, and a click acknowledges it and opens
// «الواجبات», where «حصصي» lives. Through the REAL StudentPortal with canned server replies. TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, act, waitFor, within } from "@testing-library/react";
import StudentPortal from "../StudentPortal";
import { notificationItemOf, type NotificationItem } from "./notificationsClient";
import { presentNotification } from "./notificationPresentation";

type Body = Record<string, unknown>;
const res = (status: number, body: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;
const counts = (events: number): Body => ({ ok: true, messages: { directUnread: { unread: 0, capped: false }, announcementUnread: { unread: 0, capped: false }, totalUnread: 0, totalCapped: false }, events: { unread: events, capped: false }, bell: { unread: events, capped: false } });
const REMINDER = { id: "s-90000000001-aaaaaaaaaaaaaaaa", type: "lesson_reminder", createdAt: "2026-12-01T14:23:00.000Z", unread: true, lessonId: "L1", lessonTitle: "حصة الكسور", scheduledAt: "2026-12-01T15:00:00.000Z" };
let posts: Body[], center: Body;

beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  window.location.hash = "";
  posts = []; center = { ...counts(1), items: [REMINDER] };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    if (url.includes("/api/student-dashboard")) return res(200, { student: { userId: "u", code: "C", displayName: "سارة", classId: "t1", avatarId: "a1", shareAchievements: true }, classroom: { classId: "t1", name: "تعليم فردي", grade: "11", schoolYear: "2026" }, classes: [{ classId: "t1", name: "تعليم فردي", tutoring: true }], assignments: [], stats: { assigned: 0, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null } });
    if (url.includes("/api/student-notifications") && method === "POST") { posts.push(JSON.parse(String(init?.body))); return res(200, counts(0)); }
    if (url.includes("/api/student-notifications?view=unread")) return res(200, counts(1));
    if (url.includes("/api/student-notifications")) return res(200, center);
    if (url.includes("/api/student-tutoring-lessons")) return res(200, { ok: true, classes: [{ classId: "t1", className: "تعليم فردي", lessons: [{ lessonId: "L1", classId: "t1", title: "حصة الكسور", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, status: "planned", assignments: [] }] }] });
    if (url.includes("/api/student-messages")) return res(200, url.includes("view=unread") ? { ok: true, directUnread: { unread: 0, capped: false }, announcementUnread: { unread: 0, capped: false }, totalUnread: 0, totalCapped: false } : { ok: true, direct: [], announcements: [], classroom: null, canSend: true, readOnlyReason: "" });
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/student-learning-materials")) return res(200, { ok: true, materials: [] });
    return res(404, { ok: false });
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("TU7 — the lesson reminder in the student's bell", () => {
  it("parsed from the server's item; an item without a lesson id is dropped", () => {
    expect(notificationItemOf(REMINDER)).toEqual({ id: REMINDER.id, createdAt: REMINDER.createdAt, unread: true, type: "lesson_reminder", lessonId: "L1", lessonTitle: "حصة الكسور", scheduledAt: "2026-12-01T15:00:00.000Z" });
    expect(notificationItemOf({ ...REMINDER, lessonId: "" })).toBeNull();
  });

  it("reads «تذكير بحصة» with the lesson's title and that it starts soon", () => {
    const p = presentNotification(notificationItemOf(REMINDER) as NotificationItem);
    expect(p.title).toBe("تذكير بحصة");
    expect(p.preview).toMatch(/^«حصة الكسور» تبدأ قريبًا · /);
    expect(p.icon).toBe("deadline");
    expect(presentNotification(notificationItemOf({ ...REMINDER, lessonTitle: "", scheduledAt: "" }) as NotificationItem).preview).toBe("حصتك تبدأ قريبًا");
  });

  it("a click acknowledges it and opens «الواجبات», where «حصصي» is", async () => {
    render(<StudentPortal token="tok" displayName="سارة" onLogout={vi.fn()} />);
    await screen.findByText(/مرحبًا سارة/);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    const bell = screen.getByRole("button", { name: /^الإشعارات/ });
    fireEvent.click(bell);
    const panel = document.getElementById(bell.getAttribute("aria-controls") || "")!;
    const item = await waitFor(() => { const b = within(panel).queryAllByRole("button").find(x => x.classList.contains("eb-notif-item")); if (!b) throw new Error("no item"); return b; });
    expect(item.textContent).toContain("تذكير بحصة");
    fireEvent.click(item);
    await waitFor(() => expect(window.location.hash).toBe("#/s/tasks"));
    await waitFor(() => expect(posts).toEqual([expect.objectContaining({ action: "markEventRead", eventId: REMINDER.id })]));
    const lessons = await waitFor(() => { const el = document.querySelector(".eb-sp-lessons"); if (!el) throw new Error("no «حصصي»"); return el; });
    expect(lessons.textContent).toContain("حصصي");
    expect(lessons.closest("[data-view]")!.hasAttribute("hidden")).toBe(false);           // the «الواجبات» view is the one shown
  });
});

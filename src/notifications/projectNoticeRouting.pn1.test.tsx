// @vitest-environment happy-dom
// Phase PN1 — where a project notice leads, in the REAL StudentPortal (docs/enterprise-project-notices-pn1.md, "Mutation proof — the
// interface"): a reminder whose form still needs work opens that project's FORM (the form's own read); a congratulation opens the
// project, never the form; an automatic message's «افتح الاستمارة» closes the messages page and opens the same form. Server replies
// are canned; the form's read is the proof that the form opened.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, act, waitFor, within } from "@testing-library/react";
import StudentPortal from "../StudentPortal";

type Body = Record<string, unknown>;
const res = (status: number, body: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;
const T0 = "2026-12-20T14:30:00.000Z";
const counts = (events: number): Body => ({
  ok: true,
  messages: { directUnread: { unread: 0, capped: false }, announcementUnread: { unread: 0, capped: false }, totalUnread: 0, totalCapped: false },
  events: { unread: events, capped: false }, bell: { unread: events, capped: false }
});
const project = (code: string, title: string) => ({
  projectCode: code, title, tracks: [{ trackId: "book", title: "الكتاب", icon: "" }],
  summary: { studentId: "u", displayName: "أحمد", code: "C", overallProgress: 40, trackProgress: { book: 40 }, counts: { not_started: 1, in_progress: 0, ready_for_review: 0, approved: 0 }, readyForReviewCount: 0, complete: false },
  stages: [{ stageId: "B01", track: "book", groupId: "g1", title: "قراءة", order: 1 }], groups: [{ groupId: "g1", track: "book", title: "المرحلة", order: 1 }], progress: {}, nextStages: { book: null },
  examForm: { title: "الاستمارة", state: "open", status: "draft", started: true, answered: 3, total: 30 }
});
const PROJECTS = { ok: true, enrolled: true, className: "الصف", projects: [project("P1", "مشروع الكتاب"), project("P2", "مشروع الشبكة")] };
const REMINDER = { id: "s-90000000001-aaaaaaaaaaaaaaaa", type: "project_reminder", createdAt: T0, unread: true, projectCode: "P2", projectTitle: "مشروع الشبكة", source: "teacher", overallProgress: 40, formState: "draft", answered: 3, total: 30, tracks: [] };
const DONE = { id: "s-90000000002-aaaaaaaaaaaaaaaa", type: "project_completed", createdAt: T0, unread: true, projectCode: "P2", projectTitle: "مشروع الشبكة", formMark: 88, formOutOf: 100, grade: 95, remaining: 0 };
const AUTO = { messageId: "1800000000001-aaaaaaaaaaaaaaaa", kind: "direct", senderRole: "teacher", senderDisplayName: "أ. سمر", body: "تذكير من معلمك بمشروعك", createdAt: T0, automated: true, projectLink: { projectCode: "P2", target: "form" } };

let gets: string[], items: Body[];
beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  gets = []; items = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    if (method === "GET") gets.push(url);
    if (url.includes("/api/student-dashboard")) return res(200, { student: { userId: "u", code: "C", displayName: "أحمد", classId: "c1", avatarId: "a1", shareAchievements: true }, classroom: { classId: "c1", name: "الصف", grade: "11", schoolYear: "2026" }, assignments: [], stats: { assigned: 0, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null } });
    if (url.includes("/api/student-notifications") && method === "POST") return res(200, counts(0));
    if (url.includes("/api/student-notifications?view=unread")) return res(200, counts(items.length));
    if (url.includes("/api/student-notifications")) return res(200, { ...counts(items.length), items });
    if (url.includes("/api/student-messages")) return res(200, url.includes("view=unread") ? { ok: true, directUnread: { unread: 0, capped: false }, announcementUnread: { unread: 0, capped: false }, totalUnread: 0, totalCapped: false } : { ok: true, direct: [AUTO], announcements: [], classroom: { classId: "c1", name: "الصف", archived: false }, canSend: true, readOnlyReason: "" });
    if (url.includes("/api/student-project-tracker")) return res(200, PROJECTS);
    if (url.includes("/api/student-project-exam-form")) return res(503, { ok: false, error: "—" });
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    return res(404, { ok: false });
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)); });
const formReads = () => gets.filter(u => u.includes("/api/student-project-exam-form?projectCode=P2")).length;
const openProject = () => document.querySelector(".eb-sp-project[data-project-code]")?.getAttribute("data-project-code") ?? null;
async function mount() {
  render(<StudentPortal token="tok" displayName="أحمد" onLogout={vi.fn()} />);
  await screen.findByText(/مرحبًا أحمد/);
  await flush();
}
async function clickBellItem(list: Body[]) {
  items = list;
  const bell = screen.getByRole("button", { name: /^الإشعارات/ });
  fireEvent.click(bell);
  const panel = () => document.getElementById(bell.getAttribute("aria-controls") || "")!;
  await waitFor(() => expect(within(panel()).queryAllByRole("button").filter(b => b.classList.contains("eb-notif-item")).length).toBe(list.length));
  fireEvent.click(within(panel()).getAllByRole("button").filter(b => b.classList.contains("eb-notif-item"))[0]);
  await flush();
}

describe("PN1 — where a project notice leads (the real portal)", () => {
  it("R1 / R3 — a reminder whose form needs work opens that project's form", async () => {
    await mount();
    await clickBellItem([REMINDER]);
    await waitFor(() => expect(formReads()).toBe(1));
  });

  it("B11 — a congratulation opens the project, never the form", async () => {
    await mount();
    await clickBellItem([DONE]);
    await waitFor(() => expect(openProject()).toBe("P2"));
    expect(formReads()).toBe(0);
  });

  it("M8 / R2 / R4 — «افتح الاستمارة» in an automatic message closes the messages page and opens the form", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "الرسائل" }));
    await screen.findByRole("heading", { level: 1, name: "الرسائل" });
    fireEvent.click(await screen.findByRole("button", { name: "افتح الاستمارة" }));
    await flush();
    await waitFor(() => expect(formReads()).toBe(1));
    expect(screen.queryByRole("heading", { level: 1, name: "الرسائل" })).toBeNull();
  });
});

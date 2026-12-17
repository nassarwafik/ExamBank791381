// @vitest-environment happy-dom
//
// DC1 (owner request 2026-12-17) — the dashboard's toned cards: a decorative icon per attention card (a tick when nothing waits)
// and the KPI figures that lead to the list they count on the page. Fixture helpers copied from the UX-3 test:
// UX-3 — "يحتاج إلى انتباهك" (Needs Attention). Exactly four locked categories, each fed only by fields the
// payload already carries: pending review (kpis.pendingReview + assignmentTrend[].pendingReview>0), urgent
// students (followUp severity === "high"), missing submissions (kpis.missingSubmissions + assignmentTrend[]
// .missing>0) and never logged in (kpis.neverLogged + followUp[] without lastLoginAt). No "low" tier is invented
// (the backend followUp list only ever contains high + medium), no medium card, no performance-decline card.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";

vi.mock("react-chartjs-2", () => ({ Line: () => <div />, Doughnut: () => <div />, Bar: () => <div /> }));
import TeacherDashboard from "./TeacherDashboard";

const student = (userId: string, displayName: string, severity: "high" | "medium", lastLoginAt: string, extra: Record<string, unknown> = {}) => ({
  userId, displayName, identityNumber: "1000" + userId, classId: "c1", className: "الحادي عشر", average: severity === "high" ? 44 : 58, assigned: 5, completed: 3, missing: severity === "high" ? 3 : 1,
  completionRate: 60, trendDelta: 0, trend: "stable", lastLoginAt, severity, reasons: ["سبب"], ...extra
});
const assignment = (id: string, title: string, pendingReview: number, missing: number) => ({
  assignmentId: id, classId: "c1", className: "الحادي عشر", title, dueAt: "", date: "", students: 20, submitted: 20 - missing, missing, pendingReview, completionRate: 80, average: 70, highest: 90, lowest: 50
});
function base() {
  return {
    ok: true, generatedAt: "2026-09-10T08:30:00.000Z", scope: { classId: "", className: "كل الصفوف", from: "", to: "" },
    classes: [{ classId: "c1", name: "الحادي عشر", grade: "11", schoolYear: "2026", active: true, studentCount: 20 }],
    kpis: { activeClasses: 1, activeStudents: 20, publishedAssignments: 3, submissions: 50, expectedSubmissions: 60, missingSubmissions: 0, pendingReview: 0, lateSubmissions: 0, completionRate: 83, average: 70, highest: 90, lowest: 50, performanceChange: -12, followUpStudents: 0, neverLogged: 0 },
    submissionStatus: { submitted: 50, missing: 0, pendingReview: 0, late: 0 }, gradeDistribution: [], assignmentTrend: [] as ReturnType<typeof assignment>[], classComparison: [], topicAnalytics: [],
    followUp: [] as ReturnType<typeof student>[], topImprovers: [], insights: [], students: [], studentDetail: null
  };
}
function attentionFixture() {
  const f = base();
  f.kpis = { ...f.kpis, pendingReview: 3, missingSubmissions: 4, neverLogged: 2, followUpStudents: 4 };
  f.assignmentTrend = [assignment("a1", "اختبار الكسور", 2, 1), assignment("a2", "واجب الجبر", 1, 3), assignment("a3", "مراجعة", 0, 0)];
  f.followUp = [
    student("u1", "سارة خالد", "high", "2026-09-01T00:00:00.000Z"),
    student("u2", "عمر سعيد", "medium", ""),
    student("u3", "نور علي", "high", ""),
    student("u4", "يزن محمد", "medium", "2026-09-02T00:00:00.000Z")
  ];
  return f;
}
type Call = { url: string; init?: RequestInit };
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: true, json: async () => body } as Response);
function installFetch(payload: () => unknown) {
  const calls: Call[] = [];
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); calls.push({ url, init });
    if (url.startsWith("/api/teacher-analytics")) return res(200, payload());
    if (url.startsWith("/api/teacher-achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.startsWith("/api/assignment-results")) return res(200, { ok: true, assignment: { assignmentId: "a1", title: "x", maxAttempts: 1, totalMarks: 10 }, stats: { students: 0, submitted: 0, pendingReview: 0, average: null, highest: null, lowest: null }, students: [] });
    if (url.startsWith("/api/students")) return res(200, { ok: true, profile: { student: { userId: "u", displayName: "x", identityNumber: "", firstName: "", familyName: "", classId: "c1", active: true, archived: false, createdAt: "", lastLoginAt: "" }, classroom: null, stats: { assigned: 0, completed: 0, pending: 0, average: null, lastLoginAt: "" }, assignments: [] } });
    return res(200, { ok: true });
  }) as unknown as typeof fetch;
  return calls;
}
async function mount(payload: () => unknown) {
  const calls = installFetch(payload);
  render(<TeacherDashboard token="t" />);
  const section = (await screen.findByRole("heading", { level: 2, name: "يحتاج إلى انتباهك" })).closest("section") as HTMLElement;
  return { calls, section };
}

beforeEach(() => { window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as unknown as typeof window.matchMedia; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("DC1 — the attention cards' icons", () => {
  it("each card carries a decorative icon; a card with nothing waiting shows a tick and its title stays the heading's first child", async () => {
    const f = attentionFixture(); f.kpis = { ...f.kpis, neverLogged: 0 }; f.followUp = f.followUp.map(s => ({ ...s, lastLoginAt: "2026-09-01T00:00:00.000Z" }));
    const { section } = await mount(() => f);
    const cards = Array.from(section.querySelectorAll(".eb-attention-card"));
    expect(cards).toHaveLength(4);
    for (const c of cards) {
      const icon = c.querySelector(".eb-attention-title .eb-attention-icon");
      expect(icon?.getAttribute("aria-hidden")).toBe("true");
      expect(icon?.querySelector("svg")).toBeTruthy();
      expect(c.querySelector(".eb-attention-title")?.firstElementChild?.classList.contains("eb-attention-icon")).toBe(false);
    }
    const never = section.querySelector("#eb-attention-never")?.closest("article") as HTMLElement;
    expect(never.className).toContain("tone-neutral");
    expect(within(section).getByRole("heading", { level: 3, name: /^بانتظار التصحيح/ }).getAttribute("tabindex")).toBe("-1");
  });
});

describe("DC1 — a KPI figure leads to the list it counts", () => {
  it("«بانتظار التصحيح» scrolls to its attention card, focuses its heading and flashes it; the figure keeps its value", async () => {
    await mount(attentionFixture);
    const scrolled: Element[] = [];
    (Element.prototype as unknown as { scrollIntoView: (this: Element) => void }).scrollIntoView = function (this: Element) { scrolled.push(this); };
    const go = screen.getByRole("button", { name: "بانتظار التصحيح: 3 — اعرض ما ينتظر التصحيح" });
    expect(go.textContent).toBe("3");
    fireEvent.click(go);
    const heading = document.getElementById("eb-attention-pending") as HTMLElement;
    const card = heading.closest("article") as HTMLElement;
    expect(scrolled).toContain(card);
    expect(document.activeElement).toBe(heading);
    expect(card.classList.contains("is-flash")).toBe(true);
  });
  it("«نسبة التسليم» leads to the missing submissions, «يحتاجون متابعة» to the follow-up list", async () => {
    await mount(attentionFixture);
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
    fireEvent.click(screen.getByRole("button", { name: /^نسبة التسليم: .* — اعرض التسليمات الناقصة$/ }));
    expect(document.activeElement?.id).toBe("eb-attention-missing");
    fireEvent.click(screen.getByRole("button", { name: "يحتاجون متابعة: 4 — اعرض قائمة المتابعة" }));
    expect(document.activeElement?.id).toBe("eb-followup-title");
  });
  it("the figures that count nothing to open stay plain text", async () => {
    await mount(attentionFixture);
    expect(screen.queryByRole("button", { name: /^متوسط العلامات/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^الطلاب الفعّالون/ })).toBeNull();
  });
});

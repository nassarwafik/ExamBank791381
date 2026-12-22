// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import TeacherTodayHub, { type TeacherToday, type ProjectEvaluationAttention } from "./TeacherTodayHub";

// Phase E (UX audit) — a row button of the Today Hub is named by its aria-label («افتح واجب …»), and an aria-label REPLACES the
// row's visible text for assistive technology. The visible second line (the class, the counts, the due date; the score and the
// time of a recent event) was therefore never announced: two rows of the same assignment title in two classes were
// indistinguishable to a screen reader. The row keeps its exact name (Phase 12B pins it) and now points aria-describedby at the
// text that is on screen, so a screen reader announces it as the row's description.
const json = (data: unknown) => ({ ok: true, status: 200, json: async () => data } as Response);
const SUMMARY: TeacherToday = {
  generatedAt: "2026-03-10T10:00:00.000Z", scope: { activeClasses: 2, students: 6, publishedAssignments: 3 },
  attention: {
    activeAttempts: { count: 1, items: [
      { assignmentId: "P2", title: "واجب P2", className: "صف 1", studentId: "s02", studentName: "طالب s02", startedAt: "2026-03-10T09:55:00.000Z", status: "started" }] },
    notStarted: { count: 5, assignments: 2, items: [
      { assignmentId: "P2", title: "واجب مشترك", className: "صف 1", dueAt: "2026-03-15T10:00:00.000Z", notStarted: 4, expected: 6 },
      { assignmentId: "P4", title: "واجب مشترك", className: "صف 2", dueAt: "2026-03-15T10:00:00.000Z", notStarted: 1, expected: 6 }] },
    pendingReview: { count: 5, assignments: 2, items: [
      { assignmentId: "P1", title: "Lab 2: show ip route", className: "صف 1", pendingReview: 3 },
      { assignmentId: "P3", title: "Lab 2: show ip route", className: "صف 2", pendingReview: 2 }] },
    unreadMessages: { total: 0, capped: false }
  },
  // Two recent rows of the same assignment title in two classes (row 0 is the other class), so a shared or misdirected id is seen.
  recent: [
    { kind: "submitted", at: "2026-03-10T10:00:00.000Z", assignmentId: "P3", title: "Lab 2: show ip route", className: "صف 2", studentId: "s07", studentName: "طالب s07", percentage: 70 },
    { kind: "submitted", at: "2026-03-10T10:00:00.000Z", assignmentId: "P1", title: "Lab 2: show ip route", className: "صف 1", studentId: "s01", studentName: "طالب s01", percentage: 92 }],
  partial: []
};
const PE: ProjectEvaluationAttention = {
  studentsWithUngradedStages: 2, totalUngradedStages: 6, attentionTotal: 2, capped: false,
  projects: [{ projectCode: "899373", title: "AquaSense", studentsWithUngradedStages: 2, totalUngradedStages: 6 }],
  // Two rows of the same project in two classes; row 0 is the other class, so a row described by row 0's text is seen.
  attention: [{ studentId: "s8", displayName: "سامي", classId: "c2", className: "صف c2", projectCode: "899373", projectTitle: "AquaSense", gradedStages: 3, totalStages: 7, ungradedStages: 4, evaluationProgress: 43 },
    { studentId: "s9", displayName: "ليان", classId: "c1", className: "صف c1", projectCode: "899373", projectTitle: "AquaSense", gradedStages: 5, totalStages: 7, ungradedStages: 2, evaluationProgress: 71 }]
};
let projectEvaluation: unknown = PE;
beforeEach(() => {
  projectEvaluation = PE;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/teacher-today")) return json({ ok: true, ...SUMMARY, projectEvaluation });
    return json({ ok: true });
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const card = (name: RegExp) => within(screen.getByRole("article", { name }));
async function mount() {
  render(<TeacherTodayHub token="tok" onNavigate={vi.fn()} onOpenAssignmentTarget={vi.fn()} onOpenProjectStudent={vi.fn()} />);
  await screen.findByRole("heading", { level: 3, name: /محاولات نشطة الآن/ });
}
/** The visible text of an element, as a screen reader's description would read it (whitespace collapsed). */
const shown = (el: Element) => (el.textContent || "").replace(/\s+/g, " ").trim();

describe("Phase E — a Today Hub row's visible details are its accessible description", () => {
  it("two rows with the same title in two classes stay distinguishable: each row is described by its own class and counts", async () => {
    await mount();
    const pending = card(/بانتظار التصحيح/);
    // The names are unchanged (Phase 12B); only the description tells the two classes apart.
    const one = pending.getByRole("button", { name: "افتح واجب Lab 2: show ip route — 3 تسليمات بانتظار التصحيح", description: /صف 1/ });
    const two = pending.getByRole("button", { name: "افتح واجب Lab 2: show ip route — تسليمان بانتظار التصحيح", description: /صف 2/ });
    expect(one).not.toBe(two);
    const notStarted = card(/لم يبدؤوا بعد/);
    notStarted.getByRole("button", { name: "افتح واجب واجب مشترك — 4 طلاب لم يبدؤوا", description: /لم يبدأ 4 من 6 · صف 1 · التسليم/ });
    notStarted.getByRole("button", { name: "افتح واجب واجب مشترك — طالب واحد لم يبدأ", description: /لم يبدأ 1 من 6 · صف 2 · التسليم/ });
    card(/محاولات نشطة الآن/).getByRole("button", { name: "افتح واجب واجب P2 للطالب طالب s02 — محاولة جارية", description: /واجب P2 · صف 1/ });
  });

  it("a recent-activity row is described by its full visible sentence and its time (the score and the class included)", async () => {
    await mount();
    const row = within(screen.getByRole("region", { name: "آخر نشاط في صفوفك" })).getByRole("button", { name: "افتح واجب Lab 2: show ip route — طالب s01 سلّم" });
    const ids = (row.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    expect(ids.length).toBeGreaterThan(0);
    const description = ids.map(id => shown(document.getElementById(id) as Element)).join(" ");
    expect(description).toContain("«Lab 2: show ip route»");
    expect(description).toContain("92%");
    expect(description).toContain("صف 1");
    expect(description).toMatch(/منذ|الآن/);      // the relative time shown on the row
  });

  it("a project-evaluation row is described by its stages and class", async () => {
    await mount();
    const row = screen.getByRole("button", { name: /^افتح مشروع AquaSense لتقييم ليان/ });
    expect(row).toBeTruthy();
    screen.getByRole("button", { name: /^افتح مشروع AquaSense لتقييم ليان/, description: /صف c1/ });
  });

  it("a project-review row is described by its ready stages and class", async () => {
    projectEvaluation = { ...PE, review: { studentsAwaitingReview: 2, totalReadyStages: 3, attentionTotal: 2, capped: false, attention: [{ ...PE.attention[0], readyStages: 1 }, { ...PE.attention[1], readyStages: 2 }] } };
    await mount();
    screen.getByRole("button", { name: /^افتح مشروع AquaSense لمراجعة ليان/, description: /بانتظار المراجعة · .* · صف c1/ });
  });

  it("every aria-describedby of the hub points at an element that exists, and no id is used twice", async () => {
    await mount();
    const refs = [...document.querySelectorAll("[aria-describedby]")].flatMap(el => (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
    expect(refs.length).toBeGreaterThanOrEqual(6);
    for (const id of refs) expect(document.getElementById(id), id).not.toBeNull();
    const ids = [...document.querySelectorAll("[id]")].map(el => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// @vitest-environment happy-dom
//
// Assignments home P2 — through the REAL AssignmentsPanel: the «الكل» view grouped by what the teacher has to do (يحتاج انتباهك ←
// مفتوحة ← مجدولة ← مسودات ← مغلقة), the closed tail shortened to its first rows, «صحّح (N)» opening the gradebook on its own
// «بانتظار التصحيح» filter (only for a teacher who may grade), and the clickable KPI cards.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import type { ReactNode } from "react";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "./AssignmentsPanel";
import { TeacherAccessContext } from "./shell/teacherAccessContext";

const H = 3600 * 1000, D = 24 * H;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
const base = { classId: "c1", className: "الحادي عشر", instructions: "", status: "published", questionCount: 5, totalMarks: 10, maxAttempts: 1, durationMinutes: 0 };
const closed = (n: number) => ({ ...base, assignmentId: "z" + n, title: "مغلق " + n, openAt: at(-40 * D), dueAt: at(-(10 + n) * D) });
const ITEMS = [
  closed(1),
  { ...base, assignmentId: "o1", title: "مفتوح هادئ", openAt: at(-D), dueAt: at(6 * D) },
  { ...base, assignmentId: "d1", title: "مسودة", status: "draft", openAt: "", dueAt: "" },
  { ...base, assignmentId: "s1", title: "مجدول", openAt: at(2 * D), dueAt: at(8 * D) },
  { ...base, assignmentId: "r1", title: "مغلق ينتظر التصحيح", openAt: at(-20 * D), dueAt: at(-9 * D) },
  { ...base, assignmentId: "q1", title: "واجب يُغلق قريبًا", openAt: at(-D), dueAt: at(5 * H) },
  closed(2), closed(3), closed(4), closed(5), closed(6), closed(7)
];
const PROGRESS = [
  { assignmentId: "r1", classId: "c1", expected: 3, submitted: 3, notSubmitted: 0, pendingReview: 2, graded: 1, active: 0, average: 70, lastSubmittedAt: "" },
  { assignmentId: "o1", classId: "c1", expected: 3, submitted: 1, notSubmitted: 2, pendingReview: 0, graded: 1, active: 0, average: 70, lastSubmittedAt: "" }
];
const lr = (n: number) => ({ attemptNumber: 1, score: null, maxScore: 10, submittedAt: at(-9 * D - n), gradingStatus: "pendingReview", autoScore: 0, manualScore: null });
const STUDENTS = [
  { studentId: "s1", studentName: "زيد", studentCode: "P1", attemptsUsed: 1, allowedAttempts: 1, dueAtOverride: null, attemptStatus: "submitted", gradingStatus: "pendingReview", activeAttempt: null, timed: false, attempts: [lr(1)], latestResult: lr(1) },
  { studentId: "s2", studentName: "سعد", studentCode: "P2", attemptsUsed: 1, allowedAttempts: 1, dueAtOverride: null, attemptStatus: "submitted", gradingStatus: "final", activeAttempt: null, timed: false, attempts: [{ ...lr(2), gradingStatus: "final", score: 8 }], latestResult: { ...lr(2), gradingStatus: "final", score: 8 } }
];
let calls: string[] = [];
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase();
  calls.push(method + " " + url);
  if (url === "/api/assignment-progress") return json({ ok: true, progress: PROGRESS });
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: ITEMS });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exams: [] });
  if (url.startsWith("/api/assignment-results")) return json({ ok: true, stats: { students: 2, submitted: 2, pendingReview: 1, average: 80, highest: 80, lowest: 80 }, students: STUDENTS });
  return json({ ok: true });
}
beforeEach(() => { calls = []; (window as unknown as { scrollTo: () => void }).scrollTo = () => {}; globalThis.fetch = vi.fn(routed) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const withAccess = (capabilities: string[] | null, ui: ReactNode) => <TeacherAccessContext.Provider value={capabilities ? { status: "ok", enforced: true, capabilities } : null}>{ui}</TeacherAccessContext.Provider>;
async function mount(capabilities: string[] | null = null) {
  render(withAccess(capabilities, <AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />));
  await screen.findByText("مفتوح هادئ");
  await waitFor(() => expect(screen.getByRole("button", { name: "صحّح (2)" })).toBeTruthy());
}
const list = () => document.querySelector(".eb-assign-rows") as HTMLElement;
const groups = () => [...list().querySelectorAll(".eb-assign-group")].map(g => ({ head: g.querySelector(".eb-assign-group-head")?.textContent, rows: [...g.querySelectorAll(".eb-assign-row-title strong")].map(x => x.textContent) }));
const rowOf = (title: string) => within(list()).getByText(title).closest(".assignment-row") as HTMLElement;
const pressedChip = () => [...document.querySelectorAll(".gradebook-chip")].filter(c => c.getAttribute("aria-pressed") === "true").map(c => c.textContent);

describe("assignments home P2 — grouped list", () => {
  it("groups by what needs doing, in order; the closed tail shows its first 5 and then all on request", async () => {
    await mount();
    expect(groups()).toEqual([
      { head: "يحتاج انتباهك 2", rows: ["مغلق ينتظر التصحيح", "واجب يُغلق قريبًا"] },
      { head: "مفتوحة 1", rows: ["مفتوح هادئ"] },
      { head: "مجدولة 1", rows: ["مجدول"] },
      { head: "مسودات 1", rows: ["مسودة"] },
      { head: "مغلقة 7", rows: ["مغلق 1", "مغلق 2", "مغلق 3", "مغلق 4", "مغلق 5"] }
    ]);
    expect(screen.getAllByRole("heading", { level: 3 }).map(h => h.textContent)).toEqual(["يحتاج انتباهك 2", "مفتوحة 1", "مجدولة 1", "مسودات 1", "مغلقة 7"]);
    fireEvent.click(screen.getByRole("button", { name: "عرض كل المغلقة (7)" }));
    expect(groups().at(-1)?.rows).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /عرض كل المغلقة/ })).toBeNull();
  });

  it("a time filter or the archived view shows the plain list (no groups)", async () => {
    await mount();
    fireEvent.click(within(screen.getByRole("group", { name: "تصفية حسب الوقت" })).getByRole("button", { name: /^مغلقة/ }));
    expect(list().querySelector(".eb-assign-group")).toBeNull();
    expect(list().querySelectorAll(".assignment-row")).toHaveLength(8);                       // every closed row, nothing shortened
    fireEvent.click(within(screen.getByRole("group", { name: "تصفية حسب الوقت" })).getByRole("button", { name: /^الكل/ }));
    expect(list().querySelectorAll(".eb-assign-group")).toHaveLength(5);
  });
});

describe("assignments home P2 — «صحّح (N)»", () => {
  it("only on a row with submissions waiting; opens the SAME results read with the gradebook on «بانتظار التصحيح»", async () => {
    await mount();
    expect(within(rowOf("مفتوح هادئ")).queryByRole("button", { name: /^صحّح/ })).toBeNull();
    expect(within(rowOf("واجب يُغلق قريبًا")).queryByRole("button", { name: /^صحّح/ })).toBeNull();
    const before = calls.length;
    fireEvent.click(within(rowOf("مغلق ينتظر التصحيح")).getByRole("button", { name: "صحّح (2)" }));
    await screen.findByRole("region", { name: "مغلق ينتظر التصحيح" });
    await waitFor(() => expect(pressedChip()).toEqual(["بانتظار التصحيح"]));
    expect(calls.slice(before)).toEqual(["GET /api/assignment-results?assignmentId=r1"]);     // one read, no mutation
  });

  it("a plain «فتح» still opens on every student", async () => {
    await mount();
    fireEvent.click(within(rowOf("مغلق ينتظر التصحيح")).getByRole("button", { name: "فتح" }));
    await screen.findByRole("region", { name: "مغلق ينتظر التصحيح" });
    await waitFor(() => expect(pressedChip()).toEqual(["الكل"]));
  });

  it("is not offered to a teacher who may not grade (presentation only — the server decides)", async () => {
    render(withAccess(["assignments.assignment.view", "assignments.assignment.create"], <AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />));
    await screen.findByText("مفتوح هادئ");
    await waitFor(() => expect(groups()[0].head).toBe("يحتاج انتباهك 2"));
    expect(screen.queryByRole("button", { name: /^صحّح/ })).toBeNull();
  });
});

describe("assignments home P2 — clickable KPI cards", () => {
  it("«مفتوحة الآن» filters the list to the open ones; «بانتظار التصحيح» goes to «يحتاج انتباهك»", async () => {
    await mount();
    const strip = screen.getByRole("region", { name: "ملخص الواجبات" });
    fireEvent.click(within(strip).getByRole("button", { name: "عرض المفتوحة" }));
    expect(within(screen.getByRole("group", { name: "تصفية حسب الوقت" })).getByRole("button", { name: /^مفتوحة/ }).getAttribute("aria-pressed")).toBe("true");
    expect([...list().querySelectorAll(".eb-assign-row-title strong")].map(x => x.textContent)).toEqual(["مفتوح هادئ", "واجب يُغلق قريبًا"]);
    fireEvent.click(within(strip).getByRole("button", { name: "اذهب إلى التصحيح" }));
    expect(within(screen.getByRole("group", { name: "تصفية حسب الوقت" })).getByRole("button", { name: /^الكل/ }).getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "يحتاج انتباهك 2" })));
  });
});

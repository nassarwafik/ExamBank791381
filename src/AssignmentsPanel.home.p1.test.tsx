// @vitest-environment happy-dom
//
// Assignments home P1 — the progress read has THREE states (loading / ready / failed). While it is still loading the page never
// says it failed; a failure is ONE notice with a retry (never repeated on each card and each row); a retry that succeeds fills
// the figures. Each row carries ONE lifecycle badge, Arabic counted wording and a date without seconds.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "./AssignmentsPanel";

const H = 3600 * 1000, D = 24 * H;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
const ITEMS = [
  { assignmentId: "a1", classId: "c1", className: "الحادي عشر", title: "واجب مفتوح", instructions: "", status: "published", openAt: at(-D), dueAt: at(5 * D), questionCount: 2, totalMarks: 17, maxAttempts: 2, durationMinutes: 60 },
  { assignmentId: "a2", classId: "c1", className: "الحادي عشر", title: "واجب مغلق", instructions: "", status: "published", openAt: at(-30 * D), dueAt: at(-20 * D), questionCount: 28, totalMarks: 100, maxAttempts: 3, durationMinutes: 90 },
  { assignmentId: "a3", classId: "c1", className: "الحادي عشر", title: "واجب مسودة", instructions: "", status: "draft", openAt: "", dueAt: "", questionCount: 1, totalMarks: 1, maxAttempts: 1, durationMinutes: 0 },
  { assignmentId: "a4", classId: "c1", className: "الحادي عشر", title: "واجب مجدول", instructions: "", status: "published", openAt: at(2 * D), dueAt: at(9 * D), questionCount: 5, totalMarks: 20, maxAttempts: 11, durationMinutes: 2 }
];
const PROGRESS = [{ assignmentId: "a1", classId: "c1", expected: 10, submitted: 4, notSubmitted: 6, pendingReview: 1, graded: 3, active: 0, average: 70, lastSubmittedAt: "" }];
let progressMode: "ok" | "fail" | "hang" = "ok";
let progressCalls = 0;
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase();
  if (url === "/api/assignment-progress") { progressCalls++; return progressMode === "hang" ? new Promise<Response>(() => {}) : progressMode === "fail" ? json({ ok: false, error: "x" }, 500) : json({ ok: true, progress: PROGRESS }); }
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: ITEMS });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exams: [] });
  return json({ ok: true });
}
beforeEach(() => { progressMode = "ok"; progressCalls = 0; (window as unknown as { scrollTo: () => void }).scrollTo = () => {}; globalThis.fetch = vi.fn(routed) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function mount() { render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />); await screen.findByText("واجب مفتوح"); }
const rowOf = (title: string) => within(document.querySelector(".eb-assign-rows") as HTMLElement).getByText(title).closest(".assignment-row") as HTMLElement;
const kpi = (label: string) => { const card = within(screen.getByRole("region", { name: "ملخص الواجبات" })).getByText(label).closest("article") as HTMLElement; return { value: card.querySelector(".eb-stat-value")?.textContent, hint: card.querySelector(".eb-stat-hint")?.textContent }; };

describe("assignments home P1 — progress states", () => {
  it("while the progress read is still pending, nothing says it failed", async () => {
    progressMode = "hang";
    await mount();
    expect(document.body.textContent).not.toContain("تعذر");
    expect(document.body.textContent).not.toContain("غير متاح");
    expect(kpi("بانتظار التصحيح").value).not.toBe("0");
  });

  it("a failed read is ONE notice with a retry, not a message on every card and row; the retry fills the figures", async () => {
    progressMode = "fail";
    await mount();
    const notice = await screen.findByRole("status", { name: "إحصاءات التسليم" });
    expect(notice.textContent).toContain("تعذّر تحميل إحصاءات التسليم والتصحيح");
    expect(kpi("بانتظار التصحيح").value).toBe("—");                                        // unknown, never zero
    expect(kpi("مفتوحة الآن").value).toBe("1");
    expect(document.body.textContent).not.toContain("تعذر تحميل التقدم");
    expect(document.body.textContent).not.toContain("تقدم التسليم غير متاح");
    expect(screen.queryByRole("alert")).toBeNull();
    progressMode = "ok";
    fireEvent.click(within(notice).getByRole("button", { name: "إعادة المحاولة" }));
    await waitFor(() => expect(kpi("بانتظار التصحيح").value).toBe("1"));
    expect(screen.queryByRole("status", { name: "إحصاءات التسليم" })).toBeNull();
    expect(progressCalls).toBe(2);
  });
});

describe("assignments home P1 — row wording", () => {
  it("one lifecycle badge per row (no «منشور» beside «أُغلق»), counted Arabic and no seconds in the date", async () => {
    await mount();
    const badge = (title: string) => rowOf(title).querySelector(".eb-assign-row-title .eb-badge")?.textContent;
    expect(badge("واجب مفتوح")).toBe("مفتوح");
    expect(badge("واجب مغلق")).toBe("مغلق");
    expect(badge("واجب مسودة")).toBe("مسودة");
    expect(badge("واجب مجدول")).toBe("مجدول");
    expect(rowOf("واجب مغلق").querySelectorAll(".eb-badge")).toHaveLength(1);
    expect(rowOf("واجب مغلق").textContent).not.toContain("منشور");
    expect(within(rowOf("واجب مغلق")).getByText("أُغلق منذ 20 يومًا")).toBeTruthy();
    expect(within(rowOf("واجب مفتوح")).getByText("يُغلق خلال 5 أيام")).toBeTruthy();
    const meta = (title: string) => rowOf(title).querySelector(".eb-assign-row-meta")?.textContent;
    expect(meta("واجب مفتوح")).toBe("الحادي عشر · سؤالان · 17 علامة · محاولتان · 60 دقيقة");
    expect(meta("واجب مغلق")).toBe("الحادي عشر · 28 سؤالًا · 100 علامة · 3 محاولات · 90 دقيقة");
    expect(meta("واجب مسودة")).toBe("الحادي عشر · سؤال واحد · علامة واحدة · محاولة واحدة · بدون مؤقت");
    expect(meta("واجب مجدول")).toBe("الحادي عشر · 5 أسئلة · 20 علامة · 11 محاولة · دقيقتان");
    const due = rowOf("واجب مفتوح").querySelector(".eb-assign-row-due")?.textContent || "";
    expect(due.startsWith("التسليم: ")).toBe(true);
    expect(due).not.toMatch(/\d{1,2}[:٫]\d{2}[:٫]\d{2}/);                                   // no seconds
    expect(rowOf("واجب مسودة").querySelector(".eb-assign-row-due")?.textContent).toBe("التسليم: بدون موعد");
  });

  it("«إنشاء واجب» sits in the page head, above the KPI strip", async () => {
    await mount();
    const create = screen.getByRole("button", { name: "إنشاء واجب" });
    const kpis = screen.getByRole("region", { name: "ملخص الواجبات" });
    expect(create.compareDocumentPosition(kpis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// @vitest-environment happy-dom
// PC6 — the figures of «لوحة المشروع» open the list they count (owner request 2026-12-16). Each figure is ONE button (its
// number) stretched over its tile; the label and the hint keep their exact text. A student count opens «تقدّم الطلاب» on the
// matching filter chip, with focus on the list's heading; a stage count opens «التقييم الجماعي» on its list when the teacher may
// review, else the students it belongs to. Navigation only: no write, and no request beyond the view's usual read.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import ProjectTracker from "./ProjectTracker";
import ProjectDashboard from "./ProjectDashboard";

const TRACKS = [{ trackId: "book", title: "الكتاب" }];
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", schoolYear: "2025-2026", status: "active", studentCount: 3 }];
const SUMMARY = { studentCount: 3, avgOverall: 50, trackAverages: { book: 50 }, completedCount: 1, studentsReadyForReview: 1, totalReadyStages: 2, staleCount: 1, staleDays: 7, notStartedCount: 1, totalSelfReportedStages: 2, studentsSelfReported: 1, trackWeights: { book: 1 } };
const CARD = (over: Record<string, unknown>) => ({ studentId: "s1", displayName: "زيد صالح", code: "P1", overallProgress: 45, trackProgress: { book: 45 }, counts: { not_started: 2, in_progress: 1, ready_for_review: 1, approved: 1 }, readyForReviewCount: 1, selfReportedCount: 0, complete: false, updatedAt: new Date().toISOString(), stale: false, ...over });
const STUDENTS = [
  CARD({}),
  CARD({ studentId: "s2", displayName: "خالد عمر", code: "P2", overallProgress: 100, complete: true, readyForReviewCount: 0, counts: { not_started: 0, in_progress: 0, ready_for_review: 0, approved: 5 } }),
  CARD({ studentId: "s3", displayName: "ليان سعيد", code: "P3", overallProgress: 20, readyForReviewCount: 0, counts: { not_started: 3, in_progress: 1, ready_for_review: 0, approved: 1 }, updatedAt: "2026-01-01T10:00:00.000Z", stale: true })
];

type Call = { method: string; resource: string | null };
let calls: Call[] = [];
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => body } as Response);
function route(url: string, init?: RequestInit): Promise<Response> {
  const method = init?.method || "GET";
  const resource = new URL(url, "http://x").searchParams.get("resource");
  calls.push({ method, resource });
  if (method !== "GET") return json({ ok: false, error: "لا كتابة هنا." }, 400);
  if (resource === "classes") return json({ ok: true, projectCode: "794589", title: "مشروع الشبكات", tracks: TRACKS, classes: CLASSES });
  if (resource === "summary") return json({ ok: true, summary: SUMMARY, tracks: TRACKS });
  if (resource === "students") return json({ ok: true, students: STUDENTS, tracks: TRACKS, config: { lateThreshold: 40 } });
  return json({ ok: false, error: "غير متاح في هذا الاختبار." }, 400);
}
beforeEach(() => {
  calls = [];
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => route(String(input), init)) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const tile = (label: string) => Array.from(document.querySelectorAll(".eb-stat-card")).find(c => c.querySelector(".eb-stat-label")?.textContent === label) as HTMLElement;
const viewButton = (label: string) => within(screen.getByRole("group", { name: "أقسام المشروع" })).getByRole("button", { name: label });
async function mountTracker() {
  render(<ProjectTracker token="t" projectCode="794589" />);
  await screen.findByRole("heading", { level: 2, name: "لوحة المشروع" });
}
async function openFrom(label: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: label }));
  const heading = await screen.findByRole("heading", { level: 2, name: "تقدّم الطلاب" });
  await screen.findByText(/من 3 طالب/);
  return heading;
}
const pressedFilter = () => within(screen.getByRole("group", { name: "تصفية الطلاب" })).getAllByRole("button").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.textContent);
const shownNames = () => Array.from(document.querySelectorAll(".eb-student-card .eb-student-card-name > strong")).map(h => h.textContent);

describe("PC6 — the dashboard's figures open their list", () => {
  it("each figure is one named button; the labels, numbers and hints keep their exact text", async () => {
    await mountTracker();
    const expected: [string, string, RegExp][] = [
      ["الطلاب", "3", /^الطلاب: 3 — اعرضهم في «تقدّم الطلاب»$/],
      ["مكتملون", "1", /^مكتملون: 1 — اعرضهم في «تقدّم الطلاب»$/],
      ["ينتظرون الفحص", "1", /^ينتظرون الفحص: 1 — اعرضهم في «تقدّم الطلاب»$/],
      ["مراحل جاهزة للفحص", "2", /^مراحل جاهزة للفحص: 2 — افحصها في «التقييم الجماعي»$/],
      ["لم يبدأوا", "1", /^لم يبدأوا: 1 — اعرضهم في «تقدّم الطلاب»$/],
      ["حدّدها الطلاب", "2", /^حدّدها الطلاب: 2 — أكّدها في «التقييم الجماعي»$/]
    ];
    for (const [label, value, name] of expected) {
      const t = tile(label);
      expect(t.querySelector(".eb-stat-value")!.textContent).toBe(value);
      const go = within(t).getByRole("button", { name });
      expect(go.classList.contains("eb-pc-stat-go")).toBe(true);
      expect(go.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    }
    expect(tile("مراحل جاهزة للفحص").querySelector(".eb-stat-hint")!.textContent).toBe("بلا تحديث 7+ أيام: 1");
    expect(tile("لم يبدأوا").querySelector(".eb-stat-hint")!.textContent).toBe("لم يبدأ أي مرحلة بعد");
    expect(tile("حدّدها الطلاب").querySelector(".eb-stat-hint")!.textContent).toBe("من 1 طالب — بانتظار تأكيدك");
  });

  it("«مكتملون» opens «تقدّم الطلاب» on «مكتملون», focus on the list's heading; one students read and no write", async () => {
    await mountTracker();
    const heading = await openFrom(/^مكتملون: 1/);
    expect(viewButton("تقدّم الطلاب").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(heading);
    expect(pressedFilter()).toEqual(["مكتملون"]);
    expect(screen.getByText("1 من 3 طالب")).toBeTruthy();
    expect(shownNames()).toEqual(["خالد عمر"]);
    expect(document.querySelector(".eb-student-card")).toBeTruthy();
    expect(calls.filter(c => c.resource === "students")).toHaveLength(1);
    expect(calls.filter(c => c.method !== "GET")).toHaveLength(0);
  });

  it("each student figure lands on its own chip: الطلاب → الكل, ينتظرون الفحص → جاهزون للفحص, لم يبدأوا → لم يبدأوا, the «بلا تحديث» count → بلا تحديث", async () => {
    const cases: [RegExp, string][] = [[/^الطلاب: 3/, "الكل"], [/^ينتظرون الفحص: 1/, "جاهزون للفحص"], [/^لم يبدأوا: 1/, "لم يبدأوا"], [/^بلا تحديث 7\+ أيام: 1/, "بلا تحديث"]];
    for (const [name, chip] of cases) {
      await mountTracker();
      await openFrom(name);
      expect(pressedFilter()).toEqual([chip]);
      cleanup();
    }
  });

  it("the «تقدّم الطلاب» tab itself still opens on «الكل» after a figure was used", async () => {
    await mountTracker();
    await openFrom(/^مكتملون: 1/);
    fireEvent.click(viewButton("لوحة المشروع"));
    await screen.findByRole("heading", { level: 2, name: "لوحة المشروع" });
    fireEvent.click(viewButton("تقدّم الطلاب"));
    await screen.findByText("3 من 3 طالب");
    expect(pressedFilter()).toEqual(["الكل"]);
  });

  it("a stage figure opens «التقييم الجماعي» when the teacher may review", async () => {
    await mountTracker();
    fireEvent.click(screen.getByRole("button", { name: /^مراحل جاهزة للفحص: 2/ }));
    expect(viewButton("التقييم الجماعي").getAttribute("aria-pressed")).toBe("true");
    expect(calls.filter(c => c.method !== "GET")).toHaveLength(0);
  });

  it("read-only (archived class or no review capability): the stage figures open the students they belong to", async () => {
    const onOpenStudents = vi.fn(), onOpenBulk = vi.fn();
    render(<ProjectDashboard token="t" projectCode="794589" classId="c1" tracks={TRACKS} readOnly onOpenBulk={onOpenBulk} onOpenStudents={onOpenStudents} />);
    await screen.findByRole("heading", { level: 2, name: "لوحة المشروع" });
    fireEvent.click(screen.getByRole("button", { name: "مراحل جاهزة للفحص: 2 — اعرضهم في «تقدّم الطلاب»" }));
    fireEvent.click(screen.getByRole("button", { name: "حدّدها الطلاب: 2 — اعرضهم في «تقدّم الطلاب»" }));
    expect(onOpenStudents.mock.calls).toEqual([["ready"], ["self"]]);
    expect(onOpenBulk).not.toHaveBeenCalled();
  });

  it("without a navigation handler the figures stay plain numbers (the dashboard alone, as before)", async () => {
    render(<ProjectDashboard token="t" projectCode="794589" classId="c1" tracks={TRACKS} />);
    await screen.findByRole("heading", { level: 2, name: "لوحة المشروع" });
    expect(document.querySelectorAll(".eb-pc-stat-go, .eb-pc-stat-sub")).toHaveLength(0);
    expect(tile("مراحل جاهزة للفحص").querySelector(".eb-stat-hint")!.textContent).toBe("بلا تحديث 7+ أيام: 1");
  });
});

// @vitest-environment happy-dom
//
// Tadris+ TU12 — «تقرير التقدّم» (docs/enterprise-tutoring-progress-report.md), for the teacher only: built from the timeline the server
// already gives the teacher; a period on this device's calendar; counts, the averages of the latest and the first attempts (the server's
// percentages, final grades only), revision rounds; drafts and missing tasks left out; a task in two lessons counted once; printing shows
// the report alone; nothing is sent anywhere. Through the REAL StudentTimeline with a routed fetch mock. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import StudentTimeline, { type TimelineLesson } from "./StudentTimeline";
import { buildProgressReport, inPeriod, localDay } from "./progressReport";

afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove("eb-printing-report"); });
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
const at = (day: string) => new Date(day + "T17:00").toISOString();   // 17:00 on this device's calendar
const A = (attemptNumber: number, score: number, totalMarks: number, gradingStatus: "final" | "pendingReview" | "notSubmitted" = "final", revisionOf?: number) =>
  ({ attemptNumber, submittedAt: "", score, totalMarks, percentage: totalMarks ? Math.round((score / totalMarks) * 10000) / 100 : 0, gradingStatus, ...(revisionOf ? { revisionOf, revisionRound: attemptNumber - 1 } : {}) });
const LESSONS: TimelineLesson[] = [
  { lessonId: "l3", title: "المصفوفات", scheduledAt: at("2026-11-24"), status: "planned", tasks: [
    { assignmentId: "a3", title: "مسألة المصفوفة", status: "published", state: "returned", attempts: [A(1, 1, 4, "pendingReview")], openRevision: { round: 1, fromAttempt: 1, questionCount: 1 } }] },
  { lessonId: "l2", title: "الدوال", scheduledAt: at("2026-11-17"), status: "done", studentNote: "تحسّن واضح", tasks: [
    { assignmentId: "a2", title: "تمارين الدوال", status: "published", state: "submitted", attempts: [A(1, 3, 10), A(2, 6, 10, "final", 1), A(3, 9, 10, "final", 2)] },
    { assignmentId: "a1", title: "تمارين الحلقات", status: "published", state: "submitted", attempts: [A(1, 4, 5)] },
    { assignmentId: "aD", title: "مسودة", status: "draft", attempts: [] },
    { assignmentId: "aM", missing: true }] },
  { lessonId: "l1", title: "الحلقات", scheduledAt: at("2026-11-10"), status: "done", tasks: [
    { assignmentId: "a1", title: "تمارين الحلقات", status: "published", state: "submitted", attempts: [A(1, 4, 5)] },
    { assignmentId: "a4", title: "لم يُسلَّم", status: "published", state: "missed", attempts: [] }] },
  { lessonId: "l0", title: "ملغاة", scheduledAt: at("2026-11-03"), status: "cancelled", tasks: [] },
  { lessonId: "lx", title: "بلا موعد", scheduledAt: "", status: "planned", tasks: [] }
];

describe("TU12 — what the report counts (pure)", () => {
  it("every lesson with no period, oldest first; counts; the averages of final grades only; rounds; drafts/missing out; a task once", () => {
    const r = buildProgressReport(LESSONS, { from: "", to: "" });
    expect(r.lessons.map(l => l.lessonId)).toEqual(["l0", "l1", "l2", "l3", "lx"]);
    expect(r.counts).toEqual({ done: 2, planned: 2, cancelled: 1, tasks: 4, submitted: 3, rounds: 2 });
    expect(r.average).toBe(85);           // a2 latest 90 %, a1 80 % — a3 is pending review, a4 has no attempt
    expect(r.firstAverage).toBe(55);      // a2 first 30 %, a1 80 %
    const l2 = r.lessons.find(l => l.lessonId === "l2")!;
    expect(l2.tasks.map(t => t.assignmentId)).toEqual(["a2", "a1"]);
    expect(l2.tasks[0]).toMatchObject({ rounds: 2, first: { score: 3 }, latest: { score: 9 } });
    expect(l2.studentNote).toBe("تحسّن واضح");
    expect(r.lessons.find(l => l.lessonId === "l3")!.tasks[0]).toMatchObject({ pending: true, openRound: 1 });
  });

  it("an attempt still in progress (not submitted) is not the student's submitted work, nor a mark", () => {
    const r = buildProgressReport([{ lessonId: "l9", title: "حصة", scheduledAt: at("2026-11-12"), status: "done", tasks: [
      { assignmentId: "a9", title: "قيد الحل", status: "published", state: "inProgress", attempts: [A(1, 0, 5, "notSubmitted")] }] }], { from: "", to: "" });
    expect(r.counts).toMatchObject({ tasks: 1, submitted: 0 });
    expect(r.lessons[0]!.tasks[0]).toMatchObject({ first: undefined, latest: undefined });
    expect(r.average).toBeNull();
  });

  it("a period on this device's calendar, both ends included; a lesson without a time only when there is no period", () => {
    expect(localDay(at("2026-11-17"))).toBe("2026-11-17");
    expect(buildProgressReport(LESSONS, { from: "2026-11-10", to: "2026-11-17" }).lessons.map(l => l.lessonId)).toEqual(["l1", "l2"]);
    expect(buildProgressReport(LESSONS, { from: "2026-11-18", to: "" }).lessons.map(l => l.lessonId)).toEqual(["l3"]);
    expect(buildProgressReport(LESSONS, { from: "", to: "2026-11-03" }).counts).toMatchObject({ cancelled: 1, done: 0, tasks: 0 });
    expect(inPeriod({ scheduledAt: "" }, { from: "2026-01-01", to: "" })).toBe(false);
    expect(buildProgressReport(LESSONS, { from: "2026-11-24", to: "2026-11-24" }).average).toBeNull();
  });
});

describe("TU12 — «تقرير التقدّم» in «متابعة الطلاب»", () => {
  function mount() {
    const urls: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => { urls.push(String(input)); return Promise.resolve(json({ ok: true, lessons: LESSONS })); }) as unknown as typeof fetch;
    render(<StudentTimeline token="t" classId="t1" className="تعليم فردي — ليان" students={[{ userId: "s1", displayName: "ليان" }]} />);
    return urls;
  }

  it("opens for the selected student: the period, the summary and each lesson's tasks — from the ONE timeline request, nothing else", async () => {
    const urls = mount();
    fireEvent.click(await screen.findByRole("button", { name: "تقرير التقدّم" }));
    const dialog = await screen.findByRole("dialog", { name: "تقرير التقدّم: ليان" });
    expect(within(dialog).getByText(/تعليم فردي — ليان · كل الحصص · أُعدّ في /)).toBeTruthy();
    expect(within(dialog).getByText("هذا التقرير لك وحدك: لا يراه الطالب في حسابه، ولا يُرسل إلى أحد. تطبعه أنت أو تحفظه وتعطيه لمن تشاء.")).toBeTruthy();
    const summary = within(dialog).getByTestId("pr-summary").textContent!.replace(/\s+/g, " ");
    expect(summary).toContain("تمّت 2 · مخطّطة 2 · أُلغيت 1");
    expect(summary).toContain("4 · سلّم منها 3");
    expect(summary).toContain("85% (أول محاولة 55%)");
    const rows = within(dialog).getAllByRole("row").map(r => r.textContent);
    expect(rows).toContain("تمارين الدوال3/109/102سُلِّمت");
    expect(rows).toContain("مسألة المصفوفة1/41/4 (بانتظار التصحيح)0 · الجولة 1 مفتوحةأُرجعت للتعديل");
    expect(rows.some(r => r?.includes("مسودة"))).toBe(false);
    fireEvent.change(within(dialog).getByLabelText("من"), { target: { value: "2026-11-18" } });
    expect(within(dialog).getByTestId("pr-summary").textContent).toContain("لا توجد علامات نهائية بعد");
    fireEvent.change(within(dialog).getByLabelText("إلى"), { target: { value: "2026-11-01" } });
    expect(within(dialog).getByRole("alert").textContent).toBe("تاريخ «من» بعد تاريخ «إلى».");
    expect((within(dialog).getByRole("button", { name: /طباعة/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(urls).toEqual(["/api/tutoring-timeline?classId=t1&studentId=s1"]);
  });

  it("«طباعة»: the page is marked for the print view while printing, and unmarked after", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "تقرير التقدّم" }));
    const dialog = await screen.findByRole("dialog", { name: "تقرير التقدّم: ليان" });
    let markedWhilePrinting = false;
    window.print = vi.fn(() => { markedWhilePrinting = document.documentElement.classList.contains("eb-printing-report"); });
    fireEvent.click(within(dialog).getByRole("button", { name: "طباعة أو حفظ PDF" }));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(markedWhilePrinting).toBe(true);
    window.dispatchEvent(new Event("afterprint"));
    expect(document.documentElement.classList.contains("eb-printing-report")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "طباعة أو حفظ PDF" }));
    fireEvent.click(within(dialog).getAllByRole("button", { name: "إغلاق" })[0]!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.documentElement.classList.contains("eb-printing-report")).toBe(false);
  });

  it("no button before the timeline is loaded, or when the student has no lessons", async () => {
    globalThis.fetch = vi.fn(() => Promise.resolve(json({ ok: true, lessons: [] }))) as unknown as typeof fetch;
    render(<StudentTimeline token="t" classId="t1" students={[{ userId: "s1", displayName: "ليان" }]} />);
    await screen.findByText("لا توجد حصص بعد.");
    expect(screen.queryByRole("button", { name: "تقرير التقدّم" })).toBeNull();
  });
});

describe("TU12 — the report is the teacher's only", () => {
  it("the student's side has no report and no route for one (source sweep)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
    const studentFiles = walk("src/student").concat(["src/StudentPortal.tsx"]).filter(f => /\.tsx?$/.test(f) && !/\.test\./.test(f));
    for (const f of studentFiles) expect(fs.readFileSync(f, "utf8"), f).not.toMatch(/ProgressReport|تقرير التقدّم/);
    expect(fs.readdirSync("api/src/functions").filter(f => /report/i.test(f) && /tutor|progress/i.test(f))).toEqual([]);
  });
});

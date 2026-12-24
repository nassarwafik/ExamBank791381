// @vitest-environment happy-dom
/// <reference types="node" />
// BGR53 / BGR55 — «بجروتي+»: the principal's page and sheet, the class meeting and the subject report (design record §67): the words and the
// tables from fixed reports, and the real page in front of the REAL handlers on the in-memory platform. Synthetic names only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import BagrutSummary from "./BagrutSummary";
import type { BagrutReport, BagrutSummary as Summary, BagrutSummaryAnswer, ReportStudent } from "./bagrutApi";
import { classShares, meetingPrint, sinceText, subjectPrint, summaryPrint } from "./bagrutReportView";
import type { PrintReport } from "../reports/printReport";
import { enterGrade, fx, request, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const printer = vi.hoisted(() => ({ ok: true, sheets: [] as unknown[] }));
vi.mock("../reports/printReport", () => ({ printReport: (sheet: unknown) => { printer.sheets.push(sheet); return printer.ok; } }));
const last = () => printer.sheets.at(-1) as PrintReport;
const { ALIA, CARMEL } = fx;
const by = (eligible: number, missing: number, at_risk = 0) => ({ eligible, missing, at_risk, impossible: 0, needs_decision: 0, other: 0 });

const S: Summary = {
  passMark: 55, today: "2026-12-24", minGroup: 5, totals: { students: 43, byStatus: by(20, 20, 3) },
  classes: [{ classId: "a", name: "يب 01", students: 20, byStatus: by(5, 15) }, { classId: "b", name: "يب 02", students: 20, byStatus: by(15, 2, 3) }, { classId: "c", name: "يب 03", students: 3, byStatus: null, suppressed: true }],
  subjects: [{ subjectId: "history", labels: { he: "היסטוריה" }, units: 2, taking: 3, byStanding: null, suppressed: true }],
  holds: [{ kind: "slotOpen", labels: { he: "מגמה" }, waiting: true, students: 12 }, { kind: "trackNotChosen", labels: null, waiting: false, students: 6 }], moreHolds: true,
  exams: [{ date: "2027-01-20", session: "شتاء", questionnaire: "h1", labels: { he: "היסטוריה 1" }, codes: ["22281"], students: 9 }, { date: "2027-01-21", session: "شتاء", questionnaire: "h2", labels: { he: "היסטוריה 2" }, codes: [], students: null }]
};
const answer = (over: Partial<BagrutSummaryAnswer> = {}): BagrutSummaryAnswer => ({ ok: true, via: "principal", ruleSetId: "r", cohort: { cohortId: "c1", label: "طبقة تجريبية", graduationYear: 2027 }, summary: S, previous: { day: "2026-12-10", totals: { students: 40, byStatus: by(16, 24) } }, ...over });

const asked = (kind: string, grade?: number) => ({ kind, ...(grade ? { grade } : {}) }) as ReportStudent["subjects"][number]["required"];
const student = (n: number, classId: string, status: string, standing: string, final: number | null, required = asked("none")): ReportStudent => ({
  studentId: "s" + n, displayName: "طالب تجريبي " + n, classId, track: null, status, reasons: status === "eligible" ? [] : [{ kind: "trackNotChosen" }], units: { earned: 0, reachable: 0, min: 21 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 1 },
  estimate: null, estimateDisagrees: false, subjects: [{ subjectId: "history", standing, final, required }], grades: {}, schoolItemsOpen: []
} as unknown as ReportStudent);
const R = {
  passMark: 55, today: "2026-12-24", totals: { students: 4, byStatus: by(1, 2, 1) }, classes: [{ classId: "a", name: "يب 01", students: 3, byStatus: {} }, { classId: "b", name: "يب 02", students: 1, byStatus: {} }],
  students: [student(1, "a", "eligible", "passed", 80), student(2, "a", "missing", "open", null, asked("required", 71)), student(3, "a", "impossible", "failed", 40), student(4, "b", "missing", "open", null)],
  subjects: [{ subjectId: "history", labels: { he: "היסטוריה" }, units: 2, taking: 4, byStanding: {} }], questionnaires: [], schoolItems: [],
  exams: [{ date: "2027-01-02", session: "", questionnaire: "e1", labels: { he: "אנגלית" }, codes: [], students: [{ studentId: "s2", magen: null, subjects: [{ subjectId: "english", required: asked("none") }] }] },
    { date: "2027-01-20", session: "", questionnaire: "h1", labels: { he: "היסטוריה 1" }, codes: [], students: [{ studentId: "s2", magen: null, subjects: [{ subjectId: "history", required: asked("required", 71) }] }] }]
} as unknown as BagrutReport;
const CTX = { cohortLabel: "طبقة تجريبية", scopeLabel: "كل الطبقة", ruleSetId: "r" };

beforeEach(() => { printer.ok = true; printer.sheets.length = 0; });
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR53 the words of the principal's page", () => {
  it("the classes by their share, the highest first; a hidden or empty class has none", () => {
    expect(classShares({ ...S, classes: [...S.classes, { classId: "d", name: "x", students: 0, byStatus: by(0, 0) }] }).map(c => [c.classId, c.eligible, c.students])).toEqual([["b", 15, 20], ["a", 5, 20]]);
  });

  it("today beside the snapshot: up, down, the same; nothing without one or when a side is hidden", () => {
    const was = (students: number, eligible: number) => ({ day: "2026-12-10", totals: { students, byStatus: by(eligible, students - eligible) } });
    expect(sinceText(S, was(40, 16))).toMatch(/كان المستحقون 16 من 40 \(40%\): ارتفعت النسبة 7 نقاط مئوية\./);
    expect(sinceText(S, was(40, 30))).toContain("انخفضت النسبة 28 نقطة مئوية.");
    expect(sinceText(S, was(43, 20))).toContain("لم تتغيّر النسبة.");
    const big = (eligible: number) => ({ ...S, totals: { students: 300, byStatus: by(eligible, 300 - eligible) } });
    expect(sinceText(big(1), was(300, 0))).toContain("ارتفعت النسبة أقل من نقطة مئوية.");
    expect(sinceText(big(299), was(300, 300))).toContain("انخفضت النسبة أقل من نقطة مئوية.");
    expect([sinceText(big(3), was(300, 0)), sinceText(big(6), was(300, 0))].map(x => x.split(": ")[1])).toEqual(["ارتفعت النسبة نقطة مئوية.", "ارتفعت النسبة نقطتين مئويتين."]);
    expect([sinceText(S, null), sinceText(S, was(0, 0)), sinceText({ ...S, totals: { students: 3, byStatus: null } }, was(40, 16))]).toEqual(["", "", ""]);
  });

  it("the sheet is the page: shares, reasons, exams; what is hidden is said to be, and never a zero", () => {
    const p = summaryPrint(answer(), S, "الآن"), [status, holds, exams, subjects] = p.sections!;
    expect(p.subtitle).toContain("بلا أسماء ولا علامات");
    expect(p.meta.map(m => m[0])).toEqual(["الطبقة", "تاريخ الحالة", "علامة النجاح", "مقارنة"]);
    expect(status.rows.map(r => r.slice(0, 3))).toEqual([["يب 01", 20, "5 (25%)"], ["يب 02", 20, "15 (75%)"], ["يب 03", 3, "—"], ["المجموع", 43, "20 (47%)"]]);
    expect(holds.rows).toEqual([["«מגמה»: لم تكتمل", "بانتظار الامتحانات", 12, "28%"], ["لم يُحدَّد المسار", "يحتاج قرارًا أو عملًا", 6, "14%"], ["وهناك أسباب أخرى لا تُعرض، لأنها قد تدل على مجموعة فيها أقل من 5 طلاب.", "", "", ""]]);
    expect(exams.rows.map(r => r.at(-1))).toEqual([9, "أقل من 5"]);
    expect(subjects.rows[0].slice(2)).toEqual([3, "—", "—", "—", "—", "—", "—"]);
  });
});

describe("BGR55 the staff's sheets", () => {
  it("the class meeting: one class, the most urgent first and the eligible last, the next exam, room to write", () => {
    const p = meetingPrint(R, CTX, "a", "الآن");
    expect(p.title).toBe("جلسة الصف — يب 01");
    expect(p.rows.map(r => r.slice(0, 3))).toEqual([[1, "طالب تجريبي 3", "غير ممكن بالعلامات الحالية"], [2, "طالب تجريبي 2", "ينقصه"], [3, "طالب تجريبي 1", "مستحق"]]);
    expect(p.rows.map(r => r[4])).toEqual(["لم يُحدَّد مسار الطالب بعد.", "لم يُحدَّد مسار الطالب بعد.", "لا ينقصه شيء"]);
    expect([p.rows[1][5], p.rows[1][6]]).toEqual([71, expect.stringContaining("אנגלית")]);
    expect(String(p.rows[0][7])).toMatch(/^\u00a0{40,}$/);
    expect(p.columns).toHaveLength(p.rows[0].length);
    expect(p.meta).toContainEqual(["مستحقون", "1"]);
    expect(meetingPrint({ ...R, students: [{ ...student(5, "a", "جديد", "open", null), reasons: [] }] }, CTX, "a", "").rows[0][4]).toBe("غير محدَّد");
  });

  it("the subject report: every class that has the subject; who has not passed first; its own next exam, not another subject's", () => {
    const p = subjectPrint(R, CTX, "history", "الآن"), [classes, students] = p.sections!;
    expect(p.meta).toContainEqual(["نجحوا", "1 من 4 (25%)"]);
    expect(classes.rows.map(r => r.slice(0, 5))).toEqual([["يب 01", 3, 1, 1, 1], ["يب 02", 1, 0, 0, 1]]);
    expect(students.rows.map(r => [r[0], r[3]])).toEqual([["طالب تجريبي 3", 40], ["طالب تجريبي 2", ""], ["طالب تجريبي 4", ""], ["طالب تجريبي 1", 80]]);
    expect(students.rows[1].slice(4)).toEqual(["يلزمه 71 في كل مكوّن متبقٍّ", expect.stringContaining("היסטוריה 1")]);
    const unknown = subjectPrint({ ...R, students: [student(1, "a", "missing", "جديد", null), ...R.students] }, CTX, "history", "").sections!;
    expect(unknown[1].rows[0][0]).toBe("طالب تجريبي 1");
    expect([unknown[0].columns.at(-1), unknown[0].rows.map(r => r.at(-1)), classes.columns]).toEqual(["غير محدَّد", [1, 0], expect.not.arrayContaining(["غير محدَّد"])]);
  });
});

describe("BGR53 the page", () => {
  it("shares, reasons and exams on the page; the sheet is printed, or the page says it was not", async () => {
    globalThis.fetch = (async () => ({ ok: true, status: 200, json: async () => answer(), headers: new Headers() })) as unknown as typeof fetch;
    render(<BagrutSummary token="t" cohortId="c1" archived={false} onFactorNeeded={() => {}} />);
    const shares = (await screen.findByRole("heading", { name: "نسبة المستحقين في كل صف" })).closest("section") as HTMLElement;
    expect(within(shares).getAllByRole("listitem").map(x => x.textContent)).toEqual(["يب 0275% (15 من 20)", "يب 0125% (5 من 20)"]);
    expect([...shares.querySelectorAll<HTMLElement>(".eb-bg-share-track > span")].map(x => x.style.inlineSize)).toEqual(["75%", "25%"]);
    const holds = screen.getByRole("heading", { name: "ما يؤخّر الاستحقاق" }).closest("section") as HTMLElement;
    expect(within(holds).getAllByRole("listitem").map(x => x.textContent)).toEqual(["لم يُحدَّد المسار6 من 43 (14%)", "«מגמה»: لم تكتمل12 من 43 (28%)"]);
    expect(holds.textContent).toContain("وهناك أسباب أخرى لا تُعرض");
    expect(within(screen.getByRole("region", { name: "مواعيد الامتحانات القادمة" })).getAllByRole("row").map(r => r.querySelector("td:last-child")?.textContent)).toEqual([undefined, "9", "أقل من 5"]);
    expect(screen.getByText(/ارتفعت النسبة/)).toBeTruthy();
    printer.ok = false;
    fireEvent.click(screen.getByRole("button", { name: "طباعة ورقة المدير" }));
    expect(screen.getByRole("alert").textContent).toContain("تعذّرت الطباعة");
    printer.ok = true;
    fireEvent.click(screen.getByRole("button", { name: "طباعة ورقة المدير" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(last().title).toBe("بجروتي+: ورقة المدير — طبقة تجريبية");
  });
});

describe("BGR53 / BGR55 the reports tab, the real handlers", () => {
  let p: Platform, cohortId: string, calls: Call[];
  beforeEach(async () => {
    p = fx.platform();
    ({ cohortId } = await fx.cohortWithCoordinator(p));
    await fx.activateSeedRules(p, cohortId);
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 88);
    expect((await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: 1, ops: [{ kind: "plan.set", trackId: null, subjects: ["history"], schoolItemsDone: [] }] }] })).status).toBe(200);
    calls = routeFetch(() => p);
  });
  const posts = () => calls.filter(c => c.method === "POST").map(c => [c.path, c.status]);

  it("the coordinator: the week's snapshot is kept once and said; the class meeting and the subject report are printed", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "التقارير" }));
    expect(await screen.findByText(/سُجّلت لقطة أعداد هذا الأسبوع تلقائيًا/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "تحديث" }));
    await waitFor(() => expect(calls.filter(c => c.path === "/api/bagrut-reports")).toHaveLength(2));
    expect(posts()).toEqual([["/api/bagrut-reports/snapshot", 200]]);
    const meeting = screen.getByRole("button", { name: "طباعة ورقة جلسة الصف" }) as HTMLButtonElement;
    expect(meeting.disabled).toBe(true);                                                             // no class chosen yet
    fireEvent.change(screen.getByLabelText("الصف"), { target: { value: "cA" } });
    fireEvent.click(meeting);
    await waitFor(() => expect(printer.sheets).toHaveLength(1));
    expect(last().rows.map(r => r[1]).sort()).toEqual(["طالب تجريبي 101", "طالب تجريبي 102"]);
    fireEvent.change(screen.getByLabelText("المادة"), { target: { value: "history" } });
    fireEvent.click(screen.getByRole("button", { name: "طباعة تقرير المادة" }));
    await waitFor(() => expect(printer.sheets).toHaveLength(2));
    expect(last().title).toContain("تقرير مادة — היסטוריה");
    expect(JSON.stringify(printer.sheets)).not.toMatch(/000000\d{3}/);
  });

  it("the homeroom teacher: her class's meeting sheet; no subject report and no snapshot", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "تقارير الصف" }));
    fireEvent.click(await screen.findByRole("button", { name: "طباعة ورقة جلسة الصف" }));
    await waitFor(() => expect(printer.sheets).toHaveLength(1));
    expect(screen.queryByRole("button", { name: "طباعة تقرير المادة" })).toBeNull();
    expect(posts()).toEqual([]);
  });
});

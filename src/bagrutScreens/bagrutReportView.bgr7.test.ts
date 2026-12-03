// BGR7 — «بجروتي+»: the words and tables of a report (bagrutReportView.ts). PURE: the numbers are the server's; here only words,
// order and layout — a state that is not a grade is never a number, an empty cell never a zero, an identity number only when asked.
import { describe, it, expect } from "vitest";
import type { BagrutReport, ReportStudent } from "./bagrutApi";
import { askText, cardsPrint, followUpRows, gradeCell, highestAsked, reportExport, reportPrint, reportReasonText, statusLabel, subjectCell } from "./bagrutReportView";

const units = { earned: 0, min: 6, reachable: 6 };
const student = (studentId: string, classId: string, status: string, extra: Partial<ReportStudent> = {}): ReportStudent => ({
  studentId, displayName: "طالب تجريبي " + studentId.slice(1), classId, track: null, status, reasons: [], units, fiveUnitSubjects: { earned: 0, min: 1, reachable: 1 },
  estimate: null, estimateDisagrees: false, subjects: [], grades: {}, schoolItemsOpen: [], ...extra
});
const zero = { eligible: 0, missing: 0, at_risk: 0, impossible: 0, needs_decision: 0, other: 0 };
const report = (students: ReportStudent[]): BagrutReport => ({
  passMark: 55, today: "2026-12-02",
  totals: { students: students.length, byStatus: { ...zero } },
  classes: [{ classId: "cA", name: "يب 01 تجريبي", students: 0, byStatus: { ...zero } }, { classId: "cB", name: "يب 02 تجريبي", students: 0, byStatus: { ...zero } }],
  students,
  subjects: [{ subjectId: "history", labels: { he: "היסטוריה" }, units: 2, taking: 1, byStanding: { passed: 1, failed: 0, open: 0, unreachable: 0, needsDecision: 0, invalid: 0, other: 0 } }],
  questionnaires: [{ key: "history.ext1", labels: { he: "היסטוריה 1" }, codes: ["22381"] }, { key: "history.alt", labels: { he: "היסטוריה חלופי" }, codes: [] }],
  schoolItems: [], exams: []
});

describe("BGR7 report words", () => {
  it("«يحتاج متابعة»: not eligible, the most urgent first, then by class and the server's order; an unknown status is shown, not hidden", () => {
    const r = report([student("s1", "cB", "missing"), student("s2", "cA", "eligible"), student("s3", "cB", "impossible"), student("s4", "cA", "missing"),
      student("s5", "cA", "at_risk"), student("s6", "cA", "something_new"), student("s7", "cA", "needs_decision")]);
    expect(followUpRows(r).map(s => s.studentId)).toEqual(["s3", "s5", "s6", "s7", "s4", "s1"]);
    expect([statusLabel("something_new"), statusLabel("eligible"), statusLabel("__proto__")]).toEqual(["غير محدَّدة", "مستحق", "غير محدَّدة"]);
  });

  it("a grade cell: the number that counts, or why there is none in words; nothing recorded is empty — never a zero", () => {
    expect(gradeCell({ state: "counted", gradeMilli: 82500, missingReason: null })).toBe(82.5);
    expect(gradeCell({ state: "counted", gradeMilli: 0, missingReason: null })).toBe(0);                   // a real zero stays a zero
    expect(gradeCell({ state: "missing", gradeMilli: null, missingReason: "absent" })).toBe("غائب");
    expect(gradeCell({ state: "missing", gradeMilli: null, missingReason: "blocked" })).toBe("محجوبة (חסם)");
    expect(gradeCell({ state: "missing", gradeMilli: null, missingReason: null })).toBe("لم يُمتحن");
    expect(gradeCell({ state: "needsDecision", gradeMilli: null, missingReason: null })).toBe("معفى — يحتاج قرارًا");
    expect(gradeCell({ state: "invalid", gradeMilli: null, missingReason: null })).toBe("سجل غير مقروء");
    expect(gradeCell({ state: "counted", gradeMilli: null, missingReason: null })).toBe("لم يُمتحن");
    expect(gradeCell(undefined)).toBe("");
    expect(subjectCell({ subjectId: "h", standing: "passed", final: 91, required: { kind: "complete" } })).toBe(91);
    expect(subjectCell({ subjectId: "h", standing: "open", final: null, required: { kind: "required", grade: 60 } })).toBe("لم يكتمل");
    expect(subjectCell({ subjectId: "h", standing: "needsDecision", final: 70, required: { kind: "needsDecision" } })).toBe("يحتاج قرارًا");
    expect(subjectCell(undefined)).toBe("");
  });

  it("what is asked, the reasons and the highest grade asked — read from the server, in words", () => {
    expect([askText({ kind: "required", grade: 64 }), askText({ kind: "impossible", bestFinal: 48 }), askText({ kind: "complete" }), askText({ kind: "weird" })])
      .toEqual(["يلزمه 64 في كل مكوّن متبقٍّ", "لا يبلغ النجاح: أقصى نهائي 48", "—", "—"]);
    expect(reportReasonText({ kind: "slotOpen", slot: { he: "היסטוריה" }, subject: { he: "היסטוריה" } })).toBe("«היסטוריה» لم تكتمل.");
    expect(reportReasonText({ kind: "unitsShort", earned: 4, min: 21, reachable: 19 })).toBe("الوحدات: 4 من 21 (الممكن بلوغه 19).");
    expect(reportReasonText({ kind: "new-kind" })).toBe("أمر في السجل يحتاج مراجعة.");
    const s = student("s1", "cA", "missing", { subjects: [
      { subjectId: "a", standing: "open", final: null, required: { kind: "required", grade: 64 } }, { subjectId: "b", standing: "open", final: null, required: { kind: "required", grade: 81 } },
      { subjectId: "c", standing: "unreachable", final: null, required: { kind: "impossible", bestFinal: 50 } }] });
    expect([highestAsked(s), highestAsked(student("s2", "cA", "eligible"))]).toEqual([81, null]);
  });

  it("the Excel file carries an identity column only when asked AND the server sent the numbers; the print never does", () => {
    const plain = report([student("s1", "cA", "missing", { grades: { "history.ext1": { state: "counted", gradeMilli: 77000, missingReason: null } } })]);
    const ctx = { cohortLabel: "طبقة تجريبية", scopeLabel: "يب 01 تجريبي", ruleSetId: "rs" };
    const columns = (r: BagrutReport, identity: boolean) => reportExport(r, ctx, identity).sections.find(s => s.title === "الطلاب")!.columns;
    expect(columns(plain, false)).not.toContain("رقم الهوية");
    expect(columns(plain, true)).not.toContain("رقم الهوية");                                     // asked, but no number came: no empty column
    const withIds = report([{ ...plain.students[0], identityNumber: "000000101" }]);
    expect(columns(withIds, false)).not.toContain("رقم الهوية");
    const exported = reportExport(withIds, ctx, true);
    expect(exported.sections.find(s => s.title === "الطلاب")!.rows[0].slice(0, 3)).toEqual(["طالب تجريبي 1", "يب 01 تجريبي", "000000101"]);
    expect(exported.sections.find(s => s.title === "العلامات المحتسبة")!.rows[0]).toEqual(["طالب تجريبي 1", "يب 01 تجريبي", "000000101", 77, ""]);
    expect(exported.sections.map(s => s.title)).toEqual(["الطلاب بحسب حالة الشهادة", "الطلاب", "العلامات المحتسبة", "يحتاج متابعة", "الامتحانات القادمة", "المواد"]);
    expect(JSON.stringify(reportPrint(withIds, ctx, "now"))).not.toContain("000000101");
    expect(JSON.stringify(cardsPrint(withIds, ctx, "now"))).not.toContain("000000101");
  });

  it("the summary adds «المجموع» for a layer and an «غير محدَّدة» column only when the server counted one", () => {
    const r = report([student("s1", "cA", "missing")]);
    r.totals.byStatus = { ...zero, missing: 1 };
    const summary = (x: BagrutReport) => reportPrint(x, { cohortLabel: "", scopeLabel: "", ruleSetId: null }, "now").sections![0];
    expect(summary(r).columns).not.toContain("غير محدَّدة");
    expect(summary(r).rows.map(row => row[0])).toEqual(["يب 01 تجريبي", "يب 02 تجريبي", "المجموع"]);
    r.totals.byStatus.other = 1;
    expect(summary(r).columns.at(-1)).toBe("غير محدَّدة");
    expect(summary({ ...r, classes: [r.classes[0]] }).rows.map(row => row[0])).toEqual(["يب 01 تجريبي"]);
  });

  it("the printed cards print only students the server sent a card for", () => {
    const r = report([student("s1", "cA", "missing"), student("s2", "cA", "missing", { card: { passMark: 55, track: null, certificate: { status: "missing", reasons: [{ kind: "trackNotChosen" }], units, fiveUnitSubjects: units }, subjects: [], others: [], schoolItems: [], exams: [] } })]);
    const titles = (cardsPrint(r, { cohortLabel: "", scopeLabel: "يب 01 تجريبي", ruleSetId: null }, "now").sections || []).map(s => s.title);
    expect(titles).toEqual(["طالب تجريبي 2 — يب 01 تجريبي — ينقصه — الوحدات 0 من 6", "طالب تجريبي 2: ما زال ينقص"]);
  });
});

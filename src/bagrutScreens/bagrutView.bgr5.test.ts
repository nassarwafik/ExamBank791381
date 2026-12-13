// BGR5 — «بجروتي+»: what a typed cell means, and what the tables show (src/bagrutScreens/bagrutView.ts). Pure tests on the SEED rule set
// (synthetic students only). The invariant that matters most: a cell the screen cannot read is INVALID — never a grade, never a zero —
// and an emptied cell changes nothing.
import { describe, it, expect } from "vitest";
import { compileRuleSet, subjectResult, type RuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutAttempt, BagrutHomeroom, BagrutRecord, BagrutResults, BagrutStudent } from "./bagrutApi";
import { STATUS_WORDS } from "./bagrutText";
import {
  dashboardRows, draftKey, entryCell, entryColumns, matchesSearch, milliText, parseCell, questionnairesOf, statusCounts, statusSections, studentDraft,
  studentTakes, subjectCell, subjectsInUse, weightText
} from "./bagrutView";

// The seed with a magen turned on for one questionnaire (the seed itself has none: the coordinator turns it on).
const RULES: RuleSet = { ...SEED_RULE_SET, questionnaires: SEED_RULE_SET.questionnaires.map(q => (q.key === "ict.ext" ? { ...q, magen: {} } : q)) };
const C = compileRuleSet(RULES);
const attempt = (attemptId: string, over: Partial<BagrutAttempt> = {}): BagrutAttempt => ({ attemptId, status: "graded", exam: 80, magen: null, sessionId: null, ...over });
const record = (grades: Record<string, BagrutAttempt[]> = {}, subjects: string[] = []): BagrutRecord => ({ rev: 1, plan: { trackId: null, subjects, schoolItemsDone: [] }, grades, estimate: null, staffNote: "" });
const HISTORY = ["history.ext1", "history.ext2", "history.alt"];

describe("BGR5 a typed cell", () => {
  it("a whole number 0..100 is a grade — in ASCII, Arabic-Indic or Persian digits", () => {
    expect(parseCell("82")).toEqual({ kind: "grade", value: 82 });
    expect(parseCell(" 0 ")).toEqual({ kind: "grade", value: 0 });
    expect(parseCell("100")).toEqual({ kind: "grade", value: 100 });
    expect(parseCell("٨٢")).toEqual({ kind: "grade", value: 82 });
    expect(parseCell("۸۲")).toEqual({ kind: "grade", value: 82 });
  });
  it("anything else is INVALID, never a grade and never a zero", () => {
    for (const text of ["101", "-5", "82.5", "8 2", "abc", "82%", "1000", "٨٢٫٥", "ناجح", "استئناف"]) expect(parseCell(text), text).toEqual({ kind: "invalid" });
    expect(parseCell("")).toEqual({ kind: "empty" });
    expect(parseCell("   ")).toEqual({ kind: "empty" });
  });
  it("the status words of the school's workbook are statuses, with no grade", () => {
    expect(parseCell("חסם")).toEqual({ kind: "status", status: "blocked" });
    expect(parseCell("חשד")).toEqual({ kind: "status", status: "suspected" });
    expect(parseCell("غائب")).toEqual({ kind: "status", status: "absent" });
    expect(parseCell("معفى")).toEqual({ kind: "status", status: "exempt" });
    // «appeal» stands beside an exam grade (the engine's rule), so it is never a fast-entry word
    expect(Object.values(STATUS_WORDS)).not.toContain("appeal");
    expect(Object.values(STATUS_WORDS)).not.toContain("graded");
  });
  it("grades and weights are shown as the engine holds them", () => {
    expect(milliText(82000)).toBe("82");
    expect(milliText(82500)).toBe("82.5");
    expect(milliText(0)).toBe("0");
    expect(weightText(350)).toBe("35%");
    expect(weightText(175)).toBe("17.5%");
  });
});

describe("BGR5 what a student's typed cells would save", () => {
  it("a number in an empty questionnaire is a new graded attempt", () => {
    const d = studentDraft(C, "s1", record(), { [draftKey("s1", "history.ext1")]: "77" }, HISTORY);
    expect(d.invalid).toEqual([]);
    expect(d.ops).toEqual([{ kind: "grade.set", questionnaire: "history.ext1", status: "graded", exam: 77, magen: null, sessionId: null }]);
    expect(d.grades["history.ext1"]).toHaveLength(1);
  });
  it("a number over an existing attempt edits THAT attempt, and keeps its session", () => {
    const r = record({ "history.ext1": [attempt("a1", { exam: 60, sessionId: "moed-1" })] });
    const d = studentDraft(C, "s1", r, { [draftKey("s1", "history.ext1")]: "91" }, HISTORY);
    expect(d.ops).toEqual([{ kind: "grade.set", questionnaire: "history.ext1", attemptId: "a1", status: "graded", exam: 91, magen: null, sessionId: "moed-1" }]);
  });
  it("typing what is already there, or emptying a cell, changes nothing", () => {
    const r = record({ "history.ext1": [attempt("a1", { exam: 60 })] });
    expect(studentDraft(C, "s1", r, { [draftKey("s1", "history.ext1")]: "60" }, HISTORY).ops).toEqual([]);
    const emptied = studentDraft(C, "s1", r, { [draftKey("s1", "history.ext1")]: "" }, HISTORY);
    expect(emptied.ops).toEqual([]);
    expect(emptied.invalid).toEqual([]);
    expect(emptied.grades["history.ext1"]).toEqual(r.grades["history.ext1"]);     // never a zero, never a removal
  });
  it("a status word replaces the grade with that status — no grade stays beside it", () => {
    const r = record({ "history.ext1": [attempt("a1", { exam: 60 })] });
    const d = studentDraft(C, "s1", r, { [draftKey("s1", "history.ext1")]: "חסם" }, HISTORY);
    expect(d.ops).toEqual([{ kind: "grade.set", questionnaire: "history.ext1", attemptId: "a1", status: "blocked", exam: null, magen: null, sessionId: null }]);
  });
  it("an unreadable cell is invalid and sends NOTHING for that questionnaire", () => {
    const key = draftKey("s1", "history.ext1");
    const d = studentDraft(C, "s1", record(), { [key]: "82.5", [draftKey("s1", "history.ext2")]: "70" }, HISTORY);
    expect(d.invalid).toEqual([key]);
    expect(d.ops.map(o => o.questionnaire)).toEqual(["history.ext2"]);
  });
  it("a questionnaire with several attempts is not edited from the table", () => {
    const r = record({ "history.ext1": [attempt("a1", { exam: 50 }), attempt("a2", { exam: 70 })] });
    expect(entryCell(C, r, "history.ext1")).toMatchObject({ editable: false, attempts: 2, shown: "70" });   // the engine's answer (highest)
    const key = draftKey("s1", "history.ext1");
    const d = studentDraft(C, "s1", r, { [key]: "99" }, HISTORY);
    expect(d.ops).toEqual([]);
    expect(d.invalid).toEqual([key]);
  });
  it("a deleted attempt is not an attempt: the cell is empty and editable", () => {
    const r = record({ "history.ext1": [attempt("a1", { exam: 50, deleted: true } as Partial<BagrutAttempt>)] });
    expect(entryCell(C, r, "history.ext1")).toMatchObject({ editable: true, attempts: 0, shown: "" });
  });
  it("the magen: only where the rule has one, only a number, and never beside a blocking status", () => {
    const ICT = ["ict.ext", "ict.alt"];
    const ok = studentDraft(C, "s1", record(), { [draftKey("s1", "ict.ext")]: "80", [draftKey("s1", "ict.ext", "magen")]: "90" }, ICT);
    expect(ok.invalid).toEqual([]);
    expect(ok.ops).toEqual([{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 80, magen: 90, sessionId: null }]);
    // the magen alone, while the exam is still ahead
    expect(studentDraft(C, "s1", record(), { [draftKey("s1", "ict.ext", "magen")]: "90" }, ICT).ops)
      .toEqual([{ kind: "grade.set", questionnaire: "ict.ext", status: "not_taken", exam: null, magen: 90, sessionId: null }]);
    // a questionnaire without a magen rule
    const noRule = draftKey("s1", "ict.alt", "magen");
    expect(studentDraft(C, "s1", record(), { [noRule]: "90" }, ICT)).toMatchObject({ ops: [], invalid: [noRule] });
    // a status word in the magen field
    const word = draftKey("s1", "ict.ext", "magen");
    expect(studentDraft(C, "s1", record(), { [word]: "חסם" }, ICT)).toMatchObject({ ops: [], invalid: [word] });
    // a magen beside «blocked»
    const blocked = record({ "ict.ext": [attempt("a1", { status: "blocked", exam: null })] });
    expect(studentDraft(C, "s1", blocked, { [word]: "90" }, ICT)).toMatchObject({ ops: [], invalid: [word] });
  });
  it("the «after saving» grades give the engine's final — the table computes nothing of its own", () => {
    const drafts = { [draftKey("s1", "history.ext1")]: "80", [draftKey("s1", "history.ext2")]: "90", [draftKey("s1", "history.alt")]: "70" };
    const d = studentDraft(C, "s1", record(), drafts, HISTORY);
    const cell = subjectCell(C, d.grades, "history");
    expect(cell.result).toEqual(subjectResult(C, "history", d.grades));
    expect(cell).toMatchObject({ text: "81", tone: "ok" });                       // 80×35% + 90×35% + 70×30% = 80.5 → 81 (half up)
    // one component still missing: never a final, never a zero
    const partial = studentDraft(C, "s1", record(), { [draftKey("s1", "history.ext1")]: "80" }, HISTORY);
    expect(subjectCell(C, partial.grades, "history")).toMatchObject({ text: "ناقص", tone: "open" });
    expect(subjectCell(C, partial.grades, "history").result.final).toBeNull();
  });
});

describe("BGR5 columns and subjects", () => {
  it("a subject's columns are its components in the rule set's order, with their weights", () => {
    expect(entryColumns(C, "history")).toEqual([
      { kind: "questionnaire", key: "history.ext1", weightPermille: 350, hasMagen: false },
      { kind: "questionnaire", key: "history.ext2", weightPermille: 350, hasMagen: false },
      { kind: "questionnaire", key: "history.alt", weightPermille: 300, hasMagen: false }
    ]);
    expect(entryColumns(C, "ict")[0]).toMatchObject({ key: "ict.ext", hasMagen: true });
    expect(entryColumns(C, "arabic5")[0]).toEqual({ kind: "subject", subjectId: "arabic3", weightPermille: 600 });
    expect(entryColumns(C, "no-such-subject")).toEqual([]);
  });
  it("a subject built on another waits for that subject's questionnaires too", () => {
    expect(questionnairesOf(C, "arabic5")).toEqual(["arabic.grammar", "arabic.literature", "arabic.alt", "arabic.20271", "arabic.20273"]);
  });
  it("the table shows the subjects in use; with none yet, every subject", () => {
    const student = (userId: string, r: BagrutRecord): BagrutStudent => ({ userId, displayName: "طالب تجريبي " + userId, classId: "cA", record: r, results: null });
    expect(subjectsInUse(C, [student("1", record())])).toHaveLength(RULES.subjects.length);
    const used = subjectsInUse(C, [student("1", record({}, ["math3"])), student("2", record({ "history.alt": [attempt("a")] }))]);
    expect(used).toEqual(["history", "math3"]);                                      // the rule set's order, not the students'
    expect(studentTakes(C, record({}, ["math3"]), "math3")).toBe(true);
    expect(studentTakes(C, record({ "arabic.grammar": [attempt("a")] }), "arabic5")).toBe(true);   // through the subject it is built on
    expect(studentTakes(C, record(), "math3")).toBe(false);
  });
});

describe("BGR5 the dashboard", () => {
  const results = (status: BagrutResults["certificate"]["status"], required: number | null): BagrutResults => ({
    subjects: { history: { standing: "open", state: "incomplete", final: null, passed: null, missing: [], required: required === null ? { kind: "none" } : { kind: "required", grade: required } } },
    certificate: { status, reasons: [], risks: [], units: { earned: 0, reachable: 0, min: 21 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 1 } },
    estimateDisagrees: false
  } as unknown as BagrutResults);
  const student = (n: number, r: BagrutResults | null): BagrutStudent => ({ userId: "s" + n, displayName: "طالب تجريبي " + n, classId: "cA", record: record(), results: r });
  const rooms: BagrutHomeroom[] = [
    { classId: "cA", name: "يب 01 تجريبي", students: [student(1, results("eligible", null)), student(2, results("at_risk", 70)), student(3, results("at_risk", 95))] },
    { classId: "cB", name: "يب 02 تجريبي", students: [student(4, results("impossible", null)), student(5, results("missing", 60)), student(6, null)] }
  ];
  const rows = dashboardRows(rooms);
  it("counts every student once, by the server's status; a student without results is counted nowhere", () => {
    expect(rows).toHaveLength(6);
    expect(statusCounts(rows)).toEqual({ eligible: 1, missing: 1, at_risk: 2, impossible: 1, needs_decision: 0 });
    expect(rows[1]).toMatchObject({ className: "يب 01 تجريبي", status: "at_risk", highestRequired: 70 });
  });
  it("BGR43 one section per status, the eligible first (owner request 2026-12-13), then the highest required grade; nobody dropped", () => {
    expect(statusSections(rows).map(s => [s.status, s.rows.map(r => r.student.userId)])).toEqual([
      ["eligible", ["s1"]], ["at_risk", ["s3", "s2"]], ["missing", ["s5"]], ["impossible", ["s4"]], [null, ["s6"]]]);
  });
  it("the search folds Arabic spelling and needs every word", () => {
    expect(matchesSearch("أحمد عليّ", "احمد")).toBe(true);
    expect(matchesSearch("أحمد عليّ", "علي احمد")).toBe(true);
    expect(matchesSearch("فاطمة", "فاطمه")).toBe(true);
    expect(matchesSearch("أحمد علي", "احمد سالم")).toBe(false);
    expect(matchesSearch("أحمد علي", "")).toBe(true);
  });
  it("the search matches the START of a name word, never a letter inside it", () => {
    expect(matchesSearch("جاد تجريبي", "ج")).toBe(true);
    expect(matchesSearch("جنى تجريبي", "جن")).toBe(true);
    expect(matchesSearch("آدم تجريبي", "ج")).toBe(false);     // «تجريبي» holds a «ج» inside it
    expect(matchesSearch("خالد الحجازي", "ج")).toBe(false);
    expect(matchesSearch("خالد الحجازي", "حج")).toBe(true);    // the word after the article
    expect(matchesSearch("خالد الحجازي", "الح")).toBe(true);
    expect(matchesSearch("آدم تجريبي", "تج اد")).toBe(true);
  });
});

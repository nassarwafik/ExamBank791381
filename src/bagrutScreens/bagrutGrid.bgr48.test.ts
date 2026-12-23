// BGR48 — «بجروتي+»: the pure rules of the grade table used like a sheet (design record §60). Synthetic names and data only.
import { describe, it, expect } from "vitest";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import { NO_STEPS, applyPaste, arrowLeaves, hasNames, isBlock, missingCells, parseBlock, redoStep, sortStudents, stepTo, undoStep, type PasteTarget } from "./bagrutGrid";
import type { BagrutStudent } from "./bagrutApi";

const C = compileRuleSet(SEED_RULE_SET);
type G = Record<string, { attemptId: string; status: string; exam: number | null; magen?: number | null }[]>;
const graded = (exam: number, magen: number | null = null) => [{ attemptId: "a", status: "graded", exam, magen }];
const student = (userId: string, displayName: string, subjects = ["history"], grades: G = {}, status?: string) =>
  ({ userId, displayName, record: { rev: 0, plan: { trackId: null, subjects, schoolItemsDone: [] }, grades }, results: status ? { certificate: { status, reasons: [] }, subjects: {} } : null }) as unknown as BagrutStudent;
const A = student("a", "أحمد تجريبي"), B = student("b", "بدر تجريبي", ["cs5"]), D = student("d", "دينا تجريبي");
const CLASS = [A, B, D];
const at = (over: Partial<PasteTarget> = {}): PasteTarget => ({ subjectId: "history", rows: CLASS, studentId: "a", column: 0, field: "exam", students: CLASS, open: s => s.record.plan.subjects.includes("history"), heads: ["خارجي 1", "خارجي 2", "بديل"], filtered: false, partial: false, ...over });
const k = (id: string, q: string, f = "exam") => id + "|" + q + "|" + f;

describe("BGR48 the clipboard", () => {
  it("rows and cells of Excel, a quoted cell, and no empty last row or column", () => {
    expect(parseBlock("80\t90\t\r\n70\t\t\r\n\t\t\r\n")).toEqual([["80", "90"], ["70", ""]]);
    expect(parseBlock("\"سطر\nثانٍ \"\"أ\"\"\"\t5")).toEqual([["سطر ثانٍ \"أ\"", "5"]]);
    expect(parseBlock("\"ناقص\t5")).toEqual([["\"ناقص", "5"]]);                     // a lone quote is the cell's own text
    expect(parseBlock("\u200f80\u00a0\n")).toEqual([["80"]]);
    expect(parseBlock("\n")).toEqual([]);
    expect([isBlock("80"), isBlock("80\r\n"), isBlock("80\t70")]).toEqual([false, true, true]);
  });
  it("a first column is names only when nothing in it is a grade or a status word, and something stands beside it", () => {
    expect(hasNames([["أحمد", "80"], ["دينا", ""]])).toBe(true);
    expect(hasNames([["أحمد"], ["دينا"]])).toBe(false);
    expect(hasNames([["غائب", "80"], ["دينا", "70"]])).toBe(false);
    expect(hasNames([["---", "80"]])).toBe(false);
  });
});

describe("BGR48 a paste by position", () => {
  it("fills the unsaved cells row under row; an empty cell changes nothing; a student without the subject keeps his row", () => {
    const r = applyPaste(C, "80\tغائب\n\t\n٧٠\t60\n", at(), { "x|y|exam": "1" });
    expect(r.drafts).toEqual({ "x|y|exam": "1", [k("a", "history.ext1")]: "80", [k("a", "history.ext2")]: "غائب", [k("d", "history.ext1")]: "70", [k("d", "history.ext2")]: "60" });
    expect([r.cells, r.students, r.first, r.last, r.byName, r.sample.map(x => x.value)]).toEqual([4, 2, A.displayName, D.displayName, false, ["80", "غائب"]]);
  });
  it("starts at the cell pasted into, in the order on the screen", () => {
    const r = applyPaste(C, "55\n66", at({ rows: [D, A], studentId: "d", column: 2 }), {});
    expect(r.drafts).toEqual({ [k("d", "history.alt")]: "55", [k("a", "history.alt")]: "66" });
  });
  it.each([
    ["a heading above the grades", "خارجي\n80", "ليست علامة"],
    ["a grade out of range", "80\n\n101", "ليست علامة"],
    ["a decimal", "82.5\n", "ليست علامة"],
    ["a value beside a student who does not learn the subject", "80\n70\n60", "لا يتعلّم هذا الموضوع"],
    ["more rows than students", "80\n\n60\n50", "أسطر"],
    ["the list's own numbers beside the grades", "1\t80\n\t\n2\t70", "أرقام متسلسلة"],
    ["the final's column too", "80\t70\t60\t71", "بلا عمود النهائي"]
  ])("pastes NOTHING when it does not fit: %s", (_what, text, why) => {
    const r = applyPaste(C, text, at(), {});
    expect(r.drafts).toBeNull();
    expect(r.problems.join()).toContain(why);
    expect([r.cells, r.replaced]).toEqual([0, 0]);
  });
  it("a stored grade is replaced and counted; the same value is nothing to save and takes the typed one out", () => {
    const s = student("a", "أحمد تجريبي", ["history"], { "history.ext1": graded(80), "history.ext2": graded(70) });
    const r = applyPaste(C, "80\t75", at({ rows: [s], students: [s] }), { [k("a", "history.ext1")]: "9" });
    expect(r.drafts).toEqual({ [k("a", "history.ext2")]: "75" });
    expect([r.cells, r.replaced, r.unchanged]).toEqual([1, 1, 1]);
  });
  it("several attempts are not overwritten; a magen goes only where the questionnaire has one, and is a number", () => {
    const two = student("a", "أحمد تجريبي", ["history"], { "history.ext1": [...graded(80), { attemptId: "b", status: "graded", exam: 90 }] });
    expect(applyPaste(C, "85\n", at({ rows: [two], students: [two] }), {})).toMatchObject({ drafts: null, problems: [expect.stringContaining("أكثر من محاولة")] });
    const cs = { subjectId: "cs5", rows: [B], students: [B], studentId: "b", open: () => true };
    expect(applyPaste(C, "85\n", at({ ...cs, column: 2, field: "magen" }), {}).drafts).toEqual({ [k("b", "cs.ext5", "magen")]: "85" });
    expect(applyPaste(C, "غائب\n", at({ ...cs, column: 2, field: "magen" }), {})).toMatchObject({ drafts: null, problems: [expect.stringContaining("ليست علامة 0–100")] });
    expect(applyPaste(C, "85\n", at({ field: "magen" }), {}).problems.join()).toContain("لا مجين");
  });
  it("a magen beside its grade is not taken for the next questionnaire's grade: column by column, or with the headings", () => {
    // synthetic: history with a magen on its first questionnaire
    const M = compileRuleSet({ ...SEED_RULE_SET, questionnaires: SEED_RULE_SET.questionnaires.map(q => (q.key === "history.ext1" ? { ...q, magen: SEED_RULE_SET.questionnaires.find(x => x.key === "cs.ext5")!.magen } : q)) });
    expect(applyPaste(M, "80\t95", at(), {})).toMatchObject({ drafts: null, problems: [expect.stringContaining("لها مجين")] });
    expect(applyPaste(M, "أحمد تجريبي\t80\t95", at(), {}).drafts).toBeNull();
    expect(applyPaste(M, "80\t95", at({ column: 1 }), {}).cells).toBe(2);
    expect(applyPaste(M, "الاسم\tخارجي 1\tخارجي 2\nأحمد تجريبي\t80\t95", at(), {}).cells).toBe(2);
  });
  it("a status word over a stored magen says the magen goes; a magen beside a stored «غائب» is not pasted", () => {
    const s = (status: string, magen: number | null) => student("b", "بدر تجريبي", ["cs5"], { "cs.ext5": [{ attemptId: "a", status, exam: null, magen }] });
    const cs = (x: BagrutStudent) => at({ subjectId: "cs5", rows: [x], students: [x], studentId: "b", column: 2, open: () => true });
    expect(applyPaste(C, "غائب\n", cs(s("not_taken", 85)), {})).toMatchObject({ cells: 1, magens: [expect.stringContaining("مجين 85")] });
    expect(applyPaste(C, "70\n", cs(s("not_taken", 85)), {}).magens).toEqual([]);
    expect(applyPaste(C, "85\n", { ...cs(s("absent", null)), field: "magen" }, {})).toMatchObject({ drafts: null, problems: [expect.stringContaining("بجانب كلمة حالة")] });
  });
  it("the same meaning as what is stored is nothing to save: an appeal's grade, another word of the status", () => {
    const s = student("a", "أحمد تجريبي", ["history"], { "history.ext1": [{ attemptId: "a", status: "appeal", exam: 80 }], "history.ext2": [{ attemptId: "a", status: "blocked", exam: null }] });
    for (const word of ["חסם", "محجوب"]) expect(applyPaste(C, "80\t" + word, at({ rows: [s], students: [s] }), {})).toMatchObject({ drafts: {}, cells: 0, unchanged: 2, replaced: 0 });
  });
  it("while a filter hides students, rows are not followed one under another; one value and names are", () => {
    expect(applyPaste(C, "80\n\n70", at({ filtered: true }), {}).problems.join()).toContain("الناقص فقط");
    expect(applyPaste(C, "80\n", at({ filtered: true }), {}).cells).toBe(1);
    expect(applyPaste(C, "أحمد تجريبي\t80\nدينا تجريبي\t70", at({ filtered: true }), {}).cells).toBe(2);
  });
  it("while students who do not learn the subject are not shown, a column with gaps is not followed; one without is", () => {
    const omar = student("o", "عمر تجريبي"), shown = { rows: [A, D, omar], students: [...CLASS, omar], partial: true };
    expect(applyPaste(C, "80\n\n70\n\n", at(shown), {})).toMatchObject({ drafts: null, problems: [expect.stringContaining("أسطر فارغة")] });
    expect(applyPaste(C, "80\n70\n60\n", at(shown), {})).toMatchObject({ cells: 3, partial: true });
    expect(applyPaste(C, "80\n", at(shown), {}).partial).toBe(false);
    expect(applyPaste(C, "أحمد تجريبي\t80\n\t\nعمر تجريبي\t70", at(shown), {}).drafts).toEqual({ [k("a", "history.ext1")]: "80", [k("o", "history.ext1")]: "70" });
  });
  it("the report names every column filled, whoever its first value is; an invalid magen typed before is named for what it is", () => {
    expect(applyPaste(C, "80\t\n\t\n60\t70", at(), {}).sample.map(x => [x.student, x.value])).toEqual([[A.displayName, "80"], [D.displayName, "70"]]);
    const t = at({ subjectId: "cs5", rows: [B], students: [B], studentId: "b", column: 2, open: () => true });
    expect(applyPaste(C, "80\n", t, { [k("b", "cs.ext5", "magen")]: "abc" }).problems.join()).toContain("صحّحها أولًا");
  });
  it("a final of a lower level is computed, never pasted over", () => {
    const X = compileRuleSet({ ...SEED_RULE_SET, subjects: [...SEED_RULE_SET.subjects, { subjectId: "csb", labels: { he: "בנוי" }, units: 5, components: [{ fromSubject: "cs", weightPermille: 600 }, { questionnaire: "cs.ext5", weightPermille: 400 }] }] });
    const t = at({ subjectId: "csb", open: () => true });
    expect(applyPaste(X, "80\t70\t76\t60", t, {}).problems.join()).toContain("يُحسب ولا يُكتب");
    expect(Object.keys(applyPaste(X, "\tcs.ext\tcs.alt\t\tcs.ext5\nأحمد تجريبي\t80\t70\t\t60", t, {}).drafts || {})).toEqual([k("a", "cs.ext"), k("a", "cs.alt"), k("a", "cs.ext5")]);
  });
  it("nothing or too much in the clipboard says so", () => {
    expect(applyPaste(C, "\n\n", at(), {}).problems).toEqual(["لا قيمة في المنسوخ"]);
    expect(applyPaste(C, "8".repeat(200_001), at(), {}).problems).toEqual(["المنسوخ أكبر من جدول صف واحد"]);
  });
});

describe("BGR48 a paste by the students' names", () => {
  it("each grade goes to its student whatever the order; who is not found is left out alone and listed", () => {
    const text = "الاسم\tخارجي 1\nدينا تجريبي\t90\nاحمد تجريبي\t80\nغريب\t70\nبدر تجريبي\t60\n";
    const r = applyPaste(C, text, at({ rows: [A], studentId: "a" }), {});               // «دينا» is not on the screen (a filter): still hers
    expect(r.drafts).toEqual({ [k("a", "history.ext1")]: "80", [k("d", "history.ext1")]: "90" });
    expect(r.byName).toBe(true);
    expect(r.skipped).toEqual([expect.stringContaining("غريب"), expect.stringContaining("لا يتعلّم")]);
  });
  it("headings are read: by name, number or short word; one that is not its column, or is missing over values, stops the paste", () => {
    const go = (heads: string) => applyPaste(C, heads + "\nأحمد تجريبي\t90\t50", at({ column: 1 }), {});
    const alt = C.rules.questionnaires.find(q => q.key === "history.alt")!;
    for (const h of ["الاسم\tخارجي 2\tبديل", "\tخارجي 2\t" + alt.codes[0], "الاسم\thistory.ext2\t" + alt.labels.he]) expect(go(h).cells).toBe(2);
    expect(go("الاسم\tبديل\tخارجي 2").problems).toHaveLength(2);
    expect(go("الاسم\tخارجي 2\t").problems.join()).toContain("فارغ");
    expect(go("الاسم\tالمجموع\tبديل").drafts).toBeNull();
    // a line under the students (an average) is no heading: it is left out
    expect(applyPaste(C, "أحمد تجريبي\t90\nالمعدل\t85.5", at(), {})).toMatchObject({ cells: 1, skipped: [expect.stringContaining("المعدل")] });
    // a second table under the first, its columns in another order: refused; in the same order: read on
    const two = (heads: string) => applyPaste(C, "الاسم\tخارجي 1\tخارجي 2\nأحمد تجريبي\t90\t50\nالاسم\t" + heads + "\nدينا تجريبي\t70\t60", at(), {});
    expect(two("خارجي 2\tخارجي 1")).toMatchObject({ drafts: null, problems: [expect.stringContaining("جدول ثانٍ")] });
    expect(two("خارجي 1\tخارجي 2").cells).toBe(4);
  });
  it("a name of two students, or a name written twice, gets nothing", () => {
    const twin = student("a2", "أحمد تجريبي");
    expect(applyPaste(C, "أحمد تجريبي\t80\nدينا تجريبي\t70", at({ students: [...CLASS, twin] }), {})).toMatchObject({ drafts: { [k("d", "history.ext1")]: "70" }, skipped: [expect.stringContaining("أكثر من طالب")] });
    const r = applyPaste(C, "أحمد تجريبي\t80\nاحمد تجريبي\t85\nدينا تجريبي\t70\n\t60", at(), {});
    expect(r.drafts).toEqual({ [k("d", "history.ext1")]: "70" });
    expect(r.skipped).toEqual([expect.stringContaining("أكثر من مرة"), expect.stringContaining("أكثر من مرة"), "السطر 4: علامات بلا اسم"]);
  });
  it("names of another class never fall back to the order of the rows; a value that is not a grade stops the whole paste", () => {
    expect(applyPaste(C, "غريب\t80\nبعيد\t70", at(), {})).toMatchObject({ drafts: null, byName: true });
    expect(applyPaste(C, "أحمد تجريبي\t80\nدينا تجريبي\tممتاز", at(), {}).drafts).toBeNull();
  });
});

describe("BGR48 what is missing, and the order", () => {
  const full = student("f", "ي", ["history"], { "history.ext1": graded(90), "history.ext2": graded(90), "history.alt": graded(90) }, "eligible");
  const low = student("l", "ب", ["history"], { "history.ext1": graded(60), "history.ext2": graded(60), "history.alt": graded(60) }, "missing");
  const part = student("p", "أ", ["history"], { "history.ext1": [{ attemptId: "a", status: "absent", exam: null }] }, "at_risk");
  const none = student("n", "ت");
  const all = [low, none, full, part], ids = (x: BagrutStudent[]) => x.map(s => s.userId).join("");
  it("an empty cell is missing; a status word is not; a subject he does not learn is not", () => {
    expect([full, part, none].map(s => missingCells(C, s, ["history", "cs5"]))).toEqual([0, 2, 3]);
  });
  it("by list, name, status, missing and final; without a final, last both ways", () => {
    expect(ids(sortStudents(C, all, "list", ["history"]))).toBe("lnfp");
    expect(ids(sortStudents(C, all, "name", ["history"]))).toBe("plnf");
    expect(ids(sortStudents(C, all, "status", ["history"]))).toBe("fpln");
    expect(ids(sortStudents(C, all, "missing", ["history"]))).toBe("nplf");
    expect(ids(sortStudents(C, all, "low", ["history"]))).toBe("lfnp");
    expect(ids(sortStudents(C, all, "high", ["history"]))).toBe("flnp");
    expect(ids(sortStudents(C, all, "low", ["history", "cs5"]))).toBe("lnfp");      // the finals of two subjects are no order
    expect(ids(all)).toBe("lnfp");
  });
});

describe("BGR48 undo", () => {
  it("back and forward; typing in one cell is one step; a new change ends the way forward", () => {
    const d0 = {}, d1 = { a: "8" }, d2 = { a: "80" }, d3 = { a: "80", b: "7" };
    let s = stepTo(stepTo(stepTo(NO_STEPS, d0, d1), d1, d2, true), d2, d3);
    s = undoStep(s, d3)!; expect(s.at).toBe(d2);
    s = undoStep(s, d2)!; expect(s.at).toBe(d0);
    expect(undoStep(s, d0)).toBeNull();
    s = redoStep(s, d0)!; expect(s.at).toBe(d2);
    s = redoStep(s, d2)!; expect(s.at).toBe(d3);
    expect(redoStep(s, d3)).toBeNull();
    const other = { c: "1" };
    expect(redoStep(stepTo(undoStep(s, d3)!, d2, other), other)).toBeNull();
    const back = {};                                                                        // typed, then typed back: no step
    expect(undoStep(stepTo(stepTo(NO_STEPS, d0, d1), d1, back, true), back)).toBeNull();
  });
  it("drafts the steps do not lead to (cells saved meanwhile) have nothing to undo", () => {
    const d1 = { a: "8" }, s = stepTo(NO_STEPS, {}, d1);
    expect([undoStep(s, {}), redoStep(s, {})]).toEqual([null, null]);
    expect(stepTo(s, { z: "1" }, { z: "2" }).past).toEqual([{ z: "1" }]);
  });
});

it("BGR48 ← and → leave a cell from its edge, never from inside what is written", () => {
  expect([arrowLeaves("ArrowLeft", "", 0, 0), arrowLeaves("ArrowRight", "80", 0, 2)]).toEqual([true, true]);
  expect([0, 1, 2].map(i => arrowLeaves("ArrowLeft", "80", i, i))).toEqual([true, false, false]);
  expect([0, 1, 2].map(i => arrowLeaves("ArrowRight", "80", i, i))).toEqual([false, false, true]);
  expect([0, 4].map(i => arrowLeaves("ArrowLeft", "غائب", i, i))).toEqual([false, true]);
  expect(arrowLeaves("ArrowLeft", "80", 0, 1)).toBe(false);
});

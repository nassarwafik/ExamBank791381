// BGR51 — «بجروتي+»: the scenarios of «ماذا لو؟» (src/bagrutScreens/bagrutScenarios.ts; design record §66). Pure tests, synthetic records only.
import { describe, it, expect } from "vitest";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutAttempt, BagrutRecord } from "./bagrutApi";
import { EMPTY_SCENARIO, compareScenarios, planChangeTexts, paperName, routeExamText, routeOf, routeTitle, scenarioPlan, scenariosPrint, withRoute, type Scenario } from "./bagrutScenarios";
import { questionnairesOf } from "./bagrutView";
import { MAX_ASSUMPTIONS } from "./bagrutWhatIf";

const C = compileRuleSet(SEED_RULE_SET);
const SUBJECTS = ["history", "civics", "heritage", "hebrew", "english3", "math4", "arabic3", "ict", "physicalEducation"];
const at = (exam: number, over: Partial<BagrutAttempt> = {}): BagrutAttempt => ({ attemptId: "a", status: "graded", exam, magen: null, sessionId: null, ...over });
const record = (over: Record<string, BagrutAttempt[]> = {}, drop: string[] = []): BagrutRecord => {
  const grades = Object.fromEntries(SUBJECTS.flatMap(id => questionnairesOf(C, id)).filter(k => !drop.includes(k)).map(k => [k, [at(80)]]));
  return { rev: 1, plan: { trackId: "main", subjects: SUBJECTS, schoolItemsDone: ["socialInvolvement"] }, grades: { ...grades, ...over }, estimate: "slim", staffNote: "ملاحظة سرية" };
};
const math3 = (r: BagrutRecord) => scenarioPlan(C, r.plan, { ...r.plan, subjects: r.plan.subjects.map(id => (id === "math4" ? "math3" : id)) });
const cells = (t: ReturnType<typeof compareScenarios>, key: string) => t.rows.find(x => x.key === key)?.cells;

describe("BGR51 scenarios", () => {
  it("another plan is the scenario's alone; the student's own plan is no other plan", () => {
    const r = record(), before = JSON.stringify(r), plan = math3(r)!;
    expect([plan.subjects.includes("math3"), plan.subjects.includes("math4"), plan.schoolItemsDone]).toEqual([true, false, ["socialInvolvement"]]);
    expect(planChangeTexts(C, r.plan, { assumptions: [], plan })).toEqual([expect.stringMatching(/^يضيف «.*3/), expect.stringMatching(/^يترك «.*4/)]);
    expect(scenarioPlan(C, r.plan, { ...r.plan, subjects: [...r.plan.subjects].reverse() })).toBeNull();
    expect(planChangeTexts(C, r.plan, { assumptions: [], plan: scenarioPlan(C, r.plan, { ...r.plan, trackId: null }) })).toEqual(["المسار: بلا مسار"]);
    expect(JSON.stringify(r)).toBe(before);
  });

  it("the comparison: what is on record first, then each scenario with its own grades and its own plan", () => {
    const r = record({}, ["math.35481", "history.ext2"]);
    const a: Scenario = { assumptions: [{ questionnaire: "history.ext2", exam: 90 }], plan: null };
    const b: Scenario = { assumptions: a.assumptions, plan: math3(r) };
    const t = compareScenarios(C, r, [a, b]);
    expect(t.columns).toEqual(["الآن", "سيناريو أ", "سيناريو ب"]);
    expect(cells(t, "s:history")).toEqual(["لم يكتمل", "84 · ناجح", "84 · ناجح"]);                  // 0.35 × 80 + 0.35 × 90 + 0.3 × 80 = 83.5
    expect(cells(t, "s:math4")).toEqual(["لم يكتمل", "لم يكتمل", "ليست في الخطة"]);
    expect(cells(t, "s:math3")).toEqual(["ليست في الخطة", "ليست في الخطة", "لم يكتمل"]);
    expect(cells(t, "route")).toEqual(["2", "1", "3"]);                                              // math at 3 units: three exams he never sat
    expect(cells(t, "units")).toEqual(["18", "20", "20"]);
    expect(t.rows.find(x => x.key === "s:civics")?.changed).toBe(false);
  });

  it("the route's grades tried as assumptions complete the certificate; with a missing school grade too; too many are refused", () => {
    const r = record({ "ict.alt": [at(55)] }, ["ict.ext", "history.ext2"]);
    const s: Scenario = { assumptions: [{ questionnaire: "history.ext2", exam: 10 }], plan: null };
    const route = routeOf(C, r, s), next = withRoute(s, route)!;
    expect(route.exams.map(e => e.questionnaire)).toEqual(["ict.ext"]);                             // history passes with the 10 he assumed
    expect(next.assumptions).toEqual([{ questionnaire: "history.ext2", exam: 10 }, { questionnaire: "ict.ext", exam: 55, magen: 55 }]);
    expect(compareScenarios(C, r, [next]).rows[0].cells).toEqual(["ينقصه", "مستحق"]);
    expect(withRoute(next, { ...route, exams: [{ ...route.exams[0], grade: 70 }] })!.assumptions.filter(a => a.questionnaire === "ict.ext").map(a => a.exam)).toEqual([70]);
    const full: Scenario = { assumptions: Array.from({ length: MAX_ASSUMPTIONS }, (_, i) => ({ questionnaire: "x" + i, exam: 60 })), plan: null };
    expect(withRoute(full, route)).toBeNull();
  });

  it("two questionnaires of one name are told apart by their numbers", () => {
    expect(paperName(C, "math.35381")).toBe(paperName(C, "math.35382").replace("35382", "35381"));
    expect(paperName(C, "math.35382")).toContain("35382");
    expect(paperName(C, "history.ext1")).toBe("היסטוריה (הערכה חיצונית) 1");
  });

  it("the words of an exam: the first time, again, any grade, blocked; and the title says when a shorter route was not ruled out", () => {
    const e = { questionnaire: "history.ext1", grade: 63, retake: false, now: null, missingReason: null, wholeQuestionnaire: false };
    expect(routeExamText(e)).toBe("63 على الأقل");
    expect(routeExamText({ ...e, retake: true, now: 40500 })).toBe("إعادة (المحتسبة الآن 40.5): 63 على الأقل");
    expect(routeExamText({ ...e, grade: 0 })).toBe("أي علامة تكفي، لكن يلزم أن يتقدّم إليه");
    expect(routeExamText({ ...e, wholeQuestionnaire: true, missingReason: "blocked" })).toMatch(/المجين لم يُسجَّل.*محجوبة/);
    expect(routeExamText({ ...e, missingReason: "suspected" })).toContain("اشتباه");
    const r = { kind: "exams", exams: [e], remaining: [], shortest: true } as const;
    expect([routeTitle({ ...r, exams: [e] }), routeTitle({ ...r, exams: [e], shortest: false })]).toEqual(["أقل عدد امتحانات يلزمه: 1", "امتحانات تكفيه (قد يوجد عدد أقل): 1"]);
  });

  it("the printed sheet says it is unofficial, holds each scenario, and never the estimate or the staff note", () => {
    const r = record({}, ["history.ext2"]);
    const p = scenariosPrint(C, r, [{ assumptions: [{ questionnaire: "history.ext2", exam: 90 }], plan: math3(r) }, EMPTY_SCENARIO], "طالب تجريبي 101", "2026-12-24");
    expect([p.title, p.subtitle]).toEqual(["محاكاة البجروت — طالب تجريبي 101", expect.stringContaining("غير رسمية")]);
    expect(p.sections!.map(s => s.title)).toEqual(["المقارنة", "سيناريو أ", "سيناريو ب"]);
    expect(p.sections![1].rows.map(x => x[0])).toEqual(expect.arrayContaining(["الخطة", "علامة مفترضة", "أقصر طريق", "امتحان"]));
    expect(JSON.stringify(p)).not.toMatch(/ملاحظة سرية|فرصة ضعيفة|slim/);
  });
});

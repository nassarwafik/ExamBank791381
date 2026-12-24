// BGR51 — «بجروتي+»: the scenarios of «ماذا لو؟» (docs/enterprise-bagrut-bgr-plan.md §66): up to three sets of assumed grades, each with the
// student's own plan or another one, side by side with what is on record, and the sheet printed for the talk with the student. Pure:
// every status, unit and final is the engine's (./bagrutWhatIf.ts, ./bagrutShortestRoute.ts); nothing is stored and nothing is sent.
import { certificateStatus, type CertificateResult, type CompiledRules } from "../bagrut/engine";
import type { PrintReport, PrintSection } from "../reports/printReport";
import type { BagrutRecord } from "./bagrutApi";
import { shortestRoute, type Route, type RouteExam } from "./bagrutShortestRoute";
import { CERTIFICATE_LABEL, STANDING_LABEL, labelOf, questionnaireCode, questionnaireName, reasonText, subjectName } from "./bagrutText";
import { MAX_ASSUMPTIONS, assumedGrades, type Assumption } from "./bagrutWhatIf";
import { milliText } from "./bagrutView";

export type Plan = BagrutRecord["plan"];
/** `plan` null: the student's own. */
export type Scenario = { assumptions: Assumption[]; plan: Plan | null };
export const EMPTY_SCENARIO: Scenario = { assumptions: [], plan: null };
export const MAX_SCENARIOS = 3;
export const scenarioName = (i: number): string => "سيناريو " + ["أ", "ب", "ج"][i];
export const isEmpty = (s: Scenario): boolean => s.assumptions.length === 0 && s.plan === null;

/** A plan for the scenario, in the rule set's order; the student's own plan is «no other plan». */
export function scenarioPlan(c: CompiledRules, own: Plan, next: Plan): Plan | null {
  const taken = new Set(next.subjects), order = c.rules.subjects.map(s => s.subjectId);
  const subjects = [...order.filter(id => taken.has(id)), ...next.subjects.filter(id => !c.subject.has(id))];
  const same = next.trackId === own.trackId && subjects.length === new Set(own.subjects).size && subjects.every(id => own.subjects.includes(id));
  return same ? null : { ...own, trackId: next.trackId, subjects };
}

/** What a scenario's plan changes, in words. */
export function planChangeTexts(c: CompiledRules, own: Plan, s: Scenario): string[] {
  if (!s.plan) return [];
  const plan = s.plan, names = (ids: readonly string[]) => ids.map(id => "«" + subjectName(c, id) + "»").join("، ");
  const added = plan.subjects.filter(id => !own.subjects.includes(id)), removed = own.subjects.filter(id => !plan.subjects.includes(id));
  return [
    ...(plan.trackId !== own.trackId ? ["المسار: " + (plan.trackId ? "«" + labelOf(c.track.get(plan.trackId)?.labels, plan.trackId) + "»" : "بلا مسار")] : []),
    ...(added.length ? ["يضيف " + names(added)] : []),
    ...(removed.length ? ["يترك " + names(removed)] : [])
  ];
}

export const routeOf = (c: CompiledRules, record: BagrutRecord, s: Scenario): Route => shortestRoute(c, s.plan ?? record.plan, assumedGrades(c, record, s.assumptions).grades);

/** A questionnaire with its number: two of one subject may carry the same name (35381, 35382). */
export const paperName = (c: CompiledRules, key: string): string => [questionnaireName(c, key), questionnaireCode(c, key)].filter(Boolean).join(" ");

/** One exam of a route, in words, after its name. */
export function routeExamText(e: RouteExam): string {
  const ask = e.grade === 0 ? "أي علامة تكفي، لكن يلزم أن يتقدّم إليه" : e.grade + " على الأقل";
  return (e.retake && e.now !== null ? "إعادة (المحتسبة الآن " + milliText(e.now) + "): " : "") + ask
    + (e.wholeQuestionnaire ? ". علامة الاستمارة كلها، لأن المجين لم يُسجَّل" : "")
    + (e.missingReason === "blocked" ? ". الاستمارة محجوبة (חסם): يُعالَج ذلك أولًا" : e.missingReason === "suspected" ? ". فيها اشتباه (חשד): يُعالَج ذلك أولًا" : "");
}
export function routeTitle(r: Route): string {
  if (r.kind === "done") return "لا ينقصه شيء للشهادة.";
  if (r.kind === "stuck") return "لا امتحان يقرّبه من الشهادة الآن. ما ينقصه:";
  return (r.shortest ? "أقل عدد امتحانات يلزمه: " : "امتحانات تكفيه (قد يوجد عدد أقل): ") + r.exams.length;
}

/** The route's grades as assumptions of the scenario (replacing what it assumed for the same questionnaire); null when they are too many. */
export function withRoute(s: Scenario, r: Route): Scenario | null {
  const keys = new Set(r.exams.map(e => e.questionnaire));
  const assumptions = [...s.assumptions.filter(a => !keys.has(a.questionnaire)), ...r.exams.map((e): Assumption => ({ questionnaire: e.questionnaire, exam: e.grade, ...(e.wholeQuestionnaire ? { magen: e.grade } : {}) }))];
  return assumptions.length > MAX_ASSUMPTIONS ? null : { ...s, assumptions };
}

/** What is on record and every scenario, side by side: a first cell naming the row, then one cell for each. */
export type Comparison = { columns: string[]; rows: { key: string; head: string; cells: string[]; changed: boolean }[] };
export function compareScenarios(c: CompiledRules, record: BagrutRecord, scenarios: readonly Scenario[]): Comparison {
  const results: CertificateResult[] = [certificateStatus(c, record.plan, record.grades), ...scenarios.map(s => certificateStatus(c, s.plan ?? record.plan, assumedGrades(c, record, s.assumptions).grades))];
  const routes = [routeOf(c, record, EMPTY_SCENARIO), ...scenarios.map(s => routeOf(c, record, s))];
  const row = (key: string, head: string, cells: string[]) => ({ key, head, cells, changed: cells.some(x => x !== cells[0]) });
  const taken = new Set(results.flatMap(r => r.subjects.map(s => s.subjectId)));
  return {
    columns: ["الآن", ...scenarios.map((_, i) => scenarioName(i))],
    rows: [
      row("status", "حالة الشهادة", results.map(r => CERTIFICATE_LABEL[r.status])),
      row("units", "الوحدات (المطلوب " + c.rules.eligibility.minUnits + ")", results.map(r => String(r.units.earned))),
      row("five", "مواد 5 وحدات (المطلوب " + c.rules.eligibility.minFiveUnitSubjects + ")", results.map(r => String(r.fiveUnitSubjects.earned))),
      row("route", "امتحانات باقية في أقصر طريق", routes.map(r => (r.kind === "stuck" ? "لا يكفي امتحان" : r.exams.length + (r.remaining.length ? " وأمور أخرى" : "")))),
      ...c.rules.subjects.filter(s => taken.has(s.subjectId)).map(s => row("s:" + s.subjectId, subjectName(c, s.subjectId), results.map(r => {
        const mine = r.subjects.find(x => x.subjectId === s.subjectId);
        return !mine ? "ليست في الخطة" : mine.result.final !== null ? mine.result.final + " · " + STANDING_LABEL[mine.standing] : STANDING_LABEL[mine.standing];
      })))
    ]
  };
}

/** The sheet for the talk with the student: said to be unofficial, without an identity number, an estimate or a staff note. */
export function scenariosPrint(c: CompiledRules, record: BagrutRecord, scenarios: readonly Scenario[], studentName: string, generatedAt: string): PrintReport {
  const table = compareScenarios(c, record, scenarios);
  const sections: PrintSection[] = [{ title: "المقارنة", columns: ["", ...table.columns], rows: table.rows.map(r => [r.head, ...r.cells]) }];
  scenarios.forEach((s, i) => {
    const plan = s.plan ?? record.plan, route = routeOf(c, record, s), refused = assumedGrades(c, record, s.assumptions).refused;
    const lines = [
      ...planChangeTexts(c, record.plan, s).map(x => ["الخطة", x]),
      ...s.assumptions.map(a => ["علامة مفترضة", paperName(c, a.questionnaire) + ": " + a.exam + (typeof a.magen === "number" ? " (المجين " + a.magen + ")" : "") + (refused.includes(a.questionnaire) ? " — لم تُحسب" : "")]),
      ["أقصر طريق", routeTitle(route)],
      ...route.exams.map(e => ["امتحان", paperName(c, e.questionnaire) + ": " + routeExamText(e)]),
      ...route.remaining.map(r => [route.exams.length ? "ويبقى" : "ينقصه", reasonText(c, r, plan.trackId)])
    ];
    sections.push({ title: scenarioName(i), columns: ["البند", "التفصيل"], rows: lines });
  });
  return {
    title: "محاكاة البجروت — " + studentName, subtitle: "ورقة غير رسمية للنقاش مع الطالب: حساب افتراضي بقواعد الطبقة، ليست علامات مسجَّلة ولا وعدًا بالشهادة.",
    meta: [], columns: [], rows: [], generatedAt, sections
  };
}

// BGR51 — «بجروتي+»: the scenarios of «ماذا لو؟» (docs/enterprise-bagrut-bgr-plan.md §66): up to three sets of assumed grades, each with the
// student's own plan or another one, side by side with what is on record, and the sheet printed for the talk with the student. Pure:
// every status, unit and final is the engine's (./bagrutWhatIf.ts, ./bagrutShortestRoute.ts); nothing is stored and nothing is sent.
import { certificateStatus, readQuestionnaire, type CertificateResult, type CompiledRules } from "../bagrut/engine";
import type { PrintReport, PrintSection } from "../reports/printReport";
import type { BagrutRecord } from "./bagrutApi";
import { shortestRoute, type Route, type RouteExam } from "./bagrutShortestRoute";
import { CERTIFICATE_LABEL, STANDING_LABEL, labelOf, questionnaireCode, questionnaireName, reasonText, subjectName } from "./bagrutText";
import { MAX_ASSUMPTIONS, assumedGrades, whatIfChoices, type Assumption } from "./bagrutWhatIf";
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

/** The scenarios over the record as it is NOW: a school requirement recorded meanwhile counts in them, and a plan that became the student's own is no other plan. */
export const upToDate = (c: CompiledRules, record: BagrutRecord, scenarios: readonly Scenario[]): Scenario[] =>
  scenarios.map(s => (s.plan ? { ...s, plan: scenarioPlan(c, record.plan, { ...record.plan, trackId: s.plan.trackId, subjects: s.plan.subjects }) } : s));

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

/** The route of a scenario, from its plan and its assumed grades. What was sat, with which grade, is the RECORD's: an assumed grade is said to be one. */
export type ScenarioExam = RouteExam & { assumed: number | null };
export type ScenarioRoute = Omit<Route, "exams"> & { exams: ScenarioExam[] };
export function routeOf(c: CompiledRules, record: BagrutRecord, s: Scenario): ScenarioRoute {
  const route = shortestRoute(c, s.plan ?? record.plan, assumedGrades(c, record, s.assumptions).grades);
  return { ...route, exams: route.exams.map(e => {
    const real = readQuestionnaire(c, e.questionnaire, record.grades), replaced = s.assumptions.find(a => a.questionnaire === e.questionnaire);
    return { ...e, retake: real.state === "counted", now: real.gradeMilli, missingReason: real.missingReason, assumed: replaced ? replaced.exam : null };
  }) };
}

/** A questionnaire with its number: two of one subject may carry the same name (35381, 35382). */
export const paperName = (c: CompiledRules, key: string): string => {
  const name = questionnaireName(c, key), code = questionnaireCode(c, key);
  return code && !name.includes(code) ? name + " " + code : name;
};

/** One exam of a route, in words, after its name. */
export function routeExamText(e: ScenarioExam): string {
  const ask = e.grade === 0 ? "أي علامة تكفي، لكن يلزم أن يتقدّم إليه" : e.grade + " على الأقل";
  return (e.retake && e.now !== null ? "إعادة (المحتسبة الآن " + milliText(e.now) + "): " : "") + ask
    + (e.magen !== null && e.grade > 0 ? " في الامتحان وحده، مع مجين " + e.magen : "") + (e.assumed !== null ? ". بدل العلامة المفترضة " + e.assumed : "")
    + (e.wholeQuestionnaire ? ". علامة الاستمارة كلها، لأن المجين لم يُسجَّل" : "")
    + (e.missingReason === "blocked" ? ". الاستمارة محجوبة (חסם): يُعالَج ذلك أولًا" : e.missingReason === "suspected" ? ". فيها اشتباه (חשד): يُعالَج ذلك أولًا" : "");
}
const PLAN_OPEN = new Set(["trackNotChosen", "trackUnknown", "slotNotChosen", "subjectUnknown"]);
export function routeTitle(r: Pick<Route, "kind" | "shortest" | "remaining"> & { exams: readonly unknown[] }): string {
  if (r.kind === "done") return "لا ينقصه شيء للشهادة.";
  if (r.remaining.some(x => x.kind === "trackNotChosen" || x.kind === "trackUnknown") && !r.exams.length) return "بلا مسار لا تُعرف الامتحانات اللازمة. ما ينقصه الآن:";
  if (r.kind === "stuck") return "ما ينقصه الآن ليس امتحانًا:";
  return (r.shortest ? "أقل عدد امتحانات يلزمه: " : "امتحانات تكفيه (قد يوجد عدد أقل): ") + r.exams.length + (r.remaining.some(x => PLAN_OPEN.has(x.kind)) ? "، وقد يلزم غيرها بعد إكمال خطته" : "");
}
/** What the route is not, said on the screen and on the sheet. */
export const ROUTE_NOTE = "حساب بقواعد الطبقة وليس توصية: لا يعرف أي استمارة تسمح المدرسة بإعادتها، ولا مواعيد الامتحانات. العلامات متساوية في امتحانات المادة الواحدة: من يزيد في أحدها يكفيه أقل في غيره.";

/** The route's grades as assumptions of the scenario (replacing what it assumed for the same questionnaire); null when they are too many. */
export function withRoute(s: Scenario, r: ScenarioRoute): Scenario | null {
  const keys = new Set(r.exams.map(e => e.questionnaire));
  // a school grade the scenario assumed stays with the exam
  const magenOf = (e: ScenarioExam) => (e.wholeQuestionnaire ? e.grade : s.assumptions.find(a => a.questionnaire === e.questionnaire)?.magen ?? null);
  const assumptions = [...s.assumptions.filter(a => !keys.has(a.questionnaire)), ...r.exams.map((e): Assumption => ({ questionnaire: e.questionnaire, exam: e.grade, ...(magenOf(e) !== null ? { magen: magenOf(e) } : {}) }))];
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
      row("route", "امتحانات باقية في أقصر طريق", routes.map(r => r.exams.length + (r.remaining.length ? " وأمور أخرى" : ""))),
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
    const choices = new Set(whatIfChoices(c, { ...record, plan }).map(x => x.questionnaire));
    // the questionnaire has a cell of its own: beside a Latin letter in its name, a number of the sentence would change places
    const lines = [
      ...planChangeTexts(c, record.plan, s).map(x => ["الخطة", "", x]),
      ...s.assumptions.map(a => ["علامة مفترضة", paperName(c, a.questionnaire), a.exam + (typeof a.magen === "number" ? " (المجين " + a.magen + ")" : "") + (refused.includes(a.questionnaire) ? " — لم تُحسب" : !choices.has(a.questionnaire) ? " — ليست في مواد السيناريو، فلا أثر لها" : "")]),
      ["أقصر طريق", "", routeTitle(route)],
      ...route.exams.map(e => ["امتحان", paperName(c, e.questionnaire), routeExamText(e)]),
      ...route.remaining.map(r => [route.exams.length ? "ويبقى" : "ينقصه", "", reasonText(c, r, plan.trackId)])
    ];
    sections.push({ title: scenarioName(i) + " — حساب غير رسمي", columns: ["البند", "الاستمارة", "التفصيل"], rows: lines });
  });
  return {
    title: "محاكاة البجروت — " + studentName, subtitle: "ورقة غير رسمية للنقاش مع الطالب: حساب افتراضي بقواعد الطبقة، ليست علامات مسجَّلة ولا وعدًا بالشهادة.",
    meta: [["عن أقصر طريق", ROUTE_NOTE]], columns: [], rows: [], generatedAt, sections
  };
}

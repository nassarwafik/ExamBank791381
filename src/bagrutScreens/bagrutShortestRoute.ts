// BGR51 — «بجروتي+»: «أقصر طريق إلى الشهادة» (docs/enterprise-bagrut-bgr-plan.md §66; owner decision 2026-12-24: the FEWEST exams, then the
// lower grades). Which exams a student still has to sit, first time or again, and the lowest grade that is enough in each.
//
// Nothing here is a rule of its own: whether a subject is passed, how many units count and what is still missing is always the engine's
// answer with the grades assumed (src/bagrut/engine), and the route found is checked by the engine as a whole before it is shown.
// Pure: computed on the teacher's device, nothing stored, nothing sent.
//
// What no exam can solve — a track or a subject not chosen, a school requirement, an exemption, an unreadable record, units the plan cannot
// reach — is never hidden and never guessed: it is what `remaining` says.
import { assumedGrades, certificateStatus, isGrade, readQuestionnaire, recordedMagen, subjectResult, type CertificateReason, type CertificateResult, type CompiledRules, type MissingReason, type StudentGrades, type StudentPlan } from "../bagrut/engine";
import { questionnairesOf } from "./bagrutView";

/** One exam of the route. `grade` 0: any grade is enough, but the exam must be sat. `now`: the grade ×1000 that counts today (a retake).
 *  `magen`: the school grade the exam is combined with; none on record (`wholeQuestionnaire`): the grade is the whole questionnaire's. */
export type RouteExam = { questionnaire: string; grade: number; retake: boolean; now: number | null; missingReason: MissingReason | null; magen: number | null; wholeQuestionnaire: boolean };
export type Route = {
  /** done: nothing is missing. exams: the exams complete the certificate. partial: they do, but for `remaining`. stuck: no exam helps. */
  kind: "done" | "exams" | "partial" | "stuck";
  exams: RouteExam[];
  /** What is still missing after the exams. */
  remaining: readonly CertificateReason[];
  /** False when the search stopped at its bound: the route is right, but a shorter one was not ruled out. */
  shortest: boolean;
};

/** The grades with one more graded attempt. With no school grade on record, the assumed grade stands for the whole questionnaire. */
export function sitExam(c: CompiledRules, grades: StudentGrades, questionnaire: string, exam: number): StudentGrades {
  const alone = Boolean(c.questionnaire.get(questionnaire)?.magen) && recordedMagen(grades, questionnaire) === null;
  return assumedGrades(c, grades, [{ questionnaire, exam, ...(alone ? { magen: exam } : {}) }]).grades;
}
const sitAll = (c: CompiledRules, grades: StudentGrades, keys: Iterable<string>, exam: number): StudentGrades => { let g = grades; for (const key of keys) g = sitExam(c, g, key, exam); return g; };

/** The subsets of `size` items, in order. */
function* choose<T>(items: readonly T[], size: number, from = 0): Generator<T[]> {
  if (size === 0) { yield []; return; }
  for (let i = from; i <= items.length - size; i++) for (const rest of choose(items, size - 1, i + 1)) yield [items[i], ...rest];
}

/** `again`: the papers a retake could improve, when it takes a retake. `exact`: no way with fewer retakes was left untried. */
type Option = { subjectId: string; grade: number; exams: string[]; again: string[]; exact: boolean };
/** Every choice of up to so many retakes is tried in a subject. One that needs more takes the papers that add most, until it passes. */
const MAX_RETAKES = 4;

/** The fewest exams that pass one subject, and the lowest equal grade in them; null when no exam passes it. */
function subjectOption(c: CompiledRules, subjectId: string, grades: StudentGrades): Option | null {
  const now = subjectResult(c, subjectId, grades);
  if (now.state === "invalid" || now.state === "needsDecision") return null;
  const keys = [...new Set(questionnairesOf(c, subjectId))];
  const missing = keys.filter(k => readQuestionnaire(c, k, grades).state === "missing");
  const passes = (exams: readonly string[], x: number) => subjectResult(c, subjectId, sitAll(c, grades, exams, x)).passed === true;
  const improves = (key: string) => { const before = readQuestionnaire(c, key, grades), after = readQuestionnaire(c, key, sitExam(c, grades, key, 100)); return before.state === "counted" && (after.gradeMilli ?? 0) > (before.gradeMilli ?? 0); };
  const again = keys.filter(k => !missing.includes(k) && improves(k));
  const option = (retakes: readonly string[], exact: boolean): Option | null => {
    const exams = [...missing, ...retakes];
    const enough = (x: number) => passes(exams, x);
    if (!enough(100)) return null;
    // A higher grade never lowers a final, so the lowest one that is enough is found by halving.
    let low = 0, high = 100;
    while (low < high) { const mid = Math.floor((low + high) / 2); if (enough(mid)) high = mid; else low = mid + 1; }
    return { subjectId, grade: low, exams, again: retakes.length ? again : [], exact };
  };
  for (let size = 0; size <= Math.min(MAX_RETAKES, again.length); size++) {
    let best: Option | null = null;
    for (const retakes of choose(again, size)) {
      const found = option(retakes, true);
      if (found && (!best || found.grade < best.grade)) best = found;
    }
    if (best) return best;
  }
  const adds = new Map(again.map(k => [k, subjectResult(c, subjectId, sitAll(c, grades, [...missing, k], 100)).weightedSoFarMicro]));
  const byGain = [...again].sort((a, b) => (adds.get(b) ?? 0) - (adds.get(a) ?? 0));
  for (let size = MAX_RETAKES + 1; size <= byGain.length; size++) { const found = option(byGain.slice(0, size), false); if (found) return found; }
  return null;
}

/** Combinations looked at before the search settles for the best it has (a plan of a normal size needs a few hundred). */
const MAX_STEPS = 20000;

export function shortestRoute(c: CompiledRules, plan: StudentPlan, grades: StudentGrades, maxSteps = MAX_STEPS): Route {
  const today = certificateStatus(c, plan, grades);
  if (!today.reasons.length) return { kind: "done", exams: [], remaining: [], shortest: true };
  const options = today.subjects.filter(s => s.standing !== "passed").map(s => subjectOption(c, s.subjectId, grades)).filter((o): o is Option => o !== null);
  const gradesOf = (taken: readonly Option[]) => {
    const need = new Map<string, number>();
    for (const o of taken) for (const key of o.exams) need.set(key, Math.max(need.get(key) ?? 0, o.grade));
    return need;
  };
  const after = (taken: readonly Option[]): CertificateResult => { let g = grades; for (const [key, x] of gradesOf(taken)) g = sitExam(c, g, key, x); return certificateStatus(c, plan, g); };
  // What every possible exam together would reach is the goal; what is missing even then is not a matter of exams.
  const all = after(options);
  const reached = (r: CertificateResult) => r.reasons.length <= all.reasons.length && r.units.earned >= Math.min(all.units.earned, all.units.min) && r.fiveUnitSubjects.earned >= Math.min(all.fiveUnitSubjects.earned, all.fiveUnitSubjects.min);

  // Asking the engine for every combination would take seconds, so the search counts requirements and units itself, the way the engine
  // does (one subject per requirement, at its best level), and the engine has the last word on what it found.
  const slots = (plan.trackId === null ? undefined : c.track.get(plan.trackId))?.slots || [];
  const passed = new Set(today.subjects.filter(s => s.standing === "passed").map(s => s.subjectId));
  // the requirements the engine says are not met yet, and an exam can meet (one that waits for a decision on an exemption is not)
  const asked = new Set(today.reasons.flatMap(r => (r.kind === "slotOpen" || r.kind === "slotUnreachable" ? [r.slotId] : [])));
  const open = slots.filter(slot => asked.has(slot.slotId) && options.some(o => slot.anyOf.includes(o.subjectId)));
  const groupOf = (id: string) => slots.find(slot => slot.anyOf.includes(id))?.slotId ?? "subject " + id;
  const unitsOf = (id: string) => c.subject.get(id)?.units ?? 0;
  const enough = (need: ReadonlyMap<string, number>): boolean => {
    // an exam taken for one subject may complete another
    const now = new Set([...passed, ...options.filter(o => o.exams.every(key => (need.get(key) ?? -1) >= o.grade)).map(o => o.subjectId)]);
    if (!open.every(slot => slot.anyOf.some(id => now.has(id)))) return false;
    const best = new Map<string, number>();
    for (const id of now) best.set(groupOf(id), Math.max(best.get(groupOf(id)) ?? 0, unitsOf(id)));
    const units = [...best.values()];
    return units.reduce((a, b) => a + b, 0) >= Math.min(all.units.earned, all.units.min) && units.filter(u => u >= 5).length >= Math.min(all.fiveUnitSubjects.earned, all.fiveUnitSubjects.min);
  };
  // The fewest exams, then the lowest total of the grades asked for. A combination no cheaper than the best is not followed.
  const cost = (need: ReadonlyMap<string, number>): [number, number] => [need.size, [...need.values()].reduce((a, b) => a + b, 0)];
  let best: readonly Option[] = options, bestCost = cost(gradesOf(options)), steps = 0;
  // A requirement with one way to pass it is in every route: it is settled first, and the search is over the rest.
  const forced = new Set(open.map(slot => options.filter(o => slot.anyOf.includes(o.subjectId))).filter(ways => ways.length === 1).map(ways => ways[0].subjectId));
  const free = options.filter(o => !forced.has(o.subjectId)).sort((a, b) => a.exams.length * unitsOf(b.subjectId) - b.exams.length * unitsOf(a.subjectId));
  const search = (taken: readonly Option[], from: number) => {
    if (steps >= maxSteps) return;
    steps++;
    const need = gradesOf(taken), price = cost(need);
    if (price[0] > bestCost[0] || (price[0] === bestCost[0] && price[1] >= bestCost[1])) return;
    if (enough(need)) { best = taken; bestCost = price; return; }
    for (let i = from; i < free.length; i++) search([...taken, free[i]], i + 1);
  };
  search(options.filter(o => forced.has(o.subjectId)), 0);
  const checked = reached(after(best));
  // Each subject was given its own fewest retakes. Where two of them could retake the SAME paper, a higher grade in it might spare another.
  const apart = options.every(o => o.exact && options.every(x => x === o || !o.again.some(key => x.again.includes(key))));
  if (!checked) best = options;

  const need = gradesOf(best), remaining = after(best).reasons;
  const exams = c.rules.questionnaires.filter(q => need.has(q.key)).map((q): RouteExam => {
    const read = readQuestionnaire(c, q.key, grades), x = need.get(q.key) as number;
    if (!isGrade(x)) throw new Error("shortestRoute: a grade outside 0–100.");
    return { questionnaire: q.key, grade: x, retake: read.state === "counted", now: read.gradeMilli, missingReason: read.missingReason, magen: q.magen ? recordedMagen(grades, q.key)?.magen ?? null : null, wholeQuestionnaire: Boolean(q.magen) && recordedMagen(grades, q.key) === null };
  });
  return { kind: !exams.length ? "stuck" : remaining.length ? "partial" : "exams", exams, remaining, shortest: checked && apart && steps < maxSteps };
}

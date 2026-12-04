// BGR1 — «بجروتي+»: the questionnaire grade and the subject's final grade (docs/enterprise-bagrut-bgr-plan.md §5; brief 5.1, 5.2).
//
// Pure and deterministic: the same rules and the same attempts always give the same result. No I/O, no clock, no randomness.
//
// INTEGER ARITHMETIC ONLY. A grade is an integer 0..100; a weight and a magen ratio are integers per mille. A questionnaire grade is
// kept in MILLI units (grade × 1000) and a subject's weighted sum in MICRO units (× 1 000 000), so nothing is ever a binary fraction:
// 0.7 × 42 + 0.3 × 85 is 54 900 / 1000 here, not 54.89999… or 54.90000…1. Rounding half up to an integer is then one integer division.
//
// GRADING SAFETY (AGENTS.md §10): a missing component is never a zero. A subject has a final grade only when EVERY component has a
// countable grade; otherwise it is «incomplete» with the weighted points so far and the list of what is missing. A record the engine
// cannot read with certainty is «invalid», and an exemption is «needsDecision»: neither becomes a grade.

import { GRADE_STATUSES, PERMILLE, type CompiledRules, type GradeStatus, type QuestionnaireRule } from "./rules";

export const MILLI = 1000;
export const MICRO = MILLI * PERMILLE;

/** One recorded attempt at a questionnaire. All attempts are kept; the retake policy picks the one that counts. */
export type Attempt = Readonly<{
  attemptId: string;
  status: GradeStatus;
  sessionId?: string | null;
  /** The external exam grade, or the questionnaire grade itself when the questionnaire has no magen. */
  exam?: number | null;
  /** The school's annual grade, for a questionnaire with a magen rule. */
  magen?: number | null;
  /** A deleted attempt stays in the record and is never read. */
  deleted?: boolean;
}>;
/** A student's attempts, by questionnaire key. */
export type StudentGrades = Readonly<Record<string, readonly Attempt[] | undefined>>;

/** Grades assumed for components that have none yet («what if»). They never replace a recorded, countable grade. */
export type Hypothetical = Readonly<{
  /** By questionnaire key: the EXAM grade when the magen of that questionnaire is already recorded, otherwise the questionnaire grade. */
  questionnaires?: Readonly<Record<string, number>>;
  /** By subject id: the final grade of a subject another subject is built on, when that subject has no final yet. */
  subjects?: Readonly<Record<string, number>>;
}>;

export type ComponentFlag = "blocked" | "suspected" | "absent" | "appeal" | "exempt";
export type MissingReason = "not_taken" | "absent" | "blocked" | "suspected" | "source_incomplete";
export type ComponentResult = Readonly<{
  /** "q:<questionnaire key>" or "s:<subject id>". */
  ref: string;
  weightPermille: number;
  state: "counted" | "missing" | "needsDecision" | "invalid";
  /** The questionnaire grade × 1000 (counted only). */
  gradeMilli: number | null;
  /** The attempt that counts (counted questionnaires only). */
  attemptId: string | null;
  /** True when the grade is an assumed one («what if»), not a recorded one. */
  assumed: boolean;
  flags: readonly ComponentFlag[];
  missingReason: MissingReason | null;
  /** The recorded magen and its ratio, when only the exam is missing. */
  pendingMagen: Readonly<{ magen: number; ratioPermille: number }> | null;
}>;
export type SubjectResult = Readonly<{
  subjectId: string;
  state: "final" | "incomplete" | "needsDecision" | "invalid";
  /** The rounded final grade — only when the state is «final». */
  final: number | null;
  passed: boolean | null;
  /** The weighted points of the counted components, as numerator / MICRO, and the weight they cover (per mille). */
  weightedSoFarMicro: number;
  coveredWeightPermille: number;
  components: readonly ComponentResult[];
  /** The refs of the components without a countable grade. */
  missing: readonly string[];
  /** True when any component's grade is an assumed one: the result is a preview, never a recorded outcome. */
  hypothetical: boolean;
}>;

export const isGrade = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100;

/** numerator / denominator rounded half up to an integer (non-negative integers; the denominator is even). */
export function roundHalfUp(numerator: number, denominator: number): number {
  if (!Number.isSafeInteger(numerator) || numerator < 0 || !Number.isSafeInteger(denominator) || denominator <= 0 || denominator % 2 !== 0) throw new RangeError("roundHalfUp: bad operands");
  const shifted = numerator + denominator / 2;
  return (shifted - (shifted % denominator)) / denominator;
}

/** The magen ratio (per mille) that applies to an attempt of this questionnaire, or null when the questionnaire has no magen. */
export function magenRatioPermille(c: CompiledRules, rule: QuestionnaireRule, sessionId: string | null | undefined): number | null {
  if (!rule.magen) return null;
  const bySession = rule.magen.bySession;
  if (sessionId && bySession && Object.prototype.hasOwnProperty.call(bySession, sessionId)) return bySession[sessionId];
  return rule.magen.ratioPermille ?? c.rules.defaultMagenRatioPermille;
}

/** exam and magen → the questionnaire grade × 1000 (brief 5.1), rounded first when the rule set says so. */
export function combineExamAndMagen(c: CompiledRules, exam: number, magen: number, ratioPermille: number): number {
  const milli = (PERMILLE - ratioPermille) * exam + ratioPermille * magen;
  return c.rules.questionnaireRounding === "halfUp" ? roundHalfUp(milli, MILLI) * MILLI : milli;
}

type AttemptReading =
  | { kind: "grade"; milli: number }
  | { kind: "pendingExam"; magen: number; ratioPermille: number }
  | { kind: "none" }
  | { kind: "invalid" };

/** What ONE attempt says. A value the engine cannot read with certainty is «invalid», never a grade and never ignored. */
function readAttempt(c: CompiledRules, rule: QuestionnaireRule, a: Attempt): AttemptReading {
  const ratio = magenRatioPermille(c, rule, a.sessionId);
  const exam = a.exam ?? null, magen = a.magen ?? null;
  if (exam !== null && !isGrade(exam)) return { kind: "invalid" };
  if (magen !== null && (ratio === null || !isGrade(magen))) return { kind: "invalid" };
  if (a.status === "graded" || a.status === "appeal") {
    if (exam === null) return { kind: "invalid" };
    return { kind: "grade", milli: magen !== null && ratio !== null ? combineExamAndMagen(c, exam, magen, ratio) : exam * MILLI };
  }
  // Not graded: a value typed next to such a status would be ambiguous — refuse it rather than choose.
  if (exam !== null) return { kind: "invalid" };
  if (a.status === "not_taken" && magen !== null && ratio !== null) return { kind: "pendingExam", magen, ratioPermille: ratio };
  if (magen !== null) return { kind: "invalid" };
  return { kind: "none" };
}

const FLAGS: readonly ComponentFlag[] = ["blocked", "suspected", "absent", "appeal", "exempt"];
const MISSING_ORDER = ["blocked", "suspected", "absent"] as const;

/** The state of one questionnaire for one student: the attempt that counts under the retake policy, or why none does. */
export function readQuestionnaire(c: CompiledRules, key: string, grades: StudentGrades, assumed?: number): ComponentResult {
  const rule = c.questionnaire.get(key);
  if (!rule) throw new RangeError("Unknown questionnaire: " + key);
  const base = { ref: "q:" + key, weightPermille: 0, gradeMilli: null, attemptId: null, assumed: false, missingReason: null, pendingMagen: null };
  const recorded = grades[key];
  if (recorded !== undefined && !Array.isArray(recorded)) return { ...base, state: "invalid", flags: [] };
  const statuses = new Set<GradeStatus>();
  let counted: { milli: number; attemptId: string } | null = null;
  let pending: { magen: number; ratioPermille: number } | null = null;
  for (const a of recorded || []) {
    if (!a || typeof a !== "object" || typeof a.attemptId !== "string" || !a.attemptId || !GRADE_STATUSES.includes(a.status)) return { ...base, state: "invalid", flags: [] };
    if (a.deleted === true) continue;
    statuses.add(a.status);
    const reading = readAttempt(c, rule, a);
    if (reading.kind === "invalid") return { ...base, state: "invalid", flags: [] };
    if (reading.kind === "pendingExam") pending = { magen: reading.magen, ratioPermille: reading.ratioPermille };
    if (reading.kind !== "grade") continue;
    // «highest»: the first attempt wins a tie. «latest»: the last countable attempt in the recorded order.
    if (!counted || c.rules.retakePolicy === "latest" || reading.milli > counted.milli) counted = { milli: reading.milli, attemptId: a.attemptId };
  }
  const flags = FLAGS.filter(f => statuses.has(f));
  if (counted) return { ...base, state: "counted", gradeMilli: counted.milli, attemptId: counted.attemptId, flags };
  if (statuses.has("exempt")) return { ...base, state: "needsDecision", flags };
  const missingReason: MissingReason = MISSING_ORDER.find(reason => statuses.has(reason)) || "not_taken";
  if (assumed !== undefined) {
    if (!isGrade(assumed)) throw new RangeError("A hypothetical grade must be an integer 0..100.");
    const milli = pending ? combineExamAndMagen(c, assumed, pending.magen, pending.ratioPermille) : assumed * MILLI;
    return { ...base, state: "counted", gradeMilli: milli, assumed: true, flags, pendingMagen: pending };
  }
  return { ...base, state: "missing", flags, missingReason, pendingMagen: pending };
}

/**
 * The final grade of a subject (brief 5.2): round(sum(weight × grade)) ONLY when every component has a countable grade.
 * `hypothetical` supplies assumed grades for components that have none («what if»); the result then says `hypothetical: true`.
 */
export function subjectResult(c: CompiledRules, subjectId: string, grades: StudentGrades, hypothetical: Hypothetical = {}): SubjectResult {
  const subject = c.subject.get(subjectId);
  if (!subject) throw new RangeError("Unknown subject: " + subjectId);
  if (!grades || typeof grades !== "object") throw new RangeError("A student's grades must be an object.");
  const components: ComponentResult[] = [];
  for (const rule of subject.components) {
    if ("questionnaire" in rule) {
      const assumed = hypothetical.questionnaires && Object.prototype.hasOwnProperty.call(hypothetical.questionnaires, rule.questionnaire) ? hypothetical.questionnaires[rule.questionnaire] : undefined;
      components.push({ ...readQuestionnaire(c, rule.questionnaire, grades, assumed), weightPermille: rule.weightPermille });
      continue;
    }
    // A component that is another subject's FINAL grade (the rounded integer). The rule set's validation guarantees no cycle.
    const source = subjectResult(c, rule.fromSubject, grades, hypothetical);
    const base = { ref: "s:" + rule.fromSubject, weightPermille: rule.weightPermille, attemptId: null, flags: [] as ComponentFlag[], pendingMagen: null };
    if (source.state === "final" && source.final !== null) components.push({ ...base, state: "counted", gradeMilli: source.final * MILLI, assumed: source.hypothetical, missingReason: null });
    else if (source.state === "incomplete" && hypothetical.subjects && Object.prototype.hasOwnProperty.call(hypothetical.subjects, rule.fromSubject)) {
      const assumed = hypothetical.subjects[rule.fromSubject];
      if (!isGrade(assumed)) throw new RangeError("A hypothetical grade must be an integer 0..100.");
      components.push({ ...base, state: "counted", gradeMilli: assumed * MILLI, assumed: true, missingReason: null });
    } else if (source.state === "incomplete") components.push({ ...base, state: "missing", gradeMilli: null, assumed: false, missingReason: "source_incomplete" });
    else components.push({ ...base, state: source.state === "invalid" ? "invalid" : "needsDecision", gradeMilli: null, assumed: false, missingReason: null });
  }
  let weightedSoFarMicro = 0, coveredWeightPermille = 0;
  for (const part of components) if (part.state === "counted" && part.gradeMilli !== null) {
    weightedSoFarMicro += part.weightPermille * part.gradeMilli;
    coveredWeightPermille += part.weightPermille;
  }
  const missing = components.filter(part => part.state !== "counted").map(part => part.ref);
  const state = components.some(part => part.state === "invalid") ? "invalid"
    : components.some(part => part.state === "needsDecision") ? "needsDecision"
    : missing.length ? "incomplete" : "final";
  const final = state === "final" ? roundHalfUp(weightedSoFarMicro, MICRO) : null;
  return {
    subjectId, state, final, passed: final === null ? null : final >= c.rules.passMark,
    weightedSoFarMicro, coveredWeightPermille, components, missing, hypothetical: components.some(part => part.assumed)
  };
}

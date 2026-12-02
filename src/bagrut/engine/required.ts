// BGR1 — «بجروتي+»: the minimum grade still needed in a subject (docs/enterprise-bagrut-bgr-plan.md §5; brief 5.3).
//
// The answer is FOUND BY SEARCH with the very function that computes the final grade (./grades.ts subjectResult), so it can never
// disagree with it: the smallest integer x in 0..100 such that, with x in every component that has no grade yet, the final reaches
// the target. With some of them fixed («what if»), it solves for the rest.
//
// What x stands for in a component: the EXAM grade when the school's magen is already recorded for that questionnaire, otherwise the
// questionnaire grade. Pure and deterministic; nothing is stored.

import { subjectResult, isGrade, type Hypothetical, type StudentGrades, type SubjectResult } from "./grades";
import type { CompiledRules } from "./rules";

export type Unknown = Readonly<{ questionnaire: string; variable: "exam" | "grade" }>;
export type RequiredGrade =
  /** Every component is graded (or fixed): nothing to solve. `hypothetical` — some of it is assumed, not recorded. */
  | Readonly<{ kind: "complete"; final: number; reached: boolean; hypothetical: boolean }>
  /** The target is reached whatever the remaining grades are (even with 0 in each). */
  | Readonly<{ kind: "guaranteed"; unknowns: readonly Unknown[] }>
  /** The smallest equal grade in every remaining component that reaches the target. */
  | Readonly<{ kind: "required"; grade: number; unknowns: readonly Unknown[] }>
  /** Even 100 in every remaining component does not reach the target; `bestFinal` is the final with 100 everywhere. */
  | Readonly<{ kind: "impossible"; bestFinal: number; unknowns: readonly Unknown[] }>
  /** The subject holds an exemption, or a record the engine cannot read: nothing is solved. */
  | Readonly<{ kind: "needsDecision" }>
  | Readonly<{ kind: "invalid" }>;

/** The questionnaires without a countable grade that a subject's final still waits for, through the subjects it is built on. */
function collectUnknowns(c: CompiledRules, result: SubjectResult, grades: StudentGrades, fixed: Hypothetical, out: Map<string, Unknown>): void {
  for (const part of result.components) {
    if (part.state !== "missing") continue;
    if (part.ref.startsWith("q:")) {
      const key = part.ref.slice(2);
      if (!out.has(key)) out.set(key, { questionnaire: key, variable: part.pendingMagen ? "exam" : "grade" });
    } else collectUnknowns(c, subjectResult(c, part.ref.slice(2), grades, fixed), grades, fixed, out);
  }
}

/**
 * The minimum grade needed in the remaining components of a subject to reach `target` (default: the pass mark).
 * `fixed` assumes grades for some remaining components and solves for the others.
 */
export function requiredGrade(c: CompiledRules, subjectId: string, grades: StudentGrades, options: Readonly<{ target?: number; fixed?: Hypothetical }> = {}): RequiredGrade {
  const target = options.target ?? c.rules.passMark;
  if (!isGrade(target)) throw new RangeError("The target must be an integer 0..100.");
  const fixed = options.fixed || {};
  const base = subjectResult(c, subjectId, grades, fixed);
  if (base.state === "invalid") return { kind: "invalid" };
  if (base.state === "needsDecision") return { kind: "needsDecision" };
  if (base.state === "final" && base.final !== null) return { kind: "complete", final: base.final, reached: base.final >= target, hypothetical: base.hypothetical };
  const found = new Map<string, Unknown>();
  collectUnknowns(c, base, grades, fixed, found);
  const unknowns = [...found.values()];
  const finalWith = (x: number): number => {
    const questionnaires: Record<string, number> = { ...(fixed.questionnaires || {}) };
    for (const u of unknowns) questionnaires[u.questionnaire] = x;
    const result = subjectResult(c, subjectId, grades, { questionnaires, subjects: fixed.subjects });
    // Every remaining questionnaire is assumed, so the subject must have a final here; anything else is a defect, not a grade.
    if (result.state !== "final" || result.final === null) throw new Error("requiredGrade: the subject has no final with every remaining grade assumed.");
    return result.final;
  };
  for (let x = 0; x <= 100; x++) {
    if (finalWith(x) >= target) return x === 0 ? { kind: "guaranteed", unknowns } : { kind: "required", grade: x, unknowns };
  }
  return { kind: "impossible", bestFinal: finalWith(100), unknowns };
}

/** «What if»: the subject's result with the assumed grades. Always a preview (`hypothetical: true` when anything was assumed). */
export function whatIf(c: CompiledRules, subjectId: string, grades: StudentGrades, hypothetical: Hypothetical): SubjectResult {
  return subjectResult(c, subjectId, grades, hypothetical);
}

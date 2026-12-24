// BGR29 / BGR50 — «بجروتي+»: «ماذا لو؟» — a student's grades as they would stand with assumed ones added (docs/enterprise-bagrut-bgr-plan.md
// §43, §63). An assumption is one MORE graded attempt, never a replacement: the rule set's retake policy decides whether it counts, as for
// a real one, and the school's annual grade (מגן) already recorded for the questionnaire is kept with it. Pure: the student's record is
// never changed, and what the engine cannot read is refused, never guessed.
import { isGrade, readQuestionnaire, type Attempt, type StudentGrades } from "./grades";
import type { CompiledRules } from "./rules";

export type Assumption = { questionnaire: string; exam: number; magen?: number | null };
export const MAX_ASSUMPTIONS = 12;

/** The school's annual grade already recorded for a questionnaire (its newest live attempt that has one), or null. */
export function recordedMagen(grades: StudentGrades, key: string): { magen: number; sessionId: string | null } | null {
  const list = grades[key], live = (Array.isArray(list) ? list : []).filter(a => a && a.deleted !== true && isGrade(a.magen));
  const last = live[live.length - 1];
  return last ? { magen: last.magen as number, sessionId: last.sessionId ?? null } : null;
}

/**
 * The grades with the assumptions added, and the questionnaires whose assumption was refused: an unknown one, a grade outside 0–100, an
 * unreadable record, or a magen the questionnaire needs and nobody gave. `whole`: with no magen on record the assumed grade stands for the
 * WHOLE questionnaire — what «the grade still needed» (./required.ts) means by it — instead of being refused.
 */
export function assumedGrades(c: CompiledRules, recorded: StudentGrades, assumptions: readonly Assumption[], whole = false): { grades: StudentGrades; refused: string[] } {
  const grades: Record<string, readonly Attempt[] | undefined> = { ...recorded };
  const refused: string[] = [];
  assumptions.slice(0, MAX_ASSUMPTIONS).forEach((a, i) => {
    const rule = c.questionnaire.get(a.questionnaire), before = grades[a.questionnaire];
    if (!rule || !isGrade(a.exam) || (before !== undefined && !Array.isArray(before))) { refused.push(a.questionnaire); return; }
    const kept = rule.magen ? recordedMagen(recorded, a.questionnaire) : null;
    const magen = rule.magen ? (isGrade(a.magen) ? a.magen : kept ? kept.magen : null) : null;
    if (rule.magen && magen === null && !whole) { refused.push(a.questionnaire); return; }
    const attempt: Attempt = { attemptId: "what-if-" + (i + 1), status: "graded", exam: a.exam, magen, sessionId: kept ? kept.sessionId : null };
    const next = [...(before || []), attempt];
    if (readQuestionnaire(c, a.questionnaire, { [a.questionnaire]: next }).state === "invalid") { refused.push(a.questionnaire); return; }
    grades[a.questionnaire] = next;
  });
  return { grades, refused };
}

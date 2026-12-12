// BGR29 — «بجروتي+»: «ماذا لو؟» on a student's card (docs/enterprise-bagrut-bgr-plan.md §43). The teacher assumes grades the student
// does not have yet (or would get in a retake) and sees what the ENGINE would then say: the certificate status, the units, and every
// subject whose final changes. Pure: computed on the teacher's device with the cohort's compiled rules and the same engine the API uses
// (src/bagrut/engine, the source of its shared build); no request, nothing stored, nothing sent. An assumption is one more «graded»
// attempt: the rule set's retake policy decides whether it counts, exactly as it would for a real one, and the school's annual grade
// (מגן) already recorded for the questionnaire is kept with it.
import { certificateStatus, isGrade, readQuestionnaire, type CertificateResult, type CompiledRules, type StudentGrades } from "../bagrut/engine";
import type { BagrutAttempt, BagrutRecord } from "./bagrutApi";
import { entryTakes, liveAttempts, questionnairesOf } from "./bagrutView";

export type Assumption = { questionnaire: string; exam: number; magen?: number | null };
export const MAX_ASSUMPTIONS = 12;

/** The questionnaires a what-if can assume: those of the subjects the student takes (every subject while none is chosen), in rule order. */
export function whatIfChoices(c: CompiledRules, record: BagrutRecord): { subjectId: string; questionnaire: string; needsMagen: boolean }[] {
  const seen = new Set<string>();
  const out: { subjectId: string; questionnaire: string; needsMagen: boolean }[] = [];
  for (const subject of c.rules.subjects) {
    if (!entryTakes(c, record, subject.subjectId)) continue;
    for (const key of questionnairesOf(c, subject.subjectId)) {
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ subjectId: subject.subjectId, questionnaire: key, needsMagen: Boolean(c.questionnaire.get(key)?.magen) && recordedMagen(record, key) === null });
    }
  }
  return out;
}

/** The school's annual grade already recorded for a questionnaire (its newest live attempt that has one), or null. */
function recordedMagen(record: BagrutRecord, key: string): { magen: number; sessionId: string | null } | null {
  const live = liveAttempts(record, key).filter(a => isGrade(a.magen));
  const last = live[live.length - 1];
  return last ? { magen: last.magen as number, sessionId: last.sessionId ?? null } : null;
}

/**
 * The grades as they would stand with the assumptions added, and the assumptions the engine cannot read (an unknown questionnaire, a
 * grade outside 0–100, a magen the questionnaire needs and nobody gave): those are left out, never guessed.
 */
export function assumedGrades(c: CompiledRules, record: BagrutRecord, assumptions: readonly Assumption[]): { grades: StudentGrades; refused: string[] } {
  const grades: Record<string, BagrutAttempt[]> = Object.fromEntries(Object.entries(record.grades).map(([k, list]) => [k, [...list]]));
  const refused: string[] = [];
  assumptions.slice(0, MAX_ASSUMPTIONS).forEach((a, i) => {
    const rule = c.questionnaire.get(a.questionnaire);
    if (!rule || !isGrade(a.exam)) { refused.push(a.questionnaire); return; }
    const kept = rule.magen ? recordedMagen(record, a.questionnaire) : null;
    const magen = rule.magen ? (isGrade(a.magen) ? a.magen : kept ? kept.magen : null) : null;
    if (rule.magen && magen === null) { refused.push(a.questionnaire); return; }
    const attempt: BagrutAttempt = { attemptId: "what-if-" + (i + 1), status: "graded", exam: a.exam, magen, sessionId: kept ? kept.sessionId : null };
    const next = [...(grades[a.questionnaire] || []), attempt];
    if (readQuestionnaire(c, a.questionnaire, { [a.questionnaire]: next }).state === "invalid") { refused.push(a.questionnaire); return; }
    grades[a.questionnaire] = next;
  });
  return { grades, refused };
}

export type WhatIfResult = { before: CertificateResult; after: CertificateResult; refused: string[]; changed: { subjectId: string; before: number | null; after: number | null }[] };

/** What the engine says now and with the assumptions; the subjects whose final or standing differs. */
export function whatIf(c: CompiledRules, record: BagrutRecord, assumptions: readonly Assumption[]): WhatIfResult {
  const before = certificateStatus(c, record.plan, record.grades);
  const { grades, refused } = assumedGrades(c, record, assumptions);
  const after = certificateStatus(c, record.plan, grades);
  const was = new Map(before.subjects.map(s => [s.subjectId, s]));
  const changed = after.subjects
    .filter(s => { const b = was.get(s.subjectId); return !b || b.result.final !== s.result.final || b.standing !== s.standing; })
    .map(s => ({ subjectId: s.subjectId, before: was.get(s.subjectId)?.result.final ?? null, after: s.result.final }));
  return { before, after, refused, changed };
}

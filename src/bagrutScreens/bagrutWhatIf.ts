// BGR29 — «بجروتي+»: «ماذا لو؟» on a student's card (docs/enterprise-bagrut-bgr-plan.md §43). The teacher assumes grades the student
// does not have yet (or would get in a retake) and sees what the ENGINE would then say: the certificate status, the units, and every
// subject whose final changes. Pure: computed on the teacher's device with the cohort's compiled rules and the same engine the API uses
// (src/bagrut/engine, the source of its shared build); no request, nothing stored, nothing sent. An assumption is one more «graded»
// attempt: the rule set's retake policy decides whether it counts, exactly as it would for a real one, and the school's annual grade
// (מגן) already recorded for the questionnaire is kept with it.
import { MAX_ASSUMPTIONS, assumedGrades as withAssumed, certificateStatus, recordedMagen, type Assumption, type CertificateResult, type CompiledRules, type StudentGrades } from "../bagrut/engine";
import type { BagrutRecord } from "./bagrutApi";
import { entryTakes, questionnairesOf } from "./bagrutView";

export { MAX_ASSUMPTIONS, type Assumption };

/** The questionnaires a what-if can assume: those of the subjects the student takes (every subject while none is chosen), in rule order. */
export function whatIfChoices(c: CompiledRules, record: BagrutRecord): { subjectId: string; questionnaire: string; needsMagen: boolean }[] {
  const seen = new Set<string>();
  const out: { subjectId: string; questionnaire: string; needsMagen: boolean }[] = [];
  for (const subject of c.rules.subjects) {
    if (!entryTakes(c, record, subject.subjectId)) continue;
    for (const key of questionnairesOf(c, subject.subjectId)) {
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ subjectId: subject.subjectId, questionnaire: key, needsMagen: Boolean(c.questionnaire.get(key)?.magen) && recordedMagen(record.grades as StudentGrades, key) === null });
    }
  }
  return out;
}

/** BGR50: the arithmetic of an assumption is the engine's (src/bagrut/engine/assumed.ts), shared with the student's own «ماذا لو؟». */
export const assumedGrades = (c: CompiledRules, record: BagrutRecord, assumptions: readonly Assumption[]): { grades: StudentGrades; refused: string[] } => withAssumed(c, record.grades as StudentGrades, assumptions);

export type WhatIfResult = { before: CertificateResult; after: CertificateResult; refused: string[]; changed: { subjectId: string; before: number | null; after: number | null }[] };

/** What the engine says now and with the assumptions (BGR51: and with another plan); the subjects whose final or standing differs. */
export function whatIf(c: CompiledRules, record: BagrutRecord, assumptions: readonly Assumption[], plan: BagrutRecord["plan"] = record.plan): WhatIfResult {
  const before = certificateStatus(c, record.plan, record.grades);
  const { grades, refused } = assumedGrades(c, record, assumptions);
  const after = certificateStatus(c, plan, grades);
  const was = new Map(before.subjects.map(s => [s.subjectId, s]));
  const changed = after.subjects
    .filter(s => { const b = was.get(s.subjectId); return !b || b.result.final !== s.result.final || b.standing !== s.standing; })
    .map(s => ({ subjectId: s.subjectId, before: was.get(s.subjectId)?.result.final ?? null, after: s.result.final }));
  return { before, after, refused, changed };
}

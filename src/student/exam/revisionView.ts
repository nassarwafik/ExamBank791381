// Tadris+ TU3 — the student's revision state (server `state.revision`) and the pure helpers the exam page and its notes share.
export type RevisionView = { round: number; fromAttempt: number; questionIds: string[]; questionNumbers?: number[]; comments: Record<string, string>; feedback: string; dueAt?: string; started: boolean };

const PART = "::part::";
/** The teacher's comments that belong to one returned question: the question's own, then its composite parts' (in stored order). */
export function commentsFor(revision: RevisionView, questionId: string): string[] {
  const out: string[] = [];
  const own = revision.comments[questionId];
  if (own) out.push(own);
  for (const [k, v] of Object.entries(revision.comments)) if (k.startsWith(questionId + PART) && v) out.push(v);
  return out;
}

export const isReturned = (revision: RevisionView | null | undefined, questionId: string) => !!revision && revision.questionIds.includes(questionId);
/** A question the student may NOT change in the running revision attempt. */
export const isLockedInRevision = (revision: RevisionView | null | undefined, questionId: string) => !!revision && revision.started && !revision.questionIds.includes(questionId);

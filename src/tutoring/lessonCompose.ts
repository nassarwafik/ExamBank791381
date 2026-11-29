// Tadris+ TU6 — «مهمة جديدة لهذه الحصة» (docs/enterprise-individual-tutoring-tu-plan.md §12). The lesson card hands App a transient
// target (the lesson and its class, plus a sequence, like the 12B assignment drill); App opens the assignments workspace, whose EXISTING
// wizard opens on that class and, once the task is created there, adds it to the lesson through the EXISTING `linkAssignment` action.
// Nothing new on the server: the class, the tutoring type, the tenancy and «an assignment of the SAME class» are all decided by the
// routes that already exist. Nothing is persisted; a consumed or abandoned target never replays.

/** What the lesson card hands over: identifiers and the lesson's title (shown in the wizard so the teacher sees where the task goes). */
export type LessonComposeTarget = { classId: string; lessonId: string; lessonTitle: string };
/** App's copy: the target + a sequence, so the same lesson twice (or a newer one) is always observable and a consumed one never re-applied. */
export type LessonCompose = LessonComposeTarget & { seq: number };

/** The copy of a just-created assignment that belongs to the lesson: the one made in the lesson's class, or none. */
export function copyForLesson<T extends { assignmentId: string; classId: string }>(created: readonly T[], target: LessonComposeTarget | null): T | null {
  if (!target) return null;
  return created.find(a => a.classId === target.classId && !!a.assignmentId) ?? null;
}

/** The wizard's line that names the lesson the task will join. */
export const lessonComposeNote = (t: LessonComposeTarget) => "ستُضاف هذه المهمة إلى الحصة «" + t.lessonTitle + "» بعد إنشائها.";
export const lessonLinkedNotice = (t: LessonComposeTarget) => "✓ أُنشئت المهمة وأُضيفت إلى الحصة «" + t.lessonTitle + "».";
/** The task exists; only the link failed. Never a lost task: the teacher adds it from the lessons panel. */
export const lessonLinkFailed = (t: LessonComposeTarget, reason: string) =>
  "أُنشئت المهمة، لكن تعذّرت إضافتها إلى الحصة «" + t.lessonTitle + "»" + (reason ? " (" + reason + ")" : "") + ". أضفها من لوحة «الحصص» في صفحة الصف.";
/** The teacher removed the lesson's class from the wizard: the copies made elsewhere are not linked (a lesson takes its own class's tasks). */
export const lessonClassDropped = (t: LessonComposeTarget) => "لم تُنشأ نسخة في صف الحصة، فلم تُضف المهمة إلى الحصة «" + t.lessonTitle + "».";

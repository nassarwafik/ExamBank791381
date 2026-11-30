// Tadris+ TU1 — the teacher UI's calls to /api/tutoring-lessons. Errors are TeacherHttpError (status + server code); the caller decides
// what a 409 LESSON_STALE means (another device saved first: reload, never overwrite).
import { teacherFetchJson } from "../teacherFetch";

export type LessonStatus = "planned" | "done" | "cancelled";
export type LessonAssignment = { assignmentId: string; title?: string; status?: "draft" | "published" | "archived"; dueAt?: string; missing?: true };
export type TeacherLesson = {
  lessonId: string; classId: string; title: string; scheduledAt: string; durationMinutes: number; status: LessonStatus;
  assignments: LessonAssignment[]; teacherNote: string; studentSummary: string; studentNotes: Record<string, string>;
  revision: number; createdAt: string; updatedAt: string; completedAt: string;
  /** Tadris+ TU10 — present when the lesson was created as one of a weekly series. */
  series?: { seriesId: string; index: number; count: number; everyWeeks?: 2 };
};
export type LessonFields = { title?: string; scheduledAt?: string; durationMinutes?: number; teacherNote?: string; studentSummary?: string; studentNotes?: Record<string, string>;
  /** Tadris+ TU10 — create only: the weekly times of a series (replaces scheduledAt). */
  weeklyScheduledAts?: string[];
  /** Tadris+ TU11 — with weeklyScheduledAts: 2 for «كل أسبوعين». */
  everyWeeks?: 1 | 2 };
export type ClassAssignmentOption = { assignmentId: string; title: string; status: string; dueAt: string };

const URL_BASE = "/api/tutoring-lessons";
type LessonReply = { ok: true; lesson: TeacherLesson; unchanged?: true; duplicate?: true; lessons?: TeacherLesson[]; created?: number };
const post = (token: string, body: Record<string, unknown>, fallback: string) =>
  teacherFetchJson<LessonReply>(token, URL_BASE, { method: "POST", body: JSON.stringify(body) }, fallback);

export function loadLessons(token: string, classId: string): Promise<{ ok: true; lessons: TeacherLesson[] }> {
  return teacherFetchJson(token, URL_BASE + "?classId=" + encodeURIComponent(classId), {}, "تعذر تحميل الحصص.");
}
export function createLesson(token: string, classId: string, fields: LessonFields, requestKey: string) {
  return post(token, { action: "create", classId, ...fields, requestKey }, "تعذر إنشاء الحصة.");
}
export function updateLesson(token: string, classId: string, lessonId: string, expectedRevision: number, fields: LessonFields) {
  return post(token, { action: "update", classId, lessonId, expectedRevision, ...fields }, "تعذر حفظ الحصة.");
}
export function setLessonStatus(token: string, classId: string, lessonId: string, status: LessonStatus) {
  return post(token, { action: "setStatus", classId, lessonId, status }, "تعذر تغيير حالة الحصة.");
}
export function linkAssignment(token: string, classId: string, lessonId: string, assignmentId: string, link: boolean) {
  return post(token, { action: link ? "linkAssignment" : "unlinkAssignment", classId, lessonId, assignmentId }, link ? "تعذر إضافة المهمة." : "تعذرت إزالة المهمة.");
}
/** Tadris+ TU11 — «this lesson and the ones after it» of a series (planned, still ahead): cancel them, or move them by (toAt − fromAt). */
type SeriesReply = { ok: true; changed: number; lessons: TeacherLesson[]; unchanged?: true };
export function cancelSeriesFrom(token: string, classId: string, lessonId: string, requestKey: string) {
  return teacherFetchJson<SeriesReply>(token, URL_BASE, { method: "POST", body: JSON.stringify({ action: "cancelSeriesFrom", classId, lessonId, requestKey }) }, "تعذر إلغاء الحصص.");
}
export function shiftSeriesFrom(token: string, classId: string, lessonId: string, fromAt: string, toAt: string, requestKey: string) {
  return teacherFetchJson<SeriesReply>(token, URL_BASE, { method: "POST", body: JSON.stringify({ action: "shiftSeriesFrom", classId, lessonId, fromAt, toAt, requestKey }) }, "تعذر نقل الحصص.");
}
export async function loadClassAssignments(token: string, classId: string): Promise<ClassAssignmentOption[]> {
  const r = await teacherFetchJson<{ ok: true; assignments: ClassAssignmentOption[] }>(token, "/api/assignments?classId=" + encodeURIComponent(classId), {}, "تعذر تحميل واجبات الصف.");
  return (r.assignments || []).filter(a => a.status !== "archived");
}

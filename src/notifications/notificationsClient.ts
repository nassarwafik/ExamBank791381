// Phase 6D — the student's UNIFIED notification center client (GET/POST /api/student-notifications).
// Two sources, ONE list: message notifications (direct teacher messages + class announcements — their unread state is
// still the Phase 5D message markers, acknowledged only by the Student Messages page) and non-message events
// (assignments, deadlines, learning materials, reviews, teacher recognition — acknowledged here, one event at a time).
// The server returns three counts: `messages` (the ✉️ badge — message unread only), `events` and `bell` (🔔 — the
// unified total). The browser never derives one count from another: every count shown comes from a server snapshot.
import { MessagesHttpError, type StudentUnread } from "../messages/messagesClient";

export type BadgeCount = { total: number; capped: boolean };

type Common = { id: string; createdAt: string; unread: boolean };
export type MessageNotification = Common & { type: "direct" | "announcement"; senderDisplayName: string; preview: string };
export type AssignmentEventType = "assignment_published" | "assignment_deadline_extended" | "assignment_reopened" | "assignment_retry_granted" | "attempt_time_extended" | "assignment_reminder" | "assignment_returned";
export type AssignmentNotification = Common & { type: AssignmentEventType; assignmentId: string; assignmentTitle: string; dueAt?: string; attemptNumber?: number };
export type LearningMaterialNotification = Common & { type: "learning_module_published"; courseId: string; courseTitle: string; moduleId: string; moduleTitle: string };
/** BGR58 — the teacher sent a learning material for a Bagrut paper; it is opened from the «بجروتي+» card. */
export type BagrutMaterialNotification = Common & { type: "bagrut_material"; courseId: string; courseTitle: string };
export type ReviewNotification = Common & { type: "assignment_reviewed"; assignmentId: string; assignmentTitle: string; becameFinal: boolean; scoreChanged: boolean; feedbackChanged: boolean; finalized: boolean; percentage: number | null; automatic?: boolean; /** FEATURE-004 — the updated grade (own student only); null for a feedback-only review or an old event. */ score?: number | null; totalMarks?: number | null };
export type ReactionId = "heart" | "clap" | "cheer" | "fire";
export type RecognitionNotification =
  | (Common & { type: "teacher_reaction"; postId: string; reaction: ReactionId })
  | (Common & { type: "teacher_note"; postId: string; notePreview: string });

/** Tadris+ TU7 — about an hour before a planned lesson of a tutoring class: the lesson's CURRENT title and time (the server re-reads it). */
export type LessonReminderNotification = Common & { type: "lesson_reminder"; lessonId: string; lessonTitle: string; scheduledAt: string };
/** Tadris+ TU11 — a lesson cancelled or moved (`count` later lessons of its series with it); the lesson's CURRENT title and time. */
export type LessonChangedNotification = Common & { type: "lesson_changed"; lessonId: string; lessonTitle: string; scheduledAt: string; change: "cancelled" | "moved"; count: number };
/** Phase PN1 — the student's project notices. A reminder carries no mark; the two later ones carry the student's OWN marks (after the hand-in). */
export type ProjectFormState = "none" | "not_started" | "draft" | "returned" | "closed" | "handed_in";
export type ProjectTrackGap = { trackId: string; title: string; progress: number; missing: number; titles: string[] };
export type ProjectReminderNotification = Common & { type: "project_reminder"; projectCode: string; projectTitle: string; source: "weekly" | "teacher"; overallProgress: number; formState: ProjectFormState; answered: number; total: number; tracks: ProjectTrackGap[] };
export type ProjectSubmittedNotification = Common & { type: "project_form_submitted"; projectCode: string; projectTitle: string; grade: number | null; remaining: number };
export type ProjectCompletedNotification = Common & { type: "project_completed"; projectCode: string; projectTitle: string; formMark: number | null; formOutOf: number | null; grade: number | null; remaining: number };
export type ProjectNotification = ProjectReminderNotification | ProjectSubmittedNotification | ProjectCompletedNotification;
export type NotificationItem = MessageNotification | AssignmentNotification | LearningMaterialNotification | BagrutMaterialNotification | ReviewNotification | RecognitionNotification | LessonReminderNotification | LessonChangedNotification | ProjectNotification;
export type EventNotification = Exclude<NotificationItem, MessageNotification>;

/** Tadris+ P7-B1 — `services.messages: false`: the student's teacher offers no messaging (the portal hides the entry). Absent on an
 *  older API → the service is offered, as before. */
export type NotificationCounts = { messages: StudentUnread; events: BadgeCount; bell: BadgeCount; services?: { messages: boolean; games?: string[] } };
export type NotificationCenterData = { items: NotificationItem[]; counts: NotificationCounts };

export function isMessageNotification(item: NotificationItem): item is MessageNotification {
  return item.type === "direct" || item.type === "announcement";
}
export function isProjectNotification(item: NotificationItem): item is ProjectNotification {
  return item.type === "project_reminder" || item.type === "project_form_submitted" || item.type === "project_completed";
}
/** Where a project notice leads: the form while it still needs the student's work, else the project. */
export function projectNoticeTarget(item: ProjectNotification): "form" | "project" {
  return item.type === "project_reminder" && (item.formState === "not_started" || item.formState === "draft" || item.formState === "returned") ? "form" : "project";
}
export function isAssignmentRoute(item: NotificationItem): item is AssignmentNotification | ReviewNotification {
  return "assignmentId" in item;
}

const ASSIGNMENT_TYPES: ReadonlySet<string> = new Set(["assignment_published", "assignment_deadline_extended", "assignment_reopened", "assignment_retry_granted", "attempt_time_extended", "assignment_reminder", "assignment_returned"]);
const REACTIONS: ReadonlySet<string> = new Set(["heart", "clap", "cheer", "fire"]);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const FORM_STATES: ReadonlySet<string> = new Set(["none", "not_started", "draft", "returned", "closed", "handed_in"]);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
const mark = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** One server item → a typed union member, or null when it is malformed/unknown (dropped, never shown half-built). */
export function notificationItemOf(v: unknown): NotificationItem | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id), type = str(o.type);
  if (!id || !type) return null;
  const common: Common = { id, createdAt: str(o.createdAt), unread: o.unread === true };
  if (type === "direct" || type === "announcement") return { ...common, type, senderDisplayName: str(o.senderDisplayName), preview: str(o.preview) };
  if (ASSIGNMENT_TYPES.has(type)) {
    if (!str(o.assignmentId)) return null;
    return { ...common, type: type as AssignmentEventType, assignmentId: str(o.assignmentId), assignmentTitle: str(o.assignmentTitle), ...(str(o.dueAt) ? { dueAt: str(o.dueAt) } : {}), ...(typeof o.attemptNumber === "number" ? { attemptNumber: o.attemptNumber } : {}) };
  }
  if (type === "learning_module_published") {
    if (!str(o.courseId) || !str(o.moduleId)) return null;
    return { ...common, type, courseId: str(o.courseId), courseTitle: str(o.courseTitle), moduleId: str(o.moduleId), moduleTitle: str(o.moduleTitle) };
  }
  if (type === "bagrut_material") return str(o.courseId) ? { ...common, type, courseId: str(o.courseId), courseTitle: str(o.courseTitle) } : null;
  if (type === "assignment_reviewed") {
    if (!str(o.assignmentId)) return null;
    return { ...common, type, assignmentId: str(o.assignmentId), assignmentTitle: str(o.assignmentTitle), becameFinal: o.becameFinal === true, scoreChanged: o.scoreChanged === true, feedbackChanged: o.feedbackChanged === true, finalized: o.finalized === true, percentage: typeof o.percentage === "number" ? o.percentage : null, score: typeof o.score === "number" ? o.score : null, totalMarks: typeof o.totalMarks === "number" ? o.totalMarks : null, ...(o.automatic === true ? { automatic: true } : {}) };
  }
  if (type === "teacher_reaction") return str(o.postId) && REACTIONS.has(str(o.reaction)) ? { ...common, type, postId: str(o.postId), reaction: str(o.reaction) as ReactionId } : null;
  if (type === "teacher_note") return str(o.postId) ? { ...common, type, postId: str(o.postId), notePreview: str(o.notePreview) } : null;
  if (type === "lesson_reminder") return str(o.lessonId) ? { ...common, type, lessonId: str(o.lessonId), lessonTitle: str(o.lessonTitle), scheduledAt: str(o.scheduledAt) } : null;
  if (type === "project_reminder" || type === "project_form_submitted" || type === "project_completed") {
    const projectCode = str(o.projectCode);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(projectCode)) return null;
    const project = { projectCode, projectTitle: str(o.projectTitle) };
    if (type === "project_reminder") {
      const formState = (FORM_STATES.has(str(o.formState)) ? str(o.formState) : "none") as ProjectFormState;
      const tracks = (Array.isArray(o.tracks) ? o.tracks : []).flatMap((t): ProjectTrackGap[] => {
        if (!t || typeof t !== "object") return [];
        const x = t as Record<string, unknown>;
        return str(x.trackId) ? [{ trackId: str(x.trackId), title: str(x.title), progress: count(x.progress), missing: count(x.missing), titles: Array.isArray(x.titles) ? x.titles.filter((v): v is string => typeof v === "string") : [] }] : [];
      });
      return { ...common, type, ...project, source: o.source === "teacher" ? "teacher" : "weekly", overallProgress: count(o.overallProgress), formState, answered: count(o.answered), total: count(o.total), tracks };
    }
    if (type === "project_form_submitted") return { ...common, type, ...project, grade: mark(o.grade), remaining: count(o.remaining) };
    return { ...common, type, ...project, formMark: mark(o.formMark), formOutOf: mark(o.formOutOf), grade: mark(o.grade), remaining: count(o.remaining) };
  }
  if (type === "lesson_changed") {
    const change = o.change === "cancelled" || o.change === "moved" ? o.change : null;
    const count = typeof o.count === "number" && Number.isInteger(o.count) && o.count >= 0 && o.count <= 15 ? o.count : 0;
    return str(o.lessonId) && change ? { ...common, type, lessonId: str(o.lessonId), lessonTitle: str(o.lessonTitle), scheduledAt: str(o.scheduledAt), change, count } : null;
  }
  return null;
}

const countOf = (v: unknown): BadgeCount | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const n = Number(o.unread);
  return Number.isFinite(n) ? { total: Math.max(0, Math.floor(n)), capped: o.capped === true } : null;
};
const unreadOf = (v: unknown) => { const c = countOf(v); return { unread: c ? c.total : 0, capped: c ? c.capped : false }; };

/** The three server counts, or null when the payload is malformed (the caller then keeps its last-good counts). */
export function countsOf(j: Record<string, unknown>): NotificationCounts | null {
  const m = j.messages && typeof j.messages === "object" ? j.messages as Record<string, unknown> : null;
  const events = countOf(j.events), bell = countOf(j.bell);
  if (!m || !events || !bell || !Number.isFinite(Number(m.totalUnread))) return null;
  const s = j.services && typeof j.services === "object" ? j.services as Record<string, unknown> : null;
  return {
    messages: { directUnread: unreadOf(m.directUnread), announcementUnread: unreadOf(m.announcementUnread), totalUnread: Math.max(0, Number(m.totalUnread) || 0), totalCapped: m.totalCapped === true },
    events, bell, ...(s ? { services: { messages: s.messages !== false, ...(Array.isArray(s.games) ? { games: s.games.filter((g): g is string => typeof g === "string") } : {}) } } : {})
  };
}

const headersOf = (token: string) => ({ "x-student-token": token, Authorization: "Bearer " + token });
async function readJson(r: Response): Promise<Record<string, unknown>> {
  try { return (await r.json()) as Record<string, unknown>; } catch { return {}; }
}
function fail(j: Record<string, unknown>, status: number, fallback: string): never {
  throw new MessagesHttpError(typeof j.error === "string" && j.error ? j.error : fallback, status);
}
function requireCounts(j: Record<string, unknown>, status: number): NotificationCounts {
  const counts = countsOf(j);
  if (!counts) fail({}, status, "تعذر تحميل الإشعارات.");
  return counts;
}

/** Lightweight count snapshot (the 15 s poll). Read-only. Throws MessagesHttpError on any failure (never a logout). */
export async function fetchNotificationCounts(token: string): Promise<NotificationCounts> {
  const r = await fetch("/api/student-notifications?view=unread", { headers: headersOf(token) });
  const j = await readJson(r);
  if (!r.ok || !j.ok) fail(j, r.status, "تعذر تحميل الإشعارات.");
  return requireCounts(j, r.status);
}

/** Recent unified items (newest first) + the SAME server counts, from one request. Read-only. */
export async function fetchNotificationCenter(token: string): Promise<NotificationCenterData> {
  const r = await fetch("/api/student-notifications?view=notifications", { headers: headersOf(token) });
  const j = await readJson(r);
  if (!r.ok || !j.ok) fail(j, r.status, "تعذر تحميل الإشعارات.");
  const items = (Array.isArray(j.items) ? j.items : []).map(notificationItemOf).filter((i): i is NotificationItem => i !== null);
  return { items, counts: requireCounts(j, r.status) };
}

/** Acknowledge ONE non-message event (never a message). Returns the server's FRESH counts after the write. */
export async function markNotificationEventRead(token: string, eventId: string): Promise<NotificationCounts> {
  const r = await fetch("/api/student-notifications", { method: "POST", headers: { "Content-Type": "application/json", ...headersOf(token) }, body: JSON.stringify({ action: "markEventRead", eventId }) });
  const j = await readJson(r);
  if (!r.ok || !j.ok) fail(j, r.status, "تعذر تحديث حالة الإشعار.");
  return requireCounts(j, r.status);
}

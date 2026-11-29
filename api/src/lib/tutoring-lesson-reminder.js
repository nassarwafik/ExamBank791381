// Tadris+ TU7 — the AUTOMATIC lesson reminder (owner decision 2026-11-29: «تذكير الحصة قبل ساعة»; docs/enterprise-individual-tutoring-
// tu-plan.md §13). Run by the SAME signed hourly sweep as the assignment reminder (functions/assignment-reminder-sweep.js, triggered by
// .github/workflows/assignment-reminders.yml): no new route, key, schedule or infrastructure.
//
// Who gets one: every student of the lesson's class (home or shared, not archived, not login-disabled — the class-membership rule every
// tutoring route uses), for a lesson that is
//   - stored as a valid lesson of that class, «مخطّطة» (planned: a cancelled or finished lesson is never reminded),
//   - of a class that is still «تعليم فردي» and not archived,
//   - starting within the next hour (0 < start − now ≤ 60 minutes). The sweep runs hourly, so the reminder arrives between a few minutes
//     and an hour before the lesson — the next run would be too late, the previous one too early.
//
// Exactly once per student per lesson TIME: a create-only marker (ETag If-None-Match:*) named by a SHA-256 of lesson, student and the
// scheduled time reserves the reminder BEFORE it is sent. A retried or replayed sweep finds the marker and sends nothing. A lesson moved
// to another time is a new time and is reminded before IT (owner default: no separate «changed» notification). The reminder itself is the
// personal «lesson_reminder» event (the bell); recordEventSafely pushes it with FIXED, generic text (lib/push-notify.js).
//
// Bounded: lessons are listed once per run under one prefix; at most `maxReminders` are reserved per run (the remaining budget of the
// assignment sweep that runs first); a class or a student that cannot be read is counted as failed and never guessed.
const crypto = require("crypto");
const { listJson, downloadJsonOrNull, uploadJsonConditional, isConcurrencyConflict } = require("./platform-storage");
const { isStudentInClass } = require("./class-membership");
const { isTutoringClass } = require("./class-type");
const { normalizeClassStatus } = require("./class-lifecycle");
const { recordEventSafely } = require("./notification-events");
const L = require("./tutoring-lessons");

const UP = "platform/users/", CP = "platform/classes/";
const MARKER_PREFIX = "platform/reminders/lessons/";
const LESSON_REMINDER_LEAD_MS = 60 * 60 * 1000;
const MAX_LESSON_REMINDERS_PER_RUN = 500;

const markerName = (lessonId, studentId, startIso) => MARKER_PREFIX + crypto.createHash("sha256").update("lesson-reminder|" + lessonId + "|" + studentId + "|" + startIso).digest("hex") + ".json";

/** PURE: the lesson's start (ISO) when it should be reminded now, else "". */
function lessonReminderDue(lesson, nowMs) {
  if (!lesson || lesson.status !== "planned") return "";
  const start = Date.parse(String(lesson.scheduledAt || ""));
  if (!Number.isFinite(start) || start <= nowMs || start - nowMs > LESSON_REMINDER_LEAD_MS) return "";
  return new Date(start).toISOString();
}

/** One sweep of the lessons. Never throws for one class's or one student's failure; a listing failure throws (the route answers 503). */
async function runLessonReminderSweep(container, { nowMs = Date.now(), deps = {}, obs = null, maxReminders = MAX_LESSON_REMINDERS_PER_RUN } = {}) {
  const ls = deps.listJson || listJson, dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const upload = deps.uploadJsonConditional || uploadJsonConditional;
  const record = deps.recordEventSafely || recordEventSafely;
  const out = { lessons: 0, considered: 0, reminded: 0, alreadySent: 0, failed: 0, truncated: false };
  // Every stored lesson, then only those due now. Lessons are written only by the lessons route, under their own class
  // (lib/tutoring-lessons.js lessonBlobName); each is validated as a lesson of the class it records, and that class is then read.
  const due = [];
  for (const doc of await ls(container, L.LESSON_PREFIX)) {
    const classId = doc && typeof doc.classId === "string" ? doc.classId : "";
    if (!classId || !L.isLessonDocument(doc, classId)) continue;
    const startIso = lessonReminderDue(doc, nowMs);
    if (startIso) due.push({ lesson: doc, classId, startIso });
  }
  out.lessons = due.length;
  if (!due.length) return out;
  const users = (await ls(container, UP)).filter(u => u && u.role === "student" && u.archived !== true && u.active !== false);
  const classes = new Map();
  let reserved = 0;
  for (const { lesson, classId, startIso } of due) {
    if (!classes.has(classId)) classes.set(classId, await dl(container, CP + classId + ".json").catch(() => undefined));
    const classroom = classes.get(classId);
    if (classroom === undefined) { out.failed++; continue; }                         // unreadable class → never guess; next run retries
    if (!classroom || !isTutoringClass(classroom) || normalizeClassStatus(classroom) === "archived") continue;
    for (const u of users.filter(x => isStudentInClass(x, classId))) {
      out.considered++;
      if (reserved >= maxReminders) { out.truncated = true; continue; }
      const studentId = String(u.userId || "");
      try {
        await upload(container, markerName(lesson.lessonId, studentId, startIso), { schemaVersion: 1, kind: "lesson-reminder", scheduledAt: startIso, reservedAt: new Date(nowMs).toISOString() });
      } catch (e) {
        if (isConcurrencyConflict(e)) { out.alreadySent++; continue; }
        out.failed++; continue;
      }
      reserved++;
      const r = await record(container, { scope: "student", studentId, type: "lesson_reminder", dedupeKey: "lesson-reminder:" + lesson.lessonId + ":" + studentId + ":" + startIso, data: { classId, lessonId: lesson.lessonId, scheduledAt: startIso } }, deps, obs);
      if (r && (r.recorded || r.duplicate)) out.reminded++; else out.failed++;
    }
  }
  return out;
}

module.exports = { LESSON_REMINDER_LEAD_MS, MAX_LESSON_REMINDERS_PER_RUN, MARKER_PREFIX, markerName, lessonReminderDue, runLessonReminderSweep };

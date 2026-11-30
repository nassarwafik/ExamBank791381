// Tadris+ TU11 — telling the students of a tutoring class that a lesson was cancelled or moved (owner decision 2026-11-30: the bell says
// the lesson's title and its time; the phone's lock screen only a fixed, generic line — lib/push-notify.js). One personal
// «lesson_changed» event per student per teacher action: a series action is ONE event («و n حصص بعدها»), never one per lesson.
//
// Who: every student of the class (home or shared, not archived, not login-disabled), the same rule as the lesson reminder. Never throws:
// the lesson change is already saved; a notification that cannot be recorded is logged and counted, never a reason to undo it.
const { listJson } = require("./platform-storage");
const { isStudentInClass } = require("./class-membership");
const { recordEventSafely } = require("./notification-events");

const UP = "platform/users/";

/** Is a change of this lesson worth telling the students? Only a lesson whose time is still ahead (or that has none yet). */
function changeConcernsStudents(scheduledAtIso, nowMs) {
  if (!scheduledAtIso) return true;
  const at = Date.parse(String(scheduledAtIso));
  return !Number.isFinite(at) || at > nowMs;
}

/**
 * Record the event for every student of the class. `change` = "cancelled" | "moved"; `lesson` the lesson (the first one for a series);
 * `count` the later lessons of the series that changed with it; `opKey` identifies this teacher action (a retry records nothing twice).
 */
async function notifyLessonChange(container, { classId, lesson, change, count = 0, opKey }, deps = {}, obs = null) {
  const out = { students: 0, recorded: 0, failed: 0 };
  try {
    const users = (await (deps.listJson || listJson)(container, UP)).filter(u => u && u.role === "student" && u.archived !== true && u.active !== false && isStudentInClass(u, classId));
    const record = deps.recordEventSafely || recordEventSafely;
    for (const u of users) {
      out.students++;
      const studentId = String(u.userId || "");
      const r = await record(container, { scope: "student", studentId, type: "lesson_changed", dedupeKey: "lesson-changed:" + lesson.lessonId + ":" + opKey + ":" + studentId,
        data: { classId, lessonId: lesson.lessonId, change, scheduledAt: change === "moved" ? String(lesson.scheduledAt || "") : "", count } }, deps, obs);
      if (r && (r.recorded || r.duplicate)) out.recorded++; else out.failed++;
    }
  } catch (e) {
    obs?.logWarn?.("tutoring.lesson.change.notify-failed", { classId, message: e && e.message });
    out.failed++;
  }
  return out;
}

module.exports = { notifyLessonChange, changeConcernsStudents };

"use strict";
// H7-3a (docs/enterprise-assistant-route-h73.md §4) — the per-class switch of the student assistant («المساعد التعليمي»), owner decision
// H7-ق1: the class's teacher turns it on for their own class. Stored on the class document as `assistantEnabled: true` only while on (the
// same shape rule as «وضع مختبر المدرسة», lib/class-lab-mode.js): a class without it, and every class stored before H7-3, keeps exactly
// the document it had (no migration). Only the exact boolean `true` reads as ON: anything else — absent, a string, a number, an object —
// is OFF, so an unreadable switch never opens the assistant (fail closed). The switch alone opens nothing either: the school's consent
// recorded by the owner (school-consent.js), the teacher's paid capability in the enforce mode and the exam lock are checked on every
// request (class-access.js, exam-lock.js).

const INVALID_ASSISTANT_SWITCH_MESSAGE = "قيمة تفعيل المساعد التعليمي غير صالحة.";

/** Whether a stored class document has the assistant switched on: only the exact boolean `true`. */
function assistantEnabledOf(classroom) {
  return !!classroom && typeof classroom === "object" && !Array.isArray(classroom) && classroom.assistantEnabled === true;
}

/** A switch value sent by a client: a boolean only. Anything else (absent included) is refused, never guessed. */
function parseAssistantEnabled(input) {
  return typeof input === "boolean" ? { ok: true, value: input } : { ok: false, error: INVALID_ASSISTANT_SWITCH_MESSAGE };
}

/** Writes the switch onto a class document in place: on stores `assistantEnabled: true`, off removes the field. */
function applyAssistantEnabled(classroom, on) {
  if (on === true) classroom.assistantEnabled = true;
  else delete classroom.assistantEnabled;
  return classroom;
}

/** The field a teacher's class row carries: `{ assistantEnabled: true }` when on, nothing when off (every off row keeps its shape). */
const assistantEnabledField = classroom => (assistantEnabledOf(classroom) ? { assistantEnabled: true } : {});

module.exports = { assistantEnabledOf, parseAssistantEnabled, applyAssistantEnabled, assistantEnabledField, INVALID_ASSISTANT_SWITCH_MESSAGE };

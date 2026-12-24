// Tadris+ O4 — «وضع مختبر المدرسة» (school lab mode), a per-class teacher toggle (owner decision 2026-12-23, option (a) of B3's O4;
// docs/enterprise-school-lab-mode-o4.md). For a class whose students sit on shared school computers: the device copy of exam answers the
// server has not received yet is kept in the browser tab only (sessionStorage) instead of on the device. The setting changes no grade,
// no save and no deadline: the server stays the only authority.
//
// Storage: `labMode: true` on the class document. A class without lab mode never carries the field, so every class stored before O4,
// and every class with the mode turned off, keeps exactly the document shape it had (no migration). Any stored value other than the
// boolean `true` reads as OFF: an unreadable setting never shortens how long a student's unsent answers survive on the device.

const INVALID_LAB_MODE_MESSAGE = "قيمة وضع مختبر المدرسة غير صالحة.";

/** Whether a stored class document has lab mode on: only the exact boolean `true`; anything else (absent included) is off. */
function labModeOf(classroom) {
  return !!classroom && typeof classroom === "object" && classroom.labMode === true;
}

/** A lab-mode value sent by a client: a boolean only. Anything else (absent included) is refused, never guessed. */
function parseLabMode(input) {
  return typeof input === "boolean" ? { ok: true, value: input } : { ok: false, error: INVALID_LAB_MODE_MESSAGE };
}

/** Writes the setting onto a class document in place: on stores `labMode: true`, off removes the field (the pre-O4 shape). */
function applyLabMode(classroom, on) {
  if (on === true) classroom.labMode = true;
  else delete classroom.labMode;
  return classroom;
}

/** The field a response carries for a class: `{ labMode: true }` when on, nothing when off (every off payload keeps its shape). */
const labModeField = classroom => (labModeOf(classroom) ? { labMode: true } : {});

module.exports = { labModeOf, parseLabMode, applyLabMode, labModeField, INVALID_LAB_MODE_MESSAGE };

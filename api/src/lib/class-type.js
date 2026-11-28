// Tadris+ TU1 — the type of a class: «صف عادي» (regular) or «تعليم فردي» (tutoring). docs/enterprise-individual-tutoring-tu-plan.md §3.1.
//
// The type is chosen when the class is created and can be changed later in both directions. Nothing is deleted when it changes:
// a tutoring class turned regular keeps its lessons, which only stop being reachable until it is turned back.
//
// Storage: `classType: "tutoring"` on the class document. A regular class never carries the field, so every class created before
// TU1, and every regular class created after it, keeps exactly the document shape it had. Any stored value other than "tutoring"
// reads as regular: the tutoring features (lessons, return for revision) fail closed.

const CLASS_TYPES = Object.freeze(["regular", "tutoring"]);
const NOT_TUTORING_MESSAGE = "هذه الميزة متاحة في صفوف التعليم الفردي فقط.";
const INVALID_TYPE_MESSAGE = "نوع الصف غير صالح.";

/** The type of a stored class document: "tutoring" only for the exact stored value, otherwise "regular". */
function classTypeOf(classroom) {
  return classroom && typeof classroom === "object" && classroom.classType === "tutoring" ? "tutoring" : "regular";
}

const isTutoringClass = classroom => classTypeOf(classroom) === "tutoring";

/**
 * A class type sent by a client. Omitted (undefined / null / "") means regular, for older clients; any other value must be one of
 * CLASS_TYPES exactly. Returns { ok: true, value } or { ok: false, error }: an unknown value is refused, never guessed.
 */
function parseClassType(input, { allowMissing = true } = {}) {
  if (input === undefined || input === null || input === "") return allowMissing ? { ok: true, value: "regular" } : { ok: false, error: INVALID_TYPE_MESSAGE };
  if (typeof input === "string" && CLASS_TYPES.includes(input)) return { ok: true, value: input };
  return { ok: false, error: INVALID_TYPE_MESSAGE };
}

/** Writes the type onto a class document in place: "tutoring" stores the field, "regular" removes it. */
function applyClassType(classroom, classType) {
  if (classType === "tutoring") classroom.classType = "tutoring";
  else delete classroom.classType;
  return classroom;
}

/** The refusal of a tutoring-only feature on a regular class (the server decides; hiding a button is presentation only). */
function notTutoringResponse() {
  return { status: 409, jsonBody: { ok: false, code: "NOT_TUTORING_CLASS", error: NOT_TUTORING_MESSAGE } };
}

module.exports = { CLASS_TYPES, classTypeOf, isTutoringClass, parseClassType, applyClassType, notTutoringResponse, NOT_TUTORING_MESSAGE };

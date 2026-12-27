"use strict";
// H7-3a (docs/enterprise-assistant-route-h73.md §5) — may the student assistant serve the students of ONE class right now? The class
// part of the request flow that the student route (H7-3b) runs on every request, after the student session and before the exam lock:
//
//   1. the class exists, is a document and is not archived;
//   2. its teacher switched the assistant on for it (class-setting.js: only the exact boolean true) — checked in EVERY access mode,
//      legacy and observe included: the switch is the class's own setting, not a capability, so it never opens by default;
//   3. the paid capability «learning.assistant.use» of the class's teacher — asked only while the owner's access mode is ENFORCE, by the
//      same rule as the students' other services (student-services.js): legacy and observe never block a capability, and a teacher
//      who predates the console holds legacy-full; in legacy and observe the switch of step 2 is still required;
//   4. the school's consent recorded by the owner (school-consent.js) for the school stamped on the class — in EVERY access mode.
//
// FAIL CLOSED: anything this module cannot read with certainty refuses. A storage error, an unreadable access mode or an untrusted
// access revision → ASSISTANT_UNAVAILABLE (the route answers 503). It decides nothing about the student (membership, entitlement, the
// exam lock and the limits are the route's), calls no provider and writes nothing.
//
// → one frozen { open, code, reason }:
//   { open: true,  code: null,                        reason: "OPEN" }
//   { open: false, code: "ASSISTANT_DISABLED",        reason: CLASS_MISSING | CLASS_ARCHIVED | CLASS_NOT_ENABLED | CAPABILITY_OFF }
//   { open: false, code: "ASSISTANT_CONSENT_MISSING", reason: one of CONSENT_MISSING_REASONS }
//   { open: false, code: "ASSISTANT_UNAVAILABLE",     reason: CLASS_ID_INVALID | CLASS_UNREADABLE | STORAGE_ERROR | ACCESS_UNAVAILABLE }
// The result carries no name, id or title: it is safe to log and to return.
const storage = require("../platform-storage");
const { normalizeClassStatus } = require("../class-lifecycle");
const { readAccessMode } = require("../access/access-mode");
const { resolveTeacherAccess } = require("../access/resolver");
const { readTeacherAccount } = require("../identity/teacher-accounts");
const { isTeacherAccountId, LEGACY_TEACHER_ACCOUNT_ID } = require("../identity/teacher-token");
const { legacyDataOwner } = require("../teacher-tenancy");
const { assistantEnabledOf } = require("./class-setting");
const { CONSENT_MISSING_REASONS, classConsentGap } = require("./school-consent");

/** The paid capability (a teacher capability, outside every published teaching preset) that the class's teacher must hold. */
const ASSISTANT_CAPABILITY = "learning.assistant.use";
const DISABLED_REASONS = Object.freeze(["CLASS_MISSING", "CLASS_ARCHIVED", "CLASS_NOT_ENABLED", "CAPABILITY_OFF"]);
const UNAVAILABLE_REASONS = Object.freeze(["CLASS_ID_INVALID", "CLASS_UNREADABLE", "STORAGE_ERROR", "ACCESS_UNAVAILABLE"]);
const CODES = Object.freeze({ disabled: "ASSISTANT_DISABLED", consent: "ASSISTANT_CONSENT_MISSING", unavailable: "ASSISTANT_UNAVAILABLE" });

const freeze = (code, reasons) => Object.fromEntries(reasons.map(reason => [reason, Object.freeze({ open: false, code, reason })]));
const RESULTS = Object.freeze({
  ...freeze(CODES.disabled, DISABLED_REASONS), ...freeze(CODES.consent, CONSENT_MISSING_REASONS), ...freeze(CODES.unavailable, UNAVAILABLE_REASONS)
});
const OPEN = Object.freeze({ open: true, code: null, reason: "OPEN" });

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * The class's teacher, by the rule of the students' other services (student-services.js): its stamped ownerId, else the operator's
 * LEGACY_DATA_OWNER, else the imported workspace. null for an identity that is not a managed account (a BUILDER_USERS teacher).
 */
function classTeacher(classroom, env) {
  const owner = typeof classroom.ownerId === "string" && classroom.ownerId ? classroom.ownerId : (legacyDataOwner(env) || LEGACY_TEACHER_ACCOUNT_ID);
  return isTeacherAccountId(owner) ? owner : null;
}

/**
 * The capability gap of the class's teacher under the enforce mode's rule: null (held) or "CAPABILITY_OFF". An identity that predates
 * the Owner Console (not a managed account id, or no stored account) holds legacy-full — every teacher capability — exactly as its own
 * teacher sessions do (resolver.js, D7) and as student-services.js serves its students. Throws when it cannot be decided.
 */
async function teacherHoldsCapability(container, classroom, deps, env) {
  const owner = classTeacher(classroom, env);
  if (!owner) return null;
  const account = await readTeacherAccount(container, owner, deps);
  if (!account) return null;
  const access = await resolveTeacherAccess({ am: "managed", sub: owner, accessRevisionId: account.accessRevisionId || null }, { ...deps, container });
  return access.capabilities.includes(ASSISTANT_CAPABILITY) ? null : "CAPABILITY_OFF";
}

/**
 * input { container, classId }   classId: the class the route resolved from the student's own session (never a body value)
 * deps  { downloadJsonOrNull, env }   test seams; production uses platform-storage and process.env
 * Never throws.
 */
async function decideClassAssistantAccess(input, deps = {}) {
  const { container, classId } = isDoc(input) ? input : {};
  if (typeof classId !== "string" || !SAFE_ID.test(classId)) return RESULTS.CLASS_ID_INVALID;
  const d = isDoc(deps) ? deps : {};
  const env = d.env || process.env;
  const dl = d.downloadJsonOrNull || storage.downloadJsonOrNull;
  const reads = { ...d, downloadJsonOrNull: dl };
  let classroom;
  try { classroom = await dl(container, "platform/classes/" + classId + ".json"); } catch { return RESULTS.STORAGE_ERROR; }
  if (classroom === null || classroom === undefined) return RESULTS.CLASS_MISSING;
  if (!isDoc(classroom) || (classroom.classId !== undefined && String(classroom.classId) !== classId)) return RESULTS.CLASS_UNREADABLE;
  if (normalizeClassStatus(classroom) === "archived") return RESULTS.CLASS_ARCHIVED;
  if (!assistantEnabledOf(classroom)) return RESULTS.CLASS_NOT_ENABLED;
  let mode;
  try { mode = (await readAccessMode(container, reads)).mode; } catch { return RESULTS.ACCESS_UNAVAILABLE; }
  if (mode === "enforce") {
    let gap;
    try { gap = await teacherHoldsCapability(container, classroom, reads, env); } catch { return RESULTS.ACCESS_UNAVAILABLE; }
    if (gap) return RESULTS[gap];
  }
  let consentGap;
  try { consentGap = await classConsentGap(container, classroom, reads); } catch { return RESULTS.STORAGE_ERROR; }
  return consentGap ? RESULTS[consentGap] : OPEN;
}

module.exports = { ASSISTANT_CAPABILITY, CODES, DISABLED_REASONS, UNAVAILABLE_REASONS, decideClassAssistantAccess };

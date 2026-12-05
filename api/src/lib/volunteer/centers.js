const crypto = require("crypto");
const storage = require("../platform-storage");
const { isSafeId, cleanText } = require("../roster-input");
const { ACCOUNT_ID_RE } = require("../identity/teacher-token");
const { isSchoolId } = require("../schools");

// TV1 — «تطوعي+»: the VOLUNTEER CENTER, the one document the module's scope is read from (docs/enterprise-volunteer-tv-plan.md §5.1).
//
//   platform/volunteer/centers/<vc_16hex>.json
//   { schemaVersion: 1, centerId, schoolId, label, status: "active",
//     officers: [{ accountId, addedAt, addedBy }],                 // «مسؤول التطوع»: console teacher accounts, the whole center
//     classes:  [{ classId, gradeLevel: 10|11|12, addedAt, addedBy }],   // the center's classes, ordinary classes owned by their teacher
//     year: { label, startsOn: "YYYY-MM-DD", endsOn: "YYYY-MM-DD" },
//     createdAt, createdBy, updatedAt }
//   platform/volunteer/schools/<schoolId>.json  { schemaVersion: 1, schoolId, centerId }   CREATE-ONLY: one center per school (ق2)
//   platform/volunteer/classes/<classId>.json   { schemaVersion: 1, classId, centerId }    CREATE-ONLY: a class is in ONE center
//     A class counts only when the center lists it AND its pointer names that center (the Bagrut homeroom rule).
//
// ONLY THE OWNER writes these documents (functions/owner-volunteer.js: owner session, recent step-up, strict audit before the write).
// The school link says which school the center serves; like everything about schools in Tadris+ it GRANTS NOTHING (خ2): the class
// list is explicit, and a class added to the school later does not join the center by itself. Nothing about the scope lives in a token,
// in a teacher account or in a class document.

const VOLUNTEER_PREFIX = "platform/volunteer/";
const CENTER_PREFIX = VOLUNTEER_PREFIX + "centers/";
const SCHOOL_POINTER_PREFIX = VOLUNTEER_PREFIX + "schools/";
const CLASS_POINTER_PREFIX = VOLUNTEER_PREFIX + "classes/";
const DATA_PREFIX = VOLUNTEER_PREFIX + "data/";
const CENTER_ID_RE = /^vc_[a-f0-9]{16}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const GRADE_LEVELS = Object.freeze([10, 11, 12]);
const MAX_LABEL = 80, MAX_CLASSES = 120, MAX_OFFICERS = 10, MAX_YEAR_LABEL = 20;

const isCenterId = id => typeof id === "string" && CENTER_ID_RE.test(id);
/** An officer is an account the Owner Console issued ("t_" + 16 hex): never the imported shared workspace, never a legacy id. */
const isOfficerAccountId = id => typeof id === "string" && ACCOUNT_ID_RE.test(id);
const isGradeLevel = v => GRADE_LEVELS.includes(v);
const centerDocName = id => { if (!isCenterId(id)) throw new Error("Invalid center id."); return CENTER_PREFIX + id + ".json"; };
const schoolPointerName = schoolId => { if (!isSchoolId(schoolId)) throw new Error("Invalid school id."); return SCHOOL_POINTER_PREFIX + schoolId + ".json"; };
const classPointerName = classId => { if (!isSafeId(classId)) throw new Error("Invalid class id."); return CLASS_POINTER_PREFIX + classId + ".json"; };
/** Every document of a center's data lives under this prefix (lib/volunteer/* only). */
const centerDataPrefix = centerId => { if (!isCenterId(centerId)) throw new Error("Invalid center id."); return DATA_PREFIX + centerId + "/"; };
const newCenterId = () => "vc_" + crypto.randomBytes(8).toString("hex");
const normalizeCenterLabel = v => cleanText(v).slice(0, MAX_LABEL);

function validDate(v) {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
/** A school year: a short label and two real dates, the end after the start and within 400 days. → the year or null. */
function normalizeYear(input) {
  if (!input || typeof input !== "object") return null;
  const label = cleanText(input.label).slice(0, MAX_YEAR_LABEL);
  const startsOn = String(input.startsOn || ""), endsOn = String(input.endsOn || "");
  if (!label || !validDate(startsOn) || !validDate(endsOn) || endsOn <= startsOn) return null;
  if ((Date.parse(endsOn) - Date.parse(startsOn)) / 86400000 > 400) return null;
  return { label, startsOn, endsOn };
}

/** Whether a stored document is a center this code understands. Anything else is treated as absent by the readers (fail closed). */
function validCenter(doc, id) {
  if (!doc || typeof doc !== "object" || doc.schemaVersion !== 1 || doc.centerId !== id || !isCenterId(id)) return false;
  if (typeof doc.label !== "string" || !doc.label || doc.status !== "active" || !isSchoolId(doc.schoolId)) return false;
  if (!normalizeYear(doc.year) || !Array.isArray(doc.classes) || !Array.isArray(doc.officers)) return false;
  const classes = doc.classes.map(c => c && c.classId), accounts = doc.officers.map(o => o && o.accountId);
  if (!classes.every(isSafeId) || new Set(classes).size !== classes.length) return false;
  if (!doc.classes.every(c => isGradeLevel(c.gradeLevel))) return false;
  return accounts.every(isOfficerAccountId) && new Set(accounts).size === accounts.length;
}

/** The center, or null when it does not exist or is not valid. A storage error propagates (the caller answers 503, never data). */
async function readCenter(container, id, deps = {}) {
  if (!isCenterId(id)) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, centerDocName(id));
  return validCenter(doc, id) ? doc : null;
}

/** Every valid center (one per school). */
async function listCenters(container, deps = {}) {
  const docs = await (deps.listJson || storage.listJson)(container, CENTER_PREFIX);
  return docs.filter(d => d && validCenter(d, d.centerId)).sort((a, b) => a.label.localeCompare(b.label, "ar") || a.centerId.localeCompare(b.centerId));
}

/** The center entry of `classId` RIGHT NOW: listed by the center and pointed at by its create-only pointer. → entry or null. */
async function centerClassEntry(container, center, classId, deps = {}) {
  if (!isSafeId(classId)) return null;
  const entry = center.classes.find(c => c.classId === classId);
  if (!entry) return null;
  const pointer = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, classPointerName(classId));
  return pointer && pointer.schemaVersion === 1 && pointer.classId === classId && pointer.centerId === center.centerId ? entry : null;
}

const isOfficerOf = (center, accountId) => isOfficerAccountId(accountId) && center.officers.some(o => o.accountId === accountId);

function mutateCenter(container, id, mutate) {
  return storage.mutateJsonWithRetry(container, centerDocName(id), current => {
    if (!validCenter(current, id)) { const e = new Error("CENTER_NOT_FOUND"); e.code = "CENTER_NOT_FOUND"; throw e; }
    return mutate(current);
  });
}

module.exports = {
  VOLUNTEER_PREFIX, CENTER_PREFIX, SCHOOL_POINTER_PREFIX, CLASS_POINTER_PREFIX, DATA_PREFIX, CENTER_ID_RE, GRADE_LEVELS, MAX_CLASSES, MAX_OFFICERS,
  isCenterId, isOfficerAccountId, isGradeLevel, centerDocName, schoolPointerName, classPointerName, centerDataPrefix, newCenterId,
  normalizeCenterLabel, normalizeYear, validDate, validCenter, readCenter, listCenters, centerClassEntry, isOfficerOf, mutateCenter
};

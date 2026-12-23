const crypto = require("crypto");
const storage = require("../platform-storage");
const { isSafeId, cleanText } = require("../roster-input");
const { ACCOUNT_ID_RE } = require("../identity/teacher-token");

// BGR2 — «بجروتي+»: the COHORT, the one document the layer scope is read from (docs/enterprise-bagrut-bgr-plan.md §4.1, §4.2).
//
//   platform/bagrut/cohorts/<bc_16hex>.json
//   { schemaVersion: 1, cohortId, label, graduationYear, schoolId (display only), ruleSetId: null,
//     homerooms:    [{ classId, addedAt, addedBy }],      // the cohort's homeroom classes — ordinary classes, owned by their teacher
//     coordinators: [{ accountId, addedAt, addedBy }],    // console teacher accounts that may read the whole layer
//     principals?:  [{ accountId, addedAt, addedBy }],    // BGR35: accounts that read the layer's COUNTS only (no student, no grade)
//     subjectTeachers?: [{ accountId, subjectIds, addedAt, addedBy }],   // BGR36: accounts that read and enter the grades of THEIR
//                                                         // subjects' questionnaires only, for every student of the layer
//     twoPersonActivation?: boolean,                      // BGR37: activating a rule set needs a SECOND coordinator's approval
//     twoPersonImport?: boolean,                          // BGR41: applying an import batch needs a SECOND coordinator's approval
//     coordinatorBuild?: boolean,                         // BGR44: the layer's coordinators may build it (functions/bagrut-build.js)
//     status: "active" | "archived", createdAt, createdBy, updatedAt, archivedAt?, archivedBy? }
//   BGR30: an ARCHIVED cohort (a layer that graduated) is read as before and written by nobody: every teacher write is refused
//   (lib/bagrut/scope.js, `write`). Nothing is deleted. Only the owner archives and restores it (functions/owner-bagrut.js).
//   platform/bagrut/homerooms/<classId>.json   { schemaVersion: 1, classId, cohortId }
//     CREATE-ONLY pointer: a class is the homeroom of at most ONE cohort by construction (two owners' requests cannot both win).
//     A homeroom counts only when the cohort lists it AND its pointer names that cohort.
//
// THE OWNER writes these documents (functions/owner-bagrut.js: owner session, recent step-up, strict audit before the write). BGR44:
// where the owner turned `coordinatorBuild` on, a coordinator of that layer adds a NEW homeroom class and sets its subject teachers
// (functions/bagrut-build.js) — never the switch itself, the coordinators, the principals or the layer's status.
// They are read on every request, so removing a coordinator or a homeroom takes effect on the next request. Nothing about the scope
// lives in a session token, in a teacher account or in a class document: the class and student documents keep their exact shape.
//
// A «layer» here is a COHORT (a graduation year): Bagrut grades accumulate over grades 10–12, so the cohort is the stable entity.
// The school link is presentation only (P4-C): it grants nothing.

const BAGRUT_PREFIX = "platform/bagrut/";
const COHORT_PREFIX = BAGRUT_PREFIX + "cohorts/";
const HOMEROOM_PREFIX = BAGRUT_PREFIX + "homerooms/";
const COHORT_ID_RE = /^bc_[a-f0-9]{16}$/;
const CLASS_REQUEST_ID_RE = /^cr_[a-f0-9]{16}$/;
const COHORT_STATUSES = ["active", "archived"];
const MAX_LABEL = 80, MAX_HOMEROOMS = 40, MAX_COORDINATORS = 10, MAX_PRINCIPALS = 5, MAX_SUBJECT_TEACHERS = 30, MAX_TEACHER_SUBJECTS = 10, MAX_CLASS_REQUESTS = 20, MIN_YEAR = 2020, MAX_YEAR = 2100;

const isCohortId = id => typeof id === "string" && COHORT_ID_RE.test(id);
/** A coordinator is an account the Owner Console issued ("t_" + 16 hex): never the imported shared workspace, never a legacy id. */
const isCoordinatorAccountId = id => typeof id === "string" && ACCOUNT_ID_RE.test(id);
const cohortDocName = id => { if (!isCohortId(id)) throw new Error("Invalid cohort id."); return COHORT_PREFIX + id + ".json"; };
const homeroomPointerName = classId => { if (!isSafeId(classId)) throw new Error("Invalid class id."); return HOMEROOM_PREFIX + classId + ".json"; };
const newCohortId = () => "bc_" + crypto.randomBytes(8).toString("hex");
const normalizeCohortLabel = v => cleanText(v).slice(0, MAX_LABEL);
const validGraduationYear = v => (Number.isInteger(v) && v >= MIN_YEAR && v <= MAX_YEAR ? v : null);

/** Whether a stored document is a cohort this code understands. Anything else is treated as absent by the readers (fail closed). */
function validCohort(doc, id) {
  if (!doc || typeof doc !== "object" || doc.schemaVersion !== 1 || doc.cohortId !== id || !isCohortId(id)) return false;
  if (typeof doc.label !== "string" || !doc.label || validGraduationYear(doc.graduationYear) === null || !COHORT_STATUSES.includes(doc.status)) return false;
  if (!Array.isArray(doc.homerooms) || !Array.isArray(doc.coordinators)) return false;
  if (doc.twoPersonActivation !== undefined && typeof doc.twoPersonActivation !== "boolean") return false;   // BGR37: never read as «off»
  if (doc.twoPersonImport !== undefined && typeof doc.twoPersonImport !== "boolean") return false;           // BGR41: never read as «off»
  if (doc.coordinatorBuild !== undefined && typeof doc.coordinatorBuild !== "boolean") return false;         // BGR44: never guessed
  const classes = doc.homerooms.map(h => h && h.classId), accounts = doc.coordinators.map(c => c && c.accountId);
  if (!classes.every(isSafeId) || new Set(classes).size !== classes.length) return false;
  if (!accounts.every(isCoordinatorAccountId) || new Set(accounts).size !== accounts.length) return false;
  // BGR45: the coordinators' requests to bring an EXISTING class into the layer; the owner alone answers them.
  if (doc.classRequests !== undefined) {
    if (!Array.isArray(doc.classRequests) || doc.classRequests.length > MAX_CLASS_REQUESTS) return false;
    const requests = doc.classRequests.map(r => r && r.requestId);
    if (!requests.every(id => typeof id === "string" && CLASS_REQUEST_ID_RE.test(id)) || new Set(requests).size !== requests.length) return false;
    if (!doc.classRequests.every(r => isCoordinatorAccountId(r.accountId) && typeof r.className === "string" && r.className)) return false;
  }
  // BGR35: the principals are optional (a cohort written before them has none); a list this code does not understand makes the whole
  // cohort unreadable — never «no principal» and never «any principal».
  if (doc.principals !== undefined) {
    if (!Array.isArray(doc.principals) || doc.principals.length > MAX_PRINCIPALS) return false;
    const principals = doc.principals.map(x => x && x.accountId);
    if (!principals.every(isCoordinatorAccountId) || new Set(principals).size !== principals.length) return false;
  }
  // BGR36: the subject teachers, the same way — and each one's subjects a non-empty list of distinct ids.
  if (doc.subjectTeachers === undefined) return true;
  if (!Array.isArray(doc.subjectTeachers) || doc.subjectTeachers.length > MAX_SUBJECT_TEACHERS) return false;
  const teachers = doc.subjectTeachers.map(x => x && x.accountId);
  if (!teachers.every(isCoordinatorAccountId) || new Set(teachers).size !== teachers.length) return false;
  return doc.subjectTeachers.every(x => validSubjectIds(x.subjectIds));
}

/** A subject teacher's subjects: 1 to 10 distinct safe ids (whether the active rules know them is asked where they are used). */
function validSubjectIds(ids) {
  return Array.isArray(ids) && ids.length >= 1 && ids.length <= MAX_TEACHER_SUBJECTS && ids.every(isSafeId) && new Set(ids).size === ids.length;
}

/** The cohort, or null when it does not exist or is not valid. A storage error propagates (the caller answers 503, never data). */
async function readCohort(container, id, deps = {}) {
  if (!isCohortId(id)) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, cohortDocName(id));
  return validCohort(doc, id) ? doc : null;
}

/** Every valid cohort (there are few: one per graduation year of a school). */
async function listCohorts(container, deps = {}) {
  const docs = await (deps.listJson || storage.listJson)(container, COHORT_PREFIX);
  return docs.filter(d => d && validCohort(d, d.cohortId)).sort((a, b) => a.graduationYear - b.graduationYear || a.cohortId.localeCompare(b.cohortId));
}

/** Whether `classId` is a homeroom of this cohort RIGHT NOW: listed by the cohort and pointed at by its create-only pointer. */
async function isHomeroomOf(container, cohort, classId, deps = {}) {
  if (!isSafeId(classId) || !cohort.homerooms.some(h => h.classId === classId)) return false;
  const pointer = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, homeroomPointerName(classId));
  return Boolean(pointer && pointer.schemaVersion === 1 && pointer.classId === classId && pointer.cohortId === cohort.cohortId);
}

const isCoordinatorOf = (cohort, accountId) => isCoordinatorAccountId(accountId) && cohort.coordinators.some(c => c.accountId === accountId);
/** BGR35: the layer's principals (read only, counts only). A cohort without the list has none. */
const principalsOf = cohort => (Array.isArray(cohort.principals) ? cohort.principals : []);
const isPrincipalOf = (cohort, accountId) => isCoordinatorAccountId(accountId) && principalsOf(cohort).some(c => c.accountId === accountId);
/** BGR36: the layer's subject teachers; the entry of one account (its subjects), or null. */
const subjectTeachersOf = cohort => (Array.isArray(cohort.subjectTeachers) ? cohort.subjectTeachers : []);
/** BGR37: whether activating the layer's rules needs a second coordinator (off unless the owner turned it on). */
const twoPersonActivation = cohort => cohort.twoPersonActivation === true;
/** BGR41: whether applying an import batch needs a second coordinator (off unless the owner turned it on). */
const twoPersonImport = cohort => cohort.twoPersonImport === true;
/** BGR44: whether the layer's coordinators may build it (off unless the owner turned it on). */
const coordinatorBuild = cohort => cohort.coordinatorBuild === true;
/** BGR45: the requests to bring an existing class into the layer (none in a cohort written before them). */
const classRequestsOf = cohort => (Array.isArray(cohort.classRequests) ? cohort.classRequests : []);
const newClassRequestId = () => "cr_" + crypto.randomBytes(8).toString("hex");
const subjectTeacherOf = (cohort, accountId) => (isCoordinatorAccountId(accountId) && subjectTeachersOf(cohort).find(c => c.accountId === accountId)) || null;

function mutateCohort(container, id, mutate) {
  return storage.mutateJsonWithRetry(container, cohortDocName(id), current => {
    if (!validCohort(current, id)) { const e = new Error("COHORT_NOT_FOUND"); e.code = "COHORT_NOT_FOUND"; throw e; }
    return mutate(current);
  });
}

module.exports = {
  MAX_CLASS_REQUESTS, classRequestsOf, newClassRequestId, COHORT_STATUSES, BAGRUT_PREFIX, COHORT_PREFIX, HOMEROOM_PREFIX, COHORT_ID_RE, MAX_HOMEROOMS, MAX_COORDINATORS, MAX_PRINCIPALS, MAX_SUBJECT_TEACHERS, MAX_TEACHER_SUBJECTS, validSubjectIds, isCohortId, isCoordinatorAccountId, cohortDocName,
  homeroomPointerName, newCohortId, normalizeCohortLabel, validGraduationYear, validCohort, readCohort, listCohorts, isHomeroomOf, isCoordinatorOf, isPrincipalOf, principalsOf, subjectTeachersOf, subjectTeacherOf, twoPersonActivation, twoPersonImport, coordinatorBuild, mutateCohort
};

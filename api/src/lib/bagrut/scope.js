const storage = require("../platform-storage");
const { isSafeId } = require("../roster-input");
const { isStudentInClass, studentClassIds } = require("../class-membership");
const { readCohort, listCohorts, isHomeroomOf, isCoordinatorOf, isCoordinatorAccountId, isCohortId, homeroomPointerName } = require("./cohorts");
const { readTeacherMfa, hasStepUp, STEP_UP_WINDOW_MS } = require("../identity/teacher-mfa");

// BGR2 — «بجروتي+»: THE scope decision of the module (docs/enterprise-bagrut-bgr-plan.md §4.1). Every teacher route of the module
// calls resolveBagrutScope and reads nothing of a student before it answers; no other code decides who may read Bagrut data.
//
// It is a NEW scope BESIDE teacher tenancy, and changes none of it: lib/teacher-tenancy.js, class-membership.js and
// student-class-access.js are not edited, canAccessDocument is not widened, and no existing route calls this file
// (api/tests/bagrut-scope-bgr2.test.js holds all three, and compares every existing route's answers with and without a grant).
//
// The decision, in this order, on every request:
//   1. the session is a console-issued managed account ("t_" + 16 hex). Older identities never enter the module       → 403
//      (the capability was already asked by the route: requireCapability comes first, so an account without it gets its 403)
//   2. the cohort document exists and is valid (it is read now: nothing about the scope is cached or carried in a token) → else 404
//   3. the request names its scope:
//        layer     the account is one of the cohort's coordinators                                                    → else 404
//                  AND this SESSION passed the second factor within the window                                         → else 403
//                  → every homeroom class of the cohort
//        homeroom  the class is a homeroom of the cohort (listed and pointed at) AND its document's stamped ownerId
//                  equals the account exactly — a class without ownerId (pre-tenancy, shared) is never accepted         → else 404
//                  → that class only
//      anything else                                                                                                  → 404
//   A refusal for «not yours» is the SAME 404 as «does not exist»: existence is not disclosed (the tenancy rule).
//   A storage error is thrown to the route, which answers 503 — never data, never «not found».
//
// The capability protects nothing by itself (in the «legacy» and «observe» access modes no capability is enforced, and
// «legacy-full» holds every one): THIS scope is enforced in every mode.

const CLASS_PREFIX = "platform/classes/", USER_PREFIX = "platform/users/";
const NO_STORE = { "Cache-Control": "no-store", "Pragma": "no-cache" };
const refusal = (status, code, error) => ({ ok: false, response: { status, headers: NO_STORE, jsonBody: { ok: false, code, error } } });
const notFound = () => refusal(404, "BAGRUT_NOT_FOUND", "غير موجود.");
const accountRequired = () => refusal(403, "BAGRUT_ACCOUNT_REQUIRED", "هذا القسم متاح لحسابات المعلّمين التي أنشأها مالك المنصة فقط.");
const stepUpRequired = () => refusal(403, "BAGRUT_STEP_UP_REQUIRED", "فتح علامات الطبقة يتطلب إدخال رمز التحقق.");

/** The module's account: a verified MANAGED session of a console-issued account. Never a shared, BUILDER_USERS or t_legacy identity. */
function bagrutAccountOf(user) {
  return user && user.am === "managed" && isCoordinatorAccountId(user.sub) ? user.sub : null;
}

/** A homeroom class document the account owns: it exists, is that class, and carries the account as its STAMPED owner. */
function ownsClassroom(classroom, classId, account) {
  return Boolean(classroom && typeof classroom === "object" && String(classroom.classId || "") === classId && typeof classroom.ownerId === "string" && classroom.ownerId === account);
}

/**
 * → { ok: true, via: "layer" | "homeroom", account, cohort, classIds } | { ok: false, response }.
 * `request` = { cohortId, scope, classId }; `nowMs` is the server clock; `window` the step-up window a layer request needs.
 */
async function resolveBagrutScope(user, request, { container, nowMs, deps = {}, window = STEP_UP_WINDOW_MS }) {
  const account = bagrutAccountOf(user);
  if (!account) return accountRequired();
  const cohortId = String((request && request.cohortId) || "");
  if (!isCohortId(cohortId)) return notFound();
  const cohort = await readCohort(container, cohortId, deps);
  if (!cohort) return notFound();
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;

  if (request.scope === "layer") {
    if (!isCoordinatorOf(cohort, account)) return notFound();
    const mfa = await readTeacherMfa(container, account, deps);
    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();
    const classIds = [];
    for (const h of cohort.homerooms) if (await isHomeroomOf(container, cohort, h.classId, deps)) classIds.push(h.classId);
    return { ok: true, via: "layer", account, cohort, classIds };
  }

  if (request.scope === "homeroom") {
    const classId = String(request.classId || "");
    if (!isSafeId(classId) || !(await isHomeroomOf(container, cohort, classId, deps))) return notFound();
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    if (!ownsClassroom(classroom, classId, account)) return notFound();
    return { ok: true, via: "homeroom", account, cohort, classIds: [classId] };
  }

  return notFound();
}

/**
 * What the module reads of a student document that belongs to another teacher's space: a FIXED projection, built here and nowhere
 * else. Never a credential, a session, a photo, a class list, an assignment or the identity number (BGR2 shows none).
 */
function bagrutStudentView(student, classId) {
  return { userId: String(student.userId || ""), displayName: String(student.displayName || ""), classId };
}

/**
 * The student CARD's projection (BGR3, owner decision 4): the list's fields plus the identity number, shown on one student's card —
 * never in a list of the layer. Built here and nowhere else.
 */
function bagrutStudentCardView(student, classId) {
  return { ...bagrutStudentView(student, classId), identityNumber: String(student.identityNumber || "") };
}

/**
 * ONE student of the scope → { student, classId } (the student's document and the scope class the student is in), or null when
 * the student is not a member of any class of the scope — «not yours» and «does not exist» are the same answer.
 */
async function readScopeStudent(container, scope, studentId, deps = {}) {
  if (!isSafeId(studentId)) return null;
  const student = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, USER_PREFIX + studentId + ".json");
  if (!student || student.role !== "student" || String(student.userId || "") !== studentId) return null;
  const classId = scope.classIds.find(id => isStudentInClass(student, id));
  return classId ? { student, classId } : null;
}

/**
 * The students of the scope's classes. The class document's `studentIds` is only a list of CANDIDATES (it is an index, never an
 * authority — lib/class-roster-index.js): each candidate's own document decides, with the platform's one membership predicate.
 * → [{ classId, name, students: [view] }], classes in the scope's order, students by name.
 */
async function readScopeRoster(container, scope, deps = {}) {
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const out = [];
  for (const classId of scope.classIds) {
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    if (!classroom || String(classroom.classId || "") !== classId) continue;      // a homeroom whose class is gone shows nothing
    const candidates = [...new Set((Array.isArray(classroom.studentIds) ? classroom.studentIds : []).filter(isSafeId))];
    const docs = await storage.mapConcurrent(candidates, storage.getReadConcurrency(), id => dl(container, USER_PREFIX + id + ".json"));
    const students = [];
    docs.forEach((student, i) => {
      if (student && student.role === "student" && String(student.userId || "") === candidates[i] && isStudentInClass(student, classId)) students.push(bagrutStudentView(student, classId));
    });
    students.sort((a, b) => a.displayName.localeCompare(b.displayName, "ar") || a.userId.localeCompare(b.userId));
    out.push({ classId, name: String(classroom.name || ""), students });
  }
  return out;
}

/**
 * The cohorts an account can name, for its own entry screen: as a coordinator (whether this session still needs the second factor)
 * and as the owner of homeroom classes. Reads the few cohort documents and, for the homerooms, the class documents.
 */
async function listAccountScopes(user, { container, nowMs, deps = {} }) {
  const account = bagrutAccountOf(user);
  if (!account) return accountRequired();
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const cohorts = await listCohorts(container, deps);
  let mfa = null, mfaRead = false;
  const out = [];
  for (const cohort of cohorts) {
    const entry = { cohortId: cohort.cohortId, label: cohort.label, graduationYear: cohort.graduationYear, layer: null, homerooms: [] };
    if (isCoordinatorOf(cohort, account)) {
      if (!mfaRead) { mfa = await readTeacherMfa(container, account, deps); mfaRead = true; }
      entry.layer = { steppedUp: hasStepUp(mfa, user.sid, nowMs) };
    }
    for (const h of cohort.homerooms) {
      const classroom = await dl(container, CLASS_PREFIX + h.classId + ".json");
      if (ownsClassroom(classroom, h.classId, account) && await isHomeroomOf(container, cohort, h.classId, deps)) entry.homerooms.push({ classId: h.classId, name: String(classroom.name || "") });
    }
    if (entry.layer || entry.homerooms.length) out.push(entry);
  }
  return { ok: true, account, cohorts: out };
}

/**
 * BGR6 — the STUDENT's own place in the module (docs/enterprise-bagrut-bgr-plan.md §7, §20). A student names nothing: the session's
 * own document lists the classes, and the first of them (the home class, then the classes the student was added to) that is a
 * homeroom RIGHT NOW decides — its create-only pointer names a cohort, that cohort lists the class (isHomeroomOf, the same predicate
 * the teachers' scope uses), and the class document exists (a homeroom whose class is gone shows nothing, as in the roster).
 * → { cohort, classId, className } or null: the student has no card (not an error, and nothing about the module is disclosed).
 * A storage error is thrown to the route, which answers 503 — never «no card».
 */
const MAX_STUDENT_CLASSES = 12;
async function resolveStudentBagrut(student, { container, deps = {} }) {
  if (!student || typeof student !== "object" || !isSafeId(String(student.userId || ""))) return null;
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  for (const classId of studentClassIds(student).slice(0, MAX_STUDENT_CLASSES)) {
    if (!isSafeId(classId) || !isStudentInClass(student, classId)) continue;
    // The pointer only says WHERE to look (readCohort accepts nothing but a cohort id); isHomeroomOf decides.
    const pointer = await dl(container, homeroomPointerName(classId));
    const cohort = pointer && typeof pointer === "object" ? await readCohort(container, pointer.cohortId, deps) : null;
    if (!cohort || !(await isHomeroomOf(container, cohort, classId, deps))) continue;
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    if (!classroom || String(classroom.classId || "") !== classId) continue;
    return { cohort, classId, className: String(classroom.name || "") };
  }
  return null;
}

module.exports = { resolveBagrutScope, readScopeRoster, readScopeStudent, listAccountScopes, resolveStudentBagrut, bagrutStudentView, bagrutStudentCardView, bagrutAccountOf, ownsClassroom, NO_STORE };

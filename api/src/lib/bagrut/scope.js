const storage = require("../platform-storage");
const { isSafeId } = require("../roster-input");
const { isStudentInClass, studentClassIds } = require("../class-membership");
const { readCohort, listCohorts, isHomeroomOf, isCoordinatorOf, isPrincipalOf, subjectTeacherOf, coordinatorBuild, isCoordinatorAccountId, isCohortId, homeroomPointerName } = require("./cohorts");
const { ownMissing } = require("./staff-access");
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
//        principal BGR35 — ONLY where the route asked for it (`summary`: the reports route's reading, counts only), and never
//                  for a write. The account is one of the cohort's principals                                         → else 404
//                  AND this SESSION passed the second factor within the window                                         → else 403
//                  → every homeroom class of the cohort; the ROUTE answers counts only (lib/bagrut/report.js summaryOf)
//        subject   BGR36 — ONLY where the route asked for it (`subjects`: the records route — its roster, projected to the
//                  teacher's subjects, and its save, of those subjects' grades only). The account is one of the cohort's
//                  subject teachers                                                                                    → else 404
//                  AND this SESSION passed the second factor within the window                                         → else 403
//                  → every homeroom class of the cohort, and `subjectIds` (the ROUTE projects and checks every op)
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
// BGR30: an archived layer is read as before and changed by nobody. Asked only once the scope is proven (a stranger still gets the 404).
const archived = () => refusal(409, "BAGRUT_COHORT_ARCHIVED", "هذه الطبقة مؤرشفة: تُقرأ فقط ولا تُعدَّل.");
const writable = (cohort, scope, write) => (write && cohort.status !== "active" ? archived() : scope);

/** The module's account: a verified MANAGED session of a console-issued account. Never a shared, BUILDER_USERS or t_legacy identity. */
function bagrutAccountOf(user) {
  return user && user.am === "managed" && isCoordinatorAccountId(user.sub) ? user.sub : null;
}

/** A homeroom class document the account owns: it exists, is that class, and carries the account as its STAMPED owner. */
function ownsClassroom(classroom, classId, account) {
  return Boolean(classroom && typeof classroom === "object" && String(classroom.classId || "") === classId && typeof classroom.ownerId === "string" && classroom.ownerId === account);
}

/**
 * → { ok: true, via: "layer" | "homeroom" | "principal" | "subject", account, cohort, classIds, subjectIds? } | { ok: false, response }.
 * `request` = { cohortId, scope, classId }; `nowMs` is the server clock; `window` the step-up window a layer request needs.
 */
/** The cohort's homerooms that are homerooms RIGHT NOW (lib/bagrut/cohorts.js `isHomeroomOf`), in the cohort's order; the pointers
 *  are read a bounded number at a time (BGR7). A storage error propagates: the caller answers 503, never a smaller layer. */
async function currentHomerooms(container, cohort, deps = {}) {
  const ids = cohort.homerooms.map(h => h.classId);
  const current = await storage.mapConcurrent(ids, storage.getReadConcurrency(), classId => isHomeroomOf(container, cohort, classId, deps));
  return ids.filter((_, i) => current[i] === true);
}

async function resolveBagrutScope(user, request, { container, nowMs, deps = {}, window = STEP_UP_WINDOW_MS, write = false, summary = false, subjects = false }) {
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
    return writable(cohort, { ok: true, via: "layer", account, cohort, classIds: await currentHomerooms(container, cohort, deps) }, write);
  }

  if (request.scope === "homeroom") {
    const classId = String(request.classId || "");
    if (!isSafeId(classId) || !(await isHomeroomOf(container, cohort, classId, deps))) return notFound();
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    if (!ownsClassroom(classroom, classId, account)) return notFound();
    return writable(cohort, { ok: true, via: "homeroom", account, cohort, classIds: [classId] }, write);
  }

  // BGR35: a route that did not ask for the counts-only reading never gets this scope — a principal naming it anywhere else (a roster,
  // a card, a save, the rules, the log, an import) gets the 404 of a stranger. Fail closed: the default is «no».
  if (request.scope === "principal" && summary === true && write !== true) {
    if (!isPrincipalOf(cohort, account)) return notFound();
    const mfa = await readTeacherMfa(container, account, deps);
    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();
    return { ok: true, via: "principal", account, cohort, classIds: await currentHomerooms(container, cohort, deps) };
  }

  // BGR36: the same «only where asked» rule. A subject teacher naming it on any other route is a stranger.
  if (request.scope === "subject" && subjects === true) {
    const entry = subjectTeacherOf(cohort, account);
    if (!entry) return notFound();
    const mfa = await readTeacherMfa(container, account, deps);
    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();
    return writable(cohort, { ok: true, via: "subject", account, cohort, classIds: await currentHomerooms(container, cohort, deps), subjectIds: [...entry.subjectIds] }, write);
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
 * ONE student of the scope → { student, classId, classIds } (the student's document, the scope class the student is in, and — BGR52 —
 * every class of the scope that holds the student: one may be shared into a second class of the layer), or null when
 * the student is not a member of any class of the scope — «not yours» and «does not exist» are the same answer.
 */
async function readScopeStudent(container, scope, studentId, deps = {}) {
  if (!isSafeId(studentId)) return null;
  const student = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, USER_PREFIX + studentId + ".json");
  if (!student || student.role !== "student" || String(student.userId || "") !== studentId) return null;
  const classIds = scope.classIds.filter(id => isStudentInClass(student, id));
  return classIds.length ? { student, classId: classIds[0], classIds } : null;
}

/**
 * The students of the scope's classes. The class document's `studentIds` is only a list of CANDIDATES (it is an index, never an
 * authority — lib/class-roster-index.js): each candidate's own document decides, with the platform's one membership predicate.
 * → [{ classId, name, students: [view] }], classes in the scope's order, students by name.
 */
async function readScopeRoster(container, scope, deps = {}, { identity = false } = {}) {
  // BGR7 — `identity`: each student also carries the identity number (the card's projection). Only the layer coordinator's export
  // asks for it, after its route allowed and recorded it; no list of a layer carries it otherwise (owner decision 4).
  const view = identity === true ? bagrutStudentCardView : bagrutStudentView;
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  // BGR7 — a layer of up to 40 homerooms: the class documents, then every candidate of every class, are read a bounded number at a
  // time (READ_CONCURRENCY), not one class after another (design record §21: the measure). The same documents, the same answer.
  const rooms = await storage.mapConcurrent(scope.classIds, storage.getReadConcurrency(), classId => dl(container, CLASS_PREFIX + classId + ".json"));
  const classes = [];
  scope.classIds.forEach((classId, i) => {
    const classroom = rooms[i];
    if (!classroom || String(classroom.classId || "") !== classId) return;         // a homeroom whose class is gone shows nothing
    classes.push({ classId, classroom, candidates: [...new Set((Array.isArray(classroom.studentIds) ? classroom.studentIds : []).filter(isSafeId))] });
  });
  const wanted = classes.flatMap(c => c.candidates.map(id => [c, id]));
  const docs = await storage.mapConcurrent(wanted, storage.getReadConcurrency(), ([, id]) => dl(container, USER_PREFIX + id + ".json"));
  return classes.map(c => {
    const students = [];
    wanted.forEach(([room, id], i) => {
      const student = docs[i];
      if (room === c && student && student.role === "student" && String(student.userId || "") === id && isStudentInClass(student, c.classId)) students.push(view(student, c.classId));
    });
    students.sort((a, b) => a.displayName.localeCompare(b.displayName, "ar") || a.userId.localeCompare(b.userId));
    return { classId: c.classId, name: String(c.classroom.name || ""), students };
  });
}

/**
 * BGR7 — the OWNER's reading of a cohort (owner decision 3: the owner reads a layer's report through an owner route). Not a teacher
 * scope: the caller is functions/owner-bagrut.js, behind the owner session and a recent step-up. → the cohort's homeroom classes
 * that are homerooms right now (the same predicate as the coordinator's layer), in the shape readScopeRoster reads.
 */
async function ownerCohortClasses(container, cohort, deps = {}) {
  return { via: "owner", cohort, classIds: await currentHomerooms(container, cohort, deps) };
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
  // BGR25 (§39): every homeroom of every cohort is asked «is it yours?», a bounded number at a time (it was one after another, so the
  // first screen of the module grew with the whole platform). The class document decides; the pointer is read only for a class the
  // teacher owns. The order of the answer is the order of the cohorts and of their homerooms, as before.
  const checks = cohorts.flatMap(cohort => cohort.homerooms.map(h => ({ cohort, classId: h.classId })));
  const owned = await storage.mapConcurrent(checks, storage.getReadConcurrency(), async ({ cohort, classId }) => {
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    return ownsClassroom(classroom, classId, account) && await isHomeroomOf(container, cohort, classId, deps) ? { classId, name: String(classroom.name || "") } : null;
  });
  const mfa = cohorts.some(cohort => isCoordinatorOf(cohort, account) || isPrincipalOf(cohort, account) || subjectTeacherOf(cohort, account)) ? await readTeacherMfa(container, account, deps) : null;
  // BGR61: what the coordinator's own account lacks, while enforcement is on — so the screen can say it instead of a bare refusal.
  const missing = cohorts.some(cohort => isCoordinatorOf(cohort, account)) ? await ownMissing(user, "coordinator", container, deps) : [];
  const out = [];
  let at = 0;
  for (const cohort of cohorts) {
    const entry = { cohortId: cohort.cohortId, label: cohort.label, graduationYear: cohort.graduationYear, ...(cohort.status !== "active" ? { archived: true } : {}), layer: null, homerooms: [] };
    if (isCoordinatorOf(cohort, account)) entry.layer = { steppedUp: hasStepUp(mfa, user.sid, nowMs), ...(coordinatorBuild(cohort) && cohort.status === "active" ? { build: true } : {}), ...(missing.length ? { missing } : {}) };   // BGR44: the tab is offered
    if (isPrincipalOf(cohort, account)) entry.principal = { steppedUp: hasStepUp(mfa, user.sid, nowMs) };   // BGR35: counts only
    const teaching = subjectTeacherOf(cohort, account);   // BGR36: his subjects' grades only
    if (teaching) entry.subjects = { subjectIds: [...teaching.subjectIds], steppedUp: hasStepUp(mfa, user.sid, nowMs) };
    for (let i = 0; i < cohort.homerooms.length; i++, at++) if (owned[at]) entry.homerooms.push(owned[at]);
    if (entry.layer || entry.principal || entry.subjects || entry.homerooms.length) out.push(entry);
  }
  return { ok: true, account, cohorts: out, measure: { cohorts: cohorts.length, homerooms: checks.length } };
}

/**
 * BGR52 (§64) — the scopes an account's own NUMBERS are counted in (functions/bagrut-tasks.js): the ACTIVE layers it coordinates — before
 * the second factor, because the answer is counts only and names nobody — and the homeroom classes it owns. Never a principal's or a
 * subject teacher's: neither can be given a task. → { ok, account, scopes: [{ via, cohort, classIds }] } or the refusal.
 */
async function listAlertScopes(user, ctx) {
  const mine = await listAccountScopes(user, ctx);
  if (!mine.ok) return mine;
  const scopes = [];
  for (const entry of mine.cohorts) {
    if (entry.archived || (!entry.layer && !entry.homerooms.length)) continue;   // an archived layer is read only: nothing there can be done
    const cohort = await readCohort(ctx.container, entry.cohortId, ctx.deps);
    if (!cohort) continue;
    if (entry.layer) scopes.push({ via: "layer", cohort, classIds: await currentHomerooms(ctx.container, cohort, ctx.deps) });
    for (const h of entry.homerooms) scopes.push({ via: "homeroom", cohort, classIds: [h.classId] });
  }
  return { ok: true, account: mine.account, scopes };
}

/** BGR25 — the first screen's measure: how many cohorts and homerooms the platform has, how many entries the teacher got. Counts only. */
function logScopeMeasure(obs, scopes) {
  try {
    if (!obs || typeof obs.logInfo !== "function" || !scopes || !scopes.measure) return;
    obs.logInfo("bagrut.scope.measured", {
      cohorts: Number(scopes.measure.cohorts) || 0, homerooms: Number(scopes.measure.homerooms) || 0, entries: Array.isArray(scopes.cohorts) ? scopes.cohorts.length : 0,
      durationMs: typeof obs.durationMs === "function" ? obs.durationMs() : null
    });
  } catch { /* a log line never changes an answer */ }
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

module.exports = { resolveBagrutScope, readScopeRoster, readScopeStudent, listAccountScopes, listAlertScopes, logScopeMeasure, resolveStudentBagrut, ownerCohortClasses, bagrutStudentView, bagrutStudentCardView, bagrutAccountOf, ownsClassroom, NO_STORE };

const storage = require("../platform-storage");
const { isSafeId } = require("../roster-input");
const { isStudentClassMember } = require("../class-membership");
const { readCenter, listCenters, centerClassEntry, isOfficerOf, isOfficerAccountId, isCenterId, classPointerName } = require("./centers");
const { readProject, listProjects, activeMemberIds } = require("./projects");
const { readTeacherMfa, hasStepUp, STEP_UP_WINDOW_MS } = require("../identity/teacher-mfa");

// TV1 — «تطوعي+»: THE scope decision of the module (docs/enterprise-volunteer-tv-plan.md §5.1). Every teacher route of the module
// calls resolveVolunteerScope and reads nothing of a student before it answers; no other code decides who may read volunteering data.
//
// It is a NEW scope BESIDE teacher tenancy, and changes none of it (the Bagrut pattern): lib/teacher-tenancy.js, class-membership.js
// and student-class-access.js are not edited, and no existing route calls this file (api/tests/volunteer-scope-tv1.test.js).
//
// The decision, in this order, on every request:
//   1. the session is a console-issued managed account ("t_" + 16 hex). Older identities never enter the module            → 403
//   2. the center document exists and is valid (read now: nothing about the scope is cached or carried in a token)          → else 404
//   3. the request names its scope:
//        center   the account is one of the center's officers                                                              → else 404
//                 AND this SESSION passed the second factor within the window                                              → else 403
//                 → every class of the center
//        class    the class is a class of the center (listed and pointed at) AND its document's stamped ownerId equals the
//                 account exactly (the homeroom teacher, ق6) — a class without ownerId is never accepted                    → else 404
//                 → that class only
//        project  the project exists in the center, and the account is its supervisor                                       → else 404
//                 → the project's active members (no class)
//      anything else                                                                                                       → 404
//   A refusal for «not yours» is the SAME 404 as «does not exist»: existence is not disclosed.
//   A storage error is thrown to the route, which answers 503 — never data, never «not found».
//
// The student is a member of a center's class through the HOME class only (ق10): a class a student was shared into does not make the
// student a volunteer of that center (isStudentClassMember, never isStudentInClass).

const CLASS_PREFIX = "platform/classes/", USER_PREFIX = "platform/users/";
const NO_STORE = { "Cache-Control": "no-store", "Pragma": "no-cache" };
const refusal = (status, code, error) => ({ ok: false, response: { status, headers: NO_STORE, jsonBody: { ok: false, code, error } } });
const notFound = () => refusal(404, "VOLUNTEER_NOT_FOUND", "غير موجود.");
const accountRequired = () => refusal(403, "VOLUNTEER_ACCOUNT_REQUIRED", "هذا القسم متاح لحسابات المعلّمين التي أنشأها مالك المنصة فقط.");
const stepUpRequired = () => refusal(403, "VOLUNTEER_STEP_UP_REQUIRED", "إدارة مركز التطوع تتطلب إدخال رمز التحقق.");

/** The module's account: a verified MANAGED session of a console-issued account. Never a shared, BUILDER_USERS or t_legacy identity. */
function volunteerAccountOf(user) {
  return user && user.am === "managed" && isOfficerAccountId(user.sub) ? user.sub : null;
}

/** A class document the account owns: it exists, is that class, and carries the account as its STAMPED owner. */
function ownsClassroom(classroom, classId, account) {
  return Boolean(classroom && typeof classroom === "object" && String(classroom.classId || "") === classId && typeof classroom.ownerId === "string" && classroom.ownerId === account);
}

/** The center's classes that are its classes RIGHT NOW, in the center's order → [{ classId, gradeLevel }]. A storage error propagates. */
async function currentClasses(container, center, deps = {}) {
  const entries = await storage.mapConcurrent(center.classes, storage.getReadConcurrency(), c => centerClassEntry(container, center, c.classId, deps));
  return entries.filter(Boolean).map(e => ({ classId: e.classId, gradeLevel: e.gradeLevel }));
}

/**
 * → { ok: true, via: "center" | "class" | "project", account, center, classes: [{ classId, gradeLevel }], project? } | { ok: false, response }.
 * `request` = { centerId, scope, classId, projectId }; `nowMs` is the server clock; `window` the step-up window a center request needs.
 */
async function resolveVolunteerScope(user, request, { container, nowMs, deps = {}, window = STEP_UP_WINDOW_MS }) {
  const account = volunteerAccountOf(user);
  if (!account) return accountRequired();
  const centerId = String((request && request.centerId) || "");
  if (!isCenterId(centerId)) return notFound();
  const center = await readCenter(container, centerId, deps);
  if (!center) return notFound();

  if (request.scope === "center") {
    if (!isOfficerOf(center, account)) return notFound();
    const mfa = await readTeacherMfa(container, account, deps);
    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();
    return { ok: true, via: "center", account, center, classes: await currentClasses(container, center, deps) };
  }

  if (request.scope === "class") {
    const classId = String(request.classId || "");
    const entry = isSafeId(classId) ? await centerClassEntry(container, center, classId, deps) : null;
    if (!entry) return notFound();
    const classroom = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, CLASS_PREFIX + classId + ".json");
    if (!ownsClassroom(classroom, classId, account)) return notFound();
    return { ok: true, via: "class", account, center, classes: [{ classId, gradeLevel: entry.gradeLevel }] };
  }

  if (request.scope === "project") {
    const project = await readProject(container, centerId, String(request.projectId || ""), deps);
    if (!project || project.supervisorId !== account) return notFound();
    return { ok: true, via: "project", account, center, classes: [], project };
  }

  return notFound();
}

/** What the module reads of a student document that belongs to another teacher's space: a FIXED projection, built here only. */
function volunteerStudentView(student, classId, gradeLevel) {
  return { userId: String(student.userId || ""), displayName: String(student.displayName || ""), classId, gradeLevel };
}

/**
 * The students of a scope → [{ classId, name, gradeLevel, students: [view] }]. The class document's `studentIds` is only a list of
 * CANDIDATES (an index, never an authority): each candidate's own document decides, with the HOME-class membership predicate.
 * A project scope has no class: its active members are read the same way, each kept only if still a student of one of the center's
 * classes (a member who left the center's classes is not shown).
 */
async function readScopeRoster(container, scope, deps = {}, { identity = false } = {}) {
  // TV8 — `identity`: each student also carries the identity number. Only the officer's ministry report asks it (a fresh second
  // factor and a strict audit first, volunteer-reports.js); every other list is the plain projection.
  const view = identity === true ? (s, c, g) => ({ ...volunteerStudentView(s, c, g), identityNumber: String(s.identityNumber || "") }) : volunteerStudentView;
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const classes = scope.via === "project" ? await currentClasses(container, scope.center, deps) : scope.classes;
  const rooms = await storage.mapConcurrent(classes, storage.getReadConcurrency(), c => dl(container, CLASS_PREFIX + c.classId + ".json"));
  const groups = [];
  classes.forEach((c, i) => {
    const classroom = rooms[i];
    if (!classroom || String(classroom.classId || "") !== c.classId) return;
    groups.push({ ...c, classroom, candidates: [...new Set((Array.isArray(classroom.studentIds) ? classroom.studentIds : []).filter(isSafeId))] });
  });
  const wantedIds = scope.via === "project" ? new Set(activeMemberIds(scope.project)) : null;
  const wanted = groups.flatMap(g => g.candidates.filter(id => !wantedIds || wantedIds.has(id)).map(id => [g, id]));
  const docs = await storage.mapConcurrent(wanted, storage.getReadConcurrency(), ([, id]) => dl(container, USER_PREFIX + id + ".json"));
  return groups.map(g => {
    const students = [];
    wanted.forEach(([room, id], i) => {
      const s = docs[i];
      if (room === g && s && String(s.userId || "") === id && isStudentClassMember(s, g.classId)) students.push(view(s, g.classId, g.gradeLevel));
    });
    students.sort((a, b) => a.displayName.localeCompare(b.displayName, "ar") || a.userId.localeCompare(b.userId));
    return { classId: g.classId, name: String(g.classroom.name || ""), gradeLevel: g.gradeLevel, students };
  }).filter(g => scope.via !== "project" || g.students.length);
}

/**
 * ONE student of the scope → { student, classId, gradeLevel } or null when the student is not of the scope — «not yours» and «does not
 * exist» are the same answer. A project scope accepts only its active members who are still students of one of the center's classes.
 */
async function readScopeStudent(container, scope, studentId, deps = {}) {
  if (!isSafeId(studentId)) return null;
  const student = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, USER_PREFIX + studentId + ".json");
  if (!student || student.role !== "student" || String(student.userId || "") !== studentId) return null;
  if (scope.via === "project" && !activeMemberIds(scope.project).includes(studentId)) return null;
  const classes = scope.via === "project" ? await currentClasses(container, scope.center, deps) : scope.classes;
  const c = classes.find(x => isStudentClassMember(student, x.classId));
  return c ? { student, classId: c.classId, gradeLevel: c.gradeLevel } : null;
}

/**
 * The centers an account can name, for its own entry screen: as an officer (whether this session still needs the second factor), as
 * the owner of some of a center's classes, and as the supervisor of projects.
 */
async function listAccountScopes(user, { container, nowMs, deps = {} }) {
  const account = volunteerAccountOf(user);
  if (!account) return accountRequired();
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const centers = await listCenters(container, deps);
  let mfa = null, mfaRead = false;
  const out = [];
  for (const center of centers) {
    const entry = { centerId: center.centerId, label: center.label, year: center.year, officer: null, classes: [], projects: [] };
    if (isOfficerOf(center, account)) {
      if (!mfaRead) { mfa = await readTeacherMfa(container, account, deps); mfaRead = true; }
      entry.officer = { steppedUp: hasStepUp(mfa, user.sid, nowMs) };
    }
    for (const c of center.classes) {
      const classroom = await dl(container, CLASS_PREFIX + c.classId + ".json");
      if (ownsClassroom(classroom, c.classId, account) && await centerClassEntry(container, center, c.classId, deps)) entry.classes.push({ classId: c.classId, name: String(classroom.name || ""), gradeLevel: c.gradeLevel });
    }
    for (const p of await listProjects(container, center.centerId, deps)) if (p.supervisorId === account) entry.projects.push({ projectId: p.projectId, title: p.title, status: p.status });
    if (entry.officer || entry.classes.length || entry.projects.length) out.push(entry);
  }
  return { ok: true, account, centers: out };
}

/**
 * TV6 — the STUDENT's own place in the module. A student names nothing: the session's own document gives the HOME class, and that class
 * is a class of a center RIGHT NOW (its create-only pointer names a center that lists it), and the class document exists.
 * → { center, classId, className, gradeLevel } or null (no volunteering tab; nothing about the module is disclosed).
 * A storage error is thrown to the route, which answers 503 — never «no center».
 */
async function resolveStudentVolunteer(student, { container, deps = {} }) {
  if (!student || typeof student !== "object" || !isSafeId(String(student.userId || ""))) return null;
  const classId = String(student.classId || "");
  if (!isSafeId(classId) || !isStudentClassMember(student, classId)) return null;
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const pointer = await dl(container, classPointerName(classId));
  const center = pointer && typeof pointer === "object" ? await readCenter(container, pointer.centerId, deps) : null;
  const entry = center ? await centerClassEntry(container, center, classId, deps) : null;
  if (!entry) return null;
  const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
  if (!classroom || String(classroom.classId || "") !== classId) return null;
  return { center, classId, className: String(classroom.name || ""), gradeLevel: entry.gradeLevel };
}

module.exports = {
  resolveVolunteerScope, readScopeRoster, readScopeStudent, listAccountScopes, resolveStudentVolunteer, currentClasses,
  volunteerStudentView, volunteerAccountOf, ownsClassroom, NO_STORE
};

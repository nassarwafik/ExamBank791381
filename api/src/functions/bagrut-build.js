const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const storage = require("../lib/platform-storage");
const { writeGuardedContainer, recordAuditEvent, recordOwnerAuditEventStrict, recordOwnerChange, recordOwnerChangeAtWrite } = require("../lib/audit-log");
const { resolveBagrutScope, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS, issueEnrolment } = require("../lib/identity/teacher-mfa");
const { MAX_HOMEROOMS, MAX_SUBJECT_TEACHERS, validSubjectIds, MAX_CLASS_REQUESTS, classRequestsOf, newClassRequestId, normalizeCohortLabel, coordinatorBuild, isCoordinatorAccountId, isCoordinatorOf, readCohort, listCohorts, principalsOf, subjectTeachersOf, homeroomPointerName, mutateCohort } = require("../lib/bagrut/cohorts");
const { activeRules } = require("../lib/bagrut/rulesets");
const { newTeacherAccountId, readTeacherAccount, listTeacherAccounts, usernameAvailable, createTeacherAccount, newInvitation, writeInvitationPointer, deleteInvitationPointer, mutateTeacherAccount, trialEnded } = require("../lib/identity/teacher-accounts");
const { buildRevision, writeRevision } = require("../lib/access/revisions");
const { isSafeId } = require("../lib/roster-input");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { isStudentClassMember, isStudentInClass, isStudentSharedIn, studentClassIds } = require("../lib/class-membership");
const { enrollStudents, unenrollStudent, EnrollmentRefusal } = require("../lib/shared-enrollment");
const { schoolStampForAccount } = require("../lib/school-stamp");   // Tadris+ SK1 — the school key stamped at creation (H8-1)
const { buildNewClassroomDocument, classIdForRequestKey, normalizeClassFields, updateClassLabels, changeClassLifecycle, CLASS_PREFIX } = require("./manage-classrooms");
const { addStudentToClass, importStudentsToClass, updateStudentProfile, studentErrorReply, normalizeBulkStudents, buildImportPreview, MAX_IMPORT_ROWS } = require("./manage-students");
const { addToRosterIndex, removeFromRosterIndex } = require("../lib/class-roster-index");
// Phase H1-3 — the teacher index's maintenance at a homeroom's creation and at the rollback that deletes it. OFF unless the server
// setting MEMBER_INDEX_MAINTENANCE is "on": each call is then exactly the plain create-only write / conditional delete.
const memberIndex = require("../lib/member-index");
const { previewStudentTransfer, transferStudent, TransferRefusal, ownerOfStudent } = require("../lib/teacher-transfer");
const { applyClassLifecycleAction } = require("../lib/class-lifecycle");

// BGR44 — «بجروتي+»: the LAYER COORDINATOR builds the layer (owner decisions 2026-12-23, docs/enterprise-bagrut-bgr-plan.md §58).
// Route: /api/bagrut-build/{action?}
//
//   GET  ?cohortId=                    → { homerooms: [{ classId, name, grade, schoolYear, archived, teacherId, teacherName, students }],
//                                          teachers: [{ accountId, displayName }] (NAMES only), subjectTeachers, subjects }
//   GET  students ?cohortId=&classId=  → { students: [{ userId, displayName, shared }] } — no identity number in a list (decision 4)
//   POST create-teacher   { cohortId, username, displayName }        → an INVITED account with the fixed homeroom-teacher preset and its
//                                                                      invitation link (once). The coordinator chooses no capability
//   POST create-class     { cohortId, accountId, name, grade, schoolYear, requestKey } → a NEW class of that teacher, a homeroom of THIS
//                                                                      layer. Repeated with the same key, it finishes what is left
//   POST update-class     { cohortId, classId, name, grade, schoolYear }
//   POST add-student      { cohortId, classId, firstName, familyName, identityNumber }
//   POST preview-import   { cohortId, classId, students }            → the server's preview; an existing account is named (its student's
//                                                                      name only — never his teacher or class), and the look-up is recorded
//   POST import-students  { cohortId, classId, students, importId? } → new accounts; the passwords are answered once
//   POST enroll-students  { cohortId, classId, identityNumbers }     → EXISTING accounts join this class too (a shared class, P11-A)
//   POST unenroll-student { cohortId, classId, userId }              → leaves that shared class (never his home class)
//   POST set-subject-teacher    { cohortId, accountId, subjectIds }  → { enrolmentCode | null }
//   POST remove-subject-teacher { cohortId, accountId }
// BGR45 (owner decisions 2026-12-23, §59):
//   POST reinvite-teacher { cohortId, accountId }                    → a new invitation link (once; the former one stops working), only for
//                                                                      a teacher created from THIS layer who has not set a password yet
//   POST cancel-class     { cohortId, classId }                      → an EMPTY class this coordinator created is archived (never deleted)
//                                                                      and leaves the layer
//   POST request-class    { cohortId, accountId, className }         → asks the OWNER to bring that teacher's existing class in; nothing of
//                                                                      the class is told, and it joins only when the owner approves
//   POST cancel-class-request { cohortId, requestId }
//   GET  move-preview     ?cohortId=&classId=&toClassId=&userId=     → { pendingGrading, displayName }
//   POST move-student     { cohortId, classId, toClassId, userId }   → a home student of one class of the layer moves to another of its classes
//   POST rename-student   { cohortId, classId, userId, firstName, familyName, expectedProfileRevision }  → the names only
//
// This is NOT an owner route: a teacher token never reaches one. Who may call it, in every access mode:
//   the capability, then resolveBagrutScope's LAYER (a coordinator of that cohort, an ACTIVE layer, a second factor — of the last ten
//   minutes for every POST, as the owner's own changes), then the owner's switch on that cohort (`coordinatorBuild`, off by default).
// A class is reachable only as a homeroom of the layer right now. Still the owner's alone: the layer itself, its coordinators and
// principals, bringing an EXISTING class of a teacher in, removing or moving a class with students, any change to an existing teacher
// account, and a student's identity number or password (the homeroom teacher has those for his class).
//
// Every change is recorded in the OWNER audit BEFORE it happens (no record: 503 and nothing changes), with the coordinator as its
// actor, and then in the platform audit. No name of a student, identity number, password, link or code is written to either.

const USER_PREFIX = "platform/users/";
const TEACHER_PRESET = Object.freeze({ id: "bagrut-homeroom-teacher", version: 4 });
const POSTS = new Set(["create-teacher", "create-class", "update-class", "add-student", "preview-import", "import-students", "enroll-students", "unenroll-student", "set-subject-teacher", "remove-subject-teacher",
  "reinvite-teacher", "cancel-class", "request-class", "cancel-class-request", "move-student", "rename-student"]);
const READS = new Set(["", "students", "move-preview"]);
const reply = (status, body, extra = {}) => ({ status, headers: { ...NO_STORE, ...extra }, jsonBody: body });
const bad = (code, error) => reply(400, { ok: false, code, error });
const notFound = () => reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
const classNotFound = () => reply(404, { ok: false, code: "CLASS_NOT_FOUND", error: "الصف غير موجود في هذه الطبقة." });
const teacherNotFound = () => reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود أو موقوف." });
const studentNotFound = () => reply(404, { ok: false, code: "STUDENT_NOT_FOUND", error: "الطالب ليس من طلاب هذا الصف الأصليين." });
const buildOff = () => reply(403, { ok: false, code: "BAGRUT_BUILD_OFF", error: "بناء الطبقة غير مفعَّل للمركّز. يفعّله مالك المنصة لهذه الطبقة." });
const usable = (a, nowMs) => Boolean(a && isCoordinatorAccountId(a.accountId) && a.role === "teacher" && a.status !== "suspended" && !trialEnded(a, nowMs));

class BuildRefusal extends Error { constructor(response) { super("refused"); this.response = response; } }
const mayBuild = (c, account) => c.status === "active" && coordinatorBuild(c) && isCoordinatorOf(c, account);
/** The cohort's write, decided again on the document being written: the layer active, the switch on, the actor still its coordinator. */
const mutateAsBuilder = (container, cohortId, account, mutate) => mutateCohort(container, cohortId, c => {
  if (!mayBuild(c, account)) throw new BuildRefusal(buildOff());
  return mutate(c);
});

// A student of the layer is moved between its classes, never added to a second one (he would be counted twice).
const IN_LAYER = "الطالب في صف آخر من الطبقة. انقله من صفه بدل إضافته.";
const NOT_FROM_HERE = "لا يُضاف هذا الحساب من هنا. راجع مالك المنصة.";
/** A preview row for a coordinator: an existing account is named, its teacher, class and internal id are not. */
function coordinatorRow(row) {
  const { existingStudent, message: _dropped, inLayer: _layer, inClass: _class, ...rest } = row;
  if (!existingStudent) return rest;
  const known = existingStudent.displayName ? " باسم " + existingStudent.displayName : "";
  if (row.status === "existing") return { ...rest, displayName: existingStudent.displayName, message: "له حساب مسبقًا" + known + ". يمكن إضافة الحساب نفسه إلى هذا الصف أيضًا." };
  return { ...rest, error: row.inLayer ? IN_LAYER : row.inClass ? "الطالب موجود في هذا الصف مسبقًا." : NOT_FROM_HERE };
}

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-build.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const reading = method === "GET" && READS.has(action);
    if (!reading && !(method === "POST" && POSTS.has(action))) return notFound();
    const container = deps.container || (deps.getContainer || storage.getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    let body = {};
    if (!reading) { try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; } }
    const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
    const param = name => String((reading ? q.get(name) : body[name]) || "").trim();

    const cohortId = param("cohortId");
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, { container, nowMs, deps, ...(reading ? {} : { window: SENSITIVE_WINDOW_MS }), write: true });
    if (!scope.ok) return scope.response;
    if (!coordinatorBuild(scope.cohort)) return buildOff();
    const actor = scope.account, cohort = scope.cohort, iso = new Date(nowMs).toISOString();
    const dl = name => storage.downloadJsonOrNull(container, name);

    // The one door to a class: a homeroom of the layer right now, whose document belongs to a console teacher.
    const layerClass = async (name = "classId") => {
      const classId = param(name);
      if (!scope.classIds.includes(classId)) return null;
      const doc = await dl(CLASS_PREFIX + classId + ".json");
      return doc && String(doc.classId || "") === classId && isCoordinatorAccountId(doc.ownerId) ? doc : null;
    };
    /** A student whose HOME is this class of the layer (never one who only joined it: his names, class and teacher are his home's). */
    const homeStudent = async classroom => {
      const userId = param("userId");
      const doc = isSafeId(userId) ? await dl(USER_PREFIX + userId + ".json") : null;
      return doc && doc.role === "student" && String(doc.userId || "") === userId && isStudentClassMember(doc, classroom.classId) && ownerOfStudent(doc, classroom) === classroom.ownerId ? doc : null;
    };
    const entryOf = classId => cohort.homerooms.find(h => h.classId === classId);
    // A new link opens the account, so only an account nobody but this layer's building has touched: its CURRENT invitation was issued
    // here (a reset, a link or a reactivation by the owner is not), its access is the revision it was created with, and nothing was added.
    const canReinvite = a => Boolean(a && a.role === "teacher" && a.status === "invited" && !a.credential && a.authVersion === 1
      && a.createdForCohort && a.createdForCohort.cohortId === cohortId && a.createdForCohort.revisionId === a.accessRevisionId
      && a.accessPreset && a.accessPreset.id === TEACHER_PRESET.id && !a.accessGrants && !a.accessDenies
      && a.invitation && a.invitation.issuedForCohort === cohortId);
    const issuedHere = inv => ({ ...inv.record, issuedForCohort: cohortId });

    if (reading && !action) {
      const accounts = await listTeacherAccounts(container);
      const nameOf = id => String((accounts.find(a => a.accountId === id) || {}).displayName || "");
      const docs = await storage.mapConcurrent(scope.classIds, storage.getReadConcurrency(), id => dl(CLASS_PREFIX + id + ".json"));
      const homerooms = docs.filter((c, i) => c && String(c.classId || "") === scope.classIds[i]).map(c => ({
        classId: c.classId, name: String(c.name || ""), grade: String(c.grade || ""), schoolYear: String(c.schoolYear || ""), archived: normalizeClassStatus(c) === "archived",
        teacherId: String(c.ownerId || ""), teacherName: nameOf(c.ownerId), teacherPending: accounts.some(a => a.accountId === c.ownerId && !a.credential),
        students: Array.isArray(c.studentIds) ? c.studentIds.length : 0, mine: entryOf(c.classId)?.addedBy === actor
      }));
      const rules = await activeRules(container, cohortId, deps);
      return reply(200, {
        ok: true, homerooms,
        teachers: accounts.filter(a => usable(a, nowMs)).map(a => ({ accountId: a.accountId, displayName: String(a.displayName || ""), ...(canReinvite(a) ? { reinvite: true } : {}) })).sort((a, b) => a.displayName.localeCompare(b.displayName, "ar")),
        subjectTeachers: subjectTeachersOf(cohort).map(t => ({ accountId: t.accountId, displayName: nameOf(t.accountId), subjectIds: [...t.subjectIds] })),
        classRequests: classRequestsOf(cohort).map(r => ({ requestId: r.requestId, teacherName: nameOf(r.accountId), className: r.className, declined: Boolean(r.declinedAt) })),
        subjects: rules ? rules.compiled.rules.subjects.map(s => ({ subjectId: s.subjectId, label: String((s.labels && (s.labels.ar || s.labels.he)) || s.subjectId) })) : []
      });
    }
    if (reading && action === "students") {
      const classroom = await layerClass();
      if (!classroom) return classNotFound();
      const ids = [...new Set((Array.isArray(classroom.studentIds) ? classroom.studentIds : []).filter(isSafeId))];
      const docs = await storage.mapConcurrent(ids, storage.getReadConcurrency(), id => dl(USER_PREFIX + id + ".json"));
      const students = docs.filter((s, i) => s && String(s.userId || "") === ids[i] && isStudentInClass(s, classroom.classId))
        .map(s => ({
          userId: s.userId, displayName: String(s.displayName || ""), shared: isStudentSharedIn(s, classroom.classId),
          ...(isStudentClassMember(s, classroom.classId) ? { firstName: String(s.firstName || ""), familyName: String(s.familyName || ""), profileRevision: Number.isInteger(s.profileRevision) ? s.profileRevision : 0 } : {})
        }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
      return reply(200, { ok: true, classId: classroom.classId, students });
    }

    // ── changes: the owner audit first (strict), then the change, then the platform audit (best effort) ─────────────────────────────
    const write = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;
    const event = (name, target, details = {}) => ({ actor, action: "bagrut.build." + name, ...target, details: { cohortId, ...details } });
    const note = async ev => { try { await (deps.recordAuditEvent || recordAuditEvent)(container, ev); } catch { /* the strict record is the owner's */ } };
    // The switch, the role, the layer — and, for one class, its place in the layer — are read AGAIN between the record and the first
    // write, and before each student of a list: turned off or removed meanwhile, nothing further is written.
    const stillMay = async (classIds = []) => { const c = await readCohort(container, cohortId); return Boolean(c && mayBuild(c, actor) && [classIds].flat().every(id => c.homerooms.some(h => h.classId === id))); };
    const demand = async classId => { if (!(await stillMay(classId))) throw new BuildRefusal(buildOff()); };
    const change = (ev, apply) => recordOwnerChange(container, ev, async () => { await demand(); const r = await apply(); if (r.status < 300 && !r.notApplied) await note(ev); return r; }, { write });
    const atWrite = (ev, apply, classId) => {
      let checked = null, refused = null;   // a list reports a failed row and goes on: a refusal at the first write is the whole answer
      const first = () => (checked = checked || demand(classId).catch(e => { refused = e instanceof BuildRefusal ? e.response : null; throw e; }));
      return recordOwnerChangeAtWrite(writeGuardedContainer(container, first), ev, async guarded => { const r = await apply(guarded); return refused || r; }, { write: (_c, e) => write(container, e) });
    };
    const layerTarget = { targetType: "bagrut-cohort", targetId: cohortId, targetLabel: cohort.label };

    if (action === "create-teacher") {
      const displayName = String(body.displayName ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
      if (!displayName) return bad("DISPLAY_NAME_INVALID", "اسم المعلم مطلوب (60 حرفًا على الأكثر).");
      const taken = () => reply(409, { ok: false, code: "USERNAME_TAKEN", error: "اسم المستخدم مستخدم. اختر اسمًا آخر." });
      const name = await usernameAvailable(container, body.username, deps.env || process.env);
      if (!name.ok) return name.code === "USERNAME_TAKEN" ? taken() : bad("USERNAME_INVALID", "اسم المستخدم: 3–64 حرفًا إنجليزيًا صغيرًا أو أرقامًا أو . _ - ، ولا يكون أرقامًا فقط.");
      const accountId = newTeacherAccountId();
      // The access is fixed here; nothing of it is read from the request.
      const { revision } = buildRevision({ accountId, presetId: TEACHER_PRESET.id, presetVersion: TEACHER_PRESET.version, reason: "created by a layer coordinator", createdBy: actor, nowMs });
      const inv = newInvitation("invite", nowMs);
      const account = {
        schemaVersion: 1, accountId, role: "teacher", organizationId: "default", username: name.username, displayName, fullName: "", email: "", phone: "", subjects: [], adminNotes: "",
        status: "invited", credential: null, invitation: issuedHere(inv), authVersion: 1, sessions: [], createdForCohort: { cohortId, revisionId: revision.revisionId },
        accessRevisionId: revision.revisionId, accessPreset: { ...revision.preset }, accessGrants: 0, accessDenies: 0, createdAt: iso, createdBy: actor, updatedAt: iso
      };
      return await change(event("teacher-created", { targetType: "teacher-account", targetId: accountId, targetLabel: name.username }, { preset: revision.preset }), async () => {
        // Both before the account: it never exists without its access (P3-B2), nor without a link that opens it.
        await writeRevision(container, revision);
        await writeInvitationPointer(container, inv.token, accountId);
        if (!(await createTeacherAccount(container, account)).ok) { await deleteInvitationPointer(container, inv.token); return taken(); }
        return reply(201, { ok: true, teacher: { accountId, username: name.username, displayName }, invitation: { invitationPath: "#/invite/" + inv.token, expiresAt: new Date(inv.record.expiresAtMs).toISOString() } });
      });
    }

    if (action === "reinvite-teacher") {
      const accountId = param("accountId");
      const account = isCoordinatorAccountId(accountId) ? await readTeacherAccount(container, accountId) : null;
      // … and what the account opens is this layer's alone: no part in another layer, no lead of any, no class from outside this one.
      const has = list => list.some(x => x.accountId === accountId);
      const cancelledHere = c => c.bagrutCancelled?.cohortId === cohortId && normalizeClassStatus(c) === "archived" && !(c.studentIds || []).length;   // taken back from here, empty
      const opensMore = async () => (await listCohorts(container)).some(c => has(c.coordinators) || has(principalsOf(c)) || (c.cohortId !== cohortId && has(subjectTeachersOf(c))))
        || (await storage.listJson(container, CLASS_PREFIX)).some(c => c && c.ownerId === accountId && !scope.classIds.includes(c.classId) && !cancelledHere(c));
      if (!canReinvite(account) || await opensMore()) return reply(409, { ok: false, code: "REINVITE_REFUSED", error: "لا يصدر رابط جديد من هنا إلا لمعلم أُنشئ من هذه الطبقة ولم يضع كلمة مروره ولم يغيّر المالك حسابه بعدها، ولا صف له خارجها. غير ذلك يتم من المالك." });
      const inv = newInvitation("invite", nowMs);
      return await change(event("teacher-reinvited", { targetType: "teacher-account", targetId: accountId, targetLabel: account.username }), async () => {
        const changed = () => new BuildRefusal(reply(409, { ok: false, code: "REINVITE_REFUSED", error: "تغيّر حساب المعلم للتو. حدّث الصفحة." }));
        if (await opensMore()) throw changed();
        await mutateTeacherAccount(container, accountId, a => {
          if (!canReinvite(a)) throw changed();
          return { ...a, invitation: issuedHere(inv), updatedAt: iso };
        });
        await writeInvitationPointer(container, inv.token, accountId);
        return reply(200, { ok: true, teacher: { accountId, username: String(account.username || ""), displayName: String(account.displayName || "") }, invitation: { invitationPath: "#/invite/" + inv.token, expiresAt: new Date(inv.record.expiresAtMs).toISOString() } });
      });
    }

    if (action === "request-class") {
      const accountId = param("accountId"), className = normalizeCohortLabel(body.className);
      if (!isCoordinatorAccountId(accountId) || !usable(await readTeacherAccount(container, accountId), nowMs)) return teacherNotFound();
      if (!className) return bad("CLASS_FIELDS_INVALID", "اكتب اسم الصف كما هو عند معلمه.");
      const same = r => r.accountId === accountId && r.className === className && !r.declinedAt;
      return await change(event("class-requested", layerTarget, { accountId }), async () => {
        let added = false;
        await mutateAsBuilder(container, cohortId, actor, c => {
          const list = classRequestsOf(c);
          added = !list.some(same);
          if (added && list.length >= MAX_CLASS_REQUESTS) throw new BuildRefusal(reply(409, { ok: false, code: "BAGRUT_TOO_MANY_REQUESTS", error: "بلغت الطلبات المعلّقة حدّها. ألغِ طلبًا أو انتظر جواب المالك." }));
          return added ? { ...c, classRequests: [...list, { requestId: newClassRequestId(), accountId, className, requestedBy: actor, requestedAt: iso }], updatedAt: iso } : c;
        });
        return { ...reply(added ? 201 : 200, { ok: true }), ...(added ? {} : { notApplied: "duplicate" }) };
      });
    }
    if (action === "cancel-class-request") {
      const requestId = param("requestId");
      return await change(event("class-request-cancelled", layerTarget, { requestId }), async () => {
        let removed = false;
        await mutateAsBuilder(container, cohortId, actor, c => {
          removed = classRequestsOf(c).some(r => r.requestId === requestId);
          return removed ? { ...c, classRequests: classRequestsOf(c).filter(r => r.requestId !== requestId), updatedAt: iso } : c;
        });
        return { ...reply(200, { ok: true }), ...(removed ? {} : { notApplied: "no-such-request" }) };
      });
    }

    if (action === "create-class") {
      const accountId = param("accountId");
      const teacher = isCoordinatorAccountId(accountId) ? await readTeacherAccount(container, accountId) : null;
      if (!usable(teacher, nowMs)) return teacherNotFound();
      const fields = normalizeClassFields(body);
      if (!fields.ok) return bad("CLASS_FIELDS_INVALID", fields.error);
      // The id is this layer's own (never the id a teacher's class form derives from the same key), and only a class this action is
      // still building is taken: `bagrutBuild` is on it from its creation until it is in the layer. So the action never brings in an
      // existing class, nor one the owner took out.
      const classId = classIdForRequestKey(body.requestKey, "bagrut-build|" + cohortId + "|" + accountId);
      if (!classId) return bad("REQUEST_KEY_INVALID", "مفتاح الطلب غير صالح.");
      if (!cohort.homerooms.some(h => h.classId === classId) && cohort.homerooms.length >= MAX_HOMEROOMS) return reply(409, { ok: false, code: "BAGRUT_TOO_MANY_HOMEROOMS", error: "بلغت الطبقة الحد الأقصى من الصفوف." });
      // SK1 — the class is stamped with ITS teacher's school (that teacher's stored account, never the request), when it exists.
      const schoolStamp = await schoolStampForAccount(container, teacher, deps, obs);
      return await change(event("class-created", { targetType: "class", targetId: classId, targetLabel: fields.value.name }, { accountId }), async () => {
        const createOnly = async (name, doc) => { try { return (await storage.uploadJsonConditional(container, name, doc, null)) || true; } catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; return false; } };
        // Each step is create-only or a set insertion, so the same request repeated finishes an interrupted one and doubles nothing.
        const classDoc = { ...buildNewClassroomDocument({ ...fields.value, programCode: "" }, iso, accountId, classId, schoolStamp), bagrutBuild: { cohortId } };
        const created = await memberIndex.createClass(container, classId, classDoc, () => createOnly(CLASS_PREFIX + classId + ".json", classDoc), { deps, created: r => r !== false });
        const doc = created ? null : await dl(CLASS_PREFIX + classId + ".json");
        if (!created && (!doc || doc.ownerId !== accountId || (doc.bagrutBuild?.cohortId !== cohortId && !cohort.homerooms.some(h => h.classId === classId))))
          return reply(409, { ok: false, code: "CLASS_REQUEST_USED", error: "أُنشئ هذا الصف من قبل ثم خرج من الطبقة. حدّث الصفحة لتنشئ صفًا جديدًا." });
        const pointed = await createOnly(homeroomPointerName(classId), { schemaVersion: 1, classId, cohortId });
        if (!pointed && (await dl(homeroomPointerName(classId)))?.cohortId !== cohortId)
          return reply(409, { ok: false, code: "BAGRUT_CLASS_IN_ANOTHER_COHORT", error: "هذا الصف صف تربوي في طبقة أخرى." });
        let added = false;
        try {
          await mutateAsBuilder(container, cohortId, actor, c => {
            added = !c.homerooms.some(h => h.classId === classId);
            if (added && c.homerooms.length >= MAX_HOMEROOMS) throw new BuildRefusal(reply(409, { ok: false, code: "BAGRUT_TOO_MANY_HOMEROOMS", error: "بلغت الطبقة الحد الأقصى من الصفوف." }));
            return added ? { ...c, homerooms: [...c.homerooms, { classId, addedAt: iso, addedBy: actor }], updatedAt: iso } : c;
          });
        } catch (e) {
          // Refused: what THIS request created a moment ago, and nobody changed since, goes with it — «not applied» is then true.
          if (e instanceof BuildRefusal && created) {
            // … unless a repeat of the same request finished it meanwhile: the class changed since, or the layer lists it.
            const now = await readCohort(container, cohortId).catch(() => null);   // unknown: nothing is deleted
            const gone = typeof created === "string" && now && !now.homerooms.some(h => h.classId === classId)
              && await memberIndex.deleteClass(container, classId, () => storage.deleteBlobConditional(container, CLASS_PREFIX + classId + ".json", created), { deps }).then(r => !r || r.succeeded !== false, () => false);
            if (gone && pointed) await storage.deleteBlob(container, homeroomPointerName(classId));
          }
          throw e;
        }
        await storage.mutateJsonWithRetry(container, CLASS_PREFIX + classId + ".json", c => { const { bagrutBuild: _built, ...rest } = c; return rest; });
        return { ...reply(added ? 201 : 200, { ok: true, classId, name: created ? fields.value.name : String(doc.name || "") }), ...(added ? {} : { notApplied: "duplicate" }) };
      });
    }

    if (action === "set-subject-teacher" || action === "remove-subject-teacher") {
      const accountId = param("accountId");
      if (!isCoordinatorAccountId(accountId)) return teacherNotFound();
      if (action === "remove-subject-teacher") {
        return await change(event("subject-teacher-removed", layerTarget, { accountId }), async () => {
          let removed = false;
          await mutateAsBuilder(container, cohortId, actor, c => {
            removed = subjectTeachersOf(c).some(t => t.accountId === accountId);
            return removed ? { ...c, subjectTeachers: subjectTeachersOf(c).filter(t => t.accountId !== accountId), updatedAt: iso } : c;
          });
          return { ...reply(200, { ok: true, accountId }), ...(removed ? {} : { notApplied: "not-a-subject-teacher" }) };
        });
      }
      if (!usable(await readTeacherAccount(container, accountId), nowMs)) return teacherNotFound();
      const subjectIds = Array.isArray(body.subjectIds) ? body.subjectIds.map(String) : null;
      if (!validSubjectIds(subjectIds)) return bad("BAGRUT_SUBJECTS_INVALID", "اختر من مادة واحدة إلى عشر مواد.");
      const rules = await activeRules(container, cohortId, deps);
      if (!rules) return reply(409, { ok: false, code: "BAGRUT_NO_RULESET", error: "لم تُفعَّل مواضيع هذه الطبقة وقواعدها بعد." });
      if (!subjectIds.every(id => rules.compiled.subject.has(id))) return bad("BAGRUT_SUBJECT_UNKNOWN", "مادة غير موجودة في قواعد الطبقة.");
      return await change(event("subject-teacher-set", layerTarget, { accountId, subjectIds }), async () => {
        await mutateAsBuilder(container, cohortId, actor, c => {
          const listed = subjectTeachersOf(c), kept = listed.find(t => t.accountId === accountId);
          if (!kept && listed.length >= MAX_SUBJECT_TEACHERS) throw new BuildRefusal(reply(409, { ok: false, code: "BAGRUT_TOO_MANY_SUBJECT_TEACHERS", error: "بلغت الطبقة الحد الأقصى من معلّمي المواد." }));
          return { ...c, subjectTeachers: [...listed.filter(t => t !== kept), { accountId, subjectIds, addedAt: kept ? kept.addedAt : iso, addedBy: kept ? kept.addedBy : actor, ...(kept ? { changedAt: iso, changedBy: actor } : {}) }], updatedAt: iso };
        });
        const { code } = await issueEnrolment(container, accountId, nowMs);
        return reply(200, { ok: true, accountId, subjectIds, enrolmentCode: code });
      });
    }

    // ── one class of the layer and its students ────────────────────────────────────────────────────────────────────────────────────
    const classroom = await layerClass();
    if (!classroom) return classNotFound();
    const classId = classroom.classId;
    const target = { targetType: "class", targetId: classId, targetLabel: String(classroom.name || classId) };
    const record = ev => note({ actor, ...ev });
    const withHeaders = r => ({ ...r, headers: { ...NO_STORE, ...(r.headers || {}) } });

    if (action === "update-class") return await atWrite(event("class-updated", target), async guarded => withHeaders(await updateClassLabels(guarded, classId, body, { mut: storage.mutateJsonWithRetry, record })), classId);
    if (action === "cancel-class") {
      const notEmpty = () => reply(409, { ok: false, code: "CLASS_NOT_EMPTY", error: "في الصف طلاب. يُلغى من هنا الصف الفارغ فقط." });
      if (entryOf(classId)?.addedBy !== actor) return reply(403, { ok: false, code: "CLASS_NOT_YOURS", error: "تلغي من هنا صفًا أنشأته أنت فقط. غيره يخرجه المالك من الطبقة." });
      // Every account of the class, archived ones too: nobody is taken out of reach.
      const occupied = async () => (await storage.listJson(container, USER_PREFIX)).some(u => u && u.role === "student" && (String(u.classId || "") === classId || isStudentSharedIn(u, classId)));
      if (await occupied()) return notEmpty();
      return await change(event("class-cancelled", target), async () => {
        const archivedNow = normalizeClassStatus(classroom) !== "archived";
        const restore = () => storage.mutateJsonWithRetry(container, CLASS_PREFIX + classId + ".json", c => { if (!c || c.archivedBy !== actor) return c; const { bagrutCancelled: _cancelled, ...rest } = applyClassLifecycleAction(c, "unarchive", { actor, now: iso }); return rest; });
        try {
          if (archivedNow) {
            const r = await changeClassLifecycle(container, classId, "archive", { mut: storage.mutateJsonWithRetry, ls: storage.listJson, record: () => {}, actor });
            if (r.status !== 200) return withHeaders(r);
          }
          // A student added between the look and the archive is seen now: the class goes back as it was.
          if (await occupied()) {
            await restore();
            return notEmpty();
          }
          // An unfinished creation's mark would let its old request bring the class back; and the class is known as this layer's own mistake.
          await storage.mutateJsonWithRetry(container, CLASS_PREFIX + classId + ".json", c => { const { bagrutBuild: _built, ...rest } = c; return { ...rest, bagrutCancelled: { cohortId } }; });
          await mutateAsBuilder(container, cohortId, actor, c => ({ ...c, homerooms: c.homerooms.filter(h => h.classId !== classId), updatedAt: iso }));
        } catch (e) {
          if (archivedNow) await restore().catch(x => obs?.logError?.("bagrut.build.restore", x));   // it stays in the layer, so it stays open; if this fails too, repeating the cancel finishes it
          throw e;
        }
        const pointer = await dl(homeroomPointerName(classId));
        if (pointer && pointer.cohortId === cohortId) await storage.deleteBlob(container, homeroomPointerName(classId));
        return reply(200, { ok: true });
      });
    }

    if (normalizeClassStatus(classroom) === "archived") return bad("CLASS_ARCHIVED", "الصف مؤرشف، فلا يتغيّر طلابه من هنا.");

    if (action === "rename-student") {
      const student = await homeStudent(classroom);
      if (!student) return studentNotFound();
      const input = { firstName: body.firstName, familyName: body.familyName, expectedProfileRevision: Number.isInteger(body.expectedProfileRevision) ? body.expectedProfileRevision : -1 };   // the names only: no identity number, password or class is read
      return await atWrite(event("student-renamed", { targetType: "student", targetId: student.userId, targetLabel: student.userId }, { classId }), async guarded => {
        const r = await updateStudentProfile(guarded, student.userId, student, input, { newClassId: classId, actor, rec: (_c, ev) => record(ev), obs });
        return r.status === 200 ? reply(200, { ok: true }) : withHeaders(r);
      }, classId);
    }

    if (action === "move-preview" || action === "move-student") {
      const student = await homeStudent(classroom);
      if (!student) return studentNotFound();
      const to = await layerClass("toClassId");
      if (!to) return classNotFound();
      if (to.classId === classId) return bad("SAME_CLASS", "اختر صفًا آخر من الطبقة.");
      if (normalizeClassStatus(to) === "archived") return bad("CLASS_ARCHIVED", "الصف الذي اخترته مؤرشف.");
      if (action === "move-preview") {
        const seen = await previewStudentTransfer(container, student, classroom, to);
        return reply(200, { ok: true, displayName: seen.displayName, pendingGrading: seen.pendingGrading });
      }
      return await atWrite(event("student-moved", { targetType: "student", targetId: student.userId, targetLabel: student.userId }, { fromClassId: classId, toClassId: to.classId }), async guarded => {
        if (to.ownerId === classroom.ownerId) {   // the same teacher: his own move
          try {
            const r = await updateStudentProfile(guarded, student.userId, student, {}, { newClassId: to.classId, actor, rec: (_c, ev) => record(ev), obs, moveOnly: true });
            return r.status === 200 ? reply(200, { ok: true }) : withHeaders(r);
          } catch (e) {
            // His pending work was looked for BEFORE the write, so if he is in the class now only what follows it failed: finish that.
            const now = e instanceof BuildRefusal ? null : await dl(USER_PREFIX + student.userId + ".json").catch(() => null);
            if (!now || !isStudentClassMember(now, to.classId)) throw e;
            obs?.logError?.("bagrut.build.moveFinished", e);
            await removeFromRosterIndex(container, classId, [student.userId], { obs, operation: "update-move" }).catch(() => {});
            await addToRosterIndex(container, to.classId, [student.userId], { obs, operation: "update-move" }).catch(() => {});
            await record({ action: "student.move", targetType: "student", targetId: student.userId, targetLabel: student.userId, details: { fromClassId: classId, toClassId: to.classId } });
            return reply(200, { ok: true });
          }
        }
        try {
          await transferStudent(guarded, { userId: student.userId, fromClassId: classId, toClassId: to.classId, from: classroom.ownerId, to: to.ownerId, actor, nowMs }, { obs });
        } catch (e) {
          if (e instanceof TransferRefusal) return reply(e.status, { ok: false, code: e.code, error: e.message });
          // He moved, every check passed and only the transfer's own record failed: the answer says so (the owner audit holds the move).
          if (!e || e.onlyLedgerFailed !== true) throw e;
          obs?.logError?.("bagrut.build.transferRecord", e);
        }
        await record({ action: "student.transfer", targetType: "student", targetId: student.userId, targetLabel: student.userId, details: { fromClassId: classId, toClassId: to.classId } });
        return reply(200, { ok: true });
      }, [classId, to.classId]);
    }

    if (action === "unenroll-student") {
      const userId = param("userId");
      return await atWrite(event("student-unenrolled", target, { userId }), async guarded => {
        try {
          const r = await unenrollStudent(guarded, classId, userId, { actor, nowMs, obs });
          await record({ action: "student.unenroll", targetType: "student", targetId: userId, targetLabel: userId, details: { classId } });
          return reply(200, { ok: true, rosterSynced: r.rosterSynced });
        } catch (e) {
          if (e instanceof EnrollmentRefusal) return reply(e.status, { ok: false, code: e.code, ...e.extra, error: e.message });
          throw e;
        }
      }, classId);
    }

    // Whether a number has an account is told only with its record: a look-up that found one is written to the owner audit first.
    const lookedUp = async (counts, answer) => {
      if (!Object.values(counts).some(Boolean)) return answer();
      const noted = await recordOwnerChange(container, event("students-looked-up", target, counts), async () => reply(200, { ok: true }), { write });   // the look itself happened, whatever its answer is
      return noted.status === 200 ? answer() : noted;
    };
    /** The preview rows, each existing account marked: already in this class, or in another class of the layer. */
    const previewRows = async items => {
      const rows = await buildImportPreview(container, items, null, { enrollInto: classId });
      return await storage.mapConcurrent(rows, storage.getReadConcurrency(), async row => {
        if (!row.existingStudent) return row;
        const classes = studentClassIds(await dl(USER_PREFIX + row.existingStudent.userId + ".json"));
        if (classes.includes(classId)) return { ...row, inClass: true };
        return classes.some(id => scope.classIds.includes(id)) ? { ...row, status: "duplicate", inLayer: true } : row;
      });
    };
    const proceed = () => stillMay(classId);

    if (action === "add-student") {
      const answer = await atWrite(event("student-added", target), async guarded => {
        try {
          // `visible` answers no: an identity number already in use is refused without naming its student, teacher or class.
          const r = await addStudentToClass(guarded, classroom, { firstName: body.firstName, familyName: body.familyName, identityNumber: body.identityNumber }, { visible: async () => false, record, obs });
          return withHeaders({ ...r, status: 201 });
        } catch (e) {
          const refused = studentErrorReply(e);
          if (!refused) throw e;
          return withHeaders(refused);
        }
      }, classId);
      return answer.status === 409 ? await lookedUp({ existing: 1 }, () => answer) : answer;
    }

    if (action === "enroll-students") {
      const wanted = normalizeBulkStudents((Array.isArray(body.identityNumbers) ? body.identityNumbers : []).map(identityNumber => ({ identityNumber })));
      if (!wanted.length) return bad("STUDENTS_EMPTY", "اختر طالبًا واحدًا على الأقل.");
      if (wanted.length > MAX_IMPORT_ROWS) return bad("STUDENTS_TOO_MANY", "يمكن إضافة " + MAX_IMPORT_ROWS + " طالبًا كحد أقصى في العملية الواحدة.");
      // By identity number only (never by an internal id from the request): the same look-up as the preview decides who has an account.
      const rows = await previewRows(wanted.map(w => ({ ...w, firstName: "-", familyName: "-" })));
      const found = rows.filter(r => r.status === "existing");
      const refused = rows.filter(r => r.status !== "existing").map(r => ({ identityNumber: r.identityNumber, error: r.status === "valid" ? "لا حساب لهذا الرقم." : r.existingStudent ? coordinatorRow(r).error : r.error }));
      if (!found.length) return await lookedUp({ other: rows.filter(r => r.existingStudent).length }, () => reply(200, { ok: true, enrolled: 0, errors: refused }));
      return await lookedUp({ existing: found.length, other: rows.filter(r => r.existingStudent).length - found.length }, () => atWrite(event("students-enrolled", target, { rows: found.length }), async guarded => {
        const r = await enrollStudents(guarded, classroom, found.map(x => x.existingStudent.userId), { actor, nowMs, obs, proceed });
        if (r.enrolled.length) await record({ action: "student.enroll", ...target, details: { classId, enrolledCount: r.enrolled.length, failedCount: r.errors.length } });
        const identityOf = id => found.find(x => x.existingStudent.userId === id)?.identityNumber || "";
        return reply(200, { ok: true, enrolled: r.enrolled.length, rosterSynced: r.rosterSynced, errors: [...refused, ...r.errors.map(e => ({ identityNumber: identityOf(e.userId), error: e.code === "SHARED_LIMIT" || e.code === "STUDENT_ARCHIVED" ? NOT_FROM_HERE : e.error }))] });
      }, classId));
    }

    const students = normalizeBulkStudents(body.students);
    if (!students.length) return bad("STUDENTS_EMPTY", "القائمة لا تحتوي بيانات طلاب صالحة.");
    if (students.length > MAX_IMPORT_ROWS) return bad("STUDENTS_TOO_MANY", "يمكن استيراد " + MAX_IMPORT_ROWS + " طالبًا كحد أقصى في العملية الواحدة.");
    if (action === "preview-import") {
      const rows = await previewRows(students), preview = rows.map(coordinatorRow);
      const count = status => preview.filter(r => r.status === status).length;
      const existing = count("existing");
      // It names students of other teachers, or says that a number has an account: recorded before it is served, counts only.
      return await lookedUp({ existing, other: rows.filter(r => r.existingStudent).length - existing }, () => reply(200, { ok: true, preview, valid: count("valid"), existing, duplicates: count("duplicate"), invalid: count("invalid") }));
    }
    const answer = await atWrite(event("students-imported", target, { rows: students.length }), async guarded =>
      withHeaders(await importStudentsToClass(guarded, classroom, students, { importId: body.importId, visible: async () => false, record, obs, proceed })), classId);
    const taken = answer.status === 200 ? answer.jsonBody.errors.filter(e => e.duplicate).length : 0;
    const told = await lookedUp({ other: taken }, () => answer);
    if (told === answer || !answer.jsonBody.imported) return told;
    // Students were created and only the look-up's record failed: their passwords are handed over, and which number is in use is not told.
    return { ...answer, jsonBody: { ...answer.jsonBody, duplicates: 0, errors: answer.jsonBody.errors.map(e => ({ ...e, duplicate: false, error: "تعذّر إنشاء هذا الطالب. أعد المحاولة." })) } };
  } catch (e) {
    if (e instanceof BuildRefusal) return e.response;
    if (e?.code === "COHORT_NOT_FOUND") return notFound();
    const refused = studentErrorReply(e);
    if (refused) return { ...refused, headers: { ...NO_STORE, ...refused.headers } };
    obs?.logError?.("bagrut.build.error", e, { action });
    return reply(503, { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." }, { "Retry-After": "5" });
  }
}

app.http("bagrutBuild", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-build/{action?}", handler: withObservability("bagrut-build", handler) });
module.exports = { handler, TEACHER_PRESET };

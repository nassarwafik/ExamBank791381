const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const storage = require("../lib/platform-storage");
const { recordAuditEvent, recordOwnerAuditEventStrict, recordOwnerChange, recordOwnerChangeAtWrite } = require("../lib/audit-log");
const { resolveBagrutScope, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS, issueEnrolment } = require("../lib/identity/teacher-mfa");
const { MAX_HOMEROOMS, MAX_SUBJECT_TEACHERS, validSubjectIds, coordinatorBuild, isCoordinatorAccountId, isCoordinatorOf, subjectTeachersOf, homeroomPointerName, mutateCohort } = require("../lib/bagrut/cohorts");
const { activeRules } = require("../lib/bagrut/rulesets");
const { newTeacherAccountId, readTeacherAccount, listTeacherAccounts, usernameAvailable, createTeacherAccount, newInvitation, writeInvitationPointer, trialEnded } = require("../lib/identity/teacher-accounts");
const { buildRevision, writeRevision } = require("../lib/access/revisions");
const { isSafeId } = require("../lib/roster-input");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { isStudentInClass, isStudentSharedIn } = require("../lib/class-membership");
const { enrollStudents, unenrollStudent, EnrollmentRefusal } = require("../lib/shared-enrollment");
const { buildNewClassroomDocument, classIdForRequestKey, normalizeClassFields, updateClassLabels, CLASS_PREFIX } = require("./manage-classrooms");
const { addStudentToClass, importStudentsToClass, studentErrorReply, normalizeBulkStudents, buildImportPreview, MAX_IMPORT_ROWS } = require("./manage-students");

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
//
// This is NOT an owner route: a teacher token never reaches one. Who may call it, in every access mode:
//   the capability, then resolveBagrutScope's LAYER (a coordinator of that cohort, an ACTIVE layer, a second factor — of the last ten
//   minutes for every POST, as the owner's own changes), then the owner's switch on that cohort (`coordinatorBuild`, off by default).
// A class is reachable only as a homeroom of the layer right now. Still the owner's alone: the layer itself, its coordinators and
// principals, adding an EXISTING class of a teacher, removing or moving a class, any change to an existing teacher account, and a
// student's details or password (the homeroom teacher has those for his class).
//
// Every change is recorded in the OWNER audit BEFORE it happens (no record: 503 and nothing changes), with the coordinator as its
// actor, and then in the platform audit. No name of a student, identity number, password, link or code is written to either.

const USER_PREFIX = "platform/users/";
const TEACHER_PRESET = Object.freeze({ id: "bagrut-homeroom-teacher", version: 4 });
const POSTS = new Set(["create-teacher", "create-class", "update-class", "add-student", "preview-import", "import-students", "enroll-students", "unenroll-student", "set-subject-teacher", "remove-subject-teacher"]);
const reply = (status, body, extra = {}) => ({ status, headers: { ...NO_STORE, ...extra }, jsonBody: body });
const bad = (code, error) => reply(400, { ok: false, code, error });
const notFound = () => reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
const classNotFound = () => reply(404, { ok: false, code: "CLASS_NOT_FOUND", error: "الصف غير موجود في هذه الطبقة." });
const teacherNotFound = () => reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود أو موقوف." });
const buildOff = () => reply(403, { ok: false, code: "BAGRUT_BUILD_OFF", error: "بناء الطبقة غير مفعَّل للمركّز. يفعّله مالك المنصة لهذه الطبقة." });
const usable = (a, nowMs) => Boolean(a && isCoordinatorAccountId(a.accountId) && a.role === "teacher" && a.status !== "suspended" && !trialEnded(a, nowMs));

class BuildRefusal extends Error { constructor(response) { super("refused"); this.response = response; } }
/** The cohort's write, decided again on the document being written: the layer active, the switch on, the actor still its coordinator. */
const mutateAsBuilder = (container, cohortId, account, mutate) => mutateCohort(container, cohortId, c => {
  if (c.status !== "active" || !coordinatorBuild(c) || !isCoordinatorOf(c, account)) throw new BuildRefusal(buildOff());
  return mutate(c);
});

/** A preview row for a coordinator: an existing account is named, its teacher, class and internal id are not. */
function coordinatorRow(row) {
  const { existingStudent, message: _dropped, ...rest } = row;
  if (!existingStudent) return rest;
  const known = existingStudent.displayName ? " باسم " + existingStudent.displayName : "";
  if (row.status === "existing") return { ...rest, displayName: existingStudent.displayName, message: "له حساب مسبقًا" + known + ". يمكن إضافة الحساب نفسه إلى هذا الصف أيضًا." };
  return { ...rest, error: existingStudent.archived ? "الطالب مؤرشف عند معلمه. يُستعاد من الأرشيف قبل إضافته إلى صف آخر." : "الطالب موجود في هذا الصف مسبقًا." };
}

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-build.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const reading = method === "GET" && (action === "" || action === "students");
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
    const layerClass = async () => {
      const classId = param("classId");
      if (!scope.classIds.includes(classId)) return null;
      const doc = await dl(CLASS_PREFIX + classId + ".json");
      return doc && String(doc.classId || "") === classId && isCoordinatorAccountId(doc.ownerId) ? doc : null;
    };

    if (reading && !action) {
      const accounts = await listTeacherAccounts(container);
      const nameOf = id => String((accounts.find(a => a.accountId === id) || {}).displayName || "");
      const docs = await storage.mapConcurrent(scope.classIds, storage.getReadConcurrency(), id => dl(CLASS_PREFIX + id + ".json"));
      const homerooms = docs.filter((c, i) => c && String(c.classId || "") === scope.classIds[i]).map(c => ({
        classId: c.classId, name: String(c.name || ""), grade: String(c.grade || ""), schoolYear: String(c.schoolYear || ""), archived: normalizeClassStatus(c) === "archived",
        teacherId: String(c.ownerId || ""), teacherName: nameOf(c.ownerId), students: Array.isArray(c.studentIds) ? c.studentIds.length : 0
      }));
      const rules = await activeRules(container, cohortId, deps);
      return reply(200, {
        ok: true, homerooms,
        teachers: accounts.filter(a => usable(a, nowMs)).map(a => ({ accountId: a.accountId, displayName: String(a.displayName || "") })).sort((a, b) => a.displayName.localeCompare(b.displayName, "ar")),
        subjectTeachers: subjectTeachersOf(cohort).map(t => ({ accountId: t.accountId, displayName: nameOf(t.accountId), subjectIds: [...t.subjectIds] })),
        subjects: rules ? rules.compiled.rules.subjects.map(s => ({ subjectId: s.subjectId, label: String((s.labels && (s.labels.ar || s.labels.he)) || s.subjectId) })) : []
      });
    }
    if (reading) {
      const classroom = await layerClass();
      if (!classroom) return classNotFound();
      const ids = [...new Set((Array.isArray(classroom.studentIds) ? classroom.studentIds : []).filter(isSafeId))];
      const docs = await storage.mapConcurrent(ids, storage.getReadConcurrency(), id => dl(USER_PREFIX + id + ".json"));
      const students = docs.filter((s, i) => s && String(s.userId || "") === ids[i] && isStudentInClass(s, classroom.classId))
        .map(s => ({ userId: s.userId, displayName: String(s.displayName || ""), shared: isStudentSharedIn(s, classroom.classId) }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
      return reply(200, { ok: true, classId: classroom.classId, students });
    }

    // ── changes: the owner audit first (strict), then the change, then the platform audit (best effort) ─────────────────────────────
    const write = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;
    const event = (name, target, details = {}) => ({ actor, action: "bagrut.build." + name, ...target, details: { cohortId, ...details } });
    const note = async ev => { try { await (deps.recordAuditEvent || recordAuditEvent)(container, ev); } catch { /* the strict record is the owner's */ } };
    const change = (ev, apply) => recordOwnerChange(container, ev, async () => { const r = await apply(); if (r.status < 300 && !r.notApplied) await note(ev); return r; }, { write });
    const atWrite = (ev, apply) => recordOwnerChangeAtWrite(container, ev, apply, { write });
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
        status: "invited", credential: null, invitation: inv.record, authVersion: 1, sessions: [],
        accessRevisionId: revision.revisionId, accessPreset: { ...revision.preset }, accessGrants: 0, accessDenies: 0, createdAt: iso, createdBy: actor, updatedAt: iso
      };
      return await change(event("teacher-created", { targetType: "teacher-account", targetId: accountId, targetLabel: name.username }, { preset: revision.preset }), async () => {
        await writeRevision(container, revision);   // before the account: it never exists without its access (P3-B2)
        if (!(await createTeacherAccount(container, account)).ok) return taken();
        await writeInvitationPointer(container, inv.token, accountId);
        return reply(201, { ok: true, teacher: { accountId, username: name.username, displayName }, invitation: { invitationPath: "#/invite/" + inv.token, expiresAt: new Date(inv.record.expiresAtMs).toISOString() } });
      });
    }

    if (action === "create-class") {
      const accountId = param("accountId");
      if (!isCoordinatorAccountId(accountId) || !usable(await readTeacherAccount(container, accountId), nowMs)) return teacherNotFound();
      const fields = normalizeClassFields(body);
      if (!fields.ok) return bad("CLASS_FIELDS_INVALID", fields.error);
      const classId = classIdForRequestKey(body.requestKey, accountId);
      if (!classId) return bad("REQUEST_KEY_INVALID", "مفتاح الطلب غير صالح.");
      if (!cohort.homerooms.some(h => h.classId === classId) && cohort.homerooms.length >= MAX_HOMEROOMS) return reply(409, { ok: false, code: "BAGRUT_TOO_MANY_HOMEROOMS", error: "بلغت الطبقة الحد الأقصى من الصفوف." });
      return await change(event("class-created", { targetType: "class", targetId: classId, targetLabel: fields.value.name }, { accountId }), async () => {
        const createOnly = async (name, doc) => { try { await storage.uploadJsonConditional(container, name, doc, null); return true; } catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; return false; } };
        // Each step is create-only or a set insertion, so the same request repeated finishes an interrupted one and doubles nothing.
        const created = await createOnly(CLASS_PREFIX + classId + ".json", buildNewClassroomDocument({ ...fields.value, programCode: "" }, iso, accountId, classId));
        if (!created && (await dl(CLASS_PREFIX + classId + ".json"))?.ownerId !== accountId) return classNotFound();
        if (!(await createOnly(homeroomPointerName(classId), { schemaVersion: 1, classId, cohortId })) && (await dl(homeroomPointerName(classId)))?.cohortId !== cohortId)
          return reply(409, { ok: false, code: "BAGRUT_CLASS_IN_ANOTHER_COHORT", error: "هذا الصف صف تربوي في طبقة أخرى." });
        let added = false;
        await mutateAsBuilder(container, cohortId, actor, c => {
          added = !c.homerooms.some(h => h.classId === classId);
          if (added && c.homerooms.length >= MAX_HOMEROOMS) throw new BuildRefusal(reply(409, { ok: false, code: "BAGRUT_TOO_MANY_HOMEROOMS", error: "بلغت الطبقة الحد الأقصى من الصفوف." }));
          return added ? { ...c, homerooms: [...c.homerooms, { classId, addedAt: iso, addedBy: actor }], updatedAt: iso } : c;
        });
        return { ...reply(added ? 201 : 200, { ok: true, classId }), ...(added ? {} : { notApplied: "duplicate" }) };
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

    if (action === "update-class") return await atWrite(event("class-updated", target), async guarded => withHeaders(await updateClassLabels(guarded, classId, body, { mut: storage.mutateJsonWithRetry, record })));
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
      });
    }
    if (normalizeClassStatus(classroom) === "archived") return bad("CLASS_ARCHIVED", "الصف مؤرشف، فلا يُضاف إليه طلاب.");

    if (action === "add-student") {
      return await atWrite(event("student-added", target), async guarded => {
        // `visible` answers no: an identity number already in use is refused without naming its student, teacher or class.
        const r = await addStudentToClass(guarded, classroom, { firstName: body.firstName, familyName: body.familyName, identityNumber: body.identityNumber }, { visible: async () => false, record, obs });
        return withHeaders({ ...r, status: 201 });
      });
    }

    if (action === "enroll-students") {
      const wanted = normalizeBulkStudents((Array.isArray(body.identityNumbers) ? body.identityNumbers : []).map(identityNumber => ({ identityNumber })));
      if (!wanted.length) return bad("STUDENTS_EMPTY", "اختر طالبًا واحدًا على الأقل.");
      if (wanted.length > MAX_IMPORT_ROWS) return bad("STUDENTS_TOO_MANY", "يمكن إضافة " + MAX_IMPORT_ROWS + " طالبًا كحد أقصى في العملية الواحدة.");
      // By identity number only (never by an internal id from the request): the same look-up as the preview decides who has an account.
      const rows = await buildImportPreview(container, wanted.map(w => ({ ...w, firstName: "-", familyName: "-" })), null, { enrollInto: classId });
      const found = rows.filter(r => r.status === "existing");
      const refused = rows.filter(r => r.status !== "existing").map(r => ({ identityNumber: r.identityNumber, error: r.status === "valid" ? "لا حساب لهذا الرقم." : r.existingStudent ? coordinatorRow(r).error : r.error }));
      if (!found.length) return reply(200, { ok: true, enrolled: 0, errors: refused });
      return await atWrite(event("students-enrolled", target, { rows: found.length }), async guarded => {
        const r = await enrollStudents(guarded, classroom, found.map(x => x.existingStudent.userId), { actor, nowMs, obs });
        if (r.enrolled.length) await record({ action: "student.enroll", ...target, details: { classId, enrolledCount: r.enrolled.length, failedCount: r.errors.length } });
        const identityOf = id => found.find(x => x.existingStudent.userId === id)?.identityNumber || "";
        return reply(200, { ok: true, enrolled: r.enrolled.length, rosterSynced: r.rosterSynced, errors: [...refused, ...r.errors.map(e => ({ identityNumber: identityOf(e.userId), error: e.error }))] });
      });
    }

    const students = normalizeBulkStudents(body.students);
    if (!students.length) return bad("STUDENTS_EMPTY", "القائمة لا تحتوي بيانات طلاب صالحة.");
    if (students.length > MAX_IMPORT_ROWS) return bad("STUDENTS_TOO_MANY", "يمكن استيراد " + MAX_IMPORT_ROWS + " طالبًا كحد أقصى في العملية الواحدة.");
    if (action === "preview-import") {
      const preview = (await buildImportPreview(container, students, null, { enrollInto: classId })).map(coordinatorRow);
      const count = status => preview.filter(r => r.status === status).length;
      const counts = { valid: count("valid"), existing: count("existing"), duplicates: count("duplicate"), invalid: count("invalid") };
      const answer = () => reply(200, { ok: true, preview, ...counts });
      // It names students of other teachers: recorded before it is served, counts only.
      return counts.existing ? await recordOwnerChange(container, event("students-looked-up", target, counts), async () => answer(), { write }) : answer();
    }
    return await atWrite(event("students-imported", target, { rows: students.length }), async guarded =>
      withHeaders(await importStudentsToClass(guarded, classroom, students, { importId: body.importId, visible: async () => false, record, obs })));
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

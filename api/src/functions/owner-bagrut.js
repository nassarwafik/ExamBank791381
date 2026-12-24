const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { recordOwnerAuditEventStrict, recordOwnerChange } = require("../lib/audit-log");
const { requireOwnerSession, stepUpDenial, NO_STORE } = require("../lib/identity/owner-session");
const { readTeacherAccount } = require("../lib/identity/teacher-accounts");
const { downloadJsonOrNull, listJson, uploadJsonConditional, isConcurrencyConflict, deleteBlob } = require("../lib/platform-storage");
const { isSafeId } = require("../lib/roster-input");
const { downloadJsonWithEtagOrNull } = require("../lib/platform-storage");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { isSchoolId, readSchool } = require("../lib/schools");
const {
  MAX_HOMEROOMS, MAX_COORDINATORS, MAX_PRINCIPALS, MAX_SUBJECT_TEACHERS, validSubjectIds, isCohortId, isCoordinatorAccountId, cohortDocName, homeroomPointerName, newCohortId, normalizeCohortLabel,
  validGraduationYear, readCohort, listCohorts, mutateCohort, principalsOf, subjectTeachersOf, twoPersonActivation, twoPersonImport, coordinatorBuild, classRequestsOf
} = require("../lib/bagrut/cohorts");
const { readTeacherMfa, isEnrolled, issueEnrolment } = require("../lib/identity/teacher-mfa");
const { staffAccess } = require("../lib/bagrut/staff-access");
const { readScopeRoster, ownerCohortClasses } = require("../lib/bagrut/scope");
const { activeRules, readSettings } = require("../lib/bagrut/rulesets");
const { readRosterRecords } = require("../lib/bagrut/records");
const { scopeReport, logReportMeasure } = require("../lib/bagrut/report");
const { schoolToday } = require("../lib/bagrut/clock");
const { readCohortForDeletion, listUnfinishedDeletions, markDeleting, eraseCohort } = require("../lib/bagrut/cohort-delete");
const retention = require("../lib/bagrut/retention");
const { buildCohortExport } = require("../lib/bagrut/export");

// BGR2 — «بجروتي+»: the OWNER sets up the module (docs/enterprise-bagrut-bgr-plan.md §4.1, §4.2, §4.4). Route: /api/owner-bagrut/{action?}
// (owner session only; a teacher or student token never reaches it). Nothing of the module exists until the owner creates a cohort.
//
//   GET                                                   → { cohorts: [{ cohortId, label, graduationYear, schoolId, homerooms:
//                                                             [{ classId, name, teacherId }], coordinators: [{ accountId, username,
//                                                             displayName, enrolled }] }] }
//   GET  report ?cohortId=                                → { cohort, report } — BGR7: the layer's report (statuses, subjects, exams
//                                                             ahead), read only, with a recent second-factor check
//   GET  export ?cohortId=                                → { export } — BGR40: a COPY of the layer (lib/bagrut/export.js: the layer, its
//                                                             settings, rule sets and snapshots, each student's record with his display
//                                                             name; no identity number, no staff note), for the owner to keep before he
//                                                             deletes it. A recent second-factor check, and recorded in the owner audit
//                                                             BEFORE it is served (nothing is served when it cannot be recorded)
//   POST create             { label, graduationYear, schoolId? }   → 201 { cohort }
//   POST rename             { cohortId, label }
//   POST add-homeroom       { cohortId, classId }         the class becomes a homeroom of the cohort. It must exist and carry a
//                                                         console teacher as its stamped owner (that teacher is the homeroom teacher);
//                                                         a class is the homeroom of ONE cohort (a create-only pointer decides)
//   POST remove-homeroom    { cohortId, classId }
//   POST add-coordinator    { cohortId, accountId }       → { enrolmentCode | null } — the one-time code for the coordinator's second
//                                                         factor, shown ONCE (null when that account is already enrolled)
//   POST remove-coordinator { cohortId, accountId }
//   POST add-principal      { cohortId, accountId }       BGR35 → { enrolmentCode | null } — a PRINCIPAL reads the layer's COUNTS only
//                                                         (no student, name or grade), with his own second factor. At most 5
//   POST remove-principal   { cohortId, accountId }
//   POST add-subject-teacher    { cohortId, accountId, subjectIds }   BGR36 → { enrolmentCode | null } — a SUBJECT TEACHER reads and enters
//                                                         the grades of THOSE subjects' questionnaires only, for every student of the layer,
//                                                         with his own second factor. The subjects must be in the layer's active rules; asked
//                                                         again, his subjects are replaced. At most 30 per layer
//   POST remove-subject-teacher { cohortId, accountId }
//   POST two-person         { cohortId, on }              BGR37 — activating the layer's rules needs a SECOND coordinator's approval
//                                                         (bagrut-rules.js approve). Turning it on needs two coordinators at least (409
//                                                         BAGRUT_TWO_PERSON_NEEDS_TWO) and an active layer; turning it off is always
//                                                         possible. Repeated → { changed: false }, nothing recorded
//   POST two-person-import  { cohortId, on }              BGR41 — applying an IMPORT batch needs a SECOND coordinator's approval
//                                                         (bagrut-import.js approve), with the same conditions as two-person above
//   POST coordinator-build  { cohortId, on }              BGR44 — the layer's coordinators may build it (functions/bagrut-build.js): new
//                                                         homeroom classes, their teachers and students, its subject teachers. Off by
//                                                         default; turning it off is always possible
//   POST add-homeroom's requestId · POST decline-class-request { cohortId, requestId }   BGR45 — the owner answers a coordinator's request to
//                                                         bring an existing class in: approving IS add-homeroom (a class of the teacher
//                                                         the request names); declining keeps the request, marked, for the coordinator
//   POST retention          { keepYears: 1..15 | null, expectedRev }   BGR38 — how long an ARCHIVED layer is kept before the owner's card
//                                                         shows it «due for deletion». NOTHING is deleted automatically: the owner
//                                                         deletes a due layer himself with delete-cohort below. null (the default):
//                                                         no layer is ever due. GET carries { retention: { rev, keepYears } | null }
//                                                         and, per cohort, { retentionDueAt, retentionDue }
//   POST reset-mfa          { accountId }                 → { enrolmentCode } — removes the account's factor, recovery codes and
//                                                         step-ups and issues a new code (the recovery path)
//   POST archive            { cohortId }                  BGR30 — the layer graduated: read as before, written by no teacher (409
//                                                         BAGRUT_COHORT_ARCHIVED). Nothing is deleted; no homeroom or coordinator is added
//                                                         to it (a class can still be REMOVED, which frees it for a new layer)
//   POST unarchive          { cohortId }                  BGR30 — back to active
//   POST delete-cohort      { cohortId, confirmLabel }    BGR9 — deletes an EMPTY layer (no homeroom, no coordinator; 409 otherwise),
//                                                         the layer's name typed again (400 otherwise): its student records, rule sets,
//                                                         settings and import batches. Its change log and the owner audit are KEPT
//                                                         (lib/bagrut/cohort-delete.js). A deletion that did not finish is listed by
//                                                         GET under `unfinished`, and the same request finishes it.
//
// Every POST needs a recent second-factor check (step-up) and is recorded in the owner audit log BEFORE it happens (P10-L): if the
// record cannot be written, nothing changes. A code is never written to the audit log. The module's documents are the only ones
// written here: no class, student or teacher-account document changes shape. The school link is presentation only.

const CLASS_PREFIX = "platform/classes/";
const reply = (status, body, extra = {}) => ({ status, headers: { ...NO_STORE, ...extra }, jsonBody: body });
const bad = (code, error) => reply(400, { ok: false, code, error });
const COHORT_NOT_FOUND = () => reply(404, { ok: false, code: "BAGRUT_COHORT_NOT_FOUND", error: "الطبقة غير موجودة." });
const NOT_EMPTY = () => reply(409, { ok: false, code: "BAGRUT_COHORT_NOT_EMPTY", error: "أزل الصفوف التربوية والمركّزين والمديرين ومعلّمي المواد من الطبقة قبل حذفها." });

async function handler(request, deps = {}, obs = null) {
  const nowMs = deps.now ? deps.now() : Date.now();
  const iso = new Date(nowMs).toISOString();
  const write = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;   // every change is recorded BEFORE it happens
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();

  const auth = await requireOwnerSession(request, deps);
  if (!auth.ok) return auth.response;
  const { owner, session, container } = auth;
  const actor = "owner:" + owner.accountId;

  try {
    if (method === "GET" && !action) {
      const kept = await retention.readRetention(container, deps);   // BGR38: null when not understood → no layer is due
      const out = [], cohorts = await listCohorts(container);
      // BGR45: a waiting request names a teacher and a class; the owner chooses among that teacher's active classes outside any layer.
      const waiting = cohort => (cohort.status === "active" ? classRequestsOf(cohort).filter(r => !r.declinedAt) : []);
      const allClasses = cohorts.some(c => waiting(c).length) ? await (deps.listJson || listJson)(container, CLASS_PREFIX) : [];
      const access = await staffAccess(container, deps);   // BGR61: what each member's account lacks for his role (told, never granted)
      const inLayers = new Set(cohorts.flatMap(c => c.homerooms.map(h => h.classId)));
      for (const cohort of cohorts) {
        const homerooms = [];
        for (const h of cohort.homerooms) {
          const classroom = await downloadJsonOrNull(container, CLASS_PREFIX + h.classId + ".json");
          homerooms.push({ classId: h.classId, name: String((classroom && classroom.name) || ""), teacherId: classroom && typeof classroom.ownerId === "string" ? classroom.ownerId : "", missing: !classroom, ...await access.told(classroom && typeof classroom.ownerId === "string" ? classroom.ownerId : "", "homeroom") });
        }
        const coordinators = [];
        for (const c of cohort.coordinators) {
          const account = await readTeacherAccount(container, c.accountId);
          coordinators.push({ accountId: c.accountId, username: String((account && account.username) || ""), displayName: String((account && account.displayName) || ""), enrolled: isEnrolled(await readTeacherMfa(container, c.accountId)), ...await access.told(c.accountId, "coordinator") });
        }
        const principals = [];
        for (const c of principalsOf(cohort)) {
          const account = await readTeacherAccount(container, c.accountId);
          principals.push({ accountId: c.accountId, username: String((account && account.username) || ""), displayName: String((account && account.displayName) || ""), enrolled: isEnrolled(await readTeacherMfa(container, c.accountId)), ...await access.told(c.accountId, "principal") });
        }
        const subjectTeachers = [];
        for (const c of subjectTeachersOf(cohort)) {
          const account = await readTeacherAccount(container, c.accountId);
          subjectTeachers.push({ accountId: c.accountId, username: String((account && account.username) || ""), displayName: String((account && account.displayName) || ""), enrolled: isEnrolled(await readTeacherMfa(container, c.accountId)), subjectIds: [...c.subjectIds], ...await access.told(c.accountId, "subject") });
        }
        // BGR36: the subjects of the layer's active rules (ids and names only), for choosing a subject teacher's subjects.
        const rules = await activeRules(container, cohort.cohortId, deps);
        const subjects = rules ? rules.compiled.rules.subjects.map(x => ({ subjectId: x.subjectId, label: String((x.labels && (x.labels.ar || x.labels.he)) || x.subjectId) })) : [];
        out.push({ cohortId: cohort.cohortId, label: cohort.label, graduationYear: cohort.graduationYear, schoolId: cohort.schoolId || null, status: cohort.status, archivedAt: cohort.archivedAt || null, twoPersonActivation: twoPersonActivation(cohort), twoPersonImport: twoPersonImport(cohort), coordinatorBuild: coordinatorBuild(cohort),
          classRequests: waiting(cohort).map(r => ({ requestId: r.requestId, accountId: r.accountId, className: r.className, requestedAt: r.requestedAt || null,
            classes: allClasses.filter(k => k && k.ownerId === r.accountId && isSafeId(String(k.classId || "")) && normalizeClassStatus(k) !== "archived" && !inLayers.has(k.classId)).map(k => ({ classId: k.classId, name: String(k.name || "") })) })),
          retentionDueAt: kept ? retention.dueAt(cohort, kept.keepYears) : null, retentionDue: kept ? retention.isDue(cohort, kept.keepYears, nowMs) : false, homerooms, coordinators, principals, subjectTeachers, subjects });
      }
      return reply(200, { ok: true, cohorts: out, unfinished: await listUnfinishedDeletions(container), retention: kept, accessMode: access.mode });
    }
    if (method === "GET" && action === "report") {
      // BGR7 — the owner READS a layer's report (owner decision 3). Read only; a recent second-factor check is asked as for a change,
      // because it opens every student's grades of the layer. No identity number and no staff note in it (lib/bagrut/report.js).
      const denial = stepUpDenial(session, nowMs);
      if (denial) return denial;
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const cohortId = String(q.get("cohortId") || "").trim();
      if (!isCohortId(cohortId)) return bad("BAGRUT_COHORT_INVALID", "معرّف الطبقة غير صالح.");
      const cohort = await readCohort(container, cohortId, deps);
      if (!cohort) return COHORT_NOT_FOUND();
      const summary = { cohortId, label: cohort.label, graduationYear: cohort.graduationYear };
      const rules = await activeRules(container, cohortId, deps);
      if (!rules) return reply(200, { ok: true, cohort: summary, ruleSetId: null, report: null });
      const settings = await readSettings(container, cohortId, deps);
      const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, await ownerCohortClasses(container, cohort, deps), deps));
      const report = scopeReport({ compiled: rules.compiled, settings, homerooms, today: schoolToday(nowMs) });   // BGR23: the school's day
      logReportMeasure(obs, { via: "owner", classes: homerooms.length, report });
      return reply(200, { ok: true, cohort: summary, ruleSetId: rules.ruleSetId, report });
    }
    if (method === "GET" && action === "export") {
      // BGR40 — the copy opens every student's grades and names: a recent second-factor check, and the owner audit holds the event
      // BEFORE a byte of it is served. Read only; an active or archived layer (an empty one too); a layer being deleted is absent.
      const denial = stepUpDenial(session, nowMs);
      if (denial) return denial;
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const cohortId = String(q.get("cohortId") || "").trim();
      if (!isCohortId(cohortId)) return bad("BAGRUT_COHORT_INVALID", "معرّف الطبقة غير صالح.");
      const cohort = await readCohort(container, cohortId, deps);
      if (!cohort) return COHORT_NOT_FOUND();
      const copy = await buildCohortExport(container, cohort, { nowMs });
      const details = { students: copy.students.length, ruleSets: copy.ruleSets.length, unreadable: copy.unreadable.length };
      return await recordOwnerChange(container, { actor, action: "owner.bagrut.cohort-exported", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: cohort.label, details },
        async () => reply(200, { ok: true, export: copy }), { write });
    }
    if (method !== "POST") return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const denial = stepUpDenial(session, nowMs);
    if (denial) return denial;
    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }

    if (action === "create") {
      const label = normalizeCohortLabel(body.label), graduationYear = validGraduationYear(body.graduationYear);
      if (!label) return bad("BAGRUT_LABEL_INVALID", "اسم الطبقة مطلوب (حتى 80 حرفًا).");
      if (graduationYear === null) return bad("BAGRUT_YEAR_INVALID", "سنة التخرّج غير صالحة.");
      const schoolId = body.schoolId === undefined || body.schoolId === null || body.schoolId === "" ? null : String(body.schoolId);
      if (schoolId !== null && (!isSchoolId(schoolId) || !(await readSchool(container, schoolId)))) return bad("BAGRUT_SCHOOL_INVALID", "المدرسة غير موجودة.");
      const cohortId = newCohortId();
      const cohort = { schemaVersion: 1, cohortId, label, graduationYear, schoolId, ruleSetId: null, homerooms: [], coordinators: [], status: "active", createdAt: iso, createdBy: actor, updatedAt: iso };
      return await recordOwnerChange(container, { actor, action: "owner.bagrut.cohort-created", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: label, details: { graduationYear } }, async () => {
        await uploadJsonConditional(container, cohortDocName(cohortId), cohort, null);   // create-only: a random id never collides in practice
        return reply(201, { ok: true, cohort: { cohortId, label, graduationYear, schoolId, homerooms: [], coordinators: [] } });
      }, { write });
    }

    if (action === "retention") {
      // BGR38 — the period only. Recorded before it happens; this writes the retention document and nothing else.
      const keepYears = body.keepYears === undefined ? undefined : body.keepYears;
      if (!retention.validKeepYears(keepYears)) return bad("BAGRUT_RETENTION_INVALID", "اختر مدة من سنة إلى 15 سنة، أو «بلا مدة».");
      const current = await retention.readRetention(container, deps);
      if (!current) return reply(503, { ok: false, code: "BAGRUT_RETENTION_UNREADABLE", error: "تعذّر قراءة مدة الاحتفاظ." }, { "Retry-After": "5" });
      if (current.rev !== body.expectedRev) return reply(409, { ok: false, code: "BAGRUT_STALE", error: "عُدّلت في نافذة أخرى. حدّث ثم أعد المحاولة.", rev: current.rev });
      if (current.keepYears === keepYears) return reply(200, { ok: true, retention: current, changed: false });   // repeated: nothing to record
      return await recordOwnerChange(container, { actor, action: "owner.bagrut.retention-set", targetType: "bagrut-retention", targetId: "retention", targetLabel: "مدة الاحتفاظ بالطبقات المؤرشفة", details: { from: current.keepYears, to: keepYears } }, async () => {
        try {
          const doc = await retention.setRetention(container, { keepYears, expectedRev: current.rev, actor, nowMs });
          return reply(200, { ok: true, retention: { rev: doc.rev, keepYears: doc.keepYears }, changed: true });
        } catch (e) {
          if (e instanceof retention.RetentionError && e.status === 409) return { ...reply(409, { ok: false, code: e.code, error: "عُدّلت في نافذة أخرى. حدّث ثم أعد المحاولة." }), notApplied: "stale" };
          throw e;
        }
      }, { write });
    }

    if (action === "reset-mfa") {
      const accountId = String(body.accountId || "");
      if (!isCoordinatorAccountId(accountId)) return bad("BAGRUT_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (!account) return reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });
      return await recordOwnerChange(container, { actor, action: "owner.bagrut.mfa-reset", targetType: "teacher-account", targetId: accountId, targetLabel: String(account.username || "") }, async () => {
        const { code } = await issueEnrolment(container, accountId, nowMs, { reset: true });
        return reply(200, { ok: true, accountId, enrolmentCode: code });
      }, { write });
    }

    if (action === "delete-cohort") {
      const cohortId = String(body.cohortId || "");
      if (!isCohortId(cohortId)) return bad("BAGRUT_COHORT_INVALID", "معرّف الطبقة غير صالح.");
      const found = await readCohortForDeletion(container, cohortId);
      if (!found) return COHORT_NOT_FOUND();
      const { cohort, deleting } = found;
      if (!deleting && (cohort.homerooms.length || cohort.coordinators.length || principalsOf(cohort).length || subjectTeachersOf(cohort).length)) return NOT_EMPTY();
      if (normalizeCohortLabel(body.confirmLabel) !== cohort.label) return bad("BAGRUT_CONFIRM_MISMATCH", "اكتب اسم الطبقة كما هو لتأكيد الحذف.");
      return await recordOwnerChange(container, { actor, action: "owner.bagrut.cohort-deleted", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: cohort.label, details: { graduationYear: cohort.graduationYear, resumed: deleting } }, async () => {
        try { await markDeleting(container, cohortId, { iso, actor }); } catch (e) {
          if (e && e.code === "BAGRUT_COHORT_NOT_EMPTY") return NOT_EMPTY();   // a homeroom or a coordinator came back meanwhile
          throw e;
        }
        const erased = await eraseCohort(container, cohortId);
        return reply(200, { ok: true, cohortId, erased });
      }, { write });
    }

    const cohortId = String(body.cohortId || "");
    if (!isCohortId(cohortId)) return bad("BAGRUT_COHORT_INVALID", "معرّف الطبقة غير صالح.");
    const cohort = await readCohort(container, cohortId);
    if (!cohort) return COHORT_NOT_FOUND();
    const event = (name, extra) => ({ actor, action: "owner.bagrut." + name, targetType: "bagrut-cohort", targetId: cohortId, targetLabel: cohort.label, ...extra });

    if (action === "rename") {
      const label = normalizeCohortLabel(body.label);
      if (!label) return bad("BAGRUT_LABEL_INVALID", "اسم الطبقة مطلوب (حتى 80 حرفًا).");
      return await recordOwnerChange(container, event("cohort-renamed", { details: { from: cohort.label, to: label } }), async () => {
        await mutateCohort(container, cohortId, c => ({ ...c, label, updatedAt: iso }));
        return reply(200, { ok: true, cohortId, label });
      }, { write });
    }

    if (action === "archive" || action === "unarchive") {
      const to = action === "archive" ? "archived" : "active";
      if (cohort.status === to) return reply(200, { ok: true, cohortId, status: to, changed: false });   // repeated: nothing to record
      return await recordOwnerChange(container, event(action === "archive" ? "cohort-archived" : "cohort-unarchived", { details: { from: cohort.status, to } }), async () => {
        await mutateCohort(container, cohortId, c => (to === "archived" ? { ...c, status: to, archivedAt: iso, archivedBy: actor, updatedAt: iso } : { ...c, status: to, archivedAt: null, archivedBy: null, updatedAt: iso }));
        return reply(200, { ok: true, cohortId, status: to, changed: true });
      }, { write });
    }
    if (action === "two-person" || action === "two-person-import") {
      // BGR37 (activating the rules) and BGR41 (applying an import): the same conditions — an active layer and two coordinators to turn
      // it on; turning it off is always possible. Each switch is its own field and its own recorded event.
      const field = action === "two-person" ? "twoPersonActivation" : "twoPersonImport";
      const was = action === "two-person" ? twoPersonActivation(cohort) : twoPersonImport(cohort);
      if (typeof body.on !== "boolean") return bad("BAGRUT_TWO_PERSON_INVALID", "اختر تشغيل الموافقة الثانية أو إيقافها.");
      const on = body.on;
      if (was === on) return reply(200, { ok: true, cohortId, [field]: on, changed: false });   // repeated: nothing to record
      if (on && cohort.status !== "active") return reply(409, { ok: false, code: "BAGRUT_COHORT_ARCHIVED", error: "هذه الطبقة مؤرشفة: أعِدها إلى النشاط أولًا." });
      if (on && cohort.coordinators.length < 2) return reply(409, { ok: false, code: "BAGRUT_TWO_PERSON_NEEDS_TWO", error: "أضف مركّزًا ثانيًا للطبقة أولًا: يوافق مركّز على طلب الآخر." });
      return await recordOwnerChange(container, event(action + (on ? "-on" : "-off"), { details: { coordinators: cohort.coordinators.length } }), async () => {
        await mutateCohort(container, cohortId, c => ({ ...c, [field]: on, updatedAt: iso }));
        return reply(200, { ok: true, cohortId, [field]: on, changed: true });
      }, { write });
    }
    if (action === "decline-class-request") {
      const requestId = String(body.requestId || "");
      const open = r => r.requestId === requestId && !r.declinedAt;
      if (!classRequestsOf(cohort).some(open)) return reply(409, { ok: false, code: "BAGRUT_REQUEST_STALE", error: "تغيّر الطلب أو أُلغي. حدّث الصفحة." });
      return await recordOwnerChange(container, event("class-request-declined", { details: { requestId } }), async () => {
        await mutateCohort(container, cohortId, c => ({ ...c, classRequests: classRequestsOf(c).map(r => (open(r) ? { ...r, declinedAt: iso } : r)), updatedAt: iso }));
        return reply(200, { ok: true, cohortId });
      }, { write });
    }
    if (action === "coordinator-build") {
      if (body.on !== true && body.on !== false) return bad("BAGRUT_BUILD_INVALID", "اختر تشغيل بناء الطبقة للمركّز أو إيقافه.");
      const on = body.on;
      if (coordinatorBuild(cohort) === on) return reply(200, { ok: true, cohortId, coordinatorBuild: on, changed: false });   // repeated: nothing to record
      if (cohort.status !== "active" && on) return reply(409, { ok: false, code: "BAGRUT_COHORT_ARCHIVED", error: "هذه الطبقة مؤرشفة: أعِدها إلى النشاط أولًا." });
      return await recordOwnerChange(container, event("coordinator-build-" + (on ? "on" : "off")), async () => {
        await mutateCohort(container, cohortId, c => ({ ...c, coordinatorBuild: on, updatedAt: iso }));
        return reply(200, { ok: true, cohortId, coordinatorBuild: on, changed: true });
      }, { write });
    }
    // BGR30: an archived layer takes no new homeroom and no new coordinator (removing one stays possible).
    if ((action === "add-homeroom" || action === "add-coordinator" || action === "add-principal" || action === "add-subject-teacher") && cohort.status !== "active") return reply(409, { ok: false, code: "BAGRUT_COHORT_ARCHIVED", error: "هذه الطبقة مؤرشفة: أعِدها إلى النشاط أولًا." });

    if (action === "add-homeroom" || action === "remove-homeroom") {
      const classId = String(body.classId || "");
      if (!isSafeId(classId)) return bad("BAGRUT_CLASS_INVALID", "معرّف الصف غير صالح.");
      const pointerName = homeroomPointerName(classId);
      if (action === "add-homeroom") {
        const classroom = await downloadJsonOrNull(container, CLASS_PREFIX + classId + ".json");
        if (!classroom || String(classroom.classId || "") !== classId) return reply(404, { ok: false, code: "CLASS_NOT_FOUND", error: "الصف غير موجود." });
        if (!isCoordinatorAccountId(classroom.ownerId)) return reply(409, { ok: false, code: "BAGRUT_CLASS_HAS_NO_TEACHER", error: "الصف التربوي يجب أن يكون لمعلّم له حساب في لوحة المالك." });
        if (!cohort.homerooms.some(h => h.classId === classId) && cohort.homerooms.length >= MAX_HOMEROOMS) return reply(409, { ok: false, code: "BAGRUT_TOO_MANY_HOMEROOMS", error: "بلغت الطبقة الحد الأقصى من الصفوف." });
        // BGR45: approving a request — it must still be waiting, and for a class of the teacher it names.
        const requestId = body.requestId === undefined ? "" : String(body.requestId);
        const answers = c => classRequestsOf(c).some(r => r.requestId === requestId && !r.declinedAt && r.accountId === classroom.ownerId);
        const stale = () => reply(409, { ok: false, code: "BAGRUT_REQUEST_STALE", error: "تغيّر الطلب أو أُلغي. حدّث الصفحة." });
        if (requestId && !answers(cohort)) return stale();
        return await recordOwnerChange(container, event("homeroom-added", { details: { classId, className: String(classroom.name || ""), teacherId: classroom.ownerId, ...(requestId ? { requestId } : {}) } }), async () => {
          // The pointer first (create-only): it is what makes a class the homeroom of ONE cohort, whatever races.
          let pointed = true;
          try { await uploadJsonConditional(container, pointerName, { schemaVersion: 1, classId, cohortId }, null); } catch (e) {
            if (!isConcurrencyConflict(e)) throw e;
            pointed = false;
            const existing = await downloadJsonOrNull(container, pointerName);
            if (!existing || existing.cohortId !== cohortId) return reply(409, { ok: false, code: "BAGRUT_CLASS_IN_ANOTHER_COHORT", error: "هذا الصف صف تربوي في طبقة أخرى." });
          }
          let added = false, late = false;
          await mutateCohort(container, cohortId, c => {
            late = Boolean(requestId) && !answers(c);   // cancelled between the look and the write
            if (late) return c;
            added = !c.homerooms.some(h => h.classId === classId);
            const next = requestId ? { ...c, classRequests: classRequestsOf(c).filter(r => r.requestId !== requestId) } : c;
            return added ? { ...next, homerooms: [...c.homerooms, { classId, addedAt: iso, addedBy: actor }], updatedAt: iso } : next;
          });
          if (late) {
            const now = pointed ? await readCohort(container, cohortId) : null;   // only the claim this request wrote
            if (now && !now.homerooms.some(h => h.classId === classId)) await deleteBlob(container, pointerName);
            return stale();
          }
          return { ...reply(200, { ok: true, cohortId, classId }), ...(added ? {} : { notApplied: "already-a-homeroom" }) };
        }, { write });
      }
      return await recordOwnerChange(container, event("homeroom-removed", { details: { classId } }), async () => {
        let removed = false;
        // BGR45: a class still marked «being built» would let its old request bring it back: the mark goes first.
        const marked = await downloadJsonWithEtagOrNull(container, CLASS_PREFIX + classId + ".json");
        if (marked && marked.value && marked.value.bagrutBuild) { const { bagrutBuild: _built, ...rest } = marked.value; await uploadJsonConditional(container, CLASS_PREFIX + classId + ".json", rest, marked.etag); }
        await mutateCohort(container, cohortId, c => {
          removed = c.homerooms.some(h => h.classId === classId);
          return removed ? { ...c, homerooms: c.homerooms.filter(h => h.classId !== classId), updatedAt: iso } : c;
        });
        const pointer = await downloadJsonOrNull(container, pointerName);
        if (pointer && pointer.cohortId === cohortId) await deleteBlob(container, pointerName);
        return { ...reply(200, { ok: true, cohortId, classId }), ...(removed ? {} : { notApplied: "not-a-homeroom" }) };
      }, { write });
    }

    if (action === "add-coordinator" || action === "remove-coordinator") {
      const accountId = String(body.accountId || "");
      if (!isCoordinatorAccountId(accountId)) return bad("BAGRUT_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (action === "add-coordinator") {
        if (!account) return reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });
        if (!cohort.coordinators.some(c => c.accountId === accountId) && cohort.coordinators.length >= MAX_COORDINATORS) return reply(409, { ok: false, code: "BAGRUT_TOO_MANY_COORDINATORS", error: "بلغت الطبقة الحد الأقصى من المركّزين." });
        return await recordOwnerChange(container, event("coordinator-added", { details: { accountId, username: String(account.username || "") } }), async () => {
          await mutateCohort(container, cohortId, c => (c.coordinators.some(x => x.accountId === accountId) ? c : { ...c, coordinators: [...c.coordinators, { accountId, addedAt: iso, addedBy: actor }], updatedAt: iso }));
          const { code } = await issueEnrolment(container, accountId, nowMs);
          return reply(200, { ok: true, cohortId, accountId, enrolmentCode: code });
        }, { write });
      }
      return await recordOwnerChange(container, event("coordinator-removed", { details: { accountId, username: String((account && account.username) || "") } }), async () => {
        let removed = false;
        await mutateCohort(container, cohortId, c => {
          removed = c.coordinators.some(x => x.accountId === accountId);
          return removed ? { ...c, coordinators: c.coordinators.filter(x => x.accountId !== accountId), updatedAt: iso } : c;
        });
        return { ...reply(200, { ok: true, cohortId, accountId }), ...(removed ? {} : { notApplied: "not-a-coordinator" }) };
      }, { write });
    }

    if (action === "add-principal" || action === "remove-principal") {
      // BGR35 — the principal: owner-assigned, recorded before it happens, his own second factor (the same enrolment as a coordinator's).
      const accountId = String(body.accountId || "");
      if (!isCoordinatorAccountId(accountId)) return bad("BAGRUT_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (action === "add-principal") {
        if (!account) return reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });
        const listed = principalsOf(cohort);
        if (!listed.some(c => c.accountId === accountId) && listed.length >= MAX_PRINCIPALS) return reply(409, { ok: false, code: "BAGRUT_TOO_MANY_PRINCIPALS", error: "بلغت الطبقة الحد الأقصى من المديرين." });
        return await recordOwnerChange(container, event("principal-added", { details: { accountId, username: String(account.username || "") } }), async () => {
          await mutateCohort(container, cohortId, c => (principalsOf(c).some(x => x.accountId === accountId) ? c : { ...c, principals: [...principalsOf(c), { accountId, addedAt: iso, addedBy: actor }], updatedAt: iso }));
          const { code } = await issueEnrolment(container, accountId, nowMs);
          return reply(200, { ok: true, cohortId, accountId, enrolmentCode: code });
        }, { write });
      }
      return await recordOwnerChange(container, event("principal-removed", { details: { accountId, username: String((account && account.username) || "") } }), async () => {
        let removed = false;
        await mutateCohort(container, cohortId, c => {
          removed = principalsOf(c).some(x => x.accountId === accountId);
          return removed ? { ...c, principals: principalsOf(c).filter(x => x.accountId !== accountId), updatedAt: iso } : c;
        });
        return { ...reply(200, { ok: true, cohortId, accountId }), ...(removed ? {} : { notApplied: "not-a-principal" }) };
      }, { write });
    }

    if (action === "add-subject-teacher" || action === "remove-subject-teacher") {
      // BGR36 — the subject teacher: owner-assigned, recorded before it happens, his own second factor; his subjects are the layer's.
      const accountId = String(body.accountId || "");
      if (!isCoordinatorAccountId(accountId)) return bad("BAGRUT_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (action === "add-subject-teacher") {
        if (!account) return reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });
        const subjectIds = Array.isArray(body.subjectIds) ? body.subjectIds.map(String) : null;
        if (!validSubjectIds(subjectIds)) return bad("BAGRUT_SUBJECTS_INVALID", "اختر من مادة واحدة إلى عشر مواد.");
        const rules = await activeRules(container, cohortId, deps);
        if (!rules) return reply(409, { ok: false, code: "BAGRUT_NO_RULESET", error: "لم تُفعَّل مجموعة قواعد لهذه الطبقة بعد." });
        if (!subjectIds.every(id => rules.compiled.subject.has(id))) return bad("BAGRUT_SUBJECT_UNKNOWN", "مادة غير موجودة في قواعد الطبقة.");
        const listed = subjectTeachersOf(cohort);
        if (!listed.some(c => c.accountId === accountId) && listed.length >= MAX_SUBJECT_TEACHERS) return reply(409, { ok: false, code: "BAGRUT_TOO_MANY_SUBJECT_TEACHERS", error: "بلغت الطبقة الحد الأقصى من معلّمي المواد." });
        return await recordOwnerChange(container, event("subject-teacher-added", { details: { accountId, username: String(account.username || ""), subjectIds } }), async () => {
          await mutateCohort(container, cohortId, c => {
            const rest = subjectTeachersOf(c).filter(x => x.accountId !== accountId);
            const kept = subjectTeachersOf(c).find(x => x.accountId === accountId);
            return { ...c, subjectTeachers: [...rest, { accountId, subjectIds, addedAt: kept ? kept.addedAt : iso, addedBy: kept ? kept.addedBy : actor, ...(kept ? { changedAt: iso, changedBy: actor } : {}) }], updatedAt: iso };
          });
          const { code } = await issueEnrolment(container, accountId, nowMs);
          return reply(200, { ok: true, cohortId, accountId, subjectIds, enrolmentCode: code });
        }, { write });
      }
      return await recordOwnerChange(container, event("subject-teacher-removed", { details: { accountId, username: String((account && account.username) || "") } }), async () => {
        let removed = false;
        await mutateCohort(container, cohortId, c => {
          removed = subjectTeachersOf(c).some(x => x.accountId === accountId);
          return removed ? { ...c, subjectTeachers: subjectTeachersOf(c).filter(x => x.accountId !== accountId), updatedAt: iso } : c;
        });
        return { ...reply(200, { ok: true, cohortId, accountId }), ...(removed ? {} : { notApplied: "not-a-subject-teacher" }) };
      }, { write });
    }

    return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
  } catch (e) {
    if (e?.code === "COHORT_NOT_FOUND") return COHORT_NOT_FOUND();
    obs?.logError?.("owner.bagrut.error", e, { action });
    return reply(503, { ok: false, code: "OWNER_BAGRUT_UNAVAILABLE", error: "تعذر تنفيذ الطلب حاليًا. حاول مرة أخرى." }, { "Retry-After": "5" });
  }
}

app.http("ownerBagrut", { methods: ["GET", "POST"], authLevel: "anonymous", route: "owner-bagrut/{action?}", handler: withObservability("owner-bagrut", handler) });
module.exports = { handler };

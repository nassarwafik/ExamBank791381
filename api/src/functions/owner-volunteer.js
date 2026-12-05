const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { recordOwnerAuditEventStrict, recordOwnerChange } = require("../lib/audit-log");
const { requireOwnerSession, stepUpDenial, NO_STORE } = require("../lib/identity/owner-session");
const { readTeacherAccount, listTeacherAccounts } = require("../lib/identity/teacher-accounts");
const { downloadJsonOrNull, uploadJsonConditional, isConcurrencyConflict, deleteBlob, listJson } = require("../lib/platform-storage");
const { isSafeId } = require("../lib/roster-input");
const { isSchoolId, readSchool } = require("../lib/schools");
const {
  MAX_CLASSES, MAX_OFFICERS, isCenterId, isOfficerAccountId, isGradeLevel, centerDocName, schoolPointerName, classPointerName, newCenterId,
  normalizeCenterLabel, normalizeYear, readCenter, listCenters, mutateCenter
} = require("../lib/volunteer/centers");
const { readTeacherMfa, isEnrolled, issueEnrolment } = require("../lib/identity/teacher-mfa");

// TV1 — «تطوعي+»: the OWNER sets up the module (docs/enterprise-volunteer-tv-plan.md §5.1, §5.3, §5.11). Route: /api/owner-volunteer/{action?}
// (owner session only; a teacher or student token never reaches it). Nothing of the module exists until the owner creates a center.
//
//   GET                                              → { centers: [{ centerId, label, schoolId, schoolName, year, classes: [{ classId,
//                                                        name, teacherId, gradeLevel, missing }], officers: [{ accountId, username,
//                                                        displayName, enrolled }] }] }
//   GET  school-classes ?centerId=                    → { classes: [{ classId, name, grade, teacherId, teacherName, inCenter }] } — the
//                                                        classes owned by the teachers of the center's school: a SUGGESTION the owner
//                                                        reads and confirms (a school grants nothing by itself, ق11)
//   POST create         { schoolId, label, year: { label, startsOn, endsOn } }   → 201 — one center per school (create-only pointer)
//   POST rename         { centerId, label }
//   POST set-year       { centerId, year }
//   POST add-classes    { centerId, classes: [{ classId, gradeLevel }] }   each class must exist and carry a console teacher as its
//                                                        stamped owner (the homeroom teacher, ق6); a class is in ONE center (pointer)
//   POST remove-class   { centerId, classId }
//   POST add-officer    { centerId, accountId }       → { enrolmentCode | null } — the one-time code of the officer's second factor
//   POST remove-officer { centerId, accountId }
//   POST reset-mfa      { accountId }                 → { enrolmentCode }
//
// Every POST needs a recent owner step-up and is recorded in the owner audit log BEFORE it happens (if the record cannot be written,
// nothing changes). A code is never written to the audit log. Only the module's documents are written: no class, student, school or
// teacher-account document changes shape.

const CLASS_PREFIX = "platform/classes/";
const reply = (status, body, extra = {}) => ({ status, headers: { ...NO_STORE, ...extra }, jsonBody: body });
const bad = (code, error) => reply(400, { ok: false, code, error });
const CENTER_NOT_FOUND = () => reply(404, { ok: false, code: "VOLUNTEER_CENTER_NOT_FOUND", error: "مركز التطوع غير موجود." });
const MAX_BATCH = 60;

async function handler(request, deps = {}, obs = null) {
  const nowMs = deps.now ? deps.now() : Date.now();
  const iso = new Date(nowMs).toISOString();
  const write = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();

  const auth = await requireOwnerSession(request, deps);
  if (!auth.ok) return auth.response;
  const { owner, session, container } = auth;
  const actor = "owner:" + owner.accountId;

  try {
    if (method === "GET" && !action) {
      const out = [];
      for (const center of await listCenters(container)) {
        const classes = [];
        for (const c of center.classes) {
          const classroom = await downloadJsonOrNull(container, CLASS_PREFIX + c.classId + ".json");
          classes.push({ classId: c.classId, name: String((classroom && classroom.name) || ""), teacherId: classroom && typeof classroom.ownerId === "string" ? classroom.ownerId : "", gradeLevel: c.gradeLevel, missing: !classroom });
        }
        const officers = [];
        for (const o of center.officers) {
          const account = await readTeacherAccount(container, o.accountId);
          officers.push({ accountId: o.accountId, username: String((account && account.username) || ""), displayName: String((account && account.displayName) || ""), enrolled: isEnrolled(await readTeacherMfa(container, o.accountId)) });
        }
        const school = await readSchool(container, center.schoolId);
        out.push({ centerId: center.centerId, label: center.label, schoolId: center.schoolId, schoolName: String((school && school.name) || ""), year: center.year, classes, officers });
      }
      return reply(200, { ok: true, centers: out });
    }
    if (method === "GET" && action === "school-classes") {
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const center = await readCenter(container, String(q.get("centerId") || ""));
      if (!center) return CENTER_NOT_FOUND();
      const teachers = (await listTeacherAccounts(container)).filter(a => a && a.schoolId === center.schoolId && isOfficerAccountId(a.accountId));
      const byId = new Map(teachers.map(a => [a.accountId, a]));
      const listed = new Set(center.classes.map(c => c.classId));
      const classes = (await listJson(container, CLASS_PREFIX))
        .filter(c => c && isSafeId(String(c.classId || "")) && byId.has(c.ownerId) && c.archived !== true && c.status !== "archived")
        .map(c => ({ classId: c.classId, name: String(c.name || ""), grade: String(c.grade || ""), teacherId: c.ownerId, teacherName: String(byId.get(c.ownerId).displayName || ""), inCenter: listed.has(c.classId) }))
        .sort((a, b) => a.name.localeCompare(b.name, "ar"));
      return reply(200, { ok: true, centerId: center.centerId, classes });
    }
    if (method !== "POST") return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const denial = stepUpDenial(session, nowMs);
    if (denial) return denial;
    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }

    if (action === "create") {
      const label = normalizeCenterLabel(body.label), year = normalizeYear(body.year), schoolId = String(body.schoolId || "");
      if (!label) return bad("VOLUNTEER_LABEL_INVALID", "اسم المركز مطلوب (حتى 80 حرفًا).");
      if (!year) return bad("VOLUNTEER_YEAR_INVALID", "السنة الدراسية غير صالحة: اسم قصير وتاريخ بداية ونهاية بعدها.");
      if (!isSchoolId(schoolId) || !(await readSchool(container, schoolId))) return bad("VOLUNTEER_SCHOOL_INVALID", "المدرسة غير موجودة.");
      const centerId = newCenterId();
      const center = { schemaVersion: 1, centerId, schoolId, label, status: "active", officers: [], classes: [], year, createdAt: iso, createdBy: actor, updatedAt: iso };
      return await recordOwnerChange(container, { actor, action: "owner.volunteer.center-created", targetType: "volunteer-center", targetId: centerId, targetLabel: label, details: { schoolId, year: year.label } }, async () => {
        // The school pointer first (create-only): ONE center per school, whatever races (ق2).
        try { await uploadJsonConditional(container, schoolPointerName(schoolId), { schemaVersion: 1, schoolId, centerId }, null); } catch (e) {
          if (isConcurrencyConflict(e)) return reply(409, { ok: false, code: "VOLUNTEER_SCHOOL_HAS_CENTER", error: "لهذه المدرسة مركز تطوع بالفعل." });
          throw e;
        }
        await uploadJsonConditional(container, centerDocName(centerId), center, null);
        return reply(201, { ok: true, center: { centerId, label, schoolId, year, classes: [], officers: [] } });
      }, { write });
    }

    if (action === "reset-mfa") {
      const accountId = String(body.accountId || "");
      if (!isOfficerAccountId(accountId)) return bad("VOLUNTEER_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (!account) return reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });
      return await recordOwnerChange(container, { actor, action: "owner.volunteer.mfa-reset", targetType: "teacher-account", targetId: accountId, targetLabel: String(account.username || "") }, async () => {
        const { code } = await issueEnrolment(container, accountId, nowMs, { reset: true });
        return reply(200, { ok: true, accountId, enrolmentCode: code });
      }, { write });
    }

    const centerId = String(body.centerId || "");
    if (!isCenterId(centerId)) return bad("VOLUNTEER_CENTER_INVALID", "معرّف المركز غير صالح.");
    const center = await readCenter(container, centerId);
    if (!center) return CENTER_NOT_FOUND();
    const event = (name, extra) => ({ actor, action: "owner.volunteer." + name, targetType: "volunteer-center", targetId: centerId, targetLabel: center.label, ...extra });

    if (action === "rename") {
      const label = normalizeCenterLabel(body.label);
      if (!label) return bad("VOLUNTEER_LABEL_INVALID", "اسم المركز مطلوب (حتى 80 حرفًا).");
      return await recordOwnerChange(container, event("center-renamed", { details: { from: center.label, to: label } }), async () => {
        await mutateCenter(container, centerId, c => ({ ...c, label, updatedAt: iso }));
        return reply(200, { ok: true, centerId, label });
      }, { write });
    }

    if (action === "set-year") {
      const year = normalizeYear(body.year);
      if (!year) return bad("VOLUNTEER_YEAR_INVALID", "السنة الدراسية غير صالحة: اسم قصير وتاريخ بداية ونهاية بعدها.");
      return await recordOwnerChange(container, event("year-set", { details: { from: center.year.label, to: year.label } }), async () => {
        await mutateCenter(container, centerId, c => ({ ...c, year, updatedAt: iso }));
        return reply(200, { ok: true, centerId, year });
      }, { write });
    }

    if (action === "add-classes") {
      const wanted = Array.isArray(body.classes) ? body.classes.slice(0, MAX_BATCH + 1) : [];
      if (!wanted.length || wanted.length > MAX_BATCH) return bad("VOLUNTEER_CLASSES_INVALID", "اختر من صف واحد إلى " + MAX_BATCH + " صفًا.");
      const items = [];
      for (const w of wanted) {
        const classId = String((w && w.classId) || ""), gradeLevel = Number(w && w.gradeLevel);
        if (!isSafeId(classId)) return bad("VOLUNTEER_CLASS_INVALID", "معرّف الصف غير صالح.");
        if (!isGradeLevel(gradeLevel)) return bad("VOLUNTEER_GRADE_INVALID", "اختر للصف العاشر أو الحادي عشر أو الثاني عشر.");
        const classroom = await downloadJsonOrNull(container, CLASS_PREFIX + classId + ".json");
        if (!classroom || String(classroom.classId || "") !== classId) return reply(404, { ok: false, code: "CLASS_NOT_FOUND", error: "الصف غير موجود." });
        if (!isOfficerAccountId(classroom.ownerId)) return reply(409, { ok: false, code: "VOLUNTEER_CLASS_HAS_NO_TEACHER", error: "صف المركز يجب أن يكون لمعلّم له حساب في لوحة المالك (مربّي الصف)." });
        if (!items.some(i => i.classId === classId)) items.push({ classId, gradeLevel, className: String(classroom.name || ""), teacherId: classroom.ownerId });
      }
      const fresh = items.filter(i => !center.classes.some(c => c.classId === i.classId));
      if (center.classes.length + fresh.length > MAX_CLASSES) return reply(409, { ok: false, code: "VOLUNTEER_TOO_MANY_CLASSES", error: "بلغ المركز الحد الأقصى من الصفوف." });
      return await recordOwnerChange(container, event("classes-added", { details: { classes: items.map(i => ({ classId: i.classId, gradeLevel: i.gradeLevel, teacherId: i.teacherId })) } }), async () => {
        const added = [], refused = [];
        for (const item of items) {
          // The pointer first (create-only): it is what makes a class a class of ONE center, whatever races.
          const name = classPointerName(item.classId);
          try { await uploadJsonConditional(container, name, { schemaVersion: 1, classId: item.classId, centerId }, null); } catch (e) {
            if (!isConcurrencyConflict(e)) throw e;
            const existing = await downloadJsonOrNull(container, name);
            if (!existing || existing.centerId !== centerId) { refused.push({ classId: item.classId, code: "VOLUNTEER_CLASS_IN_ANOTHER_CENTER" }); continue; }
          }
          added.push(item);
        }
        await mutateCenter(container, centerId, c => {
          const classes = [...c.classes];
          for (const item of added) {
            const at = classes.findIndex(x => x.classId === item.classId);
            if (at >= 0) classes[at] = { ...classes[at], gradeLevel: item.gradeLevel };
            else classes.push({ classId: item.classId, gradeLevel: item.gradeLevel, addedAt: iso, addedBy: actor });
          }
          return { ...c, classes, updatedAt: iso };
        });
        return reply(200, { ok: true, centerId, added: added.map(a => a.classId), refused });
      }, { write });
    }

    if (action === "remove-class") {
      const classId = String(body.classId || "");
      if (!isSafeId(classId)) return bad("VOLUNTEER_CLASS_INVALID", "معرّف الصف غير صالح.");
      return await recordOwnerChange(container, event("class-removed", { details: { classId } }), async () => {
        let removed = false;
        await mutateCenter(container, centerId, c => {
          removed = c.classes.some(x => x.classId === classId);
          return removed ? { ...c, classes: c.classes.filter(x => x.classId !== classId), updatedAt: iso } : c;
        });
        const pointerName = classPointerName(classId);
        const pointer = await downloadJsonOrNull(container, pointerName);
        if (pointer && pointer.centerId === centerId) await deleteBlob(container, pointerName);
        return { ...reply(200, { ok: true, centerId, classId }), ...(removed ? {} : { notApplied: "not-a-class" }) };
      }, { write });
    }

    if (action === "add-officer" || action === "remove-officer") {
      const accountId = String(body.accountId || "");
      if (!isOfficerAccountId(accountId)) return bad("VOLUNTEER_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (action === "add-officer") {
        if (!account) return reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });
        if (!center.officers.some(o => o.accountId === accountId) && center.officers.length >= MAX_OFFICERS) return reply(409, { ok: false, code: "VOLUNTEER_TOO_MANY_OFFICERS", error: "بلغ المركز الحد الأقصى من مسؤولي التطوع." });
        return await recordOwnerChange(container, event("officer-added", { details: { accountId, username: String(account.username || "") } }), async () => {
          await mutateCenter(container, centerId, c => (c.officers.some(x => x.accountId === accountId) ? c : { ...c, officers: [...c.officers, { accountId, addedAt: iso, addedBy: actor }], updatedAt: iso }));
          const { code } = await issueEnrolment(container, accountId, nowMs);
          return reply(200, { ok: true, centerId, accountId, enrolmentCode: code });
        }, { write });
      }
      return await recordOwnerChange(container, event("officer-removed", { details: { accountId, username: String((account && account.username) || "") } }), async () => {
        let removed = false;
        await mutateCenter(container, centerId, c => {
          removed = c.officers.some(x => x.accountId === accountId);
          return removed ? { ...c, officers: c.officers.filter(x => x.accountId !== accountId), updatedAt: iso } : c;
        });
        return { ...reply(200, { ok: true, centerId, accountId }), ...(removed ? {} : { notApplied: "not-an-officer" }) };
      }, { write });
    }

    return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
  } catch (e) {
    if (e?.code === "CENTER_NOT_FOUND") return CENTER_NOT_FOUND();
    obs?.logError?.("owner.volunteer.error", e, { action });
    return reply(503, { ok: false, code: "OWNER_VOLUNTEER_UNAVAILABLE", error: "تعذر تنفيذ الطلب حاليًا. حاول مرة أخرى." }, { "Retry-After": "5" });
  }
}

app.http("ownerVolunteer", { methods: ["GET", "POST"], authLevel: "anonymous", route: "owner-volunteer/{action?}", handler: withObservability("owner-volunteer", handler) });
module.exports = { handler };

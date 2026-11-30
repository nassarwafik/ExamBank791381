const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer, downloadJsonOrNull, mutateJsonWithRetry, uploadJsonConditional, isConcurrencyConflict, listBlobNames, StorageConflictError } = require("../lib/platform-storage");
const { tenantOf, canAccessDocument } = require("../lib/teacher-tenancy");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { normalizeAssignmentStatus } = require("../lib/assignment-lifecycle");
const { isStudentInClass } = require("../lib/class-membership");
const { recordAuditEvent } = require("../lib/audit-log");
const { isTutoringClass, notTutoringResponse } = require("../lib/class-type");
const L = require("../lib/tutoring-lessons");
const { notifyLessonChange, changeConcernsStudents } = require("../lib/tutoring-lesson-changes");   // Tadris+ TU11

// Tadris+ TU1 — the lessons («الحصص») of a tutoring class, for its teacher. docs/enterprise-individual-tutoring-tu-plan.md §3.2.
//
//   GET  /api/tutoring-lessons?classId=…                         → { ok, lessons: [teacher view] } newest first
//   POST /api/tutoring-lessons { action, classId, … }
//        create            { title, scheduledAt?, durationMinutes?, teacherNote?, requestKey? }
//                          TU10 «تتكرر أسبوعيًا»: { title, weeklyScheduledAts: [2..16 weekly times], durationMinutes?, teacherNote?, requestKey }
//                          → one ordinary lesson per time, all written create-only; a retry with the same requestKey completes the
//                          missing ones and writes nothing twice. The reply: { lesson: the first, lessons: all, series }
//        update            { lessonId, expectedRevision, title? scheduledAt? durationMinutes? teacherNote? studentSummary? studentNotes? }
//        setStatus         { lessonId, status: planned | done | cancelled }
//        linkAssignment    { lessonId, assignmentId }       an assignment of the SAME class, by id
//        unlinkAssignment  { lessonId, assignmentId }
//        TU11, a lesson of a series, «this lesson and the ones after it» that are PLANNED with a time still ahead:
//        cancelSeriesFrom  { lessonId, requestKey }                    cancel them
//        shiftSeriesFrom   { lessonId, fromAt, toAt, requestKey }      move each by (toAt − fromAt); `fromAt` is the time the teacher saw
//                          (409 LESSON_STALE otherwise); a lesson already moved by this requestKey is never moved again
//        create            TU11 also takes everyWeeks: 1 | 2 with weeklyScheduledAts («كل أسبوعين»)
//
// TU11 — the students are told when a lesson whose time is still ahead is cancelled or moved: one «lesson_changed» event per student per
// action (lib/tutoring-lesson-changes.js), AFTER the change is saved; a series action is one event, not one per lesson.
//
// Rules, every one decided here on the server:
//   - the class is the teacher's own (21G.0: another teacher's class answers exactly like a missing one) and of type «تعليم فردي»
//     (a regular class: 409 NOT_TUTORING_CLASS, reads included, so a class turned regular keeps its lessons stored but unreachable);
//   - an archived class is read-only (403); nothing is ever deleted (a lesson is cancelled);
//   - every write is an ETag compare-and-set; `update` also asserts the revision it was composed from (409 LESSON_STALE otherwise),
//     so a second device never silently replaces newer text;
//   - a note for a student is accepted only for a student of this class; the audit trail records ids and field names, never the text.
const CLASS_PREFIX = "platform/classes/";
const ASSIGNMENT_PREFIX = "platform/assignments/";
const USER_PREFIX = "platform/users/";
const NO_STORE = { "Cache-Control": "no-store" };
const CONFLICT_MESSAGE = "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const CLASS_NOT_FOUND = () => reply(404, { ok: false, code: "CLASS_NOT_FOUND", error: "الصف غير موجود." });
const LESSON_NOT_FOUND = () => reply(404, { ok: false, code: "LESSON_NOT_FOUND", error: "الحصة غير موجودة." });
const ACTIONS = ["create", "update", "setstatus", "linkassignment", "unlinkassignment", "cancelseriesfrom", "shiftseriesfrom"];
const SERIES_SHIFT_MAX_MS = 60 * 24 * 60 * 60 * 1000;   // TU11: a series is moved by at most 60 days either way

class Refusal extends Error { constructor(status, body) { super(body.error); this.status = status; this.body = body; } }
class NoChange extends Error { constructor(doc) { super("no-change"); this.doc = doc; } }

async function resolveAssignments(container, dl, lesson) {
  const out = [];
  for (const id of L.assignmentIdsOf(lesson)) {
    const a = await dl(container, ASSIGNMENT_PREFIX + id + ".json");
    if (!a || String(a.classId || "") !== String(lesson.classId)) { out.push({ assignmentId: id, missing: true }); continue; }
    out.push({ assignmentId: id, title: String(a.title || ""), status: normalizeAssignmentStatus(a), dueAt: String(a.dueAt || "") });
  }
  return out;
}

async function handler(request, deps = {}, obs = null) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const mut = deps.mutateJsonWithRetry || mutateJsonWithRetry;
  const rawRec = deps.recordAuditEvent || recordAuditEvent;
  const rec = async (c, ev) => { try { await rawRec(c, ev); } catch { /* audit is secondary */ } };
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    let body = {}, action = "GET";
    if (request.method !== "GET") {
      try { const b = await request.json(); body = b && typeof b === "object" && !Array.isArray(b) ? b : {}; } catch { body = {}; }
      action = String(body.action || "").trim().toLowerCase();
    }
    const capabilityDenial = await requireCapability(auth, "manage-tutoring-lessons.js", action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    if (request.method !== "GET" && !ACTIONS.includes(action)) return reply(400, { ok: false, code: "ACTION_UNKNOWN", error: "إجراء غير مدعوم." });

    const container = deps.container || (deps.getContainer || getContainer)();
    const tenant = tenantOf(auth.user);
    const classId = String((request.method === "GET" ? (request.query?.get?.("classId") ?? new URL(request.url).searchParams.get("classId")) : body.classId) || "").trim();
    if (!L.SAFE_ID.test(classId)) return CLASS_NOT_FOUND();
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    if (!classroom || String(classroom.classId || classId) !== classId || !canAccessDocument(classroom, tenant)) return CLASS_NOT_FOUND();
    if (!isTutoringClass(classroom)) return { ...notTutoringResponse(), headers: NO_STORE };
    const cls = { ...classroom, classId };

    if (request.method === "GET") {
      const names = await listBlobNames(container, L.classLessonsPrefix(classId));
      const lessons = [];
      for (const name of names) {
        const doc = await dl(container, name);
        if (!L.isLessonDocument(doc, classId)) { obs?.logWarn?.("tutoring.lesson.withheld", { classId }); continue; }
        lessons.push(doc);
      }
      lessons.sort(L.compareLessons);
      const views = [];
      for (const lesson of lessons) views.push(L.teacherLessonView(lesson, await resolveAssignments(container, dl, lesson)));
      return reply(200, { ok: true, classId, lessons: views });
    }

    if (normalizeClassStatus(classroom) === "archived") return reply(403, { ok: false, code: "CLASS_ARCHIVED", error: "الصف مؤرشف — لا يمكن تعديل حصصه." });
    const actor = String(auth.user?.sub || "teacher");
    const now = new Date(typeof deps.nowMs === "number" ? deps.nowMs : Date.now()).toISOString();
    const audit = (event, lessonId, label, details) => rec(container, { actor, action: event, targetType: "tutoringLesson", targetId: lessonId, targetLabel: label, details: { classId, ...details } });

    // Student notes name students of THIS class only (home or shared), never an archived or unknown account.
    const checkStudentNotes = async notes => {
      for (const id of Object.keys(notes || {})) {
        const st = await dl(container, USER_PREFIX + id + ".json");
        if (!st || st.archived === true || !isStudentInClass(st, classId)) throw new Refusal(400, { ok: false, code: "STUDENT_NOT_IN_CLASS", error: "ملاحظة لطالب ليس في هذا الصف." });
      }
    };

    // TU10 — a weekly series: every lesson create-only under an id derived from the request key (required here), so a retry after a
    // partial failure writes only the missing lessons. The class's lesson limit counts every lesson the series would add.
    async function createSeries() {
      if (Object.prototype.hasOwnProperty.call(body, "scheduledAt")) return reply(400, { ok: false, code: "LESSON_SERIES_INVALID", error: "أرسل مواعيد التكرار فقط، دون موعد منفرد." });
      const fields = L.lessonFieldsFrom(body, { requireTitle: true });
      delete fields.studentSummary; delete fields.studentNotes;
      const everyWeeks = L.cleanEveryWeeks(body.everyWeeks);                        // TU11: «كل أسبوعين»
      const times = L.cleanWeeklyTimes(body.weeklyScheduledAts, everyWeeks);
      const ids = L.seriesIdsFor(body.requestKey, tenant, classId, times.length);
      if (!ids.ok) return reply(400, { ok: false, code: "REQUEST_KEY_INVALID", error: "مفتاح الطلب غير صالح." });
      const names = ids.lessonIds.map(id => L.lessonBlobName(classId, id));
      const existingNames = await listBlobNames(container, L.classLessonsPrefix(classId));
      const adding = names.filter(n => !existingNames.includes(n)).length;
      if (adding && existingNames.length + adding > L.LIMITS.lessonsPerClass) return reply(409, { ok: false, code: "LESSON_LIMIT", error: "بلغ الصف الحد الأقصى لعدد الحصص." });
      const upload = deps.uploadJsonConditional || uploadJsonConditional;
      const out = [];
      let created = 0;
      for (let i = 0; i < times.length; i++) {
        const series = { seriesId: ids.seriesId, index: i + 1, count: times.length, everyWeeks };
        const lesson = L.buildLesson({ lessonId: ids.lessonIds[i], classroom: cls, fields: { ...fields, scheduledAt: times[i] }, actor, now, series });
        try { await upload(container, names[i], lesson, null); }
        catch (e) {
          if (!isConcurrencyConflict(e)) throw e;
          const existing = await dl(container, names[i]);             // this series, written by an earlier try: keep it, write nothing
          const s = L.isLessonDocument(existing, classId) ? L.seriesOf(existing) : null;
          if (!s || s.seriesId !== ids.seriesId || s.index !== i + 1) throw e;
          out.push(existing);
          continue;
        }
        created++;
        out.push(lesson);
        await audit("tutoring.lesson.create", lesson.lessonId, lesson.title, { fields: Object.keys(fields).concat("scheduledAt"), seriesId: ids.seriesId, seriesIndex: i + 1, seriesCount: times.length });
      }
      const views = [];
      for (const lesson of out) views.push(L.teacherLessonView(lesson, await resolveAssignments(container, dl, lesson)));
      return reply(200, { ok: true, ...(created ? {} : { duplicate: true }), created, lesson: views[0], lessons: views, series: { seriesId: ids.seriesId, count: times.length } });
    }

    // TU11 — «this lesson and the ones after it» of a series. Every lesson is its own compare-and-set; the request key makes a repeat
    // harmless (a cancelled lesson stays cancelled; a lesson moved by this key is never moved again), so a retry completes a partial run.
    async function seriesFrom() {
      const nowMs = Date.parse(now);
      const lessonId = String(body.lessonId || "").trim();
      if (!L.SAFE_ID.test(lessonId)) return LESSON_NOT_FOUND();
      if (!L.isRequestKey(body.requestKey)) return reply(400, { ok: false, code: "REQUEST_KEY_INVALID", error: "مفتاح الطلب غير صالح." });
      const key = body.requestKey;
      const all = [];
      for (const n of await listBlobNames(container, L.classLessonsPrefix(classId))) {
        const doc = await dl(container, n);
        if (L.isLessonDocument(doc, classId)) all.push(doc);
      }
      const anchor = all.find(l => l.lessonId === lessonId);
      if (!anchor) return LESSON_NOT_FOUND();
      const series = L.seriesOf(anchor);
      if (!series) return reply(409, { ok: false, code: "LESSON_NOT_IN_SERIES", error: "هذه الحصة ليست من حصص متكررة." });
      let delta = 0;
      if (action === "shiftseriesfrom") {
        const fromAt = L.cleanScheduledAtValue(body.fromAt), toAt = L.cleanScheduledAtValue(body.toAt);
        if (!fromAt || !toAt) return reply(400, { ok: false, code: "LESSON_INVALID", error: "الموعد الجديد مطلوب." });
        delta = Date.parse(toAt) - Date.parse(fromAt);
        if (!delta || Math.abs(delta) > SERIES_SHIFT_MAX_MS) return reply(400, { ok: false, code: "LESSON_INVALID", error: "يمكن نقل الحصص حتى 60 يومًا، إلى موعد غير الموعد الحالي." });
        if (Date.parse(toAt) <= nowMs) return reply(400, { ok: false, code: "LESSON_INVALID", error: "الموعد الجديد يجب أن يكون في المستقبل." });
        if (anchor.seriesOp !== key && String(anchor.scheduledAt || "") !== fromAt) return reply(409, { ok: false, code: "LESSON_STALE", revision: L.revisionOf(anchor), error: "تغيّر موعد هذه الحصة من جهاز أو نافذة أخرى. حدّث الصفحة قبل المتابعة." });
      }
      // A repeat of this very request: the lessons it already changed are done; only the ones it has not reached yet remain.
      const alreadyDone = l => l.seriesOp === key;
      const targets = L.followingPlanned(all, anchor, nowMs).filter(l => !alreadyDone(l));
      if (!targets.length) {
        if (all.some(l => alreadyDone(l))) return reply(200, { ok: true, unchanged: true, changed: 0, lessons: [] });
        return reply(409, { ok: false, code: "LESSON_SERIES_NOTHING", error: "لا توجد حصص مخطّطة مقبلة في هذه السلسلة من هنا." });
      }
      const changed = [];
      for (const target of targets) {
        let updated;
        try {
          updated = await mut(container, L.lessonBlobName(classId, target.lessonId), current => {
            // re-checked on the stored lesson: changed meanwhile (finished, cancelled, already done by this key) → left alone, not written
            if (!L.isLessonDocument(current, classId) || current.status !== "planned" || alreadyDone(current)) throw new NoChange(current);
            const next = { ...current, seriesOp: key, revision: L.revisionOf(current) + 1, updatedAt: now };
            if (action === "cancelseriesfrom") next.status = "cancelled";
            else next.scheduledAt = new Date(Date.parse(current.scheduledAt) + delta).toISOString();
            return next;
          });
        } catch (e) { if (e instanceof NoChange) continue; throw e; }
        changed.push(updated);
        await audit(action === "cancelseriesfrom" ? "tutoring.lesson.seriesCancel" : "tutoring.lesson.seriesShift", updated.lessonId, updated.title, { seriesId: series.seriesId, seriesIndex: (L.seriesOf(updated) || {}).index });
      }
      if (changed.length) {
        const first = changed[0];
        await notifyLessonChange(container, { classId, lesson: first, change: action === "cancelseriesfrom" ? "cancelled" : "moved", count: changed.length - 1, opKey: "series:" + key }, deps, obs);
      }
      const views = [];
      for (const lesson of changed) views.push(L.teacherLessonView(lesson, await resolveAssignments(container, dl, lesson)));
      return reply(200, { ok: true, changed: changed.length, lessons: views });
    }

    try {
      if (action === "cancelseriesfrom" || action === "shiftseriesfrom") return await seriesFrom();
      if (action === "create" && body.weeklyScheduledAts !== undefined) return await createSeries();
      if (action === "create") {
        const fields = L.lessonFieldsFrom(body, { requireTitle: true });
        delete fields.studentSummary; delete fields.studentNotes;   // written after the lesson, through update
        const id = L.lessonIdFor(body.requestKey, tenant, classId);
        if (!id.ok) return reply(400, { ok: false, code: "REQUEST_KEY_INVALID", error: "مفتاح الطلب غير صالح." });
        const name = L.lessonBlobName(classId, id.value);
        const existingNames = await listBlobNames(container, L.classLessonsPrefix(classId));
        if (existingNames.length >= L.LIMITS.lessonsPerClass && !existingNames.includes(name)) return reply(409, { ok: false, code: "LESSON_LIMIT", error: "بلغ الصف الحد الأقصى لعدد الحصص." });
        const lesson = L.buildLesson({ lessonId: id.value, classroom: cls, fields, actor, now });
        try { await (deps.uploadJsonConditional || uploadJsonConditional)(container, name, lesson, null); }
        catch (e) {
          if (!isConcurrencyConflict(e)) throw e;
          const existing = id.keyed ? await dl(container, name) : null;   // the same submission, repeated: answer with it, write nothing
          if (!L.isLessonDocument(existing, classId)) throw e;
          return reply(200, { ok: true, duplicate: true, lesson: L.teacherLessonView(existing, await resolveAssignments(container, dl, existing)) });
        }
        await audit("tutoring.lesson.create", lesson.lessonId, lesson.title, { fields: Object.keys(fields) });
        return reply(200, { ok: true, lesson: L.teacherLessonView(lesson, []) });
      }

      const lessonId = String(body.lessonId || "").trim();
      if (!L.SAFE_ID.test(lessonId)) return LESSON_NOT_FOUND();
      const name = L.lessonBlobName(classId, lessonId);
      let detail = {};
      let prepared = null;
      if (action === "update") {
        const fields = L.lessonFieldsFrom(body, { requireTitle: false });
        if (!Object.keys(fields).length) return reply(400, { ok: false, code: "LESSON_INVALID", error: "لا يوجد ما يُحفظ." });
        const expected = body.expectedRevision;
        if (typeof expected !== "number" || !Number.isInteger(expected) || expected < 1) return reply(400, { ok: false, code: "LESSON_INVALID", error: "رقم نسخة الحصة مطلوب." });
        if (fields.studentNotes) await checkStudentNotes(fields.studentNotes);
        prepared = { fields, expected };
        detail = { fields: Object.keys(fields) };
      } else if (action === "setstatus") {
        prepared = { status: L.parseStatus(body.status) };
        detail = { status: prepared.status };
      } else {
        const assignmentId = String(body.assignmentId || "").trim();
        if (!L.SAFE_ID.test(assignmentId)) return reply(404, { ok: false, code: "ASSIGNMENT_NOT_FOUND", error: "الواجب غير موجود." });
        if (action === "linkassignment") {
          const a = await dl(container, ASSIGNMENT_PREFIX + assignmentId + ".json");
          if (!a || String(a.classId || "") !== classId) return reply(404, { ok: false, code: "ASSIGNMENT_NOT_FOUND", error: "الواجب غير موجود في هذا الصف." });
        }
        prepared = { assignmentId };
        detail = { assignmentId };
      }

      let before = null;                                                       // TU11: what the students knew
      const updated = await mut(container, name, current => {
        if (!L.isLessonDocument(current, classId)) throw new Refusal(404, { ok: false, code: "LESSON_NOT_FOUND", error: "الحصة غير موجودة." });
        before = { status: current.status, scheduledAt: String(current.scheduledAt || "") };
        const next = { ...current, studentNotes: { ...L.notesOf(current) }, assignmentIds: L.assignmentIdsOf(current) };
        if (action === "update") {
          if (L.revisionOf(current) !== prepared.expected) throw new Refusal(409, { ok: false, code: "LESSON_STALE", revision: L.revisionOf(current), error: "حُفظت نسخة أحدث من هذه الحصة من جهاز أو نافذة أخرى. حدّث الصفحة قبل المتابعة." });
          Object.assign(next, prepared.fields);
        } else if (action === "setstatus") {
          if (current.status === prepared.status) throw new NoChange(current);
          next.status = prepared.status;
          next.completedAt = prepared.status === "done" ? now : "";
        } else if (action === "linkassignment") {
          if (next.assignmentIds.includes(prepared.assignmentId)) throw new NoChange(current);
          if (next.assignmentIds.length >= L.LIMITS.assignments) throw new Refusal(409, { ok: false, code: "LESSON_ASSIGNMENT_LIMIT", error: "بلغت الحصة الحد الأقصى لعدد المهام." });
          next.assignmentIds.push(prepared.assignmentId);
        } else {
          if (!next.assignmentIds.includes(prepared.assignmentId)) throw new NoChange(current);
          next.assignmentIds = next.assignmentIds.filter(id => id !== prepared.assignmentId);
        }
        next.revision = L.revisionOf(current) + 1;
        next.updatedAt = now;
        return next;
      });
      const eventName = { update: "tutoring.lesson.update", setstatus: "tutoring.lesson.setStatus", linkassignment: "tutoring.lesson.linkAssignment", unlinkassignment: "tutoring.lesson.unlinkAssignment" }[action];
      await audit(eventName, lessonId, updated.title, detail);
      // TU11 — a planned lesson cancelled, or moved to another time, while it still concerns the students: tell them (after the save).
      const nowMs = Date.parse(now);
      if (before && before.status === "planned") {
        if (action === "setstatus" && updated.status === "cancelled" && changeConcernsStudents(before.scheduledAt, nowMs))
          await notifyLessonChange(container, { classId, lesson: updated, change: "cancelled", opKey: "rev" + updated.revision }, deps, obs);
        else if (action === "update" && updated.status === "planned" && updated.scheduledAt && updated.scheduledAt !== before.scheduledAt
          && (changeConcernsStudents(before.scheduledAt, nowMs) || changeConcernsStudents(updated.scheduledAt, nowMs)))
          await notifyLessonChange(container, { classId, lesson: updated, change: "moved", opKey: "rev" + updated.revision }, deps, obs);
      }
      return reply(200, { ok: true, lesson: L.teacherLessonView(updated, await resolveAssignments(container, dl, updated)) });
    } catch (e) {
      if (e instanceof NoChange) return reply(200, { ok: true, unchanged: true, lesson: L.teacherLessonView(e.doc, await resolveAssignments(container, dl, e.doc)) });
      if (e instanceof Refusal) return reply(e.status, e.body);
      if (e instanceof StorageConflictError) return reply(503, { ok: false, error: CONFLICT_MESSAGE });
      if (e && e.httpStatus === 400) return reply(400, { ok: false, code: e.code || "LESSON_INVALID", error: e.message });
      throw e;
    }
  } catch (e) {
    obs?.logError?.("tutoring.lessons.error", e);
    return reply(500, { ok: false, error: "تعذّر تحميل الحصص أو حفظها الآن. أعد المحاولة بعد قليل." });
  }
}

app.http("manageTutoringLessons", { methods: ["GET", "POST"], authLevel: "anonymous", route: "tutoring-lessons", handler: withObservability("tutoring-lessons", handler) });
module.exports = { handler };

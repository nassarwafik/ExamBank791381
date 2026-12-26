const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer, mapConcurrent } = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeRoster, readScopeStudent, bagrutStudentCardView, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const { activeRules, RulesError } = require("../lib/bagrut/rulesets");
const { RecordError, readRecord, saveStudent, readStudentHistory, readRosterRecords, listedGrades, studentResults } = require("../lib/bagrut/records");
const { readTaskStaff, assignableIn } = require("../lib/bagrut/tasks");
const { subjectQuestionnaires, subjectRecord, subjectOpsAllowed, subjectCatalog } = require("../lib/bagrut/subject-scope");

// BGR3 — «بجروتي+»: the students' Bagrut records (docs/enterprise-bagrut-bgr-plan.md §7, §17). Route: /api/bagrut-records/{action?}
//
//   GET  ?cohortId=&scope=layer | scope=homeroom&classId=              → the scope's classes; each student with the record (attempts,
//                                                                         plan, estimate, staff note) and the engine's results
//   GET  …&studentId=                                                   → one student's CARD: the same, the identity number, the history
//   POST save         { cohortId, scope, classId?, students: [{ studentId, expectedRev, ops: [ … ] }] }
//                      ops: grade.set · estimate.set · note.set · plan.set · intervention.add · intervention.close (BGR34) · intervention.update
//                      (BGR52: a task is given by the layer's coordinator; a homeroom teacher keeps her own) — a homeroom
//                      teacher for her class, a coordinator for the layer
//   GET  ?cohortId=&scope=subject                                       BGR36 — a SUBJECT TEACHER of the layer (owner-assigned, second
//                                                                         factor): every student of the layer with the grades of HIS subjects'
//                                                                         questionnaires only (lib/bagrut/subject-scope.js), and their names.
//                                                                         No card, no plan, estimate, note, intervention or result
//   POST save         { cohortId, scope: "subject", students }          BGR36 — grade.set of his questionnaires only; anything else refuses
//                                                                         the student (BAGRUT_NOT_YOUR_SUBJECT), nothing of it written
//   POST delete-grade { cohortId, studentId, expectedRev, questionnaire, attemptId }      the LAYER COORDINATOR only, with a second-factor
//                                                                         check of the last 10 minutes; the attempt stays in the record
//
// The server decides: capability, then the module's ONE scope authority, then the student's membership in a class of that scope —
// before anything of the student is read or written. Every write is recorded BEFORE it happens (lib/bagrut/records.js); a student
// whose record changed since the client read it is refused (409 per student), never overwritten. Every result is the ENGINE's,
// computed here with the cohort's active rule set: nothing in this route is arithmetic.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const failure = e => reply(e.status, { ok: false, code: e.code, error: MESSAGES[e.code] || "تعذّر تنفيذ الطلب.", ...(e.extra && e.extra.problems ? { problems: e.extra.problems } : {}) });
const MESSAGES = {
  BAGRUT_NO_RULESET: "لم تُفعَّل مجموعة قواعد لهذه الطبقة بعد.",
  BAGRUT_GRADE_INVALID: "العلامة أو حالتها غير صالحة.",
  BAGRUT_QUESTIONNAIRE_UNKNOWN: "الاستمارة غير معروفة في قواعد هذه الطبقة.",
  BAGRUT_ATTEMPT_NOT_FOUND: "المحاولة غير موجودة.",
  BAGRUT_ESTIMATE_INVALID: "التقدير غير صالح.",
  BAGRUT_PLAN_INVALID: "المسار أو المواد غير صالحة.",
  BAGRUT_OPERATION_UNKNOWN: "عملية غير معروفة.",
  BAGRUT_INTERVENTION_INVALID: "نوع التدخّل أو تاريخه غير صالح.",
  BAGRUT_INTERVENTION_NOT_FOUND: "التدخّل غير موجود.",
  BAGRUT_ASSIGNEE_INVALID: "لا يمكن إسناد المهمة إلى هذا المسؤول.",
  BAGRUT_TASK_NEEDS_DAY: "المهمة المسندة إلى غيرك تحتاج موعدًا.",
  BAGRUT_TASK_NOT_YOURS: "يعدّل هذه المهمة مركّز الطبقة.",
  BAGRUT_TASK_CLOSED: "أُنجزت هذه المهمة ولا تُعدَّل.",
  BAGRUT_TOO_MANY_INTERVENTIONS: "بلغ سجل الطالب الحدّ الأعلى من التدخّلات.",
  BAGRUT_OPERATIONS_INVALID: "قائمة العمليات غير صالحة.",
  BAGRUT_NOT_YOUR_SUBJECT: "هذه العلامة ليست من مواد تدريسك في هذه الطبقة.",
  AUDIT_UNAVAILABLE: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة."
};
const SAVE_OPS = new Set(["grade.set", "estimate.set", "note.set", "plan.set", "intervention.add", "intervention.update", "intervention.close"]);
const MAX_STUDENTS = 60;
const SAVES_AT_ONCE = 4;   // BGR60: a class saved a few students at a time; each student is still one atomic, recorded save
const visibleRecord = record => ({ rev: record.rev, plan: record.plan, grades: Object.fromEntries(Object.entries(record.grades).map(([k, list]) => [k, list.filter(a => a.deleted !== true)])), estimate: record.estimate ?? null, staffNote: String(record.staffNote || ""), interventions: Array.isArray(record.interventions) ? record.interventions : [] });

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-records.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();

    if (method === "GET" && !action) {
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const cohortId = String(q.get("cohortId") || "").trim();
      const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() }, { container, nowMs, deps, subjects: true });
      if (!scope.ok) return scope.response;
      const rules = await activeRules(container, cohortId, deps);
      const compiled = rules ? rules.compiled : null;
      const studentId = String(q.get("studentId") || "").trim();
      if (scope.via === "subject") {
        // BGR36: his subjects' grades only, for every student of the layer; no card (the card is the whole record).
        if (studentId) return reply(404, { ok: false, code: "BAGRUT_NOT_FOUND", error: "غير موجود." });
        const keys = subjectQuestionnaires(compiled, scope.subjectIds);
        const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, scope, deps));
        for (const room of homerooms) for (const s of room.students) s.record = subjectRecord(s.record, keys);
        return reply(200, { ok: true, via: scope.via, ruleSetId: rules ? rules.ruleSetId : null, cohort: { cohortId, label: scope.cohort.label, graduationYear: scope.cohort.graduationYear }, ...subjectCatalog(compiled, scope.subjectIds, keys), homerooms });
      }
      if (studentId) {
        const found = await readScopeStudent(container, scope, studentId, deps);
        if (!found) return reply(404, { ok: false, code: "BAGRUT_NOT_FOUND", error: "غير موجود." });
        const { record } = await readRecord(container, cohortId, studentId);
        return reply(200, { ok: true, via: scope.via, ruleSetId: rules ? rules.ruleSetId : null, student: bagrutStudentCardView(found.student, found.classId), record: visibleRecord(record), results: studentResults(compiled, record), history: await readStudentHistory(container, record) });
      }
      const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, scope, deps));   // BGR7: bounded parallel reads
      for (const room of homerooms) {
        for (const s of room.students) {
          const record = s.record;
          const seen = visibleRecord(record);
          s.record = { ...seen, grades: listedGrades(seen.grades) };
          s.results = studentResults(compiled, record);
        }
      }
      return reply(200, { ok: true, via: scope.via, ruleSetId: rules ? rules.ruleSetId : null, cohort: { cohortId, label: scope.cohort.label, graduationYear: scope.cohort.graduationYear }, homerooms });
    }
    if (method !== "POST" || (action !== "save" && action !== "delete-grade")) return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });

    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }
    const cohortId = String(body.cohortId || "");
    const sensitive = action === "delete-grade";
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: sensitive ? "layer" : String(body.scope || ""), classId: String(body.classId || "") }, { container, nowMs, deps, ...(sensitive ? { window: SENSITIVE_WINDOW_MS } : {}), write: true, subjects: !sensitive });
    if (!scope.ok) return scope.response;   // a homeroom teacher asking to delete is not a coordinator: the same 404 as anyone else
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return reply(409, { ok: false, code: "BAGRUT_NO_RULESET", error: MESSAGES.BAGRUT_NO_RULESET });
    const ctx = studentId => ({ cohortId, studentId, actor: scope.account, actorName: String(auth.user.displayName || ""), source: "manual", nowMs, compiled: rules.compiled, deps });

    if (action === "delete-grade") {
      const studentId = String(body.studentId || "");
      if (!(await readScopeStudent(container, scope, studentId, deps))) return reply(404, { ok: false, code: "BAGRUT_NOT_FOUND", error: "غير موجود." });
      const r = await saveStudent(container, [{ kind: "grade.delete", questionnaire: body.questionnaire, attemptId: body.attemptId }], { ...ctx(studentId), expectedRev: body.expectedRev });
      return r.ok ? reply(200, { ok: true, studentId, rev: r.rev }) : reply(409, { ok: false, code: r.code, error: "تغيّر سجل الطالب منذ فتحته. حدّث ثم أعد المحاولة.", rev: r.rev });
    }

    const students = Array.isArray(body.students) ? body.students : null;
    if (!students || !students.length || students.length > MAX_STUDENTS) return reply(400, { ok: false, code: "BAGRUT_OPERATIONS_INVALID", error: MESSAGES.BAGRUT_OPERATIONS_INVALID });
    // Each student is one atomic save; a refused student does not stop the others, and is answered by name.
    const keys = scope.via === "subject" ? subjectQuestionnaires(rules.compiled, scope.subjectIds) : null;   // BGR36
    // BGR52 (§64): the layer's coordinator gives a task to whoever may hold one of THIS student; a homeroom teacher only to herself.
    const layer = scope.via === "layer";
    let staff = null;
    const assignable = async (ops, classIds) => {
      if (!layer || !ops.some(op => op.kind.startsWith("intervention.") && op.assignee && op.assignee !== scope.account)) return [];
      staff = staff || readTaskStaff(container, scope.cohort, scope.classIds, { nowMs, deps });
      return assignableIn(await staff, classIds);
    };
    // Two saves of ONE student wait for each other, in their order: the second is judged against what the first left, and does not run when the first failed.
    const turns = new Map();
    const inTurn = (studentId, run) => { const next = (turns.get(studentId) || Promise.resolve()).then(run); turns.set(studentId, next); return next; };
    const results = await mapConcurrent(students, SAVES_AT_ONCE, item => inTurn(String((item && item.studentId) || ""), async () => {
      const studentId = String((item && item.studentId) || "");
      const ops = item && Array.isArray(item.ops) ? item.ops : [];
      try {
        if (!ops.every(op => op && SAVE_OPS.has(op.kind))) throw new RecordError(400, "BAGRUT_OPERATION_UNKNOWN");
        if (keys && !subjectOpsAllowed(ops, keys)) throw new RecordError(403, "BAGRUT_NOT_YOUR_SUBJECT");
        const found = await readScopeStudent(container, scope, studentId, deps);
        if (!found) return { studentId, ok: false, code: "BAGRUT_NOT_FOUND" };
        const r = await saveStudent(container, ops, { ...ctx(studentId), expectedRev: item.expectedRev, manageTasks: layer, assignable: await assignable(ops, found.classIds) });
        return r.ok ? { studentId, ok: true, rev: r.rev, changed: r.changed } : { studentId, ok: false, code: r.code, rev: r.rev };
      } catch (e) {
        if (!(e instanceof RecordError) || e.status >= 500) throw e;
        return { studentId, ok: false, code: e.code };
      }
    }));
    return reply(200, { ok: true, results });
  } catch (e) {
    if (e instanceof RecordError || e instanceof RulesError) return failure(e);
    obs?.logError?.("bagrut.records.error", e, { action });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutRecords", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-records/{action?}", handler: withObservability("bagrut-records", handler) });
module.exports = { handler };

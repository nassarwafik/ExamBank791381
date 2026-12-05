const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { resolveVolunteerScope, readScopeStudent } = require("../lib/volunteer/scope");
const { readRosterLedgers } = require("../lib/volunteer/roster");
const { readSettings } = require("../lib/volunteer/settings");
const { readActiveForm, checkAnswers, evaluationResult } = require("../lib/volunteer/forms");
const { readLedger, mutateLedger, addEvaluation, latestEvaluation, latestReflection } = require("../lib/volunteer/ledger");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal, Refusal } = require("../lib/volunteer/route-kit");

// TV7 — «تطوعي+»: the reflections and their evaluation by the homeroom teacher, and the evaluations a scope may read
// (docs/enterprise-volunteer-tv-plan.md §5.8). Route: /api/volunteer-evaluations/{action?}
//
//   GET  ?centerId=&scope=center|class|project[&classId=|&projectId=]   → { students: [{ studentId, studentName, reflection,
//                                                                          reflectionEval, supervisor, project }] } — the newest of each kind
//   POST evaluate-reflection { centerId, classId, studentId, answers }  the HOMEROOM TEACHER of the student's class (scope=class), on the
//                                                                          student's newest reflection, with the published form
// A project supervisor reads the members' self-evaluations of THEIR project only.

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-evaluations.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const q = queryOf(request);
      const scope = await resolveVolunteerScope(auth.user, { centerId: String(q.get("centerId") || ""), scope: String(q.get("scope") || ""), classId: String(q.get("classId") || ""), projectId: String(q.get("projectId") || "") }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const settings = await readSettings(container, scope.center.centerId, deps);
      const forms = {};
      for (const kind of ["reflection", "reflectionEval", "supervisor", "project"]) forms[kind] = await readActiveForm(container, scope.center.centerId, settings, kind, deps);
      const classes = await readRosterLedgers(container, scope, deps);
      const students = [];
      for (const c of classes) for (const s of c.students) {
        const l = s.ledger;
        const projectOnly = scope.via === "project";
        students.push({
          studentId: s.userId, studentName: s.displayName, classId: c.classId, className: c.name,
          project: latestEvaluation(l, "project", e => !projectOnly || e.projectId === scope.project.projectId),
          ...(projectOnly ? {} : { reflection: latestReflection(l), reflectionEval: latestEvaluation(l, "reflectionEval"), supervisor: latestEvaluation(l, "supervisor") })
        });
      }
      return reply(200, { ok: true, via: scope.via, forms, students });
    }
    if (method !== "POST" || action !== "evaluate-reflection") return refused(404, "NOT_FOUND");
    const body = await bodyOf(request);
    const scope = await resolveVolunteerScope(auth.user, { centerId: String(body.centerId || ""), scope: "class", classId: String(body.classId || "") }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const centerId = scope.center.centerId, studentId = String(body.studentId || "");
    if (!(await readScopeStudent(container, scope, studentId, deps))) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
    const settings = await readSettings(container, centerId, deps);
    const form = await readActiveForm(container, centerId, settings, "reflectionEval", deps);
    if (!form) return refused(409, "VOLUNTEER_NO_FORM");
    const checked = checkAnswers(form, body.answers);
    if (!checked.ok) return refused(400, "VOLUNTEER_ANSWERS_INVALID", { fields: checked.fields });
    const reflection = latestReflection(await readLedger(container, centerId, studentId, deps));
    if (!reflection) return refused(409, "VOLUNTEER_NO_REFLECTION");
    const out = await mutateLedger(container, centerId, studentId, l => {
      const latest = latestReflection(l);
      if (!latest || latest.reflectionId !== reflection.reflectionId) throw new Refusal("VOLUNTEER_STALE");
      return addEvaluation(l, { kind: "reflectionEval", formId: form.formId, formVersion: form.version, answers: checked.answers, result: evaluationResult(form, checked.answers), method: "account", by: scope.account, reflectionId: reflection.reflectionId }, at);
    });
    await (deps.recordAuditEvent || recordAuditEvent)(container, { actor: scope.account, action: "volunteer.reflection.evaluated", targetType: "student", targetId: studentId, details: { centerId, evaluationId: out.evaluationId } });
    return reply(200, { ok: true, evaluation: out });
  } catch (e) {
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.evaluations.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerEvaluations", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-evaluations/{action?}", handler: withObservability("volunteer-evaluations", handler) });
module.exports = { handler };

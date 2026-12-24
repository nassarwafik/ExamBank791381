const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeRoster, listAlertScopes, NO_STORE } = require("../lib/bagrut/scope");
const { activeRules, readSettings } = require("../lib/bagrut/rulesets");
const { readRosterRecords } = require("../lib/bagrut/records");
const { schoolToday } = require("../lib/bagrut/clock");
const { EXAM_ALERT_DAYS, readTaskStaff, examsAhead, accountAlerts } = require("../lib/bagrut/tasks");

// BGR52 — «بجروتي+»: tasks and alerts (docs/enterprise-bagrut-bgr-plan.md §64). Read only: a task itself is an operation of the records
// route (bagrut-records.js), recorded like every other change.
//
//   GET /api/bagrut-tasks                                            → { due, reviews, exams, days, scopes } — the caller's own numbers: the
//                                                                      due tasks he is responsible for, the students' open review requests
//                                                                      (BGR57) and the exams of the next days
//   GET /api/bagrut-tasks?view=staff&cohortId=&scope=&classId=       → { me, staff } — who may be responsible for a task there
//   GET /api/bagrut-tasks?view=exams&cohortId=&scope=&classId=       → { today, days, exams } — the exams ahead, with how many wait for each
//
// The numbers name nobody and nothing, so they do not ask for the coordinator's second factor (owner decision 2026-12-24); the two views
// are a scope's reading: the layer's coordinator after his second factor, or the class's own teacher. A subject teacher and a principal
// get the 404 of a stranger. A storage error is a 503, never «no tasks».
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });

async function handler(request, deps = {}, obs = null) {
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-tasks.js", "GET", deps, obs);
    if (capabilityDenial) return capabilityDenial;
    if (request.method !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const today = schoolToday(nowMs), view = String(q.get("view") || "");

    if (!view) {
      const mine = await listAlertScopes(auth.user, { container, nowMs, deps });
      if (!mine.ok) return mine.response;
      const alerts = await accountAlerts(container, mine.account, mine.scopes, { today, deps });
      try { obs?.logInfo?.("bagrut.alerts.measured", { scopes: mine.scopes.length, due: alerts.due, reviews: alerts.reviews, exams: alerts.exams, durationMs: typeof obs.durationMs === "function" ? obs.durationMs() : null }); } catch { /* a log line never changes an answer */ }
      return reply(200, { ok: true, days: EXAM_ALERT_DAYS, ...alerts });
    }
    if (view !== "staff" && view !== "exams") return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const cohortId = String(q.get("cohortId") || "").trim();
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    if (view === "staff") return reply(200, { ok: true, me: scope.account, staff: await readTaskStaff(container, scope.cohort, scope.classIds, { nowMs, deps }) });
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return reply(200, { ok: true, today, days: EXAM_ALERT_DAYS, exams: [] });
    const settings = await readSettings(container, cohortId, deps);
    const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, scope, deps));
    return reply(200, { ok: true, today, days: EXAM_ALERT_DAYS, exams: examsAhead({ compiled: rules.compiled, settings, homerooms, today }) });
  } catch (e) {
    obs?.logError?.("bagrut.tasks.error", e);
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutTasks", { methods: ["GET"], authLevel: "anonymous", route: "bagrut-tasks", handler: withObservability("bagrut-tasks", handler) });
module.exports = { handler };

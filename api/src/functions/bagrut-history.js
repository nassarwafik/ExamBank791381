const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeRoster, readScopeStudent, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const { activeRules, RulesError } = require("../lib/bagrut/rulesets");
const { RecordError, readFeed, readChange, revertChange } = require("../lib/bagrut/records");

// BGR3 — «بجروتي+»: the module's change log (docs/enterprise-bagrut-bgr-plan.md §4.6, §7). Route: /api/bagrut-history/{action?}
//
//   GET  ?cohortId=&scope=layer | scope=homeroom&classId=    → the newest changes of the scope's students (who, when, what, the value
//                                                              before and after), each marked applied or not
//   POST revert { cohortId, changeKey }                       the LAYER COORDINATOR only, with a second-factor check of the last 10
//                                                              minutes: a NEW change that puts back what that change replaced, only
//                                                              while the value is still the one it left (else 409)
//
// A separate surface from «سجل نشاطي» (the teacher's own actions): this is the record of the STUDENTS' grades, scoped by the module's
// scope. Nothing is ever removed from it; a revert adds to it.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const MESSAGES = {
  BAGRUT_CHANGE_NOT_FOUND: "التغيير غير موجود.",
  BAGRUT_CHANGED_SINCE: "عُدّلت هذه القيمة بعد ذلك التغيير. راجعها وعدّلها يدويًا.",
  BAGRUT_CHANGE_NOT_REVERTIBLE: "لا يمكن التراجع عن هذا التغيير.",
  BAGRUT_NO_RULESET: "لم تُفعَّل مجموعة قواعد لهذه الطبقة بعد.",
  BAGRUT_GRADE_INVALID: "القيمة السابقة لم تعد صالحة بقواعد الطبقة الحالية.",
  AUDIT_UNAVAILABLE: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة."
};
const publicChange = c => ({ key: c.key, changeId: c.changeId, studentId: c.studentId, kind: c.kind, questionnaire: c.questionnaire, attemptId: c.attemptId, before: c.before, after: c.after, actor: c.actor, actorName: c.actorName, at: c.at, source: c.source, applied: c.applied });

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-history.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();

    if (method === "GET" && !action) {
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const cohortId = String(q.get("cohortId") || "").trim();
      const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      // Only the students of the scope: a homeroom teacher never sees a change of another class.
      const roster = await readScopeRoster(container, scope, deps);
      const studentIds = new Set(roster.flatMap(room => room.students.map(s => s.userId)));
      const changes = await readFeed(container, cohortId, { limit: 100, studentIds });
      return reply(200, { ok: true, via: scope.via, changes: changes.map(publicChange) });
    }
    if (method !== "POST" || action !== "revert") return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });

    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }
    const cohortId = String(body.cohortId || "");
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, { container, nowMs, deps, window: SENSITIVE_WINDOW_MS });
    if (!scope.ok) return scope.response;
    const change = await readChange(container, cohortId, String(body.changeKey || ""));
    if (!change || !(await readScopeStudent(container, scope, change.studentId, deps))) return reply(404, { ok: false, code: "BAGRUT_CHANGE_NOT_FOUND", error: MESSAGES.BAGRUT_CHANGE_NOT_FOUND });
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return reply(409, { ok: false, code: "BAGRUT_NO_RULESET", error: MESSAGES.BAGRUT_NO_RULESET });
    const r = await revertChange(container, change.key, { cohortId, actor: scope.account, actorName: String(auth.user.displayName || ""), nowMs, compiled: rules.compiled, deps });
    return r.ok ? reply(200, { ok: true, studentId: change.studentId, rev: r.rev, changed: r.changed }) : reply(409, { ok: false, code: r.code, error: "تغيّر سجل الطالب في الأثناء. حدّث ثم أعد المحاولة." });
  } catch (e) {
    if (e instanceof RecordError || e instanceof RulesError) return reply(e.status, { ok: false, code: e.code, error: MESSAGES[e.code] || "تعذّر تنفيذ الطلب." });
    obs?.logError?.("bagrut.history.error", e, { action });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutHistory", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-history/{action?}", handler: withObservability("bagrut-history", handler) });
module.exports = { handler };

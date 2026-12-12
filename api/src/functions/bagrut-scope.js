const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeRoster, listAccountScopes, logScopeMeasure, NO_STORE } = require("../lib/bagrut/scope");

// BGR2 — «بجروتي+»: what a teacher may open in the module (docs/enterprise-bagrut-bgr-plan.md §4.1, §7). Read only; no grade exists yet.
//
//   GET /api/bagrut-scope                                   → { cohorts: [{ cohortId, label, graduationYear, layer: { steppedUp } | null,
//                                                               homerooms: [{ classId, name }] }] } — the caller's own entry points
//   GET /api/bagrut-scope?cohortId=&scope=layer             → the layer's homeroom classes and their students (a coordinator of that
//                                                               cohort, in a session that passed the second factor)
//   GET /api/bagrut-scope?cohortId=&scope=homeroom&classId= → that homeroom class and its students (the teacher who owns the class)
//
// The server decides: the capability first (requireCapability), then the ONE scope authority (resolveBagrutScope) — in every access
// mode. «Not yours» answers exactly like «does not exist» (404). A student is shown as a fixed projection (id, name, class): nothing
// else of a document that belongs to another teacher's space leaves this route. A storage error is a 503, never data.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });

async function handler(request, deps = {}, obs = null) {
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-scope.js", "GET", deps, obs);
    if (capabilityDenial) return capabilityDenial;
    if (request.method !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const cohortId = String(q.get("cohortId") || "").trim();
    if (!cohortId) {
      const mine = await listAccountScopes(auth.user, { container, nowMs, deps });
      if (!mine.ok) return mine.response;
      logScopeMeasure(obs, mine);   // BGR25: how much the first screen read, so its growth is seen before it is felt (counts only)
      return reply(200, { ok: true, cohorts: mine.cohorts });
    }
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const homerooms = await readScopeRoster(container, scope, deps);
    return reply(200, { ok: true, via: scope.via, cohort: { cohortId: scope.cohort.cohortId, label: scope.cohort.label, graduationYear: scope.cohort.graduationYear }, homerooms });
  } catch (e) {
    obs?.logError?.("bagrut.scope.error", e);
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تحميل «بجروتي+» الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutScope", { methods: ["GET"], authLevel: "anonymous", route: "bagrut-scope", handler: withObservability("bagrut-scope", handler) });
module.exports = { handler };

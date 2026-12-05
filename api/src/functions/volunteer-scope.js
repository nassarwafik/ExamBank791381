const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { resolveVolunteerScope, readScopeRoster, listAccountScopes, NO_STORE } = require("../lib/volunteer/scope");

// TV1 — «تطوعي+»: what a teacher may open in the module (docs/enterprise-volunteer-tv-plan.md §5.1, §6). Read only.
//
//   GET /api/volunteer-scope                                              → { centers: [{ centerId, label, year, officer: { steppedUp } |
//                                                                             null, classes: [{ classId, name, gradeLevel }], projects }] }
//   GET /api/volunteer-scope?centerId=&scope=center                       → the center's classes and their students (an officer of that
//                                                                             center, in a session that passed the second factor)
//   GET /api/volunteer-scope?centerId=&scope=class&classId=               → that class and its students (the teacher who owns the class)
//   GET /api/volunteer-scope?centerId=&scope=project&projectId=           → the project's members (the project's supervisor)
//
// The server decides: the capability first (requireCapability), then the ONE scope authority (resolveVolunteerScope) — in every access
// mode. «Not yours» answers exactly like «does not exist» (404). A student is shown as a fixed projection (id, name, class, grade).
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });

async function handler(request, deps = {}, obs = null) {
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-scope.js", "GET", deps, obs);
    if (capabilityDenial) return capabilityDenial;
    if (request.method !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const centerId = String(q.get("centerId") || "").trim();
    if (!centerId) {
      const mine = await listAccountScopes(auth.user, { container, nowMs, deps });
      return mine.ok ? reply(200, { ok: true, centers: mine.centers }) : mine.response;
    }
    const scope = await resolveVolunteerScope(auth.user, { centerId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim(), projectId: String(q.get("projectId") || "").trim() }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const classes = await readScopeRoster(container, scope, deps);
    return reply(200, { ok: true, via: scope.via, center: { centerId: scope.center.centerId, label: scope.center.label, year: scope.center.year }, classes });
  } catch (e) {
    obs?.logError?.("volunteer.scope.error", e);
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "VOLUNTEER_UNAVAILABLE", error: "تعذّر تحميل «تطوعي+» الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("volunteerScope", { methods: ["GET"], authLevel: "anonymous", route: "volunteer-scope", handler: withObservability("volunteer-scope", handler) });
module.exports = { handler };

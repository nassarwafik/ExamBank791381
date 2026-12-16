const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const TEMPLATES = require("../lib/assignment-templates");

// Assignment templates P5 — /api/assignment-templates: the signed-in teacher's OWN assignment templates («ابدأ من قالب»).
//
//   POST { action: "list" }                    → { ok, items: [template…], max }
//   POST { action: "create", template }        → { ok, item }             (the server mints the id / owner / time)
//   POST { action: "delete", templateId }      → { ok, deleted: true }
//
// The owner is ONLY the authenticated session subject; an owner, id or time in a body is never read. Another teacher's template is
// a plain not-found. A template holds settings and instructions only (lib/assignment-templates.js); it is never content, classes or
// a grade, and applying one is the create form's business — the create request is validated as before.
const ACTIONS = new Set(["list", "create", "delete"]);
const NO_STORE = { "Cache-Control": "no-store" };

async function handler(request, deps = {}, obs = null) {
  const auth = await requireTeacherSession(request, deps);
  if (!auth.ok) return auth.response;
  const ownerId = String(auth.user.sub);                                       // the ONE source of template ownership
  let body = {};
  try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }
  const action = String(body.action || "").trim().toLowerCase();
  const capabilityDenial = await requireCapability(auth, "assignment-templates.js", action, deps, obs);
  if (capabilityDenial) return capabilityDenial;
  if (!ACTIONS.has(action)) return { status: 400, headers: NO_STORE, jsonBody: { ok: false, code: "INVALID", error: "إجراء غير مدعوم." } };
  const libDeps = { now: deps.now, newId: deps.newId };
  try {
    const container = (deps.getContainer || getContainer)();
    if (action === "list") return { status: 200, headers: NO_STORE, jsonBody: { ok: true, items: await TEMPLATES.listTemplates(container, { ownerId }, libDeps), max: TEMPLATES.MAX_TEMPLATES } };
    if (action === "create") return { status: 200, headers: NO_STORE, jsonBody: { ok: true, item: await TEMPLATES.createTemplate(container, { ownerId, template: body.template }, libDeps) } };
    const r = await TEMPLATES.deleteTemplate(container, { ownerId, templateId: typeof body.templateId === "string" ? body.templateId : "" }, libDeps);
    return { status: 200, headers: NO_STORE, jsonBody: { ok: true, deleted: true, templateId: r.templateId } };
  } catch (e) {
    if (e instanceof TEMPLATES.TemplateError) return { status: e.status, headers: NO_STORE, jsonBody: { ok: false, code: e.code, error: e.message } };
    if (obs) obs.logError("assignment-templates.error", e, { action });
    return { status: 500, headers: NO_STORE, jsonBody: { ok: false, error: "تعذر تنفيذ إجراء قوالب الواجبات حاليًا." } };
  }
}

app.http("assignmentTemplates", { methods: ["POST"], authLevel: "anonymous", route: "assignment-templates", handler: withObservability("assignment-templates", handler) });
module.exports = { handler };

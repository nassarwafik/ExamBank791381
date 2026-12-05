const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const { resolveVolunteerScope } = require("../lib/volunteer/scope");
const { readSettings } = require("../lib/volunteer/settings");
const { slotOf, createDraft, saveDraft, discardDraft, publishDraft, VersionedRefused } = require("../lib/volunteer/versioned");
const { POLICY_TEMPLATE, normalizePolicyContent, checkPolicy, buildPolicy, readActivePolicy } = require("../lib/volunteer/policy");
const { KINDS, KIND_LABELS, templateContent, normalizeFormContent, checkForm, buildForm, readActiveForm } = require("../lib/volunteer/forms");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal } = require("../lib/volunteer/route-kit");

// TV4/TV7 — «تطوعي+»: the hour policy and the logbook's forms (docs/enterprise-volunteer-tv-plan.md §5.4, §5.8). Route: /api/volunteer-policy/{action?}
//
//   GET  ?centerId=&scope=center|class[&classId=]   → { policy: { version, published, draft? }, forms: { <kind>: { version, published,
//                                                     draft? } } } — the draft is the officer's only
//   POST draft-create   { centerId, target: "policy" | <form kind>, from: "template" | "published" }
//   POST draft-save     { centerId, target, rev, content }
//   POST draft-discard  { centerId, target, rev }
//   POST publish        { centerId, target, rev }        a NEW version, never a change to a published one; a fresh second factor
// Every POST is the OFFICER's (scope=center). Publishing asks a recent second factor (10 minutes), like the rules of «بجروتي+».

const targetOf = t => (t === "policy" ? { path: ["policy"], folder: "policies", idPrefix: "hp_", normalize: normalizePolicyContent, check: checkPolicy, build: buildPolicy, template: () => POLICY_TEMPLATE }
  : KINDS.includes(t) ? { path: ["forms", t], folder: "forms", idPrefix: "vf_", normalize: normalizeFormContent, check: checkForm, build: buildForm(t), template: () => templateContent(t) } : null);

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-policy.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();
    const audit = deps.recordAuditEvent || recordAuditEvent;

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const q = queryOf(request);
      const scope = await resolveVolunteerScope(auth.user, { centerId: String(q.get("centerId") || ""), scope: String(q.get("scope") || ""), classId: String(q.get("classId") || ""), projectId: String(q.get("projectId") || "") }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const centerId = scope.center.centerId, officer = scope.via === "center";
      const settings = await readSettings(container, centerId, deps);
      const slotView = (path, published) => { const s = slotOf(settings, path); return { version: s.version, published, ...(officer ? { draft: s.draft, history: s.history || [] } : {}) }; };
      const forms = {};
      for (const kind of KINDS) forms[kind] = { label: KIND_LABELS[kind], ...slotView(["forms", kind], await readActiveForm(container, centerId, settings, kind, deps)) };
      return reply(200, { ok: true, policy: slotView(["policy"], await readActivePolicy(container, centerId, settings, deps)), forms });
    }
    if (method !== "POST") return refused(404, "NOT_FOUND");
    const body = await bodyOf(request);
    const publishing = action === "publish";
    const scope = await resolveVolunteerScope(auth.user, { centerId: String(body.centerId || ""), scope: "center" }, { container, nowMs, deps, ...(publishing ? { window: SENSITIVE_WINDOW_MS } : {}) });
    if (!scope.ok) return scope.response;
    const centerId = scope.center.centerId, by = scope.account;
    const target = targetOf(String(body.target || ""));
    if (!target) return refused(400, "VOLUNTEER_INPUT_INVALID");
    const event = (name, details) => audit(container, { actor: by, action: "volunteer." + name, targetType: "volunteer-center", targetId: centerId, details: { target: String(body.target), ...details } });

    if (action === "draft-create") {
      let content;
      if (body.from === "published") {
        const settings = await readSettings(container, centerId, deps);
        const published = body.target === "policy" ? await readActivePolicy(container, centerId, settings, deps) : await readActiveForm(container, centerId, settings, body.target, deps);
        if (!published) return refused(404, "VOLUNTEER_NO_PUBLISHED");
        content = target.normalize(published).value;
      } else content = target.template();
      const slot = await createDraft(container, centerId, target.path, content, { at, by });
      await event("draft-created", { from: body.from === "published" ? "published" : "template" });
      return reply(200, { ok: true, draft: slot.draft });
    }
    if (action === "draft-save") {
      const n = target.normalize(body.content);
      if (!n.ok) return refused(400, n.code);
      const slot = await saveDraft(container, centerId, target.path, Number(body.rev), n.value, { at, by });
      return reply(200, { ok: true, draft: slot.draft });
    }
    if (action === "draft-discard") {
      await discardDraft(container, centerId, target.path, Number(body.rev), { at });
      await event("draft-discarded", {});
      return reply(200, { ok: true });
    }
    if (action === "publish") {
      const out = await publishDraft(container, centerId, target.path, Number(body.rev), { folder: target.folder, idPrefix: target.idPrefix, check: target.check, build: target.build, at, by });
      await event("published", { version: out.version, id: out.id });
      return reply(200, { ok: true, version: out.version, published: out.document });
    }
    return refused(404, "NOT_FOUND");
  } catch (e) {
    if (e instanceof VersionedRefused) return refused(e.status, e.code);
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.policy.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerPolicy", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-policy/{action?}", handler: withObservability("volunteer-policy", handler) });
module.exports = { handler };

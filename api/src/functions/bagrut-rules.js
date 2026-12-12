const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEventStrict, recordAuditEvent } = require("../lib/audit-log");
const { resolveBagrutScope, readScopeRoster, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const R = require("../lib/bagrut/rulesets");
const { twoPersonActivation } = require("../lib/bagrut/cohorts");
const { readRosterRecords } = require("../lib/bagrut/records");
const { activationImpact } = require("../lib/bagrut/impact");
const engine = require("../lib/shared-finalization/bagrut/engine/index.js");

// BGR3 — «بجروتي+»: a cohort's rules — weights, the pass mark, track plans, exam dates (docs/enterprise-bagrut-bgr-plan.md §4.5, §7).
// Route: /api/bagrut-rules/{action?}
//
//   GET  ?cohortId=&scope=layer | scope=homeroom&classId=    → { settings: { rev, ruleSetId, sessions }, active: <the active rule set>,
//                                                               ruleSets: [summaries] } — reading is open to both scopes
//   GET  …&ruleSetId=                                         → one rule set document (a draft or a published one)
//   The LAYER COORDINATOR only:
//   POST draft-create   { cohortId, fromRuleSetId? }          a new draft: a copy of the seed weights, or of one of the cohort's sets
//   POST draft-save     { cohortId, ruleSetId, expectedRev, rules }
//   POST publish        { cohortId, ruleSetId, expectedRev }  freezes the draft (second factor of the last 10 minutes). Refused while
//                                                             a fact is still «unconfirmed» (units not stated)
//   POST activate       { cohortId, ruleSetId, expectedRev }  the cohort computes with this PUBLISHED set from now on (10 minutes too).
//                                                             BGR37: on a layer where the owner turned on two-person activation it is a
//                                                             REQUEST instead → 202 { requested, pending }: nothing the layer computes
//                                                             changes; one open request at a time (409 BAGRUT_ACTIVATION_PENDING)
//   POST approve        { cohortId, ruleSetId, expectedRev }  BGR37: ANOTHER coordinator (10 minutes too) approves the open request for
//                                                             this set before it expires (72 h); the one who asked gets 403
//                                                             BAGRUT_SELF_APPROVAL. Only then is the set active
//   POST cancel         { cohortId, expectedRev }             BGR37: withdraws or declines the request (open or expired)
//   POST sessions-save  { cohortId, expectedRev, sessions }
//   POST impact         { cohortId, ruleSetId }               BGR24: what activating this set (a draft or a published one) would do to
//                                                             the layer — status changes, grades and plans it does not know. READS
//                                                             ONLY: nothing is written or recorded; the coordinator's layer scope
//
// The engine validates every rule set (a set with an error is never stored). A published set is never written again, so an earlier
// result never moves; changing the rules is a new set that the cohort activates. Every write is recorded in the audit log BEFORE
// it happens (strict): if the record cannot be written, nothing changes.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const MESSAGES = {
  BAGRUT_RULES_INVALID: "مجموعة القواعد غير صالحة.",
  BAGRUT_RULES_TOO_LARGE: "مجموعة القواعد أكبر من الحد المسموح.",
  BAGRUT_RULES_UNCONFIRMED: "لا تُنشر مجموعة قواعد فيها بيانات لم تُحدَّد بعد.",
  BAGRUT_RULESET_NOT_FOUND: "مجموعة القواعد غير موجودة.",
  BAGRUT_RULESET_PUBLISHED: "المجموعة منشورة ولا تُعدَّل. أنشئ نسخة جديدة منها.",
  BAGRUT_RULESET_NOT_PUBLISHED: "تُفعَّل المجموعات المنشورة فقط.",
  BAGRUT_STALE: "عُدّلت في نافذة أخرى. حدّث ثم أعد المحاولة.",
  BAGRUT_SESSIONS_INVALID: "مواعيد الامتحانات غير صالحة.",
  BAGRUT_SETTINGS_UNREADABLE: "تعذّر قراءة إعدادات الطبقة.",
  BAGRUT_RULES_UNREADABLE: "تعذّر قراءة قواعد الطبقة.",
  BAGRUT_ACTIVATION_PENDING: "ينتظر طلب تفعيل آخر موافقة مركّز ثانٍ. ألغِه أو انتظر قراره.",
  BAGRUT_NO_PENDING: "لا طلب تفعيل بانتظار الموافقة لهذه المجموعة.",
  BAGRUT_PENDING_EXPIRED: "انتهت مدة طلب التفعيل (72 ساعة). اطلبه من جديد.",
  BAGRUT_SELF_APPROVAL: "لا توافق على طلب طلبتَه أنت: يوافق عليه مركّز آخر."
};
// BGR37: «approve» changes the layer's rules (the same fresh second factor as activating); «cancel» only withdraws a request.
const SENSITIVE = new Set(["publish", "activate", "approve"]);
const ACTIONS = new Set(["draft-create", "draft-save", "publish", "activate", "approve", "cancel", "sessions-save", "impact"]);
const publicSettings = s => ({ rev: s.rev, ruleSetId: s.ruleSetId, sessions: s.sessions });
// BGR37: the open request as the layer's coordinators see it — whether it is theirs, never who asked (the change log names them).
const pendingView = (s, account, nowMs) => (s.pending ? { ruleSetId: s.pending.ruleSetId, requestedAt: s.pending.requestedAt, expiresAt: s.pending.expiresAt, mine: s.pending.requestedBy === account, expired: !R.pendingOpen(s.pending, nowMs) } : null);

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  let notApplied = null;   // set once a change was recorded: a refusal after that adds «not applied» to the log
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-rules.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();

    if (method === "GET" && !action) {
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const cohortId = String(q.get("cohortId") || "").trim();
      const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const ruleSetId = String(q.get("ruleSetId") || "").trim();
      if (ruleSetId) {
        const doc = await R.readRuleSetDoc(container, cohortId, ruleSetId, deps);
        return doc ? reply(200, { ok: true, ruleSet: { ...R.summary(doc), rules: doc.rules } }) : reply(404, { ok: false, code: "BAGRUT_RULESET_NOT_FOUND", error: MESSAGES.BAGRUT_RULESET_NOT_FOUND });
      }
      const settings = await R.readSettings(container, cohortId, deps);
      const active = settings.ruleSetId ? await R.readRuleSetDoc(container, cohortId, settings.ruleSetId, deps) : null;
      const layer = scope.via === "layer";
      return reply(200, { ok: true, via: scope.via, settings: publicSettings(settings), active: active ? { ...R.summary(active), rules: active.rules } : null, ruleSets: await R.listRuleSets(container, cohortId),
        twoPerson: twoPersonActivation(scope.cohort), pending: layer ? pendingView(settings, scope.account, nowMs) : null });
    }
    if (method !== "POST" || !ACTIONS.has(action)) return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });

    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }
    const cohortId = String(body.cohortId || "");
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, { container, nowMs, deps, ...(SENSITIVE.has(action) ? { window: SENSITIVE_WINDOW_MS } : {}), write: action !== "impact" });
    if (!scope.ok) return scope.response;
    const actor = scope.account;
    const ruleSetId = String(body.ruleSetId || "");
    if (action === "impact") {
      // Before anything is recorded: a reading writes nothing. The candidate must compile; the active rules failing is the usual 503.
      if (!R.isRuleSetId(ruleSetId)) return reply(404, { ok: false, code: "BAGRUT_RULESET_NOT_FOUND", error: MESSAGES.BAGRUT_RULESET_NOT_FOUND });
      const doc = await R.readRuleSetDoc(container, cohortId, ruleSetId, deps);
      if (!doc) return reply(404, { ok: false, code: "BAGRUT_RULESET_NOT_FOUND", error: MESSAGES.BAGRUT_RULESET_NOT_FOUND });
      let candidate;
      try { candidate = engine.compileRuleSet(doc.rules); } catch { return reply(400, { ok: false, code: "BAGRUT_RULES_INVALID", error: MESSAGES.BAGRUT_RULES_INVALID }); }
      const settings = await R.readSettings(container, cohortId, deps);
      const current = await R.activeRules(container, cohortId, deps);
      const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, scope, deps));
      const impact = activationImpact({ current: current ? current.compiled : null, candidate, homerooms, settings });
      return reply(200, { ok: true, ruleSetId, activeRuleSetId: current ? current.ruleSetId : null, impact });
    }
    // Recorded BEFORE the change (strict): the event names what is about to change, never a grade.
    const record = details => (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor, action: "bagrut.rules." + action, targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details });
    const recorded = async details => {
      try { await record(details); } catch { return reply(503, { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة." }); }
      notApplied = reason => (deps.recordAuditEvent || recordAuditEvent)(container, { actor, action: "bagrut.rules." + action + ".not-applied", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { ...details, reason } });
      return null;
    };

    if (action === "draft-create") {
      const fromRuleSetId = body.fromRuleSetId === undefined || body.fromRuleSetId === null || body.fromRuleSetId === "" ? null : String(body.fromRuleSetId);
      const refused = await recorded({ fromRuleSetId: fromRuleSetId || "seed" });
      if (refused) return refused;
      const { doc, unconfirmed } = await R.createDraft(container, cohortId, { fromRuleSetId, actor, nowMs });
      return reply(201, { ok: true, ruleSet: { ...R.summary(doc), rules: doc.rules }, unconfirmed });
    }
    if (action === "sessions-save") {
      const refused = await recorded({ sessions: Array.isArray(body.sessions) ? body.sessions.length : 0 });
      if (refused) return refused;
      const settings = await R.saveSessions(container, cohortId, { sessions: body.sessions, expectedRev: body.expectedRev, nowMs }, deps);
      return reply(200, { ok: true, settings: publicSettings(settings) });
    }
    if (action === "cancel") {
      const refused = await recorded({ cancelled: true });
      if (refused) return refused;
      const settings = await R.cancelActivation(container, cohortId, { expectedRev: body.expectedRev, nowMs });
      return reply(200, { ok: true, settings: publicSettings(settings) });
    }
    if (!R.isRuleSetId(ruleSetId)) return reply(404, { ok: false, code: "BAGRUT_RULESET_NOT_FOUND", error: MESSAGES.BAGRUT_RULESET_NOT_FOUND });
    // BGR37: on a two-person layer «activate» is a REQUEST (recorded as one); the change is made by another coordinator's «approve».
    const twoPerson = twoPersonActivation(scope.cohort);
    const refused = await recorded(action === "activate" && twoPerson ? { ruleSetId, request: true } : { ruleSetId });
    if (refused) return refused;
    if (action === "draft-save") {
      const { doc, unconfirmed } = await R.saveDraft(container, cohortId, ruleSetId, { rules: body.rules, expectedRev: body.expectedRev, nowMs });
      return reply(200, { ok: true, ruleSet: R.summary(doc), unconfirmed });
    }
    if (action === "publish") {
      const doc = await R.publishDraft(container, cohortId, ruleSetId, { expectedRev: body.expectedRev, actor, nowMs });
      return reply(200, { ok: true, ruleSet: R.summary(doc) });
    }
    if (action === "approve") {
      const settings = await R.approveActivation(container, cohortId, ruleSetId, { expectedRev: body.expectedRev, actor, nowMs });
      return reply(200, { ok: true, settings: publicSettings(settings) });
    }
    if (twoPerson) {
      const settings = await R.requestActivation(container, cohortId, ruleSetId, { expectedRev: body.expectedRev, actor, nowMs });
      return reply(202, { ok: true, requested: true, settings: publicSettings(settings), pending: pendingView(settings, actor, nowMs) });
    }
    const settings = await R.activateRuleSet(container, cohortId, ruleSetId, { expectedRev: body.expectedRev, nowMs });
    return reply(200, { ok: true, settings: publicSettings(settings) });
  } catch (e) {
    if (notApplied) { try { await notApplied(String((e && e.code) || "error")); } catch { /* best effort */ } }
    if (e instanceof R.RulesError) return reply(e.status, { ok: false, code: e.code, error: MESSAGES[e.code] || "تعذّر تنفيذ الطلب.", ...(e.extra && e.extra.problems ? { problems: e.extra.problems } : {}), ...(e.extra && Number.isInteger(e.extra.rev) ? { rev: e.extra.rev } : {}) });
    obs?.logError?.("bagrut.rules.error", e, { action });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutRules", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-rules/{action?}", handler: withObservability("bagrut-rules", handler) });
module.exports = { handler };

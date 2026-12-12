const crypto = require("crypto");
const storage = require("../platform-storage");
const { BAGRUT_PREFIX, isCohortId } = require("./cohorts");
const engine = require("../shared-finalization/bagrut/engine/index.js");
const { SEED_RULE_SET } = require("../shared-finalization/bagrut/seedRuleSet.js");

// BGR3 — «بجروتي+»: a cohort's RULE SETS, the one it uses, and its exam sessions (docs/enterprise-bagrut-bgr-plan.md §4.5, §17).
//
//   platform/bagrut/data/<cohortId>/rulesets/<rs_16hex>.json
//     { schemaVersion: 1, ruleSetId, state: "draft" | "published", rev, rules: <RuleSet>, basedOn, createdAt, createdBy,
//       updatedAt, publishedAt, publishedBy }
//     A DRAFT is edited with compare-and-set. PUBLISHING freezes it: a published rule set is never written again, so a result
//     computed with it never moves. Changing the rules of a cohort is a NEW rule set that the cohort then activates.
//   platform/bagrut/data/<cohortId>/settings.json
//     { schemaVersion: 1, cohortId, rev, ruleSetId: <the ACTIVE published rule set> | null, sessions: [{ sessionId, label,
//       exams: [{ questionnaire, date }] }], updatedAt }
//     The coordinator's document (the cohort document itself is the owner's, and is what the scope is read from).
//     BGR37: `pending?: { ruleSetId, requestedBy, requestedAt, expiresAt }` — on a layer where the owner turned on TWO-PERSON
//     activation (cohort `twoPersonActivation: true`), «activate» only stores this request; ANOTHER coordinator approves it (with a
//     fresh second factor) before it expires (72 h), and only then is `ruleSetId` changed. The one who asked never approves.
//
// Rules are validated by the ENGINE (shared-finalization/bagrut): a rule set with an «error» problem is never stored, and one with an
// «unconfirmed» problem (units the coordinator has not stated) can be drafted but not published. Nothing here computes a grade.

const DATA_PREFIX = BAGRUT_PREFIX + "data/";
const RULESET_ID_RE = /^rs_[a-f0-9]{16}$/;
const SESSION_ID_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RULESET_BYTES = 200 * 1024, MAX_SESSIONS = 24, MAX_EXAMS = 80, MAX_LABEL = 80;
const PENDING_MS = 72 * 60 * 60 * 1000;   // BGR37: a request to activate expires after 72 hours
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

class RulesError extends Error {
  constructor(status, code, extra = {}) { super(code); this.name = "RulesError"; this.status = status; this.code = code; this.extra = extra; }
}

const dataPrefix = cohortId => { if (!isCohortId(cohortId)) throw new Error("Invalid cohort id."); return DATA_PREFIX + cohortId + "/"; };
const settingsName = cohortId => dataPrefix(cohortId) + "settings.json";
const isRuleSetId = id => typeof id === "string" && RULESET_ID_RE.test(id);
const ruleSetName = (cohortId, id) => { if (!isRuleSetId(id)) throw new Error("Invalid rule set id."); return dataPrefix(cohortId) + "rulesets/" + id + ".json"; };
const newRuleSetId = () => "rs_" + crypto.randomBytes(8).toString("hex");
const emptySettings = cohortId => ({ schemaVersion: 1, cohortId, rev: 0, ruleSetId: null, sessions: [] });

function validSettings(doc, cohortId) {
  return Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.cohortId === cohortId && Number.isInteger(doc.rev) && doc.rev >= 0
    && (doc.ruleSetId === null || isRuleSetId(doc.ruleSetId)) && Array.isArray(doc.sessions) && (doc.pending === undefined || validPending(doc.pending)));
}
/** BGR37: a stored request this code cannot read makes the settings unreadable (503) — never «no request» and never «approved». */
function validPending(p) {
  return Boolean(p && typeof p === "object" && isRuleSetId(p.ruleSetId) && typeof p.requestedBy === "string" && p.requestedBy.length > 0
    && ISO_RE.test(String(p.requestedAt)) && ISO_RE.test(String(p.expiresAt)) && Date.parse(p.expiresAt) > Date.parse(p.requestedAt));
}
/** Whether the stored request is still open at `nowMs` (an expired one is shown as expired and approves nothing). */
const pendingOpen = (p, nowMs) => Boolean(p) && nowMs < Date.parse(p.expiresAt);
function validRuleSetDoc(doc, id) {
  return Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.ruleSetId === id && (doc.state === "draft" || doc.state === "published")
    && Number.isInteger(doc.rev) && doc.rev >= 0 && doc.rules && typeof doc.rules === "object");
}

/** The cohort's settings (the empty ones while none were ever saved). A stored document this code cannot read is an error, never «empty». */
async function readSettings(container, cohortId, deps = {}) {
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, settingsName(cohortId));
  if (doc === null || doc === undefined) return emptySettings(cohortId);
  if (!validSettings(doc, cohortId)) throw new RulesError(503, "BAGRUT_SETTINGS_UNREADABLE");
  return doc;
}
async function readRuleSetDoc(container, cohortId, id, deps = {}) {
  if (!isRuleSetId(id)) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, ruleSetName(cohortId, id));
  return validRuleSetDoc(doc, id) ? doc : null;
}

// A published rule set never changes, so its compiled form is kept by (cohort, id) for the life of the process.
const compiledCache = new Map();
const resetRulesCache = () => compiledCache.clear();

/**
 * The cohort's ACTIVE rules, compiled by the engine → { ruleSetId, compiled } or null while the cohort has none.
 * An active rule set that is missing, not published or no longer compiles is an error (fail closed): nothing is computed from it.
 */
async function activeRules(container, cohortId, deps = {}) {
  const settings = await readSettings(container, cohortId, deps);
  if (!settings.ruleSetId) return null;
  const key = cohortId + "/" + settings.ruleSetId;
  if (compiledCache.has(key)) return { ruleSetId: settings.ruleSetId, compiled: compiledCache.get(key) };
  const doc = await readRuleSetDoc(container, cohortId, settings.ruleSetId, deps);
  if (!doc || doc.state !== "published") throw new RulesError(503, "BAGRUT_RULES_UNREADABLE");
  let compiled;
  try { compiled = engine.compileRuleSet(doc.rules); } catch { throw new RulesError(503, "BAGRUT_RULES_UNREADABLE"); }
  if (compiledCache.size > 50) compiledCache.clear();
  compiledCache.set(key, compiled);
  return { ruleSetId: settings.ruleSetId, compiled };
}

const summary = doc => ({ ruleSetId: doc.ruleSetId, label: String(doc.rules.label || ""), state: doc.state, rev: doc.rev, basedOn: doc.basedOn || null, updatedAt: doc.updatedAt || "", publishedAt: doc.publishedAt || "" });

async function listRuleSets(container, cohortId) {
  const docs = await storage.listJson(container, dataPrefix(cohortId) + "rulesets/");
  return docs.filter(d => d && validRuleSetDoc(d, d.ruleSetId)).map(summary).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)) || a.ruleSetId.localeCompare(b.ruleSetId));
}

/** The engine's verdict on rules a client sent: { errors, unconfirmed }. The rule set's own id is set by the server. */
function checkRules(rules, ruleSetId) {
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) throw new RulesError(400, "BAGRUT_RULES_INVALID", { problems: [{ severity: "error", code: "RULESET_NOT_AN_OBJECT", path: "" }] });
  const candidate = { ...rules, ruleSetId };
  if (Buffer.byteLength(JSON.stringify(candidate)) > MAX_RULESET_BYTES) throw new RulesError(413, "BAGRUT_RULES_TOO_LARGE");
  const problems = engine.validateRuleSet(candidate);
  return { rules: candidate, errors: problems.filter(p => p.severity === "error"), unconfirmed: problems.filter(p => p.severity === "unconfirmed") };
}

/** A new DRAFT: a copy of the seed (the weights of the owner's brief), or of one of the cohort's own rule sets. */
async function createDraft(container, cohortId, { fromRuleSetId = null, actor, nowMs }) {
  const iso = new Date(nowMs).toISOString();
  let rules = SEED_RULE_SET, basedOn = "seed";
  if (fromRuleSetId !== null) {
    const source = await readRuleSetDoc(container, cohortId, fromRuleSetId);
    if (!source) throw new RulesError(404, "BAGRUT_RULESET_NOT_FOUND");
    rules = source.rules; basedOn = source.ruleSetId;
  }
  const ruleSetId = newRuleSetId();
  const checked = checkRules(JSON.parse(JSON.stringify(rules)), ruleSetId);
  if (checked.errors.length) throw new RulesError(400, "BAGRUT_RULES_INVALID", { problems: checked.errors });
  const doc = { schemaVersion: 1, ruleSetId, state: "draft", rev: 1, rules: checked.rules, basedOn, createdAt: iso, createdBy: actor, updatedAt: iso, publishedAt: "", publishedBy: "" };
  await storage.uploadJsonConditional(container, ruleSetName(cohortId, ruleSetId), doc, null);
  return { doc, unconfirmed: checked.unconfirmed };
}

/** Compare-and-set over a rule set document that must still be a DRAFT at `expectedRev`. */
async function mutateDraft(container, cohortId, ruleSetId, expectedRev, mutate) {
  const name = ruleSetName(cohortId, ruleSetId);
  const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);
  if (!validRuleSetDoc(value, ruleSetId)) throw new RulesError(404, "BAGRUT_RULESET_NOT_FOUND");
  if (value.state !== "draft") throw new RulesError(409, "BAGRUT_RULESET_PUBLISHED");
  if (value.rev !== expectedRev) throw new RulesError(409, "BAGRUT_STALE", { rev: value.rev });
  const next = mutate(value);
  try { await storage.uploadJsonConditional(container, name, next, etag); } catch (e) {
    if (storage.isConcurrencyConflict(e)) throw new RulesError(409, "BAGRUT_STALE");
    throw e;
  }
  return next;
}

async function saveDraft(container, cohortId, ruleSetId, { rules, expectedRev, nowMs }) {
  const checked = checkRules(rules, ruleSetId);
  if (checked.errors.length) throw new RulesError(400, "BAGRUT_RULES_INVALID", { problems: checked.errors });
  const doc = await mutateDraft(container, cohortId, ruleSetId, expectedRev, current => ({ ...current, rules: checked.rules, rev: current.rev + 1, updatedAt: new Date(nowMs).toISOString() }));
  return { doc, unconfirmed: checked.unconfirmed };
}

/** Freezes a draft. Refused while anything is still «unconfirmed»: a published rule set states every fact results depend on. */
async function publishDraft(container, cohortId, ruleSetId, { expectedRev, actor, nowMs }) {
  const iso = new Date(nowMs).toISOString();
  return mutateDraft(container, cohortId, ruleSetId, expectedRev, current => {
    const checked = checkRules(current.rules, ruleSetId);
    if (checked.errors.length) throw new RulesError(400, "BAGRUT_RULES_INVALID", { problems: checked.errors });
    if (checked.unconfirmed.length) throw new RulesError(409, "BAGRUT_RULES_UNCONFIRMED", { problems: checked.unconfirmed });
    return { ...current, state: "published", rev: current.rev + 1, updatedAt: iso, publishedAt: iso, publishedBy: actor };
  });
}

function mutateSettings(container, cohortId, expectedRev, mutate) {
  return storage.mutateJsonWithRetry(container, settingsName(cohortId), current => {
    const base = current === null || current === undefined ? emptySettings(cohortId) : current;
    if (!validSettings(base, cohortId)) throw new RulesError(503, "BAGRUT_SETTINGS_UNREADABLE");
    if (base.rev !== expectedRev) throw new RulesError(409, "BAGRUT_STALE", { rev: base.rev });
    return mutate(base);
  });
}

const withoutPending = s => { const rest = { ...s }; delete rest.pending; return rest; };
async function readPublished(container, cohortId, ruleSetId) {
  const doc = await readRuleSetDoc(container, cohortId, ruleSetId);
  if (!doc) throw new RulesError(404, "BAGRUT_RULESET_NOT_FOUND");
  if (doc.state !== "published") throw new RulesError(409, "BAGRUT_RULESET_NOT_PUBLISHED");
  return doc;
}

/** The cohort starts to use a PUBLISHED rule set (every result of the cohort is computed with it from the next request). A request
 *  that was waiting (BGR37) is dropped: the layer's rules were just decided. */
async function activateRuleSet(container, cohortId, ruleSetId, { expectedRev, nowMs }) {
  await readPublished(container, cohortId, ruleSetId);
  return mutateSettings(container, cohortId, expectedRev, s => ({ ...withoutPending(s), ruleSetId, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() }));
}

/** BGR37 — two-person activation, step 1: the request is stored; nothing the layer computes changes. One open request at a time. */
async function requestActivation(container, cohortId, ruleSetId, { expectedRev, actor, nowMs }) {
  await readPublished(container, cohortId, ruleSetId);
  return mutateSettings(container, cohortId, expectedRev, s => {
    if (pendingOpen(s.pending, nowMs)) throw new RulesError(409, "BAGRUT_ACTIVATION_PENDING", { rev: s.rev });
    const iso = new Date(nowMs).toISOString();
    return { ...s, pending: { ruleSetId, requestedBy: actor, requestedAt: iso, expiresAt: new Date(nowMs + PENDING_MS).toISOString() }, rev: s.rev + 1, updatedAt: iso };
  });
}

/** BGR37 — step 2: ANOTHER coordinator approves the open request for THIS rule set; only then does the layer use it. Checked inside
 *  the compare-and-set, so a request cancelled, replaced or expired meanwhile approves nothing. */
async function approveActivation(container, cohortId, ruleSetId, { expectedRev, actor, nowMs }) {
  await readPublished(container, cohortId, ruleSetId);
  return mutateSettings(container, cohortId, expectedRev, s => {
    const p = s.pending;
    if (!p || p.ruleSetId !== ruleSetId) throw new RulesError(409, "BAGRUT_NO_PENDING", { rev: s.rev });
    if (!pendingOpen(p, nowMs)) throw new RulesError(409, "BAGRUT_PENDING_EXPIRED", { rev: s.rev });
    if (p.requestedBy === actor) throw new RulesError(403, "BAGRUT_SELF_APPROVAL");
    return { ...withoutPending(s), ruleSetId, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() };
  });
}

/** BGR37 — the request is withdrawn (by its author) or declined (by another coordinator), open or expired. */
async function cancelActivation(container, cohortId, { expectedRev, nowMs }) {
  return mutateSettings(container, cohortId, expectedRev, s => {
    if (!s.pending) throw new RulesError(409, "BAGRUT_NO_PENDING", { rev: s.rev });
    return { ...withoutPending(s), rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() };
  });
}

/** Exam sessions and dates. A date is a calendar day; an exam names a questionnaire of the ACTIVE rule set when there is one. */
function normalizeSessions(input, compiled) {
  if (!Array.isArray(input) || input.length > MAX_SESSIONS) throw new RulesError(400, "BAGRUT_SESSIONS_INVALID");
  const seen = new Set();
  return input.map(s => {
    const sessionId = s && typeof s.sessionId === "string" ? s.sessionId : "";
    const label = s && typeof s.label === "string" ? s.label.trim().slice(0, MAX_LABEL) : "";
    if (!SESSION_ID_RE.test(sessionId) || seen.has(sessionId) || !label || !Array.isArray(s.exams) || s.exams.length > MAX_EXAMS) throw new RulesError(400, "BAGRUT_SESSIONS_INVALID");
    seen.add(sessionId);
    const exams = s.exams.map(e => {
      const questionnaire = e && typeof e.questionnaire === "string" ? e.questionnaire : "", date = e && typeof e.date === "string" ? e.date : "";
      if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z")) || !questionnaire || (compiled && !compiled.questionnaire.has(questionnaire))) throw new RulesError(400, "BAGRUT_SESSIONS_INVALID");
      return { questionnaire, date };
    });
    return { sessionId, label, exams };
  });
}
async function saveSessions(container, cohortId, { sessions, expectedRev, nowMs }, deps = {}) {
  const active = await activeRules(container, cohortId, deps);
  const normalized = normalizeSessions(sessions, active ? active.compiled : null);
  return mutateSettings(container, cohortId, expectedRev, s => ({ ...s, sessions: normalized, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() }));
}

module.exports = {
  DATA_PREFIX, RulesError, dataPrefix, settingsName, ruleSetName, isRuleSetId, readSettings, readRuleSetDoc, activeRules, listRuleSets, createDraft,
  saveDraft, publishDraft, activateRuleSet, requestActivation, approveActivation, cancelActivation, pendingOpen, PENDING_MS, saveSessions, resetRulesCache, summary
};

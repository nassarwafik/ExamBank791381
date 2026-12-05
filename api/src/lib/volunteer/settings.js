const crypto = require("crypto");
const storage = require("../platform-storage");
const { cleanText } = require("../roster-input");
const { centerDataPrefix } = require("./centers");

// TV2 — «تطوعي+»: the center's SETTINGS (docs/enterprise-volunteer-tv-plan.md §5.4; ADR 0007 of the standalone app).
//
//   platform/volunteer/data/<centerId>/settings.json
//   { schemaVersion: 1, allowProvisional: false,                        // ق13: strict by default; the officer turns it on, audited
//     requirements: [{ requirementId, appliesTo: "place" | "application", title, active, createdAt, createdBy }],
//     policy: { publishedId: null | "hp_…", version: 0, draft: null | { rev, ... }, history: [{ policyId, version, publishedAt }] },
//     forms:  { <kind>: { publishedId: null | "vf_…", version: 0, draft: null | { rev, ... }, history: [...] } },
//     updatedAt }
//   The hour policy and each evaluation form: the DRAFT lives here (edited with a revision number), and each PUBLISHED version is a
//   create-only document that never changes (lib/volunteer/policy.js, forms.js). The pointer here decides which version is in force.
// Written only through mutateSettings (a conditional write): two officers' changes never overwrite each other.

const MAX_REQUIREMENTS = 30, MAX_REQUIREMENT_TITLE = 160;
const REQUIREMENT_ID_RE = /^vr_[a-f0-9]{12}$/;
const settingsDocName = centerId => centerDataPrefix(centerId) + "settings.json";
const emptyVersioned = () => ({ publishedId: null, version: 0, draft: null, history: [] });
const emptySettings = () => ({ schemaVersion: 1, allowProvisional: false, requirements: [], policy: emptyVersioned(), forms: {}, updatedAt: "" });

function validSettings(doc) {
  return Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && typeof doc.allowProvisional === "boolean" && Array.isArray(doc.requirements)
    && doc.policy && typeof doc.policy === "object" && Number.isInteger(doc.policy.version) && doc.forms && typeof doc.forms === "object");
}

/** The settings; a center without a settings document has the defaults. A document that cannot be understood is a 503 (thrown). */
async function readSettings(container, centerId, deps = {}) {
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, settingsDocName(centerId));
  if (doc === null || doc === undefined) return emptySettings();
  if (!validSettings(doc)) { const e = new Error("VOLUNTEER_SETTINGS_UNREADABLE"); e.code = "VOLUNTEER_SETTINGS_UNREADABLE"; throw e; }
  return doc;
}

function mutateSettings(container, centerId, mutate) {
  return storage.mutateJsonWithRetry(container, settingsDocName(centerId), current => {
    if (current !== null && current !== undefined && !validSettings(current)) { const e = new Error("VOLUNTEER_SETTINGS_UNREADABLE"); e.code = "VOLUNTEER_SETTINGS_UNREADABLE"; throw e; }
    return mutate(current || emptySettings());
  });
}

const newRequirementId = () => "vr_" + crypto.randomBytes(6).toString("hex");
const isRequirementId = id => typeof id === "string" && REQUIREMENT_ID_RE.test(id);
const normalizeRequirementTitle = v => cleanText(v).slice(0, MAX_REQUIREMENT_TITLE);
/** The active requirements of one kind ("place" | "application"). */
const activeRequirements = (settings, appliesTo) => settings.requirements.filter(r => r && r.active && r.appliesTo === appliesTo);
/** The active requirements a record's checks do not cover yet (a check counts while it is not revoked). */
function missingRequirements(settings, appliesTo, checks) {
  const done = new Set((Array.isArray(checks) ? checks : []).filter(c => c && !c.revokedAt).map(c => c.requirementId));
  return activeRequirements(settings, appliesTo).filter(r => !done.has(r.requirementId)).map(r => r.requirementId);
}

module.exports = { MAX_REQUIREMENTS, settingsDocName, emptySettings, emptyVersioned, validSettings, readSettings, mutateSettings, newRequirementId, isRequirementId, normalizeRequirementTitle, activeRequirements, missingRequirements };

"use strict";
// H7-3a (docs/enterprise-assistant-route-h73.md §3) — the SCHOOL'S CONSENT to the student assistant, owner decision H7-ق5: no trial on
// real students before the school's consent is recorded, with the parents informed. The owner records it, per school, from the Owner
// Console (owner-schools.js, action "assistant-consent": an owner session, a recent second-factor check, and a strict owner-audit record
// written BEFORE the change). Nothing else writes it.
//
//   platform/assistant/school-consent/<sch_16hex>.json
//   { schemaVersion: 1, schoolId, state: "granted" | "withdrawn", parentsInformed: boolean, recordedAt, recordedBy }
//
// A consent COUNTS only when the document is exactly that shape for that school, its state is "granted" AND parentsInformed is true.
// Absent → no consent. A document that exists but is not that shape → "invalid", which is no consent either (fail closed). A storage
// error is thrown to the caller, which answers 503 and never opens anything. The document holds no name, no note and no free text: the
// owner audit keeps who recorded what and when (400 days, never deleted — D17).
//
// WHICH school is a class's: the school key stamped on the class at its creation (`classroom.schoolId`, SK1, lib/school-stamp.js), and
// only while that school exists. Never a school derived from a name, from the teacher's current account or from the request: a class
// without a stamp (every class created before SK1, or by a teacher without a school) has no school, so no consent applies to it until
// the owner's own ledgered decision gives it one (AGENTS.md §10: legacy data is never assigned arbitrarily).
const storage = require("../platform-storage");
const { isSchoolId, readSchool } = require("../schools");

const CONSENT_PREFIX = "platform/assistant/school-consent/";
const STATES = Object.freeze(["granted", "withdrawn"]);
/** The reasons a class has no consent (the class access gate reports them under ASSISTANT_CONSENT_MISSING). */
const CONSENT_MISSING_REASONS = Object.freeze(["NO_SCHOOL", "SCHOOL_UNKNOWN", "CONSENT_ABSENT", "CONSENT_WITHDRAWN", "CONSENT_INVALID"]);

const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);
const consentDocName = schoolId => {
  if (!isSchoolId(schoolId)) throw new Error("Invalid school id.");
  return CONSENT_PREFIX + schoolId + ".json";
};

/** The stored consent read strictly: { state: "granted" | "withdrawn" | "absent" | "invalid", parentsInformed, recordedAt }. */
function readConsentDocument(doc, schoolId) {
  if (doc === null || doc === undefined) return { state: "absent", parentsInformed: false, recordedAt: "" };
  if (!isDoc(doc) || doc.schemaVersion !== 1 || doc.schoolId !== schoolId || !STATES.includes(doc.state) || typeof doc.parentsInformed !== "boolean") {
    return { state: "invalid", parentsInformed: false, recordedAt: "" };
  }
  if (doc.state === "granted" && doc.parentsInformed !== true) return { state: "invalid", parentsInformed: false, recordedAt: "" };
  return { state: doc.state, parentsInformed: doc.parentsInformed, recordedAt: typeof doc.recordedAt === "string" ? doc.recordedAt : "" };
}

/** The consent of one school. Throws on a storage error (the caller fails closed); an invalid school id reads as absent. */
async function readSchoolConsent(container, schoolId, deps = {}) {
  if (!isSchoolId(schoolId)) return { state: "absent", parentsInformed: false, recordedAt: "" };
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, consentDocName(schoolId));
  return readConsentDocument(doc, schoolId);
}

/**
 * Every stored consent, for the owner's list (display only — the governing read is readSchoolConsent). Keyed by the FILE name: a
 * document whose content names another school reads "invalid" for the school of its file, never shown on another card. A document
 * that does not parse marks only its own school "damaged" (H7-3b N1: the owner's action cannot replace it — readSchoolConsent throws
 * before any write, so the owner route answers 503 — and the card says it needs the operator's repair), so one damaged record never
 * hides the other schools. A storage error of the listing or of a download is thrown (the caller answers 503).
 */
async function listSchoolConsents(container, deps = {}) {
  const names = await (deps.listBlobNames || storage.listBlobNames)(container, CONSENT_PREFIX);
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const ids = names.filter(n => n.startsWith(CONSENT_PREFIX) && n.endsWith(".json")).map(n => n.slice(CONSENT_PREFIX.length, -".json".length)).filter(isSchoolId);
  const docs = await (deps.mapConcurrent || storage.mapConcurrent)(ids, storage.getReadConcurrency(), async schoolId => {
    try { return { doc: await dl(container, consentDocName(schoolId)) }; }
    catch (e) { if (e instanceof SyntaxError) return { unparsable: true }; throw e; }
  });
  const out = new Map();
  ids.forEach((schoolId, i) => {
    const r = docs[i];
    const consent = !r ? { state: "invalid", parentsInformed: false, recordedAt: "" }
      : r.unparsable ? { state: "damaged", parentsInformed: false, recordedAt: "" } : readConsentDocument(r.doc, schoolId);
    if (consent.state !== "absent") out.set(schoolId, consent);
  });
  return out;
}

/**
 * Records the owner's decision for one school (the caller — the owner route — has checked the owner session and the step-up, and
 * records the change in the owner audit first). `granted` true requires `parentsInformed` true; anything else throws.
 */
async function writeSchoolConsent(container, schoolId, { granted, parentsInformed, actor, nowMs = Date.now() }, deps = {}) {
  if (!isSchoolId(schoolId)) throw new Error("Invalid school id.");
  if (typeof granted !== "boolean") throw new Error("granted must be a boolean.");
  if (granted && parentsInformed !== true) throw new Error("A consent needs the parents informed.");
  const doc = { schemaVersion: 1, schoolId, state: granted ? "granted" : "withdrawn", parentsInformed: parentsInformed === true, recordedAt: new Date(nowMs).toISOString(), recordedBy: String(actor || "") };
  await (deps.mutateJsonWithRetry || storage.mutateJsonWithRetry)(container, consentDocName(schoolId), () => doc);
  return doc;
}

/**
 * The consent that applies to a CLASS: null when the class's stamped school exists and has a counting consent, else one of
 * CONSENT_MISSING_REASONS. Throws on a storage error (the caller answers 503).
 */
async function classConsentGap(container, classroom, deps = {}) {
  const schoolId = isDoc(classroom) ? classroom.schoolId : undefined;
  if (!isSchoolId(schoolId)) return "NO_SCHOOL";
  if (!(await readSchool(container, schoolId, deps))) return "SCHOOL_UNKNOWN";
  const consent = await readSchoolConsent(container, schoolId, deps);
  if (consent.state === "granted") return null;
  if (consent.state === "withdrawn") return "CONSENT_WITHDRAWN";
  if (consent.state === "invalid") return "CONSENT_INVALID";
  return "CONSENT_ABSENT";
}

module.exports = {
  CONSENT_PREFIX, STATES, CONSENT_MISSING_REASONS, consentDocName, readConsentDocument, readSchoolConsent, listSchoolConsents,
  writeSchoolConsent, classConsentGap
};

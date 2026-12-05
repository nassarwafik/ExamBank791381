const crypto = require("crypto");
const storage = require("../platform-storage");
const { cleanText, isSafeId } = require("../roster-input");
const { centerDataPrefix, validDate } = require("./centers");
const { categoryOf, PROJECT_CODE } = require("./policy");
const { TIME_RE, minutesOf, todayLocal } = require("./time");

// TV3/TV5 — «تطوعي+»: the STUDENT'S LEDGER (docs/enterprise-volunteer-tv-plan.md §5.4, §5.5; ADRs 0007, 0008 of the standalone app).
//
//   platform/volunteer/data/<centerId>/students/<userId>.json
//   { schemaVersion: 1, centerId, userId, rev,
//     applications: [{ applicationId, placeId, yearLabel, status, note, checks, events, createdAt, decidedAt?, decidedBy? }],
//     placements:   [{ placementId, placeId, applicationId, kind: "Official" | "Provisional", status: "Active" | "Ended", startedOn, endedOn?,
//                      endReason?, createdAt, createdBy }],
//     sessions:     [session], evaluations: [evaluation], reflections: [reflection], idem: [{ key, sessionId }] }
//
// WHY ONE DOCUMENT: the standalone app enforced its gates with SQL triggers. Here every change to a student's volunteering reads this
// document, applies ONE pure transition below (which checks overlap, duplicates, status, revision, dates), and writes it back with the
// ETag it read. A concurrent second writer fails its condition and retries against the new state (lib/platform-storage
// mutateJsonWithRetry), so two overlapping sessions, two decisions or a change after attestation can never both land.
//
// The paths (unchanged from the standalone app):
//   application  Submitted → Approved | Rejected | NeedsInformation | Withdrawn;  NeedsInformation → Submitted | Withdrawn
//                a decided application never changes.
//   session      Draft → Submitted → SupervisorAttested → (SchoolUnderReview) → Verified | Rejected | NeedsCorrection | Cancelled
//                NeedsCorrection → (edit: a new revision) → Submitted. Verified, Rejected and Cancelled are final.
//                An attestation belongs to ONE revision: a corrected session needs a new one; the old one stays visible.
//                ONLY Verified counts (lib/volunteer/hours.js).

const MAX_SESSIONS = 400, MAX_APPLICATIONS = 60, MAX_EVENTS = 40, MAX_DESCRIPTION = 500, MAX_NOTE = 300, MAX_SESSION_MINUTES = 12 * 60;
const SESSION_STATUSES = Object.freeze(["Draft", "Submitted", "SupervisorAttested", "SchoolUnderReview", "Verified", "Rejected", "NeedsCorrection", "Cancelled"]);
const LIVE = s => s.status !== "Cancelled" && s.status !== "Rejected";
const OPEN_APPLICATION = a => a.status === "Submitted" || a.status === "NeedsInformation";
const SESSION_ID_RE = /^vs_[a-f0-9]{12}$/, APPLICATION_ID_RE = /^va_[a-f0-9]{12}$/, PLACEMENT_ID_RE = /^vl_[a-f0-9]{12}$/;
const id = prefix => prefix + crypto.randomBytes(6).toString("hex");

class LedgerRefused extends Error { constructor(code, status = 409, extra = {}) { super(code); this.code = code; this.status = status; Object.assign(this, extra); } }
const refuse = (code, status, extra) => { throw new LedgerRefused(code, status, extra); };

const ledgerDocName = (centerId, userId) => { if (!isSafeId(userId)) throw new Error("Invalid student id."); return centerDataPrefix(centerId) + "students/" + userId + ".json"; };
const emptyLedger = (centerId, userId) => ({ schemaVersion: 1, centerId, userId, rev: 0, applications: [], placements: [], sessions: [], evaluations: [], reflections: [], idem: [] });
function validLedger(doc, centerId, userId) {
  return Boolean(doc && doc.schemaVersion === 1 && doc.centerId === centerId && doc.userId === userId && Number.isInteger(doc.rev)
    && ["applications", "placements", "sessions", "evaluations", "reflections", "idem"].every(k => Array.isArray(doc[k])));
}

/** The ledger (an empty one for a student with no record yet). A document that cannot be understood is a 503 (thrown), never empty. */
async function readLedger(container, centerId, userId, deps = {}) {
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, ledgerDocName(centerId, userId));
  if (doc === null || doc === undefined) return emptyLedger(centerId, userId);
  if (!validLedger(doc, centerId, userId)) { const e = new Error("VOLUNTEER_LEDGER_UNREADABLE"); e.code = "VOLUNTEER_LEDGER_UNREADABLE"; throw e; }
  return doc;
}

/** Applies `transition(ledger) → { ledger, result }` in ONE conditional write. → result. A LedgerRefused is thrown unchanged. */
async function mutateLedger(container, centerId, userId, transition) {
  let result;
  await storage.mutateJsonWithRetry(container, ledgerDocName(centerId, userId), current => {
    if (current !== null && current !== undefined && !validLedger(current, centerId, userId)) { const e = new Error("VOLUNTEER_LEDGER_UNREADABLE"); e.code = "VOLUNTEER_LEDGER_UNREADABLE"; throw e; }
    const base = current || emptyLedger(centerId, userId);
    const out = transition(base);
    result = out.result;
    return { ...out.ledger, rev: base.rev + 1, updatedAt: out.at || base.updatedAt || "" };
  });
  return result;
}

const replaceIn = (list, key, value, next) => list.map(x => (x[key] === value ? next : x));
const pushEvent = (events, ev) => [...(events || []), ev].slice(-MAX_EVENTS);

// ── applications and placements (TV3) ────────────────────────────────────────────────────────────────────────────────────────────

const activePlacementAt = (ledger, placeId) => ledger.placements.find(p => p.placeId === placeId && p.status === "Active") || null;
const activePlacements = ledger => ledger.placements.filter(p => p.status === "Active");

/** The student applies for a place the route has already checked is open to them. */
function applyFor(ledger, { placeId, yearLabel, note, at, by }) {
  if (ledger.applications.some(a => a.placeId === placeId && OPEN_APPLICATION(a))) refuse("VOLUNTEER_APPLICATION_OPEN");
  if (activePlacementAt(ledger, placeId)) refuse("VOLUNTEER_ALREADY_PLACED");
  if (ledger.applications.filter(OPEN_APPLICATION).length >= 5) refuse("VOLUNTEER_TOO_MANY_APPLICATIONS");
  if (ledger.applications.length >= MAX_APPLICATIONS) refuse("VOLUNTEER_TOO_MANY_APPLICATIONS");
  const application = { applicationId: id("va_"), placeId, yearLabel, status: "Submitted", note: cleanText(note).slice(0, MAX_NOTE), checks: [], events: [{ at, by, to: "Submitted" }], createdAt: at };
  return { ledger: { ...ledger, applications: [...ledger.applications, application] }, result: application, at };
}

function findApplication(ledger, applicationId) {
  const a = APPLICATION_ID_RE.test(String(applicationId)) ? ledger.applications.find(x => x.applicationId === applicationId) : null;
  return a || refuse("VOLUNTEER_APPLICATION_NOT_FOUND", 404);
}

/** The student withdraws an open application, or answers a request for information (NeedsInformation → Submitted). */
function studentApplicationStep(ledger, { applicationId, step, note, at, by }) {
  const a = findApplication(ledger, applicationId);
  if (!OPEN_APPLICATION(a)) refuse("VOLUNTEER_APPLICATION_DECIDED");
  let next;
  if (step === "withdraw") next = { ...a, status: "Withdrawn", events: pushEvent(a.events, { at, by, from: a.status, to: "Withdrawn" }) };
  else if (step === "respond" && a.status === "NeedsInformation") next = { ...a, status: "Submitted", note: cleanText(note).slice(0, MAX_NOTE) || a.note, events: pushEvent(a.events, { at, by, from: a.status, to: "Submitted" }) };
  else refuse("VOLUNTEER_APPLICATION_STEP", 400);
  return { ledger: { ...ledger, applications: replaceIn(ledger.applications, "applicationId", applicationId, next) }, result: next, at };
}

/**
 * The officer decides an open application. "approve" needs `placement` = { kind, startedOn } (the route reserved the seat and chose the
 * kind from the place's status and the policy) and no missing application requirement; "reject" and "request-info" need a note.
 */
function decideApplication(ledger, { applicationId, decision, note, placement, missing = [], at, by }) {
  const a = findApplication(ledger, applicationId);
  if (!OPEN_APPLICATION(a)) refuse("VOLUNTEER_APPLICATION_DECIDED");
  if (a.status === "NeedsInformation" && decision === "request-info") refuse("VOLUNTEER_APPLICATION_STEP", 400);
  const cleanNote = cleanText(note).slice(0, MAX_NOTE);
  if ((decision === "reject" || decision === "request-info") && !cleanNote) refuse("VOLUNTEER_NOTE_REQUIRED", 400);
  if (decision === "approve") {
    if (missing.length) refuse("VOLUNTEER_REQUIREMENTS_MISSING", 409, { missing });
    if (!placement || !["Official", "Provisional"].includes(placement.kind)) refuse("VOLUNTEER_PLACE_NOT_APPROVED");
    if (activePlacementAt(ledger, a.placeId)) refuse("VOLUNTEER_ALREADY_PLACED");
    const placementDoc = { placementId: id("vl_"), placeId: a.placeId, applicationId, kind: placement.kind, status: "Active", startedOn: placement.startedOn, createdAt: at, createdBy: by };
    const next = { ...a, status: "Approved", decidedAt: at, decidedBy: by, decisionNote: cleanNote, events: pushEvent(a.events, { at, by, from: a.status, to: "Approved" }) };
    return { ledger: { ...ledger, applications: replaceIn(ledger.applications, "applicationId", applicationId, next), placements: [...ledger.placements, placementDoc] }, result: { application: next, placement: placementDoc }, at };
  }
  const to = decision === "reject" ? "Rejected" : decision === "request-info" ? "NeedsInformation" : refuse("VOLUNTEER_DECISION_INVALID", 400);
  const next = { ...a, status: to, ...(to === "Rejected" ? { decidedAt: at, decidedBy: by } : {}), decisionNote: cleanNote, events: pushEvent(a.events, { at, by, from: a.status, to, note: cleanNote }) };
  return { ledger: { ...ledger, applications: replaceIn(ledger.applications, "applicationId", applicationId, next) }, result: { application: next }, at };
}

/** Records (or revokes) that an application requirement was met. */
function checkApplication(ledger, { applicationId, requirementId, method, note, revoke, at, by }) {
  const a = findApplication(ledger, applicationId);
  if (!OPEN_APPLICATION(a)) refuse("VOLUNTEER_APPLICATION_DECIDED");
  const checks = revoke
    ? a.checks.map(c => (c.requirementId === requirementId && !c.revokedAt ? { ...c, revokedAt: at, revokedBy: by } : c))
    : a.checks.some(c => c.requirementId === requirementId && !c.revokedAt) ? refuse("VOLUNTEER_ALREADY_CHECKED")
      : [...a.checks, { checkId: id("vk_"), requirementId, method, note: cleanText(note).slice(0, MAX_NOTE), at, by }];
  const next = { ...a, checks };
  return { ledger: { ...ledger, applications: replaceIn(ledger.applications, "applicationId", applicationId, next) }, result: next, at };
}

function findPlacement(ledger, placementId) {
  const p = PLACEMENT_ID_RE.test(String(placementId)) ? ledger.placements.find(x => x.placementId === placementId) : null;
  return p || refuse("VOLUNTEER_PLACEMENT_NOT_FOUND", 404);
}
/** Provisional → Official (the route checked the place is approved now). */
function confirmPlacement(ledger, { placementId, at, by }) {
  const p = findPlacement(ledger, placementId);
  if (p.status !== "Active" || p.kind !== "Provisional") refuse("VOLUNTEER_PLACEMENT_STATE");
  const next = { ...p, kind: "Official", confirmedAt: at, confirmedBy: by };
  return { ledger: { ...ledger, placements: replaceIn(ledger.placements, "placementId", placementId, next) }, result: next, at };
}
/** Ends an active placement (the officer, or the place rejected / suspended). Its sessions stay; no new session is recorded there. */
function endPlacement(ledger, { placementId, reason, endedOn, at, by }) {
  const p = findPlacement(ledger, placementId);
  if (p.status !== "Active") refuse("VOLUNTEER_PLACEMENT_STATE");
  const next = { ...p, status: "Ended", endedOn, endReason: reason, endedAt: at, endedBy: by };
  return { ledger: { ...ledger, placements: replaceIn(ledger.placements, "placementId", placementId, next) }, result: next, at };
}

// ── sessions (TV5) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The content of a session as the student typed it → { ok, value } | refusal: a date of the center's year, not after today; start before
 * end on the same day, at most 12 hours; a category of the published policy matching the session's kind; a bounded description.
 */
function normalizeSessionContent(input, { policy, year, nowMs, kind }) {
  const date = String((input && input.date) || ""), start = String((input && input.start) || ""), end = String((input && input.end) || "");
  if (!validDate(date) || !TIME_RE.test(start) || !TIME_RE.test(end)) refuse("VOLUNTEER_SESSION_FIELDS", 400);
  if (date < year.startsOn || date > year.endsOn) refuse("VOLUNTEER_SESSION_OUT_OF_RANGE", 409);
  if (date > todayLocal(nowMs)) refuse("VOLUNTEER_SESSION_FUTURE", 409);
  const minutes = minutesOf(end) - minutesOf(start);
  if (minutes <= 0 || minutes > MAX_SESSION_MINUTES) refuse("VOLUNTEER_SESSION_TIMES", 400);
  const code = kind === "project" ? PROJECT_CODE : String((input && input.categoryCode) || "");
  const category = categoryOf(policy, code);
  if (!category || (category.kind === "project") !== (kind === "project")) refuse("VOLUNTEER_SESSION_CATEGORY", 400);
  return { date, start, end, minutes, categoryCode: code, description: cleanText(input.description).slice(0, MAX_DESCRIPTION) };
}

const overlaps = (a, b) => a.date === b.date && minutesOf(a.start) < minutesOf(b.end) && minutesOf(b.start) < minutesOf(a.end);
function assertNoOverlap(ledger, content, exceptId) {
  const clash = ledger.sessions.find(s => s.sessionId !== exceptId && LIVE(s) && overlaps(s, content));
  if (clash) refuse("VOLUNTEER_SESSION_OVERLAP", 409, { sessionId: clash.sessionId });
}

function findSession(ledger, sessionId) {
  const s = SESSION_ID_RE.test(String(sessionId)) ? ledger.sessions.find(x => x.sessionId === sessionId) : null;
  return s || refuse("VOLUNTEER_SESSION_NOT_FOUND", 404);
}
const assertVersion = (s, version) => { if (!Number.isInteger(version) || s.version !== version) refuse("VOLUNTEER_STALE"); };

/**
 * A new session. `target` = { kind: "place", placement } | { kind: "project", project } (the route resolved and checked it); `idemKey`
 * returns the first session on a retry of the same form fill. `submit` sends it at once (Draft otherwise).
 */
function createSession(ledger, { target, content, idemKey, submit, at, by }) {
  const key = typeof idemKey === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(idemKey) ? idemKey : "";
  if (key) {
    const seen = ledger.idem.find(i => i.key === key);
    if (seen) { const s = ledger.sessions.find(x => x.sessionId === seen.sessionId); if (s) return { ledger, result: { session: s, replay: true }, at }; }
  }
  if (ledger.sessions.length >= MAX_SESSIONS) refuse("VOLUNTEER_TOO_MANY_SESSIONS");
  if (target.kind === "place") {
    const p = ledger.placements.find(x => x.placementId === target.placement.placementId);
    if (!p || p.status !== "Active") refuse("VOLUNTEER_NO_ACTIVE_PLACEMENT");
  }
  assertNoOverlap(ledger, content, null);
  const status = submit ? "Submitted" : "Draft";
  const session = {
    sessionId: id("vs_"), kind: target.kind, ...(target.kind === "place" ? { placementId: target.placement.placementId, placeId: target.placement.placeId } : { projectId: target.project.projectId }),
    ...content, status, version: 1, revisionNo: 1, revisions: [], attestations: [], events: [{ at, by, to: status }], createdAt: at, updatedAt: at
  };
  const idem = key ? [...ledger.idem, { key, sessionId: session.sessionId }].slice(-50) : ledger.idem;
  return { ledger: { ...ledger, sessions: [...ledger.sessions, session], idem }, result: { session, replay: false }, at };
}

/** The student edits a Draft, or corrects a returned session (a NEW revision; the earlier content is kept). Optionally submits. */
function editSession(ledger, { sessionId, version, content, submit, at, by }) {
  const s = findSession(ledger, sessionId);
  assertVersion(s, version);
  if (s.status !== "Draft" && s.status !== "NeedsCorrection") refuse("VOLUNTEER_SESSION_LOCKED");
  assertNoOverlap(ledger, content, sessionId);
  const correcting = s.status === "NeedsCorrection";
  const previous = { revisionNo: s.revisionNo, date: s.date, start: s.start, end: s.end, minutes: s.minutes, categoryCode: s.categoryCode, description: s.description, replacedAt: at };
  const to = submit ? "Submitted" : s.status;
  const next = { ...s, ...content, status: to, version: s.version + 1, revisionNo: correcting ? s.revisionNo + 1 : s.revisionNo, revisions: correcting ? [...s.revisions, previous] : s.revisions,
    events: to !== s.status ? pushEvent(s.events, { at, by, from: s.status, to }) : s.events, updatedAt: at };
  return { ledger: { ...ledger, sessions: replaceIn(ledger.sessions, "sessionId", sessionId, next) }, result: next, at };
}

/** One status step of a session by its actor. The rules of who may do what are in STEPS; the route resolves who the actor is. */
const STEPS = Object.freeze({
  submit: { from: ["Draft"], to: "Submitted", actor: "student" },
  cancel: { from: ["Draft", "Submitted"], to: "Cancelled", actor: "student" },
  hold: { from: ["SupervisorAttested"], to: "SchoolUnderReview", actor: "officer" },
  verify: { from: ["SupervisorAttested", "SchoolUnderReview"], to: "Verified", actor: "officer" },
  reject: { from: ["SupervisorAttested", "SchoolUnderReview", "Submitted"], to: "Rejected", actor: "officer", note: true },
  return: { from: ["SupervisorAttested", "SchoolUnderReview", "Submitted"], to: "NeedsCorrection", actor: "officer", note: true }
});
function stepSession(ledger, { sessionId, version, step, actor, note, at, by }) {
  const rule = STEPS[step];
  if (!rule || rule.actor !== actor) refuse("VOLUNTEER_SESSION_STEP", 400);
  const s = findSession(ledger, sessionId);
  assertVersion(s, version);
  if (!rule.from.includes(s.status)) refuse("VOLUNTEER_SESSION_STATE");
  const cleanNote = cleanText(note).slice(0, MAX_NOTE);
  if (rule.note && !cleanNote) refuse("VOLUNTEER_NOTE_REQUIRED", 400);
  if (step === "verify") {
    // Only an attestation of the CURRENT revision lets hours count, and a place session needs an OFFICIAL placement (ADR 0008).
    const attestation = s.attestations.find(a => a.revisionNo === s.revisionNo);
    if (!attestation) refuse("VOLUNTEER_NOT_ATTESTED");
    if (attestation.accountId && attestation.accountId === by) refuse("VOLUNTEER_VERIFIER_ATTESTED", 403);
    if (s.kind === "place") {
      const p = ledger.placements.find(x => x.placementId === s.placementId);
      if (!p || p.kind !== "Official") refuse("VOLUNTEER_PLACEMENT_PROVISIONAL");
    }
  }
  const next = { ...s, status: rule.to, version: s.version + 1, events: pushEvent(s.events, { at, by, from: s.status, to: rule.to, revisionNo: s.revisionNo, ...(cleanNote ? { note: cleanNote } : {}) }), updatedAt: at };
  return { ledger: { ...ledger, sessions: replaceIn(ledger.sessions, "sessionId", sessionId, next) }, result: next, at };
}

/**
 * The attestation of the CURRENT revision of a Submitted session → SupervisorAttested.
 *   method "code"     a place session, on the student's phone, the place's code checked by the route (ق1); `supervisorName` required,
 *                     the drawing optional (the code, not a drawing, shows the supervisor agreed — ADR 0029's update)
 *   method "project"  a project session, by the project's supervisor from their account (`accountId`)
 */
function attestSession(ledger, { sessionId, version, method, supervisorName, drawing, accountId, at, by }) {
  const s = findSession(ledger, sessionId);
  assertVersion(s, version);
  if (s.status !== "Submitted") refuse("VOLUNTEER_SESSION_STATE");
  if (method === "code" && s.kind !== "place") refuse("VOLUNTEER_NOT_SIGNABLE");
  if (method === "project" && s.kind !== "project") refuse("VOLUNTEER_NOT_SIGNABLE");
  if (s.attestations.some(a => a.revisionNo === s.revisionNo)) refuse("VOLUNTEER_ALREADY_ATTESTED");
  const name = cleanText(supervisorName).slice(0, 80);
  if (method === "code" && !name) refuse("VOLUNTEER_SUPERVISOR_NAME", 400);
  const attestation = { revisionNo: s.revisionNo, method, at, by, ...(method === "code" ? { supervisorName: name, drawing: drawing || "", codeChecked: true } : { accountId }) };
  const next = { ...s, status: "SupervisorAttested", version: s.version + 1, attestations: [...s.attestations, attestation], events: pushEvent(s.events, { at, by, from: "Submitted", to: "SupervisorAttested", revisionNo: s.revisionNo }), updatedAt: at };
  return { ledger: { ...ledger, sessions: replaceIn(ledger.sessions, "sessionId", sessionId, next) }, result: next, at };
}

// ── evaluations and reflections (TV7) ────────────────────────────────────────────────────────────────────────────────────────────

function addEvaluation(ledger, evaluation, at) {
  if (ledger.evaluations.length >= 200) refuse("VOLUNTEER_TOO_MANY_EVALUATIONS");
  const e = { evaluationId: id("ve_"), ...evaluation, at };
  return { ledger: { ...ledger, evaluations: [...ledger.evaluations, e] }, result: e, at };
}
function addReflection(ledger, reflection, at) {
  if (ledger.reflections.length >= 30) refuse("VOLUNTEER_TOO_MANY_REFLECTIONS");
  const r = { reflectionId: id("vt_"), ...reflection, at };
  return { ledger: { ...ledger, reflections: [...ledger.reflections, r] }, result: r, at };
}
/** The newest evaluation of a kind (optionally of one placement / project), or null. */
const latestEvaluation = (ledger, kind, filter = () => true) => [...ledger.evaluations].reverse().find(e => e.kind === kind && filter(e)) || null;
const latestReflection = ledger => ledger.reflections.length ? ledger.reflections[ledger.reflections.length - 1] : null;

module.exports = {
  MAX_SESSIONS, SESSION_STATUSES, LIVE, OPEN_APPLICATION, LedgerRefused, ledgerDocName, emptyLedger, validLedger, readLedger, mutateLedger,
  activePlacementAt, activePlacements, applyFor, studentApplicationStep, decideApplication, checkApplication, findApplication, findPlacement, confirmPlacement, endPlacement,
  normalizeSessionContent, overlaps, findSession, createSession, editSession, stepSession, attestSession, STEPS,
  addEvaluation, addReflection, latestEvaluation, latestReflection
};

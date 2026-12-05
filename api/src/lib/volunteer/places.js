const crypto = require("crypto");
const storage = require("../platform-storage");
const { cleanText, isSafeId } = require("../roster-input");
const { rootSecret } = require("../identity/secret-box");
const { centerDataPrefix, isGradeLevel } = require("./centers");

// TV2 — «تطوعي+»: ORGANIZATIONS, PLACES and the place supervisor's CODE (docs/enterprise-volunteer-tv-plan.md §5.5.1, §5.6; ADRs 0007,
// 0019, 0029 of the standalone app).
//
//   platform/volunteer/data/<centerId>/orgs/<vo_12hex>.json
//   { schemaVersion: 1, orgId, name, category, city, contactName, contactPhone, contactEmail, createdAt, createdBy, updatedAt }
//   platform/volunteer/data/<centerId>/places/<vp_12hex>.json
//   { schemaVersion: 1, placeId, orgId, name, description, category, city, minGrade, capacity, supervisorName, supervisorPhone,
//     status, checks: [{ checkId, requirementId, method, note, at, by, revokedAt?, revokedBy? }], events: [{ at, by, from, to, note }],
//     seats: [userId],                      // the students holding an ACTIVE placement here (the capacity is checked on this list)
//     code: null | { hash, issuedAt, issuedBy, version },   // ONLY a keyed hash of the four digits (never the digits)
//     createdAt, createdBy, updatedAt }
//
// The place's path (ADR 0007, with its two deviations kept):
//   Suggested → Submitted | Rejected;  Submitted → UnderReview;  UnderReview → Approved | Rejected | NeedsInformation;
//   NeedsInformation → Submitted;  Approved → Suspended;  Suspended → UnderReview.
// Approval needs every active place requirement checked. Rejecting or suspending a place ends its active placements (the route does
// that, student by student, through the ledger).
//
// Students never receive an organization's contact details or the supervisor's phone: the student's view is built in
// studentPlaceView, never by trimming the staff's.

const ORG_ID_RE = /^vo_[a-f0-9]{12}$/, PLACE_ID_RE = /^vp_[a-f0-9]{12}$/, CHECK_ID_RE = /^vk_[a-f0-9]{12}$/;
const CATEGORIES = Object.freeze({ health: "صحة", education: "تعليم", elderly: "كبار السن", disability: "ذوو الإعاقة", community: "مجتمع", environment: "بيئة", animals: "رفق بالحيوان", emergency: "طوارئ وإسعاف", other: "أخرى" });
const PLACE_STATUSES = Object.freeze(["Suggested", "Submitted", "UnderReview", "Approved", "Rejected", "NeedsInformation", "Suspended"]);
const TRANSITIONS = Object.freeze({
  Suggested: ["Submitted", "Rejected"], Submitted: ["UnderReview"], UnderReview: ["Approved", "Rejected", "NeedsInformation"],
  NeedsInformation: ["Submitted"], Approved: ["Suspended"], Suspended: ["UnderReview"], Rejected: []
});
const CHECK_METHODS = Object.freeze({ inPerson: "حضوريًا", email: "بالبريد الإلكتروني", phone: "هاتفيًا", other: "طريقة أخرى" });
const MAX_EVENTS = 200, MAX_CHECKS = 120, MAX_NAME = 120, MAX_DESCRIPTION = 500, MAX_NOTE = 300, MAX_CAPACITY = 1000;
const CODE_DIGITS = 4;

const isOrgId = id => typeof id === "string" && ORG_ID_RE.test(id);
const isPlaceId = id => typeof id === "string" && PLACE_ID_RE.test(id);
const orgsPrefix = centerId => centerDataPrefix(centerId) + "orgs/";
const placesPrefix = centerId => centerDataPrefix(centerId) + "places/";
const orgDocName = (centerId, orgId) => { if (!isOrgId(orgId)) throw new Error("Invalid organization id."); return orgsPrefix(centerId) + orgId + ".json"; };
const placeDocName = (centerId, placeId) => { if (!isPlaceId(placeId)) throw new Error("Invalid place id."); return placesPrefix(centerId) + placeId + ".json"; };
const newOrgId = () => "vo_" + crypto.randomBytes(6).toString("hex");
const newPlaceId = () => "vp_" + crypto.randomBytes(6).toString("hex");
const newCheckId = () => "vk_" + crypto.randomBytes(6).toString("hex");
const isCheckId = id => typeof id === "string" && CHECK_ID_RE.test(id);

/** «050-1234567», «+972 50 1234567» → «0501234567»; "" for empty; null for an invalid number. Never logged. */
function parsePhone(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const digits = s.replace(/[\s\-().]/g, "").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660));
  const local = digits.startsWith("+972") ? "0" + digits.slice(4) : digits;
  return /^0\d{8,9}$/.test(local) ? local : null;
}
/** A plain e-mail address, lower-cased; "" for empty; null when invalid. Never logged. */
function parseEmail(v) {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return "";
  return s.length <= 120 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(s) ? s : null;
}

/** → { ok, value } | { ok: false, code, error } for an organization's fields. */
function normalizeOrg(input) {
  const name = cleanText(input && input.name).slice(0, MAX_NAME);
  if (!name) return { ok: false, code: "VOLUNTEER_ORG_NAME", error: "اسم الجهة مطلوب." };
  const category = Object.prototype.hasOwnProperty.call(CATEGORIES, input.category) ? input.category : "other";
  const contactPhone = parsePhone(input.contactPhone), contactEmail = parseEmail(input.contactEmail);
  if (contactPhone === null) return { ok: false, code: "VOLUNTEER_PHONE_INVALID", error: "رقم الهاتف غير صالح." };
  if (contactEmail === null) return { ok: false, code: "VOLUNTEER_EMAIL_INVALID", error: "البريد الإلكتروني غير صالح." };
  return { ok: true, value: { name, category, city: cleanText(input.city).slice(0, 60), contactName: cleanText(input.contactName).slice(0, 80), contactPhone, contactEmail } };
}

/** → { ok, value } | { ok: false, code, error } for a place's editable fields. */
function normalizePlace(input) {
  const name = cleanText(input && input.name).slice(0, MAX_NAME);
  if (!name) return { ok: false, code: "VOLUNTEER_PLACE_NAME", error: "اسم المكان مطلوب." };
  const minGrade = Number(input.minGrade ?? 10), capacity = Number(input.capacity ?? 0);
  if (!isGradeLevel(minGrade)) return { ok: false, code: "VOLUNTEER_GRADE_INVALID", error: "أدنى صف: العاشر أو الحادي عشر أو الثاني عشر." };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) return { ok: false, code: "VOLUNTEER_CAPACITY_INVALID", error: "عدد الطلاب رقم بين 1 و1000." };
  const supervisorPhone = parsePhone(input.supervisorPhone);
  if (supervisorPhone === null) return { ok: false, code: "VOLUNTEER_PHONE_INVALID", error: "رقم هاتف المشرف غير صالح." };
  const category = Object.prototype.hasOwnProperty.call(CATEGORIES, input.category) ? input.category : "other";
  return { ok: true, value: { name, description: cleanText(input.description).slice(0, MAX_DESCRIPTION), category, city: cleanText(input.city).slice(0, 60), minGrade, capacity, supervisorName: cleanText(input.supervisorName).slice(0, 80), supervisorPhone } };
}

function validOrg(doc, orgId) { return Boolean(doc && doc.schemaVersion === 1 && doc.orgId === orgId && isOrgId(orgId) && typeof doc.name === "string" && doc.name); }
function validPlace(doc, placeId) {
  return Boolean(doc && doc.schemaVersion === 1 && doc.placeId === placeId && isPlaceId(placeId) && isOrgId(doc.orgId) && PLACE_STATUSES.includes(doc.status)
    && Array.isArray(doc.checks) && Array.isArray(doc.events) && Array.isArray(doc.seats) && doc.seats.every(isSafeId) && isGradeLevel(doc.minGrade) && Number.isInteger(doc.capacity));
}

async function readOrg(container, centerId, orgId, deps = {}) {
  if (!isOrgId(orgId)) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, orgDocName(centerId, orgId));
  return validOrg(doc, orgId) ? doc : null;
}
async function readPlace(container, centerId, placeId, deps = {}) {
  if (!isPlaceId(placeId)) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, placeDocName(centerId, placeId));
  return validPlace(doc, placeId) ? doc : null;
}
async function listOrgs(container, centerId, deps = {}) {
  return (await (deps.listJson || storage.listJson)(container, orgsPrefix(centerId))).filter(d => d && validOrg(d, d.orgId)).sort((a, b) => a.name.localeCompare(b.name, "ar"));
}
async function listPlaces(container, centerId, deps = {}) {
  return (await (deps.listJson || storage.listJson)(container, placesPrefix(centerId))).filter(d => d && validPlace(d, d.placeId)).sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

class PlaceRefused extends Error { constructor(code, status = 409) { super(code); this.code = code; this.status = status; } }

function mutatePlace(container, centerId, placeId, mutate) {
  return storage.mutateJsonWithRetry(container, placeDocName(centerId, placeId), current => {
    if (!validPlace(current, placeId)) throw new PlaceRefused("VOLUNTEER_PLACE_NOT_FOUND", 404);
    return mutate(current);
  });
}

const canMove = (from, to) => Boolean(TRANSITIONS[from] && TRANSITIONS[from].includes(to));
/** The place after one status change (throws PlaceRefused for a transition the path does not allow). */
function withStatus(place, to, { at, by, note = "" }) {
  if (!canMove(place.status, to)) throw new PlaceRefused("VOLUNTEER_PLACE_TRANSITION");
  const events = [...place.events, { at, by, from: place.status, to, note: cleanText(note).slice(0, MAX_NOTE) }].slice(-MAX_EVENTS);
  return { ...place, status: to, events, updatedAt: at };
}

/** Whether a student of `gradeLevel` may hold a placement at this place now: approved, or under review with the provisional policy. */
function placementKind(place, settings) {
  if (place.status === "Approved") return "Official";
  if (settings.allowProvisional && (place.status === "Submitted" || place.status === "UnderReview")) return "Provisional";
  return null;
}

// ── the supervisor's code (ADR 0029, owner decision ق1) ───────────────────────────────────────────────────────────────────────────
// Four digits made by the server, shown ONCE to the officer. Only HMAC-SHA256(key, "centerId:placeId:code") is stored, under a key of
// its own purpose derived from the platform's root chain (the same chain as lib/identity/secret-box.js), so neither a document nor a
// backup reveals a code. Rotating the root makes every code unusable: the officer issues new ones.

function codeKey(env = process.env) {
  const root = rootSecret(env);
  if (!root) throw new Error("No signing secret is configured for the supervisor codes.");
  return crypto.createHmac("sha256", root).update("ExamBank791381:volunteer-signature-code:v1").digest();
}
const codeHash = (centerId, placeId, code, env) => crypto.createHmac("sha256", codeKey(env)).update(centerId + ":" + placeId + ":" + code).digest("hex");
/** Four digits, Arabic-Indic and Persian digits accepted → "1234", or null. */
function normalizeCode(v) {
  const s = String(v ?? "").trim().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0));
  return new RegExp("^\\d{" + CODE_DIGITS + "}$").test(s) ? s : null;
}
const newCode = () => String(crypto.randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
/** Whether `code` is the place's current code (constant-time compare of the hashes). */
function codeMatches(place, centerId, code, env) {
  const c = normalizeCode(code);
  if (!c || !place.code || typeof place.code.hash !== "string") return false;
  const a = Buffer.from(place.code.hash, "hex"), b = Buffer.from(codeHash(centerId, place.placeId, c, env), "hex");
  return a.length === 32 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** What the officer's screens show of a place: everything but the code's hash. */
function staffPlaceView(place, org) {
  const { code, ...rest } = place;
  return { ...rest, hasCode: Boolean(code && code.hash), codeIssuedAt: code ? code.issuedAt : "", orgName: org ? org.name : "", seatsTaken: place.seats.length };
}
/** What a STUDENT sees of a place: no contact detail, no supervisor phone, no checks, no history, no seats list. */
function studentPlaceView(place, org) {
  return { placeId: place.placeId, name: place.name, description: place.description, category: place.category, categoryLabel: CATEGORIES[place.category] || "", city: place.city, minGrade: place.minGrade, orgName: org ? org.name : "", status: place.status, full: place.seats.length >= place.capacity };
}

module.exports = {
  CATEGORIES, PLACE_STATUSES, TRANSITIONS, CHECK_METHODS, MAX_CHECKS, isOrgId, isPlaceId, isCheckId, orgDocName, placeDocName, orgsPrefix, placesPrefix,
  newOrgId, newPlaceId, newCheckId, parsePhone, parseEmail, normalizeOrg, normalizePlace, validOrg, validPlace, readOrg, readPlace, listOrgs, listPlaces,
  PlaceRefused, mutatePlace, canMove, withStatus, placementKind, codeHash, normalizeCode, newCode, codeMatches, staffPlaceView, studentPlaceView
};

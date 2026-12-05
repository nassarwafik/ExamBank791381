const crypto = require("crypto");
const storage = require("../platform-storage");
const { centerDataPrefix } = require("./centers");
const { localParts, localToEpoch } = require("./time");

// TV5 — «تطوعي+»: the supervisor's confirmation ON THE STUDENT'S PHONE (docs/enterprise-volunteer-tv-plan.md §5.6; ADRs 0019 and 0029 of
// the standalone app; owner decision ق1: no supervisor account, four secret digits typed on the student's phone).
//
// THE LOCK. Five wrong codes within an hour lock THAT student's signing at THAT place for an hour (429). The failure is written
// BEFORE the refusal is answered, so it counts even if the student retries at once; the lock document is written with a condition
// (two parallel guesses cannot both slip under the limit). Its name is a hash: it carries no id in clear.
//   platform/volunteer/data/<centerId>/locks/<sha256(userId:placeId) first 32 hex>.json  { schemaVersion: 1, failures: [ms], lockedUntil }
//
// THE HINTS for the officer («يستحق اتصالًا»), computed when the officer reads, never shown to the student (who would learn the rules):
//   late   signed more than 24 hours after the session ended;   night  signed between 23:00 and 05:00, school time;
//   batch  three or more of the student's code signatures within 15 minutes.
//
// THE DRAWING (optional, ADR 0029's update: the code, not a drawing, shows the supervisor agreed): a vector path in a 600×200 box, strokes
// of whole-number points «M x y L x y …», at most 30,000 characters. Never an image, so nothing can ride in.

const MAX_FAILURES = 5, WINDOW_MS = 60 * 60 * 1000, LOCK_MS = 60 * 60 * 1000;
const LATE_MS = 24 * 60 * 60 * 1000, BATCH_MS = 15 * 60 * 1000, BATCH_COUNT = 3;
const MAX_DRAWING = 30000, BOX_W = 600, BOX_H = 200;

const lockDocName = (centerId, userId, placeId) => centerDataPrefix(centerId) + "locks/" + crypto.createHash("sha256").update(userId + ":" + placeId).digest("hex").slice(0, 32) + ".json";

/** Whether signing is locked now → { locked, lockedUntil }. */
async function readLock(container, centerId, userId, placeId, nowMs, deps = {}) {
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, lockDocName(centerId, userId, placeId));
  const until = doc && Number(doc.lockedUntil) > nowMs ? Number(doc.lockedUntil) : 0;
  return { locked: until > 0, lockedUntil: until ? new Date(until).toISOString() : "" };
}

/** Records one wrong code. → { locked: boolean, justLocked: boolean } (justLocked: THIS failure started the lock: ring the officers). */
async function recordFailure(container, centerId, userId, placeId, nowMs) {
  let justLocked = false, locked = false;
  await storage.mutateJsonWithRetry(container, lockDocName(centerId, userId, placeId), current => {
    const doc = current && current.schemaVersion === 1 ? current : { schemaVersion: 1, failures: [], lockedUntil: 0 };
    if (Number(doc.lockedUntil) > nowMs) { locked = true; justLocked = false; return doc; }
    const failures = [...(Array.isArray(doc.failures) ? doc.failures : []).filter(t => nowMs - Number(t) < WINDOW_MS), nowMs];
    if (failures.length >= MAX_FAILURES) { locked = true; justLocked = true; return { schemaVersion: 1, failures: [], lockedUntil: nowMs + LOCK_MS }; }
    locked = false; justLocked = false;
    return { schemaVersion: 1, failures, lockedUntil: 0 };
  });
  return { locked, justLocked };
}

/** The drawing → the normalized path, "" for none, or null when it is not an acceptable drawing. */
function parseDrawing(v) {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v !== "string" || v.length > MAX_DRAWING) return null;
  const s = v.trim().replace(/\s+/g, " ");
  if (!/^(M \d{1,3} \d{1,3}( L \d{1,3} \d{1,3})+ ?)+$/.test(s + " ")) return null;
  const nums = s.match(/\d+/g).map(Number);
  for (let i = 0; i < nums.length; i += 2) if (nums[i] > BOX_W || nums[i + 1] > BOX_H) return null;
  return s;
}

/** The officer's hints for one attestation of a session, given the student's sessions (for «batch»). → ["late" | "night" | "batch"]. */
function attestationHints(session, attestation, allSessions) {
  if (!attestation || attestation.method !== "code") return [];
  const at = Date.parse(attestation.at);
  const hints = [];
  if (Number.isFinite(at) && at - localToEpoch(session.date, session.end) > LATE_MS) hints.push("late");
  const h = localParts(at).hour;
  if (h >= 23 || h < 5) hints.push("night");
  const near = (allSessions || []).flatMap(s => s.attestations || []).filter(a => a.method === "code" && Math.abs(Date.parse(a.at) - at) <= BATCH_MS).length;
  if (near >= BATCH_COUNT) hints.push("batch");
  return hints;
}

module.exports = { MAX_FAILURES, LOCK_MS, lockDocName, readLock, recordFailure, parseDrawing, attestationHints };

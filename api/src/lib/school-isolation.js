const crypto = require("crypto");
const storage = require("./platform-storage");
const { recordOwnerAuditEvent } = require("./audit-log");
const { isSchoolId, schoolOfAccount } = require("./schools");
const { isTeacherAccountId } = require("./identity/teacher-token");
const { readTeacherAccount } = require("./identity/teacher-accounts");
const { isSafeId } = require("./roster-input");

// Tadris+ SK2 — school isolation in OBSERVE mode (H8-3, docs/enterprise-school-isolation-observe-sk2.md; design
// docs/enterprise-h8-multi-school-architecture.md §6.2-§6.3; owner decisions 2026-12-22 «عزل منطقي، المراقبة أولًا، لا ترحيل» and
// 2026-12-24 H8-ق2: a shared enrolment into a class of a teacher of another school, and moving a class between teachers of different
// schools, count as «would be refused» — in this phase they are ONLY recorded, never refused).
//
// The mode: platform/system/school-isolation.json   { schemaVersion: 1, mode: "off" | "observe", updatedAt, updatedBy }
//   off      (default; also when the document does not exist) — nothing is computed or recorded: today's behaviour exactly;
//   observe  — at each cross-teacher operation the school decision is computed and recorded for the owner. NOTHING IS REFUSED.
// There is no "enforce" here: no value of this document makes any code path refuse (H8-5, a later phase, is the owner's switch).
// A document that cannot be read or understood — a storage error, a wrong schema, an unknown mode, "enforce" included — reads as
// "off" with a technical warning. That cannot grant anything: in SK2 both values allow every operation, so the only effect of an
// unreadable mode is that nothing is recorded until the owner chooses again (AGENTS.md §10 «access fails closed» is about access;
// there is no access decision here). H8-5 must NOT keep this rule: once a mode can refuse, an unreadable mode refuses or answers 503.
//
// The decision (never by a school NAME — two schools may share one; only the opaque `sch_` ids are compared):
//   both sides a valid school id and equal  → "same"          nothing is recorded (nothing would be refused);
//   both sides a valid school id, different → "would-refuse"  recorded;
//   either side missing, invalid or unreadable (a legacy class or student without a stamp, a teacher without a school, a read
//   that failed) → "unknown"  recorded. A missing school is NEVER read as «no restriction» (SK1 §3, H8-2/H8-3 duties).
//
// The record (owner-only; never a name, an identity number or an answer — opaque ids, a timestamp and a count):
//   1. one immutable owner-audit event `school.isolation.observed` per observed operation (platform/owner-audit/, kept 400 days and
//      never deleted — D17, docs/operations-audit-retention.md);
//   2. a small aggregate per (operation, outcome, teacher pair, school pair) that the owner console lists:
//      platform/school-isolation/observations/<sha256 of the key, 32 hex>.json
//      { schemaVersion: 1, operation, outcome, fromTeacher, toTeacher, fromSchool, toSchool, count, firstAt, lastAt, lastClassId }
//      It is an audit record too: no code deletes it (api/tests/audit-retention-p9b3.test.js).
// Recording is best effort and AFTER the operation: it never throws, never blocks and never changes a response.

const SCHOOL_ISOLATION_DOC = "platform/system/school-isolation.json";
const OBSERVATION_PREFIX = "platform/school-isolation/observations/";
const MODES = Object.freeze(["off", "observe"]);
const OPERATIONS = Object.freeze(["shared-enrollment", "class-transfer", "student-transfer"]);
const OUTCOMES = Object.freeze(["would-refuse", "unknown"]);
const UNKNOWN = "unknown";
const MAX_LISTED = 500;

class SchoolIsolationError extends Error {
  constructor(code) { super(code); this.name = "SchoolIsolationError"; this.code = code; }
}

/**
 * The mode as every hook sees it. Never throws.
 * → { mode: "off" | "observe", state: "absent" | "ok" | "invalid" | "unavailable", updatedAt, updatedBy }
 */
async function readSchoolIsolationMode(container, deps = {}, obs = null) {
  let doc;
  try {
    doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, SCHOOL_ISOLATION_DOC);
  } catch (e) {
    obs?.logWarn?.("school.isolation_mode_unavailable", { reason: String((e && e.code) || "error") });
    return { mode: "off", state: "unavailable", updatedAt: "", updatedBy: "" };
  }
  if (doc === null || doc === undefined) return { mode: "off", state: "absent", updatedAt: "", updatedBy: "" };
  if (typeof doc !== "object" || doc.schemaVersion !== 1 || !MODES.includes(doc.mode)) {
    obs?.logWarn?.("school.isolation_mode_invalid", {});
    return { mode: "off", state: "invalid", updatedAt: "", updatedBy: "" };
  }
  return { mode: doc.mode, state: "ok", updatedAt: String(doc.updatedAt || ""), updatedBy: String(doc.updatedBy || "") };
}

/** Writes the mode ("off" or "observe" only). The caller (the owner route) records the change in the owner audit first. */
async function writeSchoolIsolationMode(container, mode, actor, nowMs = Date.now(), deps = {}) {
  if (!MODES.includes(mode)) throw new SchoolIsolationError("SCHOOL_ISOLATION_MODE_NOT_SETTABLE");
  const iso = new Date(nowMs).toISOString();
  await (deps.mutateJsonWithRetry || storage.mutateJsonWithRetry)(container, SCHOOL_ISOLATION_DOC, () => ({ schemaVersion: 1, mode, updatedAt: iso, updatedBy: String(actor || "") }));
  return { mode, updatedAt: iso };
}

const schoolOrUnknown = v => (isSchoolId(v) ? String(v) : UNKNOWN);
const teacherOrUnknown = v => (typeof v === "string" && isTeacherAccountId(v) ? v : UNKNOWN);

/** The school decision of two sides (pure): "same" | "would-refuse" | "unknown". Ids only, never names. */
function decideSchools(fromSchool, toSchool) {
  if (!isSchoolId(fromSchool) || !isSchoolId(toSchool)) return "unknown";
  return fromSchool === toSchool ? "same" : "would-refuse";
}

const observationKey = r => [r.operation, r.outcome, r.fromTeacher, r.toTeacher, r.fromSchool, r.toSchool].join("|");
const observationName = r => OBSERVATION_PREFIX + crypto.createHash("sha256").update(observationKey(r)).digest("hex").slice(0, 32) + ".json";

/** Writes ONE observation (count `n`): the immutable owner-audit event, then the aggregate. Throws on a storage error. */
async function recordObservation(container, r, n, nowMs, extra = {}) {
  const iso = new Date(nowMs).toISOString();
  const classId = isSafeId(r.classId) ? r.classId : UNKNOWN;
  const details = { operation: r.operation, outcome: r.outcome, fromTeacher: r.fromTeacher, toTeacher: r.toTeacher, classId, fromSchool: r.fromSchool, toSchool: r.toSchool, count: n, ...extra };
  await recordOwnerAuditEvent(container, { actor: "system", action: "school.isolation.observed", targetType: "class", targetId: classId, targetLabel: classId, details });
  await storage.mutateJsonWithRetry(container, observationName(r), current => {
    const ok = current && typeof current === "object" && current.schemaVersion === 1 && observationKey(current) === observationKey(r);
    const count = (ok ? Number(current.count) || 0 : 0) + n;
    return { schemaVersion: 1, operation: r.operation, outcome: r.outcome, fromTeacher: r.fromTeacher, toTeacher: r.toTeacher, fromSchool: r.fromSchool, toSchool: r.toSchool, count, firstAt: ok && current.firstAt ? String(current.firstAt) : iso, lastAt: iso, lastClassId: classId };
  });
}

/**
 * The hook every cross-teacher operation calls AFTER it succeeded. Never throws, never blocks the operation's answer.
 *   `resolve()` → [{ fromTeacher, toTeacher, classId, fromSchool, toSchool }] (one entry per crossing; it may read storage and may
 *   throw — a side it could not read is "unknown"). It runs ONLY in observe mode, so the default mode adds a single small read.
 * → { mode, recorded: [{ outcome, count }] }   (for tests; callers ignore it)
 */
async function observeSchoolCrossing(container, operation, resolve, { obs = null, nowMs = Date.now(), extra = {} } = {}) {
  const out = { mode: "off", recorded: [] };
  try {
    if (!OPERATIONS.includes(operation)) return out;
    const m = await readSchoolIsolationMode(container, {}, obs);
    out.mode = m.mode;
    if (m.mode !== "observe") return out;
    let entries;
    try { entries = await resolve(); } catch (e) {
      obs?.logWarn?.("school.isolation_sides_unavailable", { operation, reason: String((e && e.code) || "error") });
      entries = [{}];
    }
    const groups = new Map();
    for (const e of Array.isArray(entries) ? entries : []) {
      const fromTeacher = teacherOrUnknown(e && e.fromTeacher), toTeacher = teacherOrUnknown(e && e.toTeacher);
      if (fromTeacher !== UNKNOWN && fromTeacher === toTeacher) continue;          // not a cross-teacher operation
      const fromSchool = schoolOrUnknown(e && e.fromSchool), toSchool = schoolOrUnknown(e && e.toSchool);
      const outcome = decideSchools(fromSchool, toSchool);
      if (outcome === "same") continue;                                              // nothing would be refused
      const r = { operation, outcome, fromTeacher, toTeacher, fromSchool, toSchool, classId: e && e.classId };
      const key = observationKey(r);
      const g = groups.get(key);
      if (g) g.n += 1; else groups.set(key, { r, n: 1 });
    }
    for (const { r, n } of groups.values()) {
      try {
        await recordObservation(container, r, n, nowMs, extra);
        out.recorded.push({ outcome: r.outcome, count: n });
      } catch (e) {
        obs?.logWarn?.("school.isolation_record_failed", { operation, reason: String((e && e.code) || "error") });
      }
    }
  } catch (e) {
    obs?.logWarn?.("school.isolation_observe_failed", { operation, reason: String((e && e.code) || "error") });
  }
  return out;
}

/** The school of a teacher ACCOUNT as an id, or "unknown" (no account, no school, a school that does not validate, a failed read). */
async function schoolIdOfTeacher(container, accountId) {
  if (!isTeacherAccountId(accountId)) return UNKNOWN;
  try {
    const school = await schoolOfAccount(container, await readTeacherAccount(container, accountId));
    return school && isSchoolId(school.schoolId) ? school.schoolId : UNKNOWN;
  } catch { return UNKNOWN; }
}

/** The owner's list: every stored aggregate that validates, newest first (bounded). */
async function listSchoolIsolationObservations(container, deps = {}) {
  const docs = await (deps.listJson || storage.listJson)(container, OBSERVATION_PREFIX);
  const valid = docs.filter(d => d && d.schemaVersion === 1 && OPERATIONS.includes(d.operation) && OUTCOMES.includes(d.outcome)
    && Number.isFinite(Number(d.count)) && Number(d.count) > 0 && typeof d.lastAt === "string");
  valid.sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
  return valid.slice(0, MAX_LISTED).map(d => ({
    operation: d.operation, outcome: d.outcome, fromTeacher: teacherOrUnknown(d.fromTeacher), toTeacher: teacherOrUnknown(d.toTeacher),
    fromSchool: schoolOrUnknown(d.fromSchool), toSchool: schoolOrUnknown(d.toSchool), count: Number(d.count),
    firstAt: String(d.firstAt || ""), lastAt: String(d.lastAt), lastClassId: isSafeId(d.lastClassId) ? d.lastClassId : UNKNOWN
  }));
}

module.exports = {
  SCHOOL_ISOLATION_DOC, OBSERVATION_PREFIX, MODES, OPERATIONS, OUTCOMES, UNKNOWN, MAX_LISTED, SchoolIsolationError,
  readSchoolIsolationMode, writeSchoolIsolationMode, decideSchools, observeSchoolCrossing, schoolIdOfTeacher,
  listSchoolIsolationObservations, observationName
};

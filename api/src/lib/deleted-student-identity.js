// PR-15 (owner decision ق10, 2026-12-27; design docs/enterprise-pr15-deleted-student-data.md) — the IDENTITY of a deleted student.
// A hard delete (manage-students.js deleteStudent) removes the login, the user document, the photos and (M.4) the messaging data,
// but the documents that keep the student's MARKS also kept a copy of the student's identity number and name:
//   platform/submissions/<assignmentId>/<studentId>.json      studentCode (the identity number) and studentName
//   platform/games/live-challenge-sessions/<code>.json        participants[].displayName
//   platform/feed/<classId>/<postId ending _<studentId>>.json studentDisplayName (shown to the class)
// The decision: the identity number and the name are removed, the marks stay. So, for that student only:
//   a submission loses `studentCode` and its `studentName` becomes the placeholder below; everything else (attempts, answers, scores,
//     grading state, teacher decisions, updatedAt) is left exactly as it was;
//   a live game session's participant entry shows the placeholder (its answers and points stay);
//   a class feed event shows the placeholder and is no longer shared with classmates (the teacher still sees it).
// The student id stays: it is a random key that names nothing once the user document is gone, and every view, idempotency key and
// audit record refers to it. Audit records keep their label under their own written retention (D17, ≥ 400 days, never deleted
// automatically: docs/operations-audit-retention.md); this module never touches them.
//
// DURABLE, BOUNDED, RESUMABLE, IDEMPOTENT. Before the core delete a record platform/privacy/deleted-students/<studentId>.json is
// written (it carries no name and no identity number); a failure to write it REFUSES the delete, so a student is never deleted without
// a way to finish this. After the core delete one bounded step runs inline. Whatever is left — a storage failure, or more documents
// than one step's budget — is finished by drainIdentityRemovals, which the teacher's unread-summary poll calls (one record per call).
// Each step goes through the three collections in a fixed order, documents in name order, and remembers where it stopped (phase +
// cursor), so a retry never starts over and never skips. Every change is a compare-and-swap of that one document that only removes the
// identity: a concurrent writer is retried on its fresh copy, never overwritten, so a mark written meanwhile is never lost; a document
// already without identity is not written again. A record is acted on ONLY while the student's user document does not exist: a record
// whose student still exists is an aborted delete — kept while recent, dropped once stale — and never changes anything.
const { listBlobNames, uploadJson, downloadJsonOrNull, mutateJsonWithRetry } = require("./platform-storage");
const { recordAuditEvent } = require("./audit-log");
const { isSafeId } = require("./roster-input");

const RECORD_PREFIX = "platform/privacy/deleted-students/";
const USER_PREFIX = "platform/users/";
const SUBMISSION_PREFIX = "platform/submissions/";
const FEED_PREFIX = "platform/feed/";
const LIVE_SESSION_PREFIX = "platform/games/live-challenge-sessions/";
/** What a teacher (and the record of a live game) shows in place of a deleted student's name (decided by default, recommended). */
const PLACEHOLDER_NAME = "طالب محذوف";
/** Documents examined per step (inline after a delete, or per drain call). */
const STEP_BUDGET = 50;
/** A record whose student still exists is dropped after this long (the delete was aborted). */
const STALE_RECORD_MS = 24 * 60 * 60 * 1000;
const SCHEMA_VERSION = 1;
const ACTOR_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

const recordName = studentId => RECORD_PREFIX + studentId + ".json";
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** The submission without the student's identity, or null when there is nothing to change (not this student's, or already done). */
function withoutSubmissionIdentity(doc, studentId, at) {
  if (!isObject(doc)) return null;
  if (has(doc, "studentId") && String(doc.studentId) !== studentId) return null;
  if (!has(doc, "studentCode") && (!has(doc, "studentName") || doc.studentName === PLACEHOLDER_NAME)) return null;
  const next = { ...doc, studentName: PLACEHOLDER_NAME, identityRemovedAt: String(doc.identityRemovedAt || at) };
  delete next.studentCode;
  return next;
}

/** The live game session with the student's participant entry showing the placeholder, or null when nothing changes. */
function withoutSessionIdentity(doc, studentId) {
  if (!isObject(doc) || !Array.isArray(doc.participants)) return null;
  let changed = false;
  const participants = doc.participants.map(p => {
    if (!isObject(p) || String(p.studentId || "") !== studentId || p.displayName === PLACEHOLDER_NAME) return p;
    changed = true;
    return { ...p, displayName: PLACEHOLDER_NAME };
  });
  return changed ? { ...doc, participants } : null;
}

/** The feed event with the placeholder and no longer shared with classmates, or null when nothing changes. */
function withoutFeedIdentity(doc, studentId, at) {
  if (!isObject(doc) || String(doc.studentId || "") !== studentId) return null;
  if (doc.studentDisplayName === PLACEHOLDER_NAME && doc.shareWithClass === false) return null;
  return { ...doc, studentDisplayName: PLACEHOLDER_NAME, shareWithClass: false, identityRemovedAt: String(doc.identityRemovedAt || at) };
}

const segments = (name, prefix) => name.slice(prefix.length).split("/");
// The collections, in the order a step goes through them. Live sessions come before the feed: a session that ends after it was cleaned
// makes its podium events from the cleaned entry, so no event with the name is created behind the feed phase.
const PHASES = Object.freeze([
  {
    key: "submissions", prefix: SUBMISSION_PREFIX, byName: true,
    candidate: (name, id) => { const s = segments(name, SUBMISSION_PREFIX); return s.length === 2 && s[0] !== "" && s[1] === id + ".json"; },
    clean: withoutSubmissionIdentity
  },
  {
    key: "liveSessions", prefix: LIVE_SESSION_PREFIX, byName: false,
    candidate: name => segments(name, LIVE_SESSION_PREFIX).length === 1,
    clean: withoutSessionIdentity
  },
  {
    key: "feedPosts", prefix: FEED_PREFIX, byName: true,
    candidate: (name, id) => { const s = segments(name, FEED_PREFIX); return s.length === 2 && s[0] !== "" && s[1].endsWith("_" + id + ".json"); },
    clean: withoutFeedIdentity
  }
]);
const PHASE_KEYS = PHASES.map(p => p.key);
const emptyCounts = () => ({ submissions: 0, liveSessions: 0, feedPosts: 0, unreadable: 0 });

/** Writes the durable record (before the core delete). Throws on failure: the caller refuses the delete. */
async function requestIdentityRemoval(container, studentId, { actor = "", deps = {} } = {}) {
  if (!isSafeId(studentId)) throw new Error("Unsafe student id.");
  const now = new Date(deps.now ? deps.now() : Date.now()).toISOString();
  const by = typeof actor === "string" && ACTOR_RE.test(actor) ? actor : "";
  await (deps.uploadJson || uploadJson)(container, recordName(studentId), {
    schemaVersion: SCHEMA_VERSION, studentId, requestedAt: now, ...(by ? { by } : {}),
    phase: PHASE_KEYS[0], cursor: "", counts: emptyCounts()
  });
}

class Unchanged extends Error {}

/** One document: compare-and-swap that only removes the identity. → "changed" | "unchanged" | "unreadable"; a storage failure rejects. */
async function cleanDocument(container, name, phase, studentId, at, deps) {
  try {
    if (!phase.byName) {
      // A live session names its players inside: read it first (a batch may reuse this read), write only when the student is there.
      const peek = await (deps.precheckDownload || deps.downloadJsonOrNull || downloadJsonOrNull)(container, name);
      if (!phase.clean(peek, studentId, at)) return "unchanged";
    }
    await (deps.mutateJsonWithRetry || mutateJsonWithRetry)(container, name, current => {
      const next = phase.clean(current, studentId, at);
      if (!next) throw new Unchanged();
      return next;
    });
    return "changed";
  } catch (e) {
    if (e instanceof Unchanged) return "unchanged";
    // A document that is not JSON cannot hold a readable identity for any view; it is counted (never silently) and passed.
    if (e instanceof SyntaxError) return "unreadable";
    throw e;
  }
}

/**
 * One bounded step for a DELETED student: examines at most `budget` documents, from where the record says the last step stopped.
 * Resolves { complete, counts }. A storage failure rejects; the progress made before it is kept in the record (best effort — a lost
 * progress write only repeats work that changes nothing the second time).
 */
async function identityRemovalStep(container, studentId, deps = {}, budget = STEP_BUDGET) {
  if (!isSafeId(studentId)) throw new Error("Unsafe student id.");
  const list = deps.listBlobNames || listBlobNames;
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const nowMs = deps.now ? deps.now() : Date.now();
  const at = new Date(nowMs).toISOString();
  const stored = await dl(container, recordName(studentId));
  const record = isObject(stored) ? stored : { schemaVersion: SCHEMA_VERSION, studentId, requestedAt: at };
  let phaseIndex = Math.max(0, PHASE_KEYS.indexOf(String(record.phase || PHASE_KEYS[0])));
  let cursor = typeof record.cursor === "string" ? record.cursor : "";
  const counts = { ...emptyCounts(), ...(isObject(record.counts) ? record.counts : {}) };
  let left = budget, complete = false, saved = false;
  const save = async () => {
    try { await (deps.uploadJson || uploadJson)(container, recordName(studentId), { ...record, schemaVersion: SCHEMA_VERSION, studentId, phase: PHASE_KEYS[Math.min(phaseIndex, PHASE_KEYS.length - 1)], cursor, counts, updatedAt: at }); }
    catch { /* the next step repeats from the last saved place */ }
  };
  try {
    while (phaseIndex < PHASES.length) {
      const phase = PHASES[phaseIndex];
      const names = (await list(container, phase.prefix)).filter(n => phase.candidate(n, studentId) && n > cursor).sort();
      for (const name of names) {
        if (left <= 0) { saved = true; await save(); return { complete: false, counts }; }
        left--;
        const outcome = await cleanDocument(container, name, phase, studentId, at, deps);
        if (outcome === "changed") counts[phase.key]++;
        else if (outcome === "unreadable") counts.unreadable++;
        cursor = name;
      }
      phaseIndex++;
      cursor = "";
    }
    complete = true;
    return { complete: true, counts };
  } finally {
    if (!complete && !saved) await save();   // a failure mid-step: keep what was done
  }
}

/** Removes the record (the removal is complete, or the record is a stale leftover of an aborted delete). */
async function clearIdentityRemoval(container, studentId) {
  await container.getBlobClient(recordName(studentId)).deleteIfExists();
}

/**
 * Inline step after a delete (best effort): never throws. → { complete, counts }. When complete the record is cleared; otherwise the
 * record keeps the rest pending for drainIdentityRemovals.
 */
async function removeIdentityAfterDelete(container, studentId, deps = {}, obs = null, budget = STEP_BUDGET) {
  try {
    const step = await identityRemovalStep(container, studentId, deps, budget);
    if (step.complete) await clearIdentityRemoval(container, studentId);
    return step;
  } catch (e) {
    obs?.logError?.("student.delete.identityRemoval", e);
    return { complete: false, counts: null };
  }
}

/**
 * Finishes pending removals: at most `max` records per call, one bounded step each. A record is acted on only when the student's user
 * document does not exist; otherwise it is kept while recent and dropped once stale. A completed removal is audited (system, counts
 * only, for the teacher who deleted) before its record is cleared. Never throws for one record's failure (it stays pending).
 * Resolves the number of removals completed.
 */
async function drainIdentityRemovals(container, deps = {}, { max = 1 } = {}) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const names = (await (deps.listBlobNames || listBlobNames)(container, RECORD_PREFIX)).sort().slice(0, max);
  const nowMs = deps.now ? deps.now() : Date.now();
  let done = 0;
  for (const name of names) {
    const studentId = name.slice(RECORD_PREFIX.length, -".json".length);
    if (!isSafeId(studentId)) continue;
    try {
      const record = await dl(container, name).catch(() => null);
      if (await dl(container, USER_PREFIX + studentId + ".json")) {
        const requested = Date.parse(String(record && record.requestedAt || ""));
        if (!Number.isFinite(requested) || nowMs - requested > STALE_RECORD_MS) await clearIdentityRemoval(container, studentId);
        continue;
      }
      const step = await identityRemovalStep(container, studentId, deps);
      if (!step.complete) continue;
      const by = record && typeof record.by === "string" && ACTOR_RE.test(record.by) ? record.by : "";
      try {
        await (deps.recordAuditEvent || recordAuditEvent)(container, {
          actor: "system", ...(by ? { forTeacher: by } : {}), action: "student.identityRemoved", targetType: "student", targetId: studentId,
          targetLabel: "", details: { ...step.counts, requestedAt: String(record && record.requestedAt || "") }
        });
      } catch { /* audit is secondary */ }
      await clearIdentityRemoval(container, studentId);
      done++;
    } catch { /* stays pending */ }
  }
  return done;
}

/** A listing cache for one request that deletes several students: each prefix is listed once, each live session read once. */
function batchReads(base = {}) {
  const lists = new Map(), docs = new Map();
  const list = base.listBlobNames || listBlobNames, dl = base.downloadJsonOrNull || downloadJsonOrNull;
  return {
    listBlobNames: (container, prefix) => {
      if (prefix === RECORD_PREFIX) return list(container, prefix);
      if (!lists.has(prefix)) lists.set(prefix, list(container, prefix).catch(e => { lists.delete(prefix); throw e; }));
      return lists.get(prefix);
    },
    precheckDownload: (container, name) => {
      if (!docs.has(name)) docs.set(name, dl(container, name).catch(e => { docs.delete(name); throw e; }));
      return docs.get(name);
    }
  };
}

module.exports = {
  RECORD_PREFIX, PLACEHOLDER_NAME, STEP_BUDGET, STALE_RECORD_MS, recordName, PHASE_KEYS,
  withoutSubmissionIdentity, withoutSessionIdentity, withoutFeedIdentity,
  requestIdentityRemoval, identityRemovalStep, removeIdentityAfterDelete, clearIdentityRemoval, drainIdentityRemovals, batchReads
};

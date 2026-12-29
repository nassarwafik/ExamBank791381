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
// than one step's budget — is finished by drainIdentityRemovals, which the teacher's unread-summary poll calls.
// Each step goes through the three collections in a fixed order, documents in name order, and remembers where it stopped (phase +
// cursor), so a retry never starts over and never skips. Every change is a compare-and-swap of that one document that only removes the
// identity: a concurrent writer is retried on its fresh copy, never overwritten, so a mark written meanwhile is never lost; a document
// already without identity is not written again. A record is acted on ONLY while the student's user document is known not to exist
// (a user document that cannot be read leaves the record pending: fail closed); a record whose student still exists is an aborted
// delete — kept while recent, dropped once stale — and never changes anything.
//
// COST (review fix 1). A step has two budgets: documents WRITTEN (STEP_BUDGET) and documents READ (READ_BUDGET inline,
// DRAIN_READ_BUDGET per poll). The submissions and the feed events are found by name (the student's own), but nothing indexes the
// players of a live game, so every session is read; those reads run READ_CONCURRENCY at a time and a read that finds nothing writes
// nothing. One poll's work is therefore bounded whatever the platform holds: at most MAX_RECORDS_PER_DRAIN records looked at, one
// shared budget of reads and writes, and the listings of the three collections per step.
//
// INDEPENDENCE (review fix 1). The drain starts at a rotating place in the records and never lets one record hold the others: a
// recent aborted delete is passed over, a record whose step failed waits (back-off: retryAfter) while the others go on, and a record
// that is not JSON is replaced by a fresh one (restarting is safe: every step is idempotent), counted in `recovered` and in the
// completion audit. The completion is claimed by deleting the record: only the poll whose delete removed it writes the audit, so two
// concurrent polls never audit the same removal twice, and a progress write never re-creates a cleared record (it is conditional).
const {
  listBlobNames, uploadJson, downloadJsonOrNull, mutateJsonWithRetry, downloadBinaryOrNull, uploadJsonConditional, mapConcurrent
} = require("./platform-storage");
const { recordAuditEvent } = require("./audit-log");
const { isSafeId } = require("./roster-input");

const RECORD_PREFIX = "platform/privacy/deleted-students/";
const USER_PREFIX = "platform/users/";
const SUBMISSION_PREFIX = "platform/submissions/";
const FEED_PREFIX = "platform/feed/";
const LIVE_SESSION_PREFIX = "platform/games/live-challenge-sessions/";
/** What a teacher (and the record of a live game) shows in place of a deleted student's name (decided by default, recommended). */
const PLACEHOLDER_NAME = "طالب محذوف";
/** Documents WRITTEN per step (inline after a delete), and per drain call. */
const STEP_BUDGET = 50;
/** Documents READ per inline step (a delete request), and per drain call (a teacher's poll: smaller, it must stay quick). */
const READ_BUDGET = 400;
const DRAIN_READ_BUDGET = 200;
/** Live sessions read at the same time. */
const READ_CONCURRENCY = 8;
/** Records looked at per drain call. */
const MAX_RECORDS_PER_DRAIN = 20;
/** Back-off of a record whose step failed: 1 minute, doubling, at most 1 hour. */
const RETRY_BASE_MS = 60 * 1000;
const RETRY_MAX_MS = 60 * 60 * 1000;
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
async function cleanDocument(container, name, phase, studentId, at, deps, peeked) {
  try {
    if (!phase.byName) {
      // A live session names its players inside: it was read first (a batch may reuse this read); write only when the student is there.
      if (peeked && peeked.error) throw peeked.error;
      if (!phase.clean(peeked && peeked.value, studentId, at)) return "unchanged";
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

/** A budget: a number is the write budget of one inline step; an object is used (and spent) as it is, so a drain can share one. */
function budgetOf(budget) {
  if (typeof budget === "number") return { writes: budget, reads: READ_BUDGET };
  const b = isObject(budget) ? budget : {};
  if (!Number.isFinite(b.writes)) b.writes = STEP_BUDGET;
  if (!Number.isFinite(b.reads)) b.reads = READ_BUDGET;
  return b;
}
const progressOf = r => [Math.max(0, PHASE_KEYS.indexOf(String(r && r.phase || PHASE_KEYS[0]))), typeof (r && r.cursor) === "string" ? r.cursor : ""];
const further = (a, b) => (a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1]);

/**
 * One bounded step for a DELETED student: from where the record says the last step stopped, reads and writes within `budget`.
 * Resolves { complete, counts }. A storage failure rejects; the progress made before it is kept in the record (best effort — a lost
 * progress write only repeats work that changes nothing the second time). The progress write is a compare-and-swap that never
 * re-creates a record another poll has cleared, never moves a record back, and adds this step's counts to the stored ones.
 */
async function identityRemovalStep(container, studentId, deps = {}, budget = STEP_BUDGET) {
  if (!isSafeId(studentId)) throw new Error("Unsafe student id.");
  const b = budgetOf(budget);
  const list = deps.listBlobNames || listBlobNames;
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const peek = deps.precheckDownload || dl;
  const mutate = deps.mutateJsonWithRetry || mutateJsonWithRetry;
  const nowMs = deps.now ? deps.now() : Date.now();
  const at = new Date(nowMs).toISOString();
  const stored = await dl(container, recordName(studentId));
  const record = isObject(stored) ? stored : { schemaVersion: SCHEMA_VERSION, studentId, requestedAt: at };
  let [phaseIndex, cursor] = progressOf(record);
  const before = { ...emptyCounts(), ...(isObject(record.counts) ? record.counts : {}) };
  const delta = emptyCounts();
  const total = () => Object.fromEntries(Object.keys(before).map(k => [k, Number(before[k] || 0) + Number(delta[k] || 0)]));
  let complete = false, saved = false;
  const save = async () => {
    saved = true;
    const mine = [Math.min(phaseIndex, PHASE_KEYS.length - 1), cursor];
    try {
      await mutate(container, recordName(studentId), current => {
        if (!isObject(current)) throw new Unchanged();                        // cleared by a poll that completed it: never re-create
        const theirs = progressOf(current);
        const [pi, cur] = further(mine, theirs) ? mine : theirs;
        const counts = { ...emptyCounts() };
        const base = isObject(current.counts) ? current.counts : {};
        for (const k of Object.keys(counts)) counts[k] = Number(base[k] || 0) + delta[k];
        return { ...current, schemaVersion: SCHEMA_VERSION, studentId, phase: PHASE_KEYS[pi], cursor: cur, counts, updatedAt: at };
      });
    } catch { /* the next step repeats from the last saved place */ }
  };
  const tally = (phase, outcome) => { if (outcome === "changed") { delta[phase.key]++; b.writes--; } else if (outcome === "unreadable") delta.unreadable++; };
  try {
    while (phaseIndex < PHASES.length) {
      const phase = PHASES[phaseIndex];
      const names = (await list(container, phase.prefix)).filter(n => phase.candidate(n, studentId) && n > cursor).sort();
      for (let i = 0; i < names.length;) {
        if (b.reads <= 0 || b.writes <= 0) { await save(); return { complete: false, counts: total() }; }
        if (phase.byName) {
          b.reads--;
          tally(phase, await cleanDocument(container, names[i], phase, studentId, at, deps));
          cursor = names[i++];
          continue;
        }
        // Live sessions: read a few at once; write (in name order) only those the student played in.
        const chunk = names.slice(i, i + Math.max(1, Math.min(READ_CONCURRENCY, b.reads)));   // always progresses
        b.reads -= chunk.length;
        const peeked = await mapConcurrent(chunk, READ_CONCURRENCY, n => Promise.resolve().then(() => peek(container, n)).then(value => ({ value }), error => ({ error })));
        for (let j = 0; j < chunk.length; j++) {
          if (b.writes <= 0) { await save(); return { complete: false, counts: total() }; }
          tally(phase, await cleanDocument(container, chunk[j], phase, studentId, at, deps, peeked[j]));
          cursor = chunk[j];
        }
        i += chunk.length;
      }
      phaseIndex++;
      cursor = "";
    }
    complete = true;
    return { complete: true, counts: total() };
  } finally {
    if (!complete && !saved) await save();   // a failure mid-step: keep what was done
  }
}

/** Removes the record (the removal is complete, or the record is a stale leftover of an aborted delete). → true when THIS call removed it. */
async function clearIdentityRemoval(container, studentId) {
  const r = await container.getBlobClient(recordName(studentId)).deleteIfExists();
  return !!(r && r.succeeded);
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
 * A record that is not a JSON object (not JSON at all, or JSON such as `[]`) is replaced by a fresh one, compare-and-swap on the bytes
 * read, so a record another poll replaced or progressed meanwhile is never overwritten. The deleting teacher is kept when the bytes
 * still name a safe id after "by"; otherwise the completion audit has no forTeacher. → the fresh record, or null.
 */
async function recoverRecord(container, name, studentId, at, deps) {
  const raw = await (deps.downloadBinaryOrNull || downloadBinaryOrNull)(container, name);
  if (!raw) return null;
  const text = raw.buffer.toString("utf8");
  try { const v = JSON.parse(text); if (isObject(v)) return v; } catch { /* not JSON */ }
  const named = /"by"\s*:\s*"([^"\\]{1,128})"/.exec(text);
  const by = named && ACTOR_RE.test(named[1]) ? named[1] : "";
  const fresh = { schemaVersion: SCHEMA_VERSION, studentId, requestedAt: at, ...(by ? { by } : {}), phase: PHASE_KEYS[0], cursor: "", counts: emptyCounts(), recovered: 1 };
  await (deps.uploadJsonConditional || uploadJsonConditional)(container, name, fresh, raw.etag || null);
  return fresh;
}

/** Marks a record whose step failed: it waits (doubling, at most an hour) while the other records go on. Best effort. */
async function backOff(container, studentId, nowMs, deps) {
  try {
    await (deps.mutateJsonWithRetry || mutateJsonWithRetry)(container, recordName(studentId), current => {
      if (!isObject(current)) throw new Unchanged();
      const failures = Math.max(0, Number(current.failures) || 0) + 1;
      const wait = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.min(failures - 1, 10));
      return { ...current, failures, retryAfter: new Date(nowMs + wait).toISOString() };
    });
  } catch { /* it is tried again at the next poll */ }
}

/**
 * Finishes pending removals within one call's bounded work: at most MAX_RECORDS_PER_DRAIN records looked at, starting at a rotating
 * place, sharing one budget of reads and writes. Each record is independent of the others (see INDEPENDENCE above). A record is acted
 * on only when the student's user document is known not to exist. A completed removal is claimed by deleting its record; the poll that
 * removed it audits it (system, counts only, for the teacher who deleted). Never throws for one record's failure.
 * Resolves the number of removals completed by this call.
 */
async function drainIdentityRemovals(container, deps = {}, { maxRecords = MAX_RECORDS_PER_DRAIN, budget } = {}) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const all = (await (deps.listBlobNames || listBlobNames)(container, RECORD_PREFIX)).sort();
  const nowMs = deps.now ? deps.now() : Date.now();
  const at = new Date(nowMs).toISOString();
  const b = budgetOf(budget || { writes: STEP_BUDGET, reads: DRAIN_READ_BUDGET });
  const start = all.length ? Math.floor((deps.random ? deps.random() : Math.random()) * all.length) % all.length : 0;
  const names = [...all.slice(start), ...all.slice(0, start)].slice(0, maxRecords);
  let done = 0;
  for (const name of names) {
    if (b.reads <= 0 || b.writes <= 0) break;
    const studentId = name.slice(RECORD_PREFIX.length, -".json".length);
    if (!isSafeId(studentId)) continue;
    try {
      let record;
      try { record = await dl(container, name); } catch (e) { if (!(e instanceof SyntaxError)) throw e; record = undefined; }
      if (!isObject(record)) record = await recoverRecord(container, name, studentId, at, deps);   // not JSON, or not an object
      if (!isObject(record)) continue;
      const retryAfter = Date.parse(String(record.retryAfter || ""));
      if (Number.isFinite(retryAfter) && retryAfter > nowMs) continue;
      // Fail closed: a user document that cannot be read (a storage error, not JSON) leaves the record pending.
      if (await dl(container, USER_PREFIX + studentId + ".json")) {
        const requested = Date.parse(String(record.requestedAt || ""));
        if (!Number.isFinite(requested) || nowMs - requested > STALE_RECORD_MS) await clearIdentityRemoval(container, studentId);
        continue;
      }
      let step;
      try { step = await identityRemovalStep(container, studentId, deps, b); }
      catch { await backOff(container, studentId, nowMs, deps); continue; }
      if (!step.complete) continue;
      if (!(await clearIdentityRemoval(container, studentId))) continue;    // another poll completed it (and audits it)
      done++;
      const by = typeof record.by === "string" && ACTOR_RE.test(record.by) ? record.by : "";
      const recovered = Math.max(0, Number(record.recovered) || 0);
      try {
        await (deps.recordAuditEvent || recordAuditEvent)(container, {
          actor: "system", ...(by ? { forTeacher: by } : {}), action: "student.identityRemoved", targetType: "student", targetId: studentId,
          targetLabel: "", details: { ...step.counts, ...(recovered ? { recovered } : {}), requestedAt: String(record.requestedAt || "") }
        });
      } catch { /* audit is secondary */ }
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
  RECORD_PREFIX, PLACEHOLDER_NAME, STEP_BUDGET, READ_BUDGET, DRAIN_READ_BUDGET, READ_CONCURRENCY, MAX_RECORDS_PER_DRAIN, STALE_RECORD_MS,
  RETRY_BASE_MS, recordName, PHASE_KEYS,
  withoutSubmissionIdentity, withoutSessionIdentity, withoutFeedIdentity,
  requestIdentityRemoval, identityRemovalStep, removeIdentityAfterDelete, clearIdentityRemoval, drainIdentityRemovals, batchReads
};

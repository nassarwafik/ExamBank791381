"use strict";
// Phase H1-3 (docs/enterprise-h1-3-membership-index.md; PF-06, owner decision ق8) — the PER-CLASS MEMBER INDEX and the PER-TEACHER
// CLASS INDEX, their maintenance by the writers, and their repair. Nothing READS them in this phase (H1-4 does, shadow first, then
// authoritative once the owner switches it); maintaining them is OFF unless the server setting MEMBER_INDEX_MAINTENANCE is exactly "on".
//
// Layout (each entry a POINTER set, never an authority — a reader re-reads every document it names and applies its own predicate):
//   platform/member-index/classes/<classId>.json    { schemaVersion: 1, kind: "class-members", classId, population, memberIds, pending }
//   platform/member-index/teachers/<teacherKey>.json { schemaVersion: 1, kind: "teacher-classes", teacherId, population, classIds, pending }
//   platform/member-index/state.json                 the owner's last repair and the quarantine of malformed entries (§5 of the record)
//   teacherKey = the class document's ownerId, or "@unowned" for a class without one (resolved by the reader, never at write time).
//
// POPULATION («class-references-v1»). A class entry holds every student whose document REFERENCES the class: the home class (archived or
// not), each shared class, each class of transferHistory (fromClassId) and of sharedHistory. That is a superset of the population of
// every read H1-4 targets — canonical membership (isStudentInClass), the roster with archived students (manage-students
// includeArchived=1) and the «moved out» archive of assignment results (transferHistory / sharedHistory) — so none of them loses a
// student when it switches to the index. Archiving or restoring a student changes no reference, so it costs the index nothing.
//
// THE INVARIANT («لا نتائج سلبية خاطئة»): whenever a stored user document references class X, the entry of X lists the user (and whenever
// a stored class document has owner T, the entry of T lists the class). The writer protocol, with NO lock:
//   1. STRICT ADD BEFORE COMMIT: each reference the new document gains is added to its entry by an ETag compare-and-set that ALWAYS
//      writes: the id and a PENDING token { id, token, at }. A failure fails the operation before the document is written.
//   2. The document is written conditionally on the ETag it was read with (a conflict → the whole step again, as mutateJsonWithRetry),
//      and only if less than WRITER_DEADLINE_MS passed since the first add of that attempt (else the operation fails, nothing written).
//   3. The writer's own tokens are cleared (best effort); the ids stay.
//   4. VERIFIED REMOVE AFTER COMMIT (best effort): for each reference the document lost, the remover reads the ENTRY first (its ETag),
//      refuses when a live pending token names the id, then reads the CURRENT document, refuses when it still references the key, and
//      removes the id conditionally on the entry's ETag. A writer that adds the id in between changes that ETag (step 1 always writes),
//      so the removal retries and sees it; a writer between its add and its commit holds a live token. A failure leaves an extra id (a
//      false positive), which the repair removes. A token is live for PENDING_TTL_MS; a writer never commits after WRITER_DEADLINE_MS,
//      which is far shorter, so an expired token belongs to a writer that has finished or given up (crash, time-out).
//   5. An entry that cannot be read or has the wrong shape is never taken as empty: the add throws (the operation fails), the remove
//      gives up, and the repair quarantines it (§5).
// The repair (and the rebuild from empty) runs NEXT TO the writers: it only ADDS what a complete scan found (a union), and removes an id
// only through the verified remove of step 4, which decides from the CURRENT document, never from the scan. So neither a stale scan nor
// a writer racing the repair can make it drop a member.
//
// FAIL CLOSED: maintenance off, a malformed entry, a storage error or a lost race never means «fewer members»; it means a failed write
// (nothing committed), an extra pointer, or — for the reader of H1-4 — falling back to the full scan.
//
// Phase H1-4 (docs/enterprise-h1-4-index-reads.md) — the teacher reads use the index only through api/src/lib/member-index-reads.js,
// and only while the server setting MEMBER_INDEX_READS is exactly "shadow" or "on". Two additions here serve that reader:
//   - every repair records `scanStartedAt` in `lastRepair` (the reader trusts only a settled repair whose scan began late enough);
//   - while MEMBER_INDEX_READS is "shadow" or "on", a writer that cannot maintain the index (maintenance off, or a key the index never
//     holds) first RECORDS that an unmaintained write happens (`unmaintained.lastAt` in the state document); a failure to record fails
//     the write. The reader then distrusts the index until a settled repair whose scan began after that mark. With MEMBER_INDEX_READS
//     off (the default) the writers are exactly as in H1-3.
const crypto = require("node:crypto");
const storage = require("./platform-storage");
const { sharedClassEntries, isStudentInClass, isStudentSharedIn } = require("./class-membership");

const USER_PREFIX = "platform/users/";
const CLASS_PREFIX = "platform/classes/";
const MEMBER_INDEX_PREFIX = "platform/member-index/";
const CLASS_ENTRY_PREFIX = "platform/member-index/classes/";
const TEACHER_ENTRY_PREFIX = "platform/member-index/teachers/";
const STATE_NAME = "platform/member-index/state.json";
/** The server setting that turns maintenance on. Anything but exactly "on" (absent included) is OFF. */
const MAINTENANCE_SETTING = "MEMBER_INDEX_MAINTENANCE";
/** H1-4 — the server setting of the teacher reads: exactly "shadow" or "on"; anything else (absent included) is "off". */
const READS_SETTING = "MEMBER_INDEX_READS";
const CLASS_POPULATION = "class-references-v1";
const TEACHER_POPULATION = "class-owner-v1";
const ENTRY_SCHEMA_VERSION = 1;
const MAX_ATTEMPTS = 5;
/** A pending token younger than this protects its id from every remover. */
const PENDING_TTL_MS = 15 * 60 * 1000;
/** A writer never commits later than this after its first strict add (far below PENDING_TTL_MS). */
const WRITER_DEADLINE_MS = 2 * 60 * 1000;
/** A malformed entry is replaced only by a repair whose scan began this long after the entry was first seen malformed. */
const QUARANTINE_MS = WRITER_DEADLINE_MS + 60 * 1000;
/** H1-4 — one process records an unmaintained write at most this often (the record says «at or after this time»). */
const UNMAINTAINED_MARK_THROTTLE_MS = 30 * 1000;
/**
 * H1-4 — the reader trusts a settled repair only when its scan began at least this long after the last recorded unmaintained write.
 * An unmaintained write never starts a commit later than WRITER_DEADLINE_MS after the record that covers it (its guard), and H1-3
 * already bounds one commit's flight by QUARANTINE_MS - WRITER_DEADLINE_MS; the throttle interval is added as slack for clock skew.
 */
const UNMAINTAINED_MARGIN_MS = UNMAINTAINED_MARK_THROTTLE_MS + QUARANTINE_MS;
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const TEACHER_ID = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,127}$/;
const UNOWNED_KEY = "@unowned";
const NOOP = Symbol("member-index-noop");

class MemberIndexError extends Error {
  constructor(code, message) { super(message || code); this.name = "MemberIndexError"; this.code = code; }
}

const isPlainObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = list => [...new Set(list)].sort(cmp);
const isCanonicalId = v => typeof v === "string" && SAFE_ID.test(v);
const isTeacherKey = v => v === UNOWNED_KEY || (typeof v === "string" && TEACHER_ID.test(v));
/** H1-4 — a teacher ACCOUNT key (never the reserved «@unowned»): the only tenant whose classes the teacher index can name. */
const isTeacherAccountKey = v => typeof v === "string" && TEACHER_ID.test(v);

// ------------------------------------------------------------------------------------------------------------------ the switch
/**
 * Whether the writers maintain the index. Production: the server setting MEMBER_INDEX_MAINTENANCE === "on", nothing else. Tests may
 * pass deps.memberIndex.enabled (a boolean); no request can, since deps never come from a request.
 */
function isMaintenanceEnabled(deps = {}, env = process.env) {
  const own = deps && isPlainObject(deps.memberIndex) ? deps.memberIndex : null;
  if (own && typeof own.enabled === "boolean") return own.enabled;
  return !!env && env[MAINTENANCE_SETTING] === "on";
}
const nowOf = deps => (deps && isPlainObject(deps.memberIndex) && typeof deps.memberIndex.now === "function" ? deps.memberIndex.now() : Date.now());

/**
 * H1-4 — the mode of the teacher reads: "on" or "shadow" for exactly those values of MEMBER_INDEX_READS, "off" for anything else
 * (absent, "", "ON", " on", "true" …). Tests may pass deps.memberIndexReads.mode (a string, parsed the same way); no request can.
 */
function readsModeOf(deps = {}, env = process.env) {
  const own = deps && isPlainObject(deps.memberIndexReads) ? deps.memberIndexReads : null;
  const raw = own && typeof own.mode === "string" ? own.mode : (env ? env[READS_SETTING] : undefined);
  return raw === "on" ? "on" : raw === "shadow" ? "shadow" : "off";
}

// One record per process per throttle interval (keyed by the storage location when the client names one, else by the client object).
const MARKED_BY_URL = new Map();
const MARKED_BY_CLIENT = new WeakMap();
const markKey = container => (container && typeof container.url === "string" && container.url ? container.url : null);
function lastMarkOf(container) {
  const url = markKey(container);
  if (url) return MARKED_BY_URL.get(url);
  return container && typeof container === "object" ? MARKED_BY_CLIENT.get(container) : undefined;
}
function rememberMark(container, at) {
  const url = markKey(container);
  if (url) MARKED_BY_URL.set(url, at);
  else if (container && typeof container === "object") MARKED_BY_CLIENT.set(container, at);
}
/**
 * H1-4 — records, in the state document, that an UNMAINTAINED write happens now (or that a reader saw maintenance off): `unmaintained`
 * = { lastAt } (the latest such time; never moved back). Called only while the reads are "shadow" or "on". THROWS when it cannot record
 * (the caller then fails before its own write: fail closed). At most once per UNMAINTAINED_MARK_THROTTLE_MS per process.
 */
async function recordUnmaintained(container, deps = {}) {
  const at = nowOf(deps);
  const last = lastMarkOf(container);
  if (Number.isFinite(last) && at >= last && at - last < UNMAINTAINED_MARK_THROTTLE_MS) return { recorded: false, coveredAt: last };
  await mutateState(container, s => {
    const prev = isPlainObject(s.unmaintained) && Number.isFinite(s.unmaintained.lastAt) ? s.unmaintained.lastAt : -Infinity;
    s.unmaintained = { lastAt: Math.max(prev, at) };
    return s;
  });
  rememberMark(container, at);
  return { recorded: true, coveredAt: at };
}
/**
 * A writer that cannot maintain the index: nothing at all while the reads are off (H1-3 unchanged: exactly the caller's call); otherwise
 * the strict record first, and a GUARD the write calls right before each commit attempt: it refuses once WRITER_DEADLINE_MS passed since
 * the record that covers this write, so every unmaintained commit lands within QUARANTINE_MS of a recorded time (the margin's bound).
 * → null (reads off) or the guard.
 */
async function beforeUnmaintainedWrite(container, deps) {
  if (readsModeOf(deps) === "off") return null;
  const { coveredAt } = await recordUnmaintained(container, deps);
  return () => { if (nowOf(deps) - coveredAt >= WRITER_DEADLINE_MS) throw new MemberIndexError("INDEX_WRITER_DEADLINE", "an unmaintained write passed its deadline before the commit; nothing was written"); };
}
const tokenOf = deps => (deps && isPlainObject(deps.memberIndex) && typeof deps.memberIndex.token === "function" ? deps.memberIndex.token() : crypto.randomUUID());

// ------------------------------------------------------------------------------------------------------------------ populations
/**
 * The classes a user document REFERENCES (the index population): home class, shared classes, transferHistory.fromClassId and
 * sharedHistory.classId — canonical ids only (a null, a number or a padded id is never turned into a key). Not a student → none.
 */
function classReferences(user) {
  if (!isPlainObject(user) || user.role !== "student") return [];
  const out = new Set();
  const add = v => { if (isCanonicalId(v)) out.add(v); };
  add(String(user.classId || ""));                                     // the home class, as studentClassIds reads it
  for (const entry of sharedClassEntries(user)) add(entry.classId);
  for (const t of Array.isArray(user.transferHistory) ? user.transferHistory : []) if (isPlainObject(t)) add(t.fromClassId);
  for (const h of Array.isArray(user.sharedHistory) ? user.sharedHistory : []) if (isPlainObject(h)) add(h.classId);
  return [...out].sort(cmp);
}
/** The comparator options of the index population itself. */
const INDEX_POPULATION = Object.freeze({ candidateClassIds: classReferences, memberPredicate: (user, classId) => classReferences(user).includes(classId) });

const movedOutOf = (user, classId) =>
  (Array.isArray(user.transferHistory) ? user.transferHistory : []).some(t => isPlainObject(t) && t.fromClassId === classId) ||
  (Array.isArray(user.sharedHistory) ? user.sharedHistory : []).some(h => isPlainObject(h) && h.action === "removed" && h.classId === classId);
/**
 * The population of each read H1-4 may switch, exactly as that read decides today. Each must be a subset of the index population; the
 * proof is the comparator with these predicates (every one must be `ok`).
 */
const READ_POPULATIONS = Object.freeze({
  membership: Object.freeze({ memberPredicate: (user, classId) => isStudentInClass(user, classId), candidateClassIds: classReferences }),
  rosterWithArchived: Object.freeze({ memberPredicate: (user, classId) => isPlainObject(user) && user.role === "student" && (String(user.classId || "") === classId || isStudentSharedIn(user, classId)), candidateClassIds: classReferences }),
  movedOut: Object.freeze({ memberPredicate: (user, classId) => isPlainObject(user) && user.role === "student" && !isStudentInClass(user, classId) && movedOutOf(user, classId), candidateClassIds: classReferences })
});

/** The teacher key of a class document: its stamped owner, or the reserved key; a non-canonical owner has no key (never indexed). */
function ownerKeyOf(classDoc) {
  if (!isPlainObject(classDoc)) return null;
  const owner = typeof classDoc.ownerId === "string" && classDoc.ownerId ? classDoc.ownerId : UNOWNED_KEY;
  return isTeacherKey(owner) ? owner : null;
}

// ------------------------------------------------------------------------------------------------------------------ the two indexes
const SPECS = Object.freeze({
  user: Object.freeze({
    name: "classMembers", kind: "class-members", keyField: "classId", idsField: "memberIds", population: CLASS_POPULATION,
    sourcePrefix: USER_PREFIX, entryPrefix: CLASS_ENTRY_PREFIX,
    isSourceKey: isCanonicalId, isEntryKey: isCanonicalId,
    refs: doc => classReferences(doc)
  }),
  class: Object.freeze({
    name: "teacherClasses", kind: "teacher-classes", keyField: "teacherId", idsField: "classIds", population: TEACHER_POPULATION,
    sourcePrefix: CLASS_PREFIX, entryPrefix: TEACHER_ENTRY_PREFIX,
    isSourceKey: isCanonicalId, isEntryKey: isTeacherKey,
    refs: doc => { const key = ownerKeyOf(doc); return key ? [key] : []; }
  })
});
const sourceName = (spec, key) => spec.sourcePrefix + key + ".json";
const entryName = (spec, key) => spec.entryPrefix + key + ".json";
const classEntryName = classId => entryName(SPECS.user, classId);
const teacherEntryName = key => entryName(SPECS.class, key);

const validPending = p => isPlainObject(p) && isCanonicalId(p.token) && typeof p.id === "string" && p.id !== "" && Number.isFinite(p.at);
/** A stored entry → { ids, pending }; missing → empty. Anything of another shape THROWS (fail closed: never read as empty). */
function parseEntry(spec, key, value) {
  if (value === null || value === undefined) return { ids: [], pending: [], exists: false };
  const ids = isPlainObject(value) ? value[spec.idsField] : undefined;
  const ok = isPlainObject(value) && value.schemaVersion === ENTRY_SCHEMA_VERSION && value.kind === spec.kind && value[spec.keyField] === key &&
    value.population === spec.population && Array.isArray(ids) && ids.every(isCanonicalId) &&
    (value.pending === undefined || (Array.isArray(value.pending) && value.pending.every(validPending)));
  if (!ok) throw new MemberIndexError("INDEX_ENTRY_MALFORMED", "member index entry " + entryName(spec, key) + " has an unexpected shape");
  return { ids: sortedUnique(ids), pending: value.pending || [], exists: true };
}
function entryDoc(spec, key, ids, pending) {
  return {
    schemaVersion: ENTRY_SCHEMA_VERSION, kind: spec.kind, [spec.keyField]: key, population: spec.population,
    [spec.idsField]: sortedUnique(ids),
    pending: [...pending].sort((a, b) => cmp(a.id, b.id) || cmp(a.token, b.token))
  };
}
/** A token is live until PENDING_TTL_MS after its time; one stamped in the future (a skewed clock) stays live: fail closed. */
const isLive = (p, nowMs) => nowMs - p.at < PENDING_TTL_MS;
const livePending = (pending, nowMs) => pending.filter(p => isLive(p, nowMs));

/** ETag compare-and-set of one entry with retry; `change(current)` → { ids, pending } or NOOP. Throws on anything but a conflict. */
async function casEntry(container, spec, key, change) {
  const name = entryName(spec, key);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);
    const next = change(parseEntry(spec, key, value));
    if (next === NOOP) return false;
    try { await storage.uploadJsonConditional(container, name, entryDoc(spec, key, next.ids, next.pending), etag); return true; }
    catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; }
  }
  throw new storage.StorageConflictError("member index entry " + name + ": conflict after " + MAX_ATTEMPTS + " attempts");
}

/** STRICT: the id (with a pending token) is in the entry when this returns. ALWAYS writes, so every add changes the entry's ETag. */
function strictAdd(container, spec, key, id, token, deps) {
  return casEntry(container, spec, key, cur => {
    const nowMs = nowOf(deps);
    return { ids: [...cur.ids, id], pending: [...livePending(cur.pending, nowMs), { id, token, at: nowMs }] };
  });
}

/** Best effort: drops the writer's own token (never an id). → true when the token is gone. */
async function clearToken(container, spec, key, token, deps) {
  try {
    await casEntry(container, spec, key, cur => {
      if (!cur.exists || !cur.pending.some(p => p.token === token)) return NOOP;
      return { ids: cur.ids, pending: livePending(cur.pending, nowOf(deps)).filter(p => p.token !== token) };
    });
    return true;
  } catch { return false; }
}

/**
 * VERIFIED REMOVE (best effort): drops `id` from the entry of `key` only when no live token names it and the CURRENT source document
 * (read AFTER the entry) no longer references `key`; conditional on the entry's ETag. → "removed" | "absent" | "kept" | "deferred".
 * "kept" = the document still references the key (nothing to remove); "deferred" = a live token, a malformed entry, an unreadable
 * document or a storage failure (an extra id stays for the repair). Never throws.
 */
async function verifiedRemove(container, spec, key, id, deps) {
  const name = entryName(spec, key);
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);
      if (value === null) return "absent";
      const cur = parseEntry(spec, key, value);
      if (!cur.ids.includes(id)) return "absent";
      const nowMs = nowOf(deps);
      if (cur.pending.some(p => p.id === id && isLive(p, nowMs))) return "deferred";
      const doc = await storage.downloadJsonOrNull(container, sourceName(spec, id));
      if (spec.refs(doc).includes(key)) return "kept";
      try {
        await storage.uploadJsonConditional(container, name, entryDoc(spec, key, cur.ids.filter(x => x !== id), livePending(cur.pending, nowMs)), etag);
        return "removed";
      } catch (e) { if (!storage.isConcurrencyConflict(e)) return "deferred"; }
    }
    return "deferred";
  } catch { return "deferred"; }
}

// ------------------------------------------------------------------------------------------------------------------ the writers
/** After a step: clear the writer's tokens, then verified-remove every reference the stored document may no longer have. */
async function finishStep(container, spec, key, tokens, removable, deps) {
  for (const t of tokens) await clearToken(container, spec, t.ref, t.token, deps);
  const outcome = { removed: [], deferred: [] };
  for (const ref of sortedUnique(removable)) {
    const r = await verifiedRemove(container, spec, ref, key, deps);
    if (r === "removed") outcome.removed.push(ref);
    else if (r === "deferred") outcome.deferred.push(ref);
  }
  return outcome;
}

/** Strict adds for `refs`, recording each token; then the deadline check before the commit. */
async function addAll(container, spec, key, refs, tokens, deps) {
  const startedAt = nowOf(deps);
  for (const ref of refs) {
    if (!spec.isEntryKey(ref)) continue;
    const token = tokenOf(deps);
    tokens.push({ ref, token });
    await strictAdd(container, spec, ref, key, token, deps);
  }
  if (refs.length && nowOf(deps) - startedAt >= WRITER_DEADLINE_MS) throw new MemberIndexError("INDEX_WRITER_DEADLINE", "the index writer passed its deadline before the commit; nothing was written");
}

/**
 * A read-modify-write of one source document (a user or a class) with index maintenance — mutateJsonWithRetry's contract:
 * `mutateFn(current)` gets the freshest document (or null) on every attempt and returns the next one, or throws (never retried).
 * Maintenance OFF (the default) → exactly `opts.mutate(container, name, mutateFn)` (the caller's own mutateJsonWithRetry), nothing else.
 */
async function maintainedMutate(spec, container, key, mutateFn, opts = {}) {
  const name = sourceName(spec, key);
  const deps = opts.deps || {};
  const plain = opts.mutate || storage.mutateJsonWithRetry;
  if (!isMaintenanceEnabled(deps) || !spec.isSourceKey(key)) {
    const guard = await beforeUnmaintainedWrite(container, deps);
    return guard ? plain(container, name, current => { guard(); return mutateFn(current); }) : plain(container, name, mutateFn);
  }
  const tokens = [];
  let committed = null;
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !committed; attempt++) {
      const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);
      // the references BEFORE the caller's function runs: many production mutators change `current` in place and return it
      const before = spec.refs(value);
      const next = await mutateFn(value);
      const after = spec.refs(next);
      await addAll(container, spec, key, after.filter(ref => !before.includes(ref)), tokens, deps);
      try { await storage.uploadJsonConditional(container, name, next, etag); committed = { before, after, next }; }
      catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; }
    }
    if (!committed) throw new storage.StorageConflictError("Optimistic concurrency conflict after " + MAX_ATTEMPTS + " attempts.");
    return committed.next;
  } finally {
    // committed: the references it lost, and any added in a failed attempt that the stored document does not have; not committed:
    // every attempted add (the verified remove keeps those a lost response did commit).
    const attempted = tokens.map(t => t.ref);
    const removable = committed ? [...committed.before, ...attempted].filter(ref => !committed.after.includes(ref)) : attempted;
    await finishStep(container, spec, key, tokens, removable, deps);
  }
}

/**
 * A WRITE of a new source document (`write()` is the caller's own create: uploadJson, a create-only upload …) with index maintenance.
 * Maintenance OFF → exactly `write()`. A create-only write that answers «already there» without throwing names that answer with
 * `opts.created(result)` → false; its adds are then verified-removed (kept when the existing document references the same entry).
 */
async function maintainedCreate(spec, container, key, doc, write, opts = {}) {
  const deps = opts.deps || {};
  if (!isMaintenanceEnabled(deps) || !spec.isSourceKey(key)) { const guard = await beforeUnmaintainedWrite(container, deps); if (guard) guard(); return write(); }
  const tokens = [];
  let written = false;
  try {
    await addAll(container, spec, key, spec.refs(doc), tokens, deps);
    const result = await write();
    // `opts.created(result)` = false: the caller's create-only write met an existing document and reported it without a throw
    written = typeof opts.created === "function" ? opts.created(result) === true : true;
    return result;
  } finally {
    await finishStep(container, spec, key, tokens, written ? [] : tokens.map(t => t.ref), deps);
  }
}

/** A DELETE of a source document (`remove()` is the caller's own delete) with index maintenance. Maintenance OFF → exactly `remove()`. */
async function maintainedDelete(spec, container, key, remove, opts = {}) {
  const deps = opts.deps || {};
  // H1-4: an unmaintained DELETE needs no record — a deleted document can leave only an extra id (a false positive), never a missing one
  if (!isMaintenanceEnabled(deps) || !spec.isSourceKey(key)) return remove();
  let before = [];
  try { before = spec.refs(await storage.downloadJsonOrNull(container, sourceName(spec, key))); } catch { before = []; }   // only cleanliness depends on it
  const result = await remove();
  await finishStep(container, spec, key, [], before, deps);
  return result;
}

const mutateUser = (container, userId, mutateFn, opts) => maintainedMutate(SPECS.user, container, userId, mutateFn, opts);
const createUser = (container, userId, doc, write, opts) => maintainedCreate(SPECS.user, container, userId, doc, write, opts);
const deleteUser = (container, userId, remove, opts) => maintainedDelete(SPECS.user, container, userId, remove, opts);
const mutateClass = (container, classId, mutateFn, opts) => maintainedMutate(SPECS.class, container, classId, mutateFn, opts);
const createClass = (container, classId, doc, write, opts) => maintainedCreate(SPECS.class, container, classId, doc, write, opts);
const deleteClass = (container, classId, remove, opts) => maintainedDelete(SPECS.class, container, classId, remove, opts);

/**
 * A conditional write of a source document the caller has ALREADY read (`value` with `etag`) — the legacy-ownership undo. Maintenance
 * OFF → exactly `write()`.
 */
async function maintainedConditionalWrite(spec, container, key, before, next, write, opts = {}) {
  const deps = opts.deps || {};
  if (!isMaintenanceEnabled(deps) || !spec.isSourceKey(key)) { const guard = await beforeUnmaintainedWrite(container, deps); if (guard) guard(); return write(); }
  const tokens = [];
  let written = false;
  const was = spec.refs(before), will = spec.refs(next);
  try {
    await addAll(container, spec, key, will.filter(ref => !was.includes(ref)), tokens, deps);
    const result = await write();
    written = true;
    return result;
  } finally {
    const attempted = tokens.map(t => t.ref);
    await finishStep(container, spec, key, tokens, written ? [...was, ...attempted].filter(ref => !will.includes(ref)) : attempted, deps);
  }
}
const writeClassConditional = (container, classId, before, next, write, opts) => maintainedConditionalWrite(SPECS.class, container, classId, before, next, write, opts);
const writeUserConditional = (container, userId, before, next, write, opts) => maintainedConditionalWrite(SPECS.user, container, userId, before, next, write, opts);

// ------------------------------------------------------------------------------------------------------------------ the full scan
/**
 * Every .json name under `prefix`, following the continuation token until the service says the listing ended — the caller's proof
 * that the listing is COMPLETE. A failing page throws; a token seen twice throws. (A service that ends a listing early with no token
 * cannot be detected by anyone: see the design record, known limitations.)
 */
async function listAllNames(container, prefix) {
  const names = [], seen = new Set();
  let token;
  for (;;) {
    const page = await storage.listBlobNamesPage(container, prefix, { continuationToken: token });
    names.push(...page.names);
    if (!page.continuationToken) break;
    if (seen.has(page.continuationToken)) throw new MemberIndexError("LISTING_LOOP", "the listing of " + prefix + " repeated a continuation token");
    seen.add(page.continuationToken);
    token = page.continuationToken;
  }
  return { names: sortedUnique(names), complete: true };
}

/** The records of a source prefix for the comparator: { name, id, doc } or { name, id, unreadable }. A listing failure throws. */
async function scanRecords(container, prefix) {
  const { names, complete } = await listAllNames(container, prefix);
  const docs = await storage.mapConcurrent(names, storage.getReadConcurrency(), async name => {
    const id = name.slice(prefix.length, -".json".length);
    try {
      const doc = await storage.downloadJsonOrNull(container, name);
      return doc === null ? null : { name, id, doc };
    } catch (e) {
      if (e instanceof SyntaxError) return { name, id, unreadable: "unparseable JSON" };
      throw e;                                                       // a storage error fails the scan (never a smaller school)
    }
  });
  return { records: docs.filter(Boolean), complete };
}

/** The full scan of the sources: { users, classes, complete } in the comparator's scan shape. */
async function scanSources(container) {
  const users = await scanRecords(container, USER_PREFIX);
  const classes = await scanRecords(container, CLASS_PREFIX);
  return { users: users.records, classes: classes.records, complete: users.complete && classes.complete };
}

/** The stored entries of both indexes, in the comparator's candidate shape ({ key, name, state, doc | reason, etag }). */
async function loadCandidate(container) {
  const out = { classMembers: [], teacherClasses: [] };
  for (const spec of [SPECS.user, SPECS.class]) {
    const { names } = await listAllNames(container, spec.entryPrefix);
    const entries = await storage.mapConcurrent(names, storage.getReadConcurrency(), async name => {
      const key = name.slice(spec.entryPrefix.length, -".json".length);
      try {
        const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);
        return value === null ? null : { key, name, state: "ok", doc: value, etag };
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        return { key, name, state: "unreadable", reason: "unparseable JSON", etag: await storage.blobEtagOrNull(container, name) };
      }
    });
    out[spec.name] = entries.filter(Boolean);
  }
  return out;
}

/** The desired ids per key from a scan: class → users referencing it, teacher key → classes it owns. */
function desiredFrom(scan) {
  const want = { classMembers: new Map(), teacherClasses: new Map() };
  const add = (map, key, id) => { if (!map.has(key)) map.set(key, new Set()); if (id !== undefined) map.get(key).add(id); };
  const issues = [];
  add(want.teacherClasses, UNOWNED_KEY);                             // H1-4: «@unowned» always has an entry, empty when no class lacks an owner
  for (const rec of scan.users) {
    if (!rec.doc) { issues.push({ kind: "unreadableUser", name: rec.name }); continue; }
    if (rec.doc.userId !== rec.id || !isCanonicalId(rec.id)) { if (rec.doc.role === "student") issues.push({ kind: "userIdentity", name: rec.name }); continue; }
    for (const classId of classReferences(rec.doc)) add(want.classMembers, classId, rec.id);
  }
  for (const rec of scan.classes) {
    if (!rec.doc) { issues.push({ kind: "unreadableClass", name: rec.name }); continue; }
    if (rec.doc.classId !== rec.id || !isCanonicalId(rec.id)) { issues.push({ kind: "classIdentity", name: rec.name }); continue; }
    add(want.classMembers, rec.id);                                  // a class with no member: an EMPTY entry (H1-4: a missing one is a fallback)
    const key = ownerKeyOf(rec.doc);
    if (key) add(want.teacherClasses, key, rec.id); else issues.push({ kind: "nonCanonicalOwner", name: rec.name });
  }
  return { want, issues };
}

// ------------------------------------------------------------------------------------------------------------------ the repair
const emptyState = () => ({ schemaVersion: 1, kind: "member-index-state", quarantine: {}, lastRepair: null });
function parseState(value) {
  if (value === null || value === undefined) return emptyState();
  if (!isPlainObject(value) || value.schemaVersion !== 1 || value.kind !== "member-index-state" || !isPlainObject(value.quarantine)) throw new MemberIndexError("INDEX_STATE_MALFORMED", "the member index state document has an unexpected shape");
  return value;
}
async function readState(container) {
  const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, STATE_NAME);
  return { state: parseState(value), etag };
}
async function mutateState(container, change) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { state, etag } = await readState(container);
    const next = change(JSON.parse(JSON.stringify(state)));
    try { await storage.uploadJsonConditional(container, STATE_NAME, next, etag); return next; }
    catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; }
  }
  throw new storage.StorageConflictError("member index state: conflict after " + MAX_ATTEMPTS + " attempts");
}

/**
 * The OWNER's repair, which is also the rebuild from empty. DRY RUN by default (`apply !== true`): reads and reports only. With
 * `apply: true` (refused while maintenance is off — an index nobody maintains would be stale at once):
 *   - every id the complete scan finds and an entry lacks is ADDED (a union, never a replacement);
 *   - every id an entry has and the scan does not is put through the VERIFIED REMOVE (it decides from the current document);
 *   - expired pending tokens are pruned;
 *   - a malformed entry is QUARANTINED: recorded (first seen, its ETag) the first time; replaced by the scan's ids only by a later run
 *     whose scan began QUARANTINE_MS after it was first seen (every writer that added before the damage has committed or given up by
 *     then, and every writer since was refused by the malformed entry), and only if the entry has not changed meanwhile.
 * A listing or storage failure before the writes stops the repair with nothing written. → the report (counts and keys only).
 * The state's `lastRepair` says whether the index is SETTLED: `complete`, and no re-check owed. A repair that added ids owes one
 * (`recheckNotBefore` = its time + `recheckAfterMs`): only a later complete repair whose scan began at or after that time, and that
 * added nothing, settles the index. `complete` alone is never enough for a read (H1-4).
 */
async function repairMemberIndex(container, { apply = false, deps = {} } = {}) {
  const live = apply === true;
  if (live && !isMaintenanceEnabled(deps)) throw new MemberIndexError("MAINTENANCE_OFF", "turn MEMBER_INDEX_MAINTENANCE on before building the index");
  const scanStartedAt = nowOf(deps);
  const scan = await scanSources(container);                          // throws on a failed listing: nothing written
  const candidate = await loadCandidate(container);
  const observedAt = nowOf(deps);                                     // a damaged entry was damaged no later than this
  const { want, issues } = desiredFrom(scan);
  const { state } = await readState(container);
  const report = {
    schemaVersion: 1, mode: live ? "apply" : "dryRun", population: CLASS_POPULATION,
    scan: { users: scan.users.length, classes: scan.classes.length, complete: scan.complete, issues: issues.length },
    indexes: {}, quarantine: { recorded: [], waiting: [], replaceable: [], replaced: [] }, recheckAfterMs: 0
  };
  const quarantineChanges = { set: {}, drop: [] };
  for (const spec of [SPECS.user, SPECS.class]) {
    const wanted = want[spec.name];
    const stored = new Map(candidate[spec.name].map(e => [e.key, e]));
    const counts = { keys: 0, entries: stored.size, missingIds: 0, added: 0, extraIds: 0, removed: 0, kept: 0, deferred: 0, malformed: 0, prunedTokens: 0, created: 0 };
    const keys = sortedUnique([...wanted.keys(), ...stored.keys()]);
    for (const key of keys) {
      counts.keys++;
      const entry = stored.get(key);
      const target = [...(wanted.get(key) || [])];
      if (!spec.isEntryKey(key)) { counts.malformed++; continue; }    // a stored name that is not a canonical key: reported, never read
      let cur;
      try { cur = entry ? (entry.state === "ok" ? parseEntry(spec, key, entry.doc) : null) : { ids: [], pending: [], exists: false }; } catch { cur = null; }
      if (cur === null) {
        counts.malformed++;
        const name = entryName(spec, key), seen = state.quarantine[name];
        const etag = entry && entry.etag ? entry.etag : "";
        if (!seen || !etag || seen.etag !== etag) { report.quarantine.recorded.push(name); if (etag) quarantineChanges.set[name] = { firstSeenAt: observedAt, etag }; continue; }
        if (scanStartedAt - seen.firstSeenAt < QUARANTINE_MS) { report.quarantine.waiting.push(name); continue; }
        if (!live) { report.quarantine.replaceable.push(name); continue; }
        // replaced only while it is still the very blob first seen (its ETag), by the ids of a scan that began after the quarantine
        try {
          await storage.uploadJsonConditional(container, name, entryDoc(spec, key, target, []), etag);
          report.quarantine.replaced.push(name); quarantineChanges.drop.push(name);
        } catch { report.quarantine.waiting.push(name); }
        continue;
      }
      if (state.quarantine[entryName(spec, key)]) quarantineChanges.drop.push(entryName(spec, key));   // readable again: no longer quarantined
      const missing = target.filter(id => !cur.ids.includes(id));
      const extra = cur.ids.filter(id => !target.includes(id));
      const expired = cur.pending.filter(p => !isLive(p, nowOf(deps))).length;
      counts.missingIds += missing.length;
      counts.extraIds += extra.length;
      if (!live) continue;
      // H1-4: a wanted key with NO entry gets one, empty if need be — the reads treat a missing entry as unknown (a fallback), never as empty
      const create = !cur.exists && wanted.has(key);
      if (create) counts.created++;
      if (missing.length || expired || create) {
        await casEntry(container, spec, key, now => ({ ids: [...now.ids, ...missing], pending: livePending(now.pending, nowOf(deps)) }));
        counts.added += missing.length;
        counts.prunedTokens += expired;
        if (missing.length) report.recheckAfterMs = QUARANTINE_MS;
      }
      for (const id of extra) {
        const r = await verifiedRemove(container, spec, key, id, deps);
        if (r === "removed" || r === "absent") counts.removed++; else if (r === "kept") counts.kept++; else counts.deferred++;
      }
    }
    report.indexes[spec.name] = counts;
  }
  if (live) {
    const at = nowOf(deps);
    const deferred = report.indexes.classMembers.deferred + report.indexes.teacherClasses.deferred;
    await mutateState(container, s => {
      for (const [name, rec] of Object.entries(quarantineChanges.set)) s.quarantine[name] = rec;
      for (const name of quarantineChanges.drop) delete s.quarantine[name];
      const complete = scan.complete && !issues.length && !deferred && !report.quarantine.recorded.length && !report.quarantine.waiting.length;
      // a re-check owed by an earlier repair stays owed until a repair whose scan began at or after its time (Review Fix 1, L4)
      const owed = s.lastRepair && Number.isFinite(s.lastRepair.recheckNotBefore) && s.lastRepair.recheckNotBefore > scanStartedAt ? s.lastRepair.recheckNotBefore : 0;
      const recheckNotBefore = Math.max(report.recheckAfterMs ? at + report.recheckAfterMs : 0, owed);
      // H1-4: scanStartedAt — the reader trusts a settled repair only when its scan began after the last unmaintained write (+ margin)
      s.lastRepair = { at, scanStartedAt, complete, users: scan.users.length, classes: scan.classes.length, recheckAfterMs: report.recheckAfterMs, recheckNotBefore, settled: complete && recheckNotBefore === 0 };
      return s;
    });
  }
  return report;
}

/**
 * The read-only VERIFICATION: a complete scan and the stored entries, compared by the H1-2 comparator for the index population (must
 * be EQUIVALENT, or SAFE_WITH_EXTRAS while extra ids wait for a repair) and for each read population (each must be `ok`).
 */
async function verifyMemberIndex(container) {
  const { computeMembershipTruth, compareMembershipIndex } = require("./index-safety/membership-index-comparator");
  const scan = await scanSources(container);
  const candidate = await loadCandidate(container);
  const strip = list => list.map(({ etag: _etag, ...entry }) => entry);
  const cand = { classMembers: strip(candidate.classMembers), teacherClasses: strip(candidate.teacherClasses) };
  const verdict = options => compareMembershipIndex(computeMembershipTruth(scan, { ...options, requireCompleteListing: true }), cand);
  const index = verdict(INDEX_POPULATION);
  const reads = {};
  for (const [name, options] of Object.entries(READ_POPULATIONS)) reads[name] = verdict(options);
  return { index, reads, ok: index.ok && Object.values(reads).every(r => r.ok) };
}

module.exports = {
  USER_PREFIX, CLASS_PREFIX, MEMBER_INDEX_PREFIX, CLASS_ENTRY_PREFIX, TEACHER_ENTRY_PREFIX, STATE_NAME, MAINTENANCE_SETTING,
  CLASS_POPULATION, TEACHER_POPULATION, PENDING_TTL_MS, WRITER_DEADLINE_MS, QUARANTINE_MS, UNOWNED_KEY, MAX_ATTEMPTS, SPECS,
  MemberIndexError, isMaintenanceEnabled, classReferences, ownerKeyOf, INDEX_POPULATION, READ_POPULATIONS,
  READS_SETTING, UNMAINTAINED_MARK_THROTTLE_MS, UNMAINTAINED_MARGIN_MS, readsModeOf, recordUnmaintained, isCanonicalId, isTeacherAccountKey, parseState,
  classEntryName, teacherEntryName, parseEntry, entryDoc, strictAdd, clearToken, verifiedRemove,
  mutateUser, createUser, deleteUser, mutateClass, createClass, deleteClass, writeClassConditional, writeUserConditional,
  listAllNames, scanSources, loadCandidate, desiredFrom, readState, repairMemberIndex, verifyMemberIndex
};

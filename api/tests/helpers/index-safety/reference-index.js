"use strict";
// Phase H1-2 (docs/enterprise-h1-2-index-safety-framework.md §6) — the REFERENCE INDEX: a small model of a per-class members index and
// a per-teacher classes index, kept by the writers, used ONLY by the framework's own tests. It is not H1-3's index and nothing in
// api/src uses it. It exists so the framework is proven on a real writer protocol, and so the mutation campaign
// (scripts/mutate-h12.mjs) has an index into which to plant defects that the comparator must catch.
//
// Layout (a proposal H1-3 may change; the comparator only sees the candidate entries):
//   platform/member-index/classes/<classId>.json    { schemaVersion: 1, kind: "class-members", classId, memberIds: [userId] }
//   platform/member-index/teachers/<teacherKey>.json { schemaVersion: 1, kind: "teacher-classes", teacherId, classIds: [classId] }
//   teacherKey = the class's ownerId, or "@unowned" for a class without an owner.
//
// The writer protocol that keeps «no false negative» true after EVERY storage step:
//   1. a per-user lock (per-class for a class operation), so two writers of the same document never interleave;
//   2. STRICT ADD BEFORE COMMIT: every class the user joins (every teacher a class moves to) is added to the index first, by an ETag
//      compare-and-set with retry; if that fails, the operation fails and the user document is not written;
//   3. the user (class) document is written, conditionally on the ETag it was read with;
//   4. BEST-EFFORT REMOVE AFTER COMMIT: every class the user left is removed from the index; a failure only leaves an extra id (a
//      false positive), which the repair removes;
//   5. an index entry that cannot be read is never taken as empty: the compare-and-set throws and the operation fails.
const { downloadJsonWithEtagOrNull, uploadJsonConditional, uploadJson, deleteBlobConditional, deleteBlob, listJson, listBlobNames, isConcurrencyConflict, StorageConflictError } = require("../../../src/lib/platform-storage.js");
const { isStudentInClass, studentClassIds } = require("../../../src/lib/class-membership.js");
const { UNOWNED_KEY } = require("../../../src/lib/index-safety/membership-index-comparator.js");
const { USER_PREFIX, CLASS_PREFIX, AT, userBlob, classBlob, studentDoc, classDoc } = require("./world.js");

const INDEX_PREFIX = "platform/member-index/";
const CLASS_INDEX = INDEX_PREFIX + "classes/";
const TEACHER_INDEX = INDEX_PREFIX + "teachers/";
const LOCK_PREFIX = INDEX_PREFIX + "locks/";
const MAX_ATTEMPTS = 5;
const NOOP = Symbol("noop");

class OperationRefused extends Error {
  constructor(code) { super(code); this.code = code; }
}

/** Request input is trimmed by the writer before it is stored or used as a key. */
const keyOf = value => String(value ?? "").trim();
const teacherKeyOf = ownerId => (typeof ownerId === "string" && ownerId ? ownerId : UNOWNED_KEY);
/** The classes a user document makes its student a member of (the same predicate as the full scan). */
const memberClasses = user => (user ? studentClassIds(user).filter(classId => isStudentInClass(user, classId)) : []);
const classEntryName = classId => CLASS_INDEX + classId + ".json";
const teacherEntryName = key => TEACHER_INDEX + key + ".json";
const sortedUnique = ids => [...new Set(ids)].sort();
const classEntry = (classId, ids) => ({ schemaVersion: 1, kind: "class-members", classId, memberIds: sortedUnique(ids) });
const teacherEntry = (key, ids) => ({ schemaVersion: 1, kind: "teacher-classes", teacherId: key, classIds: sortedUnique(ids) });

/** The ids of a stored entry; an entry of the wrong shape is refused (fail closed), never read as empty. */
function idsOf(current, field) {
  if (current === null || current === undefined) return [];
  if (!current || typeof current !== "object" || !Array.isArray(current[field])) throw new OperationRefused("INDEX_ENTRY_MALFORMED");
  return current[field];
}

/** ETag compare-and-set of one entry with retry; `mutate(current)` returns the next document or NOOP. */
async function casEntry(container, name, mutate) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { value, etag } = await downloadJsonWithEtagOrNull(container, name);
    const next = mutate(value);
    if (next === NOOP) return false;
    try { await uploadJsonConditional(container, name, next, etag); return true; } catch (e) { if (!isConcurrencyConflict(e)) throw e; }
  }
  throw new StorageConflictError("index entry " + name + ": conflict after " + MAX_ATTEMPTS + " attempts");
}

/** STRICT: the id is in the entry when this returns; any failure throws. */
function addToEntry(container, name, build, key, field, id) {
  return casEntry(container, name, current => {
    const ids = idsOf(current, field);
    if (ids.includes(id)) return NOOP;
    return build(key, [...ids, id]);
  });
}

/** BEST EFFORT: removes the id; a failure leaves it (a false positive) and is reported as deferred, never thrown. */
async function removeFromEntry(container, name, build, key, field, id) {
  try {
    await casEntry(container, name, current => {
      if (current === null) return NOOP;
      const ids = idsOf(current, field);
      if (!ids.includes(id)) return NOOP;
      return build(key, ids.filter(x => x !== id));
    });
    return true;
  } catch {
    return false;
  }
}

async function withLock(container, name, fn) {
  const lease = container.getBlobClient(LOCK_PREFIX + name).getBlobLeaseClient();
  await lease.acquireLease();
  try { return await fn(); } finally { await lease.releaseLease(); }
}

/** One change of one user document under the protocol above. `change(before)` → the next document, null (delete) or NOOP. */
function changeUser(container, userId, change) {
  return withLock(container, "user-" + userId, async () => {
    const { value: before, etag } = await downloadJsonWithEtagOrNull(container, userBlob(userId));
    const after = change(before);
    if (after === NOOP) return { changed: false };
    const was = memberClasses(before), will = memberClasses(after);
    const adds = will.filter(classId => !was.includes(classId));
    const removes = was.filter(classId => !will.includes(classId));
    for (const classId of adds) await addToEntry(container, classEntryName(classId), classEntry, classId, "memberIds", userId);
    if (after === null) await deleteBlobConditional(container, userBlob(userId), etag);
    else await uploadJsonConditional(container, userBlob(userId), after, etag);
    const deferred = [];
    for (const classId of removes) if (!(await removeFromEntry(container, classEntryName(classId), classEntry, classId, "memberIds", userId))) deferred.push(classId);
    return { changed: true, adds, removes, deferred };
  });
}

/** One change of one class's owner under the same protocol, for the teacher index. */
function changeClassOwner(container, classId, create, to) {
  return withLock(container, "class-" + classId, async () => {
    const { value: before, etag } = await downloadJsonWithEtagOrNull(container, classBlob(classId));
    if (create ? before !== null : before === null) throw new OperationRefused(create ? "CLASS_EXISTS" : "CLASS_NOT_FOUND");
    const from = create ? null : teacherKeyOf(before.ownerId);
    const target = teacherKeyOf(to);
    if (from === target) return { changed: false };
    await addToEntry(container, teacherEntryName(target), teacherEntry, target, "classIds", classId);
    const after = create ? classDoc({ classId, ownerId: to, n: 0 }) : { ...before, ...(to ? { ownerId: to } : {}), updatedAt: AT };
    await uploadJsonConditional(container, classBlob(classId), after, etag);
    const deferred = from !== null && !(await removeFromEntry(container, teacherEntryName(from), teacherEntry, from, "classIds", classId)) ? [from] : [];
    return { changed: true, deferred };
  });
}

const requireUser = before => { if (!before) throw new OperationRefused("NOT_FOUND"); return before; };
const withoutShared = (doc, classId) => {
  const shared = (doc.sharedClasses || []).filter(s => s && s.classId !== classId);
  const out = { ...doc, updatedAt: AT };
  if (shared.length) out.sharedClasses = shared; else delete out.sharedClasses;
  return out;
};

/** The writer operations of world.generateHistory, each through the protocol. */
async function apply(container, op) {
  switch (op.type) {
    case "create":
    case "readd": {
      const classId = keyOf(op.classId);
      return changeUser(container, op.userId, before => { if (before) throw new OperationRefused("EXISTS"); return studentDoc({ userId: op.userId, classId, n: op.n }); });
    }
    case "move": {
      const to = keyOf(op.to);
      return changeUser(container, op.userId, before => { const u = requireUser(before); return u.classId === to ? NOOP : { ...withoutShared(u, to), classId: to }; });
    }
    case "archive": case "unarchive":
      return changeUser(container, op.userId, before => ({ ...requireUser(before), archived: op.type === "archive", updatedAt: AT }));
    case "disable": case "enable":
      return changeUser(container, op.userId, before => ({ ...requireUser(before), active: op.type === "enable", updatedAt: AT }));
    case "delete":
      return changeUser(container, op.userId, before => { requireUser(before); return null; });
    case "shareIn": {
      const classId = keyOf(op.classId);
      return changeUser(container, op.userId, before => {
        const u = requireUser(before);
        if (u.classId === classId || (u.sharedClasses || []).some(s => s && s.classId === classId)) return NOOP;
        return { ...u, sharedClasses: [...(u.sharedClasses || []), { classId, addedAt: AT, addedBy: "owner-synthetic" }], updatedAt: AT };
      });
    }
    case "unshare":
      return changeUser(container, op.userId, before => withoutShared(requireUser(before), keyOf(op.classId)));
    case "createClass":
      return changeClassOwner(container, keyOf(op.classId), true, op.ownerId || null);
    case "transferClass":
      return changeClassOwner(container, keyOf(op.classId), false, keyOf(op.to));
    case "bulkImport": {
      // One batch: every new id is added to the class entry in ONE compare-and-set, then the documents are created one by one.
      // A failure part-way leaves ids without a document: false positives only.
      const classId = keyOf(op.classId);
      await casEntry(container, classEntryName(classId), current => classEntry(classId, [...idsOf(current, "memberIds"), ...op.students.map(s => s.userId)]));
      for (const s of op.students) await uploadJsonConditional(container, userBlob(s.userId), studentDoc({ userId: s.userId, classId, n: s.n }), null);
      return { changed: true };
    }
    case "bulkMove": {
      const to = keyOf(op.to);
      for (const userId of op.userIds) await changeUser(container, userId, before => { const u = requireUser(before); return u.classId === to ? NOOP : { ...withoutShared(u, to), classId: to }; });
      return { changed: true };
    }
    default:
      throw new OperationRefused("UNKNOWN_OPERATION");
  }
}

/**
 * The repair (and the bootstrap): with NO writer running, every entry is set to the full scan, and entries the scan does not know
 * are deleted. Never run next to a writer — H1-3 owns the concurrent repair.
 */
async function rebuild(container) {
  const users = await listJson(container, USER_PREFIX), classes = await listJson(container, CLASS_PREFIX);
  const members = new Map(), teachers = new Map();
  const add = (map, key, id) => { if (!map.has(key)) map.set(key, []); map.get(key).push(id); };
  for (const u of users) for (const classId of memberClasses(u)) add(members, classId, u.userId);
  for (const c of classes) add(teachers, teacherKeyOf(c.ownerId), c.classId);
  const wanted = new Set();
  for (const [classId, ids] of members) { wanted.add(classEntryName(classId)); await uploadJson(container, classEntryName(classId), classEntry(classId, ids)); }
  for (const [key, ids] of teachers) { wanted.add(teacherEntryName(key)); await uploadJson(container, teacherEntryName(key), teacherEntry(key, ids)); }
  for (const name of [...await listBlobNames(container, CLASS_INDEX), ...await listBlobNames(container, TEACHER_INDEX)]) if (!wanted.has(name)) await deleteBlob(container, name);
}

/**
 * The candidate the comparator checks: every stored entry, keyed by WHERE it is stored.
 * Hotfix H1-3 test cost — an entry is parsed once per (ETag, stored bytes) of its blob, per store, and the same entry object is handed
 * again while neither changes (the oracle's memo, scenario-runner.js createChecker, reuses a verdict only for the same objects).
 */
const candidateCaches = new WeakMap();
function loadCandidate(memory) {
  let cache = candidateCaches.get(memory);
  if (!cache) { cache = new Map(); candidateCaches.set(memory, cache); }
  const out = { classMembers: [], teacherClasses: [] };
  for (const [name, entry] of memory.store) {
    const prefix = name.startsWith(CLASS_INDEX) ? CLASS_INDEX : name.startsWith(TEACHER_INDEX) ? TEACHER_INDEX : null;
    if (!prefix || !name.endsWith(".json")) continue;
    const list = prefix === CLASS_INDEX ? out.classMembers : out.teacherClasses;
    const kept = cache.get(name);
    if (kept && kept.etag === entry.etag && kept.content === entry.content) { list.push(kept.item); continue; }
    const target = { push: item => { cache.set(name, { etag: entry.etag, content: entry.content, item }); list.push(item); } };
    const key = name.slice(prefix.length, -".json".length);
    let doc;
    try { doc = JSON.parse(entry.content.toString("utf8")); } catch { target.push({ key, name, state: "unreadable", reason: "unparseable JSON" }); continue; }
    target.push({ key, name, state: "ok", doc });
  }
  return out;
}

const referenceIndex = { name: "reference-index", apply, rebuild, loadCandidate };

module.exports = { referenceIndex, INDEX_PREFIX, CLASS_INDEX, TEACHER_INDEX, classEntryName, teacherEntryName, classEntry, teacherEntry, memberClasses, OperationRefused };

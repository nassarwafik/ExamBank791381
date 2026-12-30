"use strict";
// Phase H1-3 (docs/enterprise-h1-3-membership-index.md §8) — the INDEX ADAPTER that connects the H1-2 scenario runner to H1-3's REAL
// index library (api/src/lib/member-index.js). Each synthetic operation is the document change of its production writer, made through
// the library's maintained writers (mutateUser / createUser / deleteUser / mutateClass / createClass / deleteClass) exactly as the
// wired production call sites make it; the real production functions themselves are driven by api/tests/member-index-handlers-h13.test.js.
//
//   createH13Adapter({ clock })   → { name, apply(container, op), rebuild(container), loadCandidate(memory), deps }
//   generateH13History(world, …)  → the H1-2 history plus the writers H1-2 did not model (design record H1-2 §13 item 7): a teacher
//                                   transfer of a student (transferHistory) and its withdrawal, a class renamed, archived, deleted and
//                                   left without an owner, a repair running among the writers, and a late (replayed) removal.
// Synthetic data only.
const storage = require("../../../src/lib/platform-storage.js");
const MI = require("../../../src/lib/member-index.js");
const { sharedClassIds, sharedClassEntries } = require("../../../src/lib/class-membership.js");
const { AT, userBlob, classBlob, studentDoc, classDoc, createRng, generateHistory } = require("./world.js");

class Refused extends Error { constructor(code) { super(code); this.code = code; } }
const keyOf = value => String(value ?? "").trim();
const requireUser = cur => { if (!cur || cur.role !== "student") throw new Refused("NOT_FOUND"); return cur; };
const withoutShared = (doc, classId) => {
  const out = { ...doc, updatedAt: AT };
  const shared = sharedClassEntries(doc).filter(e => e.classId !== classId);
  if (shared.length) out.sharedClasses = shared; else delete out.sharedClasses;
  return out;
};

function createH13Adapter({ clock } = {}) {
  let serial = 0;
  const deps = { memberIndex: { enabled: true, now: () => (clock ? clock.now() : Date.UTC(2026, 0, 5, 8)), token: () => "tok-" + String(++serial).padStart(6, "0") } };
  const opts = { deps };
  const mutateUser = (c, userId, fn) => MI.mutateUser(c, userId, fn, opts);
  const mutateClass = (c, classId, fn) => MI.mutateClass(c, classId, fn, opts);
  const createUser = (c, userId, doc) => MI.createUser(c, userId, doc, () => storage.uploadJsonConditional(c, userBlob(userId), doc, null), opts);

  async function apply(c, op) {
    switch (op.type) {
      case "create": case "readd": {
        await createUser(c, op.userId, studentDoc({ userId: op.userId, classId: keyOf(op.classId), n: op.n }));
        return { changed: true };
      }
      case "move": {                                                  // manage-students moveStudent / the edit form
        const to = keyOf(op.to);
        await mutateUser(c, op.userId, cur => { const u = requireUser(cur); if (u.classId === to) throw new Refused("SAME_CLASS"); return { ...withoutShared(u, to), classId: to }; });
        return { changed: true };
      }
      case "transfer": {                                              // teacher-transfer transferStudent
        const to = keyOf(op.to);
        await mutateUser(c, op.userId, cur => {
          const u = requireUser(cur);
          if (u.classId === to) throw new Refused("SAME_CLASS");
          const history = Array.isArray(u.transferHistory) ? u.transferHistory : [];
          return { ...withoutShared(u, to), classId: to, transferHistory: [...history, { fromClassId: u.classId, toClassId: to, at: AT, by: "owner-synthetic" }] };
        });
        return { changed: true };
      }
      case "withdraw": {                                              // teacher-transfer's withdrawal (QA2-8): the last transfer undone
        await mutateUser(c, op.userId, cur => {
          const u = requireUser(cur), history = Array.isArray(u.transferHistory) ? u.transferHistory : [];
          const last = history[history.length - 1];
          if (!last || last.toClassId !== u.classId) throw new Refused("NOTHING_TO_WITHDRAW");
          return { ...u, classId: last.fromClassId, transferHistory: history.slice(0, -1), updatedAt: AT };
        });
        return { changed: true };
      }
      case "archive": case "unarchive":
        await mutateUser(c, op.userId, cur => ({ ...requireUser(cur), archived: op.type === "archive", updatedAt: AT }));
        return { changed: true };
      case "disable": case "enable":
        await mutateUser(c, op.userId, cur => ({ ...requireUser(cur), active: op.type === "enable", updatedAt: AT }));
        return { changed: true };
      case "delete":                                                  // manage-students deleteStudent (an unconditional delete)
        await MI.deleteUser(c, op.userId, () => c.getBlobClient(userBlob(op.userId)).deleteIfExists(), opts);
        return { changed: true };
      case "shareIn": {                                               // shared-enrollment enrollStudents
        const classId = keyOf(op.classId);
        await mutateUser(c, op.userId, cur => {
          const u = requireUser(cur);
          if (u.classId === classId || sharedClassIds(u).includes(classId)) throw new Refused("ALREADY");
          return { ...u, sharedClasses: [...sharedClassEntries(u), { classId, addedAt: AT, addedBy: "owner-synthetic" }], sharedHistory: [...(u.sharedHistory || []), { classId, action: "added", at: AT, by: "owner-synthetic" }], updatedAt: AT };
        });
        return { changed: true };
      }
      case "unshare": {                                               // shared-enrollment unenrollStudent
        const classId = keyOf(op.classId);
        await mutateUser(c, op.userId, cur => {
          const u = requireUser(cur);
          if (!sharedClassIds(u).includes(classId)) throw new Refused("NOT_SHARED_HERE");
          return { ...withoutShared(u, classId), sharedHistory: [...(u.sharedHistory || []), { classId, action: "removed", at: AT, by: "owner-synthetic" }] };
        });
        return { changed: true };
      }
      case "createClass": {                                           // manage-classrooms / owner-classes / bagrut-build create
        const classId = keyOf(op.classId), doc = classDoc({ classId, ownerId: op.ownerId || null, n: op.n });
        await MI.createClass(c, classId, doc, () => storage.uploadJsonConditional(c, classBlob(classId), doc, null), opts);
        return { changed: true };
      }
      case "transferClass": {                                         // teacher-transfer transferClass / legacy-ownership assign
        const to = keyOf(op.to);
        await mutateClass(c, keyOf(op.classId), cur => {
          if (!cur) throw new Refused("CLASS_NOT_FOUND");
          return { ...cur, ownerId: to, ownerHistory: [...(cur.ownerHistory || []), { from: cur.ownerId || null, to, at: AT }], updatedAt: AT };
        });
        return { changed: true };
      }
      case "unownClass":                                              // legacy-ownership undo: the class goes back to no owner
        await mutateClass(c, keyOf(op.classId), cur => { if (!cur) throw new Refused("CLASS_NOT_FOUND"); const next = { ...cur, updatedAt: AT }; delete next.ownerId; return next; });
        return { changed: true };
      case "renameClass": case "archiveClass":                        // manage-classrooms update / archive: the owner is kept
        await mutateClass(c, keyOf(op.classId), cur => { if (!cur) throw new Refused("CLASS_NOT_FOUND"); return op.type === "renameClass" ? { ...cur, name: "صف معاد تسميته " + op.n, updatedAt: AT } : { ...cur, status: "archived", active: false, updatedAt: AT }; });
        return { changed: true };
      case "deleteClass":                                             // bagrut-build's rollback of a class it just created
        await MI.deleteClass(c, keyOf(op.classId), () => storage.deleteBlob(c, classBlob(keyOf(op.classId))), opts);
        return { changed: true };
      case "bulkImport": {                                            // importStudentsToClass: one create after another
        for (const s of op.students) await createUser(c, s.userId, studentDoc({ userId: s.userId, classId: keyOf(op.classId), n: s.n }));
        return { changed: true };
      }
      case "bulkMove": {
        const to = keyOf(op.to);
        for (const userId of op.userIds) await mutateUser(c, userId, cur => { const u = requireUser(cur); return u.classId === to ? u : { ...withoutShared(u, to), classId: to }; });
        return { changed: true };
      }
      case "repair":                                                  // the owner's repair, running among the writers
        return { changed: true, report: summarize(await MI.repairMemberIndex(c, { apply: true, deps })) };
      case "lateRemove":                                              // a removal event replayed late (after a re-add)
        return { changed: true, result: await MI.verifiedRemove(c, MI.SPECS.user, keyOf(op.classId), op.userId, deps) };
      default:
        throw new Refused("UNKNOWN_OPERATION");
    }
  }

  const rebuild = c => MI.repairMemberIndex(c, { apply: true, deps });

  /** The candidate the comparator checks: every stored entry, keyed by WHERE it is stored (read straight from the store). */
  function loadCandidate(memory) {
    const out = { classMembers: [], teacherClasses: [] };
    for (const [name, entry] of memory.store) {
      const prefix = name.startsWith(MI.CLASS_ENTRY_PREFIX) ? MI.CLASS_ENTRY_PREFIX : name.startsWith(MI.TEACHER_ENTRY_PREFIX) ? MI.TEACHER_ENTRY_PREFIX : null;
      if (!prefix || !name.endsWith(".json")) continue;
      const target = prefix === MI.CLASS_ENTRY_PREFIX ? out.classMembers : out.teacherClasses;
      const key = name.slice(prefix.length, -".json".length);
      let doc;
      try { doc = JSON.parse(entry.content.toString("utf8")); } catch { target.push({ key, name, state: "unreadable", reason: "unparseable JSON" }); continue; }
      target.push({ key, name, state: "ok", doc });
    }
    return out;
  }
  return { name: "h13-member-index", apply, rebuild, loadCandidate, deps };
}
const summarize = r => ({ quarantine: r.quarantine, recheckAfterMs: r.recheckAfterMs, classMembers: r.indexes.classMembers, teacherClasses: r.indexes.teacherClasses });

/**
 * The H1-2 history plus the writers it did not model: some moves become teacher transfers (and some of those are withdrawn), and class
 * renames, archives, deletions and «no owner» steps are mixed in. Deterministic from the seed.
 */
function generateH13History(world, { seed = 13, steps = 120 } = {}) {
  const rng = createRng(seed * 7919);
  const base = generateHistory(world, { seed, steps });
  const classes = new Set(world.classes.map(c => c.classId));
  const out = [];
  let n = 900000;
  for (const op of base) {
    if (op.type === "createClass") classes.add(op.classId);
    if (op.type === "move" && rng.chance(0.4)) {
      out.push({ ...op, type: "transfer" });
      if (rng.chance(0.3)) out.push({ id: op.id + "w", type: "withdraw", userId: op.userId });
      continue;
    }
    out.push(op);
    const roll = rng.int(100), pool = [...classes].sort();
    if (roll < 4) out.push({ id: op.id + "r", type: "renameClass", classId: rng.pick(pool), n: n++ });
    else if (roll < 7) out.push({ id: op.id + "a", type: "archiveClass", classId: rng.pick(pool) });
    else if (roll < 9) out.push({ id: op.id + "u", type: "unownClass", classId: rng.pick(pool) });
    else if (roll < 11) { const classId = rng.pick(pool); classes.delete(classId); out.push({ id: op.id + "d", type: "deleteClass", classId }); }
  }
  return out;
}

module.exports = { createH13Adapter, generateH13History, Refused };

"use strict";
// Phase H1-2 (docs/enterprise-h1-2-index-safety-framework.md §4) — the SEEDED SYNTHETIC WORLD of the index-safety framework.
//
//   createRng(seed)                    a small deterministic generator (mulberry32): the same seed gives the same world, history and
//                                      interleaving on every machine;
//   buildWorld({ seed, users, … })     teachers, classes (owned, unowned, legacy ids with capitals) and student documents (home class,
//                                      shared-in classes, archived, login-disabled), in the shapes manage-students / manage-classrooms
//                                      store;
//   seedContainer(world)               an in-memory container (tests/fixtures/memory-container.js) holding those documents;
//   generateHistory(world, { … })      a valid sequence of writer operations over the world: create, move, archive, unarchive,
//                                      disable, enable, delete, re-add, share-in, un-share, create class, transfer class (including an
//                                      unowned class getting an owner), bulk import and bulk move.
//
// Synthetic data only: no real name, no identity number, no password.
const { createMemoryContainer } = require("../../fixtures/memory-container.js");

const USER_PREFIX = "platform/users/";
const CLASS_PREFIX = "platform/classes/";
const userBlob = id => USER_PREFIX + id + ".json";
const classBlob = id => CLASS_PREFIX + id + ".json";

function createRng(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = n => Math.floor(next() * n);
  return {
    next, int,
    chance: p => next() < p,
    pick: list => list[int(list.length)],
    hex: n => { let s = ""; for (let i = 0; i < n; i++) s += "0123456789abcdef"[int(16)]; return s; },
    shuffle: list => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = int(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out; }
  };
}

const AT = "2026-01-05T08:00:00.000Z";                             // a fixed time: documents and reports never depend on the clock

function studentDoc({ userId, classId, ownerId, n, archived = false, active = true, sharedClasses = [] }) {
  return {
    schemaVersion: 3, role: "student", userId, code: "S" + String(n).padStart(5, "0"),
    firstName: "طالب", familyName: "تجريبي " + n, displayName: "طالب تجريبي " + n,
    classId, ...(ownerId ? { ownerId } : {}), active, archived,
    ...(sharedClasses.length ? { sharedClasses: sharedClasses.map(c => ({ classId: c, addedAt: AT, addedBy: "owner-synthetic" })) } : {}),
    authVersion: 1, createdAt: AT, updatedAt: AT, lastLoginAt: ""
  };
}
function classDoc({ classId, ownerId, n }) {
  return { schemaVersion: 1, classId, ...(ownerId ? { ownerId } : {}), name: "صف تجريبي " + n, grade: "10", schoolYear: "2026", active: true, studentIds: [], createdAt: AT, updatedAt: AT, programCodes: [] };
}

/**
 * A synthetic school. `users` students; `classes` defaults to one per 25 students, `teachers` to one per 3 classes. A few classes are
 * UNOWNED (pre-tenancy) and a few carry a legacy id with capital letters (so a key that changes case is a different key).
 */
function buildWorld({ seed = 1, users = 100, classes, teachers, sharedRate = 0.08, archivedRate = 0.05, disabledRate = 0.05, unownedClasses = 2, legacyClasses = 2 } = {}) {
  const rng = createRng(seed);
  const classCount = Math.max(3, classes || Math.ceil(users / 25));
  const teacherCount = Math.max(2, teachers || Math.ceil(classCount / 3));
  const teacherIds = Array.from({ length: teacherCount }, (_, i) => (i % 3 === 2 ? "teacher." + i + "@school.test" : "t_" + rng.hex(16)));
  const classList = [];
  for (let i = 0; i < classCount; i++) {
    const legacy = i < legacyClasses;
    const classId = legacy ? "LEGACY-" + rng.hex(6).toUpperCase() + "-Class" : "cls-" + rng.hex(24);
    const ownerId = i >= legacyClasses && i < legacyClasses + unownedClasses ? null : teacherIds[i % teacherCount];
    classList.push({ classId, ownerId });
  }
  const docs = new Map();
  for (const c of classList) docs.set(classBlob(c.classId), classDoc({ classId: c.classId, ownerId: c.ownerId, n: docs.size + 1 }));
  const userIds = [];
  for (let n = 1; n <= users; n++) {
    const userId = rng.hex(8) + "-" + rng.hex(4) + "-4" + rng.hex(3) + "-8" + rng.hex(3) + "-" + rng.hex(12);
    const home = classList[rng.int(classList.length)];
    const shared = rng.chance(sharedRate) ? [rng.pick(classList).classId].filter(c => c !== home.classId) : [];
    docs.set(userBlob(userId), studentDoc({ userId, classId: home.classId, ownerId: home.ownerId, n, archived: rng.chance(archivedRate), active: !rng.chance(disabledRate), sharedClasses: shared }));
    userIds.push(userId);
  }
  // A teacher account document under the users prefix too: the scan must not count it as a member of anything.
  docs.set(userBlob("teacher-doc-1"), { schemaVersion: 1, role: "teacher", userId: "teacher-doc-1", classId: classList[0].classId, active: true, archived: false });
  return { seed, teacherIds, classes: classList, userIds, docs, nextSerial: users + 1 };
}

function seedContainer(world, hooks) {
  const memory = createMemoryContainer({}, hooks);
  for (const [name, doc] of world.docs) memory.setJson(name, doc);
  return memory;
}

/**
 * A valid seeded HISTORY of writer operations over the world. A small model of the world is kept so every operation names
 * documents that exist at that point (a move targets another existing class, a re-add names a deleted student …). Operations:
 *   { type: "create", userId, classId, n }      { type: "move", userId, to }        { type: "archive" | "unarchive", userId }
 *   { type: "disable" | "enable", userId }      { type: "delete", userId }          { type: "readd", userId, classId, n }
 *   { type: "shareIn" | "unshare", userId, classId }
 *   { type: "createClass", classId, ownerId, n } { type: "transferClass", classId, to }
 *   { type: "bulkImport", classId, students: [{ userId, n }] }   { type: "bulkMove", userIds, to }
 * `inputNoise` pads some class ids of request input with spaces (a request body as a teacher typed it): the writer trims it.
 */
function generateHistory(world, { seed = 7, steps = 100, inputNoise = 0.1 } = {}) {
  const rng = createRng(seed);
  const classes = world.classes.map(c => c.classId);
  const owners = new Map(world.classes.map(c => [c.classId, c.ownerId]));
  const live = new Map(), deleted = [];
  for (const [name, doc] of world.docs) if (name.startsWith(USER_PREFIX) && doc.role === "student") live.set(doc.userId, { classId: doc.classId, shared: (doc.sharedClasses || []).map(s => s.classId), archived: doc.archived, active: doc.active });
  let serial = world.nextSerial;
  const newUserId = () => "u" + rng.hex(7) + "-" + rng.hex(4) + "-4" + rng.hex(3) + "-9" + rng.hex(3) + "-" + rng.hex(12);
  const noisy = classId => (rng.chance(inputNoise) ? "  " + classId + " " : classId);
  const liveIds = () => [...live.keys()];
  const ops = [];
  for (let i = 0; i < steps; i++) {
    const roll = rng.int(100), ids = liveIds();
    if (roll < 12 || !ids.length) {
      const userId = newUserId(), classId = rng.pick(classes);
      live.set(userId, { classId, shared: [], archived: false, active: true });
      ops.push({ type: "create", userId, classId: noisy(classId), n: serial++ });
    } else if (roll < 32) {
      const userId = rng.pick(ids), s = live.get(userId), to = rng.pick(classes.filter(c => c !== s.classId));
      s.classId = to; s.shared = s.shared.filter(c => c !== to);
      ops.push({ type: "move", userId, to: noisy(to) });
    } else if (roll < 40) {
      const userId = rng.pick(ids), s = live.get(userId);
      ops.push({ type: s.archived ? "unarchive" : "archive", userId }); s.archived = !s.archived;
    } else if (roll < 47) {
      const userId = rng.pick(ids), s = live.get(userId);
      ops.push({ type: s.active ? "disable" : "enable", userId }); s.active = !s.active;
    } else if (roll < 55) {
      const userId = rng.pick(ids); live.delete(userId); deleted.push(userId);
      ops.push({ type: "delete", userId });
    } else if (roll < 61 && deleted.length) {
      const userId = deleted.splice(rng.int(deleted.length), 1)[0], classId = rng.pick(classes);
      live.set(userId, { classId, shared: [], archived: false, active: true });
      ops.push({ type: "readd", userId, classId: noisy(classId), n: serial++ });
    } else if (roll < 71) {
      const userId = rng.pick(ids), s = live.get(userId), options = classes.filter(c => c !== s.classId && !s.shared.includes(c));
      if (!options.length) continue;
      const classId = rng.pick(options); s.shared.push(classId);
      ops.push({ type: "shareIn", userId, classId: noisy(classId) });
    } else if (roll < 77) {
      const withShared = ids.filter(id => live.get(id).shared.length);
      if (!withShared.length) continue;
      const userId = rng.pick(withShared), s = live.get(userId), classId = rng.pick(s.shared);
      s.shared = s.shared.filter(c => c !== classId);
      ops.push({ type: "unshare", userId, classId });
    } else if (roll < 81) {
      const classId = "cls-" + rng.hex(24), ownerId = rng.chance(0.15) ? null : rng.pick(world.teacherIds);
      classes.push(classId); owners.set(classId, ownerId);
      ops.push({ type: "createClass", classId, ownerId, n: serial++ });
    } else if (roll < 87) {
      const classId = rng.pick(classes), to = rng.pick(world.teacherIds.filter(t => t !== owners.get(classId)));
      owners.set(classId, to);
      ops.push({ type: "transferClass", classId, to });
    } else if (roll < 93) {
      const classId = rng.pick(classes), students = [];
      for (let k = 0, n = 2 + rng.int(6); k < n; k++) { const userId = newUserId(); live.set(userId, { classId, shared: [], archived: false, active: true }); students.push({ userId, n: serial++ }); }
      ops.push({ type: "bulkImport", classId, students });
    } else {
      const to = rng.pick(classes), userIds = rng.shuffle(ids.filter(id => live.get(id).classId !== to)).slice(0, 2 + rng.int(5));
      for (const id of userIds) { const s = live.get(id); s.classId = to; s.shared = s.shared.filter(c => c !== to); }
      ops.push({ type: "bulkMove", userIds, to });
    }
  }
  return ops.map((op, i) => ({ id: "op" + String(i + 1).padStart(4, "0"), ...op }));
}

module.exports = { USER_PREFIX, CLASS_PREFIX, userBlob, classBlob, AT, createRng, buildWorld, seedContainer, generateHistory, studentDoc, classDoc };

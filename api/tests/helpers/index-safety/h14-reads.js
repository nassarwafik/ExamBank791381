"use strict";
// Phase H1-4 (docs/enterprise-h1-4-index-reads.md) — helpers that drive the SEVEN TEACHER READS through their REAL handlers over the
// in-memory container, in each MEMBER_INDEX_READS mode, on worlds built by the H1-2 / H1-3 scenario framework.
//
//   copySorted(memory)          a fresh container holding every blob of `memory` (raw bytes, distinct ETags), inserted in BLOB-NAME
//                               order, so that a plain listing yields names in the lexicographic order Azure lists them (the
//                               in-memory double lists in insertion order; the index path reads in blob-name order)
//   settleIndex(container, clock) the owner's repair, applied until `settled` (a re-check owed after ids were added), on a fake clock
//   addCoursework(memory, classIds, ownerOf)  a published assignment per class and submissions for the students who reference it
//   READS                       the seven reads (and the roster with archived students) as calls of the real handlers
//   runRead(name, container, ctx, mode)       one read with MEMBER_INDEX_MAINTENANCE=on and MEMBER_INDEX_READS=mode → { status, body }
// Synthetic data only.
const MI = require("../../../src/lib/member-index.js");
const { classReferences } = MI;
const { createMemoryContainer } = require("../../fixtures/memory-container.js");
const results = require("../../../src/functions/assignment-results.js");
const progress = require("../../../src/functions/assignment-progress.js");
const students = require("../../../src/functions/manage-students.js");
const itemAnalysis = require("../../../src/functions/assignment-item-analysis.js");
const classrooms = require("../../../src/functions/manage-classrooms.js");

const UP = "platform/users/", CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/";

function copySorted(memory, { into } = {}) {
  const m = into || createMemoryContainer();
  for (const name of [...memory.store.keys()].sort()) {
    const e = memory.store.get(name);
    m.store.set(name, { ...e, content: Buffer.from(e.content), etag: "c-" + e.etag });
  }
  return m;
}

/** Applies the repair until the state says settled (advancing the fake clock past each owed re-check). → lastRepair. */
async function settleIndex(container, clock, { maxRuns = 5 } = {}) {
  const deps = { memberIndex: { enabled: true, now: () => clock.now() } };
  for (let i = 0; i < maxRuns; i++) {
    await MI.repairMemberIndex(container, { apply: true, deps });
    const { state } = await MI.readState(container);
    if (state.lastRepair && state.lastRepair.settled === true) return state.lastRepair;
    clock.advance(Math.max(MI.QUARANTINE_MS, MI.UNMAINTAINED_MARGIN_MS) + 1000);
  }
  throw new Error("the member index did not settle in " + maxRuns + " repairs");
}

const QUESTIONS = [{ id: "q1", marks: 5 }, { id: "q2", marks: 5 }];
const assignmentDoc = (aid, classId, owner) => ({
  schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: aid, classId, ...(owner ? { ownerId: owner } : {}), className: "صف " + classId,
  status: "published", title: "واجب " + aid, instructions: "", openAt: "2020-01-01T00:00:00.000Z", dueAt: "2099-01-01T00:00:00.000Z", maxAttempts: 1, durationMinutes: 0,
  questionCount: QUESTIONS.length, totalMarks: 10, examSnapshot: { questions: QUESTIONS }, createdAt: "2026-01-01T00:00:00.000Z", publishedAt: "2026-01-02T00:00:00.000Z"
});
const SUBMITTED = "2026-02-20T10:00:00.000Z";
function attemptOf(n, finalized) {
  const q1 = n % 6 > 5 ? 5 : n % 6, q2 = (n * 3) % 6 > 5 ? 5 : (n * 3) % 6, score = Math.min(5, q1) + Math.min(5, q2);
  return { attemptNumber: 1, startedAt: SUBMITTED, submittedAt: SUBMITTED, score, totalMarks: 10, percentage: score * 10, manualReviewMarks: finalized ? 0 : 5, finalized,
    questionGrades: [{ questionId: "q1", score: Math.min(5, q1), maxScore: 5, correct: q1 >= 5 }, { questionId: "q2", score: Math.min(5, q2), maxScore: 5, correct: q2 >= 5, ...(finalized ? {} : { manualReview: true }) }] };
}
/** A published assignment `a-<classId>` per class, and a submission for 4 of every 5 students whose document references the class. */
function addCoursework(memory, classIds, ownerOf) {
  const out = {};
  for (const classId of classIds) {
    const aid = "a-" + classId.replace(/[^A-Za-z0-9_-]/g, "");
    memory.setJson(AP + aid + ".json", assignmentDoc(aid, classId, ownerOf(classId)));
    out[classId] = aid;
    let n = 0;
    for (const name of [...memory.store.keys()].sort()) {
      if (!name.startsWith(UP)) continue;
      let doc; try { doc = JSON.parse(memory.store.get(name).content.toString("utf8")); } catch { continue; }
      if (!classReferences(doc).includes(classId)) continue;
      n++;
      if (n % 5 === 0) continue;
      memory.setJson(SP + aid + "/" + doc.userId + ".json", { assignmentId: aid, studentId: doc.userId, classId, attempts: [attemptOf(n, n % 7 !== 3)], activeAttempt: null });
    }
  }
  return out;
}

const CONSOLE = /^t_[a-f0-9]{16}$/;
const AUTH = (sub, am) => ({ ok: true, user: { ver: 2, role: "teacher", sub, am: am || (CONSOLE.test(sub) ? "managed" : "multi-user") } });
const NOW_MS = Date.parse("2026-03-01T10:00:00.000Z");
const depsOf = (container, sub, am) => ({
  requireBuilderAuth: () => AUTH(sub, am), container, getContainer: () => container, sessionGrants: async () => ({ ok: true, has: () => true }),
  recordAuditEvent: async () => {}, nowMs: NOW_MS
});
const get = url => ({ method: "GET", url, headers: { get: () => "" } });
const post = body => ({ method: "POST", url: "https://x/api/route", headers: { get: () => "" }, json: async () => body });
/** The seven reads (the roster twice: without and with archived students). ctx = { sub, classId, aid, am? }. */
const READS = Object.freeze({
  gradebook: (c, x) => results.handler(get("https://x/api/assignment-results?assignmentId=" + x.aid), depsOf(c, x.sub, x.am)),
  remind: (c, x) => results.handler(post({ action: "remindStudents", assignmentId: x.aid }), depsOf(c, x.sub, x.am)),
  progress: (c, x) => progress.handler(get("https://x/api/assignment-progress"), depsOf(c, x.sub, x.am)),
  roster: (c, x) => students.handler(get("https://x/api/manage-students?classId=" + encodeURIComponent(x.classId)), depsOf(c, x.sub, x.am)),
  rosterArchived: (c, x) => students.handler(get("https://x/api/manage-students?includeArchived=1&classId=" + encodeURIComponent(x.classId)), depsOf(c, x.sub, x.am)),
  itemAnalysis: (c, x) => itemAnalysis.handler(get("https://x/api/assignment-item-analysis?assignmentId=" + x.aid), depsOf(c, x.sub, x.am)),
  archive: (c, x) => classrooms.handler(post({ action: "archive", classId: x.classId }), depsOf(c, x.sub, x.am)),
  reconcile: (c, x) => classrooms.handler(post({ action: "reconcileRoster", classId: x.classId }), depsOf(c, x.sub, x.am))
});
/** The member-index-reads names each handler read records under. */
const READ_KEYS = Object.freeze({
  gradebook: ["assignment-results.gradebook"], remind: ["assignment-results.remind"], progress: ["assignment-progress.classes", "assignment-progress.members"],
  roster: ["manage-students.roster.classes", "manage-students.roster.members"], rosterArchived: ["manage-students.roster.classes", "manage-students.roster.members"],
  itemAnalysis: ["assignment-item-analysis"], archive: ["manage-classrooms.archive-check"], reconcile: ["manage-classrooms.reconcile-roster"]
});

function withEnv(values, fn) {
  const keys = Object.keys(values), before = keys.map(k => [k, Object.prototype.hasOwnProperty.call(process.env, k), process.env[k]]);
  for (const k of keys) { if (values[k] === undefined) delete process.env[k]; else process.env[k] = values[k]; }
  const restore = () => { for (const [k, had, v] of before) { if (had) process.env[k] = v; else delete process.env[k]; } };
  let out;
  try { out = fn(); } catch (e) { restore(); throw e; }
  if (out && typeof out.then === "function") return out.finally(restore);
  restore();
  return out;
}
/** One read with maintenance on and the given reads mode (undefined = the setting absent). `target`: a memory container or a storage
 *  container. → { status, body } (JSON-safe). */
async function runRead(name, target, ctx, mode, { maintenance = "on" } = {}) {
  const container = target && target.container && target.store ? target.container : target;
  const r = await withEnv({ MEMBER_INDEX_MAINTENANCE: maintenance, MEMBER_INDEX_READS: mode }, () => READS[name](container, ctx));
  return { status: r.status, body: JSON.parse(JSON.stringify(r.jsonBody === undefined ? null : r.jsonBody)) };
}

module.exports = { UP, CP, AP, SP, NOW_MS, copySorted, settleIndex, addCoursework, READS, READ_KEYS, runRead, withEnv, depsOf, AUTH };

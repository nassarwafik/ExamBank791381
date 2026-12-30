// Phase H1-4 (docs/enterprise-h1-4-index-reads.md §8) — the COLD cost of each teacher read, counted on the storage calls (not timed):
// teacher A's reads with MEMBER_INDEX_READS off and on, as the OTHER teachers grow (10, 50, 200 teachers sharing 500 or 1000 other
// students). Off downloads every user (and class) document of the school on a cold open; on downloads the class entry, the state and
// teacher A's own documents only — the same count at every size. The assignment scan of two reads (progress, roster) is the
// class-assignment index's (phase 12E-B): its cost is flat too once that index is authoritative, shown apart. The warm interaction
// with the H1-1 cache is measured too. Synthetic data only.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const fs = require("node:fs");
const MI = require("../src/lib/member-index.js");
const { activateAssignmentIndex } = require("../src/lib/class-assignment-index.js");
const H = require("./helpers/index-safety/h14-reads.js");
const { plainContainer } = require("./helpers/index-safety/scenario-runner.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");

const UP = "platform/users/", CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/";
const TEACHER = "teacher-a";
const QUESTIONS = [{ id: "q1", marks: 5 }, { id: "q2", marks: 5 }];
const AT = "2026-02-20T10:00:00.000Z";
const attempt = s => ({ attemptNumber: 1, startedAt: AT, submittedAt: AT, score: s % 11, totalMarks: 10, percentage: (s % 11) * 10, manualReviewMarks: 0, finalized: true,
  questionGrades: [{ questionId: "q1", score: Math.min(5, s % 6), maxScore: 5 }, { questionId: "q2", score: Math.max(0, (s % 11) - Math.min(5, s % 6)), maxScore: 5 }] });
const assignmentDoc = (aid, classId, owner) => ({ schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: aid, classId, ownerId: owner, className: "صف " + classId,
  status: "published", title: "واجب " + aid, instructions: "", openAt: "2020-01-01T00:00:00.000Z", dueAt: "2099-01-01T00:00:00.000Z", maxAttempts: 1, durationMinutes: 0,
  questionCount: QUESTIONS.length, totalMarks: 10, examSnapshot: { questions: QUESTIONS }, createdAt: "2026-01-01T00:00:00.000Z", publishedAt: "2026-01-02T00:00:00.000Z" });
const studentDoc = (sid, classId, owner, extra = {}) => ({ schemaVersion: 3, userId: sid, role: "student", active: true, archived: false, classId, ownerId: owner,
  displayName: "طالب " + sid, firstName: "طالب", familyName: sid, code: "C" + sid, authVersion: 1, createdAt: "2025-09-01T00:00:00.000Z", ...extra });

/** Teacher A: class «ca» (10 students, a published assignment, 9 submissions) and «cb» (one student moved from «ca» who keeps a result
 *  there). `teachers` other teachers share `others` students: one class and one published assignment each, every student submitted. */
function school(teachers, others) {
  const m = createMemoryContainer();
  const cls = (classId, owner) => m.setJson(CP + classId + ".json", { classId, name: "صف " + classId, grade: "ט", status: "active", active: true, schoolYear: "2025-2026", ownerId: owner, programCodes: [], studentIds: [] });
  const teacher = (owner, classId, n, submitters) => {
    cls(classId, owner);
    const aid = classId + "-a0";
    m.setJson(AP + aid + ".json", assignmentDoc(aid, classId, owner));
    for (let s = 0; s < n; s++) {
      const sid = classId + "-s" + s;
      m.setJson(UP + sid + ".json", studentDoc(sid, classId, owner));
      if (s < submitters) m.setJson(SP + aid + "/" + sid + ".json", { assignmentId: aid, studentId: sid, classId, attempts: [attempt(s)], activeAttempt: null });
    }
  };
  teacher(TEACHER, "ca", 10, 9);
  cls("cb", TEACHER);
  m.setJson(UP + "cb-moved.json", studentDoc("cb-moved", "cb", TEACHER, { transferHistory: [{ fromClassId: "ca", toClassId: "cb", at: "2026-02-25T00:00:00.000Z" }] }));
  m.setJson(SP + "ca-a0/cb-moved.json", { assignmentId: "ca-a0", studentId: "cb-moved", classId: "ca", attempts: [attempt(4)], activeAttempt: null });
  for (let t = 0; t < teachers; t++) teacher("teacher-o" + t, "co" + t, Math.floor(others / teachers) + (t < others % teachers ? 1 : 0), Infinity);
  return m;
}

/** Counts every storage call of one request: downloads by prefix, listings (and the blobs each listing returns). */
function counted(memory) {
  const c = memory.container, ops = { downloads: [], lists: [], listed: 0, uploads: 0, properties: 0 };
  const container = {
    getBlobClient: n => { const b = c.getBlobClient(n); return { ...b, download: (...a) => { ops.downloads.push(n); return b.download(...a); }, getProperties: (...a) => { ops.properties++; return b.getProperties(...a); }, deleteIfExists: (...a) => b.deleteIfExists(...a), getBlobLeaseClient: () => b.getBlobLeaseClient() }; },
    getBlockBlobClient: n => { const b = c.getBlockBlobClient(n); return { upload: (...a) => { ops.uploads++; return b.upload(...a); } }; },
    listBlobsFlat: o => { const p = String((o && o.prefix) || ""); ops.lists.push(p); ops.listed += memory.names(p).length; return c.listBlobsFlat(o); }
  };
  const of = p => ops.downloads.filter(n => n.startsWith(p)).length;
  return { container, ops, summary: () => ({ downloads: ops.downloads.length, users: of(UP), classes: of(CP), assignments: of(AP), index: of(MI.MEMBER_INDEX_PREFIX), lists: ops.lists.length, userLists: ops.lists.filter(p => p === UP).length, classLists: ops.lists.filter(p => p === CP).length, listed: ops.listed, properties: ops.properties }) };
}

const CTX = { sub: TEACHER, classId: "ca", aid: "ca-a0" };
const READS = ["gradebook", "remind", "progress", "roster", "itemAnalysis", "archive", "reconcile"];
const SIZES = [[10, 500], [50, 500], [200, 500], [10, 1000], [50, 1000], [200, 1000]];
const clock = { now: () => Date.now(), advance: ms => { vi.setSystemTime(Date.now() + ms); return Date.now(); } };
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(H.NOW_MS); });
afterAll(() => { vi.useRealTimers(); });

async function prepared(teachers, others, { authoritativeAssignments = false } = {}) {
  const m = school(teachers, others);
  await H.withEnv({ MEMBER_INDEX_MAINTENANCE: "on" }, () => H.settleIndex(plainContainer(m), clock));
  if (authoritativeAssignments) {
    await activateAssignmentIndex(m.container);
    await H.runRead("progress", m, CTX, undefined);                 // one legacy scan bootstraps teacher A's class indexes (stored)
  }
  return m;
}
/** One read, cold (a fresh copy: an empty H1-1 cache) then warm (the same container again), in `mode`. */
async function measure(m, read, mode) {
  const copy = H.copySorted(m);
  const cold = counted(copy);
  const a = await H.runRead(read, cold.container, CTX, mode);
  const coldCost = cold.summary();
  // the warm open reuses the cache of the SAME client object: measure it on that object, counting again
  const before = cold.ops.downloads.length, beforeLists = cold.ops.lists.length;
  const b = await H.runRead(read, cold.container, CTX, mode);
  const warm = { downloads: cold.ops.downloads.length - before, lists: cold.ops.lists.length - beforeLists, users: cold.ops.downloads.slice(before).filter(n => n.startsWith(UP)).length };
  return { status: a.status, answer: a, warmAnswer: b, cold: coldCost, warm };
}

const TABLE = {};
describe("H1-4 cost — a cold read with the reads ON costs the same whatever the number of other teachers and students", () => {
  for (const read of READS) {
    it(read + ": off grows with the school, on stays flat (users and classes); answers identical", async () => {
      const rows = {};
      for (const [teachers, others] of SIZES) {
        const m = await prepared(teachers, others);
        const off = await measure(m, read, undefined), on = await measure(m, read, "on");
        expect(on.answer, read + " " + teachers + "/" + others).toEqual(off.answer);
        rows[teachers + "/" + others] = { off: off.cold, on: on.cold, offWarm: off.warm, onWarm: on.warm };
      }
      TABLE[read] = rows;
      const first = rows["10/500"], last = rows["200/1000"];
      // OFF: every user document of the school is downloaded on a cold open (the term this phase removes)
      expect(last.off.users - first.off.users).toBe(500);
      // ON: the user and class documents read do not depend on the other teachers or students, and no user / class prefix is listed
      for (const [size, r] of Object.entries(rows)) {
        expect({ size, users: r.on.users, classes: r.on.classes, userLists: r.on.userLists, classLists: r.on.classLists }).toEqual({ size, users: first.on.users, classes: first.on.classes, userLists: 0, classLists: 0 });
        // teacher A's 10 students (+ the moved one); the archive checks its members twice (before and after its write)
        expect(r.on.users).toBeLessThanOrEqual(read === "archive" ? 22 : 11);
      }
      // the index adds a few reads of its own (the state and the class entry per lookup, the teacher entries, the signal's first flush),
      // the same at every size
      expect(last.on.index).toBe(first.on.index);
      expect(first.on.index).toBeLessThanOrEqual(7);
    }, 240000);
  }

  it("with the class-assignment index AUTHORITATIVE (phase 12E-B) the WHOLE cold read is flat in on, for every read", async () => {
    const totals = {};
    for (const read of READS) {
      const rows = {};
      for (const [teachers, others] of [[10, 500], [200, 1000]]) {
        const m = await prepared(teachers, others, { authoritativeAssignments: true });
        const off = await measure(m, read, undefined), on = await measure(m, read, "on");
        expect(on.answer).toEqual(off.answer);
        rows[teachers + "/" + others] = { off: off.cold.downloads, on: on.cold.downloads, onListed: on.cold.listed, offListed: off.cold.listed };
      }
      totals[read] = rows;
      // (the archive's pending-grading check reads every assignment document — api/src/lib/pending-grading.js, outside this phase)
      if (read !== "archive") expect({ read, on: rows["200/1000"].on }).toEqual({ read, on: rows["10/500"].on });
    }
    TABLE.authoritativeAssignments = totals;
    if (process.env.H14_COST_OUT) fs.writeFileSync(process.env.H14_COST_OUT, JSON.stringify(TABLE, null, 1));
  }, 240000);
});

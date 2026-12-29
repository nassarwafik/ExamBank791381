import { describe, it, expect } from "vitest";
import { handler as studentsHandler } from "../src/functions/manage-students.js";
import { handler as messagesHandler } from "../src/functions/messages.js";
import { handler as resultsHandler } from "../src/functions/assignment-results.js";
import { handler as teacherFeed } from "../src/functions/teacher-achievement-feed.js";
import { handler as liveSession } from "../src/functions/game-live-session.js";
import { handler as submissionHandler } from "../src/functions/student-submission.js";
import { studentCodeHash } from "../src/lib/student-auth.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// PR-15 (owner decision ق10, 2026-12-27; docs/enterprise-pr15-deleted-student-data.md) — deleting a student removes the student's
// identity number and name from every stored document that kept a copy of them (the submissions, a live game's participant entry,
// the class feed events), and keeps the marks: attempts, answers, scores and grading state are byte-for-byte what they were. The
// removal is durable (a record written before the core delete), bounded, resumable after a failure, idempotent, never overwrites a
// concurrent writer, and audited. Teacher views keep working with the placeholder. Fail-first: run against 6e1e398f.
// Synthetic data only: the «identity numbers» below are made-up nine-digit strings, the names invented.

const PLACEHOLDER = "طالب محذوف";
const RECORD_PREFIX = "platform/privacy/deleted-students/";
const STEP_BUDGET = 50;
const ID1 = "300000017", ID2 = "300000025";
const NAME1 = "سلمى اختبار", NAME2 = "رامي اختبار";
const OLD = "2020-01-01T00:00:00.000Z";
const AUTH = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
const authName = code => "platform/auth/" + studentCodeHash(code) + ".json";
const user = (userId, code, displayName, classId = "c1") => ({ userId, role: "student", active: true, archived: false, classId, displayName, firstName: displayName.split(" ")[0], familyName: displayName.split(" ")[1], code, identityNumber: code, authVersion: 1, shareAchievements: true });
const CHALLENGE = {
  kind: "live-challenge", schemaVersion: 1, savedAt: OLD,
  challenge: { schemaVersion: 1, challengeId: "ch1", title: "تحدّي", courseId: "791381", questions: [{ source: { kind: "manual" }, question: { examQuestionId: "q1", presentationType: "multipleChoice", prompt: "2+2?", options: ["3", "4"], correctOptionIndex: 1, answer: "4" } }] }
};
const attempt = (n, score) => ({ attemptNumber: n, startedAt: OLD, submittedAt: OLD, answers: { q1: { kind: "choice", value: 1 }, q2: "نص إجابة" }, score, totalMarks: 10, percentage: score * 10, finalized: true, gradingStatus: "final", manualReviewMarks: { q2: 4 }, teacherFeedback: "أحسنت" });
const submission = (assignmentId, studentId, code, name, classId, score) => ({
  schemaVersion: 1, assignmentId, studentId, classId, studentCode: code, studentName: name, allowedAttempts: null,
  draftAnswers: { q1: { kind: "choice", value: 0 } }, attempts: [attempt(1, score)], activeAttempt: null, createdAt: OLD, updatedAt: OLD
});
const assignment = (assignmentId, classId) => ({ assignmentId, classId, title: "واجب " + assignmentId, status: "published", totalMarks: 10, maxAttempts: 1, examSnapshot: { questions: [] }, createdAt: OLD, publishedAt: OLD });
const feedPost = (classId, assignmentId, studentId, name) => ({
  schemaVersion: 2, eventType: "medal", postId: assignmentId + "_" + studentId, classId, studentId, studentDisplayName: name, assignmentId,
  assignmentTitle: "واجب " + assignmentId, tier: "gold", medal: { tier: "gold", assignmentId, assignmentTitle: "واجب " + assignmentId }, shareWithClass: true, createdAt: OLD, reactions: { heart: ["s2"] }, teacherReaction: null, teacherNote: ""
});
const SESSION = "platform/games/live-challenge-sessions/ABCDEF.json";
const session = () => ({ kind: "live-challenge-session", schemaVersion: 2, sessionId: "ABCDEF", joinCode: "ABCDEF", teacherId: "teacher-1", challengeId: "ch1", challengeTitle: "تحدّي", classId: "c1", status: "closed",
  participants: [{ studentId: "s1", displayName: NAME1, joinedAt: OLD, readyAt: OLD, answers: [{ q: 0, correct: true }] }, { studentId: "s2", displayName: NAME2, joinedAt: OLD, readyAt: OLD, answers: [] }], createdAt: OLD, updatedAt: OLD });

function seed() {
  return {
    "platform/classes/c1.json": { classId: "c1", ownerId: "teacher-1", name: "صف 1", active: true, status: "active", studentIds: ["s1", "s2"] },
    "platform/classes/c0.json": { classId: "c0", ownerId: "teacher-1", name: "صف سابق", active: true, status: "active", studentIds: [] },
    "platform/users/s1.json": user("s1", ID1, NAME1),
    "platform/users/s2.json": user("s2", ID2, NAME2),
    [authName(ID1)]: { userId: "s1", codeHash: studentCodeHash(ID1), salt: "x", passwordHash: "y", active: true, authVersion: 1, createdAt: OLD },
    [authName(ID2)]: { userId: "s2", codeHash: studentCodeHash(ID2), salt: "x", passwordHash: "y", active: true, authVersion: 1, createdAt: OLD },
    "platform/assignments/a1.json": assignment("a1", "c1"),
    "platform/assignments/a0.json": assignment("a0", "c0"),
    "platform/submissions/a1/s1.json": submission("a1", "s1", ID1, NAME1, "c1", 8),
    "platform/submissions/a0/s1.json": submission("a0", "s1", ID1, NAME1, "c0", 6),          // an earlier class of the same student
    "platform/submissions/a1/s2.json": submission("a1", "s2", ID2, NAME2, "c1", 9),
    "platform/feed/c1/a1_s1.json": feedPost("c1", "a1", "s1", NAME1),
    "platform/feed/c1/a1_s2.json": feedPost("c1", "a1", "s2", NAME2),
    [SESSION]: session(),
    "platform/games/live-challenge/teacher-1/ch1.json": CHALLENGE
  };
}

function ctxOf(hooks = {}) {
  const ctx = createMemoryContainer(seed(), hooks);
  ctx.audit = [];
  ctx.deps = { ...AUTH, container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async (_c, ev) => { ctx.audit.push(ev); }, resolveTeacherDisplayName: async () => "أ" };
  return ctx;
}
const students = (ctx, body, extra = {}) => studentsHandler({ method: "POST", url: "https://x/api/students", json: async () => body }, { ...ctx.deps, ...extra });
const badge = ctx => messagesHandler({ method: "GET", url: "https://x/api/messages?kind=unread-summary", headers: { get: () => null } }, ctx.deps);
const withoutIdentity = doc => { const { studentCode: _c, studentName: _n, identityRemovedAt: _t, ...rest } = doc; return rest; };
/** Every stored blob, outside the audit records, that still holds the deleted student's identity number or name. */
const leaks = (ctx, values = [ID1, NAME1]) => ctx.names("").filter(n => !n.startsWith("platform/audit")).filter(n => {
  const text = ctx.store.get(n).content.toString("utf8");
  return values.some(v => text.includes(v));
});
const s2Intact = (ctx, before) => {
  for (const n of ["platform/users/s2.json", authName(ID2), "platform/submissions/a1/s2.json", "platform/feed/c1/a1_s2.json"]) expect(ctx.getJson(n), n).toEqual(before[n]);
  expect(ctx.getJson(SESSION).participants[1]).toEqual(before[SESSION].participants[1]);
};
/** Fails every write (any kind) of the blobs `match` selects while `state.failing` is true. */
function failWrites(ctx, match, state) {
  const orig = ctx.container.getBlockBlobClient.bind(ctx.container);
  ctx.container.getBlockBlobClient = name => {
    const c = orig(name);
    if (!match(name)) return c;
    const up = c.upload.bind(c);
    c.upload = async (...a) => { if (state.failing) { const e = new Error("storage unavailable"); e.statusCode = 503; throw e; } return up(...a); };
    return c;
  };
}

describe("PR-15 — deleting a student removes the identity number and the name, and keeps the marks", () => {
  it("single delete: every submission of the student (current and earlier class) loses the identity; marks, answers and grading are unchanged", async () => {
    const ctx = ctxOf();
    const before = Object.fromEntries(ctx.names("").map(n => [n, ctx.getJson(n)]));
    const r = await students(ctx, { action: "delete", userId: "s1" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.deleted).toBe(true);
    expect(r.jsonBody.identityRemoved).toBe(true);
    for (const n of ["platform/submissions/a1/s1.json", "platform/submissions/a0/s1.json"]) {
      const doc = ctx.getJson(n);
      expect(doc.studentName, n).toBe(PLACEHOLDER);
      expect(Object.prototype.hasOwnProperty.call(doc, "studentCode"), n).toBe(false);
      expect(Number.isFinite(Date.parse(doc.identityRemovedAt)), n).toBe(true);
      expect(withoutIdentity(doc), n).toEqual(withoutIdentity(before[n]));         // the marks: everything else exactly as it was
      expect(doc.updatedAt).toBe(OLD);
    }
    s2Intact(ctx, before);
  });

  it("no stored document outside the audit records holds the identity number or the name once the delete returns", async () => {
    const ctx = ctxOf();
    expect(leaks(ctx).length).toBe(5);                                             // the seed really carries them (user, 2 submissions, session, feed)
    await students(ctx, { action: "delete", userId: "s1" });
    expect(leaks(ctx)).toEqual([]);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);                                   // nothing left to finish
    expect(leaks(ctx, [ID2, NAME2]).length).toBeGreaterThan(0);                     // the other student is untouched
  });

  it("the live game keeps the student's answers under the placeholder; the class feed event shows the placeholder and leaves the classmates' view", async () => {
    const ctx = ctxOf();
    await students(ctx, { action: "delete", userId: "s1" });
    const s = ctx.getJson(SESSION);
    expect(s.participants[0]).toEqual({ studentId: "s1", displayName: PLACEHOLDER, joinedAt: OLD, readyAt: OLD, answers: [{ q: 0, correct: true }] });
    const post = ctx.getJson("platform/feed/c1/a1_s1.json");
    expect(post.studentDisplayName).toBe(PLACEHOLDER);
    expect(post.shareWithClass).toBe(false);
    expect(post.medal).toEqual(feedPost("c1", "a1", "s1", NAME1).medal);
    expect(post.reactions).toEqual({ heart: ["s2"] });
  });

  it("bulk delete removes the identity of each deleted student the same way", async () => {
    const ctx = ctxOf();
    const before = Object.fromEntries(ctx.names("").map(n => [n, ctx.getJson(n)]));
    const r = await students(ctx, { action: "bulkAction", operation: "delete", userIds: ["s1"] });
    expect(r.status).toBe(200);
    expect(r.jsonBody.processed).toBe(1);
    expect(leaks(ctx)).toEqual([]);
    expect(withoutIdentity(ctx.getJson("platform/submissions/a1/s1.json"))).toEqual(withoutIdentity(before["platform/submissions/a1/s1.json"]));
    s2Intact(ctx, before);
  });

  it("bulk delete of two students: both lose their identity, both keep their marks", async () => {
    const ctx = ctxOf();
    const before = Object.fromEntries(ctx.names("").map(n => [n, ctx.getJson(n)]));
    const r = await students(ctx, { action: "bulkAction", operation: "delete", userIds: ["s1", "s2"] });
    expect(r.jsonBody.processed).toBe(2);
    expect(leaks(ctx, [ID1, NAME1, ID2, NAME2])).toEqual([]);
    for (const n of ["platform/submissions/a1/s1.json", "platform/submissions/a0/s1.json", "platform/submissions/a1/s2.json"]) expect(withoutIdentity(ctx.getJson(n))).toEqual(withoutIdentity(before[n]));
    expect(ctx.getJson(SESSION).participants.map(p => p.displayName)).toEqual([PLACEHOLDER, PLACEHOLDER]);
  });

  it("the delete is refused, and nothing is deleted, when the durable removal record cannot be written", async () => {
    const ctx = ctxOf();
    failWrites(ctx, n => n.startsWith(RECORD_PREFIX), { failing: true });
    const r = await students(ctx, { action: "delete", userId: "s1" });
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(ctx.has("platform/users/s1.json")).toBe(true);
    expect(ctx.has(authName(ID1))).toBe(true);
    expect(ctx.audit.find(e => e.action === "student.delete")).toBeUndefined();
  });

  it("a removal interrupted by a storage failure never fails the delete; the record finishes it on a later badge poll, which is audited", async () => {
    const ctx = ctxOf();
    const state = { failing: true };
    failWrites(ctx, n => n === "platform/submissions/a1/s1.json", state);
    const before = ctx.getJson("platform/submissions/a1/s1.json");
    const r = await students(ctx, { action: "delete", userId: "s1" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.deleted).toBe(true);
    expect(r.jsonBody.identityRemoved).toBe(false);
    expect(ctx.has("platform/users/s1.json")).toBe(false);                          // the core delete happened
    expect(ctx.names(RECORD_PREFIX)).toEqual([RECORD_PREFIX + "s1.json"]);           // durable: to be finished
    expect(JSON.stringify(ctx.getJson(RECORD_PREFIX + "s1.json"))).not.toContain(ID1);   // the record itself names nothing
    expect(ctx.getJson("platform/submissions/a0/s1.json").studentName).toBe(PLACEHOLDER);   // what came before the failure is kept
    expect(ctx.getJson(RECORD_PREFIX + "s1.json")).toMatchObject({ phase: "submissions", cursor: "platform/submissions/a0/s1.json", counts: { submissions: 1 } });   // and where to resume
    expect(ctx.audit.find(e => e.action === "student.delete").details).toMatchObject({ identityRemoved: false });
    state.failing = false;
    expect((await badge(ctx)).status).toBe(200);
    expect(leaks(ctx)).toEqual([]);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    expect(withoutIdentity(ctx.getJson("platform/submissions/a1/s1.json"))).toEqual(withoutIdentity(before));
    const done = ctx.audit.find(e => e.action === "student.identityRemoved");
    expect(done).toMatchObject({ actor: "system", forTeacher: "teacher-1", targetType: "student", targetId: "s1", targetLabel: "" });
    expect(done.details).toMatchObject({ submissions: 2, liveSessions: 1, feedPosts: 1 });
    expect(JSON.stringify(ctx.audit)).not.toContain(ID1);
  });

  it("the delete is audited as an explicit step; its label never carries the identity number", async () => {
    const ctx = ctxOf();
    ctx.setJson("platform/users/s1.json", { ...user("s1", ID1, NAME1), displayName: "" });
    await students(ctx, { action: "delete", userId: "s1" });
    const ev = ctx.audit.find(e => e.action === "student.delete");
    expect(ev).toMatchObject({ actor: "teacher-1", targetType: "student", targetId: "s1" });
    expect(ev.details).toMatchObject({ identityRemoved: true, identityRemoval: { submissions: 2, liveSessions: 1, feedPosts: 1 } });
    expect(JSON.stringify(ctx.audit)).not.toContain(ID1);
  });

  it("R4: the bulk delete is audited the same way; with an empty display name its label never falls back to the identity number", async () => {
    const ctx = ctxOf();
    ctx.setJson("platform/users/s1.json", { ...user("s1", ID1, NAME1), displayName: "" });
    const r = await students(ctx, { action: "bulkAction", operation: "delete", userIds: ["s1"] });
    expect(r.status).toBe(200);
    const ev = ctx.audit.find(e => e.action === "student.delete");
    expect(ev).toMatchObject({ actor: "teacher-1", targetType: "student", targetId: "s1" });
    expect(ev.details).toMatchObject({ bulk: true, identityRemoved: true });
    expect(JSON.stringify(ctx.audit)).not.toContain(ID1);
  });

  it("F3: a request that loaded the student before the delete and writes after it creates a submission without the identity", async () => {
    const ctx = ctxOf();
    ctx.setJson("platform/assignments/a2.json", { ...assignment("a2", "c1"), examSnapshot: { questions: [{ id: "q1", type: "text", marks: 10, text: "سؤال" }] } });
    const stale = ctx.getJson("platform/users/s1.json");                            // the session resolved before the delete
    await students(ctx, { action: "delete", userId: "s1" });
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    const r = await submissionHandler({ method: "POST", params: { assignmentId: "a2" }, url: "https://x/api/student-submission/a2", headers: { get: () => null }, json: async () => ({ action: "saveDraft", answers: {} }) },
      { ...ctx.deps, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, student: stale }) });
    expect(r.status, JSON.stringify(r.jsonBody)).toBeLessThan(500);
    const doc = ctx.getJson("platform/submissions/a2/s1.json");
    expect(doc).toBeTruthy();
    expect(doc.studentCode).toBeUndefined();
    expect(doc.studentName).toBeUndefined();
    expect(leaks(ctx)).toEqual([]);
  });

  it("F3 (Q9, Q9b): a teacher's allowRetry for a student with no submission yet creates one without the identity number or the name", async () => {
    const ctx = ctxOf();
    ctx.setJson("platform/assignments/a2.json", assignment("a2", "c1"));
    const r = await resultsHandler({ method: "POST", url: "https://x/api/assignment-results", json: async () => ({ action: "allowRetry", assignmentId: "a2", studentId: "s2" }) }, ctx.deps);
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const doc = ctx.getJson("platform/submissions/a2/s2.json");
    expect(doc).toMatchObject({ assignmentId: "a2", studentId: "s2", classId: "c1" });
    expect(Object.keys(doc)).not.toContain("studentCode");
    expect(Object.keys(doc)).not.toContain("studentName");
    expect(JSON.stringify(doc)).not.toContain(ID2);
    expect(JSON.stringify(doc)).not.toContain(NAME2);
  });

  it("idempotent: running the removal again changes no document (no write, same ETag)", async () => {
    const ctx = ctxOf();
    await students(ctx, { action: "delete", userId: "s1" });
    const etags = Object.fromEntries(ctx.names("platform/").filter(n => !n.startsWith("platform/audit")).map(n => [n, ctx.store.get(n).etag]));
    ctx.setJson(RECORD_PREFIX + "s1.json", { schemaVersion: 1, studentId: "s1", requestedAt: new Date().toISOString(), phase: "submissions", cursor: "", counts: {} });
    await badge(ctx);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    for (const [n, etag] of Object.entries(etags)) expect(ctx.store.get(n)?.etag, n).toBe(etag);
  });

  it("a concurrent write to a submission during the removal is kept (compare-and-swap retried on the fresh copy): no mark is lost", async () => {
    let fired = false;
    const ctx = ctxOf({
      beforeConditionalUpload(name, api) {
        if (fired || name !== "platform/submissions/a1/s1.json") return;
        fired = true;
        const cur = api.getJson(name);
        api.setJson(name, { ...cur, attempts: [{ ...cur.attempts[0], score: 10, percentage: 100, manualReviewMarks: { q2: 6 } }] });   // e.g. a regrade lands
      }
    });
    await students(ctx, { action: "delete", userId: "s1" });
    expect(fired).toBe(true);
    const doc = ctx.getJson("platform/submissions/a1/s1.json");
    expect(doc.attempts[0].score).toBe(10);
    expect(doc.attempts[0].manualReviewMarks).toEqual({ q2: 6 });
    expect(doc.studentName).toBe(PLACEHOLDER);
    expect(doc.studentCode).toBeUndefined();
  });

  it("a record never changes the documents of a student who still exists (an aborted delete); a stale one is dropped", async () => {
    const ctx = ctxOf();
    const before = Object.fromEntries(ctx.names("").map(n => [n, ctx.getJson(n)]));
    ctx.setJson(RECORD_PREFIX + "s2.json", { schemaVersion: 1, studentId: "s2", requestedAt: new Date().toISOString(), phase: "submissions", cursor: "", counts: {} });
    await badge(ctx);
    s2Intact(ctx, before);
    expect(ctx.has(RECORD_PREFIX + "s2.json")).toBe(true);                          // recent: the delete may still be running
    ctx.setJson(RECORD_PREFIX + "s2.json", { schemaVersion: 1, studentId: "s2", requestedAt: OLD, phase: "submissions", cursor: "", counts: {} });
    await badge(ctx);
    s2Intact(ctx, before);
    expect(ctx.has(RECORD_PREFIX + "s2.json")).toBe(false);                         // stale and the student exists → dropped
  });

  it("many documents are handled in bounded steps across polls, resuming where the last step stopped, never in one unbounded request", async () => {
    const ctx = ctxOf();
    const total = 130;
    for (let i = 0; i < total; i++) {
      const code = "G" + String(i).padStart(5, "0");
      ctx.setJson("platform/games/live-challenge-sessions/" + code + ".json", { ...session(), sessionId: code, joinCode: code });
    }
    let writes = 0;
    const orig = ctx.container.getBlockBlobClient.bind(ctx.container);
    ctx.container.getBlockBlobClient = name => { const c = orig(name); const up = c.upload.bind(c); c.upload = async (...a) => { if (name.startsWith("platform/games/live-challenge-sessions/")) writes++; return up(...a); }; return c; };
    const r = await students(ctx, { action: "delete", userId: "s1" });
    expect(r.jsonBody.identityRemoved).toBe(false);                                 // more than one step's budget
    expect(writes).toBe(STEP_BUDGET - 2);                                           // the two submissions came first in the same step
    expect(ctx.names(RECORD_PREFIX)).toHaveLength(1);
    for (let i = 0; i < 10 && ctx.names(RECORD_PREFIX).length; i++) await badge(ctx);
    expect(writes).toBe(total + 1);                                                 // each session written once: no step started over
    expect(leaks(ctx)).toEqual([]);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
  });

  it("teacher views cope: results statistics are unchanged for the remaining class, the feed shows the placeholder, the live game too", async () => {
    const ctx = ctxOf();
    const results = () => resultsHandler({ method: "GET", url: "https://x/api/assignment-results?assignmentId=a1", headers: { get: () => null } }, ctx.deps);
    const feed = () => teacherFeed({ method: "GET", url: "https://x/api/teacher-achievement-feed?classId=c1", headers: { get: () => null } }, ctx.deps);
    await students(ctx, { action: "delete", userId: "s1" });
    const r = await results();
    expect(r.status).toBe(200);
    expect(r.jsonBody.students.map(s => s.studentId)).toEqual(["s2"]);
    expect(r.jsonBody.stats).toMatchObject({ students: 1, submitted: 1, average: 90 });
    expect(JSON.stringify(r.jsonBody)).not.toContain(ID1);
    const f = await feed();
    expect(f.status).toBe(200);
    const mine = f.jsonBody.posts.find(p => p.postId === "a1_s1");
    expect(mine.studentDisplayName).toBe(PLACEHOLDER);
    expect(JSON.stringify(f.jsonBody)).not.toContain(NAME1);
    const g = await liveSession({ method: "POST", params: { action: "get" }, json: async () => ({ joinCode: "ABCDEF" }) }, ctx.deps);
    expect(g.status).toBe(200);
    expect(JSON.stringify(g.jsonBody)).not.toContain(NAME1);
    expect(JSON.stringify(g.jsonBody)).toContain(PLACEHOLDER);
  });
});

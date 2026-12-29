import { describe, it, expect } from "vitest";
import {
  PLACEHOLDER_NAME, RECORD_PREFIX, PHASE_KEYS, withoutSubmissionIdentity, withoutSessionIdentity, withoutFeedIdentity,
  requestIdentityRemoval, identityRemovalStep, removeIdentityAfterDelete, drainIdentityRemovals, batchReads,
  DRAIN_READ_BUDGET, READ_CONCURRENCY
} from "../src/lib/deleted-student-identity.js";
import { inventoryDeletedStudentIdentity } from "../src/lib/deleted-student-identity-inventory.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// PR-15 — the identity-removal library on its own: the three clean rules, which documents a step may touch, an unreadable document,
// the batch listing cache, the record, and the read-only dry-run inventory. Synthetic data only.

const AT = "2026-12-28T00:00:00.000Z";
const ID = "300000017", NAME = "سلمى اختبار";
const sub = (studentId, extra = {}) => ({ schemaVersion: 1, assignmentId: "a1", studentId, classId: "c1", studentCode: ID, studentName: NAME, attempts: [{ attemptNumber: 1, score: 7 }], updatedAt: "u", ...extra });

describe("the clean rules", () => {
  it("a submission loses studentCode, shows the placeholder, keeps every other field; a second pass changes nothing", () => {
    const doc = sub("s1");
    const next = withoutSubmissionIdentity(doc, "s1", AT);
    expect(next).toEqual({ schemaVersion: 1, assignmentId: "a1", studentId: "s1", classId: "c1", studentName: PLACEHOLDER_NAME, attempts: [{ attemptNumber: 1, score: 7 }], updatedAt: "u", identityRemovedAt: AT });
    expect(doc.studentCode).toBe(ID);                                                // the input is not mutated
    expect(withoutSubmissionIdentity(next, "s1", "later")).toBeNull();
    expect(withoutSubmissionIdentity({ ...next, studentCode: "" }, "s1", "later")).toMatchObject({ identityRemovedAt: AT });   // the first time is kept
  });
  it("a submission of another student, a document without identity, or no document at all is left alone", () => {
    expect(withoutSubmissionIdentity(sub("s2"), "s1", AT)).toBeNull();
    expect(withoutSubmissionIdentity({ assignmentId: "a1", studentId: "s1", attempts: [] }, "s1", AT)).toBeNull();
    expect(withoutSubmissionIdentity(null, "s1", AT)).toBeNull();
    expect(withoutSubmissionIdentity([], "s1", AT)).toBeNull();
  });
  it("a live session changes only the student's own entry", () => {
    const doc = { participants: [{ studentId: "s1", displayName: NAME, answers: [1] }, { studentId: "s2", displayName: "آخر" }] };
    expect(withoutSessionIdentity(doc, "s1")).toEqual({ participants: [{ studentId: "s1", displayName: PLACEHOLDER_NAME, answers: [1] }, { studentId: "s2", displayName: "آخر" }] });
    expect(withoutSessionIdentity(withoutSessionIdentity(doc, "s1"), "s1")).toBeNull();
    expect(withoutSessionIdentity(doc, "s9")).toBeNull();
    expect(withoutSessionIdentity({ participants: "x" }, "s1")).toBeNull();
  });
  it("a feed event shows the placeholder and stops being shared; another student's event is left alone", () => {
    const post = { studentId: "s1", studentDisplayName: NAME, shareWithClass: true, medal: { tier: "gold" } };
    const next = withoutFeedIdentity(post, "s1", AT);
    expect(next).toEqual({ studentId: "s1", studentDisplayName: PLACEHOLDER_NAME, shareWithClass: false, medal: { tier: "gold" }, identityRemovedAt: AT });
    expect(withoutFeedIdentity(next, "s1", AT)).toBeNull();
    expect(withoutFeedIdentity({ ...post, studentId: "s2" }, "s1", AT)).toBeNull();
  });
});

describe("a step", () => {
  it("touches only the student's own documents: a longer id that starts the same, a nested name or another class's event is not one", async () => {
    const ctx = createMemoryContainer({
      "platform/submissions/a1/s1.json": sub("s1"),
      "platform/submissions/a1/s10.json": sub("s10"),
      "platform/submissions/a1/x/s1.json": sub("s1"),
      "platform/feed/c1/a1_s1.json": { studentId: "s1", studentDisplayName: NAME, shareWithClass: true },
      "platform/feed/c1/a1_xs1.json": { studentId: "xs1", studentDisplayName: NAME, shareWithClass: true },
      "platform/feed/c1/a1_s10.json": { studentId: "s10", studentDisplayName: NAME, shareWithClass: true }
    });
    await requestIdentityRemoval(ctx.container, "s1");
    const r = await identityRemovalStep(ctx.container, "s1");
    expect(r).toEqual({ complete: true, counts: { submissions: 1, liveSessions: 0, feedPosts: 1, unreadable: 0 } });
    for (const n of ["platform/submissions/a1/s10.json", "platform/submissions/a1/x/s1.json"]) expect(ctx.getJson(n).studentCode, n).toBe(ID);
    for (const n of ["platform/feed/c1/a1_xs1.json", "platform/feed/c1/a1_s10.json"]) expect(ctx.getJson(n).studentDisplayName, n).toBe(NAME);
  });
  it("an unreadable document is counted, never silently, and passed; the removal still completes", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a2/s1.json": sub("s1") });
    ctx.store.set("platform/submissions/a1/s1.json", { content: Buffer.from("{not json"), etag: "e-x", contentType: "" });
    await requestIdentityRemoval(ctx.container, "s1");
    const r = await removeIdentityAfterDelete(ctx.container, "s1");
    expect(r).toEqual({ complete: true, counts: { submissions: 1, liveSessions: 0, feedPosts: 0, unreadable: 1 } });
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
  });
  it("the phases run in a fixed order: submissions, live sessions, then the feed", () => {
    expect(PHASE_KEYS).toEqual(["submissions", "liveSessions", "feedPosts"]);
  });
  it("the record carries no identity, and an actor that is not a safe id is left out", async () => {
    const ctx = createMemoryContainer({});
    await requestIdentityRemoval(ctx.container, "s1", { actor: "teacher-1" });
    expect(ctx.getJson(RECORD_PREFIX + "s1.json")).toMatchObject({ schemaVersion: 1, studentId: "s1", by: "teacher-1", phase: "submissions", cursor: "" });
    await requestIdentityRemoval(ctx.container, "s2", { actor: "a b/c" });
    expect(ctx.getJson(RECORD_PREFIX + "s2.json").by).toBeUndefined();
    await expect(requestIdentityRemoval(ctx.container, "../x")).rejects.toThrow();
  });
  it("a batch lists each collection once for several students, and still writes from a fresh read", async () => {
    const ctx = createMemoryContainer({
      "platform/submissions/a1/s1.json": sub("s1"), "platform/submissions/a1/s2.json": sub("s2"),
      "platform/games/live-challenge-sessions/AAAAAA.json": { participants: [{ studentId: "s1", displayName: NAME }, { studentId: "s2", displayName: NAME }] }
    });
    const listed = [];
    const reads = batchReads({ listBlobNames: async (c, prefix) => { listed.push(prefix); return ctx.names(prefix); } });
    for (const id of ["s1", "s2"]) { await requestIdentityRemoval(ctx.container, id); expect((await removeIdentityAfterDelete(ctx.container, id, reads)).complete).toBe(true); }
    expect(listed.sort()).toEqual(["platform/feed/", "platform/games/live-challenge-sessions/", "platform/submissions/"]);
    expect(ctx.getJson("platform/games/live-challenge-sessions/AAAAAA.json").participants.map(p => p.displayName)).toEqual([PLACEHOLDER_NAME, PLACEHOLDER_NAME]);
  });
  it("the drain finishes several records within one call's budget and audits each once, for the teacher who deleted, with counts only", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1"), "platform/submissions/a1/s2.json": sub("s2") });
    await requestIdentityRemoval(ctx.container, "s1", { actor: "teacher-1" });
    await requestIdentityRemoval(ctx.container, "s2", { actor: "teacher-2" });
    const audit = [];
    const deps = { recordAuditEvent: async (_c, ev) => { audit.push(ev); }, random: () => 0 };
    expect(await drainIdentityRemovals(ctx.container, deps)).toBe(2);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    expect(await drainIdentityRemovals(ctx.container, deps)).toBe(0);
    expect(audit.map(e => [e.action, e.forTeacher, e.targetId, e.targetLabel])).toEqual([["student.identityRemoved", "teacher-1", "s1", ""], ["student.identityRemoved", "teacher-2", "s2", ""]]);
    expect(JSON.stringify(audit)).not.toContain(ID);
  });
});

// Review fix 1 (F1, F2, F4, R9): one record never holds the others, a corrupt record is recovered, the drain fails closed on a user
// document it cannot read, two concurrent polls audit a removal once, and the work of one poll is bounded however many live games exist.
describe("review fix 1 — independence, fail-closed, exactly-once audit, bounded cost", () => {
  const NOW = Date.parse("2026-12-28T12:00:00.000Z");
  const audited = () => { const audit = []; return { audit, recordAuditEvent: async (_c, ev) => { audit.push(ev); } }; };
  it("F1: a recent aborted delete sorted first never holds a pending removal behind it", async () => {
    const ctx = createMemoryContainer({ "platform/users/a0.json": { userId: "a0", role: "student" }, "platform/submissions/a1/s1.json": sub("s1") });
    ctx.setJson(RECORD_PREFIX + "a0.json", { schemaVersion: 1, studentId: "a0", requestedAt: new Date(NOW - 1000).toISOString(), phase: "submissions", cursor: "", counts: {} });
    await requestIdentityRemoval(ctx.container, "s1");
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(1);
    expect(ctx.getJson("platform/submissions/a1/s1.json").studentCode).toBeUndefined();
    expect(ctx.names(RECORD_PREFIX)).toEqual([RECORD_PREFIX + "a0.json"]);              // the aborted delete is kept while recent
    expect(audit.map(e => e.targetId)).toEqual(["s1"]);
  });
  it("F1: a record that is not JSON is replaced by a fresh one and completed; the others go on; the audit counts it", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1"), "platform/submissions/a1/s2.json": sub("s2") });
    ctx.store.set(RECORD_PREFIX + "s1.json", { content: Buffer.from("{not json"), etag: "e-bad", contentType: "" });
    await requestIdentityRemoval(ctx.container, "s2");
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(2);
    for (const id of ["s1", "s2"]) expect(ctx.getJson("platform/submissions/a1/" + id + ".json").studentCode, id).toBeUndefined();
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    expect(audit.find(e => e.targetId === "s1").details).toMatchObject({ submissions: 1, recovered: 1 });
    expect(JSON.stringify(audit)).not.toContain(ID);
  });
  it("F1: a record whose step fails waits (back-off) while the others complete, and is finished once storage answers", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1"), "platform/submissions/a1/s2.json": sub("s2") });
    await requestIdentityRemoval(ctx.container, "s1");
    await requestIdentityRemoval(ctx.container, "s2");
    let broken = true;
    const real = ctx.container.getBlobClient.bind(ctx.container);
    ctx.container.getBlobClient = name => { const c = real(name); if (broken && name === "platform/submissions/a1/s1.json") c.download = async () => { throw Object.assign(new Error("unavailable"), { statusCode: 503 }); }; return c; };
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(1);
    expect(audit.map(e => e.targetId)).toEqual(["s2"]);
    const waiting = ctx.getJson(RECORD_PREFIX + "s1.json");
    expect(waiting).toMatchObject({ failures: 1 });
    expect(Date.parse(waiting.retryAfter)).toBeGreaterThan(NOW);
    broken = false;
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW + 1000, random: () => 0 })).toBe(0);   // still waiting
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW + 2 * 60 * 1000, random: () => 0 })).toBe(1);
    expect(ctx.getJson("platform/submissions/a1/s1.json").studentCode).toBeUndefined();
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
  });
  it("R9: a user document that cannot be read (a storage error, or not JSON) changes nothing and keeps the record (fail closed)", async () => {
    for (const fault of ["503", "notJson"]) {
      const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
      await requestIdentityRemoval(ctx.container, "s1");
      if (fault === "notJson") ctx.store.set("platform/users/s1.json", { content: Buffer.from("{oops"), etag: "e-u", contentType: "" });
      else {
        ctx.setJson("platform/users/s1.json", { userId: "s1", role: "student" });
        const real = ctx.container.getBlobClient.bind(ctx.container);
        ctx.container.getBlobClient = name => { const c = real(name); if (name === "platform/users/s1.json") c.download = async () => { throw Object.assign(new Error("unavailable"), { statusCode: 503 }); }; return c; };
      }
      const { audit, recordAuditEvent } = audited();
      expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 }), fault).toBe(0);
      expect(ctx.getJson("platform/submissions/a1/s1.json").studentCode, fault).toBe(ID);
      expect(ctx.names(RECORD_PREFIX), fault).toEqual([RECORD_PREFIX + "s1.json"]);
      expect(audit, fault).toEqual([]);
    }
  });
  it("F4: two concurrent polls finish the same removal once: one audit, and the cleared record is never re-created", async () => {
    const ctx = createMemoryContainer({});
    for (let i = 0; i < 70; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: "s1", displayName: NAME }] });
    for (let i = 0; i < 4; i++) ctx.setJson("platform/submissions/a" + i + "/s1.json", sub("s1", { assignmentId: "a" + i }));
    await requestIdentityRemoval(ctx.container, "s1", { actor: "teacher-1" });
    const { audit, recordAuditEvent } = audited();
    const deps = { recordAuditEvent, now: () => NOW, random: () => 0 };
    for (let round = 0; round < 6; round++) {
      await Promise.all([drainIdentityRemovals(ctx.container, deps), drainIdentityRemovals(ctx.container, deps)]);
    }
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    expect(audit.map(e => e.targetId)).toEqual(["s1"]);
    expect(ctx.names("platform/games/live-challenge-sessions/").every(n => ctx.getJson(n).participants[0].displayName === PLACEHOLDER_NAME)).toBe(true);
  });
  it("F4: a poll whose step completes after another poll already cleared the record writes no audit", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    await requestIdentityRemoval(ctx.container, "s1", { actor: "teacher-1" });
    const { audit, recordAuditEvent } = audited();
    const listBlobNames = async (_c, prefix) => {
      if (prefix === "platform/feed/") ctx.store.delete(RECORD_PREFIX + "s1.json");   // the other poll finished and cleared it meanwhile
      return ctx.names(prefix);
    };
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, listBlobNames, now: () => NOW, random: () => 0 })).toBe(0);
    expect(audit).toEqual([]);
    expect(ctx.getJson("platform/submissions/a1/s1.json").studentCode).toBeUndefined();
  });
  it("F4: a step that stops at its budget never re-creates a record another poll cleared meanwhile", async () => {
    const ctx = createMemoryContainer({});
    for (let i = 0; i < 70; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: "s1", displayName: NAME }] });
    await requestIdentityRemoval(ctx.container, "s1");
    const listBlobNames = async (_c, prefix) => {
      if (prefix === "platform/games/live-challenge-sessions/") ctx.store.delete(RECORD_PREFIX + "s1.json");
      return ctx.names(prefix);
    };
    expect(await drainIdentityRemovals(ctx.container, { listBlobNames, now: () => NOW, random: () => 0 })).toBe(0);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
  });
  it("F4: a progress write adds this step's counts to the stored ones (a resumed removal keeps the earlier counts)", async () => {
    const ctx = createMemoryContainer({});
    for (let i = 0; i < 60; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: "s1", displayName: NAME }] });
    ctx.setJson(RECORD_PREFIX + "s1.json", { schemaVersion: 1, studentId: "s1", requestedAt: new Date(NOW).toISOString(), phase: "liveSessions", cursor: "", counts: { submissions: 2, liveSessions: 0, feedPosts: 0, unreadable: 1 } });
    expect(await drainIdentityRemovals(ctx.container, { now: () => NOW, random: () => 0 })).toBe(0);
    expect(ctx.getJson(RECORD_PREFIX + "s1.json").counts).toEqual({ submissions: 2, liveSessions: 50, feedPosts: 0, unreadable: 1 });
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(1);
    expect(audit[0].details).toMatchObject({ submissions: 2, liveSessions: 60, feedPosts: 0, unreadable: 1 });
  });
  it("F2: 60 live games the student never played in do not stop a delete's inline step; reads are bounded and run a few at once", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    for (let i = 0; i < 60; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: "x" + i, displayName: "لاعب" }] });
    ctx.setJson("platform/games/live-challenge-sessions/ZZZZZZ.json", { participants: [{ studentId: "s1", displayName: NAME }] });
    await requestIdentityRemoval(ctx.container, "s1");
    const r = await removeIdentityAfterDelete(ctx.container, "s1");
    expect(r).toMatchObject({ complete: true, counts: { submissions: 1, liveSessions: 1 } });
    expect(ctx.getJson("platform/games/live-challenge-sessions/ZZZZZZ.json").participants[0].displayName).toBe(PLACEHOLDER_NAME);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
  });
  it("F2: with 1000 live games, every poll reads at most its budget and the removal finishes in a bounded number of polls", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    const N = 1000;
    for (let i = 0; i < N; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: i % 100 === 7 ? "s1" : "x" + i, displayName: i % 100 === 7 ? NAME : "لاعب" }] });
    await requestIdentityRemoval(ctx.container, "s1");
    let reads = 0, inFlight = 0, maxInFlight = 0;
    const real = ctx.container.getBlobClient.bind(ctx.container);
    ctx.container.getBlobClient = name => {
      const c = real(name); const d = c.download.bind(c);
      c.download = async (...a) => { reads++; inFlight++; maxInFlight = Math.max(maxInFlight, inFlight); try { await new Promise(res => setTimeout(res, 0)); return await d(...a); } finally { inFlight--; } };
      return c;
    };
    const perPoll = [];
    let polls = 0;
    while (ctx.names(RECORD_PREFIX).length && polls < 20) { reads = 0; await drainIdentityRemovals(ctx.container, { now: () => NOW, random: () => 0 }); perPoll.push(reads); polls++; }
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    expect(polls).toBeLessThanOrEqual(6);                                              // 1000 games, 200 per poll → at most 6 polls
    // A poll: the record and the user document, then at most 200 documents (the written value, not the module's constant), each
    // changed one read again under CAS (≤ 10 here), plus the record's progress read. The first poll uses its whole budget.
    for (const n of perPoll) expect(n).toBeLessThanOrEqual(2 + 200 + 10 + 2);
    expect(perPoll[0]).toBeGreaterThanOrEqual(200);
    expect(DRAIN_READ_BUDGET).toBe(200);
    expect(READ_CONCURRENCY).toBe(8);
    expect(maxInFlight).toBeLessThanOrEqual(8);
    expect(maxInFlight).toBeGreaterThan(1);                                            // they do run a few at once
    expect(ctx.names("platform/games/live-challenge-sessions/").filter(n => JSON.stringify(ctx.getJson(n)).includes(NAME))).toEqual([]);
  });
  it("RF2 (Q6): a delete's inline step reads at most 400 documents (the written value) and leaves the rest pending", async () => {
    const ctx = createMemoryContainer({});
    for (let i = 0; i < 1000; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: "x" + i, displayName: "لاعب" }] });
    await requestIdentityRemoval(ctx.container, "s1");
    let reads = 0;
    const real = ctx.container.getBlobClient.bind(ctx.container);
    ctx.container.getBlobClient = name => { const c = real(name); const d = c.download.bind(c); c.download = async (...a) => { reads++; return d(...a); }; return c; };
    const r = await removeIdentityAfterDelete(ctx.container, "s1");
    expect(r.complete).toBe(false);
    expect(reads).toBeGreaterThanOrEqual(400);
    expect(reads).toBeLessThanOrEqual(1 + 400 + 1);                                    // the record, 400 sessions, the progress write's read
    expect(ctx.getJson(RECORD_PREFIX + "s1.json")).toMatchObject({ phase: "liveSessions", cursor: "platform/games/live-challenge-sessions/G00399.json" });
  });
  it("R14: a concurrent write to a feed event or a live game during the removal is kept (compare-and-swap, never overwritten)", async () => {
    const FEED = "platform/feed/c1/a1_s1.json", GAME = "platform/games/live-challenge-sessions/AAAAAA.json";
    const once = new Set();
    const ctx = createMemoryContainer({
      [FEED]: { studentId: "s1", studentDisplayName: NAME, shareWithClass: true, reactions: { heart: [] }, teacherNote: "" },
      [GAME]: { participants: [{ studentId: "s1", displayName: NAME, answers: [] }, { studentId: "s2", displayName: "رامي", answers: [] }] }
    }, {
      beforeConditionalUpload(name, api) {
        if (once.has(name) || (name !== FEED && name !== GAME)) return;
        once.add(name);
        const d = api.getJson(name);
        if (name === FEED) { d.reactions.heart.push("s2"); d.teacherNote = "أحسنت"; }
        else d.participants[1].answers.push({ q: 0, correct: true });
        api.setJson(name, d);
      }
    });
    await requestIdentityRemoval(ctx.container, "s1");
    expect((await removeIdentityAfterDelete(ctx.container, "s1")).complete).toBe(true);
    expect(ctx.getJson(FEED)).toMatchObject({ studentDisplayName: PLACEHOLDER_NAME, shareWithClass: false, reactions: { heart: ["s2"] }, teacherNote: "أحسنت" });
    expect([...once].sort()).toEqual([FEED, GAME]);
    expect(ctx.getJson(GAME).participants).toEqual([{ studentId: "s1", displayName: PLACEHOLDER_NAME, answers: [] }, { studentId: "s2", displayName: "رامي", answers: [{ q: 0, correct: true }] }]);
  });
});

describe("the dry-run inventory (students deleted before PR-15)", () => {
  it("counts what the removal would change for students without a user document, writes nothing, and names nobody", async () => {
    const ctx = createMemoryContainer({
      "platform/users/s2.json": { userId: "s2", role: "student", displayName: "باقٍ", code: "300000025" },
      "platform/submissions/a1/gone1.json": sub("gone1"),
      "platform/submissions/a2/gone1.json": sub("gone1", { studentName: PLACEHOLDER_NAME, studentCode: undefined }),
      "platform/submissions/a1/s2.json": sub("s2"),
      "platform/feed/c1/a1_gone1.json": { studentId: "gone1", studentDisplayName: NAME, shareWithClass: true },
      "platform/feed/c1/a1_s2.json": { studentId: "s2", studentDisplayName: "باقٍ", shareWithClass: true },
      "platform/games/live-challenge-sessions/AAAAAA.json": { participants: [{ studentId: "gone2", displayName: NAME }, { studentId: "s2", displayName: "باقٍ" }] },
      [RECORD_PREFIX + "gone3.json"]: { schemaVersion: 1, studentId: "gone3" }
    });
    const before = new Map(ctx.names("").map(n => [n, ctx.store.get(n).etag]));
    const report = await inventoryDeletedStudentIdentity(ctx.container);
    expect(report).toEqual({
      users: 1, pendingRemovalRecords: 1,
      submissions: { ofDeletedStudents: 2, withIdentity: 1, alreadyRemoved: 1, unreadable: 0 },
      feedPosts: { ofDeletedStudents: 1, withIdentity: 1, alreadyRemoved: 0, unreadable: 0 },
      liveSessions: { scanned: 1, withDeletedStudentName: 1, entriesWithName: 1, unreadable: 0 },
      deletedStudentsWithLeftovers: 2
    });
    expect(new Map(ctx.names("").map(n => [n, ctx.store.get(n).etag]))).toEqual(before);
    expect(JSON.stringify(report)).not.toMatch(/gone|s2|300000|سلمى/);
  });
});

// Review fix 2 (the re-review's surviving mutants Q2, Q4, Q5, Q7, Q8; residuals Pa, Pa2): the secondary paths of exactly-once and
// no re-creation, the per-poll record cap and its rotating start, and a record that is JSON but not an object.
describe("review fix 2 — secondary paths, record cap and rotation, non-object records", () => {
  const NOW = Date.parse("2026-12-29T12:00:00.000Z");
  const audited = () => { const audit = []; return { audit, recordAuditEvent: async (_c, ev) => { audit.push(ev); } }; };
  const sessions = (ctx, n) => { for (let i = 0; i < n; i++) ctx.setJson("platform/games/live-challenge-sessions/G" + String(i).padStart(5, "0") + ".json", { participants: [{ studentId: "s1", displayName: NAME }] }); };
  it("Q2: the replacement of a corrupt record is conditional: a record another poll repaired meanwhile is never overwritten", async () => {
    const REC = RECORD_PREFIX + "s1.json";
    let fired = false;
    const theirs = { schemaVersion: 1, studentId: "s1", requestedAt: new Date(NOW).toISOString(), by: "teacher-9", phase: "feedPosts", cursor: "", counts: { submissions: 1, liveSessions: 0, feedPosts: 0, unreadable: 0 }, recovered: 1 };
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") }, {
      beforeConditionalUpload(name, api) { if (fired || name !== REC) return; fired = true; api.setJson(name, theirs); }
    });
    ctx.store.set(REC, { content: Buffer.from("{not json"), etag: "e-bad", contentType: "" });
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(0);
    expect(fired).toBe(true);
    expect(ctx.getJson(REC)).toEqual(theirs);
    expect(audit).toEqual([]);
  });
  it("Q4: a progress write never moves a record back behind what another poll saved meanwhile", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    sessions(ctx, 70);
    await requestIdentityRemoval(ctx.container, "s1");
    const listBlobNames = async (_c, prefix) => {
      if (prefix === "platform/submissions/") { const r = ctx.getJson(RECORD_PREFIX + "s1.json"); ctx.setJson(RECORD_PREFIX + "s1.json", { ...r, phase: "feedPosts", cursor: "" }); }
      return ctx.names(prefix);
    };
    expect(await drainIdentityRemovals(ctx.container, { listBlobNames, now: () => NOW, random: () => 0 })).toBe(0);
    expect(ctx.getJson(RECORD_PREFIX + "s1.json")).toMatchObject({ phase: "feedPosts", cursor: "" });
  });
  it("Q5: a back-off after another poll cleared the record never re-creates it", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    await requestIdentityRemoval(ctx.container, "s1");
    const real = ctx.container.getBlobClient.bind(ctx.container);
    ctx.container.getBlobClient = name => {
      const c = real(name);
      if (name === "platform/submissions/a1/s1.json") c.download = async () => { ctx.store.delete(RECORD_PREFIX + "s1.json"); throw Object.assign(new Error("unavailable"), { statusCode: 503 }); };
      return c;
    };
    expect(await drainIdentityRemovals(ctx.container, { now: () => NOW, random: () => 0 })).toBe(0);
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
  });
  it("Q7: one poll looks at 20 records at most, whatever its budget", async () => {
    const ctx = createMemoryContainer({});
    for (let i = 0; i < 25; i++) { const id = "s" + String(i).padStart(2, "0"); ctx.setJson("platform/submissions/a1/" + id + ".json", sub(id)); await requestIdentityRemoval(ctx.container, id); }
    expect(await drainIdentityRemovals(ctx.container, { now: () => NOW, random: () => 0 })).toBe(20);
    expect(ctx.names(RECORD_PREFIX)).toHaveLength(5);
    expect(await drainIdentityRemovals(ctx.container, { now: () => NOW, random: () => 0 })).toBe(5);
  });
  it("Q8: a poll starts at a rotating place, so a budget spent early does not always favour the first records", async () => {
    const ctx = createMemoryContainer({});
    for (const id of ["s0", "s1", "s2", "s3"]) { ctx.setJson("platform/submissions/a1/" + id + ".json", sub(id)); await requestIdentityRemoval(ctx.container, id); }
    expect(await drainIdentityRemovals(ctx.container, { now: () => NOW, random: () => 0.5 }, { budget: { writes: 1, reads: 200 } })).toBe(1);
    expect(ctx.names(RECORD_PREFIX).sort()).toEqual(["s0", "s1", "s3"].map(id => RECORD_PREFIX + id + ".json"));
    expect(ctx.getJson("platform/submissions/a1/s2.json").studentCode).toBeUndefined();
    expect(ctx.getJson("platform/submissions/a1/s0.json").studentCode).toBe(ID);
  });
  it("Pa: a record that is JSON but not an object (e.g. []) is restarted like a corrupt one, and the removal completes", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    ctx.setJson(RECORD_PREFIX + "s1.json", []);
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(1);
    expect(ctx.getJson("platform/submissions/a1/s1.json").studentCode).toBeUndefined();
    expect(ctx.names(RECORD_PREFIX)).toEqual([]);
    expect(audit[0].details).toMatchObject({ recovered: 1 });
    expect(audit[0].forTeacher).toBeUndefined();                                       // nothing readable names the deleting teacher
  });
  it("Pa2: a corrupt record that still names the deleting teacher keeps it, so the completion reaches that teacher's log", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1") });
    ctx.store.set(RECORD_PREFIX + "s1.json", { content: Buffer.from('{"schemaVersion":1,"studentId":"s1","by":"teacher-1","phase":"subm'), etag: "e-cut", contentType: "" });
    const { audit, recordAuditEvent } = audited();
    expect(await drainIdentityRemovals(ctx.container, { recordAuditEvent, now: () => NOW, random: () => 0 })).toBe(1);
    expect(audit[0]).toMatchObject({ action: "student.identityRemoved", forTeacher: "teacher-1", targetId: "s1", details: { recovered: 1 } });
  });
});

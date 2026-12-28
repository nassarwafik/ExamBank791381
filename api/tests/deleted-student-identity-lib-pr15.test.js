import { describe, it, expect } from "vitest";
import {
  PLACEHOLDER_NAME, RECORD_PREFIX, PHASE_KEYS, withoutSubmissionIdentity, withoutSessionIdentity, withoutFeedIdentity,
  requestIdentityRemoval, identityRemovalStep, removeIdentityAfterDelete, drainIdentityRemovals, batchReads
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
  it("the drain finishes one record per call and audits it for the teacher who deleted, with counts only", async () => {
    const ctx = createMemoryContainer({ "platform/submissions/a1/s1.json": sub("s1"), "platform/submissions/a1/s2.json": sub("s2") });
    await requestIdentityRemoval(ctx.container, "s1", { actor: "teacher-1" });
    await requestIdentityRemoval(ctx.container, "s2", { actor: "teacher-2" });
    const audit = [];
    const deps = { recordAuditEvent: async (_c, ev) => { audit.push(ev); } };
    expect(await drainIdentityRemovals(ctx.container, deps)).toBe(1);
    expect(ctx.names(RECORD_PREFIX)).toEqual([RECORD_PREFIX + "s2.json"]);
    expect(await drainIdentityRemovals(ctx.container, deps)).toBe(1);
    expect(audit.map(e => [e.action, e.forTeacher, e.targetId, e.targetLabel])).toEqual([["student.identityRemoved", "teacher-1", "s1", ""], ["student.identityRemoved", "teacher-2", "s2", ""]]);
    expect(JSON.stringify(audit)).not.toContain(ID);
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

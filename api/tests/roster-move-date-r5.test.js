import { describe, it, expect } from "vitest";
import { handler as studentsHandler } from "../src/functions/manage-students.js";
import { studentCodeHash } from "../src/lib/student-auth.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Roster polish R5 (owner decision 4, 2026-12-16) — a move of a HOME student into another class records when it happened
// (`classJoinedAt` on the student document), and the roster's «الواجبات» count no longer asks a moved student for what fell due in
// the new class before the move. A record without the date (created in the class, or moved before R5) is "unknown": every
// assignment of the class counts, exactly as in R4. Nothing is migrated.

const NOW = Date.now();   // the move is stamped with the real clock, so the fixture is built around it
const iso = ms => new Date(ms).toISOString();
const D = 24 * 3600 * 1000;
const AUTH = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
const authName = code => "platform/auth/" + studentCodeHash(code) + ".json";
const user = (userId, classId, code, over = {}) => ({ userId, role: "student", active: true, archived: false, classId, displayName: "طالب " + userId, firstName: "طالب", familyName: userId, code, identityNumber: code, authVersion: 1, ...over });
const login = (userId, code) => ({ userId, codeHash: studentCodeHash(code), salt: "x", passwordHash: "y", active: true, authVersion: 1, createdAt: "2020-01-01T00:00:00.000Z" });
const A = (id, classId, dueMs) => ({ assignmentId: id, classId, status: "published", title: id, dueAt: iso(dueMs), examSnapshot: { questions: [] } });
const handed = (assignmentId, studentId, classId) => ({ assignmentId, studentId, classId, attempts: [{ attemptNumber: 1, submittedAt: iso(NOW - 6 * D), score: 5, percentage: 50, finalized: true }], activeAttempt: null });

function ctxOf(extra = {}) {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف 1", grade: "العاشر", schoolYear: "2026-2027", active: true, status: "active", studentIds: ["s1", "s2"] },
    "platform/classes/c2.json": { classId: "c2", name: "صف 2", grade: "العاشر", schoolYear: "2026-2027", active: true, status: "active", studentIds: ["s3"] },
    "platform/users/s1.json": user("s1", "c1", "100000001"),
    "platform/users/s2.json": user("s2", "c1", "100000002"),
    "platform/users/s3.json": user("s3", "c2", "100000003"),
    [authName("100000001")]: login("s1", "100000001"),
    [authName("100000002")]: login("s2", "100000002"),
    [authName("100000003")]: login("s3", "100000003"),
    // c2's work: one fell due five days ago, one yesterday
    "platform/assignments/old.json": A("old", "c2", NOW - 5 * D),
    "platform/assignments/new.json": A("new", "c2", NOW - 1 * D),
    ...extra
  });
  ctx.deps = { ...AUTH, container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, nowMs: NOW };
  return ctx;
}
const post = (ctx, body) => studentsHandler({ method: "POST", url: "https://x/api/students", json: async () => body }, ctx.deps);
const list = (ctx, classId) => studentsHandler({ method: "GET", url: "https://x/api/students?classId=" + classId, json: async () => ({}) }, ctx.deps);
const rowOf = (r, id) => r.jsonBody.students.find(s => s.userId === id);
const isoNear = v => { const t = Date.parse(String(v || "")); return Number.isFinite(t) && Math.abs(t - Date.now()) < 60_000; };

describe("R5 — a move records when the student entered the class", () => {
  it("bulk move: the moved student's document gets classJoinedAt (now), the one not moved does not", async () => {
    const ctx = ctxOf();
    const r = await post(ctx, { action: "bulkAction", operation: "move", userIds: ["s1"], targetClassId: "c2" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.processed).toBe(1);
    const s1 = ctx.getJson("platform/users/s1.json");
    expect(s1.classId).toBe("c2");
    expect(isoNear(s1.classJoinedAt)).toBe(true);
    expect(s1.classJoinedAt).toBe(s1.updatedAt);
    expect(ctx.getJson("platform/users/s2.json").classJoinedAt).toBeUndefined();
  });

  it("a «move» to the class the student is already in records nothing", async () => {
    const ctx = ctxOf();
    await post(ctx, { action: "bulkAction", operation: "move", userIds: ["s3"], targetClassId: "c2" });
    expect(ctx.getJson("platform/users/s3.json").classJoinedAt).toBeUndefined();
  });

  it("the edit form: a new class records the date; an edit that keeps the class leaves it as it was", async () => {
    const ctx = ctxOf();
    const moved = await post(ctx, { action: "update", userId: "s1", firstName: "طالب", familyName: "s1", identityNumber: "100000001", classId: "c2" });
    expect(moved.status).toBe(200);
    const s1 = ctx.getJson("platform/users/s1.json");
    expect(s1.classId).toBe("c2");
    expect(isoNear(s1.classJoinedAt)).toBe(true);

    const kept = ctxOf({ "platform/users/s2.json": user("s2", "c1", "100000002", { classJoinedAt: "2026-09-01T00:00:00.000Z" }) });
    const r = await post(kept, { action: "update", userId: "s2", firstName: "اسم", familyName: "جديد", identityNumber: "100000002", classId: "c1" });
    expect(r.status).toBe(200);
    expect(kept.getJson("platform/users/s2.json").classJoinedAt).toBe("2026-09-01T00:00:00.000Z");
    expect(kept.getJson("platform/users/s2.json").firstName).toBe("اسم");
  });

  it("the date never reaches the client's student row (only the count it shapes)", async () => {
    const ctx = ctxOf({ "platform/users/s1.json": user("s1", "c2", "100000001", { classJoinedAt: iso(NOW - 3 * D) }) });
    const r = await list(ctx, "c2");
    expect(r.status).toBe(200);
    expect(rowOf(r, "s1")).not.toHaveProperty("classJoinedAt");
  });
});

describe("R5 — the «الواجبات» count honours the move date", () => {
  it("moved three days ago: what fell due before is not asked; what fell due after is", async () => {
    const ctx = ctxOf({ "platform/users/s1.json": user("s1", "c2", "100000001", { classJoinedAt: iso(NOW - 3 * D) }) });
    const r = await list(ctx, "c2");
    expect(rowOf(r, "s1").assignmentProgress).toMatchObject({ due: 1, submitted: 0, missing: 1 });
  });

  it("work handed in before the move still counts as handed in (the date only spares, never removes)", async () => {
    const ctx = ctxOf({
      "platform/users/s1.json": user("s1", "c2", "100000001", { classJoinedAt: iso(NOW - 3 * D) }),
      "platform/submissions/old/s1.json": handed("old", "s1", "c2")
    });
    expect(rowOf(await list(ctx, "c2"), "s1").assignmentProgress).toMatchObject({ due: 2, submitted: 1, missing: 1 });
  });

  it("no date (created in the class, or moved before R5): every assignment of the class counts, as in R4", async () => {
    const r = await list(ctxOf(), "c2");
    expect(rowOf(r, "s3").assignmentProgress).toMatchObject({ due: 2, submitted: 0, missing: 2 });
  });

  it("an unreadable date is unknown, never a reason to drop work", async () => {
    const ctx = ctxOf({ "platform/users/s3.json": user("s3", "c2", "100000003", { classJoinedAt: "not a date" }) });
    expect(rowOf(await list(ctx, "c2"), "s3").assignmentProgress).toMatchObject({ due: 2, missing: 2 });
  });

  it("the date of the HOME class is not used for a class the student is only shared into", async () => {
    const ctx = ctxOf({
      // s1's home is c1 (joined yesterday); shared into c2 ten days ago — c2 counts from the share, not from the home move
      "platform/users/s1.json": user("s1", "c1", "100000001", { classJoinedAt: iso(NOW - 0.5 * D), sharedClasses: [{ classId: "c2", addedAt: iso(NOW - 10 * D), addedBy: "owner" }] })
    });
    expect(rowOf(await list(ctx, "c2"), "s1").assignmentProgress).toMatchObject({ due: 2, missing: 2 });
  });

  it("end to end: a bulk move, then the new class's roster no longer asks for what fell due before it", async () => {
    const ctx = ctxOf();
    expect((await post(ctx, { action: "bulkAction", operation: "move", userIds: ["s2"], targetClassId: "c2" })).status).toBe(200);
    // the move is stamped with the real clock (after NOW), so both c2 assignments fell due before it
    const r = await list(ctx, "c2");
    expect(rowOf(r, "s2").assignmentProgress).toMatchObject({ due: 0, submitted: 0, missing: 0 });
    expect(rowOf(r, "s3").assignmentProgress).toMatchObject({ due: 2, missing: 2 });
  });
});

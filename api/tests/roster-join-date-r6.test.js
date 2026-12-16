import { describe, it, expect } from "vitest";
import { handler as studentsHandler } from "../src/functions/manage-students.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Roster polish R6 (owner decision 2026-12-16, «ابدأ المرحلة السادسة»: the join date for new students) — a home student is asked
// only for what fell due after the LATER of their account's creation (`createdAt`) and their last move into the class (R5,
// `classJoinedAt`). A student created mid-year is not charged for what fell due before they existed. Work handed in always counts.
// Either date may be missing or unreadable (unknown); with neither, every assignment counts, as in R4. Nothing is migrated.

const NOW = Date.now();   // creation is stamped with the real clock, so the fixture is built around it
const iso = ms => new Date(ms).toISOString();
const D = 24 * 3600 * 1000;
const AUTH = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
const user = (userId, classId, code, over = {}) => ({ userId, role: "student", active: true, archived: false, classId, displayName: "طالب " + userId, firstName: "طالب", familyName: userId, code, identityNumber: code, authVersion: 1, ...over });
const A = (id, dueMs) => ({ assignmentId: id, classId: "c1", status: "published", title: id, dueAt: iso(dueMs), examSnapshot: { questions: [] } });
const handed = (assignmentId, studentId) => ({ assignmentId, studentId, classId: "c1", attempts: [{ attemptNumber: 1, submittedAt: iso(NOW - 9 * D), score: 5, percentage: 50, finalized: true }], activeAttempt: null });

function ctxOf(students = {}, extra = {}) {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف 1", grade: "العاشر", schoolYear: "2026-2027", active: true, status: "active", studentIds: Object.keys(students) },
    ...Object.fromEntries(Object.entries(students).map(([id, over]) => ["platform/users/" + id + ".json", user(id, "c1", "10000000" + id.slice(-1), over)])),
    "platform/assignments/early.json": A("early", NOW - 10 * D),   // fell due ten days ago
    "platform/assignments/late.json": A("late", NOW - 2 * D),      // fell due two days ago
    ...extra
  });
  ctx.deps = { ...AUTH, container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, nowMs: NOW };
  return ctx;
}
const post = (ctx, body) => studentsHandler({ method: "POST", url: "https://x/api/students", json: async () => body }, ctx.deps);
const list = ctx => studentsHandler({ method: "GET", url: "https://x/api/students?classId=c1", json: async () => ({}) }, ctx.deps);
const progressOf = async (ctx, id) => (await list(ctx)).jsonBody.students.find(s => s.userId === id).assignmentProgress;

describe("R6 — a home student is asked from the later of creation and the last move", () => {
  it("created five days ago: what fell due before is not asked, what fell due after is", async () => {
    expect(await progressOf(ctxOf({ s1: { createdAt: iso(NOW - 5 * D) } }), "s1")).toMatchObject({ due: 1, submitted: 0, missing: 1 });
  });

  it("created at the start of the year: every assignment is asked (nothing changes for the class's own students)", async () => {
    expect(await progressOf(ctxOf({ s1: { createdAt: iso(NOW - 60 * D) } }), "s1")).toMatchObject({ due: 2, missing: 2 });
  });

  it("work handed in before the creation date still counts as handed in (a date only spares, never removes)", async () => {
    const ctx = ctxOf({ s1: { createdAt: iso(NOW - 5 * D) } }, { "platform/submissions/early/s1.json": handed("early", "s1") });
    expect(await progressOf(ctx, "s1")).toMatchObject({ due: 2, submitted: 1, missing: 1 });
  });

  it("the later date wins: created long ago but moved in five days ago → from the move (R5 unchanged)", async () => {
    expect(await progressOf(ctxOf({ s1: { createdAt: iso(NOW - 60 * D), classJoinedAt: iso(NOW - 5 * D) } }), "s1")).toMatchObject({ due: 1, missing: 1 });
  });

  it("the later date wins: an old move but a newer creation (an account re-created) → from the creation", async () => {
    expect(await progressOf(ctxOf({ s1: { createdAt: iso(NOW - 5 * D), classJoinedAt: iso(NOW - 60 * D) } }), "s1")).toMatchObject({ due: 1, missing: 1 });
  });

  it("no dates at all (old records): every assignment is asked, as in R4", async () => {
    expect(await progressOf(ctxOf({ s1: {} }), "s1")).toMatchObject({ due: 2, missing: 2 });
  });

  it("an unreadable creation date is unknown — the move date alone decides, or nothing does", async () => {
    expect(await progressOf(ctxOf({ s1: { createdAt: "garbage" } }), "s1")).toMatchObject({ due: 2, missing: 2 });
    expect(await progressOf(ctxOf({ s1: { createdAt: "garbage", classJoinedAt: iso(NOW - 5 * D) } }), "s1")).toMatchObject({ due: 1, missing: 1 });
  });

  it("a shared row keeps its own addedAt: the student's creation in their home class is not used for it", async () => {
    const ctx = ctxOf({}, {
      "platform/classes/c2.json": { classId: "c2", name: "صف 2", active: true, status: "active", studentIds: ["s9"] },
      "platform/users/s9.json": user("s9", "c2", "100000009", { createdAt: iso(NOW - 60 * D), sharedClasses: [{ classId: "c1", addedAt: iso(NOW - 5 * D), addedBy: "owner" }] })
    });
    expect(await progressOf(ctx, "s9")).toMatchObject({ due: 1, missing: 1 });
  });

  it("end to end: a student created now through the route is asked for none of the class's past work", async () => {
    const ctx = ctxOf({ s1: { createdAt: iso(NOW - 60 * D) } });
    const r = await post(ctx, { action: "create", classId: "c1", firstName: "منضم", familyName: "جديد", identityNumber: "200000001" });
    expect(r.status).toBe(200);
    const id = r.jsonBody.student.userId;
    expect(await progressOf(ctx, id)).toMatchObject({ due: 0, submitted: 0, missing: 0 });
    expect(await progressOf(ctx, "s1")).toMatchObject({ due: 2, missing: 2 });   // the class's own student is unchanged
  });
});

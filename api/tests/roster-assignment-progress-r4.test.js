import { describe, it, expect } from "vitest";
import { deriveStudentAssignmentProgress, excusedAssignments } from "../src/lib/student-assignment-progress.js";
import { handler as studentHandler } from "../src/functions/manage-students.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Roster polish R4 — the roster's «الواجبات» column counts «سلّم س من م» per student of the listed class, by the rule the owner
// accepted on 2026-12-16 (lib/student-assignment-progress.js). These tests pin each row of the proposal's edge-case table, the worked
// example, the fail-closed paths and the capability boundary of the real GET /api/students route.

const NOW = Date.parse("2026-12-16T12:00:00.000Z");
const iso = ms => new Date(ms).toISOString();
const H = 3600 * 1000, D = 24 * H;
const A = (id, over = {}) => ({ assignmentId: id, classId: "c1", status: "published", title: id, dueAt: iso(NOW - D), examSnapshot: { questions: [] }, ...over });
const done = { attemptNumber: 1, submittedAt: iso(NOW - 2 * D), score: 5, percentage: 50, finalized: true };
const S = (id, over = {}) => ({ assignmentId: id, studentId: "s1", classId: "c1", attempts: [done], activeAttempt: null, ...over });
const run = (assignments, submissions = [], extra = {}) => deriveStudentAssignmentProgress({
  classId: "c1", assignments, nowMs: NOW,
  submissions: new Map(submissions.map(s => [s.assignmentId, s])),
  ...extra
});

describe("R4 — the counting rule (pure)", () => {
  it("the proposal's worked example: handed in 2 of 4, missed 2 (1 still in its late window), 1 open now", () => {
    const assignments = [
      A("sheet1"),                                                                                // closed, handed in
      A("quiz"),                                                                                  // closed, not handed in
      A("loops", { dueAt: iso(NOW - H), latePolicy: { windowHours: 48, deductionPercent: 10 } }), // due, still in the late window
      A("project", { dueAt: iso(NOW - D) }),                                                      // extended for this student
      A("arrays", { dueAt: iso(NOW + 3 * D) }),                                                   // open, handed in early
      A("selfTraining", { activityContext: "training" }),                                         // training: never counted
      A("review", { openAt: iso(NOW + 5 * D), dueAt: iso(NOW + 9 * D) })                         // scheduled: never counted
    ];
    const r = run(assignments, [S("sheet1"), S("arrays"), S("project", { attempts: [], dueAtOverride: iso(NOW + 7 * D) })]);
    expect(r).toEqual({ due: 4, submitted: 2, missing: 2, inLateWindow: 1, lateUntil: iso(NOW - H + 48 * H), openNow: 1, incomplete: false });
  });

  it("a draft, an archived and another class's assignment never count", () => {
    const r = run([A("d", { status: "draft" }), A("x", { status: "archived", archivedFromStatus: "published" }), A("o", { classId: "c2" })], [S("x"), S("o")]);
    expect(r).toMatchObject({ due: 0, submitted: 0, missing: 0, openNow: 0 });
  });

  it("no due date: due only once handed in (decision 2)", () => {
    expect(run([A("n", { dueAt: "" })])).toMatchObject({ due: 0, missing: 0, openNow: 1 });
    expect(run([A("n", { dueAt: "" })], [S("n")])).toMatchObject({ due: 1, submitted: 1 });
  });

  it("the due instant itself is not yet due; one millisecond later it is", () => {
    expect(run([A("e", { dueAt: iso(NOW) })])).toMatchObject({ due: 0, openNow: 1 });
    expect(run([A("e", { dueAt: iso(NOW - 1) })])).toMatchObject({ due: 1, missing: 1, openNow: 0 });
  });

  it("openAt in the past counts; openAt in the future does not, even when its due date is past", () => {
    expect(run([A("p", { openAt: iso(NOW - 2 * D) })])).toMatchObject({ due: 1, missing: 1 });
    expect(run([A("f", { openAt: iso(NOW + H), dueAt: iso(NOW - D) })])).toMatchObject({ due: 0, missing: 0, openNow: 0 });
  });

  it("a student's own extension decides (the later of the two dates)", () => {
    expect(run([A("x")], [S("x", { attempts: [], dueAtOverride: iso(NOW + D) })])).toMatchObject({ due: 0, openNow: 1 });
    expect(run([A("x", { dueAt: iso(NOW + D) })], [S("x", { attempts: [], dueAtOverride: iso(NOW - 2 * D) })])).toMatchObject({ due: 0, openNow: 1 });
  });

  it("past the late window it is missed, not «can still hand in»", () => {
    const r = run([A("l", { dueAt: iso(NOW - 3 * D), latePolicy: { windowHours: 24, deductionPercent: 10 } })]);
    expect(r).toMatchObject({ due: 1, missing: 1, inLateWindow: 0, lateUntil: "" });
  });

  it("a started attempt is not handed in; a timed-out or late one is", () => {
    expect(run([A("a")], [S("a", { attempts: [], activeAttempt: { startedAt: iso(NOW - H), status: "started" } })])).toMatchObject({ submitted: 0, missing: 1 });
    expect(run([A("a")], [S("a", { attempts: [{ ...done, endReason: "timedOut" }] })])).toMatchObject({ submitted: 1, missing: 0 });
    expect(run([A("a")], [S("a", { attempts: [{ ...done, late: { deductionPercent: 10 } }] })])).toMatchObject({ submitted: 1 });
  });

  it("excused in the gradebook: out of «م» (decision 5)", () => {
    expect(run([A("a"), A("b")], [], { excused: new Set(["a"]) })).toMatchObject({ due: 1, missing: 1 });
  });

  it("a shared student is not asked for what fell due before they joined, but what they handed in still counts", () => {
    const joinedAt = iso(NOW - 2 * D);
    const assignments = [A("before", { dueAt: iso(NOW - 5 * D) }), A("beforeDone", { dueAt: iso(NOW - 5 * D) }), A("after", { dueAt: iso(NOW - D) })];
    expect(run(assignments, [S("beforeDone")], { joinedAt })).toMatchObject({ due: 2, submitted: 1, missing: 1 });
    expect(run(assignments, [S("beforeDone")], { joinedAt: "" })).toMatchObject({ due: 3, missing: 2 });   // unknown join: every one counts
  });

  it("FAIL CLOSED: an unreadable submission is left out and marks the result incomplete — never «missed»", () => {
    const r = run([A("a"), A("b")], [], { unreadable: new Set(["a"]) });
    expect(r).toMatchObject({ due: 1, missing: 1, incomplete: true });
  });

  it("nothing due yet → 0 of 0", () => {
    expect(run([])).toEqual({ due: 0, submitted: 0, missing: 0, inLateWindow: 0, lateUntil: "", openNow: 0, incomplete: false });
  });
});

describe("R4 — excused cells read off the gradebook", () => {
  it("only assignment items with the «excused» decision, per student", () => {
    const scheme = { categories: [{ categoryId: "k", items: [
      { itemId: "i1", source: { kind: "assignment", assignmentId: "a1" } },
      { itemId: "i2", source: { kind: "assignment", assignmentId: "a2" } },
      { itemId: "i3", source: { kind: "manual", title: "شفهي", maxScore: 10 } }
    ] }] };
    const entries = { cells: { i1: { s1: { decision: "excused" }, s2: { decision: "zero" } }, i2: { s2: { score: 4 } }, i3: { s1: { decision: "excused" } } } };
    const m = excusedAssignments(scheme, entries);
    expect([...m.get("s1")]).toEqual(["a1"]);
    expect(m.has("s2")).toBe(false);
    expect(excusedAssignments(null, null).size).toBe(0);
  });
});

// ── the real route over the in-memory container ──
const CP = "platform/classes/", UP = "platform/users/", AP = "platform/assignments/", SP = "platform/submissions/", GB = "platform/gradebooks/";
const stu = (userId, classId, over = {}) => ({ userId, role: "student", active: true, archived: false, authVersion: 1, classId, displayName: "طالب " + userId, firstName: "ط", familyName: userId, code: "1", identityNumber: "1", ...over });
const sub = (assignmentId, studentId, classId = "c1") => ({ assignmentId, studentId, classId, attempts: [done], activeAttempt: null });
function seed(extra = {}) {
  return createMemoryContainer({
    [CP + "c1.json"]: { classId: "c1", name: "صف أ", active: true, status: "active", studentIds: ["s1", "s2"], schoolYear: "2026-2027" },
    [CP + "c2.json"]: { classId: "c2", name: "صف ب", active: true, status: "active", studentIds: ["s3"], schoolYear: "2026-2027" },
    [UP + "s1.json"]: stu("s1", "c1"), [UP + "s2.json"]: stu("s2", "c1"),
    [UP + "s3.json"]: stu("s3", "c2", { sharedClasses: [{ classId: "c1", addedAt: iso(NOW - 2 * D), addedBy: "owner" }] }),
    [UP + "s4.json"]: stu("s4", "c1", { archived: true, active: false }),
    [AP + "a1.json"]: A("a1", { dueAt: iso(NOW - 5 * D) }),
    [AP + "a2.json"]: A("a2"),
    [AP + "a3.json"]: A("a3", { status: "draft" }),
    [AP + "b1.json"]: A("b1", { classId: "c2" }),
    [SP + "a1/s1.json"]: sub("a1", "s1"),
    [SP + "a2/s1.json"]: sub("a2", "s1"),
    [SP + "b1/s3.json"]: sub("b1", "s3", "c2"),
    [SP + "b1/s1.json"]: sub("b1", "s1", "c2"),   // s1's work in another class: never counted in c1
    ...extra
  });
}
const AUTH_OK = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
const list = (ctx, qs = "classId=c1&includeArchived=1") => studentHandler(
  { method: "GET", url: "https://x/api/students?" + qs, json: async () => ({}) },
  { ...AUTH_OK, container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, nowMs: NOW }
);
const rowOf = (r, id) => r.jsonBody.students.find(s => s.userId === id);

describe("R4 — GET /api/students?classId= carries assignmentProgress", () => {
  it("counts the listed class only; a shared student only from their join; an archived student gets none", async () => {
    const r = await list(seed());
    expect(r.status).toBe(200);
    expect(rowOf(r, "s1").assignmentProgress).toMatchObject({ due: 2, submitted: 2, missing: 0 });
    expect(rowOf(r, "s2").assignmentProgress).toMatchObject({ due: 2, submitted: 0, missing: 2 });
    expect(rowOf(r, "s3").assignmentProgress).toMatchObject({ due: 1, submitted: 0, missing: 1 });   // a1 fell due before s3 joined
    expect(rowOf(r, "s4").archived).toBe(true);
    expect(rowOf(r, "s4").assignmentProgress).toBeUndefined();
    expect(rowOf(r, "s1").submittedAssignmentsCount).toBe(3);   // the history badge is unchanged (every class)
  });

  it("an excused cell in the class gradebook leaves the assignment out", async () => {
    const r = await list(seed({
      [GB + "c1/scheme.json"]: { categories: [{ categoryId: "k", items: [{ itemId: "i2", source: { kind: "assignment", assignmentId: "a2" } }] }] },
      [GB + "c1/entries.json"]: { cells: { i2: { s2: { decision: "excused" } } } }
    }));
    expect(rowOf(r, "s2").assignmentProgress).toMatchObject({ due: 1, missing: 1 });
  });

  it("an unreadable gradebook marks the column unavailable — never a count it cannot vouch for", async () => {
    const ctx = seed();
    ctx.store.set(GB + "c1/entries.json", { content: Buffer.from("{not json", "utf8"), etag: "etag-corrupt", contentType: "" });
    const r = await list(ctx);
    expect(r.status).toBe(200);
    expect(rowOf(r, "s2").assignmentProgress).toEqual({ unavailable: true });
  });

  it("without a class there is no progress field (the all-classes listing is unchanged)", async () => {
    const r = await list(seed(), "");
    expect(r.status).toBe(200);
    expect(r.jsonBody.students.every(s => !("assignmentProgress" in s))).toBe(true);
  });
});

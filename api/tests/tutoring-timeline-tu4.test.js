import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as timeline } from "../src/functions/tutoring-timeline.js";
import { handler as lessonsRoute } from "../src/functions/manage-tutoring-lessons.js";
import { handler as review } from "../src/functions/assignment-review.js";
import { handler as submission } from "../src/functions/student-submission.js";
import { handler as studentLessons } from "../src/functions/student-tutoring-lessons.js";

// Tadris+ TU4 — the tutoring workspace (docs/enterprise-individual-tutoring-tu-plan.md §3.5, §10), through the REAL handlers and CAS
// storage: the teacher's timeline of ONE student (lessons → tasks → the chain of attempts with marks and revision rounds, and the open
// return), and what the student is told about each task in «حصصي» (a state word, never a mark). The class decides (tenancy, type); the
// student must be of that class.
const CLASS = id => "platform/classes/" + id + ".json", USER = id => "platform/users/" + id + ".json", ASG = id => "platform/assignments/" + id + ".json";
const future = () => new Date(Date.now() + 7 * 86400000).toISOString();
const past = () => new Date(Date.now() - 86400000).toISOString();
const EXAM = { questions: [
  { examQuestionId: "q1", presentationType: "multipleChoice", marks: 2, text: "س1", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } },
  { examQuestionId: "q2", presentationType: "multipleChoice", marks: 3, text: "س2", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 } }
] };
const choice = index => ({ kind: "choice", index });
const quiet = { logInfo() {}, logWarn() {}, logError() {} };
const asg = (assignmentId, over = {}) => ({ schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId, classId: "t1", title: "مهمة " + assignmentId, status: "published", openAt: "", dueAt: future(), maxAttempts: 1, durationMinutes: 0, questionCount: 2, totalMarks: 5, examSnapshot: EXAM, createdAt: "2026-11-01T00:00:00.000Z", ...over });

function setup() {
  const mem = createMemoryContainer({
    [CLASS("t1")]: { schemaVersion: 1, classId: "t1", name: "حصص", active: true, studentIds: ["s1", "s2"], ownerId: "teacher-a", classType: "tutoring" },
    [CLASS("r1")]: { schemaVersion: 1, classId: "r1", name: "عادي", active: true, studentIds: ["s3"], ownerId: "teacher-a" },
    [USER("s1")]: { schemaVersion: 3, role: "student", userId: "s1", classId: "t1", displayName: "ليان", code: "c1", active: true, archived: false, authVersion: 1 },
    [USER("s2")]: { schemaVersion: 3, role: "student", userId: "s2", classId: "t1", displayName: "آدم", code: "c2", active: true, archived: false, authVersion: 1 },
    [USER("s3")]: { schemaVersion: 3, role: "student", userId: "s3", classId: "r1", displayName: "سما", code: "c3", active: true, archived: false, authVersion: 1 },
    [ASG("a1")]: asg("a1"), [ASG("a2")]: asg("a2"), [ASG("a3")]: asg("a3", { dueAt: past() }), [ASG("aD")]: asg("aD", { status: "draft" })
  });
  const base = { container: mem.container, getContainer: () => mem.container, recordAchievementIfEligible: async () => {} };
  const teacherDeps = (sub = "teacher-a") => ({ ...base, requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }) });
  const studentDeps = id => ({ ...base, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1, role: "student" } }) });
  const act = (id, assignmentId, body) => submission({ method: "POST", url: "https://x/api/s", params: { assignmentId }, json: async () => body }, studentDeps(id), quiet);
  const lessons = (body, sub) => lessonsRoute({ method: "POST", url: "https://x/api/tutoring-lessons", json: async () => body }, teacherDeps(sub));
  const get = (classId, studentId, sub) => timeline({ method: "GET", url: "https://x/api/tutoring-timeline?classId=" + classId + "&studentId=" + studentId }, teacherDeps(sub), quiet);
  const reviewPost = body => review({ method: "POST", url: "https://x/api/assignment-review", json: async () => body }, teacherDeps(), quiet);
  const mine = id => studentLessons({ method: "GET", url: "https://x/api/student-tutoring-lessons" }, studentDeps(id));
  const id = st => ({ expectedAttemptNumber: st.activeAttempt.attemptNumber, expectedStartedAt: st.activeAttempt.startedAt });
  async function submit(student, assignmentId, answers) {
    const st = (await act(student, assignmentId, { action: "startAttempt" })).jsonBody.state;
    return act(student, assignmentId, { action: "submit", answers, ...id(st) });
  }
  return { mem, act, lessons, get, reviewPost, mine, id, submit };
}

async function scene(ctx) {
  const l1 = (await ctx.lessons({ action: "create", classId: "t1", title: "الحصة الأولى", scheduledAt: "2026-11-20T15:00:00.000Z" })).jsonBody.lesson;
  for (const a of ["a1", "a2", "a3", "aD"]) await ctx.lessons({ action: "linkAssignment", classId: "t1", lessonId: l1.lessonId, assignmentId: a });
  await ctx.lessons({ action: "update", classId: "t1", lessonId: l1.lessonId, expectedRevision: 5, studentNotes: { s1: "ملاحظة لليان", s2: "ملاحظة لآدم" } });
  await ctx.submit("s1", "a1", { q1: choice(1), q2: choice(1) });
  await ctx.reviewPost({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 1, questionIds: ["q2"], expectedReviewRevision: 0 });
  await ctx.submit("s2", "a1", { q1: choice(1), q2: choice(0) });
  return l1;
}

describe("TU4 — the teacher's timeline of one student", () => {
  it("lessons → tasks → the chain of attempts with marks; the open return; this student's note only", async () => {
    const ctx = setup();
    const l1 = await scene(ctx);
    const r = await ctx.get("t1", "s1");
    expect(r.status).toBe(200);
    expect(r.jsonBody.student).toEqual({ studentId: "s1", displayName: "ليان" });
    const [lesson] = r.jsonBody.lessons;
    expect(lesson).toMatchObject({ lessonId: l1.lessonId, title: "الحصة الأولى", status: "planned", studentNote: "ملاحظة لليان" });
    expect(JSON.stringify(r.jsonBody)).not.toContain("ملاحظة لآدم");
    const t = Object.fromEntries(lesson.tasks.map(x => [x.assignmentId, x]));
    expect(t.a1).toMatchObject({ state: "returned", round: 1, openRevision: { round: 1, fromAttempt: 1, questionCount: 1 } });
    expect(t.a1.attempts).toEqual([expect.objectContaining({ attemptNumber: 1, score: 2, totalMarks: 5, gradingStatus: "final" })]);
    expect(t.a2).toMatchObject({ state: "todo", attempts: [] });
    expect(t.a3).toMatchObject({ state: "missed", attempts: [] });
    expect(t.aD).toMatchObject({ status: "draft", attempts: [] });

    const st = (await ctx.act("s1", "a1", { action: "startAttempt" })).jsonBody.state;
    expect(((await ctx.get("t1", "s1")).jsonBody.lessons[0].tasks.find(x => x.assignmentId === "a1")).state).toBe("revising");
    await ctx.act("s1", "a1", { action: "submit", answers: { q2: choice(0) }, ...ctx.id(st) });
    const after = (await ctx.get("t1", "s1")).jsonBody.lessons[0].tasks.find(x => x.assignmentId === "a1");
    expect(after.state).toBe("submitted");
    expect(after.openRevision).toBeUndefined();
    expect(after.attempts.map(a => [a.attemptNumber, a.score, a.revisionOf, a.revisionRound])).toEqual([[1, 2, undefined, undefined], [2, 5, 1, 1]]);
  });

  it("each student sees their own chain: the other student's attempts never mix in", async () => {
    const ctx = setup();
    await scene(ctx);
    const a1 = (await ctx.get("t1", "s2")).jsonBody.lessons[0].tasks.find(x => x.assignmentId === "a1");
    expect(a1).toMatchObject({ state: "submitted", attempts: [expect.objectContaining({ attemptNumber: 1, score: 5 })] });
    expect(a1.openRevision).toBeUndefined();
  });

  it("refusals: another teacher, a regular class, a student of another class, a malformed id", async () => {
    const ctx = setup();
    await scene(ctx);
    const missing = await ctx.get("nope", "s1");
    expect((await ctx.get("t1", "s1", "teacher-b")).jsonBody).toEqual(missing.jsonBody);
    expect((await ctx.get("r1", "s3")).jsonBody.code).toBe("NOT_TUTORING_CLASS");
    expect((await ctx.get("t1", "s3")).status).toBe(404);
    expect((await ctx.get("t1", "../users/s1")).status).toBe(404);
  });

  it("writes nothing", async () => {
    const ctx = setup();
    await scene(ctx);
    const before = JSON.stringify([...ctx.mem.store.entries()].map(([n, e]) => [n, e.content.toString("utf8")]).sort());
    await ctx.get("t1", "s1");
    expect(JSON.stringify([...ctx.mem.store.entries()].map(([n, e]) => [n, e.content.toString("utf8")]).sort())).toBe(before);
  });
});

describe("TU4 — «حصصي»: each task's state for the student, never a mark", () => {
  it("returned / todo / missed / submitted, per student; drafts are not listed", async () => {
    const ctx = setup();
    await scene(ctx);
    const s1 = (await ctx.mine("s1")).jsonBody.classes[0].lessons[0].assignments;
    expect(s1.map(x => [x.assignmentId, x.state, x.round])).toEqual([["a1", "returned", 1], ["a2", "todo", undefined], ["a3", "missed", undefined]]);
    expect(JSON.stringify(s1)).not.toMatch(/score|percentage|totalMarks/);
    const s2 = (await ctx.mine("s2")).jsonBody.classes[0].lessons[0].assignments;
    expect(s2.find(x => x.assignmentId === "a1").state).toBe("submitted");
  });
});

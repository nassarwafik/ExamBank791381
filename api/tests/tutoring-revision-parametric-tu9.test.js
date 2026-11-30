import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as review } from "../src/functions/assignment-review.js";
import { handler as submission } from "../src/functions/student-submission.js";
import { handler as studentAssignment } from "../src/functions/student-assignment.js";
import { handler as results } from "../src/functions/assignment-results.js";
import { vi, afterEach } from "vitest";

// Tadris+ TU9 — «إرجاع للتعديل» in an assignment with parametric questions (owner decision 2026-11-29: option A, with a line for the
// teacher; docs/enterprise-tutoring-parametric-revision.md). A revision attempt uses the numbers of the ORIGINAL attempt for every
// parametric question (top level or a composite part), in every server place that builds the seed: the delivery, the grading and the
// review. The accepted questions keep their answers AND their marks; the student revises on the numbers the teacher commented on; a
// second round keeps the same numbers; an ordinary new attempt still gets new numbers; an invalid seed fails closed to manual review.
// Fail-first on acdc42c2: the return answers 409 REVISION_UNSUPPORTED_PARAMETRIC. TEST data only.
const CLASS = id => "platform/classes/" + id + ".json", USER = id => "platform/users/" + id + ".json";
const ASG = id => "platform/assignments/" + id + ".json", SUB = (a, s) => "platform/submissions/" + a + "/" + s + ".json";
const future = (days = 7) => new Date(Date.now() + days * 86400000).toISOString();
const past = (days = 1) => new Date(Date.now() - days * 86400000).toISOString();
const PARAM = { v: 1, generatorVersion: 1, variables: [{ id: "a", kind: "int", min: 2, max: 97, step: 1 }, { id: "b", kind: "int", min: 100, max: 997, step: 1 }], constraints: ["a < b"], response: { unit: "none" } };
const KEY = { expression: "a * b", mode: "tolerance", tolerance: 0 };
const pq = id => ({ examQuestionId: id, presentationType: "parametricNumeric", questionTypeVersion: 1, text: "احسب ناتج ضرب {{a}} في {{b}}.", marks: 4, parametric: JSON.parse(JSON.stringify(PARAM)), answer: JSON.parse(JSON.stringify(KEY)) });
const mcq = id => ({ examQuestionId: id, presentationType: "multipleChoice", marks: 2, text: "س", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } });
const composite = id => ({ examQuestionId: id, presentationType: "composite", questionTypeVersion: 1, text: "أجب.", marks: 4, composite: { v: 1, contexts: [], groups: [{ id: "g", gradingPolicy: "all", requiredAnswers: null, maxMarks: null, parts: [
  { id: "pP", type: "parametricNumeric", questionTypeVersion: 1, text: "احسب ناتج ضرب {{a}} في {{b}}.", marks: 4, parametric: JSON.parse(JSON.stringify(PARAM)), answer: JSON.parse(JSON.stringify(KEY)) }] }] } });
const EXAM = { title: "e", metadata: {}, presentationTheme: "classic", sections: [{ id: "s1", title: "s", gradingPolicy: "all", questions: [pq("p1"), mcq("m1"), composite("c1")] }] };
const asg = (id, classId, over = {}) => ({ schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: id, classId, title: "مهمة " + id, status: "published", openAt: "", dueAt: future(), maxAttempts: 1, durationMinutes: 0, questionCount: 3, totalMarks: 10, examSnapshot: JSON.parse(JSON.stringify(EXAM)), createdAt: past(3), updatedAt: past(3), ...over });
const cls = (classId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, active: true, studentIds: [], ownerId: "teacher-a", createdAt: past(30), ...over });
const stu = (userId, classId) => ({ schemaVersion: 3, role: "student", userId, classId, displayName: "طالب " + userId, code: "c" + userId, active: true, archived: false, authVersion: 1 });
const quiet = { logInfo() {}, logWarn() {}, logError() {} };
const num = value => ({ kind: "numeric", value: String(value) });
const choice = index => ({ kind: "choice", index });

function setup() {
  const mem = createMemoryContainer({
    [CLASS("t1")]: cls("t1", { classType: "tutoring", studentIds: ["s1"] }),
    [USER("s1")]: stu("s1", "t1"),
    [ASG("a1")]: asg("a1", "t1"),
    [ASG("aT")]: asg("aT", "t1", { durationMinutes: 10 }),                                           // timed: the time-out path
    [ASG("aS")]: asg("aS", "t1", { attemptModelVersion: 3, attemptPolicy: "strict", durationMinutes: 30 }),   // the strict-exit path
    [ASG("a2")]: asg("a2", "t1", { examSnapshot: { title: "e", metadata: {}, sections: [{ id: "s1", title: "s", gradingPolicy: "all", questions: [mcq("m1")] }] }, questionCount: 1, totalMarks: 2 }),
  });
  const base = { container: mem.container, getContainer: () => mem.container, recordAchievementIfEligible: async () => {}, recordGlobalRankMilestone: async () => {} };
  const teacher = { ...base, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-a", am: "multi-user" } }) };
  const student = { ...base, requireStudentAuth: () => ({ ok: true, user: { sub: "s1", sv: 1, role: "student" } }) };
  const act = async (aid, body) => submission({ method: "POST", url: "https://x/api/s", params: { assignmentId: aid }, json: async () => body }, student, quiet);
  const stateOf = async aid => (await submission({ method: "GET", url: "https://x/api/s", params: { assignmentId: aid } }, student, quiet)).jsonBody.state;
  const ident = st => ({ expectedAttemptNumber: st.activeAttempt.attemptNumber, expectedStartedAt: st.activeAttempt.startedAt, ...(st.activeAttempt.attemptEpoch !== undefined ? { expectedAttemptEpoch: st.activeAttempt.attemptEpoch } : {}) });
  /** The numbers the student is shown for p1 and c1/pP in the running attempt. */
  async function shown(aid = "a1") {
    const r = await studentAssignment({ method: "GET", url: "https://x/api/student-assignment/" + aid, params: { assignmentId: aid } }, student, quiet);
    expect(r.status).toBe(200);
    const qs = r.jsonBody.assignment.exam.sections[0].questions;
    const p1 = qs.find(q => q.examQuestionId === "p1"), c1 = qs.find(q => q.examQuestionId === "c1");
    return { p1: p1.parametric.values, pP: c1.composite.groups[0].parts[0].parametric.values };
  }
  const product = v => Number(v.a) * Number(v.b);
  const reviewPost = body => review({ method: "POST", url: "https://x/api/assignment-review", json: async () => body }, teacher, quiet);
  const reviewGet = (aid, n) => review({ method: "GET", url: "https://x/api/assignment-review?assignmentId=" + aid + "&studentId=s1&attemptNumber=" + n }, teacher, quiet);
  const doc = (aid = "a1") => mem.getJson(SUB(aid, "s1"));
  async function returnFor(questionIds, aid = "a1") {
    const last = doc(aid).attempts[doc(aid).attempts.length - 1];
    return reviewPost({ action: "returnForRevision", assignmentId: aid, studentId: "s1", attemptNumber: last.attemptNumber, questionIds, expectedReviewRevision: Number(last.reviewRevision || 0) });
  }
  /** Attempt 1: p1 right, m1 wrong, c1/pP right — on the numbers the student was shown. */
  async function firstAttempt(aid = "a1") {
    const st = (await act(aid, { action: "startAttempt" })).jsonBody.state;
    const v = await shown(aid);
    const done = await act(aid, { action: "submit", answers: { p1: num(product(v.p1)), m1: choice(0), c1: { kind: "composite", parts: { pP: num(product(v.pP)) }, contexts: {} } }, ...ident(st) });
    expect(done.status).toBe(200);
    return v;
  }
  const endByTeacher = (aid, st) => results({ method: "POST", url: "https://x/api/assignment-results", json: async () => ({ action: "endActiveAttempt", assignmentId: aid, studentId: "s1", ...ident(st) }) }, teacher, quiet);
  return { mem, act, stateOf, ident, shown, product, reviewPost, reviewGet, doc, returnFor, firstAttempt, endByTeacher };
}

describe("TU9 — a returned assignment with parametric questions keeps the ORIGINAL numbers", () => {
  it("the return is accepted (was 409 REVISION_UNSUPPORTED_PARAMETRIC); the review tells the teacher the numbers stay the same", async () => {
    const ctx = setup();
    await ctx.firstAttempt();
    const r = await ctx.returnFor(["m1"]);
    expect(r.status).toBe(200);
    expect(r.jsonBody.revision.open).toMatchObject({ round: 1, fromAttempt: 1, questionIds: ["m1"] });
    expect((await ctx.reviewGet("a1", 1)).jsonBody.revision).toMatchObject({ parametric: true });
  });

  it("the revision attempt shows the SAME numbers; the accepted parametric questions keep their answers AND marks", async () => {
    const ctx = setup();
    const v1 = await ctx.firstAttempt();
    expect(ctx.doc().attempts[0].score).toBe(8);                                                   // p1 4 + c1 4, m1 0
    await ctx.returnFor(["m1"]);
    const st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    expect(ctx.doc().activeAttempt).toMatchObject({ attemptNumber: 2, revisionOf: 1, parametricSeedAttempt: 1 });
    expect(await ctx.shown()).toEqual(v1);                                                         // delivery: same numbers
    const done = await ctx.act("a1", { action: "submit", answers: { p1: num(1), m1: choice(1), c1: { kind: "composite", parts: { pP: num(1) }, contexts: {} } }, ...ctx.ident(st) });
    expect(done.status).toBe(200);
    const a2 = ctx.doc().attempts[1];
    expect(a2).toMatchObject({ attemptNumber: 2, parametricSeedAttempt: 1, score: 10, finalized: true });   // locked answers kept and still right
    const g = Object.fromEntries(a2.questionGrades.map(x => [x.questionId, x.score]));
    expect(g).toEqual({ p1: 4, m1: 2, c1: 4 });
  });

  it("a returned parametric question is revised on the numbers the teacher commented on", async () => {
    const ctx = setup();
    const st1 = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    const v1 = await ctx.shown();
    await ctx.act("a1", { action: "submit", answers: { p1: num(product(v1.p1) + 1), m1: choice(1), c1: { kind: "composite", parts: { pP: num(product(v1.pP)) }, contexts: {} } }, ...ctx.ident(st1) });
    expect(ctx.doc().attempts[0].score).toBe(6);
    expect((await ctx.returnFor(["p1"])).status).toBe(200);
    const st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    expect((await ctx.shown()).p1).toEqual(v1.p1);
    await ctx.act("a1", { action: "submit", answers: { p1: num(product(v1.p1)) }, ...ctx.ident(st) });
    expect(ctx.doc().attempts[1].score).toBe(10);
    function product(v) { return ctx.product(v); }
  });

  it("the review page regenerates the same instance for the revision attempt (top level and composite part)", async () => {
    const ctx = setup();
    const v1 = await ctx.firstAttempt();
    await ctx.returnFor(["m1"]);
    const st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    await ctx.act("a1", { action: "submit", answers: { m1: choice(1) }, ...ctx.ident(st) });
    const rv = (await ctx.reviewGet("a1", 2)).jsonBody;
    const p1 = rv.questions.find(q => q.questionId === "p1"), c1 = rv.questions.find(q => q.questionId === "c1");
    expect(p1.parametricInstance.values).toEqual(v1.p1);
    expect(c1.compositeReview.parts.find(p => p.partId === "pP").parametricInstance.values).toEqual(v1.pP);
  });

  it("a second round keeps the ORIGINAL numbers (the seed attempt is inherited, never the revision's own number)", async () => {
    const ctx = setup();
    const v1 = await ctx.firstAttempt();
    await ctx.returnFor(["m1"]);
    let st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    await ctx.act("a1", { action: "submit", answers: { m1: choice(0) }, ...ctx.ident(st) });
    expect((await ctx.returnFor(["m1"])).status).toBe(200);
    st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    expect(ctx.doc().activeAttempt).toMatchObject({ attemptNumber: 3, revisionOf: 2, parametricSeedAttempt: 1 });
    expect(await ctx.shown()).toEqual(v1);
  });

  it("an ordinary new attempt (not a revision) still gets new numbers (pin: nothing changes outside a revision)", async () => {
    const ctx = setup();
    const v1 = await ctx.firstAttempt();
    ctx.mem.setJson(SUB("a1", "s1"), { ...ctx.doc(), allowedAttempts: 2 });
    await ctx.act("a1", { action: "startAttempt" });
    expect(ctx.doc().activeAttempt.parametricSeedAttempt).toBeUndefined();
    expect(await ctx.shown()).not.toEqual(v1);
  });

  it("an invalid seed attempt fails CLOSED: the parametric questions go to the teacher, never graded on guessed numbers", async () => {
    const ctx = setup();
    await ctx.firstAttempt();
    await ctx.returnFor(["m1"]);
    const st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    const d = ctx.doc();
    ctx.mem.setJson(SUB("a1", "s1"), { ...d, activeAttempt: { ...d.activeAttempt, parametricSeedAttempt: 99 } });
    await ctx.act("a1", { action: "submit", answers: { m1: choice(1) }, ...ctx.ident(st) });
    const p1 = ctx.doc().attempts[1].questionGrades.find(x => x.questionId === "p1");
    expect(p1.manualReview).toBe(true);
    expect(p1.score).toBe(0);
    expect(ctx.doc().attempts[1].finalized).toBe(false);                                            // waits for the teacher: never a final zero
  });

  it("an assignment without a parametric question: the review says so (no line for the teacher)", async () => {
    const ctx = setup();
    const st = (await ctx.act("a2", { action: "startAttempt" })).jsonBody.state;
    await ctx.act("a2", { action: "submit", answers: { m1: choice(0) }, ...ctx.ident(st) });
    expect((await ctx.reviewGet("a2", 1)).jsonBody.revision).toMatchObject({ parametric: false });
  });
});

afterEach(() => { vi.useRealTimers(); });

describe("TU9 — every way a revision attempt ends grades on the ORIGINAL numbers (behaviour, not only the source)", () => {
  // In each path the device's answers are never used for the accepted questions (TU2 lock): the stored right answers of p1 and c1/pP
  // must still score full marks — which they only do on the original numbers.
  const kept = a => Object.fromEntries(a.questionGrades.filter(x => x.questionId !== "m1").map(x => [x.questionId, x.score]));
  it("the teacher ends it («إنهاء المحاولة»)", async () => {
    const ctx = setup();
    await ctx.firstAttempt();
    await ctx.returnFor(["m1"]);
    const st = (await ctx.act("a1", { action: "startAttempt" })).jsonBody.state;
    expect((await ctx.endByTeacher("a1", st)).status).toBe(200);
    expect(kept(ctx.doc().attempts[1])).toEqual({ p1: 4, c1: 4 });
  });
  it("its time runs out (finalizeTimedOutAttempt)", async () => {
    const ctx = setup();
    await ctx.firstAttempt("aT");
    await ctx.returnFor(["m1"], "aT");
    await ctx.act("aT", { action: "startAttempt" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 11 * 60000);
    expect((await ctx.act("aT", { action: "finalizeTimedOutAttempt" })).status).toBe(200);
    expect(kept(ctx.doc("aT").attempts[1])).toEqual({ p1: 4, c1: 4 });
  });
  it("the student leaves a strict attempt (finalizeIntegrityExit)", async () => {
    const ctx = setup();
    await ctx.firstAttempt("aS");
    await ctx.returnFor(["m1"], "aS");
    const st = (await ctx.act("aS", { action: "startAttempt" })).jsonBody.state;
    const fin = await ctx.act("aS", { action: "finalizeIntegrityExit", ...ctx.ident(st) });
    expect([fin.status, fin.jsonBody.code || fin.jsonBody.error]).toEqual([200, undefined]);
    expect(kept(ctx.doc("aS").attempts[1])).toEqual({ p1: 4, c1: 4 });
  });
});

describe("TU9 — every place that builds a parametric seed goes through the attempt's seed (no place left on its own number)", () => {
  // A place that regenerated the numbers from attempt.attemptNumber by itself would show or grade a revision on OTHER numbers than its
  // delivery: this sweep reads every server module and allows the plain builder only where no attempt exists yet, and the review
  // instances only through seedAttemptOf.
  it("parametricGenerationContext( is called directly only where there is no stored attempt to read", async () => {
    const fs = await import("node:fs"), path = await import("node:path");
    const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../src");
    const files = [];
    const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "shared-finalization") walk(p); } else if (p.endsWith(".js")) files.push(p); } };
    walk(root);
    const calls = [], reviews = [];
    for (const f of files) {
      const rel = path.relative(root, f), src = fs.readFileSync(f, "utf8");
      for (const line of src.split("\n")) {
        if (/parametricGenerationContext\(/.test(line) && !/function parametricGenerationContext|module\.exports/.test(line)) calls.push(rel + ": " + line.trim().slice(0, 90));
        if (/parametricReviewInstance\(/.test(line) && !/require\(/.test(line)) reviews.push(rel + ": " + (/seedAttempt/.test(line) ? "seed" : "OWN NUMBER"));
      }
    }
    expect(calls.map(c => c.split(":")[0]).sort()).toEqual([
      "functions/student-assignment.js",      // the delivery before any attempt exists (the next attempt's number)
      "functions/student-submission.js",      // the legacy lazy submit with no active attempt
      "lib/assignment-grading.js",            // attemptGenerationContext itself
      "lib/learning-exam-items.js",           // the book's practice items: their own seed («learning:…»), never a revision
    ]);
    expect(calls.find(c => c.startsWith("functions/student-submission.js"))).toMatch(/active\?attemptGenerationContext\(/);
    expect(reviews.sort()).toEqual(["functions/assignment-review.js: seed", "lib/composite-review.js: seed"]);
  });
});

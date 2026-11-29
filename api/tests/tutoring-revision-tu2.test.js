import { describe, it, expect, afterEach, vi } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as review } from "../src/functions/assignment-review.js";
import { handler as submission } from "../src/functions/student-submission.js";
import { handler as results } from "../src/functions/assignment-results.js";

// Tadris+ TU2 — «إرجاع للتعديل» end to end through the REAL handlers, the REAL grader and CAS storage (docs/enterprise-individual-
// tutoring-tu-plan.md §3.3, §8). Owner decisions: TU-D2 the questions that were not returned keep their answers (server-enforced on every
// save and completion); TU-D3 their grade and the teacher's decisions carry; TU-D4 the comments of the returned questions reach the student
// at once; TU-D5 one extra attempt per return, at most 5 rounds. A regular class, and an ordinary attempt, behave exactly as before.
const CLASS = id => "platform/classes/" + id + ".json", USER = id => "platform/users/" + id + ".json";
const ASG = id => "platform/assignments/" + id + ".json", SUB = (a, s) => "platform/submissions/" + a + "/" + s + ".json";
const future = (days = 7) => new Date(Date.now() + days * 86400000).toISOString();
const past = (days = 1) => new Date(Date.now() - days * 86400000).toISOString();
const EXAM = { questions: [
  { examQuestionId: "q1", presentationType: "multipleChoice", marks: 2, text: "س1", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } },
  { examQuestionId: "q2", presentationType: "multipleChoice", marks: 3, text: "س2", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 } },
  { examQuestionId: "q3", presentationType: "shortAnswer", marks: 5, text: "س3", answer: { text: "نموذج" } }
] };
const choice = index => ({ kind: "choice", index }), text = value => ({ kind: "text", value });
const asg = (assignmentId, classId, over = {}) => ({ schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId, classId, title: "مهمة " + assignmentId, status: "published", openAt: "", dueAt: future(), maxAttempts: 1, durationMinutes: 0, questionCount: 3, totalMarks: 10, examSnapshot: EXAM, createdAt: past(3), updatedAt: past(3), ...over });
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, active: true, studentIds: [], ownerId, createdAt: past(30), ...over });
const stu = (userId, classId, over = {}) => ({ schemaVersion: 3, role: "student", userId, classId, displayName: "طالب " + userId, code: "c" + userId, active: true, archived: false, authVersion: 1, ...over });
const quiet = { logInfo() {}, logWarn() {}, logError() {} };
afterEach(() => { vi.useRealTimers(); });

function setup(extra = {}) {
  const mem = createMemoryContainer({
    [CLASS("t1")]: cls("t1", "teacher-a", { classType: "tutoring", studentIds: ["s1"] }),
    [CLASS("r1")]: cls("r1", "teacher-a", { studentIds: ["s4"] }),
    [CLASS("tB")]: cls("tB", "teacher-b", { classType: "tutoring" }),
    [USER("s1")]: stu("s1", "t1"), [USER("s4")]: stu("s4", "r1"),
    [ASG("a1")]: asg("a1", "t1"), [ASG("aR")]: asg("aR", "r1"),
    ...extra
  });
  const base = { container: mem.container, getContainer: () => mem.container, recordAchievementIfEligible: async () => {}, recordGlobalRankMilestone: async () => {} };
  const teacher = (sub = "teacher-a") => ({ ...base, requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }) });
  const student = id => ({ ...base, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1, role: "student" } }) });
  const act = async (assignmentId, id, body) => (await submission({ method: "POST", url: "https://x/api/s", params: { assignmentId }, json: async () => body }, student(id), quiet));
  const stateOf = async (assignmentId, id) => (await submission({ method: "GET", url: "https://x/api/s", params: { assignmentId } }, student(id), quiet)).jsonBody.state;
  const ident = st => ({ expectedAttemptNumber: st.activeAttempt.attemptNumber, expectedStartedAt: st.activeAttempt.startedAt });
  async function attempt(assignmentId, id, answers) {
    const started = (await act(assignmentId, id, { action: "startAttempt" })).jsonBody.state;
    const r = await act(assignmentId, id, { action: "submit", answers, ...ident(started) });
    return r;
  }
  const reviewPost = (body, sub) => review({ method: "POST", url: "https://x/api/assignment-review", json: async () => body }, teacher(sub), quiet);
  const reviewGet = (assignmentId, studentId, attemptNumber, sub) => review({ method: "GET", url: "https://x/api/assignment-review?assignmentId=" + assignmentId + "&studentId=" + studentId + "&attemptNumber=" + attemptNumber }, teacher(sub), quiet);
  const subDoc = (a = "a1", s = "s1") => mem.getJson(SUB(a, s));
  const audits = () => mem.names("platform/audit/").map(n => mem.getJson(n));
  async function returnFor(over = {}, sub) {
    const doc = subDoc(over.assignmentId || "a1", over.studentId || "s1");
    const last = doc && doc.attempts[doc.attempts.length - 1];
    return reviewPost({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: last ? last.attemptNumber : 1, questionIds: ["q2"], expectedReviewRevision: last ? Number(last.reviewRevision || 0) : 0, ...over }, sub);
  }
  return { mem, act, stateOf, ident, attempt, reviewPost, reviewGet, subDoc, audits, returnFor, teacher };
}

/** A first attempt (q1 right, q2 wrong, q3 for the teacher), then the teacher's review: q3 = 4 with a comment, q2 a comment only. */
async function reviewedFirstAttempt(ctx, assignmentId = "a1") {
  const first = await ctx.attempt(assignmentId, "s1", { q1: choice(1), q2: choice(1), q3: text("إجابتي الأولى") });
  expect(first.status).toBe(200);
  const saved = await ctx.reviewPost({ action: "saveReview", assignmentId, studentId: "s1", attemptNumber: 1, expectedReviewRevision: 0, overrides: { q3: { score: 4, comment: "شرح جيد" }, q2: { comment: "راجع قاعدة الاختيار" } }, teacherFeedback: "عمل جيد، صحّح السؤال الثاني" });
  expect(saved.status).toBe(200);
  return ctx.subDoc(assignmentId).attempts[0];
}

describe("TU2 — the full cycle: return → revise only the returned question → graded with the rest carried", () => {
  it("returns q2; the student starts on all previous answers; only q2 changes; q1 and q3 keep answer, grade and comment", async () => {
    const ctx = setup();
    const a1 = await reviewedFirstAttempt(ctx);
    expect([a1.score, a1.finalized]).toEqual([6, true]);

    const r = await ctx.returnFor();
    expect(r.status).toBe(200);
    expect(r.jsonBody.revision.open).toMatchObject({ round: 1, fromAttempt: 1, questionIds: ["q2"] });
    const doc = ctx.subDoc();
    expect(doc.allowedAttempts).toBe(2);
    expect(doc.revisionRequest).toMatchObject({ round: 1, fromAttempt: 1, questionIds: ["q2"], requestedBy: "teacher-a", reviewRevision: 1 });
    expect(doc.attempts).toHaveLength(1);                                                // nothing graded or changed on the attempt itself
    expect(doc.attempts[0]).toEqual(a1);

    const before = await ctx.stateOf("a1", "s1");
    expect(before.revision).toEqual({ round: 1, fromAttempt: 1, questionIds: ["q2"], questionNumbers: [2], comments: { q2: "راجع قاعدة الاختيار" }, feedback: "عمل جيد، صحّح السؤال الثاني", started: false });
    expect(before.canStartAttempt).toBe(true);

    const started = (await ctx.act("a1", "s1", { action: "startAttempt" })).jsonBody.state;
    expect(started.activeAttempt.attemptNumber).toBe(2);
    expect(started.draftAnswers).toEqual({ q1: choice(1), q2: choice(1), q3: text("إجابتي الأولى") });
    expect(started.revision.started).toBe(true);
    expect(ctx.subDoc().activeAttempt).toMatchObject({ revisionOf: 1, revisionRound: 1, revisionQuestionIds: ["q2"] });

    // a device tries to change everything: only q2 is kept
    const save = await ctx.act("a1", "s1", { action: "saveDraft", answers: { q1: choice(0), q2: choice(0), q3: text("غيّرتها") }, ...ctx.ident(started), expectedDraftRevision: started.draftRevision });
    expect(save.status).toBe(200);
    expect(ctx.subDoc().draftAnswers).toEqual({ q1: choice(1), q2: choice(0), q3: text("إجابتي الأولى") });

    const done = await ctx.act("a1", "s1", { action: "submit", answers: { q1: choice(0), q2: choice(0), q3: text("غيّرتها"), extra: choice(0) }, ...ctx.ident(started) });
    expect(done.status).toBe(200);
    const after = ctx.subDoc();
    const a2 = after.attempts[1];
    expect(a2.answers).toEqual({ q1: choice(1), q2: choice(0), q3: text("إجابتي الأولى") });
    expect(a2).toMatchObject({ attemptNumber: 2, revisionOf: 1, revisionRound: 1, revisionQuestionIds: ["q2"], score: 9, manualReviewMarks: 0, finalized: true });
    const g = Object.fromEntries(a2.questionGrades.map(x => [x.questionId, x]));
    expect([g.q1.score, g.q2.score, g.q3.score]).toEqual([2, 3, 4]);
    expect(g.q3.teacherComment).toBe("شرح جيد");                                              // carried with the mark
    expect(a2.manualOverrides.q3).toMatchObject({ score: 4, comment: "شرح جيد", carriedFrom: 1 });
    expect(a2.manualOverrides.q2).toBeUndefined();                                             // the returned question is graded fresh
    expect(after.revisionRequest).toBeUndefined();
    expect(after.revisionHistory).toEqual([expect.objectContaining({ round: 1, fromAttempt: 1, closedByAttempt: 2 })]);
    expect((await ctx.stateOf("a1", "s1")).revision).toBeUndefined();
    expect(ctx.audits().filter(e => e.action === "assignment.returnForRevision")).toEqual([expect.objectContaining({ targetId: "s1", details: expect.objectContaining({ assignmentId: "a1", attemptNumber: 1, round: 1, questionIds: ["q2"] }) })]);
  });

  it("a question left unanswered and not returned stays unanswered: an answer the device adds is dropped", async () => {
    const ctx = setup();
    expect((await ctx.attempt("a1", "s1", { q2: choice(1), q3: text("فقط") })).status).toBe(200);
    await ctx.reviewPost({ action: "saveReview", assignmentId: "a1", studentId: "s1", attemptNumber: 1, expectedReviewRevision: 0, overrides: { q3: { score: 5, comment: "" } }, teacherFeedback: "" });
    expect((await ctx.returnFor()).status).toBe(200);
    const started = (await ctx.act("a1", "s1", { action: "startAttempt" })).jsonBody.state;
    expect(started.draftAnswers).toEqual({ q2: choice(1), q3: text("فقط") });
    await ctx.act("a1", "s1", { action: "saveDraft", answers: { q1: choice(1), q2: choice(0), q3: text("فقط") }, ...ctx.ident(started), expectedDraftRevision: started.draftRevision });
    expect(ctx.subDoc().draftAnswers).toEqual({ q2: choice(0), q3: text("فقط") });
    await ctx.act("a1", "s1", { action: "submit", answers: { q1: choice(1), q2: choice(0) }, ...ctx.ident(started) });
    const a2 = ctx.subDoc().attempts[1];
    expect(a2.answers).toEqual({ q2: choice(0), q3: text("فقط") });
    expect(a2.questionGrades.find(x => x.questionId === "q1").score).toBe(0);
    expect(a2.score).toBe(8);
  });

  it("a returned manual question is NOT carried: it goes back to the teacher (never kept, never zeroed)", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    expect((await ctx.returnFor({ questionIds: ["q3"] })).status).toBe(200);
    const started = (await ctx.act("a1", "s1", { action: "startAttempt" })).jsonBody.state;
    await ctx.act("a1", "s1", { action: "submit", answers: { q3: text("إجابة محسّنة") }, ...ctx.ident(started) });
    const a2 = ctx.subDoc().attempts[1];
    expect(a2.answers).toEqual({ q1: choice(1), q2: choice(1), q3: text("إجابة محسّنة") });
    const q3 = a2.questionGrades.find(x => x.questionId === "q3");
    expect(q3.manualReview).toBe(true);
    expect(a2.manualOverrides.q3).toBeUndefined();
    expect(a2.manualOverrides.q2).toMatchObject({ comment: "راجع قاعدة الاختيار" });          // the note on a kept question carries too
    expect([a2.finalized, a2.manualReviewMarks]).toEqual([false, 5]);
  });

  it("the comments reach the student before results are released; the marks stay withheld", async () => {
    const ctx = setup({ [ASG("a1")]: asg("a1", "t1", { resultsRelease: "manual" }) });
    await reviewedFirstAttempt(ctx);
    await ctx.returnFor();
    const st = await ctx.stateOf("a1", "s1");
    expect(st.revision.comments).toEqual({ q2: "راجع قاعدة الاختيار" });
    expect(st.latestResult.score).not.toBe(6);
    expect(JSON.stringify(st.revision)).not.toContain("شرح جيد");                              // a kept question's comment is not part of it
  });

  it("an ordinary second attempt (no return) is untouched by all of this (pin)", async () => {
    const ctx = setup({ [ASG("a1")]: asg("a1", "t1", { maxAttempts: 2 }) });
    await reviewedFirstAttempt(ctx);
    const started = (await ctx.act("a1", "s1", { action: "startAttempt" })).jsonBody.state;
    expect(started.draftAnswers).toEqual({});
    await ctx.act("a1", "s1", { action: "submit", answers: { q1: choice(0) }, ...ctx.ident(started) });
    const a2 = ctx.subDoc().attempts[1];
    expect(a2.answers).toEqual({ q1: choice(0) });
    expect(a2.manualOverrides).toEqual({});
    expect(a2.revisionOf).toBeUndefined();
  });
});

describe("TU2 — every refusal writes nothing", () => {
  const unchanged = async (ctx, body, status, code, sub) => {
    const before = JSON.stringify(ctx.subDoc());
    const r = await ctx.returnFor(body, sub);
    expect(r.status, JSON.stringify(body)).toBe(status);
    if (code) expect(r.jsonBody.code).toBe(code);
    expect(JSON.stringify(ctx.subDoc())).toBe(before);
    return r;
  };

  it("a regular class: 409 NOT_TUTORING_CLASS; another teacher: 404 like a missing assignment", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    ctx.mem.setJson(CLASS("t1"), cls("t1", "teacher-a", { studentIds: ["s1"] }));            // the class is turned regular
    await unchanged(ctx, {}, 409, "NOT_TUTORING_CLASS");
    ctx.mem.setJson(CLASS("t1"), cls("t1", "teacher-a", { classType: "tutoring", studentIds: ["s1"] }));
    await unchanged(ctx, {}, 404, undefined, "teacher-b");
  });

  it("an archived class: 403; an assignment that is not published: 409", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    ctx.mem.setJson(CLASS("t1"), cls("t1", "teacher-a", { classType: "tutoring", status: "archived", active: false }));
    await unchanged(ctx, {}, 403, "CLASS_ARCHIVED");
    ctx.mem.setJson(CLASS("t1"), cls("t1", "teacher-a", { classType: "tutoring" }));
    ctx.mem.setJson(ASG("a1"), { ...ctx.mem.getJson(ASG("a1")), status: "draft" });
    await unchanged(ctx, {}, 409, "ASSIGNMENT_NOT_PUBLISHED");
  });

  it("bad question lists: empty, unknown, duplicated, not strings — 400", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    for (const questionIds of [[], ["qX"], ["q2", "q2"], [2], "q2", ["../x"]]) await unchanged(ctx, { questionIds }, 400);
  });

  it("a review the teacher did not see (stale revision) and an attempt that is not the latest: 409", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    await unchanged(ctx, { expectedReviewRevision: 0 }, 409, "REVIEW_STALE");
    await unchanged(ctx, { expectedReviewRevision: undefined }, 409, "REVIEW_STALE");
    await unchanged(ctx, { attemptNumber: 2 }, 409, "REVISION_NOT_LATEST");
    await unchanged(ctx, { attemptNumber: undefined }, 400);
  });

  it("an attempt in progress: 409 ATTEMPT_ACTIVE", async () => {
    const ctx = setup({ [ASG("a1")]: asg("a1", "t1", { maxAttempts: 2 }) });
    await reviewedFirstAttempt(ctx);
    await ctx.act("a1", "s1", { action: "startAttempt" });
    await unchanged(ctx, {}, 409, "ATTEMPT_ACTIVE");
  });

  it("an exam with a parametric question, and a legacy attempt model: refused (TU2 scope, fail closed)", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    ctx.mem.setJson(ASG("a1"), { ...ctx.mem.getJson(ASG("a1")), examSnapshot: { ...EXAM, questions: [...EXAM.questions, { examQuestionId: "q4", presentationType: "parametricNumeric", marks: 1 }] } });
    await unchanged(ctx, {}, 409, "REVISION_UNSUPPORTED_PARAMETRIC");
    ctx.mem.setJson(ASG("a1"), { ...ctx.mem.getJson(ASG("a1")), examSnapshot: { sections: [{ id: "s", questions: [{ examQuestionId: "c1", presentationType: "composite", parts: [{ id: "p", type: "parametricNumeric" }] }] }] } });
    await unchanged(ctx, {}, 409, "REVISION_UNSUPPORTED_PARAMETRIC");
    ctx.mem.setJson(ASG("a1"), { ...asg("a1", "t1"), attemptModelVersion: 0 });
    await unchanged(ctx, {}, 409, "REVISION_UNSUPPORTED_ASSIGNMENT");
  });

  it("a coding grade still running on that attempt: 409 REVISION_CODING_PENDING", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    const doc = ctx.subDoc();
    doc.attempts[0].codingGrading = { version: 1, targets: { q1: { state: "dispatched", revision: 1 } } };
    ctx.mem.setJson(SUB("a1", "s1"), doc);
    await unchanged(ctx, {}, 409, "REVISION_CODING_PENDING");
  });

  it("an assignment past its due date needs a new personal deadline; with one, the student can revise", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    ctx.mem.setJson(ASG("a1"), { ...ctx.mem.getJson(ASG("a1")), dueAt: past(1) });
    await unchanged(ctx, {}, 409, "REVISION_DEADLINE_REQUIRED");
    await unchanged(ctx, { dueAt: past(1) }, 400, "REVISION_DEADLINE_INVALID");
    await unchanged(ctx, { dueAt: "tomorrow" }, 400, "REVISION_DEADLINE_INVALID");
    const due = future(2);
    const ok = await ctx.returnFor({ dueAt: due });
    expect(ok.status).toBe(200);
    expect(ctx.subDoc().dueAtOverride).toBe(new Date(due).toISOString());
    expect((await ctx.act("a1", "s1", { action: "startAttempt" })).status).toBe(200);
  });
});

describe("TU2 — idempotency, one open request, five rounds", () => {
  it("the same return repeated is the same request (one write, one audit event); a different one while open is refused", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    expect((await ctx.returnFor()).status).toBe(200);
    const stored = JSON.stringify(ctx.subDoc());
    const again = await ctx.reviewPost({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 1, questionIds: ["q2"], expectedReviewRevision: 1 });
    expect(again.jsonBody.unchanged).toBe(true);
    expect(JSON.stringify(ctx.subDoc())).toBe(stored);
    expect(ctx.audits().filter(e => e.action === "assignment.returnForRevision")).toHaveLength(1);
    const other = await ctx.reviewPost({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 1, questionIds: ["q1", "q2"], expectedReviewRevision: 1 });
    expect(other.status).toBe(409);
    expect(other.jsonBody.code).toBe("REVISION_ALREADY_OPEN");
  });

  it("two concurrent returns: one request, one extra attempt", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    const [x, y] = await Promise.all([ctx.returnFor(), ctx.returnFor({ questionIds: ["q1"] })]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect(ctx.subDoc().allowedAttempts).toBe(2);
  });

  it("after five rounds the sixth is refused", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    for (let round = 1; round <= 5; round++) {
      const r = await ctx.returnFor();
      expect(r.status, "round " + round).toBe(200);
      const started = (await ctx.act("a1", "s1", { action: "startAttempt" })).jsonBody.state;
      expect((await ctx.act("a1", "s1", { action: "submit", answers: { q2: choice(round % 2) }, ...ctx.ident(started) })).status).toBe(200);
    }
    const sixth = await ctx.returnFor();
    expect(sixth.status).toBe(409);
    expect(sixth.jsonBody.code).toBe("REVISION_LIMIT");
    const doc = ctx.subDoc();
    expect(doc.attempts).toHaveLength(6);
    expect(doc.revisionHistory.map(h => h.round)).toEqual([1, 2, 3, 4, 5]);
    expect(doc.attempts.slice(1).every(a => a.answers.q1.index === 1 && a.answers.q3.value === "إجابتي الأولى")).toBe(true);
  });
});

describe("TU2 — the other ways a revision attempt ends keep the lock and the carried grades", () => {
  it("the teacher ends the revision attempt: locked answers and the carried mark stand", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    await ctx.returnFor();
    const started = (await ctx.act("a1", "s1", { action: "startAttempt" })).jsonBody.state;
    const doc = ctx.subDoc();
    doc.draftAnswers = { q1: choice(0), q2: choice(0), q3: text("تلاعب مباشر") };            // even a stored draft that bypassed the save path
    ctx.mem.setJson(SUB("a1", "s1"), doc);
    const r = await results({ method: "POST", url: "https://x/api/assignment-results", json: async () => ({ action: "endActiveAttempt", assignmentId: "a1", studentId: "s1", ...ctx.ident(started) }) }, ctx.teacher(), quiet);
    expect(r.status).toBe(200);
    const a2 = ctx.subDoc().attempts[1];
    expect(a2.answers).toEqual({ q1: choice(1), q2: choice(0), q3: text("إجابتي الأولى") });
    expect(a2.score).toBe(9);
    expect(ctx.subDoc().revisionHistory).toHaveLength(1);
  });

  it("a timed revision attempt that runs out is finalized on the locked answers", async () => {
    const ctx = setup({ [ASG("a1")]: asg("a1", "t1", { durationMinutes: 10 }) });
    await reviewedFirstAttempt(ctx);
    await ctx.returnFor();
    await ctx.act("a1", "s1", { action: "startAttempt" });
    const doc = ctx.subDoc();
    doc.draftAnswers = { q1: choice(0), q2: choice(0) };
    ctx.mem.setJson(SUB("a1", "s1"), doc);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 11 * 60000);
    const r = await ctx.act("a1", "s1", { action: "finalizeTimedOutAttempt" });
    expect(r.status).toBe(200);
    const a2 = ctx.subDoc().attempts[1];
    expect(a2.timedOut).toBe(true);
    expect(a2.answers).toEqual({ q1: choice(1), q2: choice(0), q3: text("إجابتي الأولى") });
    expect(a2.questionGrades.find(x => x.questionId === "q3").score).toBe(4);
  });
});

describe("TU2 — the teacher's review page", () => {
  it("a tutoring class's review carries the revision state; a regular class's review does not", async () => {
    const ctx = setup();
    await reviewedFirstAttempt(ctx);
    await ctx.returnFor();
    const r = await ctx.reviewGet("a1", "s1", 1);
    expect(r.jsonBody.tutoring).toBe(true);
    expect(r.jsonBody.revision).toEqual({ open: expect.objectContaining({ round: 1, fromAttempt: 1, questionIds: ["q2"] }), roundsUsed: 1, maxRounds: 5 });
    const regular = setup();
    regular.mem.setJson(USER("s1"), stu("s1", "r1"));
    regular.mem.setJson(ASG("aR"), asg("aR", "r1"));
    await regular.attempt("aR", "s1", { q1: choice(1) });
    const rr = await regular.reviewGet("aR", "s1", 1);
    expect(rr.status).toBe(200);
    expect(rr.jsonBody.tutoring).toBe(false);
    expect(rr.jsonBody.revision).toBeUndefined();
  });
});

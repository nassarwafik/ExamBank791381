import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as review } from "../src/functions/assignment-review.js";
import { handler as submission } from "../src/functions/student-submission.js";

// Tadris+ TU2 — the two remaining ways a revision attempt writes or ends its answers (docs/enterprise-individual-tutoring-tu-plan.md §8):
// «حفظ مؤقت والخروج» with answers (a pausable assignment) and leaving a strict assignment (finalizeIntegrityExit). Both keep the lock:
// only the returned question can change, whatever the device sends. Real handlers, real grader, CAS storage.
const CLASS = id => "platform/classes/" + id + ".json", USER = id => "platform/users/" + id + ".json";
const ASG = id => "platform/assignments/" + id + ".json", SUB = (a, s) => "platform/submissions/" + a + "/" + s + ".json";
const future = (days = 7) => new Date(Date.now() + days * 86400000).toISOString();
const EXAM = { questions: [
  { examQuestionId: "q1", presentationType: "multipleChoice", marks: 2, text: "س1", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } },
  { examQuestionId: "q2", presentationType: "multipleChoice", marks: 3, text: "س2", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 } }
] };
const choice = index => ({ kind: "choice", index });
const quiet = { logInfo() {}, logWarn() {}, logError() {} };

function setup(policy) {
  const mem = createMemoryContainer({
    [CLASS("t1")]: { schemaVersion: 1, classId: "t1", name: "حصص", active: true, studentIds: ["s1"], ownerId: "teacher-a", classType: "tutoring" },
    [USER("s1")]: { schemaVersion: 3, role: "student", userId: "s1", classId: "t1", displayName: "ليان", code: "c1", active: true, archived: false, authVersion: 1 },
    [ASG("a1")]: { schemaVersion: 2, attemptModelVersion: 3, attemptPolicy: policy, assignmentId: "a1", classId: "t1", title: "مهمة", status: "published", openAt: "", dueAt: future(), maxAttempts: 1, durationMinutes: 30, questionCount: 2, totalMarks: 5, examSnapshot: EXAM }
  });
  const base = { container: mem.container, getContainer: () => mem.container, recordAchievementIfEligible: async () => {} };
  const act = body => submission({ method: "POST", url: "https://x/api/s", params: { assignmentId: "a1" }, json: async () => body }, { ...base, requireStudentAuth: () => ({ ok: true, user: { sub: "s1", sv: 1, role: "student" } }) }, quiet);
  const teacher = body => review({ method: "POST", url: "https://x/api/assignment-review", json: async () => body }, { ...base, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-a", am: "multi-user" } }) }, quiet);
  const id = st => ({ expectedAttemptNumber: st.activeAttempt.attemptNumber, expectedStartedAt: st.activeAttempt.startedAt, expectedAttemptEpoch: st.activeAttempt.attemptEpoch });
  const doc = () => mem.getJson(SUB("a1", "s1"));
  return { act, teacher, id, doc };
}

async function returnedOnce(ctx) {
  const st = (await ctx.act({ action: "startAttempt" })).jsonBody.state;
  expect((await ctx.act({ action: "submit", answers: { q1: choice(1), q2: choice(1) }, ...ctx.id(st) })).status).toBe(200);
  const r = await ctx.teacher({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 1, questionIds: ["q2"], expectedReviewRevision: 0 });
  expect(r.status).toBe(200);
  return (await ctx.act({ action: "startAttempt" })).jsonBody.state;
}

describe("TU2 — pause with answers and strict exit keep the lock", () => {
  it("«حفظ مؤقت والخروج» with answers stores only the returned question's change", async () => {
    const ctx = setup("pausable");
    const st = await returnedOnce(ctx);
    const p = await ctx.act({ action: "pauseAttempt", answers: { q1: choice(0), q2: choice(0) }, ...ctx.id(st), expectedDraftRevision: st.draftRevision });
    expect(p.status).toBe(200);
    expect(ctx.doc().draftAnswers).toEqual({ q1: choice(1), q2: choice(0) });
  });

  it("leaving a strict revision attempt finalizes it on the locked answers", async () => {
    const ctx = setup("strict");
    const st = await returnedOnce(ctx);
    const d = ctx.doc();
    expect(d.draftAnswers).toEqual({ q1: choice(1), q2: choice(1) });
    const r = await ctx.act({ action: "finalizeIntegrityExit", ...ctx.id(st) });
    expect(r.status).toBe(200);
    const a2 = ctx.doc().attempts[1];
    expect(a2).toMatchObject({ attemptNumber: 2, revisionOf: 1, answers: { q1: choice(1), q2: choice(1) } });
    expect(ctx.doc().revisionHistory).toHaveLength(1);
  });
});

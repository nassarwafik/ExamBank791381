import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as review } from "../src/functions/assignment-review.js";
import { handler as submission } from "../src/functions/student-submission.js";
import { handler as dashboard } from "../src/functions/student-dashboard.js";
import { handler as notifications } from "../src/functions/student-notifications.js";

// Tadris+ TU3 — what the student is told when work is returned (docs/enterprise-individual-tutoring-tu-plan.md §9): ONE personal
// notification «assignment_returned» per round (a repeated request never notifies twice), visible in the bell, and the task card's
// `revision:{round}` on the dashboard while the request is open (gone once the revision is submitted). Real handlers, CAS storage.
const CLASS = id => "platform/classes/" + id + ".json", USER = id => "platform/users/" + id + ".json", ASG = id => "platform/assignments/" + id + ".json";
const future = () => new Date(Date.now() + 7 * 86400000).toISOString();
const EXAM = { questions: [
  { examQuestionId: "q1", presentationType: "multipleChoice", marks: 2, text: "س1", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } },
  { examQuestionId: "q2", presentationType: "multipleChoice", marks: 3, text: "س2", options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 } }
] };
const choice = index => ({ kind: "choice", index });
const quiet = { logInfo() {}, logWarn() {}, logError() {} };

function setup() {
  const mem = createMemoryContainer({
    [CLASS("t1")]: { schemaVersion: 1, classId: "t1", name: "حصص", active: true, studentIds: ["s1"], ownerId: "teacher-a", classType: "tutoring" },
    [USER("s1")]: { schemaVersion: 3, role: "student", userId: "s1", classId: "t1", displayName: "ليان", code: "c1", active: true, archived: false, authVersion: 1 },
    [ASG("a1")]: { schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: "a1", classId: "t1", title: "تمارين الحلقات", status: "published", openAt: "", dueAt: future(), maxAttempts: 1, durationMinutes: 0, questionCount: 2, totalMarks: 5, examSnapshot: EXAM, createdAt: "2026-11-01T00:00:00.000Z" }
  });
  const base = { container: mem.container, getContainer: () => mem.container, recordAchievementIfEligible: async () => {}, recordGlobalRankMilestone: async () => {}, aggregateRecognition: async () => new Map() };
  const asStudent = { ...base, requireStudentAuth: () => ({ ok: true, user: { sub: "s1", sv: 1, role: "student" } }) };
  const act = body => submission({ method: "POST", url: "https://x/api/s", params: { assignmentId: "a1" }, json: async () => body }, asStudent, quiet);
  const teacher = body => review({ method: "POST", url: "https://x/api/assignment-review", json: async () => body }, { ...base, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-a", am: "multi-user" } }) }, quiet);
  const id = st => ({ expectedAttemptNumber: st.activeAttempt.attemptNumber, expectedStartedAt: st.activeAttempt.startedAt });
  const events = () => mem.names("platform/notifications/student/s1/").map(n => mem.getJson(n)).filter(e => e && e.type === "assignment_returned");
  const bell = async () => (await notifications({ method: "GET", url: "https://x/api/student-notifications?view=notifications", query: new URLSearchParams("view=notifications"), headers: { get: () => null } }, asStudent, quiet)).jsonBody;
  const card = async () => (await dashboard({ method: "GET", url: "https://x/api/student-dashboard", headers: { get: () => null } }, asStudent, quiet)).jsonBody.assignments.find(x => x.assignmentId === "a1");
  const returnIt = () => teacher({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: mem.getJson("platform/submissions/a1/s1.json").attempts.length, questionIds: ["q2"], expectedReviewRevision: 0 });
  return { act, teacher, id, events, bell, card, returnIt };
}

describe("TU3 — the student is told", () => {
  it("one «assignment_returned» per round, never twice for a repeated request; it reaches the bell with the current title", async () => {
    const ctx = setup();
    const st = (await ctx.act({ action: "startAttempt" })).jsonBody.state;
    await ctx.act({ action: "submit", answers: { q1: choice(1), q2: choice(1) }, ...ctx.id(st) });
    expect((await ctx.card()).revision).toBeUndefined();
    expect((await ctx.returnIt()).status).toBe(200);
    expect((await ctx.returnIt()).jsonBody.unchanged).toBe(true);
    expect(ctx.events()).toHaveLength(1);
    expect(ctx.events()[0]).toMatchObject({ type: "assignment_returned", assignmentId: "a1" });
    const items = (await ctx.bell()).items.filter(i => i.type === "assignment_returned");
    expect(items).toEqual([expect.objectContaining({ assignmentId: "a1", assignmentTitle: "تمارين الحلقات" })]);
    expect((await ctx.card()).revision).toEqual({ round: 1 });

    const st2 = (await ctx.act({ action: "startAttempt" })).jsonBody.state;
    await ctx.act({ action: "submit", answers: { q2: choice(0) }, ...ctx.id(st2) });
    expect((await ctx.card()).revision).toBeUndefined();
    const again = await ctx.teacher({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 2, questionIds: ["q2"], expectedReviewRevision: 0 });
    expect(again.status).toBe(200);
    expect(ctx.events()).toHaveLength(2);                                                  // round 2 is its own notification
  });

  it("a refused return notifies nothing", async () => {
    const ctx = setup();
    const st = (await ctx.act({ action: "startAttempt" })).jsonBody.state;
    await ctx.act({ action: "submit", answers: { q1: choice(1) }, ...ctx.id(st) });
    const r = await ctx.teacher({ action: "returnForRevision", assignmentId: "a1", studentId: "s1", attemptNumber: 1, questionIds: ["qX"], expectedReviewRevision: 0 });
    expect(r.status).toBe(400);
    expect(ctx.events()).toEqual([]);
  });
});

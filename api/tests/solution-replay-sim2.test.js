import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import { readFileSync } from "node:fs";

// Phase SIM-2 (docs/enterprise-learn-then-solve-simulations-sim.md §4, owner decision D3) — the private moving solution
// («شاهد الحل يتحرك», question.solutionReplay) never reaches a student through the exam; it is delivered ONLY by the review
// surfaces, each behind its gate: an assignment (teacher's switch + results released + closed + not an official exam) and the book
// training review (after submit, withheld with the review by O5).
const require_ = createRequire(import.meta.url);
const F = require_("./fixtures/coding-17c.js");
const submission = require_("../src/functions/student-submission.js");
const manage = require_("../src/functions/manage-assignments.js");
const training = require_("../src/functions/learning-training.js");
const { sanitizeExamForStudent } = require_("../src/lib/student-exam-sanitize.js");
const { solutionReplaysOf, solutionReplaysVisible, solutionReplaysField, solutionReplayCount } = require_("../src/lib/solution-replays.js");
const { findLearningTraining } = require_("../src/lib/learning-training-registry.js");
const { createMemoryContainer } = require_("./fixtures/memory-container.js");
const FX = JSON.parse(readFileSync(new URL("./fixtures/solution-replay-sim2.json", import.meta.url), "utf8"));
const SOL = FX.solution, MARK = "Crush";                                // the replay's code names the operation
const quiet = { logInfo() {}, logWarn() {}, logError() {} };
const H = 3600000, NOW = Date.now(), iso = ms => new Date(ms).toISOString();

const sq = (id, extra = {}) => ({ examQuestionId: id, presentationType: "shortAnswer", text: "س " + id, marks: 2, answer: { correct: "3" }, ...extra });
const examOf = (questions, extra = {}) => ({ title: "t", metadata: {}, ...extra, sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions }] });
const EXAM = examOf([sq("q1", { solutionReplay: SOL }), sq("q2"), sq("q3", { solutionReplay: { ...SOL, version: 2 } }), sq("q4", { solutionReplay: SOL })]);

describe("S1 — the exam never carries it (every scope, every context)", () => {
  it("question, part, composite child, legacy flat exam — removed by the sanitizer", () => {
    const exam = { title: "t", schemaVersion: 2, sections: [{ id: "s", title: "S", gradingPolicy: "all", questions: [
      sq("a", { solutionReplay: SOL }),
      { examQuestionId: "c", presentationType: "compound", text: "م", marks: 2, parts: [{ id: "p", type: "shortAnswer", text: "أ", marks: 2, answer: { correct: "1" }, solutionReplay: SOL }] },
      { examQuestionId: "k", presentationType: "composite", text: "مركب", marks: 1, composite: { v: 1, contexts: [], groups: [{ id: "g", gradingPolicy: "all", parts: [{ id: "k1", type: "shortAnswer", marks: 1, text: "أ", answer: { text: "X" }, solutionReplay: SOL }] }] } }
    ] }] };
    for (const o of [undefined, { activityContext: "training" }, { activityContext: "exam" }]) {
      const text = JSON.stringify(sanitizeExamForStudent(exam, o));
      expect(text).not.toContain("solutionReplay");
      expect(text).not.toContain(MARK);
    }
    const flat = JSON.stringify(sanitizeExamForStudent({ title: "t", questions: [sq("a", { solutionReplay: SOL })] }));
    expect(flat).not.toContain("solutionReplay");
    expect(flat).not.toContain(MARK);
  });
});

describe("S2 — the delivered list", () => {
  it("valid moving solutions only, in display order, with the question's display number", () => {
    const list = solutionReplaysOf(EXAM);
    expect(list.map(x => [x.questionId, x.displayNumber])).toEqual([["q1", 1], ["q4", 4]]);
    expect(list[0].replay).toMatchObject({ id: "solution-q1", kind: "simulation", key: "ds-trace", version: 1, placement: "after" });
    expect(solutionReplayCount(EXAM)).toBe(2);
    for (const bad of [null, {}, { sections: "x" }, examOf([sq("a")])]) expect(solutionReplaysOf(bad)).toEqual([]);
  });
});

describe("S3 — when an assignment shows them (D3)", () => {
  const base = { examSnapshot: EXAM, showSolutionReplays: true, resultsRelease: "immediate", dueAt: iso(NOW - H) };
  it("teacher's switch AND results released AND closed for this student AND not an official exam — anything else: none", () => {
    expect(solutionReplaysVisible(base, null, NOW)).toBe(true);
    expect(solutionReplaysField(base, null, NOW).solutionReplays.map(x => x.questionId)).toEqual(["q1", "q4"]);
    const cases = [
      [{ showSolutionReplays: undefined }, "switch off (the default)"], [{ showSolutionReplays: "true" }, "a non-boolean switch"],
      [{ dueAt: iso(NOW + H) }, "still open"], [{ dueAt: "" }, "no due date: never closes"], [{ dueAt: "garbage" }, "unreadable due date"],
      [{ latePolicy: { windowHours: 24, deductionPercent: 10 } }, "inside the late window"],
      [{ resultsRelease: "manual" }, "manual, not published"], [{ resultsRelease: "bogus" }, "unknown release mode"],
      [{ examSnapshot: { ...EXAM, coverPage: { activityType: "exam" } } }, "an official exam (cover)"],
      [{ activityContext: "exam" }, "an official exam (library record)"]
    ];
    for (const [over, why] of cases) {
      expect(solutionReplaysVisible({ ...base, ...over }, null, NOW), why).toBe(false);
      expect(solutionReplaysField({ ...base, ...over }, null, NOW), why).toEqual({});
    }
    // a student's own extension keeps it closed for that student until the extension ends
    expect(solutionReplaysVisible(base, { dueAtOverride: iso(NOW + H) }, NOW)).toBe(false);
    // released by hand / after the due date: shown
    expect(solutionReplaysVisible({ ...base, resultsRelease: "manual", resultsReleasedAt: iso(NOW - 1) }, null, NOW)).toBe(true);
    expect(solutionReplaysVisible({ ...base, resultsRelease: "afterDue" }, null, NOW)).toBe(true);
    expect(solutionReplaysVisible({ ...base, activityContext: "training" }, null, NOW)).toBe(true);
    // nothing valid to show ⇒ no field at all
    expect(solutionReplaysField({ ...base, examSnapshot: examOf([sq("a")]) }, null, NOW)).toEqual({});
    for (const bad of [null, undefined, "x"]) expect(solutionReplaysVisible(bad, null, NOW)).toBe(false);
  });
});

// The real routes: the student's assignment state and the teacher's switch.
const studentAuth = () => ({ ok: true, user: { sub: F.S1, sv: 1, role: "student" } });
const teacherAuth = () => ({ ok: true, user: { sub: F.CANARY.teacherId } });
function harness(over = {}) {
  const a = F.assignment({ attemptModelVersion: undefined, attemptPolicy: undefined, durationMinutes: 0, maxAttempts: 1, examSnapshot: EXAM, totalMarks: 8, dueAt: iso(NOW - H), resultsRelease: "immediate", ...over });
  const ctx = F.seed({ a, doc: null });
  const sDeps = { container: ctx.container, requireStudentAuth: studentAuth, env: F.ENV, fetch: F.runnerFetch() };
  const tDeps = { requireBuilderAuth: teacherAuth, getContainer: () => ctx.container, env: F.ENV, fetch: F.runnerFetch(), recordAuditEvent: async () => {}, syncAssessmentMedal: async () => true };
  return {
    ctx,
    state: async () => (await submission.handler(F.studentRequest(null, "GET"), sDeps, quiet)).jsonBody.state,
    manage: body => manage.handler(F.teacherRequest("/api/assignments", body), tDeps, quiet),
    stored: () => ctx.getJson("platform/assignments/" + F.AID + ".json")
  };
}

describe("S4 — the routes", () => {
  it("the student's state carries the list only once visible", async () => {
    const off = harness();
    expect(await off.state()).not.toHaveProperty("solutionReplays");
    const on = harness({ showSolutionReplays: true });
    const st = await on.state();
    expect(st.solutionReplays.map(x => x.questionId)).toEqual(["q1", "q4"]);
    expect(JSON.stringify(st.solutionReplays)).toContain(MARK);
    const open = harness({ showSolutionReplays: true, dueAt: iso(NOW + H) });
    expect(await open.state()).not.toHaveProperty("solutionReplays");
  });

  it("setSolutionReplays: a strict boolean; refused without a moving solution, for an official exam, or when archived; audited; summary reports it", async () => {
    const h = harness();
    const on = await h.manage({ action: "setSolutionReplays", assignmentId: F.AID, showSolutionReplays: true });
    expect(on.status).toBe(200);
    expect(on.jsonBody.assignment).toMatchObject({ showSolutionReplays: true, solutionReplayCount: 2 });
    expect(h.stored().showSolutionReplays).toBe(true);
    const off = await h.manage({ action: "setSolutionReplays", assignmentId: F.AID, showSolutionReplays: false });
    expect(off.jsonBody.assignment.showSolutionReplays).toBe(false);
    expect(h.stored()).not.toHaveProperty("showSolutionReplays");
    for (const v of ["true", 1, null, undefined]) expect((await h.manage({ action: "setSolutionReplays", assignmentId: F.AID, showSolutionReplays: v })).status).toBe(400);
    expect((await harness({ examSnapshot: examOf([sq("a")]) }).manage({ action: "setSolutionReplays", assignmentId: F.AID, showSolutionReplays: true })).status).toBe(409);
    expect((await harness({ activityContext: "exam" }).manage({ action: "setSolutionReplays", assignmentId: F.AID, showSolutionReplays: true })).status).toBe(409);
    expect((await harness({ status: "archived" }).manage({ action: "setSolutionReplays", assignmentId: F.AID, showSolutionReplays: true })).status).toBe(409);
    expect((await h.manage({ action: "setSolutionReplays", assignmentId: "nope", showSolutionReplays: true })).status).toBe(404);
  });
});

describe("S5 — the book training review", () => {
  const T = findLearningTraining("T01");
  const realItem = require_("../src/data/exam-library/items/T01.json");
  const item = JSON.parse(JSON.stringify(realItem));
  item.examSnapshot.questions[0].solutionReplay = SOL;
  item.examSnapshot.questions[1].solutionReplay = { ...SOL, version: 2 };       // invalid: never delivered
  const room = { classId: "cA", name: "صف", active: true, status: "active", studentIds: [], learningMaterials: [{ courseId: T.courseId, visibleModuleIds: [T.requiredModuleId] }] };
  const deps = (extra = {}) => {
    const mem = createMemoryContainer({ "platform/users/u1.json": { userId: "u1", role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "علي", code: "S1" }, "platform/classes/cA.json": room });
    return { requireBuilderAuth: () => ({ ok: false, response: { status: 401, jsonBody: { ok: false } } }), requireStudentAuth: () => ({ ok: true, user: { sub: "u1", sv: 1, role: "student" } }), container: mem.container, getContainer: () => mem.container, readLibraryItem: id => (id === "T01" ? item : realItem), ...extra };
  };
  const submit = d => training.handler({ method: "POST", url: "https://x/api/learning-training", headers: { get: () => null }, params: { trainingId: "T01", action: "submit" }, json: async () => ({ answers: {} }) }, d);
  const get = d => training.handler({ method: "GET", url: "https://x/api/learning-training", headers: { get: () => null }, params: { trainingId: "T01" } }, d);

  it("after submit: the valid moving solution beside its review row; never in the exam before it", async () => {
    const before = await get(deps());
    expect(before.status).toBe(200);
    expect(JSON.stringify(before.jsonBody)).not.toContain("solutionReplay");
    const r = await submit(deps());
    expect(r.status).toBe(200);
    const rows = r.jsonBody.result.review;
    expect(rows[0].solutionReplay).toMatchObject({ key: "ds-trace", placement: "after" });
    expect(rows[1]).not.toHaveProperty("solutionReplay");
    expect(rows.filter(x => x.solutionReplay)).toHaveLength(1);
  });

  it("withheld with the review (O5): a published homework of the same item ⇒ no moving solution either", async () => {
    const r = await submit(deps({ loadPublishedAssignmentsForClasses: async () => ({ byClass: new Map([["cA", [{ source: { kind: "library", itemId: "T01" } }]]]) }) }));
    expect(r.jsonBody.result.reviewWithheld).toBe("assignment");
    expect(JSON.stringify(r.jsonBody)).not.toContain("solutionReplay");
    expect(JSON.stringify(r.jsonBody)).not.toContain(MARK);
  });
});

describe("S6 — the server's shared copy refuses each identity for the RIGHT reason", () => {
  const { solutionReplayIssues } = require_("../src/lib/shared-finalization/solutionReplay.js");
  it("an explainer, a sandbox, a flow without a pure reader, a solution window: NOT_ALLOWED (never merely «unreadable»)", () => {
    for (const bad of [
      { kind: "interactive-diagram", key: "osi-layers", version: 1, config: {} },
      { kind: "simulation", key: "automaton-trace", version: 1, config: {} },
      { kind: "simulation", key: "message-delivery", version: 1, config: {} },
      { kind: "guided", key: "ds-solution", version: 1, config: {} }
    ]) expect(solutionReplayIssues(bad).map(i => i.code), bad.key).toEqual(["SOLUTION_REPLAY_NOT_ALLOWED"]);
    expect(solutionReplayIssues(SOL)).toEqual([]);
  });
});

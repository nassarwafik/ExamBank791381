// BGR24 — «بجروتي+»: what activating a rule set would do to the layer, shown BEFORE it is activated (docs/enterprise-bagrut-bgr-plan.md §38).
//   · the status of every student under the active rules and under the candidate: each change, counted, with the students behind it
//   · grades, plan subjects, a track and exam dates the candidate does not know — they stay recorded, but nothing is computed from them
//   · the coordinator's layer only (a homeroom teacher and an unknown teacher are refused), and READING ONLY: not a byte is written
// Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, BASIL, CARMEL, DANA, platform, req, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const cjs = createRequire(import.meta.url);
const { activationImpact } = cjs("../src/lib/bagrut/impact.js");
const { activeRules } = cjs("../src/lib/bagrut/rulesets.js");

let p, cohortId;
const call = (who, action, body) => rules(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), p.deps);
const view = async () => (await rules(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps)).jsonBody;
const grade = (questionnaire, exam) => ({ kind: "grade.set", questionnaire, status: "graded", exam });
async function save(who, scope, studentId, ops) {
  const r = await records(req({ method: "POST", action: "save", token: p.token[who], body: { cohortId, ...scope, students: [{ studentId, expectedRev: 0, ops }] } }), p.deps);
  expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
}
/** A draft from the active set, changed by `patch`, saved (not published: a draft can be previewed too). */
async function candidate(patch) {
  const active = (await view()).settings.ruleSetId;
  const created = (await call(CARMEL, "draft-create", { fromRuleSetId: active })).jsonBody.ruleSet;
  const saved = await call(CARMEL, "draft-save", { ruleSetId: created.ruleSetId, expectedRev: created.rev, rules: patch(created.rules) });
  expect(saved.status).toBe(200);
  return created.ruleSetId;
}
// A stricter pass mark, no civics, and the track renamed.
const stricter = r => ({
  ...r, passMark: 80,
  questionnaires: r.questionnaires.filter(q => !q.key.startsWith("civics.")),
  subjects: r.subjects.filter(s => s.subjectId !== "civics"),
  tracks: r.tracks.map(t => ({ ...t, trackId: "ict2" }))
});

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
  const ict = { kind: "plan.set", trackId: "ict", subjects: ["ict", "civics"], schoolItemsDone: [] };
  await save(ALIA, { scope: "homeroom", classId: "cA" }, "s101", [ict, grade("ict.ext", 70), grade("ict.alt", 70)]);
  await save(ALIA, { scope: "homeroom", classId: "cA" }, "s102", [ict, grade("ict.ext", 95), grade("ict.alt", 95), grade("civics.ext1", 90)]);
  await save(BASIL, { scope: "homeroom", classId: "cB" }, "s201", [grade("civics.ext1", 60)]);
  const settings = (await view()).settings;
  expect((await call(CARMEL, "sessions-save", { expectedRev: settings.rev, sessions: [{ sessionId: "winter-2027", label: "شتاء 2027", exams: [{ questionnaire: "civics.ext2", date: "2027-01-20" }, { questionnaire: "ict.ext", date: "2027-01-25" }] }] })).status).toBe(200);
});

describe("BGR24 — the layer under the candidate rules, before activating them", () => {
  it("counts every status change with the students behind it, and names what the candidate does not know", async () => {
    const ruleSetId = await candidate(stricter);
    const r = await call(CARMEL, "impact", { ruleSetId });
    expect([r.status, r.headers["Cache-Control"], r.jsonBody.ruleSetId, r.jsonBody.activeRuleSetId]).toEqual([200, "no-store", ruleSetId, (await view()).settings.ruleSetId]);
    const { impact } = r.jsonBody;
    expect(impact.students).toBe(3);
    // The two planned students name a track and a subject the candidate lacks: «needs a decision». s201 (no plan) stays «missing».
    expect(impact.transitions).toEqual([{ from: "missing", to: "needs_decision", count: 2 }]);
    expect([...impact.changed].sort((a, b) => a.studentId.localeCompare(b.studentId))).toEqual([
      { studentId: "s101", classId: "cA", from: "missing", to: "needs_decision" }, { studentId: "s102", classId: "cA", from: "missing", to: "needs_decision" }]);
    expect(impact.changedTotal).toBe(2);
    // What the candidate does not know: civics grades (s102, s201), civics in two plans, the track of two plans, one exam date.
    expect(impact.orphanGrades).toEqual([{ questionnaire: "civics.ext1", students: 2 }]);
    expect(impact.unknownPlans).toEqual({ subjects: [{ subjectId: "civics", students: 2 }], tracks: [{ trackId: "ict", students: 2 }] });
    expect(impact.exams).toEqual([{ sessionId: "winter-2027", questionnaire: "civics.ext2", date: "2027-01-20" }]);
  });

  it("the same rules as the active ones: nothing changes and nothing is unknown", async () => {
    const ruleSetId = await candidate(r => ({ ...r, label: "نسخة" }));
    const { impact } = (await call(CARMEL, "impact", { ruleSetId })).jsonBody;
    expect(impact).toEqual({ students: 3, transitions: [], changed: [], changedTotal: 0, orphanGrades: [], unknownPlans: { subjects: [], tracks: [] }, exams: [] });
  });

  it("a stricter pass mark moves a student who passed with 70 — the status under each set is what the reports would say", async () => {
    const ruleSetId = await candidate(r => ({ ...r, passMark: 80 }));
    const { impact } = (await call(CARMEL, "impact", { ruleSetId })).jsonBody;
    const s101 = impact.changed.find(c => c.studentId === "s101");
    expect(s101).toBeTruthy();
    expect(impact.changed.some(c => c.studentId === "s102")).toBe(false);                    // 95 passes under both
    // Activated, the layer's own statuses are the preview's «to».
    const pub = await call(CARMEL, "publish", { ruleSetId, expectedRev: 2 });
    expect(pub.status).toBe(200);
    const settings = (await view()).settings;
    expect((await call(CARMEL, "activate", { ruleSetId, expectedRev: settings.rev })).status).toBe(200);
    const card = await records(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer", studentId: "s101" } }), p.deps);
    expect(card.jsonBody.results.certificate.status).toBe(s101.to);
  });

  it("the cohort's first rule set (none active yet): every student's status is new — «from» is null", async () => {
    const { compiled } = await activeRules(p.mem.container, cohortId, p.deps);
    const record = { plan: { trackId: null, subjects: [], schoolItemsDone: [] }, grades: {}, estimate: null };
    const impact = activationImpact({ current: null, candidate: compiled, homerooms: [{ classId: "cA", students: [{ userId: "s1", record }, { userId: "s2", record }] }], settings: { sessions: [] } });
    expect([impact.transitions, impact.changedTotal, impact.changed.map(c => c.from)]).toEqual([[{ from: null, to: "missing", count: 2 }], 2, [null, null]]);
  });

  it("only a LIVE attempt of an unknown questionnaire is counted: a deleted one is not", async () => {
    const { compiled } = await activeRules(p.mem.container, cohortId, p.deps);
    const plan = { trackId: null, subjects: [], schoolItemsDone: [] };
    const live = { plan, estimate: null, grades: { "gone.a": [{ status: "graded", exam: 50 }], "gone.b": [{ status: "graded", exam: 40, deleted: true }] } };
    const impact = activationImpact({ current: compiled, candidate: compiled, homerooms: [{ classId: "cA", students: [{ userId: "s1", record: live }] }], settings: { sessions: [] } });
    expect(impact.orphanGrades).toEqual([{ questionnaire: "gone.a", students: 1 }]);
  });
});

describe("BGR24 — the coordinator's layer only, and reading only", () => {
  it("writes nothing: no record, no rule set, no setting, no audit event", async () => {
    const ruleSetId = await candidate(stricter);
    const before = snapshot(p.mem);
    expect((await call(CARMEL, "impact", { ruleSetId })).status).toBe(200);
    expect(snapshot(p.mem)).toEqual(before);
  });

  it("a homeroom teacher, a teacher with no scope and an unknown rule set are refused", async () => {
    const ruleSetId = await candidate(stricter);
    const homeroom = await call(ALIA, "impact", { ruleSetId });
    const none = await call(DANA, "impact", { ruleSetId });
    const unknown = await call(CARMEL, "impact", { ruleSetId: "rs_00000000000000ff" });
    const malformed = await call(CARMEL, "impact", { ruleSetId: "../settings" });
    expect([homeroom.status, none.status, unknown.status, malformed.status]).toEqual([homeroom.status, none.status, 404, 404]);
    expect(homeroom.status).toBeGreaterThanOrEqual(403);
    expect(none.status).toBeGreaterThanOrEqual(403);
    expect([homeroom.jsonBody.impact, none.jsonBody.impact]).toEqual([undefined, undefined]);
  });

  it("a candidate that no longer compiles is a 400, never a preview", async () => {
    const ruleSetId = await candidate(r => r);
    const name = "platform/bagrut/data/" + cohortId + "/rulesets/" + ruleSetId + ".json";
    const doc = p.mem.getJson(name);
    p.mem.setJson(name, { ...doc, rules: { ...doc.rules, passMark: 400 } });
    const r = await call(CARMEL, "impact", { ruleSetId });
    expect([r.status, r.jsonBody.code]).toEqual([400, "BAGRUT_RULES_INVALID"]);
  });
});

// BGR10 — «بجروتي+»: the subjects in the school's own layout, on the SERVER (docs/enterprise-bagrut-bgr-plan.md §24). Synthetic data only.
//   1. a draft keeps the subject's main questionnaire number and its LISTED questionnaires exactly as sent; a draft with a bad number,
//      an unknown listed questionnaire or one both listed and counted is refused (400 BAGRUT_RULES_INVALID) and nothing is stored;
//   2. with the published, active set, a LISTED questionnaire never enters the subject's final: the server's own result is the same
//      with or without a grade in it, and no part of the subject is reported missing because of it.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, platform, req, cohortWithCoordinator, activateSeedRules } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { ruleSetName } = cjs("../src/lib/bagrut/rulesets.js");

const call = (handler, p, who, { action = "", body = null, query = null } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] }), p.deps);
/** History as the school's sheet has it: a main number, two exams of 50% each (the first with a 30% magen), the alternative LISTED. */
const schoolHistory = draft => ({
  ...draft,
  questionnaires: draft.questionnaires.map(q => (q.key === "history.ext1" ? { ...q, codes: ["100101"], magen: { ratioPermille: 300 } } : q.key === "history.ext2" ? { ...q, magen: null } : q)),
  subjects: draft.subjects.map(s => (s.subjectId === "history" ? { ...s, mainCode: "100100", listed: ["history.alt"], components: [{ questionnaire: "history.ext1", weightPermille: 500 }, { questionnaire: "history.ext2", weightPermille: 500 }] } : s))
});
const withHistory = (rulesDoc, patch) => ({ ...rulesDoc, subjects: rulesDoc.subjects.map(s => (s.subjectId === "history" ? patch(s) : s)) });

let p, cohortId;
beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
});

describe("BGR10 a draft keeps the school's numbers and the listed questionnaires", () => {
  it("stored as sent; a bad number or a bad listing is refused and nothing is stored", async () => {
    const created = await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId } });
    const { ruleSetId, rev, rules: draft } = created.jsonBody.ruleSet;
    const school = schoolHistory(draft);
    const saved = await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId, expectedRev: rev, rules: school } });
    expect(saved.status).toBe(200);
    const stored = p.mem.getJson(ruleSetName(cohortId, ruleSetId));
    expect(stored.rules.subjects.find(s => s.subjectId === "history")).toMatchObject({ mainCode: "100100", listed: ["history.alt"] });
    expect(stored.rules.questionnaires.find(q => q.key === "history.ext1")).toMatchObject({ codes: ["100101"], magen: { ratioPermille: 300 } });
    expect(stored.rules.questionnaires.find(q => q.key === "history.alt")).toBeTruthy();
    const before = JSON.stringify(stored);

    const bad = [
      [withHistory(school, s => ({ ...s, mainCode: "10a100" })), ["MAIN_CODE"]],
      [withHistory(school, s => ({ ...s, mainCode: 100100 })), ["MAIN_CODE"]],
      [withHistory(school, s => ({ ...s, listed: ["history.ext1"] })), ["LISTED_AND_COUNTED"]],
      [withHistory(school, s => ({ ...s, listed: ["nowhere.q1"] })), ["UNKNOWN_QUESTIONNAIRE"]],
      [withHistory(school, s => ({ ...s, listed: ["history.alt", "history.alt"] })), ["LISTED"]],
      [withHistory(school, s => ({ ...s, listed: "history.alt" })), ["LISTED"]]
    ];
    for (const [rulesDoc, codes] of bad) {
      const refused = await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId, expectedRev: saved.jsonBody.ruleSet.rev, rules: rulesDoc } });
      expect([refused.status, refused.jsonBody.code, refused.jsonBody.problems.map(x => x.code)]).toEqual([400, "BAGRUT_RULES_INVALID", codes]);
      expect(JSON.stringify(p.mem.getJson(ruleSetName(cohortId, ruleSetId)))).toBe(before);
    }
  });
});

describe("BGR10 a listed questionnaire never enters the grade", () => {
  it("the server's final is the same with or without a grade in the listed questionnaire", async () => {
    await activateSeedRules(p, cohortId, schoolHistory);
    const save = (expectedRev, ops) => call(records, p, ALIA, { action: "save", body: { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev, ops }] } });
    const grade = (questionnaire, exam, magen = null) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen, sessionId: null });
    const card = async () => (await call(records, p, ALIA, { query: { cohortId, scope: "homeroom", classId: "cA", studentId: "s101" } })).jsonBody;

    const first = await save(0, [{ kind: "plan.set", trackId: null, subjects: ["history"], schoolItemsDone: [] }, grade("history.ext1", 80, 90), grade("history.ext2", 70)]);
    expect(first.jsonBody.results[0].ok).toBe(true);
    const before = (await card()).results.subjects.history;
    // ext1: 80 × 70% + 90 × 30% = 83; ext2: 70 (no magen) → 83 × 50% + 70 × 50% = 76.5
    expect(before).toMatchObject({ state: "final", missing: [] });
    expect(before.final).toBe(77);                                                           // 76.5, rounded half up

    const second = await save(first.jsonBody.results[0].rev, [grade("history.alt", 5)]);
    expect(second.jsonBody.results[0].ok).toBe(true);                                         // a grade can still be kept in it
    const after = await card();
    expect(after.record.grades["history.alt"].length).toBe(1);
    expect(after.results.subjects.history).toEqual(before);                                  // and it changes nothing
  });
});

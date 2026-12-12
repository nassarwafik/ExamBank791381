// BGR29 — «بجروتي+»: «ماذا لو؟» (src/bagrutScreens/bagrutWhatIf.ts; design record §43). Pure tests on the SEED rule set, synthetic
// records only. What matters: an assumption is one more attempt the ENGINE reads (never a replacement of a recorded grade, never a
// guess for what it cannot read), and the student's record is never changed by asking.
import { describe, it, expect } from "vitest";
import { certificateStatus, compileRuleSet, type RuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutAttempt, BagrutRecord } from "./bagrutApi";
import { MAX_ASSUMPTIONS, assumedGrades, whatIf, whatIfChoices } from "./bagrutWhatIf";

const RULES: RuleSet = { ...SEED_RULE_SET, questionnaires: SEED_RULE_SET.questionnaires.map(q => (q.key === "ict.ext" ? { ...q, magen: {} } : q)) };
const C = compileRuleSet(RULES);
const attempt = (attemptId: string, over: Partial<BagrutAttempt> = {}): BagrutAttempt => ({ attemptId, status: "graded", exam: 80, magen: null, sessionId: null, ...over });
const record = (grades: Record<string, BagrutAttempt[]> = {}, subjects: string[] = []): BagrutRecord => ({ rev: 1, plan: { trackId: null, subjects, schoolItemsDone: [] }, grades, estimate: null, staffNote: "" });
const historyFinal = (r: ReturnType<typeof whatIf>, side: "before" | "after") => r[side].subjects.find(s => s.subjectId === "history")?.result.final ?? null;

describe("BGR29 what if", () => {
  it("no assumption changes nothing: the same status the engine gives the record", () => {
    const r0 = record({ "history.ext1": [attempt("a1", { exam: 70 })] }, ["history"]);
    const r = whatIf(C, r0, []);
    expect(r.after.status).toBe(certificateStatus(C, r0.plan, r0.grades).status);
    expect([r.before.status, r.changed, r.refused]).toEqual([r.after.status, [], []]);
  });

  it("assuming the missing questionnaire completes the subject: its final appears and is listed as changed", () => {
    const r0 = record({ "history.ext1": [attempt("a1", { exam: 70 })], "history.alt": [attempt("a2", { exam: 80 })] }, ["history"]);
    const r = whatIf(C, r0, [{ questionnaire: "history.ext2", exam: 90 }]);
    expect(historyFinal(r, "before")).toBeNull();
    expect(historyFinal(r, "after")).toBe(80);                                            // 35 % × 70 + 35 % × 90 + 30 % × 80
    expect(r.changed.map(s => s.subjectId)).toContain("history");
  });

  it("an assumption is one MORE attempt: recorded attempts stay, and the record itself is never changed", () => {
    const r0 = record({ "history.ext1": [attempt("a1", { exam: 40 })] }, ["history"]);
    const frozen = JSON.stringify(r0);
    const { grades } = assumedGrades(C, r0, [{ questionnaire: "history.ext1", exam: 95 }]);
    expect((grades["history.ext1"] || []).map(a => [a.attemptId, a.exam])).toEqual([["a1", 40], ["what-if-1", 95]]);
    expect(JSON.stringify(r0)).toBe(frozen);
  });

  it("a questionnaire with a magen keeps the recorded school grade; without one and without an assumed one it is refused, never guessed", () => {
    const withMagen = record({ "ict.ext": [attempt("a1", { exam: 50, magen: 77, sessionId: null })] }, ["ict"]);
    const kept = assumedGrades(C, withMagen, [{ questionnaire: "ict.ext", exam: 90 }]);
    expect([kept.refused, (kept.grades["ict.ext"] || [])[1]?.magen]).toEqual([[], 77]);
    const without = record({}, ["ict"]);
    expect(assumedGrades(C, without, [{ questionnaire: "ict.ext", exam: 90 }]).refused).toEqual(["ict.ext"]);
    expect(assumedGrades(C, without, [{ questionnaire: "ict.ext", exam: 90, magen: 80 }]).refused).toEqual([]);
    expect(whatIfChoices(C, without).find(c => c.questionnaire === "ict.ext")?.needsMagen).toBe(true);
    expect(whatIfChoices(C, withMagen).find(c => c.questionnaire === "ict.ext")?.needsMagen).toBe(false);
  });

  it("what the engine cannot read is refused: an unknown questionnaire, a grade outside 0–100; and at most a bounded number", () => {
    const r0 = record({}, ["history"]);
    expect(assumedGrades(C, r0, [{ questionnaire: "nope", exam: 80 }, { questionnaire: "history.ext1", exam: 101 }, { questionnaire: "history.ext2", exam: -1 }]).refused).toEqual(["nope", "history.ext1", "history.ext2"]);
    const many = Array.from({ length: MAX_ASSUMPTIONS + 5 }, () => ({ questionnaire: "history.ext1", exam: 60 }));
    expect((assumedGrades(C, r0, many).grades["history.ext1"] || []).length).toBe(MAX_ASSUMPTIONS);
  });

  it("the choices are the questionnaires of the student's subjects (every subject while none is chosen), each once", () => {
    const keys = whatIfChoices(C, record({}, ["history"])).map(c => c.questionnaire);
    expect(keys).toEqual(expect.arrayContaining(["history.ext1", "history.ext2"]));
    expect(keys).not.toContain("ict.ext");
    const all = whatIfChoices(C, record()).map(c => c.questionnaire);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(expect.arrayContaining(["history.ext1", "ict.ext"]));
  });
});

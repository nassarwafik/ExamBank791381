// BGR10 — «بجروتي+»: a subject's MAIN questionnaire number and the questionnaires listed under it WITHOUT a share (owner decision
// 2026-12-05: «a field left empty does not enter the grade»). Both are optional; a listed questionnaire is shown, never weighed.
import { describe, it, expect } from "vitest";
import { SEED_RULE_SET } from "../seedRuleSet";
import { compileRuleSet, validateRuleSet, type RuleSet, type SubjectRule } from "./rules";
import { subjectResult } from "./grades";

const CS: SubjectRule = { subjectId: "cs", labels: { he: "علم الحاسوب" }, units: 5, mainCode: "899580", components: [{ questionnaire: "cs.ext", weightPermille: 1000 }], listed: ["cs.alt"] };
const withCs = (cs: Record<string, unknown>): RuleSet => ({ ...SEED_RULE_SET, subjects: SEED_RULE_SET.subjects.map(s => (s.subjectId === "cs" ? ({ ...CS, ...cs } as SubjectRule) : s)) });
const codes = (r: RuleSet) => validateRuleSet(r).map(p => p.code + "@" + p.path);
const at = (r: RuleSet) => "subjects[" + r.subjects.findIndex(s => s.subjectId === "cs") + "]";

describe("BGR10 — the main questionnaire number and the listed questionnaires", () => {
  it("both are optional, and valid when stated", () => {
    expect(validateRuleSet(SEED_RULE_SET).filter(p => p.severity === "error")).toEqual([]);
    expect(validateRuleSet(withCs({})).filter(p => p.severity === "error")).toEqual([]);
  });

  it("a main number is 3 to 8 digits", () => {
    for (const mainCode of ["", "12", "123456789", "89958a", 899580]) expect(codes(withCs({ mainCode }))).toContain("MAIN_CODE@" + at(withCs({})) + ".mainCode");
  });

  it("a listed questionnaire exists, is listed once, and is never also counted", () => {
    const p = at(withCs({}));
    expect(codes(withCs({ listed: ["nope"] }))).toContain("UNKNOWN_QUESTIONNAIRE@" + p + ".listed[0]");
    expect(codes(withCs({ listed: ["cs.alt", "cs.alt"] }))).toContain("LISTED@" + p + ".listed");
    expect(codes(withCs({ listed: "cs.alt" }))).toContain("LISTED@" + p + ".listed");
    expect(codes(withCs({ listed: ["cs.ext"] }))).toContain("LISTED_AND_COUNTED@" + p + ".listed[0]");
  });

  it("a listed questionnaire is never weighed: its grade changes nothing, its absence leaves nothing missing", () => {
    const c = compileRuleSet(withCs({}));
    const g = (ext: number, alt?: number) => ({ "cs.ext": [{ attemptId: "a1", session: "2027-s", status: "graded", exam: ext }], ...(alt === undefined ? {} : { "cs.alt": [{ attemptId: "a2", session: "2027-s", status: "graded", exam: alt }] }) });
    const only = subjectResult(c, "cs", g(80) as never), both = subjectResult(c, "cs", g(80, 10) as never);
    expect([only.state, only.final, only.missing]).toEqual(["final", 80, []]);
    expect([both.state, both.final, both.components.map(x => x.ref)]).toEqual(["final", 80, ["q:cs.ext"]]);
  });
});

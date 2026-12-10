// BGR1 — «بجروتي+»: the calculation engine (docs/enterprise-bagrut-bgr-plan.md §5; the owner's brief 5.1–5.5). Synthetic rule sets
// and grades only. Each block names the rule it pins; scripts/mutate-bgr1.mjs plants a defect for each of the grading invariants.
import { describe, it, expect } from "vitest";
import {
  certificateStatus, compileRuleSet, estimateDisagrees, parseManualEstimate, requiredGrade, roundHalfUp, subjectResult, validateRuleSet, whatIf,
  RuleSetError, MICRO, type Attempt, type RuleSet, type StudentGrades
} from "./index";
import { SEED_RULE_SET } from "../seedRuleSet";

const he = (text: string) => ({ he: text });
const quest = (key: string, magen: RuleSet["questionnaires"][number]["magen"] = null): RuleSet["questionnaires"][number] => ({ key, labels: he(key), codes: [], kind: "external", magen });
/** A small rule set: «ict» 70 / 30 (the brief's worked example), «triple» 35 / 35 / 30, «civics» with 17.5 % parts, a built-on subject. */
function rules(patch: Partial<RuleSet> = {}): RuleSet {
  return {
    schemaVersion: 1, ruleSetId: "test", label: "test", passMark: 55, rounding: "halfUp", retakePolicy: "highest", questionnaireRounding: "none",
    defaultMagenRatioPermille: 300, exemptPolicy: "needsDecision",
    questionnaires: [quest("ext"), quest("alt"), quest("a"), quest("b"), quest("c"), quest("p1"), quest("p2"), quest("p3"), quest("p4"), quest("x1"), quest("x2"), quest("withMagen", {}), quest("solo")],
    subjects: [
      { subjectId: "ict", labels: he("ict"), units: 5, components: [{ questionnaire: "ext", weightPermille: 700 }, { questionnaire: "alt", weightPermille: 300 }] },
      { subjectId: "triple", labels: he("triple"), units: 2, components: [{ questionnaire: "a", weightPermille: 350 }, { questionnaire: "b", weightPermille: 350 }, { questionnaire: "c", weightPermille: 300 }] },
      { subjectId: "civics", labels: he("civics"), units: 2, components: [{ questionnaire: "p1", weightPermille: 175 }, { questionnaire: "p2", weightPermille: 175 }, { questionnaire: "p3", weightPermille: 350 }, { questionnaire: "p4", weightPermille: 300 }] },
      { subjectId: "builtOn", labels: he("builtOn"), units: 5, components: [{ fromSubject: "triple", weightPermille: 600 }, { questionnaire: "x1", weightPermille: 200 }, { questionnaire: "x2", weightPermille: 200 }] },
      { subjectId: "magen", labels: he("magen"), units: 3, components: [{ questionnaire: "withMagen", weightPermille: 1000 }] },
      { subjectId: "shared", labels: he("shared"), units: 3, components: [{ questionnaire: "c", weightPermille: 500 }, { questionnaire: "solo", weightPermille: 500 }] },
      { subjectId: "solo", labels: he("solo"), units: null, components: [{ questionnaire: "solo", weightPermille: 1000 }] }
    ],
    tracks: [{ trackId: "t", labels: he("t"), slots: [{ slotId: "major", labels: he("major"), anyOf: ["ict"] }, { slotId: "core", labels: he("core"), anyOf: ["triple", "builtOn"] }] }],
    eligibility: { minUnits: 7, minFiveUnitSubjects: 1, schoolItems: [{ itemId: "pe", labels: he("pe") }], atRiskRequiredGrade: null },
    ...patch
  };
}
const graded = (exam: number, extra: Partial<Attempt> = {}): Attempt => ({ attemptId: "a" + exam + (extra.sessionId || ""), status: "graded", exam, ...extra });
const one = (grades: Record<string, number>): StudentGrades => Object.fromEntries(Object.entries(grades).map(([k, v]) => [k, [graded(v)]]));
const C = compileRuleSet(rules());

describe("BGR1 engine — rounding and the subject's final grade (brief 5.2)", () => {
  it("rounds half up with integer arithmetic", () => {
    expect([roundHalfUp(54_499_999, MICRO), roundHalfUp(54_500_000, MICRO), roundHalfUp(54_900_000, MICRO), roundHalfUp(0, MICRO), roundHalfUp(100_000_000, MICRO)]).toEqual([54, 55, 55, 0, 100]);
    expect(() => roundHalfUp(-1, MICRO)).toThrow(RangeError);
    expect(() => roundHalfUp(1.5, MICRO)).toThrow(RangeError);
    expect(() => roundHalfUp(1, 3)).toThrow(RangeError);
  });
  it("the brief's worked example: 70 % external + 30 % alternative 85 — 41 fails with 54, 42 passes with 55", () => {
    const fail = subjectResult(C, "ict", one({ ext: 41, alt: 85 })), pass = subjectResult(C, "ict", one({ ext: 42, alt: 85 }));
    expect([fail.state, fail.final, fail.passed, fail.weightedSoFarMicro]).toEqual(["final", 54, false, 54_200_000]);
    expect([pass.state, pass.final, pass.passed, pass.weightedSoFarMicro]).toEqual(["final", 55, true, 54_900_000]);
  });
  it("a value exactly on a half is decided by integers: 17.5 % weights, 54.5 → 55 and 54.4999 never happens", () => {
    // 0.175×50 + 0.175×52 + 0.35×61 + 0.30×51 = 8.75 + 9.1 + 21.35 + 15.3 = 54.5 exactly
    const r = subjectResult(C, "civics", one({ p1: 50, p2: 52, p3: 61, p4: 51 }));
    expect([r.weightedSoFarMicro, r.final, r.passed]).toEqual([54_500_000, 55, true]);
    // 35 / 35 / 30: 60, 60, 55 → 58.5 → 59
    expect(subjectResult(C, "triple", one({ a: 60, b: 60, c: 55 })).final).toBe(59);
  });
  it("the pass mark is the rule set's: 55 passes, 54 fails; another rule set, another pass mark", () => {
    expect(subjectResult(C, "solo", one({ solo: 55 })).passed).toBe(true);
    expect(subjectResult(C, "solo", one({ solo: 54 })).passed).toBe(false);
    expect(subjectResult(compileRuleSet(rules({ passMark: 60 })), "solo", one({ solo: 59 })).passed).toBe(false);
  });
  it("A MISSING COMPONENT IS NEVER ZERO: the subject is incomplete, with the weighted points so far and what is missing", () => {
    const r = subjectResult(C, "triple", one({ a: 100, b: 100 }));
    expect([r.state, r.final, r.passed, r.missing, r.weightedSoFarMicro, r.coveredWeightPermille]).toEqual(["incomplete", null, null, ["q:c"], 70_000_000, 700]);
    const empty = subjectResult(C, "triple", {});
    expect([empty.state, empty.final, empty.missing, empty.weightedSoFarMicro, empty.coveredWeightPermille]).toEqual(["incomplete", null, ["q:a", "q:b", "q:c"], 0, 0]);
    // A recorded zero IS a grade, and is different from a missing component.
    const zero = subjectResult(C, "triple", one({ a: 100, b: 100, c: 0 }));
    expect([zero.state, zero.final]).toEqual(["final", 70]);
  });
  it("one questionnaire may count in two subjects, each with its own weight", () => {
    const g = one({ a: 80, b: 80, c: 90, solo: 70 });
    expect(subjectResult(C, "triple", g).final).toBe(83);   // 28 + 28 + 27
    expect(subjectResult(C, "shared", g).final).toBe(80);   // 45 + 35
  });
  it("a subject built on another takes that subject's ROUNDED final, and waits for it", () => {
    // triple: 60, 60, 55 → 58.5 → 59; builtOn = 0.6×59 + 0.2×70 + 0.2×71 = 35.4 + 14 + 14.2 = 63.6 → 64
    expect(subjectResult(C, "builtOn", one({ a: 60, b: 60, c: 55, x1: 70, x2: 71 })).final).toBe(64);
    const waiting = subjectResult(C, "builtOn", one({ a: 60, b: 60, x1: 70, x2: 71 }));
    expect([waiting.state, waiting.missing, waiting.components[0].missingReason]).toEqual(["incomplete", ["s:triple"], "source_incomplete"]);
  });
  it("is deterministic and does not touch its inputs", () => {
    const g = Object.freeze({ ext: Object.freeze([Object.freeze(graded(42))]), alt: Object.freeze([Object.freeze(graded(85))]) }) as StudentGrades;
    expect(subjectResult(C, "ict", g)).toEqual(subjectResult(C, "ict", g));
    expect(JSON.stringify(g)).toBe(JSON.stringify(one({ ext: 42, alt: 85 })));
  });
  it("an unknown subject or questionnaire is a programming error, never a grade", () => {
    expect(() => subjectResult(C, "nope", {})).toThrow(RangeError);
    expect(() => subjectResult(C, "ict", null as unknown as StudentGrades)).toThrow(RangeError);
  });
});

describe("BGR1 engine — attempts, the retake policy and grade statuses (brief 5.5)", () => {
  it("«highest»: the highest attempt counts, every attempt stays; «latest»: the last one", () => {
    const g: StudentGrades = { solo: [graded(70, { attemptId: "first" }), graded(40, { attemptId: "retake" }), graded(70, { attemptId: "third" })] };
    const highest = subjectResult(C, "solo", g);
    expect([highest.final, highest.components[0].attemptId]).toEqual([70, "first"]);
    const latest = subjectResult(compileRuleSet(rules({ retakePolicy: "latest" })), "solo", { solo: [graded(70, { attemptId: "first" }), graded(40, { attemptId: "retake" })] });
    expect([latest.final, latest.components[0].attemptId]).toEqual([40, "retake"]);
  });
  it("a deleted attempt is never read", () => {
    expect(subjectResult(C, "solo", { solo: [graded(90, { deleted: true }), graded(60)] }).final).toBe(60);
    expect(subjectResult(C, "solo", { solo: [graded(90, { deleted: true })] }).state).toBe("incomplete");
  });
  it("not taken, absent, blocked (חסם) and suspected (חשד) are MISSING, with the reason and a flag — never a zero", () => {
    const at = (status: Attempt["status"]) => subjectResult(C, "solo", { solo: [{ attemptId: "x", status }] });
    for (const status of ["not_taken", "absent", "blocked", "suspected"] as const) {
      const r = at(status);
      expect([status, r.state, r.final, r.weightedSoFarMicro, r.components[0].missingReason]).toEqual([status, "incomplete", null, 0, status]);
    }
    expect(at("blocked").components[0].flags).toEqual(["blocked"]);
    expect(at("suspected").components[0].flags).toEqual(["suspected"]);
    // An earlier counted grade still counts beside a suspected retake, and the flag stays visible.
    const kept = subjectResult(C, "solo", { solo: [graded(66), { attemptId: "s", status: "suspected" }] });
    expect([kept.final, kept.components[0].flags]).toEqual([66, ["suspected"]]);
  });
  it("an appealed grade counts, flagged", () => {
    const r = subjectResult(C, "solo", { solo: [{ attemptId: "x", status: "appeal", exam: 58 }] });
    expect([r.final, r.components[0].flags]).toEqual([58, ["appeal"]]);
  });
  it("an exemption is NOT decided by the engine: the subject needs a decision, with no final", () => {
    const r = subjectResult(C, "triple", { ...one({ a: 80, b: 80 }), c: [{ attemptId: "x", status: "exempt" }] });
    expect([r.state, r.final, r.passed]).toEqual(["needsDecision", null, null]);
    expect(requiredGrade(C, "triple", { c: [{ attemptId: "x", status: "exempt" }] })).toEqual({ kind: "needsDecision" });
  });
  it("a record the engine cannot read with certainty is INVALID — never a grade, never ignored", () => {
    const bad: unknown[] = [
      [{ attemptId: "x", status: "graded", exam: 101 }], [{ attemptId: "x", status: "graded", exam: -1 }], [{ attemptId: "x", status: "graded", exam: 55.5 }],
      [{ attemptId: "x", status: "graded", exam: "55" }], [{ attemptId: "x", status: "graded" }], [{ attemptId: "x", status: "blocked", exam: 70 }],
      [{ attemptId: "x", status: "passed", exam: 70 }], [{ status: "graded", exam: 70 }], [null], "70", { attemptId: "x", status: "graded", exam: 70 },
      [{ attemptId: "x", status: "graded", exam: 70, magen: 80 }]   // a magen typed for a questionnaire that has no magen rule
    ];
    for (const value of bad) {
      const r = subjectResult(C, "solo", { solo: value } as unknown as StudentGrades);
      expect([JSON.stringify(value), r.state, r.final]).toEqual([JSON.stringify(value), "invalid", null]);
      expect(requiredGrade(C, "solo", { solo: value } as unknown as StudentGrades)).toEqual({ kind: "invalid" });
    }
    // One unreadable attempt beside a good one still invalidates the questionnaire: nothing is silently dropped.
    expect(subjectResult(C, "solo", { solo: [graded(80), { attemptId: "y", status: "graded", exam: 300 }] }).state).toBe("invalid");
  });
});

describe("BGR1 engine — the questionnaire grade with a magen (brief 5.1)", () => {
  it("both values present: (1 − m) × exam + m × magen, with the default ratio 70 / 30", () => {
    const r = subjectResult(C, "magen", { withMagen: [graded(60, { magen: 90 })] });
    expect([r.weightedSoFarMicro, r.final]).toEqual([69_000_000, 69]);   // 42 + 27
    // 70 % × 83 + 30 % × 90 = 85.1 → 85 ; 70 % × 55 + 30 % × 54 = 54.7 → 55
    expect(subjectResult(C, "magen", { withMagen: [graded(83, { magen: 90 })] }).final).toBe(85);
    expect(subjectResult(C, "magen", { withMagen: [graded(55, { magen: 54 })] }).final).toBe(55);
  });
  it("only the exam: the entered value; only the magen: the exam is still missing (never a grade)", () => {
    expect(subjectResult(C, "magen", { withMagen: [graded(61)] }).final).toBe(61);
    const pending = subjectResult(C, "magen", { withMagen: [{ attemptId: "x", status: "not_taken", magen: 90 }] });
    expect([pending.state, pending.final, pending.components[0].pendingMagen]).toEqual(["incomplete", null, { magen: 90, ratioPermille: 300 }]);
  });
  it("the ratio is a setting per questionnaire and per session", () => {
    const c = compileRuleSet(rules({ questionnaires: rules().questionnaires.map(x => (x.key === "withMagen" ? { ...x, magen: { ratioPermille: 500, bySession: { "2027-summer": 200 } } } : x)) }));
    expect(subjectResult(c, "magen", { withMagen: [graded(60, { magen: 90 })] }).final).toBe(75);                              // 50 / 50
    expect(subjectResult(c, "magen", { withMagen: [graded(60, { magen: 90, sessionId: "2027-summer" })] }).final).toBe(66);   // 80 / 20
    expect(subjectResult(c, "magen", { withMagen: [graded(60, { magen: 90, sessionId: "2026-winter" })] }).final).toBe(75);
  });
  it("questionnaireRounding «halfUp» rounds the questionnaire grade before it is weighed; «none» keeps it exact", () => {
    const twoParts = (rounding: "none" | "halfUp") => compileRuleSet(rules({
      questionnaireRounding: rounding,
      subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ questionnaire: "withMagen", weightPermille: 500 }, { questionnaire: "solo", weightPermille: 500 }] }], tracks: []
    }));
    const g: StudentGrades = { withMagen: [graded(55, { magen: 54 })], solo: [graded(54)] };   // 54.7 and 54
    expect(subjectResult(twoParts("none"), "s", g).weightedSoFarMicro).toBe(54_350_000);        // → 54
    expect(subjectResult(twoParts("none"), "s", g).final).toBe(54);
    expect(subjectResult(twoParts("halfUp"), "s", g).weightedSoFarMicro).toBe(54_500_000);      // 55 and 54 → 54.5 → 55
    expect(subjectResult(twoParts("halfUp"), "s", g).final).toBe(55);
  });
});

describe("BGR1 engine — the minimum required grade (brief 5.3)", () => {
  it("the brief's worked example: the required external grade is 42", () => {
    expect(requiredGrade(C, "ict", one({ alt: 85 }))).toEqual({ kind: "required", grade: 42, unknowns: [{ questionnaire: "ext", variable: "grade" }] });
  });
  it("guaranteed, impossible and complete", () => {
    expect(requiredGrade(C, "triple", one({ a: 100, b: 100 }))).toEqual({ kind: "guaranteed", unknowns: [{ questionnaire: "c", variable: "grade" }] });   // 70 already
    expect(requiredGrade(C, "triple", one({ a: 20, b: 20 }))).toEqual({ kind: "impossible", bestFinal: 44, unknowns: [{ questionnaire: "c", variable: "grade" }] });   // 14 + 30
    expect(requiredGrade(C, "ict", one({ ext: 42, alt: 85 }))).toEqual({ kind: "complete", final: 55, reached: true, hypothetical: false });
    expect(requiredGrade(C, "ict", one({ ext: 41, alt: 85 }))).toEqual({ kind: "complete", final: 54, reached: false, hypothetical: false });
  });
  it("several remaining: the smallest EQUAL grade; «what if» fixes some and solves for the rest", () => {
    // triple with a = 40: 14 + 0.65x ≥ 54.5 → x ≥ 62.3 → 63 (0.65×63 = 40.95 → 54.95 → 55)
    expect(requiredGrade(C, "triple", one({ a: 40 }))).toMatchObject({ kind: "required", grade: 63 });
    // fix b = 100: 14 + 35 + 0.3x ≥ 54.5 → x ≥ 18.34 → 19
    expect(requiredGrade(C, "triple", one({ a: 40 }), { fixed: { questionnaires: { b: 100 } } })).toEqual({ kind: "required", grade: 19, unknowns: [{ questionnaire: "c", variable: "grade" }] });
    const preview = whatIf(C, "triple", one({ a: 40 }), { questionnaires: { b: 100, c: 19 } });
    expect([preview.state, preview.final, preview.hypothetical]).toEqual(["final", 55, true]);
    // An assumed grade never replaces a recorded one: 14 + 3.5 + 3 = 20.5 → 21, whatever is assumed.
    expect(whatIf(C, "triple", one({ a: 40, b: 10, c: 10 }), { questionnaires: { b: 100, c: 100 } })).toMatchObject({ final: 21, hypothetical: false });
  });
  it("a target other than the pass mark; a bad target is refused", () => {
    expect(requiredGrade(C, "ict", one({ alt: 85 }), { target: 80 })).toMatchObject({ kind: "required", grade: 78 });   // 0.7x + 25.5 ≥ 79.5 → 77.2 → 78
    expect(() => requiredGrade(C, "ict", {}, { target: 101 })).toThrow(RangeError);
    expect(() => requiredGrade(C, "ict", {}, { target: 54.5 })).toThrow(RangeError);
  });
  it("with the magen recorded, the unknown is the EXAM grade", () => {
    // 0.7x + 0.3×40 ≥ 54.5 → x ≥ 60.71 → 61
    expect(requiredGrade(C, "magen", { withMagen: [{ attemptId: "x", status: "not_taken", magen: 40 }] })).toEqual({ kind: "required", grade: 61, unknowns: [{ questionnaire: "withMagen", variable: "exam" }] });
  });
  it("a subject built on another solves through it", () => {
    const r = requiredGrade(C, "builtOn", one({ a: 60, b: 60, x1: 70, x2: 71 }));
    expect(r.kind === "required" || r.kind === "guaranteed" ? r.unknowns : null).toEqual([{ questionnaire: "c", variable: "grade" }]);
    expect(requiredGrade(C, "builtOn", one({ x1: 70, x2: 71 }), { fixed: { subjects: { triple: 59 } } })).toEqual({ kind: "complete", final: 64, reached: true, hypothetical: true });
  });
  it("ALWAYS agrees with the final-grade function: x is the smallest grade that reaches the target (exhaustive over a grid)", () => {
    let checked = 0;
    for (const subjectId of ["ict", "triple", "civics"]) {
      const keys = C.subject.get(subjectId)!.components.map(part => ("questionnaire" in part ? part.questionnaire : ""));
      for (let done = 0; done <= 100; done += 7) for (const target of [0, 40, 55, 56, 90, 100]) for (let known = 0; known < keys.length; known++) {
        const g = one(Object.fromEntries(keys.slice(0, known).map(k => [k, done])));
        const rest = keys.slice(known);
        const finalWith = (x: number) => subjectResult(C, subjectId, g, { questionnaires: Object.fromEntries(rest.map(k => [k, x])) }).final!;
        const r = requiredGrade(C, subjectId, g, { target });
        if (r.kind === "required") { expect(finalWith(r.grade)).toBeGreaterThanOrEqual(target); expect(finalWith(r.grade - 1)).toBeLessThan(target); expect(r.grade).toBeGreaterThan(0); }
        else if (r.kind === "guaranteed") expect(finalWith(0)).toBeGreaterThanOrEqual(target);
        else if (r.kind === "impossible") { expect(finalWith(100)).toBeLessThan(target); expect(r.bestFinal).toBe(finalWith(100)); }
        else throw new Error("unexpected " + r.kind);
        checked++;
      }
    }
    expect(checked).toBe(15 * 6 * (2 + 3 + 4));
  });
  it("the final grade never falls when a component's grade rises (monotone)", () => {
    for (let other = 0; other <= 100; other += 9) {
      let last = -1;
      for (let x = 0; x <= 100; x++) {
        const f = subjectResult(C, "civics", one({ p1: other, p2: x, p3: 100 - other, p4: other })).final!;
        expect(f).toBeGreaterThanOrEqual(last);
        last = f;
      }
    }
  });
});

describe("BGR1 engine — rules are data (brief 5.5)", () => {
  it("a later rule set never changes the result computed with an earlier one", () => {
    const g = one({ a: 40, b: 80, c: 80 });
    const before = subjectResult(C, "triple", g);
    const later = compileRuleSet(rules({ ruleSetId: "later", passMark: 60, subjects: rules().subjects.map(s => (s.subjectId === "triple" ? { ...s, components: [{ questionnaire: "b", weightPermille: 700 }, { questionnaire: "c", weightPermille: 300 }] } : s)) }));
    expect(subjectResult(later, "triple", g).final).toBe(80);
    expect(subjectResult(C, "triple", g)).toEqual(before);
    expect(before.final).toBe(66);
  });
  it("a rule set that is not well formed cannot be compiled: nothing is computed from it", () => {
    const broken: [string, unknown][] = [
      ["WEIGHTS_SUM", rules({ subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ questionnaire: "a", weightPermille: 350 }, { questionnaire: "b", weightPermille: 300 }] }], tracks: [] })],
      ["UNKNOWN_QUESTIONNAIRE", rules({ subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ questionnaire: "ghost", weightPermille: 1000 }] }], tracks: [] })],
      ["WEIGHT", rules({ subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ questionnaire: "a", weightPermille: 0.35 }] }], tracks: [] })],
      ["DUPLICATE", rules({ questionnaires: [quest("a"), quest("a")], subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ questionnaire: "a", weightPermille: 1000 }] }], tracks: [] })],
      ["SUBJECT_CYCLE", rules({ subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ fromSubject: "t", weightPermille: 1000 }] }, { subjectId: "t", labels: he("t"), units: 2, components: [{ fromSubject: "s", weightPermille: 1000 }] }], tracks: [] })],
      ["UNKNOWN_SUBJECT", rules({ subjects: [{ subjectId: "s", labels: he("s"), units: 2, components: [{ fromSubject: "ghost", weightPermille: 1000 }] }], tracks: [] })],
      ["PASS_MARK", rules({ passMark: 55.5 })], ["ROUNDING", rules({ rounding: "floor" as never })], ["RETAKE_POLICY", rules({ retakePolicy: "lowest" as never })],
      ["EXEMPT_POLICY", rules({ exemptPolicy: "zero" as never })], ["MAGEN_RATIO", rules({ defaultMagenRatioPermille: 1001 })], ["SCHEMA_VERSION", { ...rules(), schemaVersion: 2 }],
      ["SLOT_SUBJECTS", rules({ tracks: [{ trackId: "t", labels: he("t"), slots: [{ slotId: "x", labels: he("x"), anyOf: ["ghost"] }] }] })],
      ["UNITS", rules({ subjects: rules().subjects.map(s => (s.subjectId === "ict" ? { ...s, units: 0 } : s)) })],
      ["UNITS", rules({ subjects: rules().subjects.map(s => (s.subjectId === "ict" ? { ...s, units: 11 } : s)) })],
      ["UNITS", rules({ subjects: rules().subjects.map(s => (s.subjectId === "ict" ? { ...s, units: -1 } : s)) })],
      ["UNITS", rules({ subjects: rules().subjects.map(s => (s.subjectId === "ict" ? { ...s, units: 2.5 } : s)) })],
      ["RULESET_NOT_AN_OBJECT", null]
    ];
    for (const [code, input] of broken) {
      expect(validateRuleSet(input).filter(p => p.severity === "error").map(p => p.code), code).toContain(code);
      expect(() => compileRuleSet(input), code).toThrow(RuleSetError);
    }
    expect(validateRuleSet(rules()).filter(p => p.severity === "error")).toEqual([]);
  });
  it("the seed rule set compiles; only what the brief leaves open is «unconfirmed» (units), and nothing is invented", () => {
    const seed = compileRuleSet(SEED_RULE_SET);
    expect(validateRuleSet(SEED_RULE_SET).filter(p => p.severity === "error")).toEqual([]);
    expect(new Set(seed.unconfirmed.map(p => p.code))).toEqual(new Set(["UNITS_NOT_SET"]));
    const stated = SEED_RULE_SET.subjects.filter(s => s.units !== null).map(s => s.subjectId + ":" + s.units);
    // BGR11: the Ministry's booklet states the rest; only the three hours requirements (30 / 90 שע) carry no units.
    expect(stated).toEqual(["history:2", "civics:2", "heritage:1", "hebrew:3", "arabic3:3", "arabic5:5", "english3:3", "english4:4", "english5:5", "math3:3", "math4:4", "math5:5",
      "physics:5", "biology:5", "cs:3", "cs5:5", "cs.project:5", "ict:5", "ict.project:5", "management:5", "health:5", "health.project:5", "agriculture:5", "agriculture.thesis:5",
      "physicalEducation:1"]);   // owner request 2026-12-09/10: physical education is graded, a requirement, 1 unit
    expect(SEED_RULE_SET.subjects.filter(s => s.units === null).map(s => s.subjectId)).toEqual(["general.a", "general.b", "sciences.intro"]);
    expect([SEED_RULE_SET.passMark, SEED_RULE_SET.rounding, SEED_RULE_SET.retakePolicy, SEED_RULE_SET.defaultMagenRatioPermille, SEED_RULE_SET.eligibility.minUnits]).toEqual([55, "halfUp", "highest", 300, 21]);
    // BGR14.1 (owner, 2026-12-07): one ready track — a requirement per compulsory subject, and the major (a 5-unit subject);
    // BGR17 (owner, 2026-12-08): «מורשת ודת» is one of them.
    expect(SEED_RULE_SET.tracks.map(t => [t.trackId, t.slots.map(x => [x.slotId, x.anyOf])])).toEqual([["main", [
      ["history", ["history"]], ["civics", ["civics"]], ["heritage", ["heritage"]], ["hebrew", ["hebrew"]], ["english", ["english3", "english4", "english5"]],
      ["math", ["math3", "math4", "math5"]], ["arabic", ["arabic3", "arabic5"]], ["major", ["physics", "biology", "cs5", "ict", "management", "health", "agriculture"]],
      ["physicalEducation", ["physicalEducation"]]]]]);   // owner request 2026-12-09
    for (const id of SEED_RULE_SET.tracks[0].slots.find(x => x.slotId === "major")!.anyOf) expect(seed.subject.get(id)!.units).toBe(5);
    // BGR11: the magen ratios are the booklet's — 30 %, 50 % for the new mathematics and a final project — and nowhere else.
    const magen = Object.fromEntries(SEED_RULE_SET.questionnaires.filter(x => x.magen !== null).map(x => [x.key, x.magen!.ratioPermille]));
    expect(new Set(Object.values(magen))).toEqual(new Set([300, 400, 500]));
    expect(Object.keys(magen).filter(k => magen[k] === 400)).toEqual(["cs.ext5"]);   // BGR12: 899271, «משקל ציון שנתי» 40 %
    expect(Object.keys(magen).filter(k => magen[k] === 500).sort()).toEqual(["health.project", "math.35381", "math.35382", "math.35481", "math.35482", "math.35581", "math.35582"]);
    for (const k of ["history.alt", "civics.alt", "english.b", "english.d", "english.f", "cs.alt", "ict.alt", "math.35183"]) expect(magen[k]).toBeUndefined();   // an alternative assessment has none
    // BGR14: the school's corrected table — both projects are a defense («הגנה») 70 % and a magen 30 %.
    expect([magen["cs.project"], magen["ict.project"], magen["cs.ext"]]).toEqual([300, 300, 300]);
    // BGR11: each subject's main number is the booklet's («סמל ראשי»); a questionnaire keeps its old number and gains the one that
    // replaces it and the booklet's «או» alternatives, so a grade under either number is the same questionnaire.
    expect(Object.fromEntries(SEED_RULE_SET.subjects.filter(s => s.mainCode).map(s => [s.subjectId, s.mainCode]))).toEqual({
      history: "23250", civics: "34250", heritage: "47180", hebrew: "14380", arabic3: "20380", arabic5: "20580", english3: "16380", english4: "16480", english5: "16580",
      math3: "35380", math4: "35480", math5: "35580", physics: "36580", biology: "43580", cs: "899380", cs5: "899580", "cs.project": "883589", ict: "791580", "ict.project": "794589", management: "839580",
      health: "802580", "health.project": "806589", agriculture: "46580", "agriculture.thesis": "46590", physicalEducation: "041083" });
    const codesOf = (key: string) => SEED_RULE_SET.questionnaires.find(x => x.key === key)!.codes;
    expect([codesOf("math.35381"), codesOf("math.35581"), codesOf("cs.ext"), codesOf("cs.alt"), codesOf("english.oral4"), codesOf("civics.alt")]).toEqual([
      ["35381", "35371"], ["35581", "35571"], ["899371", "899381"], ["899373", "899283", "899372"], ["16486", "16485", "16487"], ["34273", "34262"]]);
    // and no questionnaire number belongs to two questionnaires.
    const codes = SEED_RULE_SET.questionnaires.flatMap(x => x.codes);
    expect(codes.length).toBe(new Set(codes).size);
    // BGR12 / BGR14: Computer Science at 3 units is 899371 70 % + 899373 30 %; at 5 units it is its OWN weighting of the same two and
    // 899271 — 30 % + 30 % + 40 % (the school's corrected table), never the 3-unit grade.
    expect(codesOf("cs.ext5")).toEqual(["899271"]);
    expect([codesOf("cs.project"), codesOf("ict.project")]).toEqual([["883589", "899589"], ["794589"]]);
    expect(seed.subject.get("cs")!.components).toEqual([{ questionnaire: "cs.ext", weightPermille: 700 }, { questionnaire: "cs.alt", weightPermille: 300 }]);
    expect(seed.subject.get("cs5")!.components).toEqual([{ questionnaire: "cs.ext", weightPermille: 300 }, { questionnaire: "cs.alt", weightPermille: 300 }, { questionnaire: "cs.ext5", weightPermille: 400 }]);
    // The owner's decision for History: 35 % + 35 % + 30 %.
    expect(seed.subject.get("history")!.components.map(part => part.weightPermille)).toEqual([350, 350, 300]);
  });
});

describe("BGR1 engine — the certificate status (brief 5.4)", () => {
  const plan = (patch: Partial<Parameters<typeof certificateStatus>[1]> = {}) => ({ trackId: "t", subjects: ["ict", "triple"], schoolItemsDone: ["pe"], ...patch });
  const all = one({ ext: 80, alt: 80, a: 70, b: 70, c: 70 });
  it("eligible: the track's requirements passed, enough units, a 5-unit subject, the school items done", () => {
    const r = certificateStatus(C, plan(), all);
    expect([r.status, r.reasons, r.units, r.fiveUnitSubjects]).toEqual(["eligible", [], { earned: 7, reachable: 7, min: 7 }, { earned: 1, reachable: 1, min: 1 }]);
  });
  it("missing: lists exactly what is missing", () => {
    const r = certificateStatus(C, plan({ schoolItemsDone: [] }), one({ ext: 80, alt: 80, a: 70, b: 70 }));
    expect(r.status).toBe("missing");
    expect(r.reasons).toEqual([{ kind: "slotOpen", slotId: "core", subjectId: "triple" }, { kind: "unitsShort", earned: 5, reachable: 7, min: 7 }, { kind: "schoolItemMissing", itemId: "pe" }]);
    expect(certificateStatus(C, plan({ trackId: null }), all).reasons).toEqual([{ kind: "trackNotChosen" }]);
    expect(certificateStatus(C, plan({ subjects: ["ict"] }), all).reasons.map(x => x.kind)).toEqual(["slotNotChosen", "unitsShort"]);
  });
  it("at risk: a needed component is blocked or suspected, or needs a grade at or above the rule set's threshold", () => {
    const flagged = certificateStatus(C, plan(), { ...one({ ext: 80, alt: 80, a: 70, b: 70 }), c: [{ attemptId: "x", status: "suspected" }] });
    expect([flagged.status, flagged.risks]).toEqual(["at_risk", [{ subjectId: "triple", kind: "flagged" }]]);
    const strict = compileRuleSet(rules({ eligibility: { ...rules().eligibility, atRiskRequiredGrade: 60 } }));
    const high = certificateStatus(strict, plan(), one({ ext: 80, alt: 80, a: 40 }));   // triple needs 63 in each remaining part
    expect([high.status, high.risks]).toEqual(["at_risk", [{ subjectId: "triple", kind: "highRequiredGrade" }]]);
    expect(certificateStatus(C, plan(), one({ ext: 80, alt: 80, a: 40 })).status).toBe("missing");   // no threshold in the rule set
  });
  it("impossible: a requirement cannot be passed with the grades on record", () => {
    const failed = certificateStatus(C, plan(), one({ ext: 30, alt: 30, a: 70, b: 70, c: 70 }));
    expect([failed.status, failed.reasons[0]]).toEqual(["impossible", { kind: "slotUnreachable", slotId: "major", subjectIds: ["ict"] }]);
    expect(certificateStatus(C, plan(), one({ ext: 80, alt: 80, a: 20, b: 20 })).status).toBe("impossible");   // triple: at most 44
  });
  it("needs a decision: an exemption, an unreadable record, an unknown subject or units the rule set does not state", () => {
    const of = (p: ReturnType<typeof plan>, g: StudentGrades) => { const r = certificateStatus(C, p, g); return [r.status, r.reasons.find(x => !["unitsShort", "fiveUnitShort"].includes(x.kind))?.kind]; };
    expect(of(plan(), { ...all, c: [{ attemptId: "x", status: "exempt" }] })).toEqual(["needs_decision", "subjectNeedsDecision"]);
    expect(of(plan(), { ...all, c: "70" } as unknown as StudentGrades)).toEqual(["needs_decision", "subjectInvalid"]);
    expect(of(plan({ subjects: ["ict", "triple", "ghost"] }), all)).toEqual(["needs_decision", "subjectUnknown"]);
    expect(of(plan({ subjects: ["ict", "triple", "solo"] }), { ...all, solo: [graded(90)] })).toEqual(["needs_decision", "unitsUnknown"]);
    expect(of(plan({ trackId: "ghost" }), all)).toEqual(["needs_decision", "trackUnknown"]);
  });
  it("units are counted once per requirement: two subjects of one slot count at the best passed level", () => {
    const r = certificateStatus(C, plan({ subjects: ["ict", "triple", "builtOn"] }), { ...all, ...one({ x1: 70, x2: 70 }) });
    expect([r.status, r.units.earned, r.fiveUnitSubjects.earned]).toEqual(["eligible", 10, 2]);   // ict 5 + max(triple 2, builtOn 5)
  });
  it("the teacher's manual estimate: read as written, and a disagreement only raises a flag", () => {
    expect(["זכאי", " יש  סיכוי ", "סיכוי קלוש", "ربما", "", 5].map(parseManualEstimate)).toEqual(["eligible", "chance", "slim", null, null, null]);
    expect([estimateDisagrees("eligible", "impossible"), estimateDisagrees("eligible", "missing"), estimateDisagrees("slim", "eligible"), estimateDisagrees("chance", "at_risk")]).toEqual([true, false, true, false]);
    expect([estimateDisagrees(null, "impossible"), estimateDisagrees("slim", "needs_decision")]).toEqual([false, false]);
  });
  it("a malformed plan is refused", () => {
    expect(() => certificateStatus(C, { trackId: "t" } as never, all)).toThrow(RangeError);
  });
});

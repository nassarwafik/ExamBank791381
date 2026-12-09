// Owner request 2026-12-09 — physical education (questionnaire 041083) is GRADED like any subject and is a requirement of the seed's
// ready track; it adds no units (units 0, now valid — 1..10 stays the rule for any other value). Social involvement stays a
// «حصل / لم يحصل» school item.
import { describe, it, expect } from "vitest";
import { SEED_RULE_SET } from "../seedRuleSet";
import { certificateStatus, compileRuleSet, validateRuleSet, type StudentGrades } from "./index";

const C = compileRuleSet(SEED_RULE_SET);
const graded = (exam: number): StudentGrades[string] => [{ attemptId: "a1", status: "graded", exam, magen: null, sessionId: null }];
const status = (subjects: string[], grades: StudentGrades) => certificateStatus(C, { trackId: "main", subjects, schoolItemsDone: ["socialInvolvement"] }, grades);

describe("physical education in the seed", () => {
  it("is a subject of its own, number 041083, 0 units, a requirement of the ready track; it is no longer a school item", () => {
    const pe = C.subject.get("physicalEducation")!;
    expect(pe.units).toBe(0);
    expect(pe.mainCode).toBe("041083");
    expect(C.questionnaire.get("pe.school")?.codes).toEqual(["041083"]);
    expect(C.track.get("main")!.slots.find(s => s.slotId === "physicalEducation")?.anyOf).toEqual(["physicalEducation"]);
    expect(C.rules.eligibility.schoolItems.map(i => i.itemId)).toEqual(["socialInvolvement"]);
    expect(validateRuleSet(SEED_RULE_SET).filter(p => p.severity === "error")).toEqual([]);
  });

  it("not chosen → the requirement is missing; passed → met, with no unit added; failed → the certificate is impossible", () => {
    const kinds = (r: ReturnType<typeof status>) => r.reasons.filter(x => "slotId" in x && x.slotId === "physicalEducation").map(x => x.kind);
    expect(kinds(status(["history"], {}))).toEqual(["slotNotChosen"]);
    const passed = status(["physicalEducation"], { "pe.school": graded(90) });
    expect(kinds(passed)).toEqual([]);
    expect(passed.units.earned).toBe(0);
    expect(passed.reasons.some(r => r.kind === "unitsUnknown")).toBe(false);              // 0 is stated, never «unknown»
    const failed = status(["physicalEducation"], { "pe.school": graded(40) });
    expect(kinds(failed)).toEqual(["slotUnreachable"]);
    expect(failed.status).toBe("impossible");
  });

  it("units 0 is valid; a negative, a fraction or more than 10 is still refused", () => {
    const withUnits = (units: number) => ({ ...SEED_RULE_SET, subjects: SEED_RULE_SET.subjects.map(s => (s.subjectId === "history" ? { ...s, units } : s)) });
    expect(validateRuleSet(withUnits(0)).filter(p => p.code === "UNITS")).toEqual([]);
    for (const bad of [-1, 0.5, 11]) expect(validateRuleSet(withUnits(bad)).map(p => p.code), String(bad)).toContain("UNITS");
  });
});

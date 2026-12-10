// Owner request 2026-12-09 — physical education (questionnaire 041083) is GRADED like any subject and is a requirement of the seed's
// ready track; owner decision 2026-12-10: it carries 1 unit. Social involvement stays a «حصل / لم يحصل» school item.
import { describe, it, expect } from "vitest";
import { SEED_RULE_SET } from "../seedRuleSet";
import { certificateStatus, compileRuleSet, validateRuleSet, type StudentGrades } from "./index";

const C = compileRuleSet(SEED_RULE_SET);
const graded = (exam: number): StudentGrades[string] => [{ attemptId: "a1", status: "graded", exam, magen: null, sessionId: null }];
const status = (subjects: string[], grades: StudentGrades) => certificateStatus(C, { trackId: "main", subjects, schoolItemsDone: ["socialInvolvement"] }, grades);

describe("physical education in the seed", () => {
  it("is a subject of its own, number 041083, 1 unit, a requirement of the ready track; it is no longer a school item", () => {
    const pe = C.subject.get("physicalEducation")!;
    expect(pe.units).toBe(1);
    expect(pe.mainCode).toBe("041083");
    expect(C.questionnaire.get("pe.school")?.codes).toEqual(["041083"]);
    expect(C.track.get("main")!.slots.find(s => s.slotId === "physicalEducation")?.anyOf).toEqual(["physicalEducation"]);
    expect(C.rules.eligibility.schoolItems.map(i => i.itemId)).toEqual(["socialInvolvement"]);
    expect(validateRuleSet(SEED_RULE_SET).filter(p => p.severity === "error")).toEqual([]);
  });

  it("not chosen → the requirement is missing; passed → met, its 1 unit earned; failed → the certificate is impossible", () => {
    const kinds = (r: ReturnType<typeof status>) => r.reasons.filter(x => "slotId" in x && x.slotId === "physicalEducation").map(x => x.kind);
    expect(kinds(status(["history"], {}))).toEqual(["slotNotChosen"]);
    const passed = status(["physicalEducation"], { "pe.school": graded(90) });
    expect(kinds(passed)).toEqual([]);
    expect(passed.units.earned).toBe(1);
    const failed = status(["physicalEducation"], { "pe.school": graded(40) });
    expect(kinds(failed)).toEqual(["slotUnreachable"]);
    expect([failed.status, failed.units.earned]).toEqual(["impossible", 0]);
  });
});

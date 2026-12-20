import { describe, expect, it } from "vitest";
import type { ExamDraft } from "./App";
import { buildQualityIssues } from "./examDraftQualityChecks";

const choice = { text: "اختر الإجابة", marks: 5, presentationType: "multipleChoice", options: ["أ", "ب"], answer: { correctOptionIndex: 0 } };
function check(questions: unknown[], totalMarks = 5, totalQuestions = questions.length) {
  const draft = { questions, totalMarks, plan: { totalQuestions } } as unknown as ExamDraft;
  const before = JSON.stringify(draft);
  const issues = buildQualityIssues(draft);
  expect(JSON.stringify(draft)).toBe(before);
  return issues;
}

describe("exam quality before auto-fix", () => {
  it("accepts option zero and flags an index beyond the choices", () => {
    expect(check([choice])).toEqual([]);
    const issues = check([{ ...choice, answer: { correctOptionIndex: 2 } }]);
    expect(issues.map(i => [i.code, i.autoFixable])).toEqual([["MISSING_ANSWER", true]]);
  });

  it("keeps summary and question issues in order with stable identities", () => {
    const q = { ...choice, bankQuestionId: "b1", familyKey: "f1" };
    const issues = check([q, { ...q, examQuestionId: "second" }], 12, 3);
    expect(issues.map(i => i.code)).toEqual(["MARKS_TOTAL_MISMATCH", "QUESTION_COUNT_MISMATCH", "DUPLICATE_BANK_QUESTION", "DUPLICATE_FAMILY"]);
    expect(issues.map(i => i.id)).toEqual(["quality-1", "quality-2", "quality-3", "quality-4"]);
    expect(issues[2].questionId).toBe("second");
    expect(issues[2].questionNumber).toBe(2);
    expect(issues.every(i => !i.autoFixable)).toBe(true);
  });

  it("counts table data rows without the Markdown separator", () => {
    const q = { text: "| س | ص |\n|---|---|\n| أ | ب |", marks: 5, answer: { value: true } };
    expect(check([q]).map(i => i.code)).toEqual(["MISSING_FIELDS"]);
    expect(check([{ ...q, fields: [{ kind: "boolean" }] }])).toEqual([]);
    expect(check([{ ...q, fields: [{ kind: "select" }] }]).map(i => i.code)).toEqual(["TABLE_MISSING_OPTIONS"]);
  });
});

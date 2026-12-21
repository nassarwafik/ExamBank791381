// @vitest-environment happy-dom
// Review fix 4 (#963, RF4-963-1), follow-up of the independent re-review — the teacher's read-only text view against the student card
// for the question SOURCES the teacher actually looks at: the Exam Builder (every builder type, as newQuestion makes it), the question
// import (every type the import offers, through the real ImportQuestionsPanel and the real toExamQuestion), and a rich stem. For each, what the
// teacher is told must match what StudentQuestionCard really draws from the same question. All data is synthetic.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import QuestionTextBlock from "./QuestionTextBlock";
import StudentQuestionCard from "./StudentQuestionCard";
import ImportQuestionsPanel, { toExamQuestion, type ImportedQuestion } from "./ImportQuestionsPanel";
import { createEmptyImportSession } from "./importSession";
import { newQuestion } from "./examBuilderState";
import { BUILDER_QUESTION_TYPES } from "./examTypes";
import { studentTableVisibility, studentViewFactsOf } from "./questionTextVisibility";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const TEXT = "اقرأ الجدول\n| جهاز | منفذ |\n| R77 | G0/1 |";
const NOTES = {
  hidden: "لا يرى الطالب هذا الجدول: نوع هذا السؤال لا يعرض الجدول المكتوب في نصه",
  fields: "لا يرى الطالب هذا الجدول: يتحوّل إلى حقول إجابة عند إضافة السؤال",
};
// Does the student card draw the TEXT table (its row R77) for this question?
function studentDraws(q: Record<string, unknown>): boolean {
  const { container } = render(<StudentQuestionCard q={{ examQuestionId: "q1", marks: 1, ...q } as never} index={0} id="q1" answer={undefined}
    onChoice={() => {}} onSeq={() => {}} onTable={() => {}} onText={() => {}} onField={() => {}} />);
  const drawn = [...container.querySelectorAll("table")].some(t => t.textContent?.includes("R77"));
  cleanup();
  return drawn;
}
function teacherNote(text: string, facts: Parameters<typeof studentTableVisibility>[0]) {
  const { container } = render(<QuestionTextBlock text={text} question={facts} />);
  const notes = [...container.querySelectorAll('[role="note"] strong')].map(s => s.textContent);
  const rowShown = container.textContent?.includes("R77") === true;
  cleanup();
  return { notes, rowShown };
}

describe("Exam Builder — every builder type, as the builder creates it", () => {
  it.each([...BUILDER_QUESTION_TYPES])("%s", type => {
    const q = newQuestion(type as never, { text: TEXT }) as unknown as Record<string, unknown>;
    const visibility = studentTableVisibility(studentViewFactsOf(q));
    expect(visibility).not.toBe("unknown");              // the builder holds the whole question: never a guess
    expect(visibility === "shown").toBe(studentDraws(q));
    const { notes, rowShown } = teacherNote(TEXT, studentViewFactsOf(q));
    expect(rowShown).toBe(true);
    expect(notes).toEqual(visibility === "shown" ? [] : [NOTES.hidden]);
  });
});

describe("rich stem — the card draws the text table below a rich stem too; the teacher's answer is the same", () => {
  const rich = { v: 1, blocks: [{ type: "paragraph", runs: [{ text: "نص منسّق" }] }] };
  it.each([["shortAnswer", true], ["open", true], ["cliFill", false], ["multiTrueFalse", false]] as const)("%s with a rich stem", (type, draws) => {
    const q = { presentationType: type, text: TEXT, richContent: rich };
    expect(studentDraws(q)).toBe(draws);
    expect(studentTableVisibility(studentViewFactsOf(q))).toBe(draws ? "shown" : "hidden");
  });
});

describe("question import — the real panel's note against the student card on the real toExamQuestion", () => {
  const imported = (id: string, presentationType: ImportedQuestion["presentationType"]): ImportedQuestion => ({
    importedQuestionId: id, importJobId: "job", sourceFileName: "ملف-" + id + ".pdf", pageNumbers: [], questionNumberGuess: "", topic: null,
    difficulty: null, presentationType, confidence: 1, text: TEXT, options: [], hasVisibleAnswer: false, answerText: "", requiresManualReview: false,
    images: [], section: null, sectionConfidence: 0, wordBankInput: "أ, ب"
  });
  // Every type the import offers (ImportedQuestion["presentationType"]), and none.
  const TYPES: Array<ImportedQuestion["presentationType"]> = [null, "open", "multipleChoice", "fillBlank", "wordBank", "matching", "ordering"];
  it("each imported question's note says whether the student will see the text table", async () => {
    const pool = TYPES.map((t, i) => imported("q" + i, t));
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, topics: [], duplicates: {} }) } as Response)) as unknown as typeof fetch;
    const { container } = render(<ImportQuestionsPanel token="t" topicsCatalog={[]} hasOpenDraft={false} currentExamQuestionCount={0}
      session={{ ...createEmptyImportSession(), pool }} onSessionChange={() => {}} onBuildNewExam={() => {}} onAppendToExam={() => {}} />);
    await screen.findAllByText("ملف-q0.pdf");
    const items = [...container.querySelectorAll(".import-question-item")];
    expect(items).toHaveLength(TYPES.length);
    const seen = items.map(item => [...item.querySelectorAll('[role="note"] strong')].map(s => s.textContent));
    cleanup();
    TYPES.forEach((type, i) => {
      const draws = studentDraws(toExamQuestion(pool[i], i, 1) as unknown as Record<string, unknown>);
      const expected = draws ? [] : ["wordBank", "matching", "ordering"].includes(String(type)) ? [NOTES.fields] : [NOTES.hidden];
      expect(seen[i], String(type)).toEqual(expected);
    });
    // Exactly the three import types that turn the table into fields carry a note; the others draw the text table for the student.
    expect(seen.filter(n => n.length).length).toBe(3);
  });
});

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

// RF5-963-1, RF6-963-1, RF6-963-2 — the conversion keeps promptText(text) as the question's text; indented rows, or a table on the first
// line, stay in it in whole or in part. The preview must decide on THAT text, by complete rows (a line that starts AND ends with "|", as
// parseTable reads rows — never a bare "|": a Cisco filter or a logical OR is not a row): the "fields" note with the original table when
// no row stays; else the kept text itself, a warning, and the lines the student loses in a note of their own. Each layout's outcome is
// fixed by hand, then checked against the real student card on the real toExamQuestion, LF and CRLF, for the three converting types.
describe("RF5-963-1 / RF6-963 — the import preview decides on the text the conversion keeps", () => {
  const WARNING = "تنبيه: يبقى الجدول أو جزء منه في نص السؤال بعد تحويله إلى حقول، فيراه الطالب كما يظهر هنا إضافةً إلى حقول الإجابة.";
  const DROPPED = "لا يصل هذا إلى الطالب: يُحذف من نص السؤال عند تحويل الجدول إلى حقول";
  const H = "| جهاز | منفذ |", R = "| R77 | G0/1 |";
  // keeps: a complete row stays in the student's text; dropped: the lines the student loses (none when absent)
  const LAYOUTS: Array<{ name: string; lines: string[]; keeps: boolean; dropped?: string[] }> = [
    { name: "plain", lines: ["اقرأ الجدول", H, R], keeps: false },
    { name: "spaces", lines: ["اقرأ الجدول", "  " + H, "  " + R], keeps: true },
    { name: "tab", lines: ["اقرأ الجدول", "\t" + H, "\t" + R], keeps: true },
    { name: "non-breaking spaces", lines: ["اقرأ الجدول", "\u00a0\u00a0" + H, "\u00a0\u00a0" + R], keeps: true },
    { name: "mixed: indented header (a lone kept header), plain row", lines: ["اقرأ الجدول", "  " + H, R], keeps: true },
    { name: "mixed: plain header, indented row", lines: ["اقرأ الجدول", H, "  " + R], keeps: false },
    { name: "a plain row after indented rows", lines: ["اقرأ الجدول", "  " + H, "  " + R, "| R78 | G0/2 |"], keeps: true },
    { name: "table on the first line", lines: [H, R, "اكتب المنفذ"], keeps: true, dropped: ["اكتب المنفذ"] },
    { name: "RF6-963-1: indented rows, a plain row, a filter and a question", lines: ["اقرأ الجدول", "  " + H, "  " + R, "| R78 | G0/2 |", "| include up", "ما المنافذ المعروضة؟"], keeps: true, dropped: ["| include up", "ما المنافذ المعروضة؟"] },
    { name: "RF6-963-2: an indented Cisco filter before the table", lines: ["show ip interface brief", "  | include up", H, R], keeps: false },
    { name: "RF6-963-2: an indented logical OR before the table", lines: ["if (vlan == 10", "  || vlan == 20)", H, R], keeps: false },
    { name: "RF6-963-2: a filter on the first line", lines: ["| include up", H, R], keeps: false },
  ];
  const cases = LAYOUTS.flatMap(layout => ["\n", "\r\n"].flatMap(eol =>
    (["wordBank", "matching", "ordering"] as const).map(type => ({ ...layout, eol, type, text: layout.lines.join(eol) }))));
  const isRow = (line: string) => { const row = line.trim(); return row.startsWith("|") && row.endsWith("|"); };
  const tableOf = (t: Element) => ({ headers: [...t.querySelectorAll("thead th")].map(c => c.textContent), firstColumn: [...t.querySelectorAll("tbody tr")].map(r => r.firstElementChild?.textContent) });
  it("the notes, the warning, the drawn text and the lost lines match the student card in every layout", async () => {
    const pool: ImportedQuestion[] = cases.map((c, i) => ({
      importedQuestionId: "r" + i, importJobId: "job", sourceFileName: "rf5-" + i + ".pdf", pageNumbers: [], questionNumberGuess: "", topic: null,
      difficulty: null, presentationType: c.type, confidence: 1, text: c.text, options: [], hasVisibleAnswer: false, answerText: "", requiresManualReview: false,
      images: [], section: null, sectionConfidence: 0, wordBankInput: "أ, ب"
    }));
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, topics: [], duplicates: {} }) } as Response)) as unknown as typeof fetch;
    const { container } = render(<ImportQuestionsPanel token="t" topicsCatalog={[]} hasOpenDraft={false} currentExamQuestionCount={0}
      session={{ ...createEmptyImportSession(), pool }} onSessionChange={() => {}} onBuildNewExam={() => {}} onAppendToExam={() => {}} />);
    await screen.findAllByText("rf5-0.pdf");
    const items = [...container.querySelectorAll(".import-question-item")];
    expect(items).toHaveLength(cases.length);
    const teacher = items.map(item => {
      const notes = [...item.querySelectorAll('[role="note"]')];
      for (const note of notes.filter(n => n.querySelector("strong")?.textContent === DROPPED)) {
        expect(note.querySelector("p")?.style.unicodeBidi).toBe("plaintext");
        expect((note as HTMLElement).style.whiteSpace).toBe("pre-wrap");
      }
      return {
        notes: notes.map(n => n.querySelector("strong")?.textContent),
        warned: [...item.querySelectorAll("p")].some(p => p.textContent === WARNING),
        // a table drawn as the student's (outside any note), the table inside the "fields" note, every paragraph's text
        table: [...item.querySelectorAll("table")].filter(t => !t.closest('[role="note"]')).map(tableOf),
        noteTable: notes.flatMap(n => [...n.querySelectorAll("table")]).map(tableOf),
        paragraphs: [...item.querySelectorAll("p")].map(p => p.textContent),
        dropped: notes.filter(n => n.querySelector("strong")?.textContent === DROPPED).map(n => n.querySelector("p")?.textContent),
      };
    });
    cleanup();
    cases.forEach((c, i) => {
      const label = c.name + " / " + JSON.stringify(c.eol) + " / " + c.type;
      const q = toExamQuestion(pool[i], i, 1) as unknown as Record<string, unknown>;
      expect((q.fields as unknown[]).length, label).toBeGreaterThan(0); // the conversion happened in every case
      const { container: card } = render(<StudentQuestionCard q={{ examQuestionId: "q1", marks: 1, ...q } as never} index={0} id="q1" answer={undefined}
        onChoice={() => {}} onSeq={() => {}} onTable={() => {}} onText={() => {}} onField={() => {}} />);
      const cardText = card.querySelector(".iex-qtext")?.textContent ?? "";
      const cardTable = [...card.querySelectorAll(".iex-table-wrap table")].map(tableOf);
      cleanup();
      // the student sees a row when the card draws a table or prints a complete row line — a bare "|" (a filter, an OR) is not a row
      expect(cardTable.length > 0 || cardText.split(/\r?\n/).some(isRow), label).toBe(c.keeps);
      // the teacher's visible paragraph is exactly the student's prompt
      expect(teacher[i].paragraphs, label).toContain(cardText);
      if (c.keeps) {
        expect(teacher[i].warned, label).toBe(true);
        expect(teacher[i].table, label).toEqual(cardTable); // the same table the card draws, or none
        expect(teacher[i].notes, label).toEqual(c.dropped ? [DROPPED] : []);
        if (c.dropped) {
          expect(teacher[i].dropped, label).toEqual([c.dropped.join(c.eol)]); // shown once, in its own note
          for (const line of c.dropped) expect(cardText, label).not.toContain(line); // and the student never gets it
        }
      } else {
        expect(teacher[i].warned, label).toBe(false);
        expect(teacher[i].table, label).toEqual([]);
        expect(teacher[i].notes, label).toEqual([NOTES.fields]);
        expect(teacher[i].noteTable, label).toEqual([{ headers: ["جهاز", "منفذ"], firstColumn: ["R77"] }]); // the original table, in the note
        expect(cardTable, label).toEqual([]);
      }
    });
  });
});

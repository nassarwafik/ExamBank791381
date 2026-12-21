// @vitest-environment happy-dom
// Review fix 4 (#963, RF4-963-1) — the teacher's read-only text view must say what the STUDENT really sees of a table written in the
// question's text. Fail-first on a483cd4c: there QuestionTextBlock drew the table for every question, with no note, although the
// student card draws no text table for a field-type question (multiTrueFalse, cliFill, a tableFill with a structured grid), a
// registered renderer, or an unsupported stored identity. All data is synthetic.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import QuestionTextBlock from "./QuestionTextBlock";
import { studentTableVisibility, studentViewFactsOf, type StudentViewFacts } from "./questionTextVisibility";
import StudentQuestionCard, { isFieldType } from "./StudentQuestionCard";
import { resolveStudentRenderer, studentUnsupported } from "./questionTypes/studentRegistry";
import { QUESTION_TYPE_CATALOG } from "./questionTypeCatalog";

const TEXT = "اقرأ الجدول\n| جهاز | منفذ |\n| R77 | G0/1 |";
const HIDDEN = "لا يرى الطالب هذا الجدول: نوع هذا السؤال لا يعرض الجدول المكتوب في نصه";
const MAYBE = "قد لا يرى الطالب هذا الجدول: يتوقف عرضه على شكل سؤال إكمال الجدول";

type Stored = { presentationType?: string; type?: string; questionTypeVersion?: unknown; tableHeaders?: string[]; tableRows?: string[][]; fields?: unknown[]; options?: unknown[] };
// Each case: a stored question (as the exam holds it) and whether the student card draws the text table. A structured grid holds
// other values (X1) so the parity check below finds the TEXT table's row (R77) only where the card draws that table.
const CASES: Array<[string, Stored, boolean]> = [
  ["shortAnswer (legacy open)", { presentationType: "shortAnswer" }, true],
  ["open alias", { type: "open" }, true],
  ["typeless legacy question", {}, true],
  ["tableFill without a structured grid", { presentationType: "tableFill" }, true],
  ["multiTrueFalse", { presentationType: "multiTrueFalse", fields: [{ id: "f1", label: "أ" }] }, false],
  ["cliFill", { presentationType: "cliFill", fields: [{ id: "f1", label: "الأمر" }] }, false],
  ["tableFill with a structured grid", { presentationType: "tableFill", tableHeaders: ["عمود أ", "عمود ب"], tableRows: [["X1", ""]] }, false],
  ["tableFill with rows only", { presentationType: "tableFill", tableRows: [["X1", ""]] }, false],
  ["registered renderer (multipleSelect@1)", { presentationType: "multipleSelect", options: [{ text: "أ" }, { text: "ب" }] }, false],
  ["unsupported version of a legacy type", { presentationType: "shortAnswer", questionTypeVersion: 9 }, false],
  ["unknown type carrying a version", { presentationType: "removedPlugin", questionTypeVersion: 1 }, false],
  ["presentationType wins over type (cliFill shown as such)", { presentationType: "cliFill", type: "shortAnswer", fields: [{ id: "f1", label: "الأمر" }] }, false],
  ["presentationType wins over type (a short answer stored with type cliFill)", { presentationType: "shortAnswer", type: "cliFill" }, true],
];

afterEach(() => cleanup());

function teacher(facts: StudentViewFacts) {
  const { container } = render(<QuestionTextBlock text={TEXT} question={facts} />);
  const notes = [...container.querySelectorAll('[role="note"]')];
  return { container, notes, rowShown: container.textContent?.includes("R77") === true };
}

describe("RF4-963-1 — the teacher's text view says whether the student sees the text table", () => {
  it.each(CASES)("%s", (_name, stored, studentSeesTable) => {
    const { container, notes, rowShown } = teacher(studentViewFactsOf(stored));
    expect(rowShown).toBe(true); // the teacher always sees the rows
    expect(container.querySelector("p")?.textContent).toBe("اقرأ الجدول");
    if (studentSeesTable) {
      expect(notes).toHaveLength(0);
      expect(container.querySelector("table")?.closest('[role="note"]')).toBeNull();
    } else {
      expect(notes).toHaveLength(1);
      expect(notes[0].querySelector("strong")?.textContent).toBe(HIDDEN);
      expect(notes[0].querySelector("table")?.textContent).toContain("R77");
    }
  });

  it.each(CASES)("parity with the student card: %s", (_name, stored, studentSeesTable) => {
    const q = { examQuestionId: "q1", text: TEXT, marks: 1, ...stored };
    const student = render(<StudentQuestionCard q={q as never} index={0} id="q1" answer={undefined} onChoice={() => {}} onSeq={() => {}} onTable={() => {}} onText={() => {}} onField={() => {}} />);
    const drawn = !!student.container.querySelector("table") && student.container.textContent?.includes("R77") === true;
    expect(drawn).toBe(studentSeesTable);
    cleanup();
    expect(studentTableVisibility(studentViewFactsOf(stored))).toBe(drawn ? "shown" : "hidden");
  });

  it("a tableFill whose grid the view does not know (bank preview) says the student MAY not see it", () => {
    const { notes } = teacher({ type: "tableFill" });
    expect(notes).toHaveLength(1);
    expect(notes[0].querySelector("strong")?.textContent).toBe(MAYBE);
    expect(studentTableVisibility({ type: "tableFill" })).toBe("unknown");
    // Other types need no grid fact: their answer is certain without it.
    expect(studentTableVisibility({ type: "shortAnswer" })).toBe("shown");
    expect(studentTableVisibility({ type: "multiTrueFalse" })).toBe("hidden");
  });

  it("the review route's facts (type string, version when stored, grid flag) give the same answer", () => {
    expect(studentTableVisibility({ type: "cliFill", structuredTable: false })).toBe("hidden");
    expect(studentTableVisibility({ type: "tableFill", structuredTable: true })).toBe("hidden");
    expect(studentTableVisibility({ type: "tableFill", structuredTable: false })).toBe("shown");
    expect(studentTableVisibility({ type: "", structuredTable: false })).toBe("shown");
    expect(studentTableVisibility({ type: "openResponse", questionTypeVersion: null, structuredTable: false })).toBe("hidden");
  });

  it("text without a table carries no table note, whatever the type", () => {
    const { container } = render(<QuestionTextBlock text="اشرح الأمر show vlan" question={{ type: "multiTrueFalse", structuredTable: false }} />);
    expect(container.querySelectorAll('[role="note"]')).toHaveLength(0);
    expect(container.textContent).toBe("اشرح الأمر show vlan");
  });

  it("a hidden table keeps the continuation note apart and does not repeat the rows", () => {
    const text = "اقرأ الجدول\n| جهاز | منفذ |\n| R77 | G0/1 |\nثم أجب";
    const { container } = render(<QuestionTextBlock text={text} question={{ type: "cliFill", structuredTable: false }} />);
    const notes = [...container.querySelectorAll('[role="note"]')];
    expect(notes.map(n => n.querySelector("strong")?.textContent)).toEqual([HIDDEN, "لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه"]);
    expect(notes[1].querySelector("p")?.textContent).toBe("ثم أجب");
    expect(container.textContent?.match(/R77/g)).toHaveLength(1);
  });
});

describe("RF4-963-1 — the teacher's decision equals the student card's own functions for EVERY catalog type and version", () => {
  it("no legacy type has a registered student renderer (the catalog-only rule in QuestionTextBlock relies on it)", () => {
    for (const def of QUESTION_TYPE_CATALOG) {
      if (!def.legacy) continue;
      for (const v of [undefined, ...Array.from({ length: def.version + 1 }, (_, i) => i + 1)]) expect(resolveStudentRenderer(def.key, v), def.key + "@" + v).toBeUndefined();
    }
  });
  it("registered || unsupported || isFieldType ⇔ hidden, for every type × stored version × grid", () => {
    const keys = [...QUESTION_TYPE_CATALOG.map(d => d.key), "open", "mcq", "table", "cli", "multitf", "", "removedPlugin"];
    const versions = [undefined, null, 0, 1, 2, 3, 9, "1"];
    let checked = 0;
    for (const type of keys) for (const v of versions) for (const grid of [false, true]) {
      const q = { presentationType: type, questionTypeVersion: v, ...(grid ? { tableHeaders: ["أ"] } : {}) };
      const registered = resolveStudentRenderer(type, v);
      const cardSkips = !!registered || studentUnsupported(type, v) || isFieldType(q as never);
      expect(studentTableVisibility(studentViewFactsOf(q)), type + "@" + String(v) + (grid ? "+grid" : "")).toBe(cardSkips ? "hidden" : "shown");
      checked++;
    }
    expect(checked).toBeGreaterThan(300);
  });
});

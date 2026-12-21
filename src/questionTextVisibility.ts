// Review fix 4 (#963, RF4-963-1) — the decision behind the teacher's read-only text view (QuestionTextBlock.tsx): does the STUDENT card
// draw the table written in a question's text? A module of its own (not a component file); only the QuestionTextBlock chunk imports it
// at run time, so it stays inside that on-demand chunk and out of the initial bundle.
import { effectiveQuestionTypeVersion, questionTypeDefinition, resolveQuestionTypeKey } from "./questionTypeCatalog";

/** What the teacher's view knows about how the STUDENT card renders this question: the type exactly as the card reads it
 *  (`presentationType || type`), the stored type version, and whether the question carries a structured grid (tableHeaders /
 *  tableRows) — absent when the view was not given that fact (the bank availability preview). `becomesFields`: the question import
 *  turns this text table into answer fields when it adds the question (ImportQuestionsPanel.importTableBecomesFields), so the exam
 *  question's text no longer holds it. */
export type StudentViewFacts = { type: unknown; questionTypeVersion?: unknown; structuredTable?: boolean; becomesFields?: boolean };
/** The fields of a whole stored question that decide it (the Exam Builder draft, question import). */
export type StoredQuestionFacts = { presentationType?: unknown; type?: unknown; questionTypeVersion?: unknown; tableHeaders?: unknown; tableRows?: unknown };
/** QuestionTextBlock's props: the text and EXACTLY one of the facts (`question`) or the whole stored question (`stored`, whose facts this
 *  on-demand chunk derives itself, so a caller in the initial bundle — App.tsx — loads none of this decision). */
export type QuestionTextBlockProps = { text: string } & ({ question: StudentViewFacts; stored?: never } | { stored: StoredQuestionFacts; question?: never });
export function studentViewFactsOf(q: StoredQuestionFacts): StudentViewFacts {
  return { type: q.presentationType || q.type, questionTypeVersion: q.questionTypeVersion, structuredTable: !!(q.tableHeaders || q.tableRows) };
}

// Review fix 4 (RF4-963-1) — does the student card draw the table written in this question's text? The SAME decision as
// StudentQuestionCard: a registered renderer or an unsupported stored identity draws no legacy table, nor does a field-type question
// (multiTrueFalse, cliFill, tableFill with a structured grid) — only the remaining legacy path draws it. "unknown" only for a tableFill
// whose grid the view does not know.
export function studentTableVisibility(f: StudentViewFacts): "shown" | "hidden" | "unknown" | "fields" {
  if (f.becomesFields) return "fields";
  // The card's `registered || unsupported`. Every registered student renderer is a NON-legacy catalog type (pinned by the test), so
  // that is exactly studentRegistry.studentUnsupported's rule — read from the catalog, so this chunk does not load the student renderer
  // registry (which would become a chunk of its own and grow the initial bundle's preload lists).
  const key = resolveQuestionTypeKey(f.type), def = key ? questionTypeDefinition(key) : undefined;
  if (def ? !def.legacy || effectiveQuestionTypeVersion(key, f.questionTypeVersion) === undefined : f.questionTypeVersion !== undefined) return "hidden";
  // StudentQuestionCard.isFieldType, on the same lower-cased type (kept equal by QuestionTextBlock.visibility.rf4.test.tsx, which
  // renders the real student card for every case).
  const t = String(f.type || "").toLowerCase();
  if (t === "multitruefalse" || t === "clifill") return "hidden";
  if (t !== "tablefill") return "shown";
  return f.structuredTable === undefined ? "unknown" : f.structuredTable ? "hidden" : "shown";
}

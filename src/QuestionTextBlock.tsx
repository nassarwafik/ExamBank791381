// Read-only question text for the teacher's views (Exam Builder draft and availability preview, question import, Manual
// Review, Analytics drill-down). Moved out of questionContent.tsx so it is not in the initial bundle: App.tsx loads it on
// demand (lazyWithRetry, key "teacher-question-text"); the other views are lazy chunks already and import it directly.
// StudentExamPage.tsx / StudentQuestionCard.tsx keep the student's own rendering (promptText + parseTable) untouched.
import { parseTable } from "./legacyTableSemantics";
import { promptText } from "./questionContent";
import { effectiveQuestionTypeVersion, questionTypeDefinition, resolveQuestionTypeKey } from "./questionTypeCatalog";

/** What the teacher's view knows about how the STUDENT card renders this question: the type exactly as the card reads it
 *  (`presentationType || type`), the stored type version, and whether the question carries a structured grid (tableHeaders /
 *  tableRows) — absent when the view was not given that fact (the bank availability preview). */
export type StudentViewFacts = { type: unknown; questionTypeVersion?: unknown; structuredTable?: boolean };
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
export function studentTableVisibility(f: StudentViewFacts): "shown" | "hidden" | "unknown" {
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
const TABLE_NOTE = {
  hidden: "لا يرى الطالب هذا الجدول: نوع هذا السؤال لا يعرض الجدول المكتوب في نصه",
  unknown: "قد لا يرى الطالب هذا الجدول: يتوقف عرضه على شكل سؤال إكمال الجدول",
} as const;
const noteStyle = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", borderInlineStart: "3px solid currentColor", paddingInlineStart: "0.75em" } as const;

// The teacher's read-only paragraph is EXACTLY the student's legacy prompt (promptText) — including a leading header line or indented
// rows, which the student card prints as text (review fix 2). Only the continuation the student never sees is shown apart, without the
// lines the shared table parser turns into the table. Instructions can also occur between or after rows.
function readOnlyProse(text: string, table: ReturnType<typeof parseTable>) {
  const cut = text.indexOf("\n|");
  if (cut < 0) return { visible: promptText(text), hidden: "" };
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const rest = text.slice(cut + 1).split(/\r?\n/).filter(line => {
    if (!table) return true;
    const row = line.trim();
    return !(row.startsWith("|") && row.endsWith("|"));
  });
  return { visible: promptText(text), hidden: rest.join(eol).trim() };
}

// Read-only rendering (no input fields) for views that only display a question, never let the
// student answer it — e.g. the teacher's Exam Builder draft, Manual Review, Analytics drill-down.
// StudentExamPage.tsx keeps its own interactive table markup (with editable cells) untouched.
// The continuation note is one fixed sentence, true with or without a rich stem: the student never sees these lines in the legacy
// text, and a question can show a rich stem instead (RichPrompt.tsx decides that lazily). The TABLE is different (RF4-963-1): the
// student card draws it below any stem, but only on its legacy path — so a table the card does not draw is shown to the teacher
// inside a note saying so (TABLE_NOTE), never as if the student saw it.
export default function QuestionTextBlock({ text, question, stored }: QuestionTextBlockProps) {
  const table = parseTable(text || "");
  const { visible, hidden } = readOnlyProse(text || "", table);
  const visibility = table ? studentTableVisibility(question ?? studentViewFactsOf(stored ?? {})) : "shown";
  const tableView = table && (
    <div className="question-table-wrap">
      <table>
        <thead>
          <tr>{table.headers.map((h, i) => <th key={i} scope="col"><bdi dir="auto">{h}</bdi></th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j}><bdi dir="auto">{cell}</bdi></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      {visible && <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><p>{visible}</p></div>}
      {table && visibility === "shown" && tableView}
      {table && visibility !== "shown" && (
        <div role="note" style={noteStyle}>
          <strong>{TABLE_NOTE[visibility]}</strong>
          {tableView}
        </div>
      )}
      {hidden && (
        <div role="note" style={noteStyle}>
          <strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong>
          <p>{hidden}</p>
        </div>
      )}
    </>
  );
}

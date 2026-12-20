// Shared question-text/table handling — originally defined only in StudentExamPage.tsx. Moved
// here so other read-only views (Exam Builder draft, Manual Review, Analytics drill-down, exam
// question preview) can render the same markdown-style "| ... |" tables embedded in a question's
// `text` field instead of dumping the raw text (which looks garbled once it contains a table).
// Keep the legacy interactive prompt contract separate from read-only formatting.

// Phase 20G.3 — the table parsing / row-option authority now lives in the pure legacyTableSemantics module (shared with the server grader);
// re-exported here unchanged so every existing importer keeps working.
export { parseTable, resolveTableRowOptions } from "./legacyTableSemantics";
export type { ParsedTable, RowOption, RowField, TableRowOptionsSource } from "./legacyTableSemantics";
import { parseTable } from "./legacyTableSemantics";

export function promptText(text: string): string {
  const p = text.indexOf("\n|");
  return p >= 0 ? text.slice(0, p).trim() : text;
}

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

/** What the student card shows instead of the legacy text: a rich stem, unless the node is generated per attempt (RichPrompt.tsx). */
type StemSource = { richContent?: unknown; parametric?: unknown; presentationType?: unknown; richStem?: boolean };
function mayShowRichStem(question: StemSource | undefined): boolean {
  if (question?.richStem === true) return true;   // the review payload's server-side answer (assignment-review.js)
  if (!question || !question.richContent || typeof question.richContent !== "object") return false;
  return question.parametric === undefined && String(question.presentationType ?? "") !== "parametricNumeric";
}

// Read-only rendering (no input fields) for views that only display a question, never let the
// student answer it — e.g. the teacher's Exam Builder draft, Manual Review, Analytics drill-down.
// StudentExamPage.tsx keeps its own interactive table markup (with editable cells) untouched.
// `question` (optional): when it carries a rich stem the student sees that stem, and the legacy text is only its fallback — the note
// says so instead of claiming the student never sees those lines. Whether the stored stem is valid is decided lazily on the student
// side (RichPrompt.tsx), so the note names both outcomes.
export function QuestionTextBlock({ text, question }: { text: string; question?: StemSource }) {
  const table = parseTable(text || "");
  const { visible, hidden } = readOnlyProse(text || "", table);
  const rich = mayShowRichStem(question);
  return (
    <>
      {visible && <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><p>{visible}</p></div>}
      {table && (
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
      )}
      {hidden && (
        <div role="note" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", borderInlineStart: "3px solid currentColor", paddingInlineStart: "0.75em" }}>
          <strong>{rich ? "للسؤال نص منسّق يُعرض للطالب؛ لا يظهر هذا الجزء في النص الاحتياطي إن تعذّر عرضه" : "لا يظهر للطالب في نص السؤال القديم"}</strong>
          <p>{hidden}</p>
        </div>
      )}
    </>
  );
}

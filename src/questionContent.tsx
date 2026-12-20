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

// Read-only rendering (no input fields) for views that only display a question, never let the
// student answer it — e.g. the teacher's Exam Builder draft, Manual Review, Analytics drill-down.
// StudentExamPage.tsx keeps its own interactive table markup (with editable cells) untouched.
// The note is one fixed sentence, true with or without a rich stem: the student never sees these lines in the legacy text, and a
// question can show a rich stem instead (RichPrompt.tsx decides that lazily). One sentence, not a per-question check: this module is
// in the initial bundle, whose budget is the owner's (scripts/check-bundle-budget.mjs).
export function QuestionTextBlock({ text }: { text: string }) {
  const table = parseTable(text || "");
  const { visible, hidden } = readOnlyProse(text || "", table);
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
          <strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong>
          <p>{hidden}</p>
        </div>
      )}
    </>
  );
}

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

// Classify lines before trimming: an indented row is parsed as a table but
// does not cut the legacy prompt. Only remove lines actually used by the
// shared table parser. Instructions can also occur between or after rows.
function readOnlyProse(text: string, table: ReturnType<typeof parseTable>) {
  const cut = text.indexOf("\n|");
  const prose = (part: string) => {
    if (!table) return part;
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    return part.split(/\r?\n/).filter(line => {
      const row = line.trim();
      return !(row.startsWith("|") && row.endsWith("|"));
    }).join(eol).trim();
  };
  return {
    visible: prose(promptText(text)),
    hidden: cut < 0 ? "" : prose(text.slice(cut + 1)),
  };
}

// Read-only rendering (no input fields) for views that only display a question, never let the
// student answer it — e.g. the teacher's Exam Builder draft, Manual Review, Analytics drill-down.
// StudentExamPage.tsx keeps its own interactive table markup (with editable cells) untouched.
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
          <strong>لا يظهر للطالب في نص السؤال القديم</strong>
          <p>{hidden}</p>
        </div>
      )}
    </>
  );
}

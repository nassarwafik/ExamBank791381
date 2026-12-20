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

// Read-only views have no answer controls. Keep the legacy prompt splitter above
// unchanged for delivered exams and use the table already parsed by this view.
function readOnlyProse(text: string, table: ReturnType<typeof parseTable>): string {
  // A line starting with a pipe can also be a CLI filter or a logical OR.
  // Only split when the shared parser will actually supply a table.
  if (!table) return text;
  const lines = text.split(/\r?\n/);
  const firstRow = lines.findIndex(line => {
    const row = line.trim();
    return row.startsWith("|") && row.endsWith("|");
  });
  return firstRow < 0 ? text : lines.slice(0, firstRow).join("\n").trim();
}

// Read-only rendering (no input fields) for views that only display a question, never let the
// student answer it — e.g. the teacher's Exam Builder draft, Manual Review, Analytics drill-down.
// StudentExamPage.tsx keeps its own interactive table markup (with editable cells) untouched.
export function QuestionTextBlock({ text }: { text: string }) {
  const table = parseTable(text || "");
  const prose = readOnlyProse(text || "", table);
  return (
    <>
      {prose && <p>{prose}</p>}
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
    </>
  );
}

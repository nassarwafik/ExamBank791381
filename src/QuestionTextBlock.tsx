// Read-only question text for the teacher's views (Exam Builder draft and availability preview, question import, Manual
// Review, Analytics drill-down). Moved out of questionContent.tsx so it is not in the initial bundle: App.tsx loads it on
// demand (lazyWithRetry, key "teacher-question-text"); the other views are lazy chunks already and import it directly.
// StudentExamPage.tsx / StudentQuestionCard.tsx keep the student's own rendering (promptText + parseTable) untouched.
import { parseTable } from "./legacyTableSemantics";
import { promptText } from "./questionContent";
import { studentTableVisibility, studentViewFactsOf, type QuestionTextBlockProps } from "./questionTextVisibility";

const TABLE_NOTE = {
  hidden: "لا يرى الطالب هذا الجدول: نوع هذا السؤال لا يعرض الجدول المكتوب في نصه",
  unknown: "قد لا يرى الطالب هذا الجدول: يتوقف عرضه على شكل سؤال إكمال الجدول",
  fields: "لا يرى الطالب هذا الجدول: يتحوّل إلى حقول إجابة عند إضافة السؤال",
} as const;
const noteStyle = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", borderInlineStart: "3px solid currentColor", paddingInlineStart: "0.75em" } as const;
// RF5-963-2: question text mixes Arabic lines with command and code lines ("show run | include up", "|| vlan == 20)"). Inherited RTL
// draws a code line's leading "|" or "||" on the wrong side of its words. Each line of these paragraphs takes its own direction
// from its first strong character (unicode-bidi: plaintext; under pre-wrap every line break ends a bidi paragraph), so a code line
// reads left to right and the Arabic line after it stays right to left. Only these two paragraphs; the stored text is unchanged.
const lineDirection = { unicodeBidi: "plaintext" } as const;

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
      {visible && <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><p style={lineDirection}>{visible}</p></div>}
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
          <p style={lineDirection}>{hidden}</p>
        </div>
      )}
    </>
  );
}

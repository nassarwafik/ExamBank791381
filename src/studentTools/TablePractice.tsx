import { useState } from "react";
import { sameAnswer, type TraceRow, type TraceTable } from "./traceInsights";
import { lineWords, useTraceLines } from "../learning/activities/traceLines";

// Visual lab V26 (docs/enterprise-csharp-trace-table-columns.md §11) — «املأ الجدول بنفسك»: the NEXT row of «جدول التتبّع» (the first
// one after the step shown, with the columns chosen) to be written by the learner before it is seen; «تحقّق» compares every cell with
// the recording (sameAnswer: as a learner writes it — quotes, True / true, 3 = 3.0); «اكشف وانتقل» goes to its step, where the table
// shows it. PRACTICE ONLY: no mark, nothing kept, nothing sent; it reads the recorded steps and changes nothing.

type Props = { table: TraceTable; next: TraceRow | null; onGo: (step: number) => void };

export default function TablePractice({ table, next, onGo }: Props) {
  if (!next) return <p className="stt-hint" role="note" data-testid="lab-tt-practice-done">لا سطر بعد هذا في الجدول: اكتمل.</p>;
  return <Row key={next.step} table={table} next={next} onGo={onGo} />;
}

function Row({ table, next, onGo }: Props & { next: TraceRow }) {
  const fields = [
    ...table.columns.map((c, j) => ({ label: table.titles[j] ?? c, expected: next.cells[j] })),
    ...(table.show.ret ? [{ label: "تُعيد", expected: next.ret }] : []),
  ];
  const place = useTraceLines();
  const [typed, setTyped] = useState<string[]>(() => fields.map(() => ""));
  const [checked, setChecked] = useState<boolean[] | null>(null);
  const right = checked ? checked.filter(Boolean).length : 0;
  return (
    <div className="lab-tt-practice" role="group" aria-label="السطر التالي: اكتبه بنفسك" data-testid="lab-tt-practice">
      <p className="stt-hint">السطر التالي في الجدول: الخطوة {next.step + 1}، {lineWords(place, next.line)}. اكتب قيمه كما تتوقّعها، ثم «تحقّق». تمرين فقط: لا علامة، ولا يُرسل شيء.</p>
      <div className="lab-tt-practice-cells">
        {fields.map((f, i) => (
          <label key={i} className={"lab-tt-practice-cell" + (checked ? (checked[i] ? " is-right" : " is-wrong") : "")}>
            <span dir="ltr">{f.label}</span>
            <input type="text" dir="ltr" lang="en" spellCheck={false} value={typed[i]} maxLength={80} aria-label={"قيمة " + f.label + " في الخطوة " + (next.step + 1)}
              onChange={e => { const t = [...typed]; t[i] = e.target.value; setTyped(t); setChecked(null); }} />
            {checked && <span className="lab-tt-practice-mark" aria-hidden="true">{checked[i] ? "✓" : "✗"}</span>}
            {checked && !checked[i] && <span className="stt-hint" dir="ltr" data-testid="lab-tt-practice-expected">{f.expected ?? "(فارغ)"}</span>}
          </label>
        ))}
      </div>
      <div className="lab-tt-practice-actions">
        <button type="button" className="learning-trace-btn" onClick={() => setChecked(fields.map((f, i) => sameAnswer(f.expected, typed[i])))}>تحقّق</button>
        <button type="button" className="learning-trace-btn is-next" onClick={() => onGo(next.step)}>اكشف وانتقل إليه</button>
        <span className="stt-hint" role="status" data-testid="lab-tt-practice-result">{checked ? (right === fields.length ? "أحسنت: كل القيم صحيحة (" + right + " من " + fields.length + ")." : "صحيح " + right + " من " + fields.length + ". القيمة الصحيحة بجانب كل خطأ.") : ""}</span>
      </div>
    </div>
  );
}

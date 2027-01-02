import { fmtMarks, type MarksSummary } from "./studioMarks";

/** ES1 — shown only when a section rule makes the official total differ from the questions' own marks: the second number, and why. */
export default function MarksNote({ marks, numberShown = false }: { marks: MarksSummary; numberShown?: boolean }) {
  if (!marks.reasons.length) return null;
  return (
    <div className="st-marks-note" data-marks-note>
      {!numberShown && <p>مجموع علامات الأسئلة قبل تطبيق سقف القسم: {fmtMarks(marks.beforeCap)}</p>}
      {marks.reasons.map(r => <p key={r}>{r}</p>)}
    </div>
  );
}

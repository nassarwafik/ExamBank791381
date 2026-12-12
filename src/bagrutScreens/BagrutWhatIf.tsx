import { useMemo, useState, type FormEvent } from "react";
import type { CompiledRules } from "../bagrut/engine";
import type { BagrutRecord } from "./bagrutApi";
import { CERTIFICATE_LABEL, questionnaireName, subjectName } from "./bagrutText";
import { parseCell } from "./bagrutView";
import { MAX_ASSUMPTIONS, whatIf, whatIfChoices, type Assumption } from "./bagrutWhatIf";

/**
 * BGR29 — «ماذا لو؟» (design record §43): assumed grades on a student's card, computed on this device by the same engine and rules as
 * the server. Nothing is saved and nothing is sent: the section says so, and the card's real status stays where it was.
 */
type Props = { compiled: CompiledRules; record: BagrutRecord };
const finalText = (v: number | null) => (v === null ? "بلا علامة نهائية" : String(v));

export default function BagrutWhatIf({ compiled, record }: Props) {
  const choices = useMemo(() => whatIfChoices(compiled, record), [compiled, record]);
  // Folded, and its form is not even rendered until the teacher opens it: the card keeps ONE form at a time (the attempt's).
  const [open, setOpen] = useState(false);
  const [assumptions, setAssumptions] = useState<Assumption[]>([]);
  const [questionnaire, setQuestionnaire] = useState("");
  const [exam, setExam] = useState("");
  const [magen, setMagen] = useState("");
  const [problem, setProblem] = useState("");
  const chosen = choices.find(c => c.questionnaire === questionnaire) || null;
  const result = useMemo(() => (assumptions.length ? whatIf(compiled, record, assumptions) : null), [compiled, record, assumptions]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const g = parseCell(exam), m = parseCell(magen);
    if (!chosen) { setProblem("اختر استمارة."); return; }
    if (g.kind !== "grade") { setProblem("اكتب علامة افتراضية من 0 إلى 100."); return; }
    if (chosen.needsMagen && m.kind !== "grade") { setProblem("هذه الاستمارة لها علامة مدرسة (מגן) لم تُسجَّل بعد: اكتب علامة افتراضية لها أيضًا."); return; }
    if (assumptions.length >= MAX_ASSUMPTIONS) { setProblem("بلغت الحدّ الأعلى للافتراضات (" + MAX_ASSUMPTIONS + ")."); return; }
    setAssumptions([...assumptions.filter(a => a.questionnaire !== chosen.questionnaire), { questionnaire: chosen.questionnaire, exam: g.value, ...(chosen.needsMagen && m.kind === "grade" ? { magen: m.value } : {}) }]);
    setExam(""); setMagen(""); setProblem("");
  };

  return (
    <details className="eb-bg-section eb-bg-fold eb-bg-whatif" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><h3 id="eb-bg-card-whatif">ماذا لو؟</h3><span className="eb-bg-fold-hint">حساب افتراضي على هذا الجهاز: لا يُحفظ شيء ولا يُرسل.</span></summary>
      {!open ? null : choices.length === 0 ? <p>لا استمارات في مواد الطالب بحسب قواعد الطبقة.</p> : (
        <form className="eb-bg-whatif-form" onSubmit={add} noValidate aria-label="افتراض علامة">
          <label>الاستمارة
            <select value={questionnaire} onChange={e => { setQuestionnaire(e.target.value); setProblem(""); }}>
              <option value="">— اختر —</option>
              {choices.map(c => <option key={c.questionnaire} value={c.questionnaire}>{subjectName(compiled, c.subjectId) + " — " + questionnaireName(compiled, c.questionnaire)}</option>)}
            </select>
          </label>
          <label>علامة افتراضية<input inputMode="numeric" dir="ltr" value={exam} onChange={e => setExam(e.target.value)} /></label>
          {chosen?.needsMagen && <label>علامة المدرسة الافتراضية (מגן)<input inputMode="numeric" dir="ltr" value={magen} onChange={e => setMagen(e.target.value)} /></label>}
          <button type="submit" className="eb-button is-small">أضف الافتراض</button>
          {problem && <p className="eb-bg-error" role="alert">{problem}</p>}
        </form>
      )}
      {open && assumptions.length > 0 && (
        <>
          <ul className="eb-bg-whatif-list" aria-label="الافتراضات">
            {assumptions.map(a => (
              <li key={a.questionnaire}>
                <span>{questionnaireName(compiled, a.questionnaire)}: <bdi>{a.exam}</bdi>{a.magen !== undefined && a.magen !== null ? <> (מגן <bdi>{a.magen}</bdi>)</> : null}</span>
                <button type="button" className="eb-bg-link" onClick={() => setAssumptions(assumptions.filter(x => x.questionnaire !== a.questionnaire))} aria-label={"إزالة افتراض «" + questionnaireName(compiled, a.questionnaire) + "»"}>إزالة</button>
              </li>
            ))}
          </ul>
          <button type="button" className="eb-button is-small" onClick={() => setAssumptions([])}>مسح الافتراضات</button>
        </>
      )}
      {open && result && (
        <div className="eb-bg-whatif-result" role="status" aria-live="polite" aria-label="نتيجة الافتراض">
          <p>حالة الشهادة الآن: <strong>{CERTIFICATE_LABEL[result.before.status]}</strong> ← مع الافتراضات: <strong>{CERTIFICATE_LABEL[result.after.status]}</strong></p>
          <p>الوحدات: <bdi>{result.before.units.earned}</bdi> ← <strong><bdi>{result.after.units.earned}</bdi></strong> من <bdi>{result.after.units.min}</bdi> · مواد 5 وحدات: <bdi>{result.before.fiveUnitSubjects.earned}</bdi> ← <strong><bdi>{result.after.fiveUnitSubjects.earned}</bdi></strong></p>
          {result.changed.length > 0
            ? <ul aria-label="المواد التي تتغيّر">{result.changed.map(s => <li key={s.subjectId}>{subjectName(compiled, s.subjectId)}: {finalText(s.before)} ← <strong>{finalText(s.after)}</strong></li>)}</ul>
            : <p>لا تتغيّر علامة نهائية لأي مادة بهذه الافتراضات.</p>}
          {result.refused.length > 0 && <p className="eb-bg-warning">لم يُحسب افتراض لا يمكن قراءته: {result.refused.map(k => questionnaireName(compiled, k)).join("، ")}.</p>}
        </div>
      )}
    </details>
  );
}

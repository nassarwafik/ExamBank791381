import { useEffect, useMemo, useState, type FormEvent } from "react";
import { certificateWords, componentText, nameOf, papersOf, requiredText, standingWords, type SbCount, type SbLabels, type SbReason, type SbRequired, type StudentBagrutCard } from "./studentBagrutView";

/**
 * BGR50 — the student's «ماذا لو؟» (docs/enterprise-bagrut-bgr-plan.md §63; owner decision 2026-12-23): grades the student assumes for
 * their OWN questionnaires, and what the server's engine would then say. Nothing is saved, on the server or here: leaving the page forgets
 * it. The answer is marked unofficial, and the card's real status stays where it was. The request names questionnaires and grades only;
 * the server decides who the student is and computes from their own record.
 */
type Standing = { certificate: { status: string; reasons: SbReason[]; units: SbCount; fiveUnitSubjects: SbCount }; subjects: { subjectId: string; labels: SbLabels; final: number | null; standing: string; required: SbRequired }[] };
type Answer = { before: Standing; after: Standing; refused: string[] };
type Assumed = { questionnaire: string; grade: number };
export const MAX_ASSUMED = 12;   // the server's own bound (src/bagrut/engine/assumed.ts)

const isStanding = (s: unknown): s is Standing => Boolean(s && typeof s === "object" && Array.isArray((s as Standing).subjects) && (s as Standing).certificate && typeof (s as Standing).certificate.status === "string");
function answerOf(body: unknown): Answer | null {
  const a = body as Partial<Answer> & { ok?: unknown } | null;
  return a && a.ok === true && isStanding(a.before) && isStanding(a.after) && Array.isArray(a.refused) ? (a as Answer) : null;
}
/** «82», or Arabic-Indic digits, as a whole grade 0–100; null otherwise. */
function gradeOf(text: string): number | null {
  const t = text.trim().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0));
  return /^\d{1,3}$/.test(t) && Number(t) <= 100 ? Number(t) : null;
}
const finalText = (v: number | null) => (v === null ? "بلا علامة نهائية" : String(v));

export default function StudentBagrutWhatIf({ card, token }: { card: StudentBagrutCard; token: string }) {
  // An exempt or unreadable paper waits for the staff: nothing is assumed over it (the server refuses it too).
  const choices = useMemo(() => papersOf(card).filter(p => p.paper.state === "counted" || p.paper.state === "missing"), [card]);
  const names = useMemo(() => new Map(papersOf(card).map(({ paper }) => [paper.key, nameOf(paper.labels, "استمارة")])), [card]);
  const [open, setOpen] = useState(false);
  const [assumed, setAssumed] = useState<Assumed[]>([]);
  const [questionnaire, setQuestionnaire] = useState("");
  const [grade, setGrade] = useState("");
  const [problem, setProblem] = useState("");
  const [retry, setRetry] = useState(0);
  // The answer belongs to the exact list it was asked for: anything else on the screen is «being computed».
  const [answer, setAnswer] = useState<{ of: Assumed[]; card: StudentBagrutCard; result: Answer | null; ended: string } | null>(null);

  useEffect(() => {
    if (!assumed.length) return;
    let cancelled = false;
    (async () => {
      let result: Answer | null = null, ended = "";
      try {
        const r = await fetch("/api/student-bagrut-what-if", { method: "POST", headers: { "Content-Type": "application/json", "x-student-token": token, Authorization: "Bearer " + token }, body: JSON.stringify({ assume: assumed }) });
        ended = r.status === 401 ? "انتهت جلستك. سجّل الدخول من جديد ثم جرّب." : r.status === 404 ? "لا بطاقة بجروت لك الآن. راجع مربّي صفك." : "";
        result = r.ok ? answerOf(await r.json()) : null;
      } catch { result = null; }
      if (!cancelled) setAnswer({ of: assumed, card, result, ended });
    })();
    return () => { cancelled = true; };
  }, [assumed, card, token, retry]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const value = gradeOf(grade);
    if (!choices.some(c => c.paper.key === questionnaire)) { setProblem("اختر الاستمارة أولًا."); return; }
    if (value === null) { setProblem("اكتب علامة من 0 إلى 100."); return; }
    const rest = assumed.filter(a => a.questionnaire !== questionnaire);
    if (rest.length >= MAX_ASSUMED) { setProblem("بلغت الحدّ الأعلى للافتراضات (" + MAX_ASSUMED + ")."); return; }
    setAssumed([...rest, { questionnaire, grade: value }]);
    setGrade(""); setProblem("");
  };

  const shown = answer && answer.of === assumed && answer.card === card ? answer : null;
  const result = shown?.result || null;
  const was = new Map((result?.before.subjects || []).map(s => [s.subjectId, s]));
  const changed = (result?.after.subjects || []).filter(s => { const b = was.get(s.subjectId); return !b || b.final !== s.final || b.standing !== s.standing || requiredText(b.required, card.passMark) !== requiredText(s.required, card.passMark); });

  return (
    <details className="eb-sbg-panel eb-sbg-whatif" id="eb-sbg-whatif" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><h2 className="eb-sbg-h2">ماذا لو؟</h2><span className="eb-sbg-muted">جرّب علامة وشاهد أثرها. حساب غير رسمي، ولا يُحفظ شيء.</span></summary>
      {!open ? null : choices.length === 0 ? <p className="eb-sbg-muted">لا استمارات في موادك يمكن افتراض علامة لها الآن.</p> : (
        <>
          <form className="eb-sbg-whatif-form" onSubmit={add} noValidate aria-label="افتراض علامة">
            <label className="is-wide">الاستمارة
              <select value={questionnaire} onChange={e => { setQuestionnaire(e.target.value); setProblem(""); }}>
                <option value="">— اختر —</option>
                {[...new Set(choices.map(c => c.subject))].map(own => (
                  <optgroup key={own.subjectId} label={nameOf(own.labels)}>
                    {choices.filter(c => c.subject === own).map(({ paper }) => <option key={paper.key} value={paper.key}>{nameOf(paper.labels) + (paper.codes.length ? " " + paper.codes.join(" · ") : "") + (paper.state === "counted" ? " (علامتك " + componentText(paper) + ")" : "")}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>علامة الامتحان المفترضة<input inputMode="numeric" dir="ltr" maxLength={3} value={grade} onChange={e => setGrade(e.target.value)} /></label>
            <button type="submit" className="eb-button">احسب</button>
          </form>
          {problem && <p className="eb-sbg-whatif-problem" role="alert">{problem}</p>}
          <p className="eb-sbg-muted">إن كان لك مجين مسجَّل في الاستمارة فهو يُحسب مع علامتك المفترضة، وإلا تُحسب العلامة للاستمارة كلها.</p>
        </>
      )}
      {open && assumed.length > 0 && (
        <>
          <ul className="eb-sbg-whatif-list" aria-label="افتراضاتي">
            {assumed.map(a => (
              <li key={a.questionnaire}>
                <span><bdi>{names.get(a.questionnaire) || "استمارة"}</bdi>: <strong>{a.grade}</strong></span>
                <button type="button" className="eb-button is-quiet is-small" onClick={() => setAssumed(assumed.filter(x => x.questionnaire !== a.questionnaire))} aria-label={"إزالة افتراض «" + (names.get(a.questionnaire) || "استمارة") + "»"}>إزالة</button>
              </li>
            ))}
          </ul>
          {assumed.length > 1 && <button type="button" className="eb-button is-quiet is-small" onClick={() => setAssumed([])}>مسح الافتراضات</button>}
          <div className="eb-sbg-whatif-result" role="status" aria-label="نتيجة الافتراض">
            {!shown ? <p>جارٍ الحساب…</p> : shown.ended ? <p>{shown.ended}</p> : !result ? <p>تعذّر الحساب الآن. <button type="button" className="eb-button is-quiet is-small" onClick={() => { setAnswer(null); setRetry(n => n + 1); }}>أعد المحاولة</button></p> : (
              <>
                <p className="eb-sbg-whatif-mark">نتيجة افتراضية غير رسمية</p>
                <p>حالة الشهادة الآن: <strong>{certificateWords(result.before.certificate.status).label}</strong> · مع افتراضك: <strong>{certificateWords(result.after.certificate.status).label}</strong></p>
                <p>الوحدات المنجَزة الآن: <strong>{result.before.certificate.units.earned}</strong> · مع افتراضك: <strong>{result.after.certificate.units.earned}</strong> من {result.after.certificate.units.min}</p>
                {changed.length > 0 ? (
                  <ul aria-label="المواد التي تتغيّر">
                    {changed.map(s => {
                      const b = was.get(s.subjectId), still = requiredText(s.required, card.passMark);
                      return <li key={s.subjectId}><strong><bdi>{nameOf(s.labels)}</bdi></strong>: الآن {finalText(b ? b.final : null)} · مع افتراضك {finalText(s.final)} ({standingWords(s.standing).label}).{still && " " + still}</li>;
                    })}
                  </ul>
                ) : <p>لا يتغيّر شيء في موادك بهذا الافتراض. في الإعادة، قواعد طبقتك هي التي تحدّد أي محاولة تُحتسب.</p>}
                {result.refused.length > 0 && <p className="eb-sbg-whatif-problem">لم يُحسب افتراضك في: {result.refused.map(k => names.get(k) || "استمارة").join("، ")}.</p>}
              </>
            )}
          </div>
        </>
      )}
    </details>
  );
}

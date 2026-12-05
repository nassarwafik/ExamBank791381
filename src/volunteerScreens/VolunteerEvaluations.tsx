import { useEffect, useState, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import { volunteerApi, type Criterion, type EvaluationRow, type EvaluationsView, type FormContent, type VolunteerScopeRef } from "./volunteerApi";
import { BAND, label, shortDate } from "./volunteerText";

/**
 * TV9 — «تطوعي+»: the reflections and the evaluations of a scope (GET /api/volunteer-evaluations; design record §5.8).
 *   the homeroom teacher    reads each student's newest reflection and evaluates it with the published form (POST evaluate-reflection;
 *                           the server refuses an evaluation of a reflection that is no longer the newest);
 *   the officer             reads the bands of every kind;
 *   the project supervisor  reads the members' self-evaluations of THEIR project only (the server sends nothing else).
 */
type FormOf = FormContent & { version: number };
const bandOf = (e: { result: { band: string } | null } | null | undefined) => (e && e.result ? label(BAND, e.result.band) : "—");

export default function VolunteerEvaluations({ token, scopeRef }: { token: string; scopeRef: VolunteerScopeRef }) {
  const role = scopeRef.scope;
  const [view, setView] = useState<EvaluationsView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [open, setOpen] = useState("");

  useEffect(() => {
    let live = true;
    volunteerApi.evaluations(token, scopeRef).then(r => { if (live) { setView(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل التقييمات.")); });
    return () => { live = false; };
  }, [token, scopeRef, nonce]);

  if (error && !view) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!view) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const reflectionForm = view.forms.reflection as FormOf | null;
  const evalForm = view.forms.reflectionEval as FormOf | null;

  if (role === "project") {
    return (
      <section className="eb-vt-section" aria-label="التقييم الذاتي">
        <h3>التقييم الذاتي لأعضاء المشروع</h3>
        <ul className="eb-vt-list">{view.students.map(s => (
          <li key={s.studentId} className="eb-vt-item-head"><bdi>{s.studentName}</bdi><span className="eb-vt-badge">{s.project ? bandOf(s.project) + " — " + shortDate(s.project.at) : "لم يقيّم نفسه بعد"}</span></li>
        ))}</ul>
      </section>
    );
  }

  return (
    <section className="eb-vt-section" aria-label="التأملات والتقييمات">
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}
      {role === "class" && !evalForm && <p className="eb-vt-warning">لم يُنشر نموذج «تقييم المربّي للتأمل» بعد: يُنشره مسؤول التطوع.</p>}
      <div className="eb-vt-scroll">
        <table className="eb-vt-table">
          <thead><tr><th scope="col">الطالب</th>{role === "center" && <th scope="col">الصف</th>}<th scope="col">التأمل</th><th scope="col">تقييم التأمل</th><th scope="col">تقييم المشرف</th><th scope="col">التقييم الذاتي للمشروع</th>{role === "class" && <th scope="col"><span className="eb-vt-sr">إجراء</span></th>}</tr></thead>
          <tbody>{view.students.map(s => {
            const evaluatedCurrent = Boolean(s.reflection && s.reflectionEval && s.reflectionEval.reflectionId === s.reflection.reflectionId);
            return (
              <tr key={s.studentId}>
                <th scope="row"><bdi>{s.studentName}</bdi></th>
                {role === "center" && <td><bdi>{s.className}</bdi></td>}
                <td>{s.reflection ? "كُتب " + shortDate(s.reflection.at) : "—"}</td>
                <td>{bandOf(s.reflectionEval)}{s.reflection && s.reflectionEval && !evaluatedCurrent && <div className="eb-vt-hint">التقييم لتأمل سابق</div>}</td>
                <td>{bandOf(s.supervisor)}</td>
                <td>{bandOf(s.project)}</td>
                {role === "class" && <td>{s.reflection && evalForm && <button type="button" className="eb-vt-link" onClick={() => setOpen(s.studentId)} aria-label={(evaluatedCurrent ? "تقييم جديد لتأمل " : "تقييم تأمل ") + s.studentName}>{evaluatedCurrent ? "تقييم جديد" : "قراءة وتقييم"}</button>}</td>}
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      {open && role === "class" && evalForm && (() => {
        const s = view.students.find(x => x.studentId === open);
        return s && s.reflection ? (
          <EvaluateReflection key={s.studentId + s.reflection.reflectionId} student={s} reflectionForm={reflectionForm} evalForm={evalForm}
            onCancel={() => setOpen("")}
            onSubmit={async answers => {
              try {
                await volunteerApi.evaluateReflection(token, scopeRef.centerId, scopeRef.classId || "", s.studentId, answers);
                setOpen(""); setNotice("حُفظ تقييم تأمل " + s.studentName + "."); setNonce(n => n + 1); return "";
              } catch (e) {
                if ((e as { code?: string }).code === "VOLUNTEER_STALE") { setNonce(n => n + 1); return "كتب الطالب تأملًا أحدث. أُعيد التحميل: اقرأه ثم قيّمه."; }
                return errorText(e, "تعذّر حفظ التقييم.");
              }
            }} />
        ) : null;
      })()}
    </section>
  );
}

function EvaluateReflection({ student, reflectionForm, evalForm, onSubmit, onCancel }: {
  student: EvaluationRow; reflectionForm: FormOf | null; evalForm: FormOf;
  onSubmit: (answers: Array<{ id: string; score?: number; text?: string }>) => Promise<string>; onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const questionOf = (id: string) => (reflectionForm ? reflectionForm.criteria.find(c => c.id === id) : undefined);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const missing = evalForm.criteria.filter(c => c.required && !String(values[c.id] || "").trim());
    if (missing.length) { setError("أجب عن كل الأسئلة المطلوبة."); return; }
    const answers = evalForm.criteria.filter(c => String(values[c.id] || "").trim()).map(c => (c.type === "scale" ? { id: c.id, score: Number(values[c.id]) } : { id: c.id, text: values[c.id].trim() }));
    setBusy(true); setError("");
    const problem = await onSubmit(answers);
    setBusy(false);
    if (problem) setError(problem);
  }

  return (
    <form className="eb-vt-page eb-vt-item" onSubmit={submit} aria-label={"تقييم تأمل " + student.studentName} noValidate>
      <h4>تأمل <bdi>{student.studentName}</bdi></h4>
      {(student.reflection?.answers || []).map(a => (
        <div key={a.id}><strong><bdi>{questionOf(a.id)?.label || a.id}</bdi></strong><p><bdi>{a.text || (a.score ?? "")}</bdi></p></div>
      ))}
      <h4><bdi>{evalForm.title}</bdi></h4>
      {evalForm.criteria.map(c => <Question key={c.id} c={c} value={values[c.id] || ""} onChange={v => setValues(prev => ({ ...prev, [c.id]: v }))} />)}
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      <div className="eb-vt-actions">
        <button type="submit" className="eb-button is-primary" disabled={busy}>حفظ التقييم</button>
        <button type="button" className="eb-button is-quiet" onClick={onCancel}>إلغاء</button>
      </div>
    </form>
  );
}

function Question({ c, value, onChange }: { c: Criterion; value: string; onChange: (v: string) => void }) {
  if (c.type === "text") return <label className="eb-vt-field"><span><bdi>{c.label}</bdi>{!c.required && " (اختياري)"}</span><textarea maxLength={1000} value={value} onChange={e => onChange(e.target.value)} /></label>;
  return (
    <fieldset className="eb-vt-criterion">
      <legend><bdi>{c.label}</bdi></legend>
      <div className="eb-vt-scale">{Array.from({ length: c.max || 3 }, (_, i) => String(i + 1)).map(v => (
        <label key={v}><input type="radio" name={"q-" + c.id} value={v} checked={value === v} onChange={() => onChange(v)} /> <bdi dir="ltr">{v}</bdi></label>
      ))}</div>
    </fieldset>
  );
}

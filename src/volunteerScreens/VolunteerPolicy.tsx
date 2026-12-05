import { useEffect, useState } from "react";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, volunteerApi, type Criterion, type FormContent, type FormTarget, type PolicyContent, type PolicyView, type VolunteerScopeRef } from "./volunteerApi";
import { GRADE } from "./volunteerText";

/**
 * TV9 — «تطوعي+»: the hour policy and the logbook's forms (GET /api/volunteer-policy; design record §5.4, §5.8).
 * The officer works on a DRAFT (from the Ministry's template or from the version in force), saves it, and PUBLISHES it as a NEW version:
 * a published version never changes, and what a student already answered keeps the version it answered. Publishing asks a second factor
 * of the last ten minutes. The homeroom teacher reads what is in force.
 */
const GRADES = [10, 11, 12];
const FORM_KINDS: Array<Exclude<FormTarget, "policy">> = ["supervisor", "project", "reflection", "reflectionEval"];
const STALE = "VOLUNTEER_STALE";

export default function VolunteerPolicy({ token, scopeRef, run }: { token: string; scopeRef: VolunteerScopeRef; run: <T>(action: () => Promise<T>) => Promise<T> }) {
  const officer = scopeRef.scope === "center";
  const [view, setView] = useState<PolicyView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    volunteerApi.policy(token, scopeRef).then(r => { if (live) { setView(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل سياسة الساعات.")); });
    return () => { live = false; };
  }, [token, scopeRef, nonce]);

  async function act(call: () => Promise<unknown>, done: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await run(call); setNotice(done); }
    catch (e) {
      if (e instanceof SecondFactorCancelled) return;
      const code = (e as { code?: string }).code;
      setError(code === STALE ? "تغيّرت المسودة في نافذة أخرى. أُعيد تحميلها: راجعها ثم أعد المحاولة." : errorText(e, "تعذّر تنفيذ الإجراء."));
    }
    finally { setBusy(false); setNonce(n => n + 1); }
  }

  if (error && !view) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!view) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const centerId = scopeRef.centerId;
  const policyDraft = view.policy.draft || null;

  return (
    <div className="eb-vt-page">
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}

      <section className="eb-vt-section" aria-labelledby="eb-vt-policy-title">
        <h3 id="eb-vt-policy-title">سياسة الساعات {view.policy.published ? <small className="eb-vt-hint">— النسخة <bdi dir="ltr">{view.policy.published.version}</bdi> سارية</small> : null}</h3>
        {view.policy.published ? <PolicyTable content={view.policy.published} /> : <p className="eb-vt-warning">لم تُنشر سياسة ساعات بعد: لا يمكن للطلاب تسجيل ساعات قبل نشرها.</p>}
        {officer && !policyDraft && (
          <div className="eb-vt-actions">
            <button type="button" className="eb-button" disabled={busy} onClick={() => void act(() => volunteerApi.draftCreate(token, centerId, "policy", "template"), "أُنشئت مسودة من نموذج الوزارة.")}>مسودة من نموذج الوزارة</button>
            {view.policy.published && <button type="button" className="eb-button" disabled={busy} onClick={() => void act(() => volunteerApi.draftCreate(token, centerId, "policy", "published"), "أُنشئت مسودة من النسخة السارية.")}>مسودة من النسخة السارية</button>}
          </div>
        )}
        {officer && policyDraft && (
          <PolicyEditor key={policyDraft.rev} draft={policyDraft} busy={busy}
            onSave={content => void act(() => volunteerApi.draftSave(token, centerId, "policy", policyDraft.rev, content), "حُفظت المسودة.")}
            onDiscard={() => void act(() => volunteerApi.draftDiscard(token, centerId, "policy", policyDraft.rev), "حُذفت المسودة.")}
            onPublish={() => void act(() => volunteerApi.publish(token, centerId, "policy", policyDraft.rev), "نُشرت نسخة جديدة من سياسة الساعات.")} />
        )}
      </section>

      {FORM_KINDS.map(kind => {
        const slot = view.forms[kind];
        const draft = slot.draft || null;
        return (
          <section key={kind} className="eb-vt-section" aria-label={slot.label}>
            <h3>{slot.label} {slot.published ? <small className="eb-vt-hint">— النسخة <bdi dir="ltr">{slot.published.version}</bdi> سارية</small> : null}</h3>
            {slot.published ? <FormPreview form={slot.published} /> : <p className="eb-vt-hint">لم يُنشر هذا النموذج بعد.</p>}
            {officer && !draft && (
              <div className="eb-vt-actions">
                <button type="button" className="eb-button" disabled={busy} onClick={() => void act(() => volunteerApi.draftCreate(token, centerId, kind, "template"), "أُنشئت مسودة من نموذج الوزارة.")}>مسودة من نموذج الوزارة</button>
                {slot.published && <button type="button" className="eb-button" disabled={busy} onClick={() => void act(() => volunteerApi.draftCreate(token, centerId, kind, "published"), "أُنشئت مسودة من النسخة السارية.")}>مسودة من النسخة السارية</button>}
              </div>
            )}
            {officer && draft && (
              <FormEditor key={draft.rev} draft={draft} busy={busy}
                onSave={content => void act(() => volunteerApi.draftSave(token, centerId, kind, draft.rev, content), "حُفظت المسودة.")}
                onDiscard={() => void act(() => volunteerApi.draftDiscard(token, centerId, kind, draft.rev), "حُذفت المسودة.")}
                onPublish={() => void act(() => volunteerApi.publish(token, centerId, kind, draft.rev), "نُشرت نسخة جديدة من النموذج.")} />
            )}
          </section>
        );
      })}
    </div>
  );
}

function PolicyTable({ content }: { content: PolicyContent }) {
  return (
    <div className="eb-vt-scroll">
      <table className="eb-vt-table">
        <thead><tr><th scope="col">المجال</th>{GRADES.map(g => <th key={g} scope="col">الصف {GRADE[g]}</th>)}</tr></thead>
        <tbody>
          {content.categories.map(c => (
            <tr key={c.code}>
              <th scope="row"><bdi>{c.label}</bdi></th>
              {GRADES.map(g => {
                const r = content.requirements.find(x => x.code === c.code && x.gradeLevel === g);
                return <td key={g}>{r && r.hours > 0 ? <><bdi dir="ltr">{r.hours}</bdi> ساعة {r.mandatory ? "(إلزامي)" : "(للتميّز)"}</> : "—"}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PolicyEditor({ draft, busy, onSave, onDiscard, onPublish }: { draft: PolicyContent; busy: boolean; onSave: (c: PolicyContent) => void; onDiscard: () => void; onPublish: () => void }) {
  const [content, setContent] = useState<PolicyContent>({ categories: draft.categories, requirements: draft.requirements });
  const [dirty, setDirty] = useState(false);
  const change = (next: PolicyContent) => { setContent(next); setDirty(true); };
  const reqOf = (code: string, g: number) => content.requirements.find(x => x.code === code && x.gradeLevel === g);
  const setReq = (code: string, g: number, hours: number, mandatory: boolean) => {
    const rest = content.requirements.filter(x => !(x.code === code && x.gradeLevel === g));
    change({ ...content, requirements: hours > 0 ? [...rest, { code, gradeLevel: g, hours, mandatory }] : rest });
  };
  const addCategory = () => {
    let n = 1;
    while (content.categories.some(c => c.code === "Place" + n)) n++;
    change({ ...content, categories: [...content.categories, { code: "Place" + n, label: "مجال جديد", kind: "place" }] });
  };
  return (
    <div className="eb-vt-page" role="group" aria-label="مسودة سياسة الساعات">
      <p className="eb-vt-hint">مسودة: تُحرَّر هنا ولا يراها أحد قبل النشر. الساعات بأنصاف ساعة على الأكثر؛ ساعة «إلزامية» تُحتسب لاستيفاء الصف، وغير الإلزامية لمسار التميّز.</p>
      <div className="eb-vt-scroll">
        <table className="eb-vt-table">
          <thead><tr><th scope="col">المجال</th>{GRADES.map(g => <th key={g} scope="col">الصف {GRADE[g]}</th>)}<th scope="col"><span className="eb-vt-sr">إزالة</span></th></tr></thead>
          <tbody>
            {content.categories.map((c, i) => (
              <tr key={c.code}>
                <th scope="row"><input type="text" aria-label={"اسم المجال " + (i + 1)} maxLength={60} value={c.label} onChange={e => change({ ...content, categories: content.categories.map(x => (x.code === c.code ? { ...x, label: e.target.value } : x)) })} />
                  {c.kind === "project" && <div className="eb-vt-hint">مجال المشروع الجماعي (إلزامي في السياسة)</div>}</th>
                {GRADES.map(g => {
                  const r = reqOf(c.code, g);
                  return (
                    <td key={g}>
                      <input type="number" dir="ltr" min={0} max={500} step={0.5} aria-label={"ساعات " + c.label + " للصف " + GRADE[g]} value={r ? r.hours : 0} onChange={e => setReq(c.code, g, Number(e.target.value), r ? r.mandatory : true)} className="eb-vt-hours" />
                      <label><input type="checkbox" checked={Boolean(r && r.mandatory)} disabled={!r} onChange={e => r && setReq(c.code, g, r.hours, e.target.checked)} /> إلزامي</label>
                    </td>
                  );
                })}
                <td>{c.kind !== "project" && <button type="button" className="eb-vt-link is-danger" onClick={() => change({ categories: content.categories.filter(x => x.code !== c.code), requirements: content.requirements.filter(x => x.code !== c.code) })} aria-label={"إزالة " + c.label}>إزالة</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="eb-vt-actions">
        <button type="button" className="eb-button" disabled={busy || content.categories.length >= 12} onClick={addCategory}>إضافة مجال</button>
        <button type="button" className="eb-button" disabled={busy || !dirty} onClick={() => onSave(content)}>حفظ المسودة</button>
        <button type="button" className="eb-button is-primary" disabled={busy || dirty} onClick={onPublish} title={dirty ? "احفظ المسودة أولًا" : undefined}>نشر نسخة جديدة</button>
        <button type="button" className="eb-button is-quiet" disabled={busy} onClick={onDiscard}>حذف المسودة</button>
      </div>
      {dirty && <p className="eb-vt-hint">تغييرات غير محفوظة: احفظ المسودة قبل النشر.</p>}
    </div>
  );
}

function FormPreview({ form }: { form: FormContent }) {
  return (
    <div>
      <p><strong><bdi>{form.title}</bdi></strong></p>
      <ol>{form.criteria.map(c => <li key={c.id}><bdi>{c.label}</bdi> <small className="eb-vt-hint">({c.type === "scale" ? "سلّم 1–" + c.max : "نص"}{c.required ? "" : "، اختياري"})</small></li>)}</ol>
    </div>
  );
}

function FormEditor({ draft, busy, onSave, onDiscard, onPublish }: { draft: FormContent; busy: boolean; onSave: (c: FormContent) => void; onDiscard: () => void; onPublish: () => void }) {
  const [content, setContent] = useState<FormContent>({ title: draft.title, criteria: draft.criteria });
  const [dirty, setDirty] = useState(false);
  const change = (next: FormContent) => { setContent(next); setDirty(true); };
  const setCriterion = (id: string, patch: Partial<Criterion>) => change({ ...content, criteria: content.criteria.map(c => (c.id === id ? { ...c, ...patch } : c)) });
  const add = () => {
    let n = 1;
    while (content.criteria.some(c => c.id === "c" + n)) n++;
    change({ ...content, criteria: [...content.criteria, { id: "c" + n, label: "سؤال جديد", type: "scale", max: 3, required: true }] });
  };
  return (
    <div className="eb-vt-page" role="group" aria-label="مسودة النموذج">
      <label className="eb-vt-field"><span>عنوان النموذج</span><input type="text" maxLength={150} value={content.title} onChange={e => change({ ...content, title: e.target.value })} /></label>
      <ol className="eb-vt-list">
        {content.criteria.map((c, i) => (
          <li key={c.id} className="eb-vt-item">
            <label className="eb-vt-field"><span>السؤال {i + 1}</span><input type="text" maxLength={300} value={c.label} onChange={e => setCriterion(c.id, { label: e.target.value })} /></label>
            <div className="eb-vt-tools">
              <label className="eb-vt-field is-inline"><span>النوع</span><select value={c.type} onChange={e => setCriterion(c.id, e.target.value === "scale" ? { type: "scale", max: c.max || 3 } : { type: "text", max: null })}><option value="scale">سلّم درجات</option><option value="text">نص</option></select></label>
              {c.type === "scale" && <label className="eb-vt-field is-inline"><span>أعلى درجة</span><input type="number" dir="ltr" min={2} max={10} value={c.max || 3} onChange={e => setCriterion(c.id, { max: Number(e.target.value) })} /></label>}
              <label><input type="checkbox" checked={c.required} onChange={e => setCriterion(c.id, { required: e.target.checked })} /> مطلوب</label>
              <button type="button" className="eb-vt-link is-danger" disabled={content.criteria.length <= 1} onClick={() => change({ ...content, criteria: content.criteria.filter(x => x.id !== c.id) })}>إزالة السؤال</button>
            </div>
          </li>
        ))}
      </ol>
      <div className="eb-vt-actions">
        <button type="button" className="eb-button" disabled={busy || content.criteria.length >= 30} onClick={add}>إضافة سؤال</button>
        <button type="button" className="eb-button" disabled={busy || !dirty} onClick={() => onSave(content)}>حفظ المسودة</button>
        <button type="button" className="eb-button is-primary" disabled={busy || dirty} onClick={onPublish}>نشر نسخة جديدة</button>
        <button type="button" className="eb-button is-quiet" disabled={busy} onClick={onDiscard}>حذف المسودة</button>
      </div>
      {dirty && <p className="eb-vt-hint">تغييرات غير محفوظة: احفظ المسودة قبل النشر.</p>}
    </div>
  );
}

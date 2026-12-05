import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import SectionHeader from "../ui/SectionHeader";
import StatusBadge from "../ui/StatusBadge";
import ProgressBar from "../ui/ProgressBar";
import Dialog from "../ui/Dialog";
import EmptyState from "../ui/EmptyState";
import "./student-volunteer.css";
import {
  answersOf, applicationWords, BAND_WORDS, codeLooksComplete, hoursText, minutesText, newIdemKey, nextStepText, placementWords, schoolToday, sessionWords,
  type StudentVolunteer, type SvForm, type SvPlacement, type SvProject, type SvSession
} from "./studentVolunteerView";
import type { StudentVolunteerState, VolunteerActionResult } from "./useStudentVolunteer";

/**
 * TV6 — «تطوعي» (owner decision ق15; docs/enterprise-volunteer-tv-plan.md §5.6, §5.11): the student's volunteering window, a view of
 * the student portal after «المشاريع». Everything comes from GET /api/student-volunteer and every action is the server's decision:
 * this window computes no hour and decides no access. The supervisor's code is typed on THIS phone by the supervisor (ق1), never stored
 * here, never shown back.
 */
type Act = (action: string, body: Record<string, unknown>) => Promise<VolunteerActionResult>;

/** The small card of «اليوم»: the next step, and the way into the tab. Nothing without a center. */
export function StudentVolunteerTodayCard({ data, onOpen }: { data: StudentVolunteer | null; onOpen: () => void }) {
  if (!data) return null;
  const t = data.summary.totals;
  return (
    <section className="eb-sp-panel eb-svl-today" aria-labelledby="eb-svl-today-title">
      <SectionHeader level={2} id="eb-svl-today-title" title="خطوتك التالية في التطوع" description={nextStepText(data.nextStep.key)}
        actions={<button type="button" className="eb-button is-primary is-small" onClick={onOpen}>افتح تطوعي</button>} />
      {t.requiredMandatoryHours > 0 && <p className="eb-svl-line">الساعات المعتمدة: <bdi>{hoursText(t.verifiedMandatoryHours)}</bdi> من <bdi>{hoursText(t.requiredMandatoryHours)}</bdi> ساعة إلزامية</p>}
    </section>
  );
}

function Banner({ result }: { result: { ok: boolean; text: string } | null }) {
  if (!result) return null;
  return <p className={"eb-svl-banner " + (result.ok ? "is-ok" : "is-error")} role={result.ok ? "status" : "alert"}>{result.text}</p>;
}

/** The whole window. */
export default function StudentVolunteerPanel({ state }: { state: StudentVolunteerState }) {
  const data = state.data;
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [session, setSession] = useState<{ target: { placementId?: string; projectId?: string }; editing?: SvSession } | null>(null);
  const [signing, setSigning] = useState<SvSession | null>(null);
  const [filling, setFilling] = useState<{ kind: "supervisor" | "project" | "reflection"; placement?: SvPlacement; project?: SvProject } | null>(null);
  const [applying, setApplying] = useState<{ placeId: string; name: string } | null>(null);
  if (!data) return null;
  const run: Act = async (action, body) => {
    const r = await state.act(action, body);
    setResult(r.ok ? { ok: true, text: "تم." } : { ok: false, text: r.error });
    return r;
  };
  const t = data.summary.totals;
  const percent = t.requiredMandatoryHours > 0 ? Math.round((t.verifiedMandatoryHours / t.requiredMandatoryHours) * 100) : 0;
  const active = data.placements.filter(p => p.status === "Active");
  const openApplication = (placeId: string) => data.applications.some(a => a.placeId === placeId && (a.status === "Submitted" || a.status === "NeedsInformation"));
  const placedAt = (placeId: string) => active.some(p => p.placeId === placeId);
  const activeProjects = data.projects.filter(p => p.status === "active");

  return (
    <section className="eb-sp-panel eb-svl" aria-labelledby="eb-sp-volunteer-title">
      <SectionHeader level={2} id="eb-sp-volunteer-title" title="تطوعي" description={data.center.label + " — السنة الدراسية " + data.center.year.label + (data.className ? " — " + data.className : "")} />
      {state.stale && <p className="eb-svl-muted" role="status">تعذّر تحديث البيانات الآن؛ المعروض آخر ما قُرئ.</p>}
      <Banner result={result} />

      <div className="eb-svl-next" role="note">
        <strong>خطوتك التالية: </strong>{nextStepText(data.nextStep.key)}
      </div>

      <div className="eb-svl-block" aria-labelledby="eb-svl-hours-title">
        <h3 id="eb-svl-hours-title" className="eb-svl-h3">ساعاتي</h3>
        {t.requiredMandatoryHours > 0 && <ProgressBar value={percent} label={"الساعات الإلزامية المعتمدة: " + hoursText(t.verifiedMandatoryHours) + " من " + hoursText(t.requiredMandatoryHours)} tone="success" />}
        <p className="eb-svl-muted">لا تُحتسب إلا الساعات التي اعتمدتها المدرسة. {data.summary.mandatoryComplete ? "أنهيت الساعات الإلزامية." : ""} {data.summary.excellence === true ? "وأنهيت مسار التميّز." : ""}</p>
        <table className="eb-svl-table">
          <caption className="eb-svl-sr">ساعاتي حسب الفئة</caption>
          <thead><tr><th scope="col">الفئة</th><th scope="col">المطلوب</th><th scope="col">معتمد</th><th scope="col">بانتظار المدرسة</th><th scope="col">بانتظار المشرف</th></tr></thead>
          <tbody>
            {data.summary.categories.map(c => (
              <tr key={c.code}>
                <th scope="row">{c.label}{c.requiredHours !== null && !c.mandatory ? " (اختياري)" : ""}</th>
                <td>{c.requiredHours === null ? "—" : hoursText(c.requiredHours)}</td>
                <td>{hoursText(c.verifiedHours)}{c.complete ? " ✓" : ""}</td>
                <td>{hoursText(c.schoolHours)}</td>
                <td>{hoursText(c.supervisorHours)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="eb-svl-block">
        <h3 className="eb-svl-h3">مكاني في التطوع</h3>
        {!data.placements.length && <p className="eb-svl-muted">لم تُسجَّل بعد في مكان تطوع. اختر مكانًا من القائمة أدناه وقدّم طلبًا.</p>}
        <ul className="eb-svl-list">
          {data.placements.map(p => (
            <li key={p.placementId} className="eb-svl-item">
              <div className="eb-svl-item-head"><strong>{p.placeName}</strong> <StatusBadge tone={p.status === "Active" ? (p.kind === "Official" ? "success" : "warn") : "neutral"}>{placementWords(p)}</StatusBadge></div>
              {p.signingLockedUntil && <p className="eb-svl-warn">التوقيع في هذا المكان موقوف حتى <bdi>{new Date(p.signingLockedUntil).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}</bdi> بعد رموز خاطئة.</p>}
              {p.status === "Active" && !p.hasCode && <p className="eb-svl-warn">لم تصدر المدرسة رمز المشرف لهذا المكان بعد: تستطيع تسجيل لقاءاتك، والتوقيع عليها بعد صدور الرمز.</p>}
              {p.status === "Active" && (
                <div className="eb-svl-actions">
                  <button type="button" className="eb-button is-primary is-small" disabled={!data.policy} onClick={() => setSession({ target: { placementId: p.placementId } })}>سجّل لقاءً</button>
                  {data.forms.supervisor && p.hasCode && <button type="button" className="eb-button is-small" onClick={() => setFilling({ kind: "supervisor", placement: p })}>تقييم المشرف</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {activeProjects.length > 0 && (
        <div className="eb-svl-block">
          <h3 className="eb-svl-h3">مشاريعي الجماعية</h3>
          <ul className="eb-svl-list">
            {activeProjects.map(pr => (
              <li key={pr.projectId} className="eb-svl-item">
                <div className="eb-svl-item-head"><strong>{pr.title}</strong></div>
                {pr.description && <p className="eb-svl-muted">{pr.description}</p>}
                <div className="eb-svl-actions">
                  <button type="button" className="eb-button is-primary is-small" disabled={!data.policy} onClick={() => setSession({ target: { projectId: pr.projectId } })}>سجّل لقاء مشروع</button>
                  {data.forms.project && <button type="button" className="eb-button is-small" onClick={() => setFilling({ kind: "project", project: pr })}>التقييم الذاتي</button>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="eb-svl-block">
        <h3 className="eb-svl-h3">لقاءاتي</h3>
        {!data.sessions.length && <p className="eb-svl-muted">لم تسجّل لقاءات بعد.</p>}
        <ul className="eb-svl-list">
          {data.sessions.map(s => {
            const [words, tone] = sessionWords(s.status);
            return (
              <li key={s.sessionId} className="eb-svl-item">
                <div className="eb-svl-item-head">
                  <span><bdi>{s.date}</bdi> · <bdi>{s.start}–{s.end}</bdi> · {minutesText(s.minutes)} · {s.kind === "project" ? "مشروع جماعي" : s.placeName}</span>
                  <StatusBadge tone={tone}>{words}</StatusBadge>
                </div>
                {s.description && <p className="eb-svl-muted">{s.description}</p>}
                {s.note && (s.status === "NeedsCorrection" || s.status === "Rejected") && <p className="eb-svl-warn">ملاحظة المدرسة: {s.note}</p>}
                {s.attested && s.supervisorName && <p className="eb-svl-muted">وقّع: {s.supervisorName}</p>}
                <div className="eb-svl-actions">
                  {s.status === "Submitted" && s.kind === "place" && <button type="button" className="eb-button is-primary is-small" onClick={() => setSigning(s)}>توقيع المشرف</button>}
                  {(s.status === "Draft" || s.status === "NeedsCorrection") && <button type="button" className="eb-button is-small" onClick={() => setSession({ target: s.kind === "project" ? { projectId: s.projectId } : { placementId: s.placementId }, editing: s })}>{s.status === "Draft" ? "أكمل وأرسل" : "صحّح وأرسل"}</button>}
                  {(s.status === "Draft" || s.status === "Submitted") && <button type="button" className="eb-button is-small is-ghost" onClick={() => void run("session-step", { sessionId: s.sessionId, version: s.version, step: "cancel" })}>إلغاء اللقاء</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="eb-svl-block">
        <h3 className="eb-svl-h3">طلباتي</h3>
        {!data.applications.length && <p className="eb-svl-muted">لا طلبات بعد.</p>}
        <ul className="eb-svl-list">
          {data.applications.map(a => {
            const [words, tone] = applicationWords(a.status);
            return (
              <li key={a.applicationId} className="eb-svl-item">
                <div className="eb-svl-item-head"><strong>{a.placeName}</strong> <StatusBadge tone={tone}>{words}</StatusBadge></div>
                {a.decisionNote && <p className="eb-svl-muted">ملاحظة المدرسة: {a.decisionNote}</p>}
                {(a.status === "Submitted" || a.status === "NeedsInformation") && (
                  <div className="eb-svl-actions">
                    {a.status === "NeedsInformation" && <button type="button" className="eb-button is-primary is-small" onClick={() => setApplying({ placeId: a.applicationId, name: a.placeName })}>أجب المدرسة</button>}
                    <button type="button" className="eb-button is-small is-ghost" onClick={() => void run("application-step", { applicationId: a.applicationId, step: "withdraw" })}>اسحب الطلب</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="eb-svl-block">
        <h3 className="eb-svl-h3">أماكن التطوع</h3>
        {!data.places.length && <EmptyState compact title="لا أماكن متاحة لصفك بعد" description="سيضيف مسؤول التطوع أماكن قريبًا." />}
        <ul className="eb-svl-list is-places">
          {data.places.map(pl => (
            <li key={pl.placeId} className="eb-svl-item">
              <div className="eb-svl-item-head"><strong>{pl.name}</strong> {pl.categoryLabel && <StatusBadge tone="info">{pl.categoryLabel}</StatusBadge>}</div>
              <p className="eb-svl-muted">{[pl.orgName, pl.city].filter(Boolean).join(" · ")}</p>
              {pl.description && <p>{pl.description}</p>}
              <div className="eb-svl-actions">
                {placedAt(pl.placeId) ? <span className="eb-svl-muted">أنت مسجّل هنا.</span>
                  : openApplication(pl.placeId) ? <span className="eb-svl-muted">قدّمت طلبًا لهذا المكان.</span>
                  : pl.full ? <span className="eb-svl-muted">اكتمل العدد.</span>
                  : <button type="button" className="eb-button is-small" onClick={() => setApplying({ placeId: pl.placeId, name: pl.name })}>قدّم طلبًا</button>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {data.forms.reflection && (
        <div className="eb-svl-block">
          <h3 className="eb-svl-h3">التأمل</h3>
          {data.reflection ? <p className="eb-svl-muted">كتبت تأملك. {data.evaluations.reflectionEval?.result ? "تقييم المربّي: " + (BAND_WORDS[data.evaluations.reflectionEval.result.band] || "") : "بانتظار تقييم المربّي."}</p>
            : <p className="eb-svl-muted">في نهاية التجربة تكتب تأملك فيها، ويقيّمه مربّي صفك.</p>}
          <div className="eb-svl-actions"><button type="button" className="eb-button is-small" onClick={() => setFilling({ kind: "reflection" })}>{data.reflection ? "اكتب تأملًا جديدًا" : "اكتب تأملك"}</button></div>
        </div>
      )}

      {session && <SessionDialog data={data} target={session.target} editing={session.editing} run={run} onClose={() => setSession(null)} />}
      {signing && <SignDialog session={signing} run={run} onClose={() => setSigning(null)} />}
      {applying && <ApplyDialog place={applying} responding={data.applications.some(a => a.applicationId === applying.placeId)} run={run} onClose={() => setApplying(null)} />}
      {filling && (filling.kind === "supervisor" ? data.forms.supervisor : filling.kind === "project" ? data.forms.project : data.forms.reflection) && (
        <FormDialog kind={filling.kind} form={(filling.kind === "supervisor" ? data.forms.supervisor : filling.kind === "project" ? data.forms.project : data.forms.reflection) as SvForm}
          placement={filling.placement} project={filling.project} run={run} onClose={() => setFilling(null)} />
      )}
    </section>
  );
}

function ApplyDialog({ place, responding, run, onClose }: { place: { placeId: string; name: string }; responding: boolean; run: Act; onClose: () => void }) {
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    const r = responding ? await run("application-step", { applicationId: place.placeId, step: "respond", note }) : await run("apply", { placeId: place.placeId, note });
    setBusy(false);
    if (r.ok) onClose(); else setError(r.error);
  };
  return (
    <Dialog open title={(responding ? "الرد على المدرسة — " : "طلب تطوع — ") + place.name} onClose={onClose}
      footer={<><button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void submit()}>{responding ? "أرسل الرد" : "قدّم الطلب"}</button><button type="button" className="eb-button" onClick={onClose}>إلغاء</button></>}>
      <label className="eb-svl-field"><span>{responding ? "المعلومات التي طلبتها المدرسة" : "لماذا اخترت هذا المكان؟ (اختياري)"}</span>
        <textarea className="eb-input" rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      </label>
      {error && <p className="eb-svl-banner is-error" role="alert">{error}</p>}
    </Dialog>
  );
}

function SessionDialog({ data, target, editing, run, onClose }: { data: StudentVolunteer; target: { placementId?: string; projectId?: string }; editing?: SvSession; run: Act; onClose: () => void }) {
  const placeCategories = (data.policy?.categories || []).filter(c => c.kind === "place");
  const [date, setDate] = useState(editing?.date || schoolToday());
  const [start, setStart] = useState(editing?.start || "");
  const [end, setEnd] = useState(editing?.end || "");
  const [category, setCategory] = useState(editing?.categoryCode || placeCategories[0]?.code || "");
  const [description, setDescription] = useState(editing?.description || "");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const idem = useRef(newIdemKey());
  const project = Boolean(target.projectId);
  const save = async (submit: boolean) => {
    setBusy(true); setError("");
    const content = { date, start, end, categoryCode: project ? "Project" : category, description };
    const r = editing ? await run("session-edit", { sessionId: editing.sessionId, version: editing.version, content, submit })
      : await run("session-create", { ...target, content, submit, idemKey: idem.current });
    setBusy(false);
    if (r.ok) onClose(); else setError(r.error);
  };
  return (
    <Dialog open title={editing ? (editing.status === "NeedsCorrection" ? "تصحيح اللقاء" : "إكمال اللقاء") : project ? "لقاء مشروع جماعي" : "لقاء تطوع جديد"} onClose={onClose}
      footer={<>
        <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void save(true)}>{project ? "احفظ وأرسل لمشرف المشروع" : "احفظ وأرسل للتوقيع"}</button>
        {(!editing || editing.status === "Draft") && <button type="button" className="eb-button" disabled={busy} onClick={() => void save(false)}>احفظ مسودة</button>}
        <button type="button" className="eb-button is-ghost" onClick={onClose}>إلغاء</button>
      </>}>
      {editing?.status === "NeedsCorrection" && editing.note && <p className="eb-svl-warn">ملاحظة المدرسة: {editing.note}</p>}
      <div className="eb-svl-grid">
        <label className="eb-svl-field"><span>التاريخ</span><input className="eb-input" type="date" value={date} max={schoolToday()} min={data.center.year.startsOn} onChange={e => setDate(e.target.value)} /></label>
        <label className="eb-svl-field"><span>من الساعة</span><input className="eb-input" type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
        <label className="eb-svl-field"><span>حتى الساعة</span><input className="eb-input" type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
        {!project && (
          <label className="eb-svl-field"><span>فئة الساعات</span>
            <select className="eb-input" value={category} onChange={e => setCategory(e.target.value)}>
              {placeCategories.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </label>
        )}
      </div>
      <label className="eb-svl-field"><span>ماذا فعلت؟</span><textarea className="eb-input" rows={3} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} /></label>
      {error && <p className="eb-svl-banner is-error" role="alert">{error}</p>}
    </Dialog>
  );
}

/** The supervisor's drawing: whole-number points in a 600×200 box, «M x y L x y …» (the server accepts nothing else). Optional. */
function DrawingPad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const drawing = useRef(false);
  const point = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = ref.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(600, Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * 600)));
    const y = Math.max(0, Math.min(200, Math.round(((e.clientY - r.top) / Math.max(1, r.height)) * 200)));
    return x + " " + y;
  };
  return (
    <div className="eb-svl-pad">
      <svg ref={ref} viewBox="0 0 600 200" role="img" aria-label="مساحة التوقيع المرسوم (اختياري)"
        onPointerDown={e => { drawing.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); onChange((value ? value + " " : "") + "M " + point(e) + " L " + point(e)); }}
        onPointerMove={e => { if (drawing.current && value.length < 29000) onChange(value + " L " + point(e)); }}
        onPointerUp={() => { drawing.current = false; }} onPointerLeave={() => { drawing.current = false; }}>
        <path d={value || "M 0 0"} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <button type="button" className="eb-button is-small is-ghost" onClick={() => onChange("")}>امسح التوقيع</button>
    </div>
  );
}

function SignDialog({ session, run, onClose }: { session: SvSession; run: Act; onClose: () => void }) {
  const [name, setName] = useState(""), [code, setCode] = useState(""), [drawing, setDrawing] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    const r = await run("sign", { sessionId: session.sessionId, version: session.version, supervisorName: name, code, drawing });
    setBusy(false);
    setCode("");
    if (r.ok) onClose(); else setError(r.error);
  };
  return (
    <Dialog open title="توقيع المشرف" onClose={onClose}
      footer={<><button type="button" className="eb-button is-primary" disabled={busy || !name.trim() || !codeLooksComplete(code)} onClick={() => void submit()}>أؤكّد اللقاء</button><button type="button" className="eb-button" onClick={onClose}>إلغاء</button></>}>
      <p className="eb-svl-next">سلّم الهاتف لمشرف المكان. اللقاء: <bdi>{session.date}</bdi>، من <bdi>{session.start}</bdi> حتى <bdi>{session.end}</bdi> ({minutesText(session.minutes)}) — {session.placeName}.</p>
      <label className="eb-svl-field"><span>اسم المشرف</span><input className="eb-input" value={name} maxLength={80} autoComplete="off" onChange={e => setName(e.target.value)} /></label>
      <label className="eb-svl-field"><span>رمز المشرف (4 أرقام)</span>
        <input className="eb-input eb-svl-code" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={e => setCode(e.target.value)} />
      </label>
      <p className="eb-svl-muted">الرمز سرّي: يكتبه المشرف بنفسه. خمسة رموز خاطئة توقف التوقيع في هذا المكان ساعة.</p>
      <DrawingPad value={drawing} onChange={setDrawing} />
      {error && <p className="eb-svl-banner is-error" role="alert">{error}</p>}
    </Dialog>
  );
}

function FormDialog({ kind, form, placement, project, run, onClose }: { kind: "supervisor" | "project" | "reflection"; form: SvForm; placement?: SvPlacement; project?: SvProject; run: Act; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [name, setName] = useState(""), [code, setCode] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    const answers = answersOf(form, values);
    const r = kind === "supervisor" ? await run("supervisor-evaluate", { placementId: placement?.placementId, supervisorName: name, code, answers })
      : kind === "project" ? await run("self-evaluate", { projectId: project?.projectId, answers })
      : await run("reflect", { answers });
    setBusy(false);
    setCode("");
    if (r.ok) onClose(); else setError(r.error);
  };
  return (
    <Dialog open size="lg" title={form.title} onClose={onClose}
      footer={<><button type="button" className="eb-button is-primary" disabled={busy || (kind === "supervisor" && (!name.trim() || !codeLooksComplete(code)))} onClick={() => void submit()}>حفظ</button><button type="button" className="eb-button" onClick={onClose}>إلغاء</button></>}>
      {kind === "supervisor" && <p className="eb-svl-next">يعبّئ مشرف «{placement?.placeName}» هذا التقييم على هاتفك، ويثبّته برمزه.</p>}
      {form.criteria.map(c => (
        <fieldset key={c.id} className="eb-svl-criterion">
          <legend>{c.label}{c.required === false ? " (اختياري)" : ""}</legend>
          {c.type === "scale" ? (
            <div className="eb-svl-scale" role="radiogroup">
              {Array.from({ length: c.max || 3 }, (_, i) => String(i + 1)).map(v => (
                <label key={v}><input type="radio" name={"svl-" + c.id} value={v} checked={values[c.id] === v} onChange={() => setValues({ ...values, [c.id]: v })} /> {v}</label>
              ))}
            </div>
          ) : <textarea className="eb-input" rows={kind === "reflection" ? 5 : 3} maxLength={kind === "reflection" ? 2000 : 1000} value={values[c.id] || ""} onChange={e => setValues({ ...values, [c.id]: e.target.value })} />}
        </fieldset>
      ))}
      {kind === "supervisor" && (
        <div className="eb-svl-grid">
          <label className="eb-svl-field"><span>اسم المشرف</span><input className="eb-input" value={name} maxLength={80} autoComplete="off" onChange={e => setName(e.target.value)} /></label>
          <label className="eb-svl-field"><span>رمز المشرف (4 أرقام)</span><input className="eb-input eb-svl-code" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={e => setCode(e.target.value)} /></label>
        </div>
      )}
      {error && <p className="eb-svl-banner is-error" role="alert">{error}</p>}
    </Dialog>
  );
}

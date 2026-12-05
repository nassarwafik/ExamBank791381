import { useEffect, useMemo, useState } from "react";
import Dialog from "../ui/Dialog";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, volunteerApi, type SessionDetail, type SessionRow, type StudentSessions, type VolunteerScopeRef } from "./volunteerApi";
import { ATTEST_METHOD, HINT, PLACEMENT_KIND, PLACEMENT_STATUS, SESSION_STATUS, label, minutesAsHours } from "./volunteerText";

/**
 * TV9 — «تطوعي+»: the sessions of a scope (GET /api/volunteer-sessions; design record §5.5.3, §5.6).
 *   the officer             verifies, holds for a check, returns to the student or rejects — one at a time after opening it (the
 *                           drawing, the supervisor's written name, the place's supervisor and phone, the hints), or several «attested»
 *                           sessions at once (each through the SAME verify on the server; one refusal stops no other);
 *   the project supervisor  confirms the project's sessions FROM THEIR ACCOUNT (never the officer: who attests is not who verifies);
 *   the homeroom teacher    reads.
 * ONLY VERIFIED HOURS COUNT; the server decides every step and refuses a stale one (the session's version).
 */
const WAITING_SCHOOL = new Set(["SupervisorAttested", "SchoolUnderReview"]);
const sessionKey = (s: { studentId: string; sessionId: string }) => s.studentId + "|" + s.sessionId;
type Filter = "action" | "all" | string;

export default function VolunteerSessions({ token, scopeRef, run, onChanged }: {
  token: string; scopeRef: VolunteerScopeRef; run: <T>(action: () => Promise<T>) => Promise<T>; onChanged?: () => void;
}) {
  const role = scopeRef.scope;
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [filter, setFilter] = useState<Filter>(role === "class" ? "all" : "action");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<{ studentId: string; sessionId: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    volunteerApi.sessions(token, scopeRef).then(r => { if (live) { setRows(r.sessions); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل الساعات.")); });
    return () => { live = false; };
  }, [token, scopeRef, nonce]);
  const reload = () => { setNonce(n => n + 1); onChanged?.(); };

  const needsMe = (s: SessionRow) => (role === "center" ? WAITING_SCHOOL.has(s.status) : role === "project" ? s.status === "Submitted" : false);
  const shown = (rows || []).filter(s => filter === "all" ? true : filter === "action" ? needsMe(s) : s.status === filter);
  const statuses = useMemo(() => [...new Set((rows || []).map(s => s.status))], [rows]);
  const verifiable = shown.filter(s => role === "center" && WAITING_SCHOOL.has(s.status));

  async function bulkVerify() {
    const items = (rows || []).filter(s => picked.has(sessionKey(s)) && WAITING_SCHOOL.has(s.status)).map(s => ({ studentId: s.studentId, sessionId: s.sessionId, version: s.version }));
    if (!items.length || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await run(() => volunteerApi.bulkVerify(token, scopeRef.centerId, items));
      const refused = r.results.filter(x => !x.ok).length;
      setNotice("اعتُمدت " + r.verified + " من " + items.length + (refused ? ". لم تُعتمد " + refused + ": تغيّرت أو لا تستوفي شرط الاعتماد — افتحها للفحص." : "."));
      setPicked(new Set()); reload();
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر الاعتماد.")); }
    finally { setBusy(false); }
  }

  async function attest(s: SessionRow) {
    if (busy || !scopeRef.projectId) return;
    setBusy(true); setError(""); setNotice("");
    try { await volunteerApi.attest(token, scopeRef.centerId, { projectId: scopeRef.projectId, studentId: s.studentId, sessionId: s.sessionId, version: s.version }); setNotice("أُكّدت ساعات " + s.studentName + ". تنتقل الآن إلى مسؤول التطوع للاعتماد."); reload(); }
    catch (e) { setError(errorText(e, "تعذّر التأكيد.")); }
    finally { setBusy(false); }
  }

  if (error && !rows) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!rows) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;

  return (
    <section className="eb-vt-section" aria-label="الساعات">
      <div className="eb-vt-tools">
        <label className="eb-vt-field is-inline"><span>عرض</span>
          <select value={filter} onChange={e => { setFilter(e.target.value); setPicked(new Set()); }}>
            {role !== "class" && <option value="action">{role === "center" ? "بانتظار اعتماد المدرسة" : "بانتظار تأكيدك"}</option>}
            <option value="all">كل الساعات</option>
            {statuses.map(s => <option key={s} value={s}>{label(SESSION_STATUS, s)}</option>)}
          </select>
        </label>
        {role === "center" && verifiable.length > 0 && (
          <>
            <button type="button" className="eb-button" onClick={() => setPicked(new Set(verifiable.map(sessionKey)))}>تحديد كل المعروض ({verifiable.length})</button>
            <button type="button" className="eb-button is-primary" disabled={busy || picked.size === 0} onClick={() => void bulkVerify()}>اعتماد المحدَّد ({picked.size})</button>
          </>
        )}
      </div>
      {role === "center" && <p className="eb-vt-hint">قبل الاعتماد افتح الساعة: قارن التوقيع والاسم بمشرف المكان، واتصل به عند الشك. الساعة لا تُحسب إلا بعد اعتمادك.</p>}
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}
      {shown.length === 0 ? <p className="eb-vt-hint">{filter === "action" ? "لا ساعات تنتظرك الآن." : "لا ساعات."}</p> : (
        <div className="eb-vt-scroll">
          <table className="eb-vt-table">
            <caption className="eb-vt-hint">{shown.length} ساعة/جلسة</caption>
            <thead><tr>{role === "center" && <th scope="col"><span className="eb-vt-sr">تحديد</span></th>}<th scope="col">الطالب</th><th scope="col">المكان / المشروع</th><th scope="col">التاريخ</th><th scope="col">الساعات</th><th scope="col">الحالة</th><th scope="col">التوقيع</th><th scope="col"><span className="eb-vt-sr">إجراء</span></th></tr></thead>
            <tbody>
              {shown.map(s => {
                const key = sessionKey(s);
                return (
                  <tr key={key}>
                    {role === "center" && <td>{WAITING_SCHOOL.has(s.status) && <input type="checkbox" aria-label={"تحديد ساعات " + s.studentName + " " + s.date} checked={picked.has(key)} onChange={e => setPicked(prev => { const n = new Set(prev); if (e.target.checked) n.add(key); else n.delete(key); return n; })} />}</td>}
                    <td><bdi>{s.studentName}</bdi>{s.className && <div className="eb-vt-hint"><bdi>{s.className}</bdi></div>}</td>
                    <td><bdi>{s.kind === "project" ? "مشروع جماعي" : s.placeName || "—"}</bdi></td>
                    <td><bdi dir="ltr">{s.date}</bdi><div className="eb-vt-hint"><bdi dir="ltr">{s.start}–{s.end}</bdi></div></td>
                    <td><bdi dir="ltr">{minutesAsHours(s.minutes)}</bdi></td>
                    <td>{label(SESSION_STATUS, s.status)}</td>
                    <td>{s.attestation ? <>{label(ATTEST_METHOD, s.attestation.method)}{s.attestation.supervisorName && <div className="eb-vt-hint"><bdi>{s.attestation.supervisorName}</bdi></div>}</> : "—"}
                      {s.hints && s.hints.length > 0 && <div><span className="eb-vt-badge is-warn">يستحق اتصالًا</span></div>}</td>
                    <td>
                      {role === "center" && <button type="button" className="eb-vt-link" onClick={() => setOpen({ studentId: s.studentId, sessionId: s.sessionId })} aria-label={"فتح ساعات " + s.studentName + " " + s.date}>فتح</button>}
                      {role === "project" && s.status === "Submitted" && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void attest(s)} aria-label={"تأكيد ساعات " + s.studentName + " " + s.date}>تأكيد</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {open && <SessionDialog token={token} scopeRef={scopeRef} target={open} run={run} onClose={() => setOpen(null)} onDone={text => { setOpen(null); setNotice(text); reload(); }} />}
    </section>
  );
}

const STEP_TEXT: Record<string, { label: string; done: string; note: boolean }> = {
  verify: { label: "اعتماد", done: "اعتُمدت الساعات.", note: false },
  hold: { label: "إيقاف للفحص", done: "أوقفت الساعات للفحص.", note: false },
  return: { label: "إعادة للطالب للتصحيح", done: "أُعيدت الساعات للطالب.", note: true },
  reject: { label: "رفض", done: "رُفضت الساعات.", note: true }
};
const STEPS_FROM: Record<string, Array<keyof typeof STEP_TEXT>> = {
  SupervisorAttested: ["verify", "hold", "return", "reject"], SchoolUnderReview: ["verify", "return", "reject"], Submitted: ["return", "reject"]
};

/** One student's session, opened by the officer: what the supervisor attested and the hints, then a step. */
function SessionDialog({ token, scopeRef, target, run, onClose, onDone }: {
  token: string; scopeRef: VolunteerScopeRef; target: { studentId: string; sessionId: string }; run: <T>(action: () => Promise<T>) => Promise<T>;
  onClose: () => void; onDone: (text: string) => void;
}) {
  const [data, setData] = useState<StudentSessions | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    volunteerApi.studentSessions(token, scopeRef, target.studentId).then(r => { if (live) setData(r); }, e => { if (live) setError(errorText(e, "تعذّر تحميل ساعات الطالب.")); });
    return () => { live = false; };
  }, [token, scopeRef, target.studentId]);
  const s: SessionDetail | undefined = data?.sessions.find(x => x.sessionId === target.sessionId);
  const placement = s && data ? data.placements.find(p => p.placeId === s.placeId && p.status === "Active") : undefined;

  async function step(name: keyof typeof STEP_TEXT) {
    if (!s || busy) return;
    const t = STEP_TEXT[name];
    if (t.note && !note.trim()) { setError("اكتب سببًا يراه الطالب."); return; }
    setBusy(true); setError("");
    try { await run(() => volunteerApi.sessionStep(token, scopeRef.centerId, { studentId: target.studentId, sessionId: s.sessionId, version: s.version, step: name as "hold" | "verify" | "reject" | "return", note: note.trim() })); onDone(t.done); }
    catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر تنفيذ الخطوة.")); }
    finally { setBusy(false); }
  }

  const current = s?.attestations?.find(a => a.current);
  return (
    <Dialog open title={data ? "ساعات " + data.student.studentName : "ساعات الطالب"} onClose={onClose} size="md">
      {!data && !error && <p className="eb-muted" role="status">جارٍ التحميل...</p>}
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {data && !s && <p className="eb-vt-hint">لم تعد هذه الساعات موجودة.</p>}
      {s && (
        <div className="eb-vt-page">
          <dl className="eb-vt-stats">
            <div><dt>المكان</dt><dd><bdi>{s.kind === "project" ? "مشروع جماعي" : s.placeName || "—"}</bdi></dd></div>
            <div><dt>التاريخ</dt><dd><bdi dir="ltr">{s.date} {s.start}–{s.end}</bdi></dd></div>
            <div><dt>الساعات</dt><dd><bdi dir="ltr">{minutesAsHours(s.minutes)}</bdi></dd></div>
            <div><dt>الحالة</dt><dd>{label(SESSION_STATUS, s.status)}</dd></div>
          </dl>
          {s.description && <p><strong>ما قام به الطالب: </strong><bdi>{s.description}</bdi></p>}
          {placement && <p className="eb-vt-hint">{label(PLACEMENT_KIND, placement.kind)} — {label(PLACEMENT_STATUS, placement.status)}</p>}
          {s.kind === "place" && !placement && <p className="eb-vt-warning">لا تنسيب فعّالًا لهذا الطالب في هذا المكان: لا يمكن اعتماد الساعات.</p>}
          {placement && placement.kind === "Provisional" && <p className="eb-vt-warning">التنسيب مؤقت: تُعتمد الساعات بعد اعتماد المكان وتثبيت التنسيب.</p>}
          {s.placeSupervisor && (
            <p>مشرف المكان: <bdi>{s.placeSupervisor.name || "—"}</bdi>{s.placeSupervisor.phone && <> — <a href={"tel:" + s.placeSupervisor.phone} dir="ltr">{s.placeSupervisor.phone}</a></>}</p>
          )}
          {current ? (
            <figure className="eb-vt-page" aria-label="توقيع المشرف">
              <figcaption>{label(ATTEST_METHOD, current.method)}{current.supervisorName && <> — الاسم المكتوب: <strong><bdi>{current.supervisorName}</bdi></strong></>} — <bdi dir="ltr">{current.at.slice(0, 16).replace("T", " ")}</bdi></figcaption>
              {current.drawing && <svg className="eb-vt-drawing" viewBox="0 0 600 200" role="img" aria-label="التوقيع المرسوم"><path d={current.drawing} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </figure>
          ) : <p className="eb-vt-hint">لا توقيع لهذه النسخة من الساعات.</p>}
          {s.hints && s.hints.length > 0 && (
            <div className="eb-vt-warning" role="note"><strong>يستحق اتصالًا بالمشرف:</strong><ul>{s.hints.map(h => <li key={h}>{label(HINT, h)}</li>)}</ul></div>
          )}
          {(STEPS_FROM[s.status] || []).length > 0 && (
            <>
              <label className="eb-vt-field"><span>ملاحظة للطالب (مطلوبة عند الإعادة أو الرفض)</span><textarea value={note} maxLength={300} onChange={e => setNote(e.target.value)} /></label>
              <div className="eb-vt-actions">
                {(STEPS_FROM[s.status] || []).map(name => (
                  <button key={name} type="button" className={"eb-button" + (name === "verify" ? " is-primary" : "")} disabled={busy} onClick={() => void step(name)}>{STEP_TEXT[name].label}</button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

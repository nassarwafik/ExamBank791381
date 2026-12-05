import { useEffect, useState } from "react";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, volunteerApi, type ApplicationRow, type ApplicationsView, type PlacementRow } from "./volunteerApi";
import { APPLICATION_STATUS, GRADE, PLACEMENT_KIND, PLACEMENT_STATUS, label, shortDate } from "./volunteerText";

/**
 * TV9 — «تطوعي+»: the officer decides the students' applications and manages the placements (GET /api/volunteer-applications;
 * design record §5.5.2). Approving needs every active application requirement checked (the server says which are missing) and a free
 * seat; the placement is Official at an approved place, Provisional under the center's policy. Rejecting and asking for information
 * need a note the student reads. The server decides every step.
 */
const OPEN = new Set(["Submitted", "NeedsInformation"]);

export default function VolunteerApplications({ token, centerId, run }: { token: string; centerId: string; run: <T>(action: () => Promise<T>) => Promise<T> }) {
  const [view, setView] = useState<ApplicationsView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    volunteerApi.applications(token, centerId).then(r => { if (live) { setView(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل الطلبات.")); });
    return () => { live = false; };
  }, [token, centerId, nonce]);

  async function act(call: () => Promise<unknown>, done: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await run(call); setNotice(done); setNonce(n => n + 1); }
    catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر تنفيذ الإجراء.")); }
    finally { setBusy(false); }
  }

  if (error && !view) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!view) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const apps = view.applications.filter(a => !onlyOpen || OPEN.has(a.status));
  const reqTitle = (id: string) => (view.requirements.find(r => r.requirementId === id) || { title: id }).title;
  const placements = view.placements.filter(p => p.status === "Active");

  return (
    <div className="eb-vt-page">
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}
      <section className="eb-vt-section" aria-labelledby="eb-vt-apps-title">
        <div className="eb-vt-tools">
          <h3 id="eb-vt-apps-title">طلبات التطوع</h3>
          <label className="eb-vt-field is-inline"><span>عرض</span>
            <select value={onlyOpen ? "open" : "all"} onChange={e => setOnlyOpen(e.target.value === "open")}><option value="open">الطلبات المفتوحة</option><option value="all">كل الطلبات</option></select>
          </label>
        </div>
        {apps.length === 0 ? <p className="eb-vt-hint">{onlyOpen ? "لا طلبات تنتظر قرارك." : "لا طلبات."}</p> : (
          <ul className="eb-vt-list">
            {apps.map(a => <ApplicationCard key={a.studentId + a.applicationId} a={a} busy={busy} reqTitle={reqTitle} methods={view.checkMethods}
              onCheck={(requirementId, method, note) => act(() => volunteerApi.applicationCheck(token, centerId, { studentId: a.studentId, applicationId: a.applicationId, requirementId, method, note }), "سُجّل الفحص.")}
              onDecide={(decision, note) => act(() => volunteerApi.decide(token, centerId, { studentId: a.studentId, applicationId: a.applicationId, decision, note }),
                decision === "approve" ? "قُبل الطلب وأُنشئ التنسيب." : decision === "reject" ? "رُفض الطلب." : "طُلبت معلومات من الطالب.")} />)}
          </ul>
        )}
      </section>

      <section className="eb-vt-section" aria-labelledby="eb-vt-placements-title">
        <h3 id="eb-vt-placements-title">التنسيبات الفعّالة</h3>
        {placements.length === 0 ? <p className="eb-vt-hint">لا تنسيبات فعّالة.</p> : (
          <ul className="eb-vt-list">
            {placements.map(p => <PlacementCard key={p.studentId + p.placementId} p={p} busy={busy}
              onConfirm={() => act(() => volunteerApi.confirmPlacement(token, centerId, p.studentId, p.placementId), "ثُبّت التنسيب رسميًّا.")}
              onEnd={reason => act(() => volunteerApi.endPlacement(token, centerId, p.studentId, p.placementId, reason), "أُنهي التنسيب. الساعات المعتمدة محفوظة.")} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function ApplicationCard({ a, busy, reqTitle, methods, onCheck, onDecide }: {
  a: ApplicationRow; busy: boolean; reqTitle: (id: string) => string; methods: Record<string, string>;
  onCheck: (requirementId: string, method: string, note: string) => void; onDecide: (decision: "approve" | "reject" | "request-info", note: string) => void;
}) {
  const [note, setNote] = useState("");
  const [checking, setChecking] = useState("");
  const [method, setMethod] = useState(Object.keys(methods)[0] || "inPerson");
  const [checkNote, setCheckNote] = useState("");
  const [problem, setProblem] = useState("");
  const open = OPEN.has(a.status);
  const decide = (d: "approve" | "reject" | "request-info") => {
    if (d !== "approve" && !note.trim()) { setProblem("اكتب ملاحظة يقرؤها الطالب."); return; }
    setProblem(""); onDecide(d, note.trim());
  };
  return (
    <li className="eb-vt-item" aria-label={"طلب " + a.studentName}>
      <div className="eb-vt-item-head">
        <strong><bdi>{a.studentName}</bdi> — <bdi>{a.placeName || "مكان"}</bdi></strong>
        <span className="eb-vt-badge">{label(APPLICATION_STATUS, a.status)}</span>
      </div>
      <p className="eb-vt-hint"><bdi>{a.className || ""}</bdi> — الصف {GRADE[a.gradeLevel] || a.gradeLevel} — قُدّم <bdi dir="ltr">{shortDate(a.createdAt)}</bdi></p>
      {a.note && <p>ملاحظة الطالب: <bdi>{a.note}</bdi></p>}
      {open && a.missing.length > 0 && (
        <div className="eb-vt-warning" role="note">متطلبات لم تُفحص بعد (لا يُقبل الطلب قبلها):
          <ul>{a.missing.map(id => (
            <li key={id}><bdi>{reqTitle(id)}</bdi> {checking !== id && <button type="button" className="eb-vt-link" disabled={busy} onClick={() => { setChecking(id); setCheckNote(""); }}>تسجيل الفحص</button>}</li>
          ))}</ul>
        </div>
      )}
      {checking && (
        <form className="eb-vt-tools" aria-label={"فحص " + reqTitle(checking)} onSubmit={e => { e.preventDefault(); onCheck(checking, method, checkNote.trim()); setChecking(""); }}>
          <label className="eb-vt-field is-inline"><span>طريقة الفحص</span><select value={method} onChange={e => setMethod(e.target.value)}>{Object.entries(methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="eb-vt-field is-inline"><span>ملاحظة</span><input type="text" value={checkNote} maxLength={300} onChange={e => setCheckNote(e.target.value)} /></label>
          <button type="submit" className="eb-button" disabled={busy}>حفظ الفحص</button>
          <button type="button" className="eb-button is-quiet" onClick={() => setChecking("")}>إلغاء</button>
        </form>
      )}
      {open && (
        <>
          <label className="eb-vt-field"><span>ملاحظة للطالب (مطلوبة عند الرفض أو طلب معلومات)</span><input type="text" value={note} maxLength={300} onChange={e => setNote(e.target.value)} /></label>
          {problem && <p className="eb-vt-error" role="alert">{problem}</p>}
          <div className="eb-vt-actions">
            <button type="button" className="eb-button is-primary" disabled={busy || a.missing.length > 0} onClick={() => decide("approve")}>قبول</button>
            {a.status !== "NeedsInformation" && <button type="button" className="eb-button" disabled={busy} onClick={() => decide("request-info")}>طلب معلومات</button>}
            <button type="button" className="eb-button" disabled={busy} onClick={() => decide("reject")}>رفض</button>
          </div>
        </>
      )}
      {!open && a.decisionNote && <p className="eb-vt-hint">ملاحظة القرار: <bdi>{a.decisionNote}</bdi></p>}
    </li>
  );
}

function PlacementCard({ p, busy, onConfirm, onEnd }: { p: PlacementRow; busy: boolean; onConfirm: () => void; onEnd: (reason: string) => void }) {
  const [ending, setEnding] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <li className="eb-vt-item" aria-label={"تنسيب " + p.studentName}>
      <div className="eb-vt-item-head">
        <strong><bdi>{p.studentName}</bdi> — <bdi>{p.placeName}</bdi></strong>
        <span className={"eb-vt-badge" + (p.kind === "Official" ? " is-good" : " is-warn")}>{label(PLACEMENT_KIND, p.kind)} — {label(PLACEMENT_STATUS, p.status)}</span>
      </div>
      <p className="eb-vt-hint">منذ <bdi dir="ltr">{p.startedOn}</bdi></p>
      {ending ? (
        <form className="eb-vt-tools" onSubmit={e => { e.preventDefault(); if (reason.trim()) { onEnd(reason.trim()); setEnding(false); } }} aria-label={"إنهاء تنسيب " + p.studentName}>
          <label className="eb-vt-field is-inline"><span>سبب الإنهاء</span><input type="text" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} /></label>
          <button type="submit" className="eb-button" disabled={busy || !reason.trim()}>إنهاء التنسيب</button>
          <button type="button" className="eb-button is-quiet" onClick={() => setEnding(false)}>إلغاء</button>
        </form>
      ) : (
        <div className="eb-vt-actions">
          {p.kind === "Provisional" && <button type="button" className="eb-button is-primary" disabled={busy} onClick={onConfirm}>تثبيت رسميًّا</button>}
          <button type="button" className="eb-button" disabled={busy} onClick={() => { setReason(""); setEnding(true); }}>إنهاء</button>
        </div>
      )}
    </li>
  );
}

import { useEffect, useState } from "react";
import Dialog from "../ui/Dialog";
import { downloadXlsx, type XlsxCell } from "../reports/xlsx";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, volunteerApi, type HoursSummary, type ReportRow, type ReportView, type SheetView, type VolunteerScopeRef } from "./volunteerApi";
import { BAND, GRADE, PLACEMENT_KIND, PLACEMENT_STATUS, hoursText, label, minutesAsHours } from "./volunteerText";

/**
 * TV9 — «تطوعي+»: the reports of a scope (GET /api/volunteer-reports; design record §5.9). Every number is the server's ONE hours
 * computation (the student's tab shows the same). No identity number on screen or in the ordinary Excel file.
 *   the officer             the center; «ملف الوزارة» (owner decision ق4): WITH the identity numbers, a second factor of the last ten minutes,
 *                           recorded by the server BEFORE a student is read — the file is built here and never kept;
 *   the homeroom teacher    the class.
 * A student's sheet (printable): the verified sessions, the placements, the evaluations and the reflection.
 */
const completeText = (s: HoursSummary) => (s.policyVersion === null ? "لا سياسة" : s.mandatoryComplete ? "استوفى" : "لم يستوفِ بعد");
const excellenceText = (s: HoursSummary) => (s.excellence === null ? "—" : s.excellence ? "استوفى" : "لم يستوفِ");

function rowsForExcel(view: ReportView, identity: boolean): XlsxCell[][] {
  const cats = view.policy ? view.policy.categories : [];
  const head: XlsxCell[] = [...(identity ? ["رقم الهوية"] : []), "الطالب", "الصف", "الطبقة", ...cats.map(c => c.label + " (ساعات معتمدة)"), "مجموع الساعات المعتمدة", "الساعات الإلزامية", "استيفاء الإلزامي", "مسار التميّز", "بانتظار المدرسة (ساعات)"];
  const body = view.rows.map(r => [
    ...(identity ? [r.identityNumber || ""] : []), r.studentName, r.className, GRADE[r.gradeLevel] || String(r.gradeLevel),
    ...cats.map(c => { const x = r.summary.categories.find(y => y.code === c.code); return x ? x.verifiedHours : 0; }),
    r.summary.totals.verifiedHours, r.summary.totals.requiredMandatoryHours, completeText(r.summary), excellenceText(r.summary), r.summary.totals.schoolHours
  ]);
  return [[view.center.label + " — " + view.center.year.label], head, ...body];
}

export default function VolunteerReports({ token, scopeRef, scopeLabel, run }: { token: string; scopeRef: VolunteerScopeRef; scopeLabel: string; run: <T>(action: () => Promise<T>) => Promise<T> }) {
  const officer = scopeRef.scope === "center";
  const [view, setView] = useState<ReportView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [sheetOf, setSheetOf] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);

  useEffect(() => {
    let live = true;
    volunteerApi.report(token, scopeRef).then(r => { if (live) { setView(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل التقرير.")); });
    return () => { live = false; };
  }, [token, scopeRef, nonce]);

  async function ministry() {
    if (busy) return;
    setAsking(false); setBusy(true); setError(""); setNotice("");
    try {
      const r = await run(() => volunteerApi.ministry(token, scopeRef.centerId));
      downloadXlsx("tatawwui-ministry-" + r.center.year.label + ".xlsx", rowsForExcel(r, true), { sheetName: "التطوع", rtl: true, boldRows: [0, 1] });
      setNotice("نُزّل ملف الوزارة (" + r.rows.length + " طالبًا). سُجّل التنزيل في سجل التدقيق. احفظ الملف في مكان آمن واحذفه بعد إرساله.");
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر تجهيز ملف الوزارة.")); }
    finally { setBusy(false); }
  }

  if (error && !view) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!view) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const c = view.counts;
  const rows = onlyOpen ? view.rows.filter(r => !r.summary.mandatoryComplete) : view.rows;

  return (
    <section className="eb-vt-section" aria-label={"تقرير " + scopeLabel}>
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}
      {!view.policy && <p className="eb-vt-warning">لم تُنشر سياسة ساعات بعد: لا متطلبات يُقاس بها الاستيفاء.</p>}
      <dl className="eb-vt-stats">
        <div><dt>الطلاب</dt><dd><bdi dir="ltr">{c.students}</bdi></dd></div>
        <div><dt>استوفوا الإلزامي</dt><dd><bdi dir="ltr">{c.complete}</bdi></dd></div>
        <div><dt>مسار التميّز</dt><dd><bdi dir="ltr">{c.excellence}</bdi></dd></div>
        <div><dt>بلا تنسيب فعّال</dt><dd><bdi dir="ltr">{c.withoutPlacement}</bdi></dd></div>
        <div><dt>ساعات بانتظار المدرسة</dt><dd><bdi dir="ltr">{c.waitingSchool}</bdi></dd></div>
        <div><dt>طلبات مفتوحة</dt><dd><bdi dir="ltr">{c.waitingApplications}</bdi></dd></div>
        <div><dt>مجموع الساعات المعتمدة</dt><dd><bdi dir="ltr">{hoursText(c.verifiedHours)}</bdi></dd></div>
      </dl>
      <div className="eb-vt-tools">
        <label><input type="checkbox" checked={onlyOpen} onChange={e => setOnlyOpen(e.target.checked)} /> من لم يستوفِ الإلزامي فقط</label>
        <button type="button" className="eb-button" onClick={() => downloadXlsx("tatawwui-" + scopeLabel.replace(/[^\p{L}\p{N}]+/gu, "-") + ".xlsx", rowsForExcel(view, false), { sheetName: "التطوع", rtl: true, boldRows: [0, 1] })}>تنزيل Excel</button>
        <button type="button" className="eb-button" onClick={() => window.print()}>طباعة</button>
        {officer && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => setAsking(true)}>ملف الوزارة (مع أرقام الهوية)</button>}
      </div>
      {asking && (
        <div className="eb-vt-warning" role="group" aria-label="تأكيد ملف الوزارة">
          <p>ملف الوزارة يحوي أرقام هوية كل طلاب المركز. يُطلب له تحقق بخطوتين حديث، ويُسجَّل التنزيل باسمك في سجل التدقيق قبل قراءة أي طالب.</p>
          <div className="eb-vt-actions">
            <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void ministry()}>تنزيل الملف</button>
            <button type="button" className="eb-button is-quiet" onClick={() => setAsking(false)}>إلغاء</button>
          </div>
        </div>
      )}
      {rows.length === 0 ? <p className="eb-vt-hint">لا طلاب.</p> : (
        <div className="eb-vt-scroll">
          <table className="eb-vt-table">
            <thead><tr>
              <th scope="col">الطالب</th>{officer && <th scope="col">الصف</th>}
              {(view.policy ? view.policy.categories : []).map(k => <th key={k.code} scope="col"><bdi>{k.label}</bdi></th>)}
              <th scope="col">المعتمد</th><th scope="col">الإلزامي</th><th scope="col">التميّز</th><th scope="col">بانتظار</th><th scope="col">التنسيب</th><th scope="col">التقييمات</th>
            </tr></thead>
            <tbody>{rows.map(r => <ReportLine key={r.studentId} r={r} officer={officer} categories={view.policy ? view.policy.categories.map(k => k.code) : []} onOpen={() => setSheetOf(r.studentId)} />)}</tbody>
          </table>
        </div>
      )}
      {sheetOf && <SheetDialog token={token} scopeRef={scopeRef} studentId={sheetOf} onClose={() => setSheetOf("")} />}
    </section>
  );
}

function ReportLine({ r, officer, categories, onOpen }: { r: ReportRow; officer: boolean; categories: string[]; onOpen: () => void }) {
  const cat = (code: string) => r.summary.categories.find(x => x.code === code);
  const waiting = [r.waiting.school && r.waiting.school + " للمدرسة", r.waiting.supervisor && r.waiting.supervisor + " للمشرف", r.waiting.student && r.waiting.student + " للطالب"].filter(Boolean).join("، ");
  const bands = [r.evaluations.supervisor && "المشرف: " + label(BAND, r.evaluations.supervisor), r.evaluations.project && "المشروع: " + label(BAND, r.evaluations.project), r.evaluations.reflectionEval && "التأمل: " + label(BAND, r.evaluations.reflectionEval)].filter(Boolean);
  return (
    <tr>
      <th scope="row"><button type="button" className="eb-vt-link" onClick={onOpen} aria-label={"بطاقة " + r.studentName}><bdi>{r.studentName}</bdi></button></th>
      {officer && <td><bdi>{r.className}</bdi></td>}
      {categories.map(code => { const x = cat(code); return <td key={code}>{x ? <><bdi dir="ltr">{hoursText(x.verifiedHours)}</bdi>{x.requiredHours !== null && <> / <bdi dir="ltr">{x.requiredHours}</bdi></>}</> : "—"}</td>; })}
      <td><bdi dir="ltr">{hoursText(r.summary.totals.verifiedHours)}</bdi></td>
      <td><span className={"eb-vt-badge" + (r.summary.mandatoryComplete ? " is-good" : "")}>{completeText(r.summary)}</span></td>
      <td>{excellenceText(r.summary)}</td>
      <td>{waiting || "—"}</td>
      <td>{r.placements.length ? r.placements.map(p => <div key={p.placementId}><bdi>{p.placeName}</bdi> <small className="eb-vt-hint">({label(PLACEMENT_KIND, p.kind)})</small></div>) : <span className="eb-vt-badge is-warn">بلا تنسيب</span>}</td>
      <td>{bands.length ? bands.map(b => <div key={String(b)}>{b}</div>) : "—"}{!r.reflected && <div className="eb-vt-hint">لم يكتب التأمل</div>}</td>
    </tr>
  );
}

function SheetDialog({ token, scopeRef, studentId, onClose }: { token: string; scopeRef: VolunteerScopeRef; studentId: string; onClose: () => void }) {
  const [view, setView] = useState<SheetView | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    volunteerApi.sheet(token, scopeRef, studentId).then(r => { if (live) setView(r); }, e => { if (live) setError(errorText(e, "تعذّر تحميل بطاقة الطالب.")); });
    return () => { live = false; };
  }, [token, scopeRef, studentId]);
  const s = view?.sheet;
  return (
    <Dialog open title={s ? "بطاقة التطوع: " + s.studentName : "بطاقة التطوع"} onClose={onClose} size="lg"
      footer={<><button type="button" className="eb-button" onClick={() => window.print()}>طباعة</button><button type="button" className="eb-button is-primary" onClick={onClose}>إغلاق</button></>}>
      {!view && !error && <p className="eb-muted" role="status">جارٍ التحميل...</p>}
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {s && view && (
        <div className="eb-vt-page">
          <p><bdi>{view.center.label}</bdi> — السنة <bdi dir="ltr">{view.center.year.label}</bdi> — الصف {GRADE[s.gradeLevel]}</p>
          <div className="eb-vt-scroll">
            <table className="eb-vt-table">
              <thead><tr><th scope="col">المجال</th><th scope="col">معتمد</th><th scope="col">المطلوب</th><th scope="col">الحالة</th></tr></thead>
              <tbody>{s.summary.categories.map(k => (
                <tr key={k.code}><th scope="row"><bdi>{k.label}</bdi></th><td><bdi dir="ltr">{hoursText(k.verifiedHours)}</bdi></td>
                  <td>{k.requiredHours === null ? "—" : <><bdi dir="ltr">{k.requiredHours}</bdi> {k.mandatory ? "(إلزامي)" : "(للتميّز)"}</>}</td>
                  <td>{k.complete === null ? "—" : k.complete ? "استوفى" : "لم يستوفِ"}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p><strong>الإلزامي:</strong> {completeText(s.summary)} — <strong>مسار التميّز:</strong> {excellenceText(s.summary)}</p>
          <h4>التنسيبات</h4>
          {s.placements.length === 0 ? <p className="eb-vt-hint">لا تنسيبات.</p> : <ul>{s.placements.map(p => <li key={p.placementId}><bdi>{p.placeName}</bdi> — {label(PLACEMENT_KIND, p.kind)} — {label(PLACEMENT_STATUS, p.status)} <bdi dir="ltr">{p.startedOn}{p.endedOn ? " – " + p.endedOn : ""}</bdi></li>)}</ul>}
          <h4>الساعات المعتمدة</h4>
          {s.sessions.length === 0 ? <p className="eb-vt-hint">لا ساعات معتمدة بعد.</p> : (
            <div className="eb-vt-scroll"><table className="eb-vt-table">
              <thead><tr><th scope="col">التاريخ</th><th scope="col">المكان</th><th scope="col">الساعات</th><th scope="col">النشاط</th></tr></thead>
              <tbody>{s.sessions.map(x => <tr key={x.sessionId}><td><bdi dir="ltr">{x.date} {x.start}–{x.end}</bdi></td><td><bdi>{x.kind === "project" ? "مشروع جماعي" : x.placeName}</bdi></td><td><bdi dir="ltr">{minutesAsHours(x.minutes)}</bdi></td><td><bdi>{x.description}</bdi></td></tr>)}</tbody>
            </table></div>
          )}
          <h4>التقييمات</h4>
          <ul>
            <li>تقييم المشرف: {s.evaluations.supervisor?.result ? label(BAND, s.evaluations.supervisor.result.band) : "—"}</li>
            <li>التقييم الذاتي للمشروع: {s.evaluations.project?.result ? label(BAND, s.evaluations.project.result.band) : "—"}</li>
            <li>تقييم المربّي للتأمل: {s.evaluations.reflectionEval?.result ? label(BAND, s.evaluations.reflectionEval.result.band) : "—"}</li>
          </ul>
          <p>{s.reflection ? "كتب الطالب التأمل." : "لم يكتب الطالب التأمل بعد."}</p>
        </div>
      )}
    </Dialog>
  );
}

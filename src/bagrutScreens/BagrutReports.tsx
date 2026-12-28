import { useEffect, useRef, useState } from "react";
import { errorText } from "../userFacingErrors";
import { printReport } from "../reports/printReport";
import { exportFilename, exportRows } from "../reports/reportExport";
import { downloadXlsx } from "../reports/xlsx";
import { SecondFactorCancelled, bagrutApi, needsSecondFactor, type BagrutReportAnswer, type BagrutScopeRef } from "./bagrutApi";
import BagrutReportView from "./BagrutReportView";
import BagrutTrend from "./BagrutTrend";
import { dateText, nameOf } from "../student/studentBagrutView";
import { cardsPrint, meetingPrint, reportExport, reportPrint, subjectPrint, type ReportContext } from "./bagrutReportView";
import { useSecondFactorRetry } from "./useSecondFactorRetry";

/**
 * BGR7 — «بجروتي+»: the reports tab (design record §8, §21). The coordinator reads the layer, the homeroom teacher her class; the
 * server decides which (/api/bagrut-reports, capability `bagrut.reports.view`, the same scope as the class table).
 *
 *   طباعة التقرير                  the summary, «يحتاج متابعة», the exams ahead and the subjects — no identity number
 *   تنزيل Excel                    every student with each subject, the grades that count, and the same sections — no identity number
 *   Excel مع أرقام الهوية (المركّز) the layer coordinator's export: a second factor of the last ten minutes, recorded by the server (ق4)
 *   طباعة بطاقات الطلاب            each student's own card, exactly what the student's screen shows — for one class at a time
 *   الطبقة عبر الزمن (BGR31)        the kept snapshots of the layer's counts; the coordinator keeps today's (BagrutTrend.tsx)
 *   ورقة جلسة الصف (BGR55)         one class, every student with what is missing and room for the decision
 *   تقرير المادة (المركّز، BGR55)   one subject across the layer's classes
 *   لقطة الأسبوع (BGR53)            when none was kept in the last seven days, the coordinator's opening of the tab keeps one
 *
 * Presentation only: a refusal is shown as it is, and every file is made from the server's report, never from numbers computed here.
 */
const now = () => new Date().toLocaleString("ar", { numberingSystem: "latn", dateStyle: "medium", timeStyle: "short" } as Intl.DateTimeFormatOptions);

export default function BagrutReports({ token, scopeRef, scopeLabel, classes, onOpenStudent, archived = false }: {
  token: string; scopeRef: BagrutScopeRef; scopeLabel: string; classes: { classId: string; name: string }[]; onOpenStudent: (studentId: string) => void;
  archived?: boolean;
}) {
  const [answer, setAnswer] = useState<BagrutReportAnswer | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [nonce, setNonce] = useState(0);
  const [cardsClass, setCardsClass] = useState(classes.length === 1 ? classes[0].classId : "");
  const [subjectId, setSubjectId] = useState("");
  const [weekKept, setWeekKept] = useState("");
  const weekAsked = useRef("");
  const { run, prompt } = useSecondFactorRetry(token);
  const layer = scopeRef.scope === "layer";

  useEffect(() => {
    let live = true;
    bagrutApi.report(token, scopeRef).then(r => { if (live) { setAnswer(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل التقرير.")); });
    return () => { live = false; };
  }, [token, scopeRef, nonce]);

  // BGR53: once a layer in this tab. A refusal changes nothing on the screen: the next opening asks again, and the button is still there.
  const due = answer?.snapshotDue === true ? answer.cohort.cohortId : "";
  useEffect(() => {
    if (!due || weekAsked.current === due) return;
    weekAsked.current = due;
    bagrutApi.keepWeek(token, due).then(r => { if (r.snapshot) setWeekKept(r.snapshot.day); }, () => {});
  }, [token, due]);

  if (error && !answer) return <div className="eb-bg-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => { setError(""); setNonce(n => n + 1); }}>إعادة المحاولة</button></div>;
  if (!answer) return <p className="eb-muted" role="status">جارٍ تحميل التقرير...</p>;
  if (!answer.report) return <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد، فلا تقرير.</p>;
  const report = answer.report;
  const ctx: ReportContext = { cohortLabel: answer.cohort.label, scopeLabel, ruleSetId: answer.ruleSetId };
  const today = report.today;

  async function act(kind: string, work: () => Promise<string | void>) {
    if (busy) return;
    setBusy(kind); setError(""); setNote("");
    try { const done = await work(); if (done) setNote(done); }
    catch (e) {
      if (e instanceof SecondFactorCancelled) return;
      setError(needsSecondFactor(e) ? "يلزم تحقق جديد بخطوتين قبل التصدير. أعد المحاولة." : errorText(e, "تعذّر إتمام العملية."));
    } finally { setBusy(""); }
  }
  const excel = (data: ReturnType<typeof reportExport>) => {
    const flat = exportRows(data, now());
    downloadXlsx(exportFilename(data, {}, today), flat.rows, { sheetName: "تقرير البجروت", rtl: true, boldRows: flat.bold });
  };
  const printed = (ok: boolean) => (ok ? "" : "تعذّرت الطباعة في هذا المتصفح.");

  return (
    <div className="eb-bg-reports">
      <div className="eb-bg-actions" role="group" aria-label="طباعة وتصدير">
        <button type="button" className="eb-button" disabled={Boolean(busy)} onClick={() => void act("print", async () => printed(printReport(reportPrint(report, ctx, now()))))}>طباعة التقرير</button>
        <button type="button" className="eb-button" disabled={Boolean(busy)} onClick={() => void act("excel", async () => { excel(reportExport(report, ctx)); return "نُزّل ملف Excel (بلا أرقام هوية)."; })}>تنزيل Excel</button>
        {layer && (
          <button type="button" className="eb-button" disabled={Boolean(busy)} onClick={() => void act("export", async () => {
            const exported = await run(() => bagrutApi.exportReport(token, scopeRef.cohortId));
            if (!exported.report) return "لا تقرير: لم تُفعَّل قواعد لهذه الطبقة.";
            excel(reportExport(exported.report, ctx, true));
            return "نُزّل ملف Excel مع أرقام الهوية. سُجّل التصدير باسمك.";
          })}>Excel مع أرقام الهوية</button>
        )}
        <button type="button" className="eb-button is-quiet" disabled={Boolean(busy)} onClick={() => setNonce(n => n + 1)}>تحديث</button>
      </div>
      <div className="eb-bg-actions" role="group" aria-label="أوراق للطباعة">
        {classes.length > 1 && (
          <label className="eb-bg-field is-inline"><span>الصف</span>
            <select value={cardsClass} onChange={e => setCardsClass(e.target.value)}>
              <option value="">اختر صفًا</option>
              {classes.map(c => <option key={c.classId} value={c.classId}>{c.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="eb-button" disabled={Boolean(busy) || !cardsClass} onClick={() => void act("cards", async () => {
          const withCards = await bagrutApi.report(token, scopeRef, { cards: true, ...(layer ? { onlyClass: cardsClass } : {}) });
          if (!withCards.report) return "لا تقرير: لم تُفعَّل قواعد لهذه الطبقة.";
          const className = classes.find(c => c.classId === cardsClass)?.name || scopeLabel;
          return printed(printReport(cardsPrint(withCards.report, { ...ctx, scopeLabel: className }, now())));
        })}>طباعة بطاقات الطلاب</button>
        <button type="button" className="eb-button" disabled={Boolean(busy) || !cardsClass} onClick={() => void act("meeting", async () => printed(printReport(meetingPrint(report, ctx, cardsClass, now()))))}>طباعة ورقة جلسة الصف</button>
      </div>
      {layer && report.subjects.length > 0 && (
        <div className="eb-bg-actions" role="group" aria-label="تقرير مادة">
          <label className="eb-bg-field is-inline"><span>المادة</span>
            <select value={subjectId} onChange={e => setSubjectId(e.target.value)}>
              <option value="">اختر مادة</option>
              {report.subjects.map(x => <option key={x.subjectId} value={x.subjectId}>{nameOf(x.labels, x.subjectId)}</option>)}
            </select>
          </label>
          <button type="button" className="eb-button" disabled={Boolean(busy) || !report.subjects.some(x => x.subjectId === subjectId)} onClick={() => void act("subject", async () => printed(printReport(subjectPrint(report, ctx, subjectId, now()))))}>طباعة تقرير المادة</button>
        </div>
      )}
      {busy && <p className="eb-muted" role="status">جارٍ التحضير...</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {note && <p className="eb-muted" role="status">{note}</p>}
      {weekKept && <p className="eb-muted" role="status">سُجّلت لقطة أعداد هذا الأسبوع تلقائيًا ({dateText(weekKept)}).</p>}
      <BagrutReportView report={report} onOpenStudent={onOpenStudent} />
      <BagrutTrend token={token} scopeRef={scopeRef} archived={archived} run={run} keptDay={weekKept} />
      {prompt}
    </div>
  );
}

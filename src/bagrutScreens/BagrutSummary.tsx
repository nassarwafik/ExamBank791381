import { useEffect, useState } from "react";
import { errorText } from "../userFacingErrors";
import { dateText, nameOf } from "../student/studentBagrutView";
import { bagrutApi, needsSecondFactor, type BagrutScopeRef, type BagrutSummaryAnswer } from "./bagrutApi";
import BagrutTrend from "./BagrutTrend";
import { printReport } from "../reports/printReport";
import { shareText } from "./bagrutDashboardView";
import { holdText } from "./bagrutText";
import { REPORT_STATUSES, classShares, fewText, otherHolds, sinceText, standingLabel, statusLabel, statusTone, summaryPrint } from "./bagrutReportView";

const STANDINGS = ["passed", "failed", "open", "unreachable", "needsDecision", "invalid"] as const;
const now = () => new Date().toLocaleString("ar", { numberingSystem: "latn", dateStyle: "medium", timeStyle: "short" } as Intl.DateTimeFormatOptions);
const runDirect = <T,>(call: () => Promise<T>) => call();

/**
 * BGR35 — «بجروتي+»: the PRINCIPAL's page of a layer (design record §49). Counts only, as the server sends them (lib/bagrut/report.js
 * summaryOf): how many students stand in each certificate status, per class, and each subject by standing; and the layer over time.
 * No student, no name, no grade, nothing to change, no export. Every number is the server's; a refusal is shown as it is.
 * BGR39: a group the server hid (fewer than 5 students, or hidden with one so the totals do not give it back) shows «—».
 * BGR53 (§67): the shares and the classes beside each other, what holds the certificate back, the exams ahead, today beside the latest
 * snapshot at least a week old, and the same page on paper.
 */
export default function BagrutSummary({ token, cohortId, archived, onFactorNeeded }: {
  token: string; cohortId: string; archived: boolean; onFactorNeeded: () => void;
}) {
  const [answer, setAnswer] = useState<BagrutSummaryAnswer | null>(null);
  const [error, setError] = useState("");
  const [printFailed, setPrintFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [scopeRef] = useState<BagrutScopeRef>(() => ({ cohortId, scope: "principal" }));

  useEffect(() => {
    let live = true;
    bagrutApi.summary(token, cohortId).then(a => { if (live) { setAnswer(a); setError(""); } }, e => {
      if (!live) return;
      if (needsSecondFactor(e)) onFactorNeeded(); else setError(errorText(e, "تعذّر تحميل ملخّص الطبقة."));
    });
    return () => { live = false; };
  }, [token, cohortId, nonce, onFactorNeeded]);

  if (error && !answer) return <div className="eb-bg-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => { setError(""); setNonce(n => n + 1); }}>إعادة المحاولة</button></div>;
  if (!answer) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const s = answer.summary;
  const other = Boolean(s && s.totals.byStatus && (s.totals.byStatus.other ?? 0) > 0);
  const hiddenAny = Boolean(s && (s.totals.byStatus === null || s.classes.some(c => c.byStatus === null) || s.subjects.some(x => x.byStanding === null)));
  const shares = s ? classShares(s) : [], since = s ? sinceText(s, answer.previous) : "", min = s?.minGroup ?? 5;
  const count = (bag: Record<string, number> | null, key: string) => (bag ? bag[key] ?? 0 : "—");

  return (
    <div className="eb-bg-report eb-bg-summary">
      <h2>ملخّص الطبقة</h2>
      <p className="eb-muted">أعداد فقط: لا أسماء طلاب ولا علامات. للقراءة فقط.</p>
      {!s && <p className="eb-muted">لم تُفعَّل مجموعة قواعد لهذه الطبقة بعد.</p>}
      {s && (
        <>
          <p className="eb-muted">الحالة كما في {dateText(s.today)} بحسب القواعد الفعّالة للطبقة (علامة النجاح {s.passMark}).</p>
          <ul className="eb-bg-counts" aria-label="الطلاب بحسب حالة الشهادة">
            <li><strong>{s.totals.students}</strong><span>كل الطلاب</span></li>
            {s.totals.byStatus && REPORT_STATUSES.map(k => <li key={k} className={"is-" + statusTone(k)}><strong>{count(s.totals.byStatus, k)}</strong><span>{statusLabel(k)}</span><span className="eb-muted">{shareText(s.totals.byStatus?.[k] ?? 0, s.totals.students)}</span></li>)}
            {other && <li><strong>{count(s.totals.byStatus, "other")}</strong><span>{statusLabel("other")}</span></li>}
          </ul>
          {since && <p>{since}</p>}
          <div className="eb-bg-actions"><button type="button" className="eb-button" onClick={() => setPrintFailed(!printReport(summaryPrint(answer, s, now())))}>طباعة ورقة المدير</button></div>
          {printFailed && <p className="eb-bg-error" role="alert">تعذّرت الطباعة في هذا المتصفح.</p>}
          {shares.length > 1 && (
            <section aria-labelledby="eb-bg-summary-shares">
              <h3 id="eb-bg-summary-shares">نسبة المستحقين في كل صف</h3>
              <ul className="eb-bg-shares">
                {shares.map(c => (
                  <li key={c.classId}>
                    <bdi>{c.name}</bdi>
                    <span className="eb-bg-share-track" aria-hidden="true"><span style={{ inlineSize: (c.eligible / c.students) * 100 + "%" }} /></span>
                    <span><strong>{shareText(c.eligible, c.students)}</strong> ({c.eligible} من {c.students})</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {s.classes.length > 0 && (
            <div className="eb-bg-scroll" role="region" aria-label="الحالة بحسب الصف" tabIndex={0}>
              <table className="eb-bg-table is-cards is-flow">
                <caption className="eb-visually-hidden">عدد الطلاب في كل حالة لكل صف تربوي</caption>
                <thead><tr><th scope="col" className="eb-bg-sticky">الصف</th><th scope="col">الطلاب</th>{REPORT_STATUSES.map(k => <th key={k} scope="col">{statusLabel(k)}</th>)}{other && <th scope="col">{statusLabel("other")}</th>}</tr></thead>
                <tbody>
                  {s.classes.map(c => (
                    <tr key={c.classId}><th scope="row" className="eb-bg-sticky"><bdi>{c.name}</bdi></th><td data-label="الطلاب">{c.students}</td>{REPORT_STATUSES.map(k => <td key={k} data-label={statusLabel(k)}>{count(c.byStatus, k)}</td>)}{other && <td data-label={statusLabel("other")}>{count(c.byStatus, "other")}</td>}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(s.holds.length > 0 || s.moreHolds) && (
            <section aria-labelledby="eb-bg-summary-holds">
              <h3 id="eb-bg-summary-holds">ما يؤخّر الاستحقاق</h3>
              <p className="eb-muted">قد يؤخّر الطالب أكثر من سبب، فلا تُجمع الأعداد.</p>
              {[["يحتاج قرارًا أو عملًا", false], ["بانتظار إكمال الامتحانات", true]].map(([title, waiting]) => {
                const list = s.holds.filter(h => h.waiting === waiting);
                return list.length > 0 && (
                  <div key={String(title)}>
                    <h4>{title}</h4>
                    <ul className="eb-bg-holds">{list.map(h => <li key={holdText(h)}><bdi dir="rtl">{holdText(h)}</bdi><span><strong>{h.students}</strong> من {s.totals.students} ({shareText(h.students, s.totals.students)})</span></li>)}</ul>
                  </div>
                );
              })}
              {s.moreHolds && <p className="eb-muted">{otherHolds(s)}</p>}
            </section>
          )}
          {s.exams.length > 0 && (
            <section aria-labelledby="eb-bg-summary-exams">
              <h3 id="eb-bg-summary-exams">الامتحانات القادمة</h3>
              <div className="eb-bg-scroll" role="region" aria-label="مواعيد الامتحانات القادمة" tabIndex={0}>
                <table className="eb-bg-table is-cards is-flow">
                  <thead><tr><th scope="col">التاريخ</th><th scope="col">الاستمارة</th><th scope="col">الموعد</th><th scope="col">طلاب بلا علامة محتسبة</th></tr></thead>
                  <tbody>{s.exams.map(e => (
                    <tr key={e.date + "|" + e.questionnaire}><td data-label="التاريخ">{dateText(e.date)}</td><td data-label="الاستمارة"><bdi>{nameOf(e.labels, e.questionnaire)}</bdi>{e.codes.length > 0 && <span className="eb-muted"> (<bdi>{e.codes.join("، ")}</bdi>)</span>}</td><td data-label="الموعد"><bdi>{e.session}</bdi></td><td data-label="طلاب بلا علامة محتسبة">{fewText(e.students, min)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <p className="eb-muted">لا يدخل هنا طلاب مادة يأخذها أقل من {min}، ولا امتحان لا يخصّ غيرهم.</p>
            </section>
          )}
          {s.subjects.length > 0 && (
            <section aria-labelledby="eb-bg-summary-subjects">
              <h3 id="eb-bg-summary-subjects">المواد</h3>
              <div className="eb-bg-scroll" role="region" aria-label="المواد بحسب الوضع" tabIndex={0}>
                <table className="eb-bg-table is-cards is-flow">
                  <thead><tr><th scope="col" className="eb-bg-sticky">المادة</th><th scope="col">الوحدات</th><th scope="col">الطلاب</th>{STANDINGS.map(k => <th key={k} scope="col">{standingLabel(k)}</th>)}</tr></thead>
                  <tbody>
                    {s.subjects.map(x => (
                      <tr key={x.subjectId}><th scope="row" className="eb-bg-sticky"><bdi>{nameOf(x.labels, x.subjectId)}</bdi></th><td data-label="الوحدات">{x.units ?? "—"}</td><td data-label="الطلاب">{x.taking}</td>{STANDINGS.map(k => <td key={k} data-label={standingLabel(k)}>{count(x.byStanding, k)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      {hiddenAny && <p className="eb-muted" role="note">«—»: مجموعة فيها أقل من {s?.minGroup ?? 5} طلاب (أو أُخفيت معها كي لا تُستنتج من المجموع)، فيُعرض عددها دون حالاتهم حمايةً لخصوصيتهم.</p>}
      <BagrutTrend token={token} scopeRef={scopeRef} archived={archived} run={runDirect} />
    </div>
  );
}

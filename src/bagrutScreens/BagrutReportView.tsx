import StatusBadge from "../ui/StatusBadge";
import BagrutFirstTen from "./BagrutFirstTen";
import { dateText, nameOf } from "../student/studentBagrutView";
import type { BagrutReport } from "./bagrutApi";
import { REPORT_STATUSES, askText, classNameOf, estimateLabel, followUpRows, highestAsked, reportReasonText, standingLabel, statusLabel, statusTone } from "./bagrutReportView";

/**
 * BGR7 — «بجروتي+»: a report on screen (design record §8, §21) — the layer's or the class's decisions on one screen: how many students
 * stand in each certificate status (per class), «يحتاج متابعة» with the most urgent first and why, the exams ahead with who still has
 * no grade in them, and each subject by standing. Read only. The SAME report the print and the Excel file are made from; every number
 * is the server's. The coordinator, the homeroom teacher and the owner read it on this one component. No identity number here (ق4).
 */
export default function BagrutReportView({ report, onOpenStudent }: { report: BagrutReport; onOpenStudent?: (studentId: string) => void }) {
  const urgent = followUpRows(report);
  const byId = new Map(report.students.map(s => [s.studentId, s]));
  const other = report.totals.byStatus.other > 0;
  const name = (studentId: string, displayName: string) => onOpenStudent
    ? <button type="button" className="eb-bg-student" onClick={() => onOpenStudent(studentId)}><bdi>{displayName}</bdi></button>
    : <bdi>{displayName}</bdi>;

  if (!report.students.length) return <p className="eb-muted">لا يوجد طلاب في هذا النطاق بعد.</p>;
  return (
    <div className="eb-bg-report">
      <p className="eb-muted">الحالة كما في {dateText(report.today)} بحسب القواعد الفعّالة للطبقة (علامة النجاح {report.passMark}).</p>
      <ul className="eb-bg-counts" aria-label="الطلاب بحسب حالة الشهادة">
        <li><strong>{report.totals.students}</strong><span>كل الطلاب</span></li>
        {REPORT_STATUSES.map(s => <li key={s} className={"is-" + statusTone(s)}><strong>{report.totals.byStatus[s] ?? 0}</strong><span>{statusLabel(s)}</span></li>)}
        {other && <li><strong>{report.totals.byStatus.other}</strong><span>{statusLabel("other")}</span></li>}
      </ul>

      {report.classes.length > 1 && (
        <div className="eb-bg-scroll" role="region" aria-label="الحالة بحسب الصف" tabIndex={0}>
          <table className="eb-bg-table is-cards is-flow">
            <caption className="eb-visually-hidden">عدد الطلاب في كل حالة لكل صف تربوي</caption>
            <thead><tr><th scope="col" className="eb-bg-sticky">الصف</th><th scope="col">الطلاب</th>{REPORT_STATUSES.map(s => <th key={s} scope="col">{statusLabel(s)}</th>)}{other && <th scope="col">{statusLabel("other")}</th>}</tr></thead>
            <tbody>
              {report.classes.map(c => (
                <tr key={c.classId}><th scope="row" className="eb-bg-sticky"><bdi>{c.name}</bdi></th><td data-label="الطلاب">{c.students}</td>{REPORT_STATUSES.map(s => <td key={s} data-label={statusLabel(s)}>{c.byStatus[s] ?? 0}</td>)}{other && <td data-label={statusLabel("other")}>{c.byStatus.other ?? 0}</td>}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section aria-labelledby="eb-bg-report-followup">
        <h3 id="eb-bg-report-followup">يحتاج متابعة ({urgent.length})</h3>
        {urgent.length === 0 ? <p className="eb-muted">لا أحد: كل الطلاب مستحقون بحسب القواعد.</p> : (
          <BagrutFirstTen count={urgent.length} of="يحتاج متابعة">
          <ul className="eb-bg-people">
            {urgent.map(s => {
              const asked = highestAsked(s);
              return (
                <li key={s.studentId + "|" + s.classId}>
                  {name(s.studentId, s.displayName)}
                  <span className="eb-muted"><bdi>{classNameOf(report, s.classId)}</bdi></span>
                  <StatusBadge tone={statusTone(s.status)}>{statusLabel(s.status)}</StatusBadge>
                  {asked !== null && <span>أعلى علامة مطلوبة: {asked}</span>}
                  {s.estimate && <span className="eb-muted">التقدير: {estimateLabel(s.estimate)}</span>}
                  {s.estimateDisagrees && <span className="eb-bg-cell-note">التقدير اليدوي يخالف المحسوب</span>}
                  {s.reasons.length > 0 && <span className="eb-bg-people-reason">{s.reasons.map(reportReasonText).join(" · ")}</span>}
                </li>
              );
            })}
          </ul>
          </BagrutFirstTen>
        )}
      </section>

      <section aria-labelledby="eb-bg-report-exams">
        <h3 id="eb-bg-report-exams">الامتحانات القادمة ({report.exams.length})</h3>
        {report.exams.length === 0 ? <p className="eb-muted">لا امتحان قادم في المواعيد المسجَّلة ينتظر أحدًا من الطلاب.</p> : (
          <div className="eb-bg-scroll" role="region" aria-label="الامتحانات القادمة" tabIndex={0}>
            <table className="eb-bg-table is-cards is-flow">
              <thead><tr><th scope="col">التاريخ</th><th scope="col">الموعد</th><th scope="col">الاستمارة</th><th scope="col">الطلاب الذين لم يُمتحنوا بعد</th></tr></thead>
              <tbody>
                {report.exams.map(e => (
                  <tr key={e.date + "|" + e.questionnaire}>
                    <td data-label="التاريخ">{dateText(e.date)}</td><td data-label="الموعد"><bdi>{e.session}</bdi></td>
                    <td data-label="الاستمارة"><bdi>{nameOf(e.labels, e.questionnaire)}</bdi>{e.codes.length > 0 && <span className="eb-muted"> ({e.codes.join("، ")})</span>}</td>
                    <td data-label="الطلاب الذين لم يُمتحنوا بعد">
                      <ul className="eb-bg-exam-students">
                        {e.students.map(x => {
                          const s = byId.get(x.studentId);
                          return <li key={x.studentId}>{s ? name(s.studentId, s.displayName) : <bdi>{x.studentId}</bdi>}{x.subjects.length > 0 && <span className="eb-muted"> — {x.subjects.map(y => askText(y.required)).join(" · ")}</span>}</li>;
                        })}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {report.subjects.length > 0 && (
        <section aria-labelledby="eb-bg-report-subjects">
          <h3 id="eb-bg-report-subjects">المواد</h3>
          <div className="eb-bg-scroll" role="region" aria-label="المواد بحسب الوضع" tabIndex={0}>
            <table className="eb-bg-table is-cards is-flow">
              <thead><tr><th scope="col" className="eb-bg-sticky">المادة</th><th scope="col">الوحدات</th><th scope="col">الطلاب</th>
                {(["passed", "failed", "open", "unreachable", "needsDecision", "invalid"] as const).map(k => <th key={k} scope="col">{standingLabel(k)}</th>)}</tr></thead>
              <tbody>
                {report.subjects.map(s => (
                  <tr key={s.subjectId}><th scope="row" className="eb-bg-sticky"><bdi>{nameOf(s.labels, s.subjectId)}</bdi></th><td data-label="الوحدات">{s.units ?? "—"}</td><td data-label="الطلاب">{s.taking}</td>
                    {(["passed", "failed", "open", "unreachable", "needsDecision", "invalid"] as const).map(k => <td key={k} data-label={standingLabel(k)}>{s.byStanding[k] ?? 0}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

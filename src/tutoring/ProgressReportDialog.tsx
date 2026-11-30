import { useEffect, useMemo, useState } from "react";
import Dialog from "../ui/Dialog";
import { IconPrint } from "../icons";
import { TASK_STATE } from "./taskState";
import { lessonWhen } from "./lessonTime";
import type { TimelineLesson } from "./StudentTimeline";
import { buildProgressReport, type ReportPeriod } from "./progressReport";

// Tadris+ TU12 — «تقرير التقدّم» for ONE student of a tutoring class, for the teacher only (owner decision 2026-11-30): the lessons, tasks,
// marks and revision rounds over a period the teacher picks, printed from the browser (or saved as PDF there). Built from the timeline
// the server already gave this teacher; nothing is sent anywhere, no link exists outside the platform.
const STATUS_WORD = { planned: "مخطّطة", done: "تمّت", cancelled: "أُلغيت" } as const;
const fmtMark = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));
const today = () => new Date().toLocaleDateString("ar", { day: "numeric", month: "long", year: "numeric" });
const dayWords = (day: string) => (day ? new Date(day + "T12:00").toLocaleDateString("ar", { day: "numeric", month: "long", year: "numeric" }) : "");

export default function ProgressReportDialog({ studentName, className, lessons, onClose }: {
  studentName: string; className: string; lessons: TimelineLesson[]; onClose: () => void;
}) {
  const [period, setPeriod] = useState<ReportPeriod>({ from: "", to: "" });
  const report = useMemo(() => buildProgressReport(lessons, period), [lessons, period]);
  const reversed = !!period.from && !!period.to && period.from > period.to;
  // Printing shows the report alone: a class on <html> for the print stylesheet, removed once the print dialog closes.
  useEffect(() => () => document.documentElement.classList.remove("eb-printing-report"), []);
  const print = () => {
    const root = document.documentElement;
    root.classList.add("eb-printing-report");
    const done = () => { root.classList.remove("eb-printing-report"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  };
  const periodWords = period.from || period.to ? (period.from ? "من " + dayWords(period.from) : "") + (period.from && period.to ? " " : "") + (period.to ? "إلى " + dayWords(period.to) : "") : "كل الحصص";
  const c = report.counts;
  return (
    <Dialog open title={"تقرير التقدّم: " + studentName} onClose={onClose} size="lg" className="eb-progress-report-dialog"
      footer={<><button type="button" className="eb-button" onClick={onClose}>إغلاق</button><button type="button" className="eb-button is-primary" onClick={print} disabled={reversed}><IconPrint size={16} />طباعة أو حفظ PDF</button></>}>
      <div className="eb-pr-controls" role="group" aria-label="فترة التقرير">
        <label>من<input type="date" value={period.from} onChange={e => setPeriod(p => ({ ...p, from: e.target.value }))} /></label>
        <label>إلى<input type="date" value={period.to} onChange={e => setPeriod(p => ({ ...p, to: e.target.value }))} /></label>
        {(period.from || period.to) && <button type="button" className="eb-button is-quiet is-small" onClick={() => setPeriod({ from: "", to: "" })}>كل الحصص</button>}
      </div>
      <p className="eb-muted eb-pr-private">هذا التقرير لك وحدك: لا يراه الطالب في حسابه، ولا يُرسل إلى أحد. تطبعه أنت أو تحفظه وتعطيه لمن تشاء.</p>
      {reversed && <div className="platform-error" role="alert">تاريخ «من» بعد تاريخ «إلى».</div>}
      <article className="eb-pr" aria-label={"تقرير تقدّم " + studentName}>
        <header className="eb-pr-head">
          <h3>تقرير تقدّم: {studentName}</h3>
          <p>{className} · {periodWords} · أُعدّ في {today()}</p>
        </header>
        <dl className="eb-pr-summary" data-testid="pr-summary">
          <div><dt>الحصص</dt><dd>تمّت {c.done} · مخطّطة {c.planned} · أُلغيت {c.cancelled}</dd></div>
          <div><dt>المهام</dt><dd>{c.tasks} · سلّم منها {c.submitted}</dd></div>
          <div><dt>متوسط آخر علامة</dt><dd>{report.average === null ? "لا توجد علامات نهائية بعد" : <bdi dir="ltr">{report.average}%</bdi>}{report.average !== null && report.firstAverage !== null && report.firstAverage !== report.average ? <> (أول محاولة <bdi dir="ltr">{report.firstAverage}%</bdi>)</> : null}</dd></div>
          <div><dt>جولات التعديل</dt><dd>{c.rounds}</dd></div>
        </dl>
        {!report.lessons.length ? <p className="eb-muted">لا توجد حصص في هذه الفترة.</p> : <ol className="eb-pr-lessons">
          {report.lessons.map(l => (
            <li key={l.lessonId} className={"eb-pr-lesson is-" + l.status}>
              <h4>{l.title} <span className="eb-muted">· {lessonWhen(l.scheduledAt)} · {STATUS_WORD[l.status]}</span></h4>
              {l.studentNote && <p className="eb-pr-note"><strong>ملاحظتك له: </strong>{l.studentNote}</p>}
              {!l.tasks.length ? <p className="eb-muted">لا مهام في هذه الحصة.</p> : <table className="eb-pr-table">
                <thead><tr><th scope="col">المهمة</th><th scope="col">أول محاولة</th><th scope="col">آخر علامة</th><th scope="col">جولات التعديل</th><th scope="col">الحالة</th></tr></thead>
                <tbody>{l.tasks.map(t => (
                  <tr key={t.assignmentId}>
                    <th scope="row">{t.title}</th>
                    <td>{t.first ? <bdi dir="ltr">{fmtMark(t.first.score)}/{fmtMark(t.first.totalMarks)}</bdi> : "—"}</td>
                    <td>{t.latest ? <><bdi dir="ltr">{fmtMark(t.latest.score)}/{fmtMark(t.latest.totalMarks)}</bdi>{t.latest.gradingStatus === "pendingReview" ? " (بانتظار التصحيح)" : ""}</> : "—"}</td>
                    <td>{t.rounds}{t.openRound ? " · الجولة " + t.openRound + " مفتوحة" : ""}</td>
                    <td>{t.state ? TASK_STATE[t.state].label : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>}
            </li>
          ))}
        </ol>}
      </article>
    </Dialog>
  );
}

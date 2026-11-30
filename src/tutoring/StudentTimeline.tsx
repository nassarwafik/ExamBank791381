import { useEffect, useState } from "react";
import StatusBadge from "../ui/StatusBadge";
import { TASK_STATE, type TaskState } from "./taskState";
import { teacherFetchJson } from "../teacherFetch";
import type { LessonRosterStudent } from "./LazyTutoringLessons";
import { lessonWhen } from "./lessonTime";
import ProgressReportDialog from "./ProgressReportDialog";   // Tadris+ TU12

// Tadris+ TU4 — «متابعة الطلاب»: one student's path through the lessons of a tutoring class (GET /api/tutoring-timeline), for the teacher
// (docs/enterprise-individual-tutoring-tu-plan.md §3.5, §10). A tab per student; each lesson with its tasks; each task with the chain of
// that student's attempts (mark, grading status, the round it revised) and the open «إرجاع للتعديل». An attempt opens in the grading page.
// Everything shown is the server's answer; nothing here computes a mark.
export type ChainAttempt = { attemptNumber: number; submittedAt: string; score: number; totalMarks: number; percentage: number; gradingStatus: "final" | "pendingReview" | "notSubmitted"; revisionOf?: number; revisionRound?: number };
export type Task = { assignmentId: string; missing?: true; title?: string; status?: string; state?: TaskState; round?: number; attempts?: ChainAttempt[]; openRevision?: { round: number; fromAttempt: number; questionCount: number } };
export type TimelineLesson = { lessonId: string; title: string; scheduledAt: string; status: "planned" | "done" | "cancelled"; tasks: Task[]; studentNote?: string };
type Load = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; lessons: TimelineLesson[] };

const fmtMark = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));

export default function StudentTimeline({ token, classId, className = "", students, refreshKey, onOpenReview }: {
  token: string; classId: string; className?: string; students: LessonRosterStudent[]; refreshKey?: number;
  onOpenReview?: (assignmentId: string, studentId: string, attemptNumber: number) => void;
}) {
  const people = students.filter(s => !s.archived);
  const [studentId, setStudentId] = useState(people[0]?.userId || "");
  const current = people.some(s => s.userId === studentId) ? studentId : people[0]?.userId || "";
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const [reporting, setReporting] = useState(false);
  // Reads the selected student's timeline; an answer for a student (or class) no longer shown is ignored.
  useEffect(() => {
    if (!current) return;
    let live = true;
    teacherFetchJson<{ ok: true; lessons: TimelineLesson[] }>(token, "/api/tutoring-timeline?classId=" + encodeURIComponent(classId) + "&studentId=" + encodeURIComponent(current), {}, "تعذّر تحميل متابعة الطالب.")
      .then(r => { if (live) setLoad({ status: "ready", lessons: r.lessons }); })
      .catch(e => { if (live) setLoad({ status: "error", error: e instanceof Error ? e.message : "تعذّر تحميل متابعة الطالب." }); });
    return () => { live = false; };
  }, [token, classId, current, refreshKey, retry]);
  if (!people.length) return null;
  const pick = (id: string) => { if (id === current) return; setLoad({ status: "loading" }); setStudentId(id); };
  return (
    <section className="eb-tu-timeline" aria-labelledby="eb-tu-timeline-title">
      <div className="eb-tu-timeline-head">
        <h3 id="eb-tu-timeline-title">متابعة الطلاب</h3>
        {load.status === "ready" && load.lessons.length > 0 && <button type="button" className="eb-button is-small" onClick={() => setReporting(true)}>تقرير التقدّم</button>}
      </div>
      {people.length > 1 && <div className="eb-segmented eb-tu-students" role="group" aria-label="اختر الطالب">
        {people.map(s => <button key={s.userId} type="button" aria-pressed={s.userId === current} onClick={() => pick(s.userId)}>{s.displayName}</button>)}
      </div>}
      {load.status === "loading" && <p className="eb-muted" role="status">جارٍ تحميل متابعة الطالب...</p>}
      {load.status === "error" && <div className="platform-error" role="alert">{load.error} <button type="button" className="eb-button is-quiet is-small" onClick={() => { setLoad({ status: "loading" }); setRetry(n => n + 1); }}>إعادة المحاولة</button></div>}
      {load.status === "ready" && !load.lessons.length && <p className="eb-muted">لا توجد حصص بعد.</p>}
      {load.status === "ready" && load.lessons.length > 0 && <ol className="eb-tu-timeline-list">
        {load.lessons.map(l => (
          <li key={l.lessonId} className={"eb-tu-tl-lesson is-" + l.status}>
            <div className="eb-tu-tl-head"><strong>{l.title}</strong><span className="eb-muted">{lessonWhen(l.scheduledAt)}</span></div>
            {l.studentNote && <p className="eb-tu-tl-note"><strong>ملاحظتك له: </strong>{l.studentNote}</p>}
            {!l.tasks.length && <p className="eb-muted">لا مهام في هذه الحصة.</p>}
            <ul className="eb-tu-tl-tasks">
              {l.tasks.map(t => (
                <li key={t.assignmentId} className="eb-tu-tl-task">
                  <div className="eb-tu-tl-task-head">
                    <span>{t.missing ? "واجب غير متاح" : t.title}</span>
                    {t.status === "draft" ? <StatusBadge tone="neutral">مسودة</StatusBadge> : t.state && <StatusBadge tone={TASK_STATE[t.state].tone}>{TASK_STATE[t.state].label}{t.round && t.round > 1 ? " · الجولة " + t.round : ""}</StatusBadge>}
                  </div>
                  {t.attempts && t.attempts.length > 0 && <ol className="eb-tu-tl-chain" aria-label={"محاولات " + (t.title || "")}>
                    {t.attempts.map(a => (
                      <li key={a.attemptNumber}>
                        <button type="button" className="eb-chip-button" onClick={() => onOpenReview?.(t.assignmentId, current, a.attemptNumber)} disabled={!onOpenReview}>
                          {a.revisionOf ? "تعديل الجولة " + a.revisionRound : "المحاولة " + a.attemptNumber}: <bdi dir="ltr">{fmtMark(a.score)}/{fmtMark(a.totalMarks)}</bdi>{a.gradingStatus === "pendingReview" ? " · بانتظار التصحيح" : ""}
                        </button>
                      </li>
                    ))}
                    {t.openRevision && <li className="eb-tu-tl-open">أُرجعت للتعديل (الجولة {t.openRevision.round})</li>}
                  </ol>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>}
      {reporting && load.status === "ready" && <ProgressReportDialog studentName={people.find(s => s.userId === current)?.displayName || ""} className={className} lessons={load.lessons} onClose={() => setReporting(false)} />}
    </section>
  );
}

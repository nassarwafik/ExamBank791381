import { useEffect, useState } from "react";
import SectionHeader from "../ui/SectionHeader";
import StatusBadge, { type BadgeTone } from "../ui/StatusBadge";
import { durationText, lessonWhen } from "../tutoring/lessonTime";
import "./student-lessons.css";

/**
 * Tadris+ TU1 — «حصصي»: the lessons of the student's tutoring classes (GET /api/student-tutoring-lessons). The next lesson first, then
 * the earlier ones; each with its tasks (the published assignments the teacher added), and once the lesson is done the summary for the
 * class and the student's own note. Everything here is what the server chose to send: the teacher's note and other students' notes
 * never reach this page.
 *
 * No tutoring class (or a failed read) → nothing is shown: a student of regular classes only sees their page exactly as before.
 */
type StudentLesson = {
  lessonId: string; classId: string; title: string; scheduledAt: string; durationMinutes: number; status: "planned" | "done" | "cancelled";
  assignments: { assignmentId: string; title: string; dueAt: string }[]; completedAt?: string; studentSummary?: string; myNote?: string;
};
type LessonClass = { classId: string; className: string; lessons: StudentLesson[] };
type Load = { token: string; classes: LessonClass[] | null };

const STATUS: Record<StudentLesson["status"], { label: string; tone: BadgeTone }> = {
  planned: { label: "قادمة", tone: "info" }, done: { label: "تمّت", tone: "success" }, cancelled: { label: "أُلغيت", tone: "neutral" }
};

/** Planned lessons first, soonest first; then the others, most recent first. */
function ordered(lessons: StudentLesson[]): StudentLesson[] {
  const time = (l: StudentLesson) => (l.scheduledAt ? Date.parse(l.scheduledAt) : Number.POSITIVE_INFINITY);
  const planned = lessons.filter(l => l.status === "planned").sort((a, b) => time(a) - time(b));
  const rest = lessons.filter(l => l.status !== "planned").sort((a, b) => (time(b) === Infinity ? 0 : time(b)) - (time(a) === Infinity ? 0 : time(a)));
  return [...planned, ...rest];
}

export default function StudentLessons({ token, onOpenAssignment }: { token: string; onOpenAssignment: (assignmentId: string) => void }) {
  const [load, setLoad] = useState<Load | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/student-tutoring-lessons", { headers: { "x-student-token": token, Authorization: "Bearer " + token } });
        const j = r.ok ? await r.json() : null;
        if (!cancelled) setLoad({ token, classes: j && j.ok && Array.isArray(j.classes) ? (j.classes as LessonClass[]) : null });
      } catch { if (!cancelled) setLoad({ token, classes: null }); }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const classes = (load && load.token === token ? load.classes : null)?.filter(c => c.lessons.length) || [];
  if (!classes.length) return null;
  const many = classes.length > 1;
  return (
    <section className="eb-sp-panel eb-sp-lessons" aria-labelledby="eb-sp-lessons-title">
      <SectionHeader level={2} id="eb-sp-lessons-title" title="حصصي" description="الحصة القادمة ومهامها، وملخّص كل حصة بعد انتهائها." />
      {classes.map(c => (
        <div key={c.classId} className="eb-sp-lessons-class">
          {many && <h3 className="eb-sp-lessons-class-title">{c.className}</h3>}
          <ol className="eb-sp-lessons-list" aria-label={"الحصص" + (many ? " — " + c.className : "")}>
            {ordered(c.lessons).map(l => (
              <li key={l.lessonId} className={"eb-sp-lesson is-" + l.status}>
                <div className="eb-sp-lesson-head">
                  <strong>{l.title}</strong>
                  <StatusBadge tone={STATUS[l.status].tone}>{STATUS[l.status].label}</StatusBadge>
                </div>
                <p className="eb-sp-lesson-when">{lessonWhen(l.scheduledAt)}{l.durationMinutes ? " · " + durationText(l.durationMinutes) : ""}</p>
                {l.assignments.length > 0 && <ul className="eb-sp-lesson-tasks" aria-label={"مهام " + l.title}>
                  {l.assignments.map(a => <li key={a.assignmentId}><button type="button" className="eb-chip-button" onClick={() => onOpenAssignment(a.assignmentId)}>{a.title}</button></li>)}
                </ul>}
                {l.status === "done" && l.studentSummary && <p className="eb-sp-lesson-text"><strong>ملخص الحصة: </strong>{l.studentSummary}</p>}
                {l.status === "done" && l.myNote && <p className="eb-sp-lesson-text eb-sp-lesson-mine"><strong>ملاحظة معلّمك لك: </strong>{l.myNote}</p>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

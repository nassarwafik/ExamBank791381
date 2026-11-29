import { useEffect, useState } from "react";
import SectionHeader from "../ui/SectionHeader";
import StatusBadge, { type BadgeTone } from "../ui/StatusBadge";
import { durationText, lessonWhen } from "../tutoring/lessonTime";
import { NEEDS_NOW, STUDENT_TASK_STATE, type TaskState } from "../tutoring/taskState";   // Tadris+ TU4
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
  assignments: { assignmentId: string; title: string; dueAt: string; state?: TaskState; round?: number }[]; completedAt?: string; studentSummary?: string; myNote?: string;
};
type LessonClass = { classId: string; className: string; lessons: StudentLesson[] };
type Load = { token: string; classes: LessonClass[] | null };

const STATUS: Record<StudentLesson["status"], { label: string; tone: BadgeTone }> = {
  planned: { label: "قادمة", tone: "info" }, done: { label: "تمّت", tone: "success" }, cancelled: { label: "أُلغيت", tone: "neutral" }
};

/** Tadris+ TU4 — «مطلوب الآن»: every task the student still has to act on, once (a task may be linked to several lessons), a returned
 *  task first. The state is the server's; a task without one (an older API) is not listed here, only under its lesson. */
function needsNow(classes: LessonClass[]) {
  const seen = new Set<string>(), out: { assignmentId: string; title: string; state: TaskState; round?: number; className: string }[] = [];
  for (const c of classes) for (const l of c.lessons) for (const a of l.assignments) {
    if (!a.state || !NEEDS_NOW.includes(a.state) || seen.has(a.assignmentId)) continue;
    seen.add(a.assignmentId);
    out.push({ assignmentId: a.assignmentId, title: a.title, state: a.state, round: a.round, className: c.className });
  }
  return out.sort((x, y) => NEEDS_NOW.indexOf(x.state) - NEEDS_NOW.indexOf(y.state));
}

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
  const now = needsNow(classes);
  return (
    <section className="eb-sp-panel eb-sp-lessons" aria-labelledby="eb-sp-lessons-title">
      <SectionHeader level={2} id="eb-sp-lessons-title" title="حصصي" description="الحصة القادمة ومهامها، وملخّص كل حصة بعد انتهائها." />
      {now.length > 0 && <div className="eb-sp-lessons-now">
        <h3 id="eb-sp-lessons-now-title">مطلوب الآن</h3>
        <ul aria-labelledby="eb-sp-lessons-now-title">
          {now.map(t => (
            <li key={t.assignmentId} className={"is-" + t.state}>
              <button type="button" className="eb-chip-button" onClick={() => onOpenAssignment(t.assignmentId)}>{t.title}</button>
              <StatusBadge tone={STUDENT_TASK_STATE[t.state].tone}>{STUDENT_TASK_STATE[t.state].label}{t.round && t.round > 1 ? " · الجولة " + t.round : ""}</StatusBadge>
              {many && <span className="eb-muted">{t.className}</span>}
            </li>
          ))}
        </ul>
      </div>}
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
                  {l.assignments.map(a => <li key={a.assignmentId}><button type="button" className="eb-chip-button" onClick={() => onOpenAssignment(a.assignmentId)}>{a.title}{a.state ? " · " + STUDENT_TASK_STATE[a.state].label : ""}</button></li>)}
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

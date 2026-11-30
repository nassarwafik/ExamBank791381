// Tadris+ TU12 — the student progress report («تقرير التقدّم»), for the teacher only (owner decision 2026-11-30: the teacher sees it and
// prints it; no link outside the platform, nothing leaves without the teacher). Pure: it summarises the SAME timeline the server already
// gives the teacher (GET /api/tutoring-timeline), over a period the teacher picks; it computes no mark — the marks and percentages are the
// server's, as graded.
import type { ChainAttempt, Task, TimelineLesson } from "./StudentTimeline";

export type ReportPeriod = { from: string; to: string };   // "YYYY-MM-DD" on this device's calendar, "" = open
export type ReportTask = {
  assignmentId: string; title: string; state?: Task["state"];
  first?: ChainAttempt; latest?: ChainAttempt; rounds: number; pending: boolean; openRound?: number;
};
export type ReportLesson = { lessonId: string; title: string; scheduledAt: string; status: TimelineLesson["status"]; tasks: ReportTask[]; studentNote?: string };
export type ProgressReport = {
  lessons: ReportLesson[];
  counts: { done: number; planned: number; cancelled: number; tasks: number; submitted: number; rounds: number };
  /** Mean of the server's percentage of each task's LATEST attempt, over tasks whose latest attempt is graded final; null when none. */
  average: number | null;
  /** Mean of the FIRST attempts over the same tasks — so the teacher sees what the revisions changed. */
  firstAverage: number | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
/** The local calendar day of an ISO instant ("" when none or unreadable). */
export function localDay(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

/** Is the lesson inside the period? With no period every lesson is; with one, a lesson without a time is not. */
export function inPeriod(lesson: Pick<TimelineLesson, "scheduledAt">, period: ReportPeriod): boolean {
  if (!period.from && !period.to) return true;
  const day = localDay(lesson.scheduledAt);
  if (!day) return false;
  return (!period.from || day >= period.from) && (!period.to || day <= period.to);
}

const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export function buildProgressReport(timeline: TimelineLesson[], period: ReportPeriod): ProgressReport {
  const lessons = timeline.filter(l => inPeriod(l, period))
    .sort((a, b) => String(a.scheduledAt || "9").localeCompare(String(b.scheduledAt || "9")));   // oldest first: a report reads in time order
  const counts = { done: 0, planned: 0, cancelled: 0, tasks: 0, submitted: 0, rounds: 0 };
  const latest: number[] = [], first: number[] = [];
  const seen = new Set<string>();                                   // a task linked to two lessons is counted once
  const out: ReportLesson[] = lessons.map(l => {
    counts[l.status]++;
    const tasks: ReportTask[] = [];
    for (const t of l.tasks) {
      if (t.missing || t.status === "draft") continue;               // a draft is not the student's work; a missing one is unknown
      const attempts = t.attempts || [];
      const submitted = attempts.filter(a => a.gradingStatus !== "notSubmitted");
      const rt: ReportTask = {
        assignmentId: t.assignmentId, title: t.title || "", state: t.state,
        first: submitted[0], latest: submitted[submitted.length - 1],
        rounds: attempts.filter(a => !!a.revisionOf).length, pending: submitted.some(a => a.gradingStatus === "pendingReview"),
        ...(t.openRevision ? { openRound: t.openRevision.round } : {})
      };
      tasks.push(rt);
      if (seen.has(t.assignmentId)) continue;
      seen.add(t.assignmentId);
      counts.tasks++;
      if (submitted.length) counts.submitted++;
      counts.rounds += rt.rounds;
      if (rt.latest && rt.latest.gradingStatus === "final" && rt.latest.totalMarks > 0) {
        latest.push(rt.latest.percentage);
        if (rt.first) first.push(rt.first.percentage);
      }
    }
    return { lessonId: l.lessonId, title: l.title, scheduledAt: l.scheduledAt, status: l.status, tasks, ...(l.studentNote ? { studentNote: l.studentNote } : {}) };
  });
  return { lessons: out, counts, average: mean(latest), firstAverage: mean(first) };
}

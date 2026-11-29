import { lazy, Suspense } from "react";
import { lazyWithRetry } from "../lazyWithRetry";
import type { LessonComposeTarget } from "./lessonCompose";

// Tadris+ TU1 — the lessons panel is its own lazy chunk, fetched only when the selected class is a tutoring class. This wrapper is the
// only part in the Teacher Platform chunk (the same pattern as the class gradebook, GB3).
const TutoringLessonsPanel = lazy(lazyWithRetry(() => import("./TutoringLessonsPanel"), "tutoring-lessons"));

export type LessonRosterStudent = { userId: string; displayName: string; archived?: boolean };

export default function LazyTutoringLessons(props: { token: string; classroom: { classId: string; name: string; classType?: string } | null; classActive: boolean; students: LessonRosterStudent[]; reviewRefreshKey?: number; onOpenReview?: (assignmentId: string, studentId: string, attemptNumber: number) => void; onComposeForLesson?: (target: LessonComposeTarget) => void }) {
  if (!props.classroom || props.classroom.classType !== "tutoring") return null;
  return <Suspense fallback={null}><TutoringLessonsPanel key={props.classroom.classId} token={props.token} classroom={props.classroom} classActive={props.classActive} students={props.students} reviewRefreshKey={props.reviewRefreshKey} onOpenReview={props.onOpenReview} onComposeForLesson={props.onComposeForLesson} /></Suspense>;
}

// Shared TYPES for the Assignments & Gradebook workspace (UX-5). Presentation components receive these shapes
// and callbacks from AssignmentsPanel. Since Phase 21G.1 the single owner of state, API handlers, mutations,
// authoritative snapshots and lifecycle semantics is useAssignmentsController; grading resolution (rowGrading)
// and the other pure view rules live in assignmentsView.ts.
import type { GradingStatus } from "../gradingStatus";

export type Classroom = { classId: string; name: string; grade: string; active: boolean; status?: string };
export type Item = { assignmentId: string; classId: string; className: string; title: string; instructions: string; status: "draft" | "published" | "archived"; openAt: string; dueAt: string; questionCount: number; totalMarks: number; maxAttempts: number; durationMinutes?: number; attemptPolicy?: string; /** P4 — the optional type label ("" or absent = none). */ assignmentType?: string; resultsRelease?: string; resultsReleasedAt?: string; latePolicy?: import("./latePolicy").LatePolicy | null; showSolutionReplays?: boolean; solutionReplayCount?: number; archivedAt?: string; archivedBy?: string; archivedFromStatus?: string; archiveReason?: string;
  // Phase 14A — present only on assignments created from a GOVERNED exam: the exact immutable published revision they bind.
  source?: { kind: "governed-revision"; examId: string; revisionId: string; revisionNumber: number; contentHash: string } };
// Read-only deletion impact (Roadmap #7) returned by action:"deleteImpact".
export type Impact = { assignmentId: string; status: string; submissionDocuments: number; studentsWithCompletedAttempts: number; completedAttempts: number; activeAttempts: number; draftDocuments: number; canPurge: boolean };
export type Exam = { examId?: string; title?: string; totalMarks?: number; questions?: unknown[]; sections?: unknown[] };
export type SavedExam = { blobName: string; examId: string; title: string; savedAt: string; questionCount: number; totalMarks: number };
// Phase 17D-A — server-derived aggregate coding grading status of an attempt (present only while something is still open).
export type CodingGradingStatus = { pending: number; retryable: number; stale: number };
// Phase 17E-D — the compact teacher evidence summary of an attempt and the assignment totals (server-derived; never per-case).
export type { CodingEvidenceSummary } from "../coding/codingTeacherEvidence";
export type CodingEvidenceTotals = { open: number; delayed: number; superseded: number };
export type Attempt = { attemptNumber: number; score: number; late?: import("./latePolicy").LateStamp; rawScore?: number; latePenalty?: number; totalMarks: number; percentage: number; submittedAt: string; finalized: boolean; manualReviewMarks: number; gradingStatus?: GradingStatus; technicalHolds?: number; startedAt?: string; endedAt?: string; endReason?: string; timedOut?: boolean; codingGrading?: CodingGradingStatus; codingEvidenceSummary?: import("../coding/codingTeacherEvidence").CodingEvidenceSummary };
export type ActiveAttempt = { attemptNumber: number; startedAt: string; endsAt: string; extendedEndsAt?: string; status?: string; lastSavedAt?: string; attemptEpoch?: number; pauseCount?: number; pausedAt?: string; pausedRemainingMs?: number | null; runEndsAt?: string };
/** Tadris+ P5-B3b — a student the owner moved to another teacher: the result stays here as «منقول», read-only. */
export type MovedStudentResult = { studentId: string; studentName: string; studentCode: string; movedOut: true; /** Tadris+ P11-A — removed from this class as a shared class (not transferred). */ leftClass?: boolean; movedAt: string; gradingStatus?: GradingStatus; latestResult: Attempt | null; attemptsUsed: number };
export type StudentResult = { studentId: string; studentName: string; studentCode: string; attemptsUsed: number; allowedAttempts: number; dueAtOverride: string | null; attemptStatus?: string; gradingStatus?: GradingStatus; activeAttempt?: ActiveAttempt | null; effectiveAttemptEndsAt?: string; attemptDurationEndsAt?: string; attemptExpired?: boolean; canStartAttempt?: boolean; canWrite?: boolean; timed?: boolean; durationMinutes?: number; attempts: Attempt[]; latestResult: Attempt | null };
// The authoritative lifecycle snapshot every mutating teacher action returns (B2B #18) — merged into the row.
export type LifecycleSnap = Partial<StudentResult>;
export type Stats = { students: number; submitted: number; pendingReview: number; finalized?: number; notSubmitted?: number; active?: number; average: number | null; highest: number | null; lowest: number | null };
export type GradebookFilter = "all" | "pendingReview" | "final" | "notSubmitted" | "active";
export type GradebookSort = "name" | "pendingFirst" | "highest" | "lowest";
export type QuestionStat = { questionId: string; number: number; text: string; type: string; maxMarks: number; studentsAnalyzed: number; correctCount: number; correctRate: number | null; averageScore: number | null; averagePercentage: number | null; manualReviewCount: number; difficulty: "easy" | "medium" | "hard" | null };
// Phase 21G.4 — one cell per question of a student's latest attempt: a pending cell (manual review, a technical hold, open coding
// execution) carries no score by contract.
export type QuestionCell = { state: "graded"; score: number } | { state: "pending" } | { state: "none" };
export type StudentQuestionRow = { studentId: string; studentName: string; studentCode: string; attemptNumber: number | null; cells: QuestionCell[] };
export type ItemAnalysis = { assignmentId: string; title: string; studentsInClass: number; studentsSubmitted: number; attemptsAnalyzed: number; questions: QuestionStat[]; students?: StudentQuestionRow[] };
export type AnalysisSort = "number" | "hardest" | "easiest";
export type SourceMode = "mine" | "library";
export type WorkspaceMode = "list" | "composer";
// Lightweight lifecycle labels for the gradebook (B2A #22): لم يبدأ / قيد المحاولة / مسودة / تم التسليم / انتهى الوقت.
// Phase 7A adds «متوقفة مؤقتًا» (a paused save-&-resume attempt) and «غادر صفحة الامتحان» (a strict attempt ended by leaving).
// Phase 7B adds «أنهى المعلم المحاولة» (the teacher ended the student's current attempt from the gradebook).
export const LIFECYCLE_LABEL: Record<string, string> = { notStarted: "لم يبدأ", started: "قيد المحاولة", draft: "مسودة", paused: "متوقفة مؤقتًا", submitted: "تم التسليم", timedOut: "انتهى الوقت", integrityExit: "غادر صفحة الامتحان", teacherEnded: "أنهى المعلم المحاولة" };
export const STATUS_LABEL: Record<Item["status"], string> = { published: "منشور", draft: "مسودة", archived: "مؤرشف" };
// Phase 21G.2 — the progress of a published assignment (GET /api/assignment-progress): the gradebook's own figures.
export type AssignmentProgress = { assignmentId: string; classId: string; expected: number; submitted: number; notSubmitted: number; pendingReview: number; graded: number; active: number; average: number | null; lastSubmittedAt: string };

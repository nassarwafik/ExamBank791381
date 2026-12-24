// Shared TYPES for the Classes & Students workspace (UX-4). Presentation components receive these
// shapes and callbacks from TeacherPlatform, which remains the single owner of state, API handlers,
// mutations, authoritative reload decisions and lifecycle semantics.
import type { GradingStatus } from "../gradingStatus";
import type { AssignmentProgress } from "./assignmentProgress";

export type ClassArchiveView = "active" | "archived";
// Class Learning Materials — an INDEPENDENT domain from projects (programCodes) and from exam assignments.
// `courseId` = the book/course the class uses; `visibleModuleIds` = the modules CURRENTLY published to its students
// (canonical content order, server-normalized). A course may be attached with [] (nothing released yet).
/** 899371 P13 (D1) — `releasedModuleIds`: the modules whose BOOK solutions / output tracers the teacher opened to the class (absent = none). */
export type ClassLearningMaterial = { courseId: string; visibleModuleIds: string[]; releasedModuleIds?: string[]; /** T11 */ studentTools?: unknown };
/** One releasable module as the server publication registry describes it (identity + title + content order only). */
export type LearningCatalogModule = { moduleId: string; title: string; order: number };
/** One publishable course from GET /api/learning-materials-catalog (production-approved modules only, no bodies). */
export type LearningCatalogCourse = { courseId: string; title: string; subject: string; modules: LearningCatalogModule[] };
/** Tadris+ TU1 — «صف عادي» / «تعليم فردي». Omitted by an older API → regular. */
export type ClassType = "regular" | "tutoring";
// Tadris+ O4 — `labMode: true` only when the class's «وضع مختبر المدرسة» is on (the server omits it otherwise).
export type Classroom = { classId: string; name: string; grade: string; schoolYear: string; classType?: ClassType; labMode?: boolean; programCode?: string; programCodes?: string[]; active: boolean; status?: string; archivedAt?: string; archivedBy?: string; archiveReason?: string; graduationYear?: string; studentCount: number; createdAt: string; learningMaterials?: ClassLearningMaterial[] };
export type ProjectOption = { projectCode: string; title: string };
/** Photo METADATA only (the bytes are served by /api/student-profile-photo on demand); null = no photo. */
export type ProfilePhotoMeta = { version: number; updatedAt: string };
export type Student = { userId: string; code: string; identityNumber: string; firstName: string; familyName: string; displayName: string; classId: string; active: boolean; archived: boolean; createdAt: string; updatedAt: string; lastLoginAt: string; submittedAssignmentsCount: number; likesCount: number; profilePhoto?: ProfilePhotoMeta | null; avatarId?: string; /** QA-7 — the teacher-edit version the server reported (asserted on update). */ profileRevision?: number; /** Tadris+ P11-A — added to this class by the owner from ANOTHER teacher's class: the account is managed by the first teacher; here the student can only be removed from the class. */ shared?: boolean; /** Roster polish R4 — «سلّم س من م» in the listed class, counted by the server; absent without assignment access, for an archived row or a row added since the last read. */ assignmentProgress?: AssignmentProgress };
export type Credential = { userId?: string; firstName?: string; familyName?: string; displayName?: string; code: string; identityNumber?: string; password: string };
export type BulkStudent = { firstName: string; familyName: string; identityNumber: string };
export type BulkError = { index?: number; firstName?: string; familyName?: string; identityNumber?: string; displayName?: string; code?: string; error: string; userId?: string };
export type ImportPreviewRow = { index: number; firstName: string; familyName: string; identityNumber: string; status: "valid" | "duplicate" | "invalid"; error: string; existingStudent?: { userId: string; displayName: string; classId: string; className: string; active: boolean; archived: boolean } | null };
export type SubmittedAssignment = { assignmentId: string; title: string; submittedAt: string; latestAttemptNumber: number; attemptsUsed: number; allowedAttempts: number; score: number; totalMarks: number; percentage: number; gradingStatus?: GradingStatus; finalized?: boolean; isCurrentClassAssignment: boolean; dueAt: string; dueAtOverride: string | null; effectiveDueAt: string };
export type StudentProfile = {
  student: Student;
  classroom: { classId: string; name: string; grade: string; schoolYear: string } | null;
  stats: { assigned: number; completed: number; pending: number; average: number | null; lastLoginAt: string };
  assignments: Array<{ assignmentId: string; title: string; status: string; dueAt: string; totalMarks: number; attemptsUsed: number; latestScore: number | null; latestPercentage: number | null; submittedAt: string; gradingStatus?: GradingStatus; finalized?: boolean }>;
  submittedAssignmentsCount: number;
  submittedAssignments: SubmittedAssignment[];
  /** Additive (same authorities as the student dashboard): global Strength + rank, recognition, project summaries. */
  strength?: { totalPoints: number; rawTotalPoints?: number; examPoints: number; practicePoints: number; studyPoints?: number; gamePoints?: number; projectPoints: number; stagePoints?: number; stageMaxPoints?: number; stageNumber?: number; stageCount?: number; withinStagePoints?: number; stageBlockSize?: number; stagePercent?: number; legacyRank?: { tier: string | null; level: number; nextTier: string | null } | null } | null;
  recognition?: { medals: { total: number; gold: number; silver: number; bronze: number }; reactionsReceived: { total: number; byType: Record<string, number> }; achievements: { total: number; byType: Record<string, number> } } | null;
  projectSummaries?: { projectCode: string; title: string; overallProgress: number; complete: boolean }[];
  /** Tadris+ P7-A1 — parts the teacher's access does not include, not computed by the server (["assignments"]); absent = none. */
  withheld?: string[];
};
export type SortKey = "firstName" | "familyName" | "identityNumber" | "status" | "assignments";
export type StatusFilter = "all" | "active" | "disabled" | "archived" | "neverLogged" | "missedAssignment";
export type BulkOperation = "activate" | "deactivate" | "archive" | "unarchive" | "move" | "resetpasswords" | "delete";
export type ProfileSection = "summary" | "history";

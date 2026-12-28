import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import type { FormEvent } from "react";
import { ONCE_SHOWN_LEAVE } from "./bagrutScreens/onceShown";
import { lazyWithRetry } from "./lazyWithRetry";
// Phase 8E-5 — the STUDENT PORTAL is a LAZY chunk: the login page, the session-validation boot and every teacher
// session never download it. It is rendered — and therefore fetched — only once the session is AUTHORITATIVELY
// validated as a student (sessionValidated && sessionRole === "student"); a stored/stale role never decides this.
// lazyWithRetry keeps the one-shot stale-chunk deployment recovery. Guarded by scripts/check-bundle-budget.mjs.
// 21E.1 — App.tsx is in the initial bundle: its dialogs (the marks-distribution choice and the shared confirmation through
// useDeferredConfirm) load on first use, so the dialog layer never ships at startup (bundle guard).
const Dialog = lazy(lazyWithRetry(() => import("./ui/Dialog"), "teacher-marks-distribution-dialog"));
const StudentPortal = lazy(lazyWithRetry(() => import("./StudentPortal"), "student-portal"));
// Heavy, chart-bearing modules are code-split so they load only when opened (keeps the main bundle down).
// Phase 11D — every teacher/builder destination below uses the same one-shot stale-chunk deployment recovery as the
// Student Portal / Teacher Platform: a tab opened before a deploy that asks for an old chunk reloads ONCE (keyed by the
// stable literal key; never user data), otherwise the error reaches the ErrorBoundary. Pinned by
// src/deploymentRecovery.inventory.11d.test.ts.
const ProjectTracker = lazy(lazyWithRetry(() => import("./projects/ProjectTracker"), "teacher-project-tracker"));
const ProjectHub = lazy(lazyWithRetry(() => import("./projects/ProjectHub"), "teacher-project-hub"));
const TeacherHome = lazy(lazyWithRetry(() => import("./teacher/TeacherHome"), "teacher-home"));
const ReportsCenter = lazy(lazyWithRetry(() => import("./reports/ReportsCenter"), "teacher-reports"));
const ExamBankPage = lazy(lazyWithRetry(() => import("./bank/ExamBankPage"), "teacher-exam-bank"));
// Learning Materials (المواد التعليمية) — Phase 1 foundation; code-split so it only loads when opened.
const LearningMaterialsPage = lazy(lazyWithRetry(() => import("./learning/LearningMaterialsPage"), "teacher-learning-materials"));
const TeacherGamesPage = lazy(lazyWithRetry(() => import("./games/TeacherGamesPage"), "teacher-games"));
// Phase 5C — teacher messaging (direct conversations + class announcements), code-split like the other destinations.
const TeacherMessagesPage = lazy(lazyWithRetry(() => import("./messages/TeacherMessagesPage"), "teacher-messages"));
// Phase 14B — the Review Inbox («مراجعات النشر»): a global workflow page for the reviewer / approver / publisher, lazy like every teacher page.
const ReviewInboxPage = lazy(lazyWithRetry(() => import("./governance/ReviewInboxPage"), "teacher-review-inbox"));
// BGR5 — «بجروتي+» (the coordinator's and the homeroom teacher's screens) is its own lazy chunk; only the tiny scope probe is in this bundle.
const BagrutPage = lazy(lazyWithRetry(() => import("./bagrutScreens/BagrutPage"), "teacher-bagrut"));
const VolunteerPage = lazy(lazyWithRetry(() => import("./volunteerScreens/VolunteerPage"), "teacher-volunteer"));
// Structured Exam Builder (Phase 2) — code-split so it only loads when a teacher opens it.
const StructuredExamBuilder = lazy(lazyWithRetry(() => import("./StructuredExamBuilder"), "structured-exam-builder"));
const SmartStructuredExamImportWizard = lazy(lazyWithRetry(() => import("./SmartStructuredExamImportWizard"), "smart-structured-import"));
import { withTrackingCode } from "./lib/requestTrace";
import { isStructuredExam } from "./examShape";   // P2 — not ./examTypes: that module carries the question type catalog
import type { StructuredExam, BuilderImageAsset } from "./examTypes";
import { useAutoRefresh } from "./ui/useAutoRefresh";
import { SAVE_LABELS } from "./teacher/saveLabels";
import { useDeferredConfirm } from "./ui/useDeferredConfirm";
import { prefetchConfirmDialog, whenIdle } from "./ui/confirmPrefetch";
import type { AiImageRequestQuestion } from "./questionMedia";
import type { BankPickerService } from "./StructuredExamBuilder";
import type { GovernanceService } from "./examGovernance";
import type { SimulationService } from "./smartsim/simulationService";
import type { MeshAssetService } from "./meshModels/meshAssetService";
import type { AiAuthorResponse, AiAuthorService, AiScenarioResponse } from "./aiAuthoring/aiAuthorService";
import type { AssessmentPresetService } from "./presets/assessmentPresetClient";
import type { BankQuestionRow } from "./bank/bankQuestionModel";
import type { BankExamQuestion } from "./structuredExamProductivity";
import type { StructuredExamUpdater } from "./examBuilderState";
import { newExamId } from "./examIds";
import type { EditMeta } from "./examHistory";
const SaveConflictDialog = lazy(lazyWithRetry(() => import("./studio/SaveConflictDialog"), "save-conflict-dialog"));
// Phase 21F.7 — «امتحاناتي» (the Studio home) and its «من قالب أكاديمي» library load on demand, with the same stale-chunk recovery.
const StudioExamsHome = lazy(lazyWithRetry(() => import("./studio/StudioExamsHome"), "studio-exams-home"));
const HomePresetLibrary = lazy(lazyWithRetry(() => import("./presets/PresetLibraryPanel"), "studio-home-presets"));
// Phase 13A — the structured exam lives in a HISTORY authority (undo / redo / saved checkpoint / recovery).
import { useExamStudioController } from "./studio/useExamStudioController";
import { readBuilderLayout, writeBuilderLayout, type BuilderLayout } from "./studio/studioPreference";
import { examSaveState, isExamDirty } from "./examHistory";
import "./project794589.css";
// Phase 8E-4 — the teacher PLATFORM (classes / students / assignments / audit / dashboard workspace) is a LAZY chunk:
// students, the login page, the session-validation boot and the other teacher destinations never download it; it
// is fetched the first time teacherView === "platform" renders and then served from the module cache. lazyWithRetry
// keeps the one-shot stale-chunk deployment recovery. Guarded by scripts/check-bundle-budget.mjs (npm run build).
const TeacherPlatform = lazy(lazyWithRetry(() => import("./TeacherPlatform"), "teacher-platform"));
// Phase 19E bundle relief — the import panel (a teacher destination) loads on demand; the session state stays lifted here.
const ImportQuestionsPanel = lazy(lazyWithRetry(() => import("./ImportQuestionsPanel"), "teacher-import-questions"));
import { createEmptyImportSession } from "./importSession";
import type { ImportSessionState } from "./ImportQuestionsPanel";
import { IconUser, IconLock, IconWarning, IconChevronDown, IconImage, IconSparkles, IconGraduation, IconAssignments, IconProjects, IconBook, IconHeart } from "./icons";
import BrandMark from "./ui/BrandMark";
// P2 — the teacher's app shell loads as its own chunk (./shell/TeacherAppShellGate, ./shell/teacherAppShellPreload: preloaded once a
// teacher is known, rendered directly when ready). Its stylesheets stay HERE, at the shell's former place in the import order, so
// the stylesheet cascade is unchanged (src/startupBundle.p2.test.ts).
import "./ui/schoolBadge.css";
import "./ui/ui.css";
import "./ui/kit.css";
import "./shell.css";
import "./shell/teacher-nav-21e.css";
import "./shell/bottom-bar.css";
// P2 review fix 1 — two small modules the shell brought into the initial JavaScript stay there: useFocusTrap (the Learning Reader's
// first load, every dialog) and IconButton. As chunks of their own the Reader's first load paid for them alone (its headroom under
// LEARNING_BUDGETS_KB.readerFirstLoad fell from 739 to 106 B); here they cost the initial graph about 600 B
// (docs/performance-initial-bundle-p2.md).
import "./ui/useFocusTrap";
import "./ui/IconButton";
import TeacherAppShell from "./shell/TeacherAppShellGate";
import { preloadTeacherAppShell, subscribeTeacherAppShellPreload, teacherAppShellPreloadSettled, withinTeacherShellWait, TEACHER_SHELL_WAIT_MS } from "./shell/teacherAppShellPreload";
import { parseTeacherAccess, type TeacherAccessView } from "./shell/teacherAccess";
import { useBagrutAlerts, useBagrutEntry } from "./bagrutScreens/bagrutEntry";
import { useVolunteerEntry } from "./volunteerScreens/volunteerEntry";
import { TeacherAccessContext } from "./shell/teacherAccessContext";   // Tadris+ P8-B1
import { parseTeacherTrial, type TeacherTrialView } from "./shell/TrialNotice";
import { parseSchoolIdentity, SCHOOL_LOGO_URL, type SchoolIdentity } from "./shell/schoolIdentity";
import { useProfilePhoto } from "./ui/useProfilePhoto";
import { SchoolBadgeContext } from "./shell/schoolContext";
import { type TeacherNavId } from "./shell/teacherNav";
import { NO_PROJECT_ATTENTION, projectAttentionOf, type ProjectAttention, type ProjectsSummaryResponse } from "./projects/projectAttention";
import { queueItemKey, queueNeighbour, queueView, type ProjectDrillTarget, type ProjectEvaluationQueue, type ProjectEvaluationQueueItem, type ProjectStudentRef } from "./projects/drillTarget";
import type { AssignmentDrill, AssignmentDrillTarget } from "./assignments/drillTarget";
import type { LessonCompose, LessonComposeTarget } from "./tutoring/lessonCompose";
import { QuestionTextBlock, parseTable } from "./questionContent";
import { buildQualityIssues, questionHasAnswer, type QualityIssue, type QualityIssueCode } from "./examDraftQualityChecks";
export { buildQualityIssues, type QualityIssue, type QualityIssueCode };
import { normalizeExamTheme, EXAM_THEMES, THEME_LABELS } from "./examTheme";
import type { ExamTheme } from "./examTheme";
import { createPortal } from "react-dom";
// Phase 21D-B.3 bundle relief — the flat-exam theme preview is a user-opened dialog, so it loads on demand (one-shot deployment recovery).
const ExamPreview = lazy(lazyWithRetry(() => import("./ExamPreview"), "teacher-theme-preview"));
import { GENERAL_INSTRUCTION_TEMPLATES, findGeneralInstructionTemplate } from "./instructionTemplates";
import ThemeMiniPreview from "./ThemeMiniPreview";
// Phase 21I — the request's route card and the routing contract load on demand (after an analysis), outside the initial bundle.
const ExamRouteCard = lazy(lazyWithRetry(() => import("./ExamRouteCard"), "exam-route-card"));
import type { ComposerPrefill, ExamRoute, ExamRouteDecision } from "./examRequestRouting";
import { BRAND_NAME, BRAND_TAGLINE } from "./brand";
import "./App.css";
import "./platform.css";
import "./page-parts.css";
import "./shell.css";
import "./dashboard-pro.css";
import "./builder-pro.css";
import "./studentexam-pro.css";
import "./review-pro.css";
import "./assignments-pro.css";
import "./studentportal-pro.css";
import { teacherProfileApi, resolveTeacherDisplayName, type TeacherProfile } from "./teacher/teacherProfile";
import { hasRecoveryDraft, purgeLegacyRecoveryDraft, readRecoveryDraft, removeRecoveryDraft, writeRecoveryDraft } from "./legacyRecoveryDraft";
import { TEACHER_SESSION_EXPIRED_EVENT, expiredSessionToken } from "./teacherFetch";
import { NETWORK_ERROR_TEXT, UNEXPECTED_RESPONSE_TEXT, userFacingMessage } from "./userFacingErrors";
import "./login-pro.css";
import { isLearningLocation } from "./learning/learningRoute";
import { isBagrutLocation } from "./bagrutScreens/bagrutRoute";   // BGR26 — a «بجروتي+» link (#/bagrut/…) opens the module
import { endTeacherServerSession } from "./teacher/teacherServerLogout";
import QrSignInEntry from "./qrLogin/QrSignInEntry";   // Tadris+ QR-2
import InstallSignInEntry from "./pwa/InstallSignInEntry";   // PWA-INSTALL-ALL — «تثبيت التطبيق» on the sign-in page
import AccountTypeSwitch from "./signin/AccountTypeSwitch";   // Tadris+ SIGN-IN-1
import { signInPlatformAndReload } from "./qrLogin/qrSession";
// FINAL_BUILDER_PHASE_6
// EXAMBANK_2_PHASE_A
// EXAMBANK_2_PHASE_B
// EXAMBANK_2_PHASE_C
// EXAMBANK_2_PHASE_D
// EXAMBANK_IMAGE_UPLOAD_AND_TYPE_CONVERSION

type DifficultyMap = Record<"1" | "2" | "3" | "4" | "5", number>;

export type ExamPlan = {
  title: string;
  originalRequest: string;
  totalQuestions: number;
  requestedQuestionCount: number;
  totalMarks: number;
  allowedDifficulties?: number[];
  allowedTypes?: string[];
  sectionTargets: {
    BASIC: number;
    INFRASTRUCTURE: number;
  };
  difficultyTargets: DifficultyMap;
  topicTargets: Array<{
    topic: string;
    count: number;
  }>;
  excludedTopics: string[];
  typeTargets: {
    multipleChoice: number;
    fillBlank: number;
    wordBank: number;
    open: number;
  };
  minimums: {
    images: number;
    cli: number;
    calculations: number;
  };
  rules: {
    excludeNeedsReview: boolean;
    avoidSameFamily: boolean;
    preferOfficialSources: boolean;
    avoidPreviouslyUsed: boolean;
    recentExamCount: number;
  };
  explanation: string;
  aiProvider?: "glm" | "qwen" | "qwenplus" | "openai";
  aiModel?: string;
  /** Phase 21I — the subject the request was routed by (server-decided; informational for the bank plan). */
  subjectDomain?: string;
};

export type TopicOption = { code: string; name: string; parent: string | null };
type FacetCount = { topic?: string; difficulty?: number; type?: string; count: number };
type ExamAvailability = {
  availableCount: number;
  topicFacets: FacetCount[];
  difficultyFacets: FacetCount[];
  typeFacets: FacetCount[];
  preview?: Array<{ id: string; text: string; topic: string; difficulty: number; type: string }>;
};

export type QuestionOption = {
  value?: string;
  label?: string;
  text?: string;
  order?: number;
};

export type QuestionField = {
  id?: string;
  label?: string;
  order?: number;
  kind?: string;
  options?: QuestionOption[];
};

export type QuestionImageAsset = {
  id?: string;
  origin: "bank" | "ai-generated" | "uploaded";
  blobName?: string;
  contentType?: string;
  dataUrl: string;
};

export type ExamQuestion = {
  examQuestionId: string;
  origin: "bank" | "ai-generated" | "imported";
  bankQuestionId?: string;
  sourceId?: string;
  sourceQuestionId?: string;
  questionNumber?: string;
  section: "BASIC" | "INFRASTRUCTURE";
  topic: string;
  secondaryTopics: string[];
  difficulty: number;
  difficultyLabel: string;
  familyKey: string;
  hasCLI: boolean;
  requiresCalculation: boolean;
  presentationType:
    | "multipleChoice"
    | "fillBlank"
    | "wordBank"
    | "open"
    | "matching"
    | "ordering";
  bankType?: string;
  marks: number;
  locked: boolean;
  text: string;
  textHtml?: string;
  options: QuestionOption[];
  fields: QuestionField[];
  parts: unknown[];
  answer: Record<string, unknown>;
  hint?: string;
  teacherNote: string;
  aiInstruction: string;
  wasModified: boolean;
  wordBank?: string[];
  image: {
    exists: boolean;
    visible: boolean;
    origin: "bank" | "ai-generated" | "uploaded" | null;
    assets: QuestionImageAsset[];
    prompt: string | null;
  };
  history: unknown[];
  redoStack: unknown[];
};

export type ExamMetadata = {
  school: string;
  subject: string;
  grade: string;
  className: string;
  teacherName: string;
  date: string;
  duration: string;
  semester: string;
  generalInstructions: string;
};

export type ExamDraft = {
  schemaVersion: number;
  examId: string;
  title: string;
  originalRequest: string;
  plan: ExamPlan;
  totalMarks: number;
  status: "draft" | "final";
  createdAt: string;
  updatedAt: string;
  metadata?: ExamMetadata;
  presentationTheme?: ExamTheme;
  questions: ExamQuestion[];
  summary: {
    sections: Record<string, number>;
    difficulty: DifficultyMap;
    topics: Record<string, number>;
    types: Record<string, number>;
    images: number;
    cli: number;
    calculations: number;
  };
  warnings: string[];
  revisionHistory: unknown[];
};

type ApiError = {
  ok?: boolean;
  error?: string;
};

type SavedExamListItem = {
  blobName: string;
  examId: string;
  title: string;
  savedAt: string;
  questionCount: number;
  totalMarks: number;
};

type SavedTemplateListItem = {
  blobName: string;
  templateId: string;
  title: string;
  savedAt: string;
  totalMarks: number;
  totalQuestions: number;
};

type GlobalAiOperation = {
  examQuestionId: string;
  action: "modify" | "replace";
  targetTopic: string;
  targetDifficulty: number;
  targetType:
    | ""
    | ExamQuestion["presentationType"];
  instruction: string;
};

export const difficultyNames: Record<number, string> = {
  1: "Easy",
  2: "Easy-Medium",
  3: "Medium",
  4: "Harder",
  5: "Advanced"
};

export const typeNames: Record<ExamQuestion["presentationType"], string> = {
  multipleChoice: "أمريكي",
  fillBlank: "أكمل الناقص",
  wordBank: "مخزن كلمات",
  open: "مفتوح",
  matching: "طابق",
  ordering: "رتّب"
};

function defaultExamMetadata(): ExamMetadata {
  return {
    school: "",
    subject:
      "شبكات الاتصال",
    grade: "",
    className: "",
    teacherName: "",
    date: "",
    duration: "",
    semester: "",
    generalInstructions:
      "أجب عن جميع الأسئلة، واقرأ السؤال جيدًا قبل الإجابة."
  };
}

export function buildExamCopy(exam: ExamDraft): ExamDraft {
  const now = new Date().toISOString();
  return {
    ...(JSON.parse(JSON.stringify(exam)) as ExamDraft),
    examId: newExamId(),
    title: exam.title + " - نسخة",
    createdAt: now,
    updatedAt: now
  };
}

export function mergeTemplateIntoGeneratedExam(
  generated: ExamDraft,
  template: { metadata?: ExamMetadata; presentationTheme?: ExamTheme }
): ExamDraft {
  return {
    ...generated,
    metadata: {
      ...defaultExamMetadata(),
      ...(template.metadata || {})
    },
    presentationTheme: template.presentationTheme
  };
}

function getStoredToken() {
  try {
    return sessionStorage.getItem("examBankBuilderToken") || "";
  }
  catch {
    return "";
  }
}

function getStoredRole():
  "teacher" |
  "student" |
  "" {
  try {
    const stored =
      sessionStorage
        .getItem(
          "examBankSessionRole"
        );

    if (
      stored ===
        "teacher" ||
      stored ===
        "student"
    ) {
      return stored;
    }

    return getStoredToken()
      ? "teacher"
      : "";
  }
  catch {
    return "";
  }
}

// P2 review fix 1 — a stored teacher session starts loading the teacher's app shell as soon as this module runs, before React's first
// render (the useEffect below starts it otherwise): the shell then arrives as early as it can. Code only: nothing is sent to the API
// and nothing is rendered from the (still unverified) stored role.
if (typeof window !== "undefined" && getStoredToken() && getStoredRole() === "teacher") void preloadTeacherAppShell();

function getStoredDisplayName() {
  try {
    return sessionStorage
      .getItem(
        "examBankSessionDisplayName"
      ) || "";
  }
  catch {
    return "";
  }
}

// Sign-out hotfix — App keeps everything a session opened, listed or typed in its own state. Ending the session replaces that whole
// instance (a new key), so nothing of it can reach whoever signs in next on the same tab, whatever state is added later; an answer still on
// its way belongs to the replaced instance and changes nothing.
function App() {
  const [session, setSession] = useState(0);
  return <SessionApp key={session} resumeStored={session === 0} onSessionEnded={() => setSession(n => n + 1)} />;
}

/** `resumeStored`: only the page's first session may continue a stored one; after a sign-out the next starts signed out, whatever the storage holds. */
function SessionApp({ resumeStored, onSessionEnded }: { resumeStored: boolean; onSessionEnded: () => void }) {
  const [token, setToken] = useState(() => (resumeStored ? getStoredToken() : ""));
  // 21E.1 — every confirmation goes through the shared accessible ConfirmDialog (never window.confirm / window.prompt);
  // the marks-distribution choice («متساوٍ» / «حسب الصعوبة») is a small Dialog instead of the former window.prompt("1" | "2").
  const { confirm, confirmDialog } = useDeferredConfirm();
  const [marksDistributionOpen, setMarksDistributionOpen] = useState(false);
  const [marksDistributionUsed, setMarksDistributionUsed] = useState(false);   // once opened, the lazy Dialog stays mounted
  const marksByDifficultyRef = useRef<HTMLButtonElement>(null);                  // focus starts on «حسب الصعوبة» (the former prompt default «2»)
  // Teacher self-profile (name / preset icon / photo metadata) — loaded once per teacher session; the sidebar and
  // the display-name authority (profile → session → "المعلم") read it. Failures leave the fallback name.
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);

  const [
    sessionRole,
    setSessionRole
  ] =
    useState<
      "teacher" |
      "student" |
      ""
    >(
      getStoredRole
    );

  const [
    sessionDisplayName,
    setSessionDisplayName
  ] =
    useState(
      getStoredDisplayName
    );

  // Roadmap #8 §13 — validate a stored session against the server BEFORE rendering an authenticated app,
  // so a stale/expired/revoked token in sessionStorage never briefly renders the teacher/student UI. Only
  // starts in the "checking" state when a token is already stored (a fresh visitor sees the login form
  // immediately). sessionStorage remains the token store — nothing moves to localStorage.
  const [sessionChecking, setSessionChecking] = useState(() => Boolean(token));
  // P2 — the teacher's app shell is its own chunk. It starts loading as soon as a teacher session is known (a stored one while the
  // server validates it), on the sign-in screen once the browser is idle (the bytes the initial JavaScript carried before P2, now
  // after the first paint), and at the sign-in submit, so the shell renders directly, without a loading step. Loading the shell's
  // code is not a teacher request: nothing is sent to the API and nothing is rendered from the (still unverified) stored role.
  // The preload's changes re-render App as a normal update (a subscription, not useSyncExternalStore, whose synchronous render would
  // commit the home page's own Suspense fallback before its chunk can answer, then hold the page for React's reveal throttle).
  const [, setTeacherShellPreloadTick] = useState(0);
  useEffect(() => subscribeTeacherAppShellPreload(() => setTeacherShellPreloadTick(n => n + 1)), []);
  useEffect(() => {
    if (!token || sessionRole !== "teacher") return;
    void preloadTeacherAppShell();
    // The home page's chunk comes with it when home is the landing view (teacherView's own default): the shell and the home page then
    // appear together, as when the shell was in the initial JavaScript. A warm-up only: a failure is ignored (TeacherHome's lazy
    // component loads it again, with its one-shot recovery).
    if (!isLearningLocation() && !isBagrutLocation()) import("./teacher/TeacherHome").catch(() => undefined);
  }, [token, sessionRole]);
  useEffect(() => {
    if (token) return undefined;                                   // the sign-in screen only (App renders nothing else without a token)
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => { void preloadTeacherAppShell(); }, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => { void preloadTeacherAppShell(); }, 1500);
    return () => window.clearTimeout(t);
  }, [token]);

  // PROD HOTFIX §2 — a session is "validated" ONLY once /api/platform-session has AUTHORITATIVELY returned a role
  // (a 200 with ok:true + role), or a fresh login just established one. A stored token whose validation is currently
  // unavailable (transient 5xx/429/network/malformed 200) is deliberately NOT validated: we must never launch a
  // role-specific UI or fire a role-specific request from an UNVERIFIED (possibly stale) stored role, because the
  // stored role can disagree with the token (e.g. stored "teacher" + a valid student token → a teacher request with
  // a student token → 401 → logout → the valid student session is destroyed). Until an authoritative role is
  // established we hold a controlled retry state (see the render branch) instead of entering the app on a stale role.
  const [sessionValidated, setSessionValidated] = useState(false);
  // P2 — the session-check hold for the teacher's shell (see teacherShellPending below) lasts at most TEACHER_SHELL_WAIT_MS.
  const [teacherShellHoldTimedOut, setTeacherShellHoldTimedOut] = useState(false);
  const teacherShellHoldWanted = Boolean(token) && sessionValidated && sessionRole === "teacher" && !teacherAppShellPreloadSettled();
  useEffect(() => {
    if (!teacherShellHoldWanted || teacherShellHoldTimedOut) return undefined;
    const timer = window.setTimeout(() => setTeacherShellHoldTimedOut(true), TEACHER_SHELL_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [teacherShellHoldWanted, teacherShellHoldTimedOut]);
  // Bumped by the manual "retry" action to re-run the boot validation probe below.
  const [sessionProbeNonce, setSessionProbeNonce] = useState(0);
  const [teacherAccess, setTeacherAccess] = useState<TeacherAccessView | null>(null);   // Tadris+ P3-C
  const [teacherAccessNonce, setTeacherAccessNonce] = useState(0);
  const [teacherTrial, setTeacherTrial] = useState<TeacherTrialView | null>(null);   // Trial accounts (display only)
  // Tadris+ P4-C — the school identity (presentation only) from the sign-in answer / the session probe; null = none (as before).
  const [sessionSchool, setSessionSchool] = useState<SchoolIdentity | null>(null);
  const schoolLogoUrl = useProfilePhoto(sessionSchool && sessionSchool.logoVersion ? SCHOOL_LOGO_URL : null,
    sessionRole === "student" ? { "x-student-token": token, Authorization: "Bearer " + token } : { "x-builder-token": token, Authorization: "Bearer " + token },
    sessionSchool ? sessionSchool.logoVersion : null);
  const schoolBadge = sessionSchool ? { name: sessionSchool.name, logoUrl: schoolLogoUrl } : null;
  function retrySessionValidation() { setSessionChecking(true); setSessionProbeNonce(n => n + 1); }

  const [
    teacherView,
    setTeacherView
  ] =
    useState<
      "home" |
      "builder" |
      "platform" |
      "import" |
      "project" |
      "reports" |
      "bank" |
      "learning" |
      "games" |
      "messages" |
      "reviews" |
      "bagrut" |
      "volunteer"
    >(
      // Phase L.2 — a Learning Materials link (#/learning/…) opens that page; everything else starts on the welcome page (TeacherHome).
      () => (isLearningLocation() ? "learning" : isBagrutLocation() ? "bagrut" : "home")
    );

  const [workspaceTab, setWorkspaceTab] = useState<"dashboard" | "students" | "assignments" | "audit">("dashboard");
  // Phase 12B — the transient assignment drill target (a Today Hub row: exact assignment + gradebook intent + seq). Only
  // openAssignmentTarget publishes it; ordinary workspace navigation, logout and the panel's own consumption clear it,
  // so a consumed or abandoned target can never replay. Nothing is persisted.
  const [assignmentDrill, setAssignmentDrill] = useState<AssignmentDrill | null>(null);
  const assignmentDrillSeq = useRef(0);
  // Tadris+ TU6 — «مهمة جديدة لهذه الحصة»: the same discipline as the drill (a sequenced, transient target; ordinary navigation, logout
  // and the panel's own consumption clear it; nothing persisted).
  const [lessonCompose, setLessonCompose] = useState<LessonCompose | null>(null);
  const lessonComposeSeq = useRef(0);

  function goToWorkspace(tab: "dashboard" | "students" | "assignments" | "audit") {
    setTeacherView("platform");
    setWorkspaceTab(tab);
    setAssignmentDrill(null);
    setLessonCompose(null);
  }
  /** A Today Hub row → the assignments workspace, scoped to that exact assignment (newest click always wins: fresh seq). */
  function openAssignmentTarget(target: AssignmentDrillTarget) {
    goToWorkspace("assignments");
    setAssignmentDrill({ ...target, seq: ++assignmentDrillSeq.current });
  }
  /** The panel applied (or safely declined) this target: forget it, unless a newer one is already waiting. */
  function consumeAssignmentDrill(seq: number) {
    setAssignmentDrill(d => (d && d.seq === seq ? null : d));
  }
  /** Tadris+ TU6 — a lesson's «مهمة جديدة لهذه الحصة» → the assignments workspace, its wizard on the lesson's class. */
  function openLessonCompose(target: LessonComposeTarget) {
    goToWorkspace("assignments");
    setLessonCompose({ ...target, seq: ++lessonComposeSeq.current });
  }
  function consumeLessonCompose(seq: number) {
    setLessonCompose(d => (d && d.seq === seq ? null : d));
  }

  // Projects navigation. projectCode "" => the projects hub; a specific code => that project's tracker
  // (tabs + class selector live inside ProjectTracker). UX-2: the sidebar has no project sub-navigation
  // any more (the hub and the tracker's class selector already provide it).
  const [projectCode, setProjectCode] = useState("");
  // UX-6a: the registry catalog is read ONCE here at teacher boot and passed down (shell breadcrumb, ProjectHub,
  // TeacherPlatform's class-project selector) — no consumer re-fetches it. Status/nonce drive the hub's states.
  const [projectList, setProjectList] = useState<{ projectCode: string; title: string; tracks: { trackId: string; title: string; icon?: string }[] }[]>([]);
  const [projectCatalogStatus, setProjectCatalogStatus] = useState<"loading" | "ready" | "error">("loading");
  const [projectCatalogNonce, setProjectCatalogNonce] = useState(0);
  // Global teacher "ready for review" queue (all projects, active classes) — one aggregated request.
  // Phase P6 — the same read also carries the students' own marks awaiting confirmation (`include=attention`): totals,
  // per project and per class, so the badge, the hub and the workspace class selector show them without another request.
  const [projectReady, setProjectReady] = useState<ProjectAttention>(NO_PROJECT_ATTENTION);
  // UX-6a review: App stays the ONE owner of the global ready summary. A successful project mutation that can
  // change ready-stage counts (status change, template update, project reset) bumps this nonce, which re-issues
  // exactly one aggregated projects-summary read; the hub cards and the sidebar badge then re-render from it.
  const [projectReadyNonce, setProjectReadyNonce] = useState(0);
  function refreshProjectReady() { setProjectReadyNonce(n => n + 1); }

  // Phase 9D — the transient drill target for the Today Hub's evaluation rows (project + class + student + seq).
  // Normal project navigation clears it; openProjectStudent publishes a fresh sequence every time so the same row
  // twice (or another student of the same project) is always observable by the mounted tracker.
  const [projectDrill, setProjectDrill] = useState<ProjectDrillTarget | null>(null);
  const projectDrillSeq = useRef(0);
  // Phase 9F — the evaluation queue session (transient App state only): the hub's server-ordered attention rows, the
  // current index and the items this session saw fully graded. Ordinary navigation (goToProjects, the sidebar, a manual
  // student open / view / class change inside the tracker) ends it; every queue move is a fresh 9D drill (new seq).
  const [evaluationQueue, setEvaluationQueue] = useState<ProjectEvaluationQueue | null>(null);
  const evaluationQueueId = useRef(0);
  function goToProjects(code: string) {
    setTeacherView("project");
    setProjectCode(code);
    setProjectDrill(null);
    setEvaluationQueue(null);
  }
  function openProjectStudent(ref: ProjectStudentRef) {
    setTeacherView("project");
    setProjectCode(ref.projectCode);
    setProjectDrill({ projectCode: ref.projectCode, classId: ref.classId, studentId: ref.studentId, seq: ++projectDrillSeq.current });
  }
  /** A Today Hub row: start the session at the clicked row (its rows, its order) and drill into that student. */
  function startEvaluationQueue(items: ProjectEvaluationQueueItem[], startIndex: number) {
    const index = Math.max(0, Math.min(items.length - 1, startIndex));
    if (!items.length) return;
    setEvaluationQueue({ id: ++evaluationQueueId.current, items, index, completed: [] });
    openProjectStudent(items[index]);
  }
  /** «الطالب السابق» / «الطالب التالي»: the nearest not-yet-completed neighbour, opened through the same drill path. */
  function moveEvaluationQueue(dir: -1 | 1) {
    if (!evaluationQueue) return;
    const target = queueNeighbour(evaluationQueue, dir);
    if (!target) return;
    // Functional update: the open profile reports «fully graded» from a passive effect, so a completion can be queued
    // after THIS render; spreading the closure's queue would overwrite it and drop that student from the session count.
    const id = evaluationQueue.id;
    setEvaluationQueue(q => q && q.id === id ? { ...q, index: target.index } : q);
    openProjectStudent(target.item);
  }
  /** The open profile reported the server's `ungradedStages === 0` for this item: remember it for this session only. */
  function completeEvaluationQueueItem(ref: ProjectStudentRef) {
    setEvaluationQueue(q => { if (!q) return q; const key = queueItemKey(ref); return q.completed.includes(key) || !q.items.some(i => queueItemKey(i) === key) ? q : { ...q, completed: [...q.completed, key] }; });
  }
  /** A manual student open / view / class change inside the tracker leaves the drill flow: the session ends. */
  function exitEvaluationQueue() { setEvaluationQueue(null); }
  /** Phase 9G — «العودة إلى لوحة اليوم» from the final-session panel: end the session and the drill target, then show
   * the dashboard through the EXISTING workspace navigation; the Today Hub re-reads on its own mount (no forced fetch). */
  function finishEvaluationQueue() {
    setEvaluationQueue(null);
    setProjectDrill(null);
    goToWorkspace("dashboard");
  }
  /** 9G review — «العودة إلى آخر طالب في الجلسة»: jump straight to the queue's TERMINAL item (next/previous skip
   * completed items, so a completed last student is otherwise unreachable). Same drill path, fresh sequence. */
  function returnToEvaluationQueueTerminal() {
    if (!evaluationQueue || !evaluationQueue.items.length) return;
    const index = evaluationQueue.items.length - 1;
    const id = evaluationQueue.id;
    setEvaluationQueue(q => q && q.id === id ? { ...q, index } : q);      // functional: keep a just-recorded completion
    openProjectStudent(evaluationQueue.items[index]);
  }

  // BGR45 — «بناء الطبقة» in «بجروتي+» reports the same (a link, a code or passwords shown once, or a request that will show one).
  // Phase S.3 — TeacherPlatform reports an open credential batch never downloaded or printed (its generated passwords live
  // only in that workspace). A navigation that unmounts the workspace, or a logout, asks first; moving between its own tabs
  // (dashboard / students / assignments / audit) keeps it mounted and asks nothing. An expired session is never held back.
  const credentialsPendingRef = useRef(false);
  const reportCredentialsPending = useCallback((pending: boolean) => { credentialsPendingRef.current = pending; }, []);
  function leavePlatformThen(action: () => void) {
    if ((teacherView !== "platform" && teacherView !== "bagrut") || !credentialsPendingRef.current) { action(); return; }
    void confirm(teacherView === "bagrut" ? ONCE_SHOWN_LEAVE : {
      tone: "danger",
      title: "كلمات مرور لم تُحفظ",
      message: "لديك قائمة كلمات مرور جديدة لم تُنزَّل أو تُطبع بعد. إذا غادرت الآن فلن تتمكن من عرضها مرة أخرى، وسيلزم إنشاء كلمات مرور جديدة للطلاب.",
      confirmLabel: "مغادرة دون حفظ",
      cancelLabel: "البقاء في الصفحة"
    }).then(ok => { if (ok) { credentialsPendingRef.current = false; action(); } });
  }
  // The Today Hub's project exits leave the platform too.
  const guardedGoToProjects = (code: string) => leavePlatformThen(() => goToProjects(code));
  const guardedOpenProjectStudent = (ref: ProjectStudentRef) => leavePlatformThen(() => openProjectStudent(ref));
  const guardedStartEvaluationQueue = (items: ProjectEvaluationQueueItem[], index: number) => leavePlatformThen(() => startEvaluationQueue(items, index));

  // UX-2 — the shell asks for a destination by id; every id maps onto the EXISTING setters above
  // (teacherView / workspaceTab / projectCode stay the only navigation authority).
  function navigateTeacher(id: TeacherNavId) {
    const workspace = id === "dashboard" || id === "students" || id === "assignments" || id === "audit";
    if ((workspace && teacherView !== "bagrut") || (id === "bagrut" && teacherView === "bagrut")) { navigateTeacherNow(id); return; }   // the page shown stays mounted
    leavePlatformThen(() => navigateTeacherNow(id));
  }
  function navigateTeacherNow(id: TeacherNavId) {
    setEvaluationQueue(null);                                                   // 9F: any shell navigation ends the evaluation session
    setAssignmentDrill(null);                                                   // 12B: … and forgets any unconsumed assignment drill
    setLessonCompose(null);                                                     // TU6: nor a lesson's «مهمة جديدة»
    if (id === "dashboard" || id === "students" || id === "assignments" || id === "audit") { goToWorkspace(id); return; }
    if (id === "home") { setTeacherView("home"); return; }                // the welcome page («الرئيسية»)
    if (id === "learning") { setTeacherView("learning"); return; }
    if (id === "games") { setTeacherView("games"); return; }
    if (id === "messages") { setTeacherView("messages"); return; }
    if (id === "reviews") { setTeacherView("reviews"); return; }          // 14B — Review Inbox («مراجعات النشر»)
    if (id === "bagrut") { setTeacherView("bagrut"); return; }            // BGR5 — «بجروتي+»
    if (id === "volunteer") { setTeacherView("volunteer"); return; }      // TV9 — «تطوعي+»
    if (id === "projects") { goToProjects(""); return; }
    if (id === "reports") { setTeacherView("reports"); return; }
    if (id === "import") { setTeacherView("import"); return; }
    if (id === "bank") { setTeacherView("bank"); return; }          // UX-6c — Exam Bank management page
    setTeacherView("builder");
  }

  // Registry-driven sidebar list (so a new project appears automatically once added to the backend).
  // Roadmap #8 §13/§14 (+ prod hotfix) — one-time startup session validation. If a token is stored, validate it
  // against the authoritative /api/platform-session before trusting the stale sessionStorage metadata. ONLY an
  // authoritative 401 clears the session; a transient failure (5xx / 429 / other non-2xx / network error) leaves
  // it intact (ordinary API calls handle any later 401 per role), so a deployment cold-start or a momentary
  // server blip can never silently log a valid student out on reload. This does NOT
  // Teacher self-profile: one read per teacher session (name / icon / photo metadata). Absent or failing → fallback.
  useEffect(() => {
    // §2 — a teacher-only request must never fire from an UNVERIFIED role: gate on sessionValidated, not just role.
    if (!sessionValidated || sessionRole !== "teacher" || !token) { setTeacherProfile(null); return; }
    let cancelled = false;
    teacherProfileApi.load(token).then(p => { if (!cancelled) setTeacherProfile(p); }).catch(() => { /* fallback name */ });
    return () => { cancelled = true; };
  }, [sessionValidated, sessionRole, token]);
  // Tadris+ P3-C — the teacher's server-resolved access arrives with the sign-in answer and the boot probe (no extra request);
  // «إعادة المحاولة» re-reads it from /api/platform-session. Presentation only: the shell hides tools the server would refuse
  // (only while it enforces). Unknown → nothing hidden (every route is enforced on the server anyway); «unavailable» fails closed.
  useEffect(() => {
    if (!sessionValidated || sessionRole !== "teacher" || !token) { setTeacherAccess(null); setTeacherTrial(null); return; }
    if (teacherAccessNonce === 0) return;                                     // only a retry reads it again
    let cancelled = false;
    fetch("/api/platform-session", { headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "x-builder-token": token } })
      .then(async response => {
        if (cancelled || !response.ok) return;
        const data = (await response.json().catch(() => null)) as { ok?: boolean; role?: string; access?: unknown; trial?: unknown } | null;
        if (!cancelled && data && data.ok && data.role === "teacher") { setTeacherAccess(parseTeacherAccess(data.access)); setTeacherTrial(parseTeacherTrial(data.trial)); }
      })
      .catch(() => { /* unknown: nothing hidden */ });
    return () => { cancelled = true; };
  }, [sessionValidated, sessionRole, token, teacherAccessNonce]);
  // reintroduce the PR #56/#57 global-logout bug: only THIS authoritative check clears a session at boot.
  useEffect(() => {
    const storedToken = resumeStored ? getStoredToken() : "";
    if (!storedToken) { setSessionChecking(false); return; }
    let cancelled = false;
    // PR#67 review §6 — probe with the Bearer token ONLY (no role-specific header) so platform-session can
    // recover the AUTHORITATIVE role even when the stored role is stale or missing (valid student + stale
    // "teacher", valid teacher + stale "student", or token with no stored role). We then trust the server's
    // role, never the stale sessionStorage metadata.
    const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${storedToken}` };
    fetch("/api/platform-session", { headers })
      .then(async response => {
        if (cancelled) return;
        // AUTHORITATIVE invalid session: the /api/platform-session contract returns 401 (and only 401) to say
        // "this token is not a valid session" — that is the ONLY status that clears the stored session.
        if (response.status === 401) { handleLogout(); return; }
        // TRANSIENT / server failure (5xx, 429, deployment cold-start, any other non-2xx): the API/hosting is
        // momentarily unavailable — this is NOT proof the session is invalid, so KEEP the stored session and let
        // ordinary API calls re-validate later. Never convert a temporary server problem into a logout.
        if (!response.ok) { return; }
        const data = (await response.json().catch(() => null)) as { ok?: boolean; role?: "teacher" | "student"; displayName?: string; access?: unknown; trial?: unknown; school?: unknown } | null;
        // A 200 that is not a well-formed positive session is treated as transient (a working API only returns 200
        // with ok:true), never as an authoritative revocation — the retained session is left untouched and UNVALIDATED
        // (the retry state handles it) so we never enter the app on a stale role.
        if (!data || !data.ok || !data.role) { return; }
        // Valid — refresh the role + display name from the SERVER (authoritative), never stale metadata, and mark the
        // session VALIDATED so role-specific UI and requests are now allowed to launch.
        setSessionRole(data.role);
        setSessionDisplayName(data.displayName || "");
        setTeacherAccess(data.role === "teacher" ? parseTeacherAccess(data.access) : null);   // Tadris+ P3-C
        setTeacherTrial(data.role === "teacher" ? parseTeacherTrial(data.trial) : null);       // Trial accounts
        setSessionSchool(parseSchoolIdentity(data.school));                                   // Tadris+ P4-C
        try {
          sessionStorage.setItem("examBankSessionRole", data.role);
          sessionStorage.setItem("examBankSessionDisplayName", data.displayName || "");
        } catch { /* storage may be unavailable */ }
        setSessionValidated(true);
      })
      .catch(() => { /* network error: keep the stored session (not proven invalid), but leave it UNVALIDATED */ })
      .finally(() => { if (!cancelled) setSessionChecking(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionProbeNonce]);

  // TEACHER-ONLY: /api/project-tracker requires builder auth, so this must NEVER run for a student
  // session — a student token would get 401 and the generic apiRequest would log the student out.
  useEffect(() => {
    // §2/§6 — never fire teacher-only startup requests until the session is AUTHORITATIVELY validated AND the
    // server-established role is teacher (a transient failure leaves it unvalidated, so no stale-role request fires).
    if (!sessionValidated || !token || sessionRole !== "teacher") { setProjectList([]); setProjectCatalogStatus("loading"); return; }
    let cancelled = false;
    setProjectCatalogStatus("loading");
    apiRequest<{ projects?: { projectCode: string; title: string; tracks?: { trackId: string; title: string; icon?: string }[] }[] }>("/api/project-tracker?resource=projects")
      .then(r => { if (!cancelled) { setProjectList((r.projects || []).map(p => ({ ...p, tracks: Array.isArray(p.tracks) ? p.tracks : [] }))); setProjectCatalogStatus("ready"); } })
      .catch(() => { if (!cancelled) { setProjectList([]); setProjectCatalogStatus("error"); } });
    return () => { cancelled = true; };
  }, [token, sessionRole, sessionValidated, projectCatalogNonce]);

  // Ready-for-review badge (global, not tied to the selected class). TEACHER-ONLY (builder-auth endpoint):
  // gated by sessionRole so a student session never calls it (which would 401 → logout).
  // Phase 8E-1 — the aggregated summary is expensive on the server (it scans every active class of every project), so
  // it is read on exactly THREE triggers and never because of unrelated navigation:
  //   1. the teacher session becoming ready (token / role / validation);
  //   2. a ready-changing project mutation (refreshProjectReady → projectReadyNonce: status change, template update, reset);
  //   3. ENTERING the Projects destination from another view — the pre-existing "re-check on return" contract, which is
  //      what keeps the hub/badge fresh for changes made on another device or by another teacher.
  // Leaving Projects, moving inside it (hub ↔ project, tabs, classes, students) and moving among the other destinations
  // issue no read. Every run still cancels the previous in-flight read, so a stale response can never repopulate the badge
  // after a logout / role change (the gate above resets it to zero).
  const inProjectsView = teacherView === "project";
  const wasInProjectsView = useRef(inProjectsView);
  useEffect(() => {
    // §2/§6 — also gated on AUTHORITATIVE validation (no teacher request during boot or a transient-failure retry state).
    if (!sessionValidated || !token || sessionRole !== "teacher") { wasInProjectsView.current = inProjectsView; setProjectReady(NO_PROJECT_ATTENTION); return; }
    if (!inProjectsView && wasInProjectsView.current) { wasInProjectsView.current = false; return; }   // leaving Projects: no read
    wasInProjectsView.current = inProjectsView;
    let cancelled = false;
    apiRequest<ProjectsSummaryResponse>("/api/project-tracker?resource=projects-summary&include=attention")
      .then(r => { if (!cancelled) setProjectReady(projectAttentionOf(r)); })
      .catch(() => { if (!cancelled) setProjectReady(NO_PROJECT_ATTENTION); });
    return () => { cancelled = true; };
  }, [token, sessionRole, inProjectsView, sessionValidated, projectReadyNonce]);

  // Phase 5D — the teacher's unread STUDENT replies (sidebar «الرسائل» badge). App owns it like the project-ready
  // badge: TEACHER-ONLY and gated on authoritative session validation; refreshed silently every 15s (the shared
  // single-flight hook pauses while the tab is hidden) and whenever the messages page reports a successful mark-read.
  // A failed refresh keeps the last-good badge; a 401 follows the established teacher path (apiRequest → logout).
  const [messageUnread, setMessageUnread] = useState<{ total: number; capped: boolean }>({ total: 0, capped: false });
  const [messageUnreadNonce, setMessageUnreadNonce] = useState(0);
  // BGR5 — whether this teacher has a scope in «بجروتي+» (one quiet request per session; presentation only).
  const bagrutEntry = useBagrutEntry(token, sessionValidated && sessionRole === "teacher");
  const { alerts: bagrutAlerts, refresh: refreshBagrutAlerts } = useBagrutAlerts(token, bagrutEntry);   // BGR52 — the number on «بجروتي+»
  const volunteerEntry = useVolunteerEntry(token, sessionValidated && sessionRole === "teacher");
  const teacherSessionReady = sessionValidated && !!token && sessionRole === "teacher";
  // 21E.1 slice 2 — once a teacher session is validated, warm the confirmation dialog on idle (no initial-bundle growth; a failed
  // prefetch is silent and never reloads — see prefetchConfirmDialog).
  useEffect(() => { if (!teacherSessionReady) return; return whenIdle(prefetchConfirmDialog); }, [teacherSessionReady]);
  async function loadMessageUnread() {
    if (!teacherSessionReady) return;
    try {
      const r = await apiRequest<{ totalUnread?: number; capped?: boolean }>("/api/messages?kind=unread-summary");
      setMessageUnread({ total: Math.max(0, Number(r.totalUnread) || 0), capped: r.capped === true });
    } catch { /* keep the last-good badge */ }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!teacherSessionReady) { setMessageUnread({ total: 0, capped: false }); return; } void loadMessageUnread(); }, [teacherSessionReady, token, messageUnreadNonce]);
  useAutoRefresh(loadMessageUnread, { intervalMs: 15000, enabled: teacherSessionReady });

  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  // UX-8b — field-specific flags set ONLY by the local empty-field check; an authentication failure is form-level and never marks a field.
  const [loginFieldErrors, setLoginFieldErrors] = useState<{ userCode: boolean; password: boolean }>({ userCode: false, password: false });
  const [loginBusy, setLoginBusy] = useState(false);

  const [examPrompt, setExamPrompt] = useState("");
  const [aiProvider, setAiProvider] = useState<"glm" | "qwen" | "qwenplus" | "openai">("glm");
  const [plan, setPlan] = useState<ExamPlan | null>(null);
  // Phase 21I — where the analysed request is built: the classified bank (networking) or the AI Full Exam Composer (any subject).
  // `examRoute` is the server's decision (re-checked by parseExamRouteDecision), `activeRoute` the teacher's current choice among the
  // decision's allowed routes. A missing / malformed decision keeps the bank flow exactly as before this phase.
  const [examRoute, setExamRoute] = useState<ExamRouteDecision | null>(null);
  const [composerPrefill, setComposerPrefill] = useState<ComposerPrefill | null>(null);
  const [activeRoute, setActiveRoute] = useState<ExamRoute>("bank");
  const [exam, setExam] = useState<ExamDraft | null>(null);
  // Structured Exam Builder (Phase 2). When non-null the structured builder overlay is shown; the
  // legacy flat-exam editor is never disturbed and legacy exams are only converted on explicit request.
  // Phase 13A — history authority: present exam + undo / redo stacks + saved checkpoint. `structuredExam` stays the
  // derived name every existing consumer reads.
  // Phase 21F.1 — the structured exam's state owner (history, save, conflicts, notice / error) lives in useExamStudioController.
  const studio = useExamStudioController({ request: (url, init) => apiRequestRef.current(url, init), afterSave: () => loadSavedExamsRef.current() });
  const structuredHistory = studio.history;
  const structuredExam = structuredHistory.present;
  // Builder VISIBILITY is separate from exam IDENTITY: closing the builder ("رجوع") keeps the
  // structured exam active (so it stays the assignment source); only opening a legacy exam clears it.
  const [structuredBuilderOpen, setStructuredBuilderOpen] = useState(false);
  const [structuredImportOpen, setStructuredImportOpen] = useState(false);
  // Phase 21F.3 — the builder layout (Exam Studio or classic): a per-browser preference the teacher switches from the builder.
  const [builderLayout, setBuilderLayout] = useState<BuilderLayout>(() => readBuilderLayout());
  const changeBuilderLayout = (next: BuilderLayout) => { setBuilderLayout(next); writeBuilderLayout(next); };
  // K2 A-F3 — where focus goes when the builder overlay closes and the control that opened it has left the page (a saved-exams row,
  // «متابعة تحرير الامتحان المنظّم» itself, the import wizard): the control that reopens the builder, else the saved-exams toggle.
  const continueStructuredRef = useRef<HTMLButtonElement>(null);
  const savedExamsToggleRef = useRef<HTMLButtonElement>(null);
  const { saving: structuredSaving, notice: structuredNotice, error: structuredError, conflict: structuredConflict } = studio;
  const [generateBusy, setGenerateBusy] = useState(false);
  const [builderError, setBuilderError] = useState("");

  const [analyzeBusy, setAnalyzeBusy] = useState(false);
  const [topicsCatalog, setTopicsCatalog] = useState<TopicOption[]>([]);
  // Lifted above ImportQuestionsPanel (rather than owned inside it) so uploaded files, extraction
  // state, extracted questions, selections, and duplicate-check results all survive navigating
  // away to the Exam Draft and back — the panel would otherwise lose all of this on unmount.
  const [importSession, setImportSession] = useState<ImportSessionState>(() => createEmptyImportSession());
  const [availability, setAvailability] = useState<ExamAvailability | null>(null);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<number[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [manualQuestionCount, setManualQuestionCount] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);
  // Guards against out-of-order responses when the teacher toggles filters faster than the
  // network round-trip: only the response to the most recently issued request is ever applied.
  const availabilityRequestId = useRef(0);
  const [globalInstruction, setGlobalInstruction] = useState("");
  const [questionBusy, setQuestionBusy] = useState<
    Record<string, boolean>
  >({});
  const [imageBusy, setImageBusy] = useState<
    Record<string, boolean>
  >({});
  const [imageNotice, setImageNotice] = useState<
    Record<string, string>
  >({});
  const [answerVisibility, setAnswerVisibility] = useState<
    Record<string, boolean>
  >({});

  const [previewMode, setPreviewMode] = useState<
    "edit" | "student" | "teacher"
  >("edit");

  const [themePreviewOpen, setThemePreviewOpen] = useState(false);

  const [saveBusy, setSaveBusy] = useState<
    "exam" | "template" | null
  >(null);

  const [actionNotice, setActionNotice] = useState("");

  const [qualityReport, setQualityReport] = useState<
    QualityIssue[] | null
  >(null);

  const [preAutoFixSnapshot, setPreAutoFixSnapshot] = useState<
    ExamDraft | null
  >(null);

  const [autoFixBusy, setAutoFixBusy] = useState(false);

  const [autoFixProgress, setAutoFixProgress] = useState<
    { current: number; total: number } | null
  >(null);

  const [savedExams, setSavedExams] = useState<
    SavedExamListItem[]
  >([]);

  const [savedExamsOpen, setSavedExamsOpen] =
    useState(false);

  const [savedExamsBusy, setSavedExamsBusy] =
    useState(false);

  const [exportBusy, setExportBusy] =
    useState(false);

  const [templates, setTemplates] = useState<
    SavedTemplateListItem[]
  >([]);

  const [templatesOpen, setTemplatesOpen] =
    useState(false);

  const [templatesBusy, setTemplatesBusy] =
    useState(false);

  const [globalAiBusy, setGlobalAiBusy] =
    useState(false);

  const [hasUnsavedChanges, setHasUnsavedChanges] =
    useState(false);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const [lastCloudSaveAt, setLastCloudSaveAt] =
    useState("");

  const [recoveryAvailable, setRecoveryAvailable] =
    useState(false);
  // Batch-4 fix (D2): the local recovery draft belongs to the signed-in teacher (legacyRecoveryDraft); none is read or
  // written before the teacher is known, and the old draft under the shared key is deleted.
  const recoveryTeacherId =
    teacherProfile?.teacherId || "";
  useEffect(() => {
    purgeLegacyRecoveryDraft();
    setRecoveryAvailable(
      hasRecoveryDraft(
        recoveryTeacherId
      )
    );
  }, [recoveryTeacherId]);

  // Batch 5 (F1): a teacher page that is not under TeacherPlatform reports an expired session (401) through teacherFetch's
  // event; only a confirmed TEACHER session is signed out by it (never a student session).
  useEffect(() => {
    const onExpired = (event: Event) => {
      const ended = expiredSessionToken(event);
      if (ended && ended !== token) return;                        // a late answer to a session that has already ended
      if (sessionRole === "teacher") handleLogout();
    };
    window.addEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired);
  });

  const loggedIn = Boolean(token);

  const totalCurrentMarks = useMemo(() => {
    if (!exam) {
      return 0;
    }

    return exam.questions.reduce(
      (sum, question) => sum + Number(question.marks || 0),
      0
    );
  }, [exam]);

  // FINAL_BUILDER_PHASE_6_AUTOSAVE
  useEffect(() => {
    if (
      !loggedIn ||
      !exam ||
      !hasUnsavedChanges
    ) {
      return;
    }

    const timer =
      window.setTimeout(
        () => {
          try {
            const payload = {
              exam:
                makeRecoveryExam(
                  exam
                ),

              plan,

              examPrompt,

              savedAt:
                new Date()
                  .toISOString()
            };

            if (
              writeRecoveryDraft(
                recoveryTeacherId,
                JSON.stringify(
                  payload
                )
              )
            ) {
              setRecoveryAvailable(
                true
              );
            }
          }
          catch {
            // Recovery is best-effort.
          }
        },
        1800
      );

    return () =>
      window.clearTimeout(
        timer
      );
  }, [
    loggedIn,
    exam,
    plan,
    examPrompt,
    hasUnsavedChanges,
    recoveryTeacherId
  ]);

  async function apiRequest<T>(
    url: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers = new Headers(options.headers || {});
    headers.set("Content-Type", "application/json");

    if (token) {
      // Azure Static Web Apps may handle Authorization specially.
      // Send our builder session in a dedicated custom header as well.
      headers.set("x-builder-token", token);
      headers.set("Authorization", `Bearer ${token}`);
    }

    // Batch 5 (F2): a dropped connection or a non-JSON body (a gateway HTML page) is never shown as browser / parser text.
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers
      });
    }
    catch {
      throw new Error(NETWORK_ERROR_TEXT);
    }

    let data = null as (T & ApiError) | null;
    try {
      data = (await response.json()) as T & ApiError;
    }
    catch {
      data = null;
    }

    if (!response.ok) {
      // apiRequest is the TEACHER (builder-auth) helper: it sends x-builder-token. Only a confirmed
      // TEACHER session may be logged out by its 401 — never a student session (StudentPortal owns and
      // validates the student session via /api/student-dashboard). Defense-in-depth: the teacher-only
      // effects above are already gated by sessionRole, so this should not fire for a student at all.
      if (response.status === 401 && sessionRole === "teacher") {
        handleLogout();
      }

      // Phase 14A — callers that need the HTTP status / server payload (the governance client maps 409 / 422 / 403 to
      // authoritative-state handling) read them from the thrown error; the message contract is unchanged.
      const requestError = new Error(
        data?.error || userFacingMessage(undefined, response.status, "حدث خطأ.")
      ) as Error & { status?: number; payload?: unknown };
      requestError.status = response.status;
      requestError.payload = data;
      throw requestError;
    }

    if (data === null) {
      throw new Error(UNEXPECTED_RESPONSE_TEXT);
    }

    return data;
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault();

    if (!userCode.trim() || !password.trim()) {
      setLoginFieldErrors({ userCode: !userCode.trim(), password: !password.trim() });
      setLoginError("أدخل كود المستخدم وكلمة المرور.");
      return;
    }

    setLoginFieldErrors({ userCode: false, password: false });
    setLoginBusy(true);
    setLoginError("");
    // P2 — if the sign-in screen's idle preload has not started yet, the teacher's app shell chunk loads WHILE the sign-in request is
    // answered (the role is not known yet; for a student it is a few KB of public code that is never rendered), so a teacher enters
    // without waiting for one more round trip afterwards. A no-op when it is already loading or loaded.
    const shellPreload = preloadTeacherAppShell();

    try {
      const response = await fetch("/api/platform-login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          userCode: userCode.trim(),
          password
        })
      });

      const data = (await response.json()) as {
        ok?: boolean;
        token?: string;
        role?:
          "teacher" |
          "student";
        displayName?: string;
        error?: string;
        access?: unknown;
        trial?: unknown;
        school?: unknown;
      };

      if (!response.ok || !data.token) {
        // Roadmap #9: keep the existing Arabic message; append a subtle tracking code ONLY for an
        // unexpected server error (5xx) so the user can quote it — never for a 400/401 bad-credentials reply.
        throw new Error(
          withTrackingCode(data.error || "تعذر تسجيل الدخول.", response.status, response)
        );
      }

      sessionStorage.setItem(
        "examBankBuilderToken",
        data.token
      );

      const resolvedRole =
        data.role ||
        "teacher";

      sessionStorage.setItem(
        "examBankSessionRole",
        resolvedRole
      );

      sessionStorage.setItem(
        "examBankSessionDisplayName",
        data.displayName ||
        ""
      );

      // P2 — a teacher enters once the shell's chunk has loaded, so the workspace appears directly (the button keeps «جارٍ الدخول...»
      // meanwhile) — but never waits longer than TEACHER_SHELL_WAIT_MS: a slow, hung or failed chunk goes on exactly as without the
      // preload (the gate's lazy path, with its status line and one-shot recovery). The session is stored before this wait.
      if (resolvedRole === "teacher") { await withinTeacherShellWait(shellPreload); setTeacherShellHoldTimedOut(true); }   // waited once: no hold after it

      setSessionRole(
        resolvedRole
      );

      setSessionDisplayName(
        data.displayName ||
        ""
      );

      // Tadris+ P3-C — the access the sign-in answer carries shapes the shell (the welcome page offers only what it opens).
      const signedInAccess = resolvedRole === "teacher" ? parseTeacherAccess(data.access) : null;
      setTeacherAccess(signedInAccess);
      setTeacherTrial(resolvedRole === "teacher" ? parseTeacherTrial(data.trial) : null);   // Trial accounts
      setSessionSchool(parseSchoolIdentity(data.school));                                     // Tadris+ P4-C
      // Phase L.2 — a Learning Materials link that brought the teacher to the sign-in page is honoured after it; otherwise every
      // teacher lands on the welcome page (TeacherHome), which offers only the destinations their access opens.
      setTeacherView(
        isLearningLocation() ? "learning" : isBagrutLocation() ? "bagrut" : "home"
      );

      // A fresh login is itself an authoritative role establishment — mark the session validated so the role app
      // renders immediately (no boot re-probe / retry state needed).
      setSessionValidated(true);
      setSessionChecking(false);
      setToken(data.token);
      setPassword("");
    }
    catch (error) {
      setLoginError(
        error instanceof Error
          ? error.message
          : "تعذر تسجيل الدخول."
      );
    }
    finally {
      setLoginBusy(false);
    }
  }

  const sessionEndedRef = useRef(false);
  function handleLogout() {
    // A late 401 of a session that has already ended must not end the one that followed it.
    if (sessionEndedRef.current) return;

    // Batch-4 fix (D2): the teacher's local recovery draft (answer keys included) never outlives the session.
    removeRecoveryDraft(
      recoveryTeacherId
    );

    try {
      sessionStorage.removeItem("examBankBuilderToken");
      sessionStorage.removeItem("examBankSessionRole");
      sessionStorage.removeItem("examBankSessionDisplayName");
    }
    catch {
      // Ignore storage failures.
    }

    sessionEndedRef.current = true;
    onSessionEnded();
  }

  async function fetchAvailability(
    topics: string[],
    difficulties: number[],
    types: string[],
    preview = false
  ) {
    const requestId = ++availabilityRequestId.current;
    if (preview) setPreviewBusy(true); else setAvailabilityBusy(true);

    // A teacher can uncheck every topic. Treating that as "no restriction" would silently allow
    // every topic in the bank, which is exactly the accidental behavior this feature exists to
    // prevent — so it is never sent to the backend as an unrestricted request.
    if (topicsCatalog.length > 0 && topics.length === 0) {
      if (availabilityRequestId.current === requestId) {
        setAvailability(prev => ({
          availableCount: 0,
          topicFacets: prev?.topicFacets ?? [],
          difficultyFacets: [],
          typeFacets: [],
          preview: preview ? [] : prev?.preview
        }));
        if (preview) setPreviewBusy(false); else setAvailabilityBusy(false);
      }
      return;
    }

    try {
      const result = await apiRequest<{ ok: true } & ExamAvailability>(
        "/api/exam-question-availability",
        {
          method: "POST",
          body: JSON.stringify({
            selectedTopics: topics,
            allowedDifficulties: difficulties,
            allowedTypes: types,
            preview
          })
        }
      );
      // Discard this response if a newer request has been issued since (out-of-order network
      // replies from rapid filter toggling must never overwrite a more recent filter's result).
      if (availabilityRequestId.current !== requestId) {
        return;
      }
      setAvailability(prev => ({
        availableCount: result.availableCount,
        topicFacets: result.topicFacets,
        difficultyFacets: result.difficultyFacets,
        typeFacets: result.typeFacets,
        preview: preview ? result.preview : prev?.preview
      }));
    }
    catch (error) {
      if (availabilityRequestId.current !== requestId) {
        return;
      }
      setBuilderError(
        error instanceof Error
          ? error.message
          : "تعذر حساب الأسئلة المتاحة حاليًا."
      );
    }
    finally {
      if (availabilityRequestId.current === requestId) {
        if (preview) setPreviewBusy(false); else setAvailabilityBusy(false);
      }
    }
  }

  async function handleAnalyzeRequest() {
    if (!examPrompt.trim() || analyzeBusy) {
      return;
    }

    setAnalyzeBusy(true);
    setBuilderError("");
    setPlan(null);
    setExamRoute(null);
    setComposerPrefill(null);
    setActiveRoute("bank");
    setExam(null);
    setAvailability(null);

    try {
      const interpreted = await apiRequest<{
        ok: true;
        plan: ExamPlan;
        topics: TopicOption[];
        route?: unknown;
        composerPrefill?: unknown;
      }>("/api/interpret-exam-request", {
        method: "POST",
        body: JSON.stringify({
          prompt: examPrompt.trim(),
          provider: aiProvider
        })
      });

      setPlan(interpreted.plan);
      setTopicsCatalog(interpreted.topics);
      setManualQuestionCount(interpreted.plan.totalQuestions);

      // Phase 21I — a request the code routed to the composer (any subject but networking, or new networking questions) never searches
      // the networking bank: the route card offers «فتح المؤلف الذكي» instead. The bank stays one click away when the decision allows it.
      const { parseExamRouteDecision, parseComposerPrefill } = await import("./examRequestRouting");
      const decision = parseExamRouteDecision(interpreted.route);
      const composerRoute = !!decision && decision.route === "composer";
      setExamRoute(decision);
      setComposerPrefill(parseComposerPrefill(interpreted.composerPrefill));
      setActiveRoute(composerRoute ? "composer" : "bank");

      // Only topics/difficulty/type the AI actually detected in the prompt start checked — never
      // auto-select anything the teacher didn't ask for. Any topic code the AI returned that
      // isn't a real, known topic (possible with providers that don't strictly enforce the
      // schema) is silently dropped rather than invented as a new topic or left as an invisible
      // selection with no matching checkbox.
      const knownTopicCodes = new Set(interpreted.topics.map(topic => topic.code));
      const initialTopics = interpreted.plan.topicTargets
        .map(item => item.topic)
        .filter(topic => knownTopicCodes.has(topic));
      const initialDifficulties = Object.entries(interpreted.plan.difficultyTargets)
        .filter(([, count]) => Number(count) > 0)
        .map(([level]) => Number(level));
      const initialTypes = Object.entries(interpreted.plan.typeTargets)
        .filter(([, count]) => Number(count) > 0)
        .map(([type]) => type);

      setSelectedTopics(initialTopics);
      setSelectedDifficulties(initialDifficulties);
      setSelectedTypes(initialTypes);

      if (!composerRoute) {
        await fetchAvailability(initialTopics, initialDifficulties, initialTypes);
      }

      window.setTimeout(() => {
        document
          .getElementById(composerRoute ? "exam-route-panel" : "exam-availability-panel")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
      }, 80);
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء تحليل الطلب."
      );
    }
    finally {
      setAnalyzeBusy(false);
    }
  }

  function toggleTopic(code: string) {
    const next = selectedTopics.includes(code)
      ? selectedTopics.filter(t => t !== code)
      : [...selectedTopics, code];
    setSelectedTopics(next);
    void fetchAvailability(next, selectedDifficulties, selectedTypes);
  }

  function toggleDifficulty(level: number) {
    const next = selectedDifficulties.includes(level)
      ? selectedDifficulties.filter(d => d !== level)
      : [...selectedDifficulties, level];
    setSelectedDifficulties(next);
    void fetchAvailability(selectedTopics, next, selectedTypes);
  }

  function toggleType(type: string) {
    const next = selectedTypes.includes(type)
      ? selectedTypes.filter(t => t !== type)
      : [...selectedTypes, type];
    setSelectedTypes(next);
    void fetchAvailability(selectedTopics, selectedDifficulties, next);
  }

  // Phase 21I — the teacher switches the analysed request between the bank and the composer (only among the decision's allowed routes).
  function changeExamRoute(next: ExamRoute) {
    if (!examRoute || !examRoute.allowedRoutes.includes(next) || next === activeRoute) return;
    setActiveRoute(next);
    if (next === "bank" && !availability) void fetchAvailability(selectedTopics, selectedDifficulties, selectedTypes);
  }

  // Phase 21I — «فتح المؤلف الذكي بهذا الطلب»: a NEW structured exam opens in the Builder with the composer dialog pre-filled from the
  // request. Unsaved work in the current structured exam is never discarded silently (the shared confirmation asks first).
  async function openComposerFromRequest() {
    if (!composerPrefill) return;
    if (structuredExam && isExamDirty(structuredHistory.history)) {
      const ok = await confirm({
        title: "امتحان منظّم غير محفوظ",
        tone: "danger",
        confirmLabel: "فتح امتحان جديد",
        cancelLabel: "العودة للامتحان الحالي",
        message: "في الباني امتحان منظّم فيه تعديلات غير محفوظة. فتح المؤلف الذكي ينشئ امتحانًا جديدًا مكانه وتضيع هذه التعديلات. احفظ الامتحان الحالي أولًا إن كنت تحتاجه."
      });
      if (!ok) return;
    }
    await composeNewStructuredExam(composerPrefill, plan?.title);
  }

  async function handlePreviewQuestions() {
    await fetchAvailability(selectedTopics, selectedDifficulties, selectedTypes, true);
  }

  async function handleCreateExam() {
    if (!plan || generateBusy) {
      return;
    }

    setGenerateBusy(true);
    setBuilderError("");
    setExam(null);
    // A freshly generated legacy exam becomes the active exam — clear any active structured exam.
    structuredHistory.clear();
    setStructuredBuilderOpen(false);

    try {
      const excludedTopics = selectedTopics.length
        ? topicsCatalog
            .map(topic => topic.code)
            .filter(code => !selectedTopics.includes(code))
        : [];

      const finalPlan: ExamPlan = {
        ...plan,
        totalQuestions: Math.min(40, Math.max(1, manualQuestionCount || plan.totalQuestions)),
        excludedTopics,
        allowedDifficulties: selectedDifficulties,
        allowedTypes: selectedTypes
      };

      const generated = await apiRequest<{
        ok: true;
        exam: ExamDraft;
      }>("/api/generate-exam", {
        method: "POST",
        body: JSON.stringify({
          plan: finalPlan
        })
      });

      setExam({
        ...generated.exam,

        metadata: {
          ...defaultExamMetadata(),
          ...(
            generated.exam
              .metadata ||
            {}
          )
        }
      });

      setHasUnsavedChanges(
        true
      );

      window.setTimeout(() => {
        document
          .getElementById("generated-exam")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
      }, 80);
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء بناء الامتحان."
      );
    }
    finally {
      setGenerateBusy(false);
    }
  }

  // Builds a full ExamDraft locally from questions the teacher selected in the file-import panel -
  // no call to /api/generate-exam or the Question Bank selection algorithm, since these questions
  // were already chosen manually (mirrors how a bank-replace via question-bank-action.js never
  // re-runs generation either).
  function buildDraftFromImportedQuestions(questions: ExamQuestion[], title: string): ExamDraft {
    const now = new Date().toISOString();
    const totalMarks = questions.reduce((sum, question) => sum + Number(question.marks || 0), 0);

    const placeholderPlan: ExamPlan = {
      title,
      originalRequest: "",
      totalQuestions: questions.length,
      requestedQuestionCount: questions.length,
      totalMarks,
      sectionTargets: { BASIC: questions.length, INFRASTRUCTURE: 0 },
      difficultyTargets: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
      topicTargets: [],
      excludedTopics: [],
      typeTargets: { multipleChoice: 0, fillBlank: 0, wordBank: 0, open: 0 },
      minimums: { images: 0, cli: 0, calculations: 0 },
      rules: {
        excludeNeedsReview: false,
        avoidSameFamily: false,
        preferOfficialSources: false,
        avoidPreviouslyUsed: false,
        recentExamCount: 0
      },
      explanation: "امتحان مبني من أسئلة مستوردة من ملفات خارجية، بلا توليد بالذكاء الاصطناعي."
    };

    return {
      schemaVersion: 1,
      examId: `DRAFT-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      title,
      originalRequest: "",
      plan: placeholderPlan,
      totalMarks,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      metadata: defaultExamMetadata(),
      questions,
      summary: rebuildSummary(questions),
      warnings: [],
      revisionHistory: []
    };
  }

  function handleBuildExamFromImportedQuestions(questions: ExamQuestion[]) {
    setPlan(null);
    structuredHistory.clear();
    setStructuredBuilderOpen(false);
    setExam(buildDraftFromImportedQuestions(questions, "امتحان من أسئلة مستوردة"));
    setHasUnsavedChanges(true);
    setTeacherView("builder");

    window.setTimeout(() => {
      document.getElementById("generated-exam")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  // Opens a copy of a library exam in the builder as a fresh, editable draft, so the teacher can
  // adjust it and save it as their own via Saved Exams - the library item itself stays read-only.
  // Rebuilds a COMPLETE ExamDraft from the library questions via buildDraftFromImportedQuestions
  // (which fills plan/metadata/summary/revisionHistory) rather than spreading the library snapshot,
  // whose slimmer shape lacks those fields and crashed the builder's render.
  function handleCopyLibraryExamToBuilder(examSnapshot: { questions?: ExamQuestion[]; title?: string } | null, title: string) {
    // Tadris+ P6-E — an exam the owner imported into the library is a STRUCTURED exam (sections): its editable copy opens in the
    // structured builder as a NEW exam (fresh id, draft, saved create-only); the library item itself never changes.
    if (isStructuredExam(examSnapshot)) {
      const copy = JSON.parse(JSON.stringify(examSnapshot)) as StructuredExam;
      studio.openExam({ ...copy, examId: newExamId(), title: (title || copy.title || "امتحان") + " (نسخة قابلة للتعديل)", status: "draft" }, "unsaved", null, "✓ نُسخ امتحان المكتبة — عدّل النسخة ثم احفظها.");
      setStructuredBuilderOpen(true);
      return;
    }
    const questions = Array.isArray(examSnapshot?.questions) ? examSnapshot.questions : [];
    if (!questions.length) {
      return;
    }
    const draftTitle = (title || examSnapshot?.title || "امتحان") + " (نسخة قابلة للتعديل)";
    setPlan(null);
    setExamPrompt("");
    structuredHistory.clear();
    setStructuredBuilderOpen(false);
    setExam(buildDraftFromImportedQuestions(questions, draftTitle));
    setHasUnsavedChanges(true);
    setTeacherView("builder");

    window.setTimeout(() => {
      document.getElementById("generated-exam")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function handleAppendImportedQuestions(questions: ExamQuestion[]) {
    setExam(previous => {
      if (!previous) {
        return buildDraftFromImportedQuestions(questions, "امتحان من أسئلة مستوردة");
      }
      const merged = [...previous.questions, ...questions];
      return {
        ...previous,
        questions: merged,
        summary: rebuildSummary(merged),
        updatedAt: new Date().toISOString()
      };
    });
    setHasUnsavedChanges(true);
    setTeacherView("builder");
  }

  function rebuildSummary(
    questions:
      ExamQuestion[]
  ): ExamDraft["summary"] {
    const sections:
      Record<string, number> =
      {};

    const difficulty:
      DifficultyMap = {
        "1": 0,
        "2": 0,
        "3": 0,
        "4": 0,
        "5": 0
      };

    const topics:
      Record<string, number> =
      {};

    const types:
      Record<string, number> =
      {};

    let images = 0;
    let cli = 0;
    let calculations = 0;

    for (
      const question
      of questions
    ) {
      sections[
        question.section
      ] =
        (
          sections[
            question.section
          ] ||
          0
        ) + 1;

      const difficultyKey =
        String(
          question.difficulty
        ) as
          keyof DifficultyMap;

      if (
        difficultyKey in
        difficulty
      ) {
        difficulty[
          difficultyKey
        ] += 1;
      }

      topics[
        question.topic
      ] =
        (
          topics[
            question.topic
          ] ||
          0
        ) + 1;

      types[
        question
          .presentationType
      ] =
        (
          types[
            question
              .presentationType
          ] ||
          0
        ) + 1;

      if (
        question.image
          ?.exists
      ) {
        images += 1;
      }

      if (
        question.hasCLI
      ) {
        cli += 1;
      }

      if (
        question
          .requiresCalculation
      ) {
        calculations += 1;
      }
    }

    return {
      sections,
      difficulty,
      topics,
      types,
      images,
      cli,
      calculations
    };
  }

  function updateQuestion(
    examQuestionId: string,
    updater: (question: ExamQuestion) => ExamQuestion
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => {
      if (!current) {
        return current;
      }

      const questions =
        current.questions.map(
          question =>
            question.examQuestionId ===
            examQuestionId
              ? updater(question)
              : question
        );

      return {
        ...current,

        updatedAt:
          new Date()
            .toISOString(),

        questions,

        summary:
          rebuildSummary(
            questions
          )
      };
    });
  }

  function toggleLock(question: ExamQuestion) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        locked: !current.locked
      })
    );
  }

  function toggleImage(question: ExamQuestion) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        image: {
          ...current.image,
          visible: !current.image.visible
        }
      })
    );
  }

  function changeMarks(
    question: ExamQuestion,
    marks: number
  ) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        marks: Math.max(0, marks)
      })
    );
  }

  function changeTeacherNote(
    question: ExamQuestion,
    note: string
  ) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        teacherNote: note
      })
    );
  }

  function changeAiInstruction(
    question: ExamQuestion,
    instruction: string
  ) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        aiInstruction: instruction
      })
    );
  }


  function cloneQuestion(
    question: ExamQuestion
  ): ExamQuestion {
    const copy =
      JSON.parse(
        JSON.stringify(question)
      ) as ExamQuestion;

    copy.history = [];
    copy.redoStack = [];

    return copy;
  }

  function getHistory(
    question: ExamQuestion
  ): ExamQuestion[] {
    return question.history as ExamQuestion[];
  }

  function getRedoStack(
    question: ExamQuestion
  ): ExamQuestion[] {
    return question.redoStack as ExamQuestion[];
  }

  function setQuestionLoading(
    examQuestionId: string,
    value: boolean
  ) {
    setQuestionBusy(
      current => ({
        ...current,
        [examQuestionId]:
          value
      })
    );
  }

  function buildReplacementWithHistory(
    currentQuestion:
      ExamQuestion,
    replacement:
      ExamQuestion
  ): ExamQuestion {
    const history = [
      ...getHistory(
        currentQuestion
      ),

      cloneQuestion(
        currentQuestion
      )
    ].slice(-30);

    return {
      ...replacement,

      examQuestionId:
        currentQuestion
          .examQuestionId,

      marks:
        currentQuestion.marks,

      locked:
        currentQuestion.locked,

      teacherNote:
        currentQuestion
          .teacherNote,

      history,

      redoStack: []
    };
  }

  function applyQuestionReplacement(
    currentQuestion: ExamQuestion,
    replacement: ExamQuestion
  ) {
    updateQuestion(
      currentQuestion
        .examQuestionId,

      () =>
        buildReplacementWithHistory(
          currentQuestion,
          replacement
        )
    );
  }

  async function runBankQuestionAction(
    question: ExamQuestion,
    options: {
      difficulty?: number;
      presentationType?:
        ExamQuestion["presentationType"];
      topic?: string;
    } = {}
  ) {
    if (
      question.locked ||
      questionBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    setBuilderError("");

    setQuestionLoading(
      question.examQuestionId,
      true
    );

    try {
      const usedBankQuestionIds =
        exam?.questions
          .map(
            item =>
              item.bankQuestionId
          )
          .filter(Boolean) ||
        [];

      const usedFamilyKeys =
        exam?.questions
          .map(
            item =>
              item.familyKey
          )
          .filter(Boolean) ||
        [];

      const result =
        await apiRequest<{
          ok: true;
          question: ExamQuestion;
        }>(
          "/api/question-bank-action",
          {
            method: "POST",

            body:
              JSON.stringify({
                question,
                ...options,
                usedBankQuestionIds,
                usedFamilyKeys
              })
          }
        );

      applyQuestionReplacement(
        question,
        result.question
      );
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "Question bank action failed."
      );
    }
    finally {
      setQuestionLoading(
        question.examQuestionId,
        false
      );
    }
  }

  async function runAiQuestionAction(
    question: ExamQuestion,
    action:
      "modify" |
      "external"
  ) {
    if (
      question.locked ||
      questionBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    const instruction =
      action === "modify"
        ? question
            .aiInstruction
            .trim()
        : "";

    if (
      action === "modify" &&
      !instruction
    ) {
      return;
    }

    setBuilderError("");

    setQuestionLoading(
      question.examQuestionId,
      true
    );

    try {
      const result =
        await apiRequest<{
          ok: true;
          question: ExamQuestion;
          provider: string;
          model: string;
        }>(
          "/api/question-ai-action",
          {
            method: "POST",

            body:
              JSON.stringify({
                action,
                question,
                instruction,
                provider:
                  aiProvider
              })
          }
        );

      applyQuestionReplacement(
        question,
        result.question
      );
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "Question AI action failed."
      );
    }
    finally {
      setQuestionLoading(
        question.examQuestionId,
        false
      );
    }
  }


  async function convertQuestionType(
    question: ExamQuestion,
    targetType: ExamQuestion["presentationType"]
  ) {
    if (
      targetType === question.presentationType ||
      question.locked ||
      questionBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    setBuilderError("");

    setQuestionLoading(
      question.examQuestionId,
      true
    );

    /*
      Do not send image bytes or local history to the AI endpoint.
      The image is restored exactly after conversion.
    */
    const questionForAi: ExamQuestion = {
      ...question,
      presentationType:
        targetType,
      aiInstruction:
        "",
      image: {
        ...question.image,
        assets: []
      },
      history: [],
      redoStack: []
    };

    try {
      // Phase 19A bundle discipline: the conversion wording loads on demand (verbatim; see legacyTypeConversionInstruction.ts).
      const instruction = (await import("./legacyTypeConversionInstruction")).legacyTypeConversionInstruction(targetType, typeNames[targetType]);
      const result =
        await apiRequest<{
          ok: true;
          question: ExamQuestion;
          provider: string;
          model: string;
        }>(
          "/api/question-ai-action",
          {
            method: "POST",

            body:
              JSON.stringify({
                action:
                  "modify",
                question:
                  questionForAi,
                instruction,
                provider:
                  aiProvider
              })
          }
        );

      if (
        result.question
          .presentationType !==
        targetType
      ) {
        throw new Error(
          "لم يُرجع الذكاء الاصطناعي نوع السؤال المطلوب. حاول مرة أخرى."
        );
      }

      applyQuestionReplacement(
        question,
        {
          ...result.question,

          /*
            Type conversion must not replace the original
            image or change the question metadata.
          */
          section:
            question.section,
          topic:
            question.topic,
          secondaryTopics:
            question.secondaryTopics,
          difficulty:
            question.difficulty,
          difficultyLabel:
            question.difficultyLabel,
          marks:
            question.marks,
          image:
            question.image
        }
      );

      setActionNotice(
        `✓ تم تحويل السؤال إلى ${typeNames[targetType]} مع الحفاظ على نفس السؤال.`
      );
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "تعذر تحويل نوع السؤال."
      );
    }
    finally {
      setQuestionLoading(
        question.examQuestionId,
        false
      );
    }
  }


  function undoQuestion(
    question: ExamQuestion
  ) {
    const history =
      getHistory(
        question
      );

    if (
      history.length === 0
    ) {
      return;
    }

    const previous =
      cloneQuestion(
        history[
          history.length - 1
        ]
      );

    previous.history =
      history.slice(
        0,
        -1
      );

    previous.redoStack = [
      ...getRedoStack(
        question
      ),
      cloneQuestion(
        question
      )
    ].slice(-30);

    updateQuestion(
      question.examQuestionId,
      () => previous
    );
  }

  function redoQuestion(
    question: ExamQuestion
  ) {
    const redo =
      getRedoStack(
        question
      );

    if (
      redo.length === 0
    ) {
      return;
    }

    const next =
      cloneQuestion(
        redo[
          redo.length - 1
        ]
      );

    next.history = [
      ...getHistory(
        question
      ),
      cloneQuestion(
        question
      )
    ].slice(-30);

    next.redoStack =
      redo.slice(
        0,
        -1
      );

    updateQuestion(
      question.examQuestionId,
      () => next
    );
  }

  function restoreOriginalQuestion(
    question: ExamQuestion
  ) {
    const history =
      getHistory(
        question
      );

    if (
      history.length === 0
    ) {
      return;
    }

    const original =
      cloneQuestion(
        history[0]
      );

    original.history = [];

    original.redoStack = [
      ...getRedoStack(
        question
      ),
      cloneQuestion(
        question
      )
    ].slice(-30);

    updateQuestion(
      question.examQuestionId,
      () => original
    );
  }

  function deleteQuestionImage(
    question: ExamQuestion
  ) {
    if (
      question.locked
    ) {
      return;
    }

    const history = [
      ...getHistory(
        question
      ),
      cloneQuestion(
        question
      )
    ].slice(-30);

    updateQuestion(
      question.examQuestionId,

      current => ({
        ...current,

        history,

        redoStack: [],

        image: {
          exists: false,
          visible: false,
          origin: null,
          assets: [],
          prompt: null
        }
      })
    );
  }


  function extractIpRanges(
    text: string
  ): Array<{
    start: string;
    end: string;
  }> {
    const ranges: Array<{
      start: string;
      end: string;
    }> = [];

    const regex =
      /\\b((?:\\d{1,3}\\.){3}\\d{1,3})\\s*[–—-]\\s*((?:\\d{1,3}\\.){3}\\d{1,3})\\b/g;

    let match:
      RegExpExecArray |
      null;

    while (
      (
        match =
          regex.exec(
            text
          )
      ) !== null
    ) {
      ranges.push({
        start:
          match[1],

        end:
          match[2]
      });
    }

    return ranges;
  }

  function getWordBank(
    question:
      ExamQuestion
  ): string[] {
    const values:
      string[] = [];

    if (
      Array.isArray(
        question.wordBank
      )
    ) {
      values.push(
        ...question.wordBank
      );
    }

    for (
      const field
      of question.fields ||
      []
    ) {
      for (
        const option
        of field.options ||
        []
      ) {
        const value =
          String(
            option.text ||
            option.label ||
            option.value ||
            ""
          ).trim();

        if (
          value
        ) {
          values.push(
            value
          );
        }
      }
    }

    return Array.from(
      new Set(
        values
          .map(
            value =>
              value.trim()
          )
          .filter(
            Boolean
          )
      )
    );
  }


  async function uploadQuestionImage(
    question: ExamQuestion,
    file: File
  ) {
    if (
      question.locked ||
      imageBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    const allowedTypes =
      new Set([
        "image/png",
        "image/jpeg",
        "image/webp"
      ]);

    const contentType =
      String(
        file.type || ""
      )
        .toLowerCase();

    if (
      !allowedTypes.has(
        contentType
      )
    ) {
      const message =
        "يمكن رفع صور PNG أو JPG أو WEBP فقط.";

      setBuilderError(
        message
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            message
        })
      );

      return;
    }

    /*
      Keep the exam JSON manageable because uploaded images
      are stored as portable data URLs inside the draft.
    */
    const maxBytes =
      3 * 1024 * 1024;

    if (
      file.size >
      maxBytes
    ) {
      const message =
        "حجم الصورة كبير جدًا. الحد الأقصى 3 MB.";

      setBuilderError(
        message
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            message
        })
      );

      return;
    }

    setBuilderError("");

    setImageBusy(
      current => ({
        ...current,
        [
          question.examQuestionId
        ]:
          true
      })
    );

    setImageNotice(
      current => ({
        ...current,
        [
          question.examQuestionId
        ]:
          "جاري رفع الصورة من الحاسوب..."
      })
    );

    try {
      const dataUrl =
        await new Promise<string>(
          (
            resolve,
            reject
          ) => {
            const reader =
              new FileReader();

            reader.onload =
              () => {
                if (
                  typeof reader.result ===
                  "string"
                ) {
                  resolve(
                    reader.result
                  );
                }
                else {
                  reject(
                    new Error(
                      "تعذر قراءة الصورة."
                    )
                  );
                }
              };

            reader.onerror =
              () =>
                reject(
                  new Error(
                    "تعذر قراءة الصورة."
                  )
                );

            reader.readAsDataURL(
              file
            );
          }
        );

      const history = [
        ...getHistory(
          question
        ),
        cloneQuestion(
          question
        )
      ].slice(-30);

      const asset:
        QuestionImageAsset = {
          id:
            "uploaded-" +
            Date.now(),
          origin:
            "uploaded",
          contentType,
          dataUrl
        };

      updateQuestion(
        question.examQuestionId,

        current => ({
          ...current,

          history,

          redoStack: [],

          image: {
            exists: true,
            visible: true,
            origin:
              "uploaded",
            assets: [
              asset
            ],
            prompt: null
          }
        })
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            "تم رفع الصورة من الحاسوب بنجاح."
        })
      );
    }
    catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "تعذر رفع الصورة.";

      setBuilderError(
        message
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            message
        })
      );
    }
    finally {
      setImageBusy(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            false
        })
      );
    }
  }


  async function generateQuestionImage(
    question:
      ExamQuestion
  ) {
    if (
      question.locked ||
      imageBusy[
        question
          .examQuestionId
      ]
    ) {
      return;
    }

    setBuilderError("");

    setImageBusy(
      current => ({
        ...current,

        [
          question
            .examQuestionId
        ]:
          true
      })
    );

    setImageNotice(
      current => ({
        ...current,

        [
          question
            .examQuestionId
        ]:
          "جاري إنشاء الصورة... قد يستغرق ذلك عدة ثوانٍ."
      })
    );

    try {
      const result =
        await apiRequest<{
          ok: true;

          model:
            string;

          prompt:
            string;

          asset:
            QuestionImageAsset;
        }>(
          "/api/generate-question-image",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                question
              })
          }
        );

      const history = [
        ...getHistory(
          question
        ),

        cloneQuestion(
          question
        )
      ].slice(-30);

      updateQuestion(
        question
          .examQuestionId,

        current => ({
          ...current,

          history,

          redoStack: [],

          image: {
            exists: true,

            visible: true,

            origin:
              "ai-generated",

            assets: [
              result.asset
            ],

            prompt:
              result.prompt
          }
        })
      );

      setImageNotice(
        current => ({
          ...current,

          [
            question
              .examQuestionId
          ]:
            "تم إنشاء الصورة بنجاح."
        })
      );
    }
    catch (error) {
      const message =
        error
        instanceof Error
          ? error.message
          : "تعذر إنشاء الصورة.";

      setImageNotice(
        current => ({
          ...current,

          [
            question
              .examQuestionId
          ]:
            "تعذر إنشاء الصورة: " +
            message
        })
      );

      setBuilderError(
        message
      );
    }
    finally {
      setImageBusy(
        current => ({
          ...current,

          [
            question
              .examQuestionId
          ]:
            false
        })
      );
    }
  }


  // Phase 5B — authenticated per-question AI image callback for the Structured Exam Builder. Sends only the
  // SAFE question shape built by aiRequestQuestion (examQuestionId / text / options / topic — never `answer`)
  // through the existing teacher apiRequest to the EXISTING /api/generate-question-image endpoint, and returns
  // just the asset. The endpoint's `prompt` is intentionally discarded (never persisted on the question).
  async function requestStructuredQuestionImage(
    question: AiImageRequestQuestion
  ): Promise<BuilderImageAsset> {
    const result = await apiRequest<{ ok: true; asset: { id?: string; contentType?: string; dataUrl?: string } }>(
      "/api/generate-question-image",
      { method: "POST", body: JSON.stringify({ question }) }
    );
    const asset = result.asset || {};
    return { id: asset.id, origin: "ai-generated", contentType: asset.contentType || "image/png", dataUrl: asset.dataUrl };
  }

  // Phase 13B — App-owned Question Bank service for the Structured Exam Builder picker: the EXISTING bank list
  // projection + the exact-id canonical retrieval endpoint, both through the authenticated teacher apiRequest. The
  // builder receives callbacks only (never the token); memoized so the picker's lazy load runs once per open.
  // apiRequest is re-created every render (it reads the current token / session role), so the service reads it through a
  // ref: stable identity for the picker, always the latest authenticated request helper.
  const apiRequestRef = useRef(apiRequest);
  useEffect(() => { apiRequestRef.current = apiRequest; });
  // Phase 21F.1 — the studio controller refreshes «الامتحانات المحفوظة» after a save through the latest loader.
  const loadSavedExamsRef = useRef(loadSavedExams);
  useEffect(() => { loadSavedExamsRef.current = loadSavedExams; });
  const structuredBankPicker = useMemo<BankPickerService>(() => ({
    // Phase 13C-B Review Fix 1 / R1 — DATA: this bank holds the 791381 networking questions. Guided discovery from a
    // Blueprint is offered only when the Blueprint's stable subject / course ids match (the canonical Networking fixture
    // uses subject "networking", course "791381"); the manual picker is unaffected.
    scope: { subjectId: "networking", courseId: "791381" },
    list: () => apiRequestRef.current<{ questions?: BankQuestionRow[] }>("/api/bank-questions").then(r => r.questions || []),
    select: ids => apiRequestRef.current<{ questions?: BankExamQuestion[] }>("/api/bank-question-select", { method: "POST", body: JSON.stringify({ ids }) }).then(r => r.questions || [])
  }), []);

  // Phase 14A — the App-owned GovernanceService for the Builder's «إدارة النشر والإصدارات». Authenticated through the same
  // request helper (the builder never receives the token); the client module is loaded on demand so the initial graph does
  // not grow. Every mutation carries the authority version the UI saw plus a fresh requestId (see examGovernanceClient).
  // Phase 15A — the App-owned Assessment Preset service («القوالب الأكاديمية»), same pattern: authenticated through the App's
  // request helper, module loaded on demand, the Builder never sees the token.
  const structuredPresets = useMemo<AssessmentPresetService>(() => {
    let clientPromise: Promise<AssessmentPresetService> | null = null;
    const client = () => (clientPromise ??= import("./presets/assessmentPresetClient").then(m => m.createAssessmentPresetService(body => apiRequestRef.current<Record<string, unknown>>("/api/assessment-presets", { method: "POST", body: JSON.stringify(body) }))));
    return {
      list: (q, cursor) => client().then(c => c.list(q, cursor)),
      load: presetId => client().then(c => c.load(presetId)),
      create: preset => client().then(c => c.create(preset)),
      update: (presetId, expectedVersion, preset) => client().then(c => c.update(presetId, expectedVersion, preset)),
      remove: (presetId, expectedVersion) => client().then(c => c.remove(presetId, expectedVersion))
    };
  }, []);
  // Phase 15A — a NEW draft instantiated from a preset opens through the ONE history authority as an unsaved exam: empty undo /
  // redo, fresh examId (independent autosave identity), never merged into the previous exam (the Builder already ran the 13A
  // unsaved-work guard).
  function openExamFromPreset(next: StructuredExam) {
    studio.openExam(next, "unsaved", null, "✓ أُنشئ امتحان جديد من القالب الأكاديمي — راجعه ثم احفظه ليصبح مسودة على الخادم.");
    setStructuredBuilderOpen(true);
  }
  // Phase 16B-A — the App-owned SimulationService («المحاكاة التفاعلية»): JSON calls through the same request helper, the raw
  // binary upload through the lazily loaded client with the SAME auth headers (progress via XHR). The Builder never sees the
  // token; nothing about the token reaches exam state, localStorage or the sandboxed frame.
  const tokenRef = useRef(token);
  useEffect(() => { tokenRef.current = token; });
  const builderAuthHeaders = useMemo(() => (): Record<string, string> => (tokenRef.current ? { "x-builder-token": tokenRef.current, Authorization: "Bearer " + tokenRef.current } : {}), []);
  const structuredSimulations = useMemo<SimulationService>(() => {
    let clientPromise: Promise<SimulationService> | null = null;
    const client = () => (clientPromise ??= import("./smartsim/simulationClient").then(m => m.createSimulationService({ requestJson: url => apiRequestRef.current(url), authHeaders: builderAuthHeaders })));
    return {
      list: () => client().then(c => c.list()),
      versions: packageId => client().then(c => c.versions(packageId)),
      upload: (file, onProgress) => client().then(c => c.upload(file, onProgress))
    };
  }, [builderAuthHeaders]);
  // Phase 21D-B.3 — the App-owned mesh asset service (realistic 3D models): same lazy client, auth headers and token isolation.
  const structuredMeshAssets = useMemo<MeshAssetService>(() => {
    let clientPromise: Promise<MeshAssetService> | null = null;
    const client = () => (clientPromise ??= import("./meshModels/meshAssetClient").then(m => m.createMeshAssetService({ requestJson: url => apiRequestRef.current(url), authHeaders: builderAuthHeaders })));
    return { list: () => client().then(c => c.list()), upload: (file, onProgress) => client().then(c => c.upload(file, onProgress)) };
  }, [builderAuthHeaders]);
  // Phase 19A — the App-owned AI authoring service: ONE POST to /api/ai-question-author through the same authenticated request
  // helper; the builder never sees the token. The server returns a canonical draft or a refusal; the builder re-verifies it.
  const structuredAiAuthor = useMemo<AiAuthorService>(() => ({ author: body => apiRequestRef.current<AiAuthorResponse>("/api/ai-question-author", { method: "POST", body: JSON.stringify(body) }), authorScenario: body => apiRequestRef.current<AiScenarioResponse>("/api/ai-scenario-author", { method: "POST", body: JSON.stringify(body) }),
    composeExam: (body, signal) => apiRequestRef.current<Record<string, unknown>>("/api/ai-exam-composer", { method: "POST", body: JSON.stringify(body), signal }) }), []);   // 19G scenario; 20F composer (error bodies are read by the lazy composer)
  const structuredGovernance = useMemo<GovernanceService>(() => {
    let clientPromise: Promise<GovernanceService> | null = null;
    const client = () => (clientPromise ??= import("./examGovernanceClient").then(m => m.createGovernanceService(body => apiRequestRef.current<Record<string, unknown>>("/api/exam-governance", { method: "POST", body: JSON.stringify(body) }))));
    return {
      status: examId => client().then(c => c.status(examId)),
      enable: (examId, exam, requestId) => client().then(c => c.enable(examId, exam, requestId)),
      createRevision: (examId, exam, args) => client().then(c => c.createRevision(examId, exam, args)),
      transition: (examId, action, args) => client().then(c => c.transition(examId, action, args)),
      listRevisions: (examId, cursor) => client().then(c => c.listRevisions(examId, cursor)),
      loadRevision: (examId, revisionId) => client().then(c => c.loadRevision(examId, revisionId)),
      listEvents: (examId, cursor) => client().then(c => c.listEvents(examId, cursor))
    };
  }, []);

  async function saveExamArtifact(
    kind:
      "exam" |
      "template"
  ) {
    if (
      !exam ||
      saveBusy
    ) {
      return;
    }

    setBuilderError("");

    setActionNotice("");

    setSaveBusy(
      kind
    );

    try {
      const result =
        await apiRequest<{
          ok: true;

          kind:
            string;

          blobName:
            string;

          savedAt:
            string;
        }>(
          "/api/save-exam-artifact",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                kind,
                exam
              })
          }
        );

      if (
        kind ===
        "template"
      ) {
        setActionNotice(
          "✓ تم حفظ القالب بنجاح."
        );
      }
      else {
        setActionNotice(
          "✓ تم حفظ الامتحان بنجاح."
        );
      }

      console.log(
        "Saved:",
        result.blobName
      );
    }
    catch (error) {
      const message =
        error
        instanceof Error
          ? error.message
          : "تعذر الحفظ.";

      setBuilderError(
        message
      );
    }
    finally {
      setSaveBusy(
        null
      );
    }
  }

  function runQualityCheck() {
    if (!exam) {
      return;
    }

    const issues = buildQualityIssues(exam);
    setQualityReport(issues);

    if (issues.length === 0) {
      setActionNotice("✓ فحص الجودة اكتمل: لم يتم العثور على مشاكل.");
    }
    else {
      setActionNotice("⚠ فحص الجودة وجد " + issues.length + " ملاحظة.");
    }
  }

  // Codes that genuinely need the AI to reason about the question (infer plausible table/word-bank
  // options, or solve a question with no answer at all) rather than a deterministic local fix.
  const AI_FIXABLE_CODES: QualityIssueCode[] = ["MISSING_ANSWER", "QUESTION_TYPE_PROBLEM", "MISSING_FIELDS", "MISSING_OPTIONS", "TABLE_MISSING_OPTIONS"];

  async function runAutoFix() {
    if (!exam || autoFixBusy) {
      return;
    }

    setAutoFixBusy(true);
    setPreAutoFixSnapshot(JSON.parse(JSON.stringify(exam)) as ExamDraft);

    try {
      const issuesBefore = buildQualityIssues(exam);

      // Work off a local copy of the questions array, keyed by id, so this whole operation is
      // immune to React state being stale/batched across the awaits below - only one setExam call
      // happens, at the very end, once every fix (deterministic and AI) has been decided.
      const questionById = new Map(exam.questions.map(q => [q.examQuestionId, { ...q }]));

      // 1) Deterministic fixes - no AI call needed.
      const validMarks = exam.questions.map(q => Number(q.marks)).filter(m => Number.isFinite(m) && m > 0);
      const fallbackMarks = validMarks.length ? Math.max(1, Math.round(validMarks.reduce((a, b) => a + b, 0) / validMarks.length)) : 5;

      issuesBefore.forEach(issue => {
        if (!issue.questionId) {
          return;
        }
        const question = questionById.get(issue.questionId);
        if (!question) {
          return;
        }

        if (issue.code === "MARKS_PROBLEM") {
          question.marks = fallbackMarks;
        }
        else if (issue.code === "INVALID_FIELDS") {
          const table = parseTable(question.text || "");
          if (table) {
            const fields = [...(question.fields || [])];
            while (fields.length < table.rows.length) {
              fields.push({ id: "auto-fix-field-" + fields.length, order: fields.length, kind: "select", options: [] });
            }
            fields.length = table.rows.length;
            question.fields = fields;
          }
        }
      });

      // 2) Re-derive which issues remain against the deterministically-fixed copy, to know exactly
      // which questions still need an AI call and for which issue codes.
      const workingExam: ExamDraft = { ...exam, questions: [...questionById.values()] };
      const issuesNeedingAi = buildQualityIssues(workingExam).filter(issue => issue.autoFixable && issue.questionId && AI_FIXABLE_CODES.includes(issue.code));

      const codesByQuestion = new Map<string, QualityIssueCode[]>();
      issuesNeedingAi.forEach(issue => {
        const list = codesByQuestion.get(issue.questionId as string) || [];
        list.push(issue.code);
        codesByQuestion.set(issue.questionId as string, list);
      });

      const questionIdsNeedingAi = [...codesByQuestion.keys()];
      const failedQuestionIds = new Set<string>();
      const total = questionIdsNeedingAi.length;

      // 3) One AI call per question, sequentially - gives real per-question progress and means a
      // single failure only affects that one question, never the rest of the batch.
      for (let i = 0; i < questionIdsNeedingAi.length; i++) {
        const questionId = questionIdsNeedingAi[i];
        setAutoFixProgress({ current: i + 1, total });

        const question = questionById.get(questionId);
        if (!question) {
          continue;
        }

        try {
          const response = await apiRequest<{ ok: true; patch: Partial<ExamQuestion> }>("/api/exam-quality-fix", {
            method: "POST",
            body: JSON.stringify({
              question: {
                text: question.text,
                presentationType: question.presentationType,
                options: question.options,
                fields: question.fields,
                answer: question.answer,
                wordBank: question.wordBank,
                topic: question.topic,
                difficulty: question.difficulty
              },
              issueCodes: codesByQuestion.get(questionId)
            })
          });

          questionById.set(questionId, buildReplacementWithHistory(question, { ...question, ...response.patch }));
        }
        catch {
          // Leave this question completely unchanged - the failure is surfaced below, in the
          // re-run quality report, as a non-autoFixable issue with a manual-review message.
          failedQuestionIds.add(questionId);
        }
      }

      setAutoFixProgress(null);

      const finalQuestions = exam.questions.map(q => questionById.get(q.examQuestionId) || q);
      const finalExam: ExamDraft = { ...exam, updatedAt: new Date().toISOString(), questions: finalQuestions, summary: rebuildSummary(finalQuestions) };

      setHasUnsavedChanges(true);
      setExam(finalExam);

      const finalIssues = buildQualityIssues(finalExam).map(issue => {
        if (issue.questionId && failedQuestionIds.has(issue.questionId) && AI_FIXABLE_CODES.includes(issue.code)) {
          return { ...issue, autoFixable: false, message: "تعذر إصلاح نموذج إجابة السؤال " + (issue.questionNumber ?? "") + " تلقائيًا — يحتاج مراجعة المعلم." };
        }
        return issue;
      });

      setQualityReport(finalIssues);

      const fixedCount = Math.max(0, issuesBefore.length - finalIssues.length);
      if (finalIssues.length === 0) {
        setActionNotice("✅ الامتحان جاهز — لم يتم العثور على مشاكل أساسية في الامتحان.");
      }
      else {
        setActionNotice("✅ تم إصلاح " + fixedCount + " مشاكل — ⚠ " + finalIssues.length + " مشكلة تحتاج مراجعة يدوية.");
      }
    }
    finally {
      setAutoFixBusy(false);
      setAutoFixProgress(null);
    }
  }

  function undoAutoFix() {
    if (!preAutoFixSnapshot) {
      return;
    }
    setExam(preAutoFixSnapshot);
    setPreAutoFixSnapshot(null);
    setQualityReport(null);
    setActionNotice("↩ تم التراجع عن الإصلاح التلقائي.");
  }

  function showStudentCopy() {
    if (
      !exam
    ) {
      return;
    }

    setPreviewMode(
      "student"
    );

    setAnswerVisibility(
      {}
    );

    setActionNotice(
      "أنت الآن في معاينة نسخة الطالب."
    );

    window.setTimeout(
      () => {
        document
          .getElementById(
            "generated-exam"
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "start"
          });
      },
      40
    );
  }

  function showTeacherCopy() {
    if (
      !exam
    ) {
      return;
    }

    const allAnswers:
      Record<string, boolean> =
      {};

    for (
      const question
      of exam.questions
    ) {
      allAnswers[
        question.examQuestionId
      ] = true;
    }

    setAnswerVisibility(
      allAnswers
    );

    setPreviewMode(
      "teacher"
    );

    setActionNotice(
      "أنت الآن في معاينة نسخة المعلم مع نموذج الإجابة."
    );

    window.setTimeout(
      () => {
        document
          .getElementById(
            "generated-exam"
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "start"
          });
      },
      40
    );
  }

  function exitPreviewMode() {
    setPreviewMode(
      "edit"
    );

    setActionNotice(
      "تم الرجوع إلى وضع تحرير الامتحان."
    );
  }


  function safeDownloadName(
    value: string
  ) {
    return String(
      value ||
      "exam"
    )
      .trim()
      .replace(
        /[<>:"/\\|?*\\u0000-\\u001F]/g,
        "-"
      )
      .replace(
        /\\s+/g,
        "-"
      )
      .replace(
        /-+/g,
        "-"
      )
      .replace(
        /^-|-$/g,
        ""
      )
      .slice(
        0,
        80
      ) || "exam";
  }

  async function blobToDataUrl(
    blob: Blob
  ): Promise<string> {
    return new Promise(
      (
        resolve,
        reject
      ) => {
        const reader =
          new FileReader();

        reader.onload =
          () => {
            resolve(
              String(
                reader.result ||
                ""
              )
            );
          };

        reader.onerror =
          () => {
            reject(
              new Error(
                "تعذر تحويل الصورة."
              )
            );
          };

        reader.readAsDataURL(
          blob
        );
      }
    );
  }

  async function imageToPortableData(
    url: string
  ): Promise<string> {
    if (
      !url
    ) {
      return "";
    }

    if (
      url.startsWith(
        "data:"
      )
    ) {
      return url;
    }

    const response =
      await fetch(
        url
      );

    if (
      !response.ok
    ) {
      throw new Error(
        "HTTP " +
        response.status
      );
    }

    return blobToDataUrl(
      await response.blob()
    );
  }

  function buildExportTable(
    question:
      ExamQuestion
  ) {
    const ranges =
      extractIpRanges(
        question.text
      );

    if (
      ranges.length < 2
    ) {
      return null;
    }

    return {
      kind:
        "ip-range-table",

      headers: [
        "الخيار",
        "بداية النطاق",
        "نهاية النطاق",
        "إجابة الطالب"
      ],

      rows:
        ranges.map(
          (
            range,
            index
          ) => [
            [
              "أ",
              "ب",
              "ج",
              "د",
              "هـ",
              "و"
            ][index] ||
              String(
                index + 1
              ),

            range.start,

            range.end,

            ""
          ]
        )
    };
  }

  async function downloadExamForAI() {
    if (
      !exam ||
      exportBusy
    ) {
      return;
    }

    const preflightIssues =
      collectFinalIssues(
        exam
      );

    if (
      preflightIssues.length >
      0
    ) {
      setQualityReport(
        preflightIssues.map((message, index) => ({
          id: "export-preflight-" + index,
          code: "EXPORT_PREFLIGHT",
          autoFixable: false,
          message
        }))
      );

      const continueExport =
        await confirm({ title: "ملاحظات قبل التصدير", confirmLabel: "التصدير رغم ذلك", cancelLabel: "العودة للمراجعة", message:
          "وجد الفحص " +
          preflightIssues.length +
          " ملاحظة قبل التصدير.\n\n" +
          preflightIssues
            .slice(
              0,
              6
            )
            .join("\n") +
          (
            preflightIssues.length >
            6
              ? "\n..."
              : ""
          ) +
          "\n\nهل تريد التصدير رغم ذلك؟"
        });

      if (!continueExport) {
        setActionNotice(
          "تم إيقاف التصدير حتى تراجع الملاحظات."
        );

        return;
      }
    }

    setBuilderError("");

    setExportBusy(
      true
    );

    setActionNotice(
      "⏳ جارٍ تجهيز ملف AI وتنزيل الصور..."
    );

    try {
      const portableQuestions =
        [];

      for (
        let index = 0;
        index <
          exam.questions.length;
        index += 1
      ) {
        const question =
          exam.questions[
            index
          ];

        const portableImages:
          Array<{
            id: string;
            origin: string;
            contentType: string;
            dataUrl: string;
            prompt: string | null;
          }> = [];

        for (
          let imageIndex = 0;
          imageIndex <
            (
              question.image
                ?.assets ||
              []
            ).length;
          imageIndex += 1
        ) {
          const asset =
            question
              .image
              .assets[
                imageIndex
              ];

          try {
            const dataUrl =
              await imageToPortableData(
                asset.dataUrl
              );

            portableImages.push({
              id:
                asset.id ||
                "q" +
                String(
                  index + 1
                ) +
                "-img-" +
                String(
                  imageIndex +
                  1
                ),

              origin:
                asset.origin,

              contentType:
                asset.contentType ||
                "image/png",

              dataUrl,

              prompt:
                question.image
                  ?.prompt ||
                null
            });
          }
          catch {
            /*
              If embedding fails,
              keep the original
              reference as fallback.
            */

            portableImages.push({
              id:
                asset.id ||
                "q" +
                String(
                  index + 1
                ) +
                "-img-" +
                String(
                  imageIndex +
                  1
                ),

              origin:
                asset.origin,

              contentType:
                asset.contentType ||
                "image/png",

              dataUrl:
                asset.dataUrl,

              prompt:
                question.image
                  ?.prompt ||
                null
            });
          }
        }

        const cleanOptions =
          (
            question.options ||
            []
          ).map(
            (
              option,
              optionIndex
            ) => ({
              number:
                optionIndex +
                1,

              text:
                option.text ||
                option.label ||
                option.value ||
                ""
            })
          );

        const cleanFields =
          (
            question.fields ||
            []
          ).map(
            (
              field,
              fieldIndex
            ) => ({
              number:
                fieldIndex +
                1,

              label:
                field.label ||
                "حقل " +
                String(
                  fieldIndex +
                  1
                ),

              kind:
                field.kind ||
                "text"
            })
          );

        portableQuestions.push({
          number:
            index + 1,

          marks:
            Number(
              question.marks ||
              0
            ),

          section:
            question.section,

          topic:
            question.topic,

          secondaryTopics:
            question
              .secondaryTopics ||
            [],

          difficulty:
            question.difficulty,

          difficultyLabel:
            difficultyNames[
              question.difficulty
            ] ||
            "Level " +
            question.difficulty,

          type:
            question
              .presentationType,

          hasCLI:
            question.hasCLI,

          requiresCalculation:
            question
              .requiresCalculation,

          text:
            question.text,

          textHtml:
            question.textHtml ||
            "",

          options:
            cleanOptions,

          fields:
            cleanFields,

          wordBank:
            getWordBank(
              question
            ),

          table:
            buildExportTable(
              question
            ),

          images:
            portableImages,

          answer:
            question.answer
        });
      }

      const answerKey =
        portableQuestions.map(
          question => ({
            questionNumber:
              question.number,

            marks:
              question.marks,

            answer:
              question.answer
          })
        );

      // Phase 19B bundle discipline: the export wording loads on demand (verbatim; see legacyExportInstructions.ts).
      const { legacyExportInstructionsForAI } = await import("./legacyExportInstructions");
      const exportDocument =
        {
          format:
            "TadrisPlus-AI-Export",

          version:
            1,

          exportedAt:
            new Date()
              .toISOString(),

          source:
            "Tadris+",

          purpose:
            "Create a polished printable exam PDF with a separate teacher answer key.",

          document: {
            language:
              "ar",

            direction:
              "rtl",

            paperSize:
              "A4",

            title:
              exam.title,

            examId:
              exam.examId,

            totalMarks:
              exam.totalMarks,

            questionCount:
              exam.questions.length,

            metadata:
              exam.metadata ||
              defaultExamMetadata()
          },

          instructionsForAI: legacyExportInstructionsForAI(),

          originalRequest:
            exam.originalRequest,

          plan:
            exam.plan,

          studentExam: {
            title:
              exam.title,

            totalMarks:
              exam.totalMarks,

            metadata:
              exam.metadata ||
              defaultExamMetadata(),

            questions:
              portableQuestions.map(
                question => {
                  const {
                    answer,
                    ...studentQuestion
                  } =
                    question;

                  return studentQuestion;
                }
              )
          },

          answerKey,

          fullQuestions:
            portableQuestions
        };

      const json =
        JSON.stringify(
          exportDocument,
          null,
          2
        );

      const blob =
        new Blob(
          [
            json
          ],
          {
            type:
              "application/json;charset=utf-8"
          }
        );

      const url =
        URL.createObjectURL(
          blob
        );

      const anchor =
        document.createElement(
          "a"
        );

      const date =
        new Date()
          .toISOString()
          .slice(
            0,
            10
          );

      anchor.href =
        url;

      anchor.download =
        safeDownloadName(
          exam.title
        ) +
        "-" +
        date +
        ".ai-exam.json";

      document.body.appendChild(
        anchor
      );

      anchor.click();

      anchor.remove();

      URL.revokeObjectURL(
        url
      );

      setActionNotice(
        "✓ تم تنزيل ملف Tadris+ AI Export إلى الحاسوب."
      );
    }
    catch (error) {
      const message =
        error
        instanceof Error
          ? error.message
          : "تعذر تجهيز ملف AI.";

      setBuilderError(
        message
      );

      setActionNotice(
        "⚠ تعذر تنزيل ملف AI."
      );
    }
    finally {
      setExportBusy(
        false
      );
    }
  }

  async function loadSavedExams() {
    setSavedExamsBusy(
      true
    );

    setBuilderError("");

    try {
      const result =
        await apiRequest<{
          ok: true;

          exams:
            SavedExamListItem[];
        }>(
          "/api/saved-exams",
          {
            method:
              "GET"
          }
        );

      setSavedExams(
        result.exams ||
        []
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر قراءة الامتحانات المحفوظة."
      );
    }
    finally {
      setSavedExamsBusy(
        false
      );
    }
  }

  async function toggleSavedExams() {
    if (
      savedExamsOpen
    ) {
      setSavedExamsOpen(
        false
      );

      return;
    }

    setSavedExamsOpen(
      true
    );

    await loadSavedExams();
  }

  // ── Structured Exam Builder entry points + persistence ──────────────────
  // Non-destructive: converts the currently open legacy exam into a single structured section,
  // preserving every question id / answer / mark / image / theme. Never auto-triggered.
  // The conversion / preset helpers (examBuilderState) ship with the builder, outside the initial bundle: loaded on these actions.
  async function openStructuredFromLegacy() {
    if (!exam) return;
    const { legacyToStructured } = await import("./examBuilderState");
    studio.openExam(legacyToStructured(exam as unknown as Record<string, unknown>), "unsaved");
    setStructuredBuilderOpen(true);
  }
  async function openNewStructuredExam(title?: string): Promise<string> {
    const examId = newExamId();
    const { newSection, newQuestion } = await import("./examBuilderState");
    studio.openExam({
      examId,
      title: title?.trim() || "امتحان منظّم جديد",
      status: "draft",
      sections: [newSection({ title: "القسم الأول", questions: [newQuestion("multipleChoice")] })]
    }, "unsaved", null);
    setStructuredBuilderOpen(true);
    return examId;
  }
  // Phase 21F.7 — «امتحاناتي» → «المؤلف الذكي»: a new exam opens with the builder's own composer (its menu item, run once).
  // Phase 21I — the builder prompt's composer route passes the request's pre-fill (and title) along; the dialog opens filled in.
  const [builderStartTool, setBuilderStartTool] = useState<{ examId: string; key: string; composerPrefill?: ComposerPrefill | null } | null>(null);
  async function composeNewStructuredExam(prefill?: ComposerPrefill | null, title?: string) {
    const examId = await openNewStructuredExam(title);
    setBuilderStartTool({ examId, key: "ai-composer", composerPrefill: prefill ?? null });
  }
  const [homePresetsOpen, setHomePresetsOpen] = useState(false);
  // Imported exam (JSON/HTML) becomes the ACTIVE structured exam in memory only — never auto-saved.
  function openImportedStructuredExam(imported: StructuredExam) {
    studio.openExam(imported, "unsaved", null, "✓ تم استيراد الامتحان — راجعه ثم احفظه كمسودة أو اعتمده نهائيًا.");
    setStructuredBuilderOpen(true);
    setStructuredImportOpen(false);
  }
  // Structured exams save through the SAME saved-exam artifact endpoint as legacy exams; the backend
  // stores the object (sections canonical) untouched. No second saved-exam system. Draft saves always
  // succeed; a "final" save is only reached when the builder's validation has no blocking errors, and
  // stamps status accordingly (a draft save demotes a previously-final exam back to draft).
  // Builder edits arrive as functional updaters applied to the LATEST structured exam (Phase 5B follow-up),
  // so a slow AI image / upload result merges with newer edits instead of reverting them.
  // Phase 13A — every edit goes through the history authority (undo entry, dirty tracking); a null present is never
  // recreated and the builder's own exam-id guard keeps a late result out of another exam.
  function updateStructuredExam(updater: StructuredExamUpdater, meta?: EditMeta) {
    structuredHistory.update(updater, meta);
  }
  // Phase 21F.0 / 21F.1 — saving and conflict resolution live in useExamStudioController (unchanged behaviour).
  const saveStructuredExam = (mode: "draft" | "final") => studio.save(mode);

  // Phase 21F.9 (D1) — «تحويل إلى منظّم» from «امتحاناتي»: the saved legacy exam is loaded and converted into a NEW structured exam
  // (fresh id, create-only on its first save); the legacy original stays exactly as it is on the server.
  async function convertSavedLegacyExam(item: SavedExamListItem) {
    setSavedExamsBusy(true);
    setBuilderError("");
    try {
      const result = await apiRequest<{ ok: true; exam: ExamDraft }>("/api/saved-exams", { method: "POST", body: JSON.stringify({ action: "load", blobName: item.blobName }) });
      const loaded = result.exam as unknown as Record<string, unknown>;
      if (isStructuredExam(loaded)) { await openSavedExam(item); return; }
      const { legacyToStructured } = await import("./examBuilderState");
      const converted = legacyToStructured(loaded);
      studio.openExam({ ...converted, examId: newExamId(), title: (converted.title?.trim() || "امتحان") + " (منظّم)", status: "draft" }, "unsaved", null,
        "✓ حُوّل الامتحان القديم إلى امتحان منظّم جديد — النسخة القديمة باقية كما هي. احفظه ليُحفظ على الخادم.");
      setStructuredBuilderOpen(true);
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر تحويل الامتحان القديم.");
    }
    finally {
      setSavedExamsBusy(false);
    }
  }

  async function openSavedExam(
    item:
      SavedExamListItem
  ) {
    setSavedExamsBusy(
      true
    );

    setBuilderError("");

    try {
      const result =
        await apiRequest<{
          ok: true;

          exam:
            ExamDraft;

          savedAt?:
            string;

          // Phase 21F.0 — the version a conditional save starts from.
          etag?:
            string | null;
        }>(
          "/api/saved-exams",
          {
            method:
              "POST",

            body:
              JSON.stringify({
                action:
                  "load",

                blobName:
                  item.blobName
              })
          }
        );

      const loadedExam =
        result.exam;

      // A saved STRUCTURED exam (has sections[]) opens in the Structured Exam Builder; a legacy flat
      // exam continues to open in the existing editor exactly as before.
      if (isStructuredExam(loadedExam)) {
        studio.openExam(loadedExam as unknown as StructuredExam, "saved", typeof result.etag === "string" && result.etag ? result.etag : undefined);
        setStructuredBuilderOpen(true);
        setSavedExamsOpen(false);
        setActionNotice("✓ تم فتح امتحان منظّم للتعديل.");
        return;
      }

      // Opening a legacy exam clears any active structured exam so the active source is the legacy one.
      structuredHistory.clear();
      setStructuredBuilderOpen(false);
      setExam(
        loadedExam
      );

      setPlan(
        loadedExam.plan ||
        null
      );

      setExamPrompt(
        loadedExam
          .originalRequest ||
        loadedExam.plan
          ?.originalRequest ||
        ""
      );

      setPreviewMode(
        "edit"
      );

      setAnswerVisibility(
        {}
      );

      setQualityReport(
        null
      );

      setSavedExamsOpen(
        false
      );

      setActionNotice(
        "✓ تم فتح الامتحان المحفوظ ويمكنك متابعة تعديله."
      );

      window.setTimeout(
        () => {
          document
            .getElementById(
              "generated-exam"
            )
            ?.scrollIntoView({
              behavior:
                "smooth",

              block:
                "start"
            });
        },
        80
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر فتح الامتحان."
      );
    }
    finally {
      setSavedExamsBusy(
        false
      );
    }
  }

  async function deleteSavedExam(
    item:
      SavedExamListItem
  ) {
    const confirmed =
      await confirm({ title: "حذف امتحان محفوظ", tone: "danger", confirmLabel: "حذف الامتحان", cancelLabel: "إبقاء الامتحان", message:
        "هل تريد حذف الامتحان المحفوظ:\n" +
        item.title +
        "؟"
      });

    if (
      !confirmed
    ) {
      return;
    }

    setSavedExamsBusy(
      true
    );

    setBuilderError("");

    try {
      await apiRequest<{
        ok: true;
        deleted:
          boolean;
      }>(
        "/api/saved-exams",
        {
          method:
            "POST",

          body:
            JSON.stringify({
              action:
                "delete",

              blobName:
                item.blobName
            })
        }
      );

      setSavedExams(
        current =>
          current.filter(
            saved =>
              saved.blobName !==
              item.blobName
          )
      );

      setActionNotice(
        "✓ تم حذف الامتحان المحفوظ."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر حذف الامتحان."
      );
    }
    finally {
      setSavedExamsBusy(
        false
      );
    }
  }


  function updateExamMetadata(
    field:
      keyof ExamMetadata,
    value:
      string
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => {
      if (!current) {
        return current;
      }

      return {
        ...current,

        updatedAt:
          new Date()
            .toISOString(),

        metadata: {
          ...defaultExamMetadata(),
          ...(
            current.metadata ||
            {}
          ),

          [field]:
            value
        }
      };
    });
  }

  function scrollToQuestion(
    examQuestionId:
      string
  ) {
    document
      .getElementById(
        "question-" +
        examQuestionId
      )
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  }

  function moveQuestion(
    index:
      number,
    direction:
      -1 | 1
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => {
      if (!current) {
        return current;
      }

      const target =
        index + direction;

      if (
        target < 0 ||
        target >=
          current
            .questions
            .length
      ) {
        return current;
      }

      const questions = [
        ...current.questions
      ];

      const temp =
        questions[index];

      questions[index] =
        questions[target];

      questions[target] =
        temp;

      return {
        ...current,

        updatedAt:
          new Date()
            .toISOString(),

        questions,

        summary:
          rebuildSummary(
            questions
          )
      };
    });
  }

  function duplicateQuestion(
    question:
      ExamQuestion,
    index:
      number
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => {
      if (!current) {
        return current;
      }

      const copy =
        cloneQuestion(
          question
        );

      copy.examQuestionId =
        question.examQuestionId +
        "-copy-" +
        Date.now();

      copy.locked =
        false;

      copy.teacherNote =
        question.teacherNote
          ? question.teacherNote +
            " (نسخة)"
          : "نسخة من السؤال " +
            String(
              index + 1
            );

      const questions = [
        ...current.questions
      ];

      questions.splice(
        index + 1,
        0,
        copy
      );

      return {
        ...current,

        updatedAt:
          new Date()
            .toISOString(),

        questions,

        summary:
          rebuildSummary(
            questions
          )
      };
    });
  }

  async function deleteExamQuestion(
    question:
      ExamQuestion,
    index:
      number
  ) {
    const confirmed =
      await confirm({ title: "حذف سؤال من الامتحان", tone: "danger", confirmLabel: "حذف السؤال", cancelLabel: "إبقاء السؤال", message:
        "هل تريد حذف السؤال " +
        String(
          index + 1
        ) +
        " من الامتحان؟"
      });

    if (!confirmed) {
      return;
    }

    setHasUnsavedChanges(
      true
    );

    setExam(current => {
      if (!current) {
        return current;
      }

      const questions =
        current.questions.filter(
          item =>
            item.examQuestionId !==
            question.examQuestionId
        );

      return {
        ...current,

        updatedAt:
          new Date()
            .toISOString(),

        questions,

        summary:
          rebuildSummary(
            questions
          )
      };
    });
  }

  function autoDistributeMarks() {
    if (!exam || exam.questions.length === 0) {
      return;
    }
    setMarksDistributionUsed(true);
    setMarksDistributionOpen(true);
  }

  function applyMarksDistribution(mode: "1" | "2") {
    setMarksDistributionOpen(false);
    if (!exam || exam.questions.length === 0) {
      return;
    }

    const target =
      Math.max(
        1,
        Math.round(
          Number(
            exam.totalMarks ||
            100
          )
        )
      );

    const weights =
      exam.questions.map(
        question =>
          mode === "1"
            ? 1
            : Math.max(
                1,
                Number(
                  question.difficulty ||
                  1
                )
              )
      );

    const totalWeight =
      weights.reduce(
        (
          sum,
          value
        ) =>
          sum + value,
        0
      );

    const exact =
      weights.map(
        weight =>
          (
            weight /
            totalWeight
          ) *
          target
      );

    const marks =
      exact.map(
        value =>
          Math.floor(
            value
          )
      );

    let remainder =
      target -
      marks.reduce(
        (
          sum,
          value
        ) =>
          sum + value,
        0
      );

    exact
      .map(
        (
          value,
          index
        ) => ({
          index,

          fraction:
            value -
            Math.floor(
              value
            )
        })
      )
      .sort(
        (
          a,
          b
        ) =>
          b.fraction -
          a.fraction
      )
      .forEach(
        item => {
          if (
            remainder >
            0
          ) {
            marks[
              item.index
            ] += 1;

            remainder -= 1;
          }
        }
      );

    setExam(current => {
      if (!current) {
        return current;
      }

      const questions =
        current.questions.map(
          (
            question,
            index
          ) => ({
            ...question,

            marks:
              marks[index]
          })
        );

      return {
        ...current,

        updatedAt:
          new Date()
            .toISOString(),

        questions,

        summary:
          rebuildSummary(
            questions
          )
      };
    });

    setHasUnsavedChanges(
      true
    );

    setActionNotice(
      mode === "1"
        ? "✓ تم توزيع العلامات بالتساوي."
        : "✓ تم توزيع العلامات حسب الصعوبة."
    );
  }

  function makeRecoveryExam(
    source:
      ExamDraft
  ): ExamDraft {
    const copy =
      JSON.parse(
        JSON.stringify(
          source
        )
      ) as ExamDraft;

    for (
      const question
      of copy.questions
    ) {
      question.history = [];
      question.redoStack = [];

      if (
        question.image
          ?.assets
      ) {
        question.image.assets =
          question.image.assets
            .filter(asset => {
              const value =
                String(
                  asset.dataUrl ||
                  ""
                );

              return !(
                value.startsWith(
                  "data:"
                ) &&
                value.length >
                  300000
              );
            });

        if (
          question.image
            .assets.length ===
          0
        ) {
          question.image.exists =
            false;

          question.image.visible =
            false;
        }
      }
    }

    return copy;
  }

  function restoreRecoveryDraft() {
    try {
      const raw =
        readRecoveryDraft(
          recoveryTeacherId
        );

      if (!raw) {
        setRecoveryAvailable(
          false
        );

        return;
      }

      const payload =
        JSON.parse(
          raw
        ) as {
          exam:
            ExamDraft;
          plan:
            ExamPlan | null;
          examPrompt:
            string;
        };

      if (!payload.exam) {
        throw new Error(
          "Recovery draft is invalid."
        );
      }

      setExam(
        payload.exam
      );

      setPlan(
        payload.plan ||
        payload.exam.plan ||
        null
      );

      setExamPrompt(
        payload.examPrompt ||
        payload.exam
          .originalRequest ||
        ""
      );

      setPreviewMode(
        "edit"
      );

      setHasUnsavedChanges(
        true
      );

      setRecoveryAvailable(
        false
      );

      setActionNotice(
        "✓ تم استعادة المسودة المحلية. الصور الكبيرة المولدة بالذكاء الاصطناعي قد تحتاج إلى إعادة إنشاء."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر استعادة المسودة."
      );
    }
  }

  function discardRecoveryDraft() {
    removeRecoveryDraft(
      recoveryTeacherId
    );

    setRecoveryAvailable(
      false
    );
  }

  async function saveExamAsCopy() {
    if (
      !exam ||
      saveBusy
    ) {
      return;
    }

    const now =
      new Date()
        .toISOString();

    const copy:
      ExamDraft =
        buildExamCopy(
          exam
        );

    setSaveBusy(
      "exam"
    );

    setBuilderError("");

    try {
      const result =
        await apiRequest<{
          ok: true;
          savedAt:
            string;
          blobName:
            string;
        }>(
          "/api/save-exam-artifact",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                kind:
                  "exam",

                exam:
                  copy
              })
          }
        );

      setExam(
        copy
      );

      setHasUnsavedChanges(
        false
      );

      setLastCloudSaveAt(
        result.savedAt ||
        now
      );

      removeRecoveryDraft(
        recoveryTeacherId
      );

      setRecoveryAvailable(
        false
      );

      setActionNotice(
        "✓ تم حفظ نسخة جديدة، وأنت الآن تعمل على النسخة الجديدة."
      );

      if (
        savedExamsOpen
      ) {
        await loadSavedExams();
      }
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر حفظ نسخة جديدة."
      );
    }
    finally {
      setSaveBusy(
        null
      );
    }
  }

  function setExamTheme(theme: ExamTheme) {
    setExam(current =>
      current
        ? { ...current, presentationTheme: theme, updatedAt: new Date().toISOString() }
        : current
    );
    setHasUnsavedChanges(true);
  }

  function collectFinalIssues(
    sourceExam:
      ExamDraft
  ): string[] {
    const issues:
      string[] = [];

    const marks =
      sourceExam.questions.reduce(
        (
          sum,
          question
        ) =>
          sum +
          Number(
            question.marks ||
            0
          ),
        0
      );

    if (
      marks !==
      Number(
        sourceExam.totalMarks
      )
    ) {
      issues.push(
        "مجموع العلامات الحالي " +
        marks +
        " وليس " +
        sourceExam.totalMarks +
        "."
      );
    }

    sourceExam.questions
      .forEach(
        (
          question,
          index
        ) => {
          const number =
            index + 1;

          if (
            !question.text
              ?.trim()
          ) {
            issues.push(
              "السؤال " +
              number +
              " بلا نص."
            );
          }

          if (
            !questionHasAnswer(
              question
            )
          ) {
            issues.push(
              "السؤال " +
              number +
              " بلا نموذج إجابة."
            );
          }

          if (
            question
              .presentationType ===
              "wordBank" &&
            getWordBank(
              question
            ).length ===
              0
          ) {
            issues.push(
              "السؤال " +
              number +
              " مخزن كلمات بلا كلمات."
            );
          }

          if (
            imageBusy[
              question
                .examQuestionId
            ]
          ) {
            issues.push(
              "صورة السؤال " +
              number +
              " ما زالت قيد الإنشاء."
            );
          }
        }
      );

    return issues;
  }

  async function loadTemplates() {
    setTemplatesBusy(
      true
    );

    setBuilderError("");

    try {
      const result =
        await apiRequest<{
          ok: true;

          templates:
            SavedTemplateListItem[];
        }>(
          "/api/templates",

          {
            method:
              "GET"
          }
        );

      setTemplates(
        result.templates ||
        []
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر قراءة القوالب."
      );
    }
    finally {
      setTemplatesBusy(
        false
      );
    }
  }

  async function toggleTemplates() {
    if (
      templatesOpen
    ) {
      setTemplatesOpen(
        false
      );

      return;
    }

    setTemplatesOpen(
      true
    );

    await loadTemplates();
  }

  async function applyTemplate(
    item:
      SavedTemplateListItem
  ) {
    if (
      templatesBusy ||
      generateBusy
    ) {
      return;
    }

    setTemplatesBusy(
      true
    );

    setBuilderError("");

    try {
      const loaded =
        await apiRequest<{
          ok: true;

          template: {
            title:
              string;
            originalRequest:
              string;
            plan:
              ExamPlan;
            metadata?:
              ExamMetadata;
            presentationTheme?:
              ExamTheme;
          };
        }>(
          "/api/templates",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                action:
                  "load",

                blobName:
                  item.blobName
              })
          }
        );

      const template =
        loaded.template;

      if (!template.plan) {
        throw new Error(
          "القالب لا يحتوي على خطة امتحان."
        );
      }

      const generated =
        await apiRequest<{
          ok: true;
          exam:
            ExamDraft;
        }>(
          "/api/generate-exam",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                plan:
                  template.plan
              })
          }
        );

      const freshExam =
        mergeTemplateIntoGeneratedExam(
          generated.exam,
          template
        );

      setPlan(
        template.plan
      );

      setExamPrompt(
        template
          .originalRequest ||
        template.plan
          .originalRequest ||
        ""
      );

      setExam(
        freshExam
      );

      setTemplatesOpen(
        false
      );

      setPreviewMode(
        "edit"
      );

      setHasUnsavedChanges(
        true
      );

      setActionNotice(
        "✓ تم إنشاء امتحان جديد من القالب."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر استخدام القالب."
      );
    }
    finally {
      setTemplatesBusy(
        false
      );
    }
  }

  async function deleteTemplate(
    item:
      SavedTemplateListItem
  ) {
    const confirmed =
      await confirm({ title: "حذف قالب", tone: "danger", confirmLabel: "حذف القالب", cancelLabel: "إبقاء القالب", message:
        "هل تريد حذف القالب:\n" +
        item.title +
        "؟"
      });

    if (!confirmed) {
      return;
    }

    setTemplatesBusy(
      true
    );

    try {
      await apiRequest<{
        ok: true;
        deleted:
          boolean;
      }>(
        "/api/templates",

        {
          method:
            "POST",

          body:
            JSON.stringify({
              action:
                "delete",

              blobName:
                item.blobName
            })
        }
      );

      setTemplates(
        current =>
          current.filter(
            template =>
              template.blobName !==
              item.blobName
          )
      );

      setActionNotice(
        "✓ تم حذف القالب."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر حذف القالب."
      );
    }
    finally {
      setTemplatesBusy(
        false
      );
    }
  }

  async function applyGlobalAiInstruction() {
    if (
      !exam ||
      !globalInstruction
        .trim() ||
      globalAiBusy
    ) {
      return;
    }

    setGlobalAiBusy(
      true
    );

    setBuilderError("");

    setActionNotice(
      "⏳ الذكاء الاصطناعي يحلل التعليمات العامة..."
    );

    try {
      const analysis =
        await apiRequest<{
          ok: true;
          summary:
            string;
          operations:
            GlobalAiOperation[];
          provider:
            string;
          model:
            string;
        }>(
          "/api/analyze-global-exam-instruction",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                instruction:
                  globalInstruction
                    .trim(),

                exam,

                provider:
                  aiProvider
              })
          }
        );

      const operations =
        analysis.operations ||
        [];

      if (
        operations.length ===
        0
      ) {
        setActionNotice(
          "لم يجد الذكاء الاصطناعي تغييرات ضرورية لتنفيذها."
        );

        return;
      }

      const confirmed =
        await confirm({ title: "تطبيق التعليمات العامة على الامتحان", confirmLabel: "تطبيق التعديلات", cancelLabel: "إلغاء", message:
          (
            analysis.summary ||
            "سيتم تعديل الامتحان."
          ) +
          "\n\nعدد العمليات: " +
          operations.length +
          "\n\nمتابعة؟"
        });

      if (!confirmed) {
        setActionNotice(
          "تم إلغاء تطبيق التعليمات العامة."
        );

        return;
      }

      let nextQuestions =
        exam.questions.map(
          question =>
            question
        );

      const usedIds =
        new Set(
          nextQuestions
            .map(
              question =>
                question
                  .bankQuestionId
            )
            .filter(
              Boolean
            )
            .map(String)
        );

      const usedFamilies =
        new Set(
          nextQuestions
            .map(
              question =>
                question.familyKey
            )
            .filter(
              Boolean
            )
            .map(String)
        );

      for (
        let operationIndex = 0;
        operationIndex <
          operations.length;
        operationIndex += 1
      ) {
        const operation =
          operations[
            operationIndex
          ];

        const index =
          nextQuestions.findIndex(
            question =>
              question.examQuestionId ===
              operation
                .examQuestionId
          );

        if (index < 0) {
          continue;
        }

        const currentQuestion =
          nextQuestions[index];

        if (
          currentQuestion.locked
        ) {
          continue;
        }

        setActionNotice(
          "⏳ تنفيذ التغيير " +
          String(
            operationIndex +
            1
          ) +
          " من " +
          String(
            operations.length
          ) +
          "..."
        );

        if (
          operation.action ===
          "replace"
        ) {
          const result =
            await apiRequest<{
              ok: true;
              question:
                ExamQuestion;
            }>(
              "/api/question-bank-action",

              {
                method:
                  "POST",

                body:
                  JSON.stringify({
                    question:
                      currentQuestion,

                    difficulty:
                      operation
                        .targetDifficulty ||
                      undefined,

                    presentationType:
                      operation
                        .targetType ||
                      undefined,

                    topic:
                      operation
                        .targetTopic ||
                      undefined,

                    usedBankQuestionIds:
                      Array.from(
                        usedIds
                      ),

                    usedFamilyKeys:
                      Array.from(
                        usedFamilies
                      )
                  })
              }
            );

          const replacement =
            buildReplacementWithHistory(
              currentQuestion,
              result.question
            );

          nextQuestions[index] =
            replacement;

          if (
            replacement
              .bankQuestionId
          ) {
            usedIds.add(
              String(
                replacement
                  .bankQuestionId
              )
            );
          }

          if (
            replacement
              .familyKey
          ) {
            usedFamilies.add(
              String(
                replacement
                  .familyKey
              )
            );
          }
        }
        else {
          const result =
            await apiRequest<{
              ok: true;
              question:
                ExamQuestion;
            }>(
              "/api/question-ai-action",

              {
                method:
                  "POST",

                body:
                  JSON.stringify({
                    action:
                      "modify",

                    question:
                      currentQuestion,

                    instruction:
                      operation
                        .instruction ||
                      globalInstruction
                        .trim(),

                    provider:
                      aiProvider
                  })
              }
            );

          nextQuestions[index] =
            buildReplacementWithHistory(
              currentQuestion,
              result.question
            );
        }
      }

      setExam(current => {
        if (!current) {
          return current;
        }

        return {
          ...current,

          updatedAt:
            new Date()
              .toISOString(),

          questions:
            nextQuestions,

          summary:
            rebuildSummary(
              nextQuestions
            )
        };
      });

      setHasUnsavedChanges(
        true
      );

      setGlobalInstruction(
        ""
      );

      setActionNotice(
        "✓ تم تطبيق التعليمات العامة على " +
        operations.length +
        " عملية. الأسئلة المثبتة لم تتغير."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر تطبيق التعليمات العامة."
      );
    }
    finally {
      setGlobalAiBusy(
        false
      );
    }
  }

  function renderAnswer(answer: Record<string, unknown>) {
    return (
      <pre className="answer-box">
        {JSON.stringify(answer, null, 2)}
      </pre>
    );
  }

  // §13 — while a stored session is being validated, show a small existing-style loading state instead of
  // rendering an authenticated (teacher or student) app from stale sessionStorage metadata.
  // P2 — a validated teacher session keeps this screen while the shell's chunk is still on its way (idle until the preload effect
  // above starts it, then loading), so the shell then renders directly: no loading step and no Suspense fallback. A failed preload
  // does not hold it: the gate's lazy path then loads the shell with its one-shot recovery.
  // At most TEACHER_SHELL_WAIT_MS, and only until the first attempt settles: a slow or hung chunk then goes on exactly as without the
  // preload (the gate's lazy path), and a later attempt (after a failure) never brings this screen back over the workspace.
  const teacherShellPending = teacherShellHoldWanted && !teacherShellHoldTimedOut;
  if ((sessionChecking && loggedIn) || teacherShellPending) {
    return (
      <main className="auth" dir="rtl">
        <div className="auth-form-wrap">
          <section className="auth-card login-card" style={{ margin: "auto", textAlign: "center" }}>
            <h1 className="auth-welcome"><bdi dir="ltr">{BRAND_NAME}</bdi></h1>
            <p className="auth-sub subtitle">جارٍ التحقق من الجلسة…</p>
          </section>
        </div>
      </main>
    );
  }

  if (!loggedIn) {
    return (
      <main className="auth" dir="rtl">
        <section className="auth-brand">
          {/* Tadris+ HERO-2 — hero illustration: the platform's MODULES (a report, a book, code, a checked task, the heart of
              «تطوعي+», the cap of «بجروتي+») as soft tiles joined by one path: a column at the far edge and an arc along the top,
              away from the logo's caption and above the kicker at every desktop width (HERO-2.1), under the same glow and rings; it FADES OUT before the lower
              third (mask), so nothing draws across the bottom of the panel; decorative only. Sized by CSS (width 100%, intrinsic
              aspect, clipped by the panel) — deliberately NO preserveAspectRatio: that attribute is the bundle guard's signature for
              lazy learning visuals and must never appear in the initial chunk. UX-R16: the colours come from login-pro.css (the
              purple tokens), never from attributes; the mask's white is luminance, not a colour. */}
          <svg className="auth-net" viewBox="0 0 640 800" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="auth-net-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="1" />
                <stop offset=".5" stopColor="#fff" stopOpacity=".6" />
                <stop offset=".82" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <mask id="auth-net-mask"><rect width="640" height="800" fill="url(#auth-net-fade)" /></mask>
              <radialGradient id="auth-net-glow" className="auth-net-glow"><stop offset="0" stopOpacity=".5" /><stop offset="1" stopOpacity="0" /></radialGradient>
            </defs>
            <circle cx="520" cy="110" r="280" fill="url(#auth-net-glow)" />
            <g mask="url(#auth-net-mask)">
              <g className="auth-net-rings" fill="none" strokeOpacity=".07" strokeWidth="1.25">
                <circle cx="520" cy="110" r="90" /><circle cx="520" cy="110" r="165" /><circle cx="520" cy="110" r="240" />
              </g>
              <g className="auth-net-links" fill="none" strokeOpacity=".38" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 7">
                <path d="M48 276 Q74 230 48 184" />
                <path d="M48 184 Q22 138 48 92" />
                <path d="M48 92 Q100 36 164 60" />
                <path d="M164 60 Q222 110 272 96" />
                <path d="M272 96 Q324 40 380 60" />
              </g>
              <g className="auth-net-halos" fillOpacity=".16">
                <rect x="16" y="244" width="64" height="64" rx="18" /><rect x="16" y="152" width="64" height="64" rx="18" /><rect x="16" y="60" width="64" height="64" rx="18" />
                <rect x="132" y="28" width="64" height="64" rx="18" /><rect x="240" y="64" width="64" height="64" rx="18" /><rect x="348" y="28" width="64" height="64" rx="18" />
              </g>
              <g className="auth-net-glyphs" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M33 292 V280 M43 292 V268 M53 292 V274 M63 292 V260" />
                <path d="M32 173 Q40 169 48 175 Q56 169 64 173 V197 Q56 193 48 199 Q40 193 32 197 Z M48 175 V199" />
                <path d="M38 82 L28 92 L38 102 M58 82 L68 92 L58 102 M52 78 L44 106" />
                <path d="M151 61 L160 70 L177 51" />
                <path d="M272 109 C260 101 255 93 258 86 C261 79 269 79 272 86 C275 79 283 79 286 86 C289 93 284 101 272 109 Z" />
                <path d="M356 54 L380 42 L404 54 L380 66 Z M366 59 V72 Q380 80 394 72 V59" />
              </g>
              <g className="auth-net-nodes"><circle cx="61" cy="230" r="4" /><circle cx="103" cy="56" r="4" /><circle cx="325" cy="59" r="4" /></g>
              <g className="auth-net-hubs"><circle cx="35" cy="138" r="5.5" /><circle cx="220" cy="94" r="5.5" /></g>
            </g>
          </svg>

          <div className="auth-brand-top">
            <span className="auth-logo" aria-hidden="true"><BrandMark size={52} /></span>
            <div className="auth-logo-text">
              <bdi dir="ltr">{BRAND_NAME}</bdi>
              <small>{BRAND_TAGLINE}</small>
            </div>
          </div>

          <div className="auth-hero">
            <p className="auth-kicker">تعليم · تقييم · متابعة — للمعلم والطالب والمدرسة</p>
            <h2>التعليم المتكامل في منصة واحدة</h2>
            <p className="auth-lead">امتحانات وواجبات، كتب ودروس تفاعلية، مختبرات برمجة، مشاريع صفية وتطوّع، ومتابعة تقدّم كل طالب حتى شهادة البجروت.</p>
            <ul className="auth-points" aria-label="ما تقدّمه المنصة">
              <li><IconAssignments size={16} aria-hidden="true" /><span>امتحانات وواجبات بتصحيح فوري</span></li>
              <li><IconBook size={16} aria-hidden="true" /><span>كتب ودروس تفاعلية ومختبرات برمجة</span></li>
              <li><IconProjects size={16} aria-hidden="true" /><span>مشاريع صفية وتقارير تتابع تقدّم كل طالب</span></li>
              <li><IconHeart size={16} aria-hidden="true" /><span>تطوعي+: ساعات التطوع وأماكنه ومشاريعه المجتمعية</span></li>
              <li><IconGraduation size={16} aria-hidden="true" /><span>بجروتي+: متابعة استحقاق شهادة البجروت</span></li>
            </ul>
            <div className="auth-features login-role-note">
              <span className="auth-feature">
                <IconUser size={16} aria-hidden="true" /> معلم
              </span>

              <span className="auth-feature">
                <IconGraduation size={16} aria-hidden="true" /> طالب
              </span>
            </div>
          </div>
        </section>

        <div className="auth-form-wrap">
          <section className="auth-card login-card">
            <AccountTypeSwitch current="platform" />   {/* Tadris+ SIGN-IN-1 — one sign-in screen for every account */}
            <h1 className="auth-welcome"><bdi dir="ltr">{BRAND_NAME}</bdi></h1>
            <p className="auth-sub subtitle">
              منصة التعليم المتكامل للمعلم والطالب
            </p>

            <form className="auth-form" onSubmit={handleLogin}>
              <label className="auth-field">
                <span>كود المستخدم</span>
                <div className="auth-input">
                  <IconUser size={18} />
                  <input
                    type="text"
                    value={userCode}
                    onChange={event => {
                      setUserCode(event.target.value);
                      if (loginFieldErrors.userCode) setLoginFieldErrors(f => ({ ...f, userCode: false }));
                    }}
                    placeholder="أدخل كود المستخدم"
                    autoComplete="username"
                    aria-invalid={loginFieldErrors.userCode && loginError ? true : undefined}
                    aria-describedby={loginFieldErrors.userCode && loginError ? "auth-login-error" : undefined}
                  />
                </div>
              </label>

              <label className="auth-field">
                <span>كلمة المرور</span>
                <div className="auth-input">
                  <IconLock size={18} />
                  <input
                    type="password"
                    value={password}
                    onChange={event => {
                      setPassword(event.target.value);
                      if (loginFieldErrors.password) setLoginFieldErrors(f => ({ ...f, password: false }));
                    }}
                    placeholder="أدخل كلمة المرور"
                    autoComplete="current-password"
                    aria-invalid={loginFieldErrors.password && loginError ? true : undefined}
                    aria-describedby={loginFieldErrors.password && loginError ? "auth-login-error" : undefined}
                  />
                </div>
              </label>

              {loginError && (
                <div id="auth-login-error" className="auth-error error-message" role="alert">
                  <IconWarning size={16} aria-hidden="true" />
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                className="auth-submit primary-button"
                disabled={loginBusy}
              >
                {loginBusy ? "جارٍ الدخول..." : "دخول"}
              </button>
            </form>

            <QrSignInEntry ns="platform" onSignedIn={signInPlatformAndReload} />
            {/* PWA-INSTALL-ALL — every account type can install from here (teachers and the owner had no install control). */}
            <InstallSignInEntry />

            <p className="auth-note login-note">
              نفس شاشة الدخول للمعلم والطالب
            </p>
          </section>
        </div>
      </main>
    );
  }

  // §2 — a stored session exists (loggedIn) and its boot probe finished, but the server could not AUTHORITATIVELY
  // confirm the role (transient 5xx/429/network/malformed 200). We deliberately do NOT enter the app on the stale
  // stored role — that could fire a wrong-role request and destroy a valid session. Instead we hold a calm retry
  // state: the token/session is fully preserved, and "retry" re-probes /api/platform-session until an authoritative
  // role is established (or a real 401 clears it).
  if (!sessionValidated) {
    return (
      <main className="auth" dir="rtl">
        <div className="auth-form-wrap">
          <section className="auth-card login-card" style={{ margin: "auto", textAlign: "center" }}>
            <h1 className="auth-welcome"><bdi dir="ltr">{BRAND_NAME}</bdi></h1>
            <p className="auth-sub subtitle">تعذّر التحقق من الجلسة مؤقتًا. جلستك محفوظة، حاول مرة أخرى.</p>
            <button
              type="button"
              className="auth-submit primary-button"
              onClick={retrySessionValidation}
              disabled={sessionChecking}
            >
              {sessionChecking ? "جارٍ التحقق من الجلسة…" : "إعادة المحاولة"}
            </button>
          </section>
        </div>
      </main>
    );
  }

  if (
    sessionRole ===
    "student"
  ) {
    // Phase 8E-5 — the boundary wraps ONLY the authenticated student portal body (this branch is reached only after
    // the authoritative session validation above); the fallback is a local status line, never an app-level takeover.
    // Tadris+ P4-C — the school of the student's teacher reaches the portal through context (null = nothing shown).
    return (
      <SchoolBadgeContext.Provider value={schoolBadge}>
      <Suspense fallback={<p className="eb-muted" role="status" dir="rtl">جارٍ تحميل بوابة الطالب...</p>}>
        <StudentPortal
          token={token}
          displayName={
            sessionDisplayName
          }
          onLogout={
            handleLogout
          }
        />
      </Suspense>
      </SchoolBadgeContext.Provider>
    );
  }

  return (
    <TeacherAppShell
      nav={{ teacherView, workspaceTab, projectCode, projectList }}
      projectReadyTotal={projectReady.total}
      projectSelfReportedTotal={projectReady.selfTotal}
      messageUnread={messageUnread}
      displayName={resolveTeacherDisplayName(teacherProfile, sessionDisplayName)}
      identity={{ token, profile: teacherProfile, onProfileChange: setTeacherProfile }}
      onNavigate={navigateTeacher}
      onLogout={() => leavePlatformThen(() => { endTeacherServerSession(token); handleLogout(); })}
      access={teacherAccess}
      onRetryAccess={() => setTeacherAccessNonce(n => n + 1)}
      trial={teacherTrial}
      school={schoolBadge}
      bagrut={bagrutEntry}
      bagrutAlerts={bagrutAlerts}
      volunteer={volunteerEntry}
    >
      {confirmDialog}
      <TeacherAccessContext.Provider value={teacherAccess}>{/* Tadris+ P8-B1 — the tools inside each page follow the teacher's access */}
      {marksDistributionUsed && <Suspense fallback={null}><Dialog open={marksDistributionOpen} size="sm" title="توزيع العلامات تلقائيًا" onClose={() => setMarksDistributionOpen(false)} initialFocusRef={marksByDifficultyRef} footer={<><button type="button" className="eb-button" onClick={() => setMarksDistributionOpen(false)}>إلغاء</button><button type="button" className="eb-button" onClick={() => applyMarksDistribution("1")}>توزيع متساوٍ</button><button ref={marksByDifficultyRef} type="button" className="eb-button is-primary" onClick={() => applyMarksDistribution("2")}>حسب الصعوبة</button></>}>
        <p>اختر طريقة توزيع مجموع العلامات على أسئلة الامتحان (<bdi dir="ltr">{exam ? exam.questions.length : 0}</bdi> أسئلة): بالتساوي بين الأسئلة، أو بحسب درجة صعوبة كل سؤال.</p>
      </Dialog></Suspense>}

      {teacherView ===
        "platform" && (
        // Phase 8E-4 — the boundary wraps ONLY the platform body: TeacherAppShell (sidebar, identity, header, logout)
        // stays mounted while the chunk loads; the fallback is a local status line, never a full-app takeover.
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ تحميل منصة المعلم...</p>}>
          <TeacherPlatform
            token={token}
            projects={projectList}
            currentExam={structuredExam ?? exam}
            workspaceTab={workspaceTab}
            onCopyLibraryExamToBuilder={handleCopyLibraryExamToBuilder}
            onNavigate={navigateTeacher}
            onOpenProject={guardedGoToProjects}
            onOpenProjectStudent={guardedOpenProjectStudent}
            onStartEvaluationQueue={guardedStartEvaluationQueue}
            onOpenAssignmentTarget={openAssignmentTarget}
            assignmentDrill={assignmentDrill}
            onAssignmentDrillConsumed={consumeAssignmentDrill}
            onComposeForLesson={openLessonCompose}
            lessonCompose={lessonCompose}
            onLessonComposeConsumed={consumeLessonCompose}
            onSessionExpired={handleLogout}
            onCredentialsPendingChange={reportCredentialsPending}
          />
        </Suspense>
      )}

      {teacherView === "home" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <TeacherHome
            displayName={resolveTeacherDisplayName(teacherProfile, sessionDisplayName)}
            schoolName={sessionSchool ? sessionSchool.name : null}
            access={teacherAccess}
            onNavigate={navigateTeacher}
          />
        </Suspense>
      )}

      {teacherView === "import" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ تحميل الاستيراد...</p>}>
        <ImportQuestionsPanel
          token={token}
          topicsCatalog={topicsCatalog}
          hasOpenDraft={Boolean(exam)}
          currentExamQuestionCount={exam?.questions.length || 0}
          session={importSession}
          onSessionChange={setImportSession}
          onBuildNewExam={handleBuildExamFromImportedQuestions}
          onAppendToExam={handleAppendImportedQuestions}
        />
        </Suspense>
      )}

      {teacherView === "project" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          {projectCode
            ? <ProjectTracker token={token} projectCode={projectCode} onReadyChanged={refreshProjectReady} drillTarget={projectDrill} attentionByClass={projectReady.byClass[projectCode]}
                evaluationQueue={queueView(evaluationQueue)} onEvaluationQueueMove={moveEvaluationQueue} onEvaluationQueueComplete={completeEvaluationQueueItem} onEvaluationFocusExit={exitEvaluationQueue} onEvaluationQueueFinish={finishEvaluationQueue} onEvaluationQueueReturnToTerminal={returnToEvaluationQueueTerminal} />
            : <ProjectHub projects={projectList} status={projectCatalogStatus} readyByProject={projectReady.byProject} selfReportedByProject={projectReady.selfByProject} onRetry={() => setProjectCatalogNonce(n => n + 1)} onOpenProject={goToProjects} />}
        </Suspense>
      )}

      {teacherView === "reports" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <ReportsCenter token={token} onOpenProject={goToProjects} onOpenAssignment={openAssignmentTarget} onSessionExpired={handleLogout} />
        </Suspense>
      )}

      {teacherView === "bank" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <ExamBankPage
            token={token}
            onOpenBuilder={() => setTeacherView("builder")}
            onOpenImport={() => setTeacherView("import")}
            onOpenSavedExam={async item => { await openSavedExam(item); setTeacherView("builder"); }}
            onCopyLibraryExamToBuilder={(snapshot, title) => handleCopyLibraryExamToBuilder(snapshot as { questions?: ExamQuestion[]; title?: string } | null, title)}
          />
        </Suspense>
      )}

      {teacherView === "learning" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <LearningMaterialsPage token={token} />
        </Suspense>
      )}

      {teacherView === "games" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <TeacherGamesPage token={token} openGames={teacherAccess && teacherAccess.status === "ok" ? teacherAccess.games : undefined} />
        </Suspense>
      )}

      {teacherView === "messages" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <TeacherMessagesPage token={token} onUnreadChanged={() => setMessageUnreadNonce(n => n + 1)} />
        </Suspense>
      )}

      {teacherView === "reviews" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <ReviewInboxPage token={token} />
        </Suspense>
      )}

      {teacherView === "bagrut" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <BagrutPage token={token} onSecretsPending={reportCredentialsPending} alerts={bagrutAlerts} onTasksChanged={refreshBagrutAlerts} />
        </Suspense>
      )}

      {teacherView === "volunteer" && (
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
          <VolunteerPage token={token} />
        </Suspense>
      )}

      {teacherView ===
        "builder" && (
      <section className="builder-content">
        <details className="builder-setup-zone" open={!exam}>
          <summary>
            <IconSparkles size={16} />
            <span>إعداد الامتحان — الذكاء الاصطناعي، الامتحانات المحفوظة، القوالب</span>
            <IconChevronDown size={14} className="details-chevron" />
          </summary>
          <div className="builder-setup-body">
        <div className="builder-card prompt-card">
          <div className="builder-heading">
            <span className="ai-badge">AI</span>
            <div>
              <h2>ماذا تريد في الامتحان؟</h2>
              <p>
                اكتب طلبك بحرية لأي موضوع. الذكاء الاصطناعي يحلل المطلوب ويحدد موضوعه:
                طلبات شبكات الاتصال تُبنى من مخزن الأسئلة المصنف، وباقي المواضيع (برمجة، فيزياء،
                كيمياء، رياضيات…) يؤلفها المؤلف الذكي كامتحان منظّم تراجعه قبل الحفظ.
              </p>
            </div>
          </div>

          <textarea
            value={examPrompt}
            onChange={event =>
              setExamPrompt(event.target.value)
            }
            aria-label="وصف الامتحان المطلوب"
            placeholder={"أمثلة:\n• أنشئ امتحان شبكات من 20 سؤالًا، 12 BASIC و8 INFRASTRUCTURE، ركز على IPv4 وDHCP وOSPF، وأضف سؤالين CLI...\n• امتحان برمجة Python للصف العاشر من 10 أسئلة عن الحلقات والمصفوفات، منها 3 أسئلة كتابة كود...\n• امتحان فيزياء عن السقوط الحر والمقذوفات مع محاكاة، علامته 50..."}
          />

          <div className="builder-actions">
            <span className="helper-text">
              التحليل لا يؤلف أسئلة ولا يحفظ شيئًا: سترى أولًا موضوع الطلب ومصدر الأسئلة المقترح، وتختار أنت المتابعة.
            </span>

            <div className="model-and-generate">
              <label className="model-picker">
                <span>&#1575;&#1604;&#1605;&#1608;&#1583;&#1610;&#1604;</span>
                <select
                  value={aiProvider}
                  onChange={event =>
                    setAiProvider(
                      event.target.value as
                        | "glm" | "qwen" | "qwenplus" | "openai"
                    )
                  }
                  disabled={generateBusy}
                >
                  <option value="glm">
                    GLM-5.3-Flash &mdash; &#1575;&#1601;&#1578;&#1585;&#1575;&#1590;&#1610;
                  </option>
                  <option value="qwen">
                    Qwen3.5-Flash
                  </option>
                  <option value="qwenplus">
                    Qwen3.7-Plus
                  </option>
                  <option value="openai">
                    OpenAI GPT-5.6 Luna
                  </option>
                </select>
              </label>

              <button
              className="generate-button"
              onClick={handleAnalyzeRequest}
              disabled={!examPrompt.trim() || analyzeBusy}
            >
              {analyzeBusy
                ? "جارٍ تحليل الطلب..."
                : "تحليل الطلب"}
            </button>
            </div>
          </div>
        </div>

        {plan && examRoute && (
          <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
            <ExamRouteCard
              decision={examRoute}
              prefill={composerPrefill}
              activeRoute={activeRoute}
              onChangeRoute={changeExamRoute}
              onOpenComposer={() => { void openComposerFromRequest(); }}
              busy={analyzeBusy || generateBusy}
            />
          </Suspense>
        )}

        {plan && activeRoute === "bank" && (
          <div id="exam-availability-panel" className="builder-card exam-availability-card">
            <div className="builder-heading">
              <div>
                <h2>الأسئلة المتاحة لهذا الطلب</h2>
                <p>
                  راجع الفلاتر أدناه قبل إنشاء الامتحان. الأسئلة لن تتوسع تلقائيًا خارج المواضيع
                  التي تختارها.
                </p>
              </div>
            </div>

            <div className="availability-summary">
              <span>
                المطلوب: <strong>{plan.requestedQuestionCount}</strong>
              </span>
              <span>
                المعتمد:{" "}
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={manualQuestionCount}
                  onChange={event =>
                    setManualQuestionCount(
                      Math.min(40, Math.max(1, Number(event.target.value) || 1))
                    )
                  }
                />{" "}
                / 40
              </span>
              <span>
                الحد الأقصى: <strong>40</strong>
              </span>
              <span>
                المتوفر حاليًا:{" "}
                <strong>{availabilityBusy ? "…" : availability?.availableCount ?? "—"}</strong>
              </span>
            </div>

            {plan.requestedQuestionCount > 40 && (
              <p className="platform-notice">
                لقد طلبت {plan.requestedQuestionCount} سؤالًا. الحد الأقصى المسموح به هو 40
                سؤالًا، لذلك سيتم اعتماد 40 سؤالًا فقط (أو العدد الذي تحدده أعلاه).
              </p>
            )}

            <div className="availability-filters">
              <fieldset>
                <legend>المواضيع</legend>
                {topicsCatalog.map(topic => (
                  <label key={topic.code} className="availability-checkbox">
                    <input
                      type="checkbox"
                      checked={selectedTopics.includes(topic.code)}
                      onChange={() => toggleTopic(topic.code)}
                    />
                    {topic.name}
                    {" "}
                    <span className="availability-facet-count">
                      (
                      {availability?.topicFacets.find(f => f.topic === topic.code)?.count ?? 0}
                      )
                    </span>
                  </label>
                ))}
              </fieldset>

              <fieldset>
                <legend>الصعوبة</legend>
                {[1, 2, 3, 4, 5].map(level => (
                  <label key={level} className="availability-checkbox">
                    <input
                      type="checkbox"
                      checked={selectedDifficulties.includes(level)}
                      onChange={() => toggleDifficulty(level)}
                    />
                    {difficultyNames[level] || `Level ${level}`}
                  </label>
                ))}
              </fieldset>

              <fieldset>
                <legend>نوع السؤال</legend>
                {(Object.keys(typeNames) as Array<keyof typeof typeNames>).map(type => (
                  <label key={type} className="availability-checkbox">
                    <input
                      type="checkbox"
                      checked={selectedTypes.includes(type)}
                      onChange={() => toggleType(type)}
                    />
                    {typeNames[type]}
                  </label>
                ))}
              </fieldset>
            </div>

            <div className="builder-actions">
              <button onClick={handlePreviewQuestions} disabled={previewBusy}>
                {previewBusy ? "⏳ جارٍ التحميل..." : "معاينة الأسئلة المطابقة"}
              </button>

              <button
                className="generate-button"
                onClick={handleCreateExam}
                disabled={
                  generateBusy ||
                  availabilityBusy ||
                  !availability ||
                  availability.availableCount < manualQuestionCount
                }
              >
                {generateBusy ? "جارٍ إنشاء الامتحان..." : "إنشاء الامتحان"}
              </button>
            </div>

            {topicsCatalog.length > 0 && selectedTopics.length === 0 && (
              <p className="platform-error">
                اختر موضوعًا واحدًا على الأقل لعرض الأسئلة المتاحة وتفعيل زر الإنشاء.
              </p>
            )}

            {selectedTopics.length > 0 &&
              availability &&
              availability.availableCount < manualQuestionCount && (
              <p className="platform-error">
                المتوفر ({availability.availableCount}) أقل من المعتمد ({manualQuestionCount}).
                عدّل الفلاتر أو قلّل عدد الأسئلة المطلوب أعلاه.
              </p>
            )}

            {availability?.preview && (
              <div className="availability-preview-list">
                {availability.preview.map(item => (
                  <article key={item.id} className="availability-preview-item">
                    <QuestionTextBlock text={item.text} question={{ type: item.type }} />
                    <small>
                      {topicsCatalog.find(t => t.code === item.topic)?.name || item.topic}
                      {" · "}
                      {difficultyNames[item.difficulty] || `Level ${item.difficulty}`}
                      {" · "}
                      {typeNames[item.type as keyof typeof typeNames] || item.type}
                    </small>
                  </article>
                ))}
                {!availability.preview.length && (
                  <p className="platform-notice">لا توجد أسئلة مطابقة للفلاتر الحالية.</p>
                )}
              </div>
            )}
          </div>
        )}

        {recoveryAvailable && (
          <div className="recovery-draft-bar">
            <div>
              <strong>
                ↻ توجد مسودة محلية غير محفوظة
              </strong>

              <span>
                يمكنك استعادتها إذا أغلقت الصفحة أو حدث تحديث للمتصفح.
              </span>
            </div>

            <div>
              <button
                className="recovery-restore"
                onClick={
                  restoreRecoveryDraft
                }
              >
                استعادة
              </button>

              <button
                className="recovery-discard"
                onClick={
                  discardRecoveryDraft
                }
              >
                تجاهل
              </button>
            </div>
          </div>
        )}

        {builderLayout === "studio" ? (
          <Suspense fallback={<div className="platform-loading" role="status">جارٍ تحميل امتحاناتي…</div>}>
            <StudioExamsHome
              exams={savedExams}
              loading={savedExamsBusy}
              onRefresh={() => { void loadSavedExams(); }}
              onOpen={item => { void openSavedExam(item); }}
              onDelete={item => { void deleteSavedExam(item); }}
              onCreateBlank={() => { void openNewStructuredExam(); }}
              onCreateFromPreset={() => setHomePresetsOpen(true)}
              onImport={() => setStructuredImportOpen(true)}
              onCompose={() => { void composeNewStructuredExam(); }}
              onContinue={structuredExam && !structuredBuilderOpen ? () => setStructuredBuilderOpen(true) : undefined}
              continueTitle={structuredExam?.title}
              onConvertLegacy={item => { void convertSavedLegacyExam(item); }}
              onClassic={() => changeBuilderLayout("classic")}
            />
            {homePresetsOpen && (
              <HomePresetLibrary open onClose={() => setHomePresetsOpen(false)} service={structuredPresets}
                onCreateExam={next => { setHomePresetsOpen(false); openExamFromPreset(next); return true; }} />
            )}
          </Suspense>
        ) : (<>
        <div className="saved-exams-access">
          <button
            ref={savedExamsToggleRef}
            onClick={
              toggleSavedExams
            }
            disabled={
              savedExamsBusy
            }
          >
            {savedExamsBusy
              ? "⏳ جارٍ تحميل المحفوظة..."
              : savedExamsOpen
                ? "✕ إغلاق الامتحانات المحفوظة"
                : "📚 الامتحانات المحفوظة"}
          </button>

          <button
            onClick={
              toggleTemplates
            }
            disabled={
              templatesBusy
            }
          >
            {templatesBusy
              ? "⏳ جارٍ تحميل القوالب..."
              : templatesOpen
                ? "✕ إغلاق القوالب"
                : "🗂 القوالب"}
          </button>

          <button onClick={() => { void openNewStructuredExam(); }}>
            🧱 امتحان منظّم جديد
          </button>

          <button onClick={() => setStructuredImportOpen(true)}>
            📥 استيراد امتحان منظّم
          </button>

          {structuredExam && !structuredBuilderOpen && (
            <button ref={continueStructuredRef} onClick={() => setStructuredBuilderOpen(true)}>
              🧱 متابعة تحرير الامتحان المنظّم
            </button>
          )}

          {/* The way back to the Exam Studio (and its exams list) from the classic page itself: before, the only one sat inside
              the open builder's tools menu, so a teacher who pressed «الواجهة الكلاسيكية» found no visible return. */}
          <button onClick={() => changeBuilderLayout("studio")}>
            ✨ العودة إلى استوديو الامتحان
          </button>

          <span>
            افتح امتحانًا محفوظًا أو استخدم قالبًا لبناء امتحان جديد من نفس الصفحة.
          </span>
        </div>

        {savedExamsOpen && (
          <section className="saved-exams-panel">
            <div className="saved-exams-heading">
              <div>
                <span className="eyebrow">
                  Azure Storage
                </span>

                <h3>
                  الامتحانات المحفوظة
                </h3>
              </div>

              <button
                onClick={
                  loadSavedExams
                }
                disabled={
                  savedExamsBusy
                }
              >
                ↻ تحديث
              </button>
            </div>

            {savedExamsBusy ? (
              <div className="saved-exams-empty">
                ⏳ جارٍ تحميل الامتحانات...
              </div>
            ) : savedExams.length === 0 ? (
              <div className="saved-exams-empty">
                لا توجد امتحانات محفوظة حتى الآن.
              </div>
            ) : (
              <div className="saved-exams-list">
                {savedExams.map(
                  item => (
                    <article
                      className="saved-exam-item"
                      key={
                        item.blobName
                      }
                    >
                      <div className="saved-exam-main">
                        <strong>
                          {item.title}
                        </strong>

                        <span>
                          {item.questionCount} سؤال
                          {" · "}
                          {item.totalMarks} علامة
                        </span>

                        <small>
                          آخر حفظ:{" "}
                          {item.savedAt
                            ? new Date(
                                item.savedAt
                              ).toLocaleString(
                                "ar"
                              )
                            : "غير معروف"}
                        </small>
                      </div>

                      <div className="saved-exam-actions">
                        <button
                          className="saved-open-button"
                          onClick={() =>
                            openSavedExam(
                              item
                            )
                          }
                        >
                          فتح وتعديل
                        </button>

                        <button
                          className="saved-delete-button"
                          onClick={() =>
                            deleteSavedExam(
                              item
                            )
                          }
                        >
                          حذف
                        </button>
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </section>
        )}

        </>)}

        {templatesOpen && (
          <section className="templates-panel">
            <div className="saved-exams-heading">
              <div>
                <span className="eyebrow">
                  Exam Templates
                </span>

                <h3>
                  القوالب المحفوظة
                </h3>
              </div>

              <button
                onClick={
                  loadTemplates
                }
                disabled={
                  templatesBusy
                }
              >
                ↻ تحديث
              </button>
            </div>

            {templatesBusy ? (
              <div className="saved-exams-empty">
                ⏳ جارٍ تحميل القوالب...
              </div>
            ) : templates.length === 0 ? (
              <div className="saved-exams-empty">
                لا توجد قوالب محفوظة حتى الآن.
              </div>
            ) : (
              <div className="saved-exams-list">
                {templates.map(
                  item => (
                    <article
                      className="saved-exam-item"
                      key={
                        item.blobName
                      }
                    >
                      <div className="saved-exam-main">
                        <strong>
                          {item.title}
                        </strong>

                        <span>
                          {item.totalQuestions} سؤال
                          {" · "}
                          {item.totalMarks} علامة
                        </span>

                        <small>
                          الحفظ:{" "}
                          {item.savedAt
                            ? new Date(
                                item.savedAt
                              ).toLocaleString(
                                "ar"
                              )
                            : "غير معروف"}
                        </small>
                      </div>

                      <div className="saved-exam-actions">
                        <button
                          className="saved-open-button"
                          onClick={() =>
                            applyTemplate(
                              item
                            )
                          }
                        >
                          استخدام القالب
                        </button>

                        <button
                          className="saved-delete-button"
                          onClick={() =>
                            deleteTemplate(
                              item
                            )
                          }
                        >
                          حذف
                        </button>
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </section>
        )}
          </div>
        </details>

        {builderError && (
          <div className="builder-error">
            {builderError}
          </div>
        )}

        {plan && (
          <section className="plan-card">
            <div className="section-title-row">
              <div>
                <span className="eyebrow">فهم الذكاء الاصطناعي</span>
                <h3>{plan.title}</h3>
              </div>
              <span className="status-chip success-chip">
                تم تحليل الطلب
              </span>
            </div>

            <p className="plan-explanation">
              {plan.explanation}
            </p>
            {plan.aiModel && (
              <div className="active-model-line">
                <span className="info-chip model-chip">
                  AI: {
                    plan.aiProvider === "glm"
                      ? "GLM"
                      : plan.aiProvider === "qwen"
                        ? "Qwen 3.5 Flash"
                        : plan.aiProvider === "qwenplus"
                          ? "Qwen 3.7 Plus"
                          : "OpenAI"
                  } - {plan.aiModel}
                </span>
              </div>
            )}

            <div className="stat-grid">
              <div className="stat-box">
                <strong>{plan.totalQuestions}</strong>
                <span>سؤالًا</span>
              </div>
              <div className="stat-box">
                <strong>{plan.totalMarks}</strong>
                <span>علامة</span>
              </div>
              <div className="stat-box">
                <strong>{plan.sectionTargets.BASIC}</strong>
                <span>BASIC</span>
              </div>
              <div className="stat-box">
                <strong>{plan.sectionTargets.INFRASTRUCTURE}</strong>
                <span>INFRASTRUCTURE</span>
              </div>
            </div>

            <div className="chips-row">
              {Object.entries(plan.difficultyTargets).map(
                ([level, count]) => (
                  <span className="info-chip" key={level}>
                    {difficultyNames[Number(level)]}: {count}
                  </span>
                )
              )}

              {plan.topicTargets.map(item => (
                <span
                  className="info-chip topic-chip"
                  key={item.topic}
                >
                  {item.topic}: {item.count}
                </span>
              ))}
            </div>
          </section>
        )}

        {exam && (
          <section
            className={
              "generated-exam preview-" +
              previewMode
            }
            id="generated-exam"
          >
            {previewMode !== "edit" && (
              <div className="preview-mode-bar">
                <div>
                  <strong>
                    {previewMode === "student"
                      ? "👨‍🎓 نسخة الطالب"
                      : "👨‍🏫 نسخة المعلم"}
                  </strong>

                  <span>
                    {previewMode === "student"
                      ? "هذه هي النسخة النظيفة التي يراها الطالب."
                      : "نسخة المعلم مع نموذج الإجابة."}
                  </span>
                </div>

                <div className="preview-mode-actions">
                  <button
                    onClick={exitPreviewMode}
                  >
                    العودة للتحرير
                  </button>

                  <button
                    className="preview-download-button"
                    onClick={
                      downloadExamForAI
                    }
                    disabled={
                      exportBusy
                    }
                  >
                    {exportBusy
                      ? "⏳ جارٍ تجهيز ملف AI..."
                      : "⬇️ تنزيل للـ AI"}
                  </button>
                </div>
              </div>
            )}

            <div className="exam-preview-heading">
              <div>
                <span>
                  معاينة الامتحان
                </span>

                <strong>
                  نسخة العمل الخاصة بالمعلم
                </strong>
              </div>

              <small>
                عدّل الأسئلة من الأدوات أسفل كل سؤال
              </small>
            </div>

            <div className="builder-workspace">
            <aside className="builder-side">
            <div className="exam-toolbar-card">
              <div className="section-title-row">
                <div>
                  <span className="eyebrow">مسودة الامتحان</span>
                  <h2>{exam.title}</h2>
                  <p className="exam-id">{exam.examId}</p>
                </div>

                <div className="exam-total">
                  <strong>{totalCurrentMarks}</strong>
                  <span>/ {exam.totalMarks} علامة</span>
                </div>
              </div>

              <button
                className="convert-structured-btn"
                onClick={() => { void openStructuredFromLegacy(); }}
                title="حوّل هذا الامتحان إلى امتحان منظّم بأقسام دون فقدان الأسئلة"
              >
                🧱 تحويل إلى امتحان منظّم
              </button>

              <div className="stat-grid compact-grid">
                <div className="stat-box">
                  <strong>{exam.questions.length}</strong>
                  <span>الأسئلة</span>
                </div>
                <div className="stat-box">
                  <strong>{exam.summary.sections.BASIC || 0}</strong>
                  <span>BASIC</span>
                </div>
                <div className="stat-box">
                  <strong>
                    {exam.summary.sections.INFRASTRUCTURE || 0}
                  </strong>
                  <span>INFRASTRUCTURE</span>
                </div>
                <div className="stat-box">
                  <strong>{exam.summary.images}</strong>
                  <span>صور</span>
                </div>
              </div>

              {exam.warnings.length > 0 && (
                <div className="warning-panel">
                  <strong>ملاحظات على المطابقة:</strong>
                  <ul>
                    {exam.warnings.map((warning, index) => (
                      <li key={`${warning}-${index}`}>
                        {warning}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="global-ai-box">
                <label>
                  تعليمات للامتحان كاملًا
                  <textarea
                    value={globalInstruction}
                    onChange={event =>
                      setGlobalInstruction(event.target.value)
                    }
                    placeholder="مثال: اجعل الامتحان أسهل قليلًا، ولا تغيّر الأسئلة المقفلة، واستبدل سؤالين DHCP بسؤالين VLAN..."
                  />
                </label>

                <button
                  className="secondary-primary-button"
                  onClick={applyGlobalAiInstruction}
                  disabled={
                    !globalInstruction.trim() ||
                    globalAiBusy
                  }
                >
                  {globalAiBusy
                    ? "⏳ جارٍ تحليل وتنفيذ التغييرات..."
                    : "🤖 تطبيق على الامتحان بالذكاء الاصطناعي"}
                </button>
              </div>
            </div>

            <div className="save-status-line">
              <span
                className={
                  hasUnsavedChanges
                    ? "save-dot unsaved"
                    : "save-dot saved"
                }
              />

              <strong>
                {hasUnsavedChanges
                  ? SAVE_LABELS.dirty
                  : SAVE_LABELS.saved}
              </strong>

              {lastCloudSaveAt && (
                <small>
                  آخر حفظ سحابي:{" "}
                  {new Date(
                    lastCloudSaveAt
                  ).toLocaleString(
                    "ar"
                  )}
                </small>
              )}

              {recoveryAvailable &&
                hasUnsavedChanges && (
                  <small>
                    · توجد نسخة استرجاع محلية
                  </small>
                )}
            </div>

            <details
              className="exam-metadata-card"
            >
              <summary>
                📝 بيانات ورأس الامتحان
              </summary>

              <div className="exam-metadata-grid">
                <label>
                  اسم المدرسة
                  <input
                    value={
                      exam.metadata
                        ?.school ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "school",
                        event.target.value
                      )
                    }
                    placeholder="مثال: المدرسة الثانوية"
                  />
                </label>

                <label>
                  الموضوع
                  <input
                    value={
                      exam.metadata
                        ?.subject ||
                      "شبكات الاتصال"
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "subject",
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  الصف
                  <input
                    value={
                      exam.metadata
                        ?.grade ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "grade",
                        event.target.value
                      )
                    }
                    placeholder="مثال: العاشر"
                  />
                </label>

                <label>
                  الشعبة
                  <input
                    value={
                      exam.metadata
                        ?.className ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "className",
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  اسم المعلم
                  <input
                    value={
                      exam.metadata
                        ?.teacherName ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "teacherName",
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  التاريخ
                  <input
                    type="date"
                    value={
                      exam.metadata
                        ?.date ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "date",
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  مدة الامتحان
                  <input
                    value={
                      exam.metadata
                        ?.duration ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "duration",
                        event.target.value
                      )
                    }
                    placeholder="مثال: 90 دقيقة"
                  />
                </label>

                <label>
                  الفصل الدراسي
                  <input
                    value={
                      exam.metadata
                        ?.semester ||
                      ""
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "semester",
                        event.target.value
                      )
                    }
                  />
                </label>

                <label className="metadata-full">
                  تعليمات عامة للطلاب
                  <div className="sb-template-controls">
                    <select
                      className="sb-input sb-input-sm"
                      value=""
                      aria-label="قوالب التعليمات العامة"
                      onChange={async event => {
                        // Roadmap #17 — general instruction template = plain TEXT starting point. Sets only
                        // metadata.generalInstructions; never affects grading rules. Confirms before replace.
                        const t = findGeneralInstructionTemplate(event.target.value);
                        event.target.value = "";
                        if (!t) return;
                        if (
                          (exam.metadata?.generalInstructions || "").trim() &&
                          !(await confirm({ title: "استبدال التعليمات العامة", message: "سيستبدل هذا القالب نص التعليمات العامة الحالي. هل تريد المتابعة؟", confirmLabel: "استبدال التعليمات", cancelLabel: "إبقاء التعليمات", initialFocus: "cancel" }))
                        )
                          return;
                        updateExamMetadata("generalInstructions", t.text);
                      }}
                    >
                      <option value="">قوالب التعليمات العامة…</option>
                      {GENERAL_INSTRUCTION_TEMPLATES.map(t => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    value={
                      exam.metadata
                        ?.generalInstructions ||
                      defaultExamMetadata()
                        .generalInstructions
                    }
                    onChange={event =>
                      updateExamMetadata(
                        "generalInstructions",
                        event.target.value
                      )
                    }
                  />
                </label>
              </div>
            </details>

            <nav className="question-jump-bar builder-navigator">
              <div className="builder-navigator-head">
                <strong>
                  الانتقال إلى سؤال
                </strong>
                <span className="builder-navigator-count">
                  {exam.questions.length}
                </span>
              </div>

              <div className="builder-navigator-grid">
                {exam.questions.map(
                  (
                    question,
                    index
                  ) => (
                    <button
                      className="builder-navigator-item"
                      key={
                        "jump-" +
                        question.examQuestionId
                      }
                      onClick={() =>
                        scrollToQuestion(
                          question
                            .examQuestionId
                        )
                      }
                      title={
                        "السؤال " +
                        String(
                          index + 1
                        ) +
                        (
                          question.locked
                            ? " · مثبت"
                            : ""
                        )
                      }
                    >
                      <span className="builder-navigator-number">
                        {index + 1}
                      </span>

                      <span className="builder-navigator-meta">
                        <span className="builder-navigator-difficulty">
                          {difficultyNames[question.difficulty] || question.difficulty}
                        </span>
                        <span className="builder-navigator-marks">
                          {question.marks}
                        </span>
                      </span>

                      <span className="builder-navigator-badges">
                        {question.locked && (
                          <IconLock size={11} />
                        )}

                        {question.image
                          ?.exists && (
                          <IconImage size={11} />
                        )}

                        {question.origin ===
                          "ai-generated" && (
                          <IconSparkles size={11} />
                        )}
                      </span>
                    </button>
                  )
                )}
              </div>
            </nav>
            </aside>

            <div className="builder-main">
            <div className="questions-list">
              {exam.questions.map((question, index) => {
                const answerShown =
                  answerVisibility[question.examQuestionId] === true;

                return (
                  <article
                    id={"question-" + question.examQuestionId}
                    className={`question-card difficulty-${question.difficulty} ${
                      question.locked ? "question-locked" : ""
                    }`}
                    key={question.examQuestionId}
                  >
                  <div className="question-header">
                    <div className="question-top-row">
                      <div className="question-number">
                        السؤال {index + 1}
                      </div>

                      <div className="question-top-actions">
                        <div className="question-order-actions">
                          <button
                            title="نقل للأعلى"
                            aria-label="نقل للأعلى"
                            onClick={() =>
                              moveQuestion(
                                index,
                                -1
                              )
                            }
                            disabled={
                              index === 0
                            }
                          >
                            ↑
                          </button>

                          <button
                            title="نقل للأسفل"
                            aria-label="نقل للأسفل"
                            onClick={() =>
                              moveQuestion(
                                index,
                                1
                              )
                            }
                            disabled={
                              index ===
                              exam.questions.length -
                                1
                            }
                          >
                            ↓
                          </button>

                          <button
                            title="نسخ السؤال"
                            aria-label="نسخ السؤال"
                            onClick={() =>
                              duplicateQuestion(
                                question,
                                index
                              )
                            }
                          >
                            ⧉
                          </button>

                          <button
                            className="question-delete-mini"
                            title="حذف السؤال"
                            aria-label="حذف السؤال"
                            onClick={() =>
                              deleteExamQuestion(
                                question,
                                index
                              )
                            }
                          >
                            🗑
                          </button>
                        </div>

                        <label className="marks-field">
                          العلامة
                          <input
                            type="number"
                            min="0"
                            value={question.marks}
                            onChange={event =>
                              changeMarks(
                                question,
                                Number(event.target.value)
                              )
                            }
                          />
                        </label>

                        <button
                          className={`lock-button ${
                            question.locked ? "active" : ""
                          }`}
                          onClick={() => toggleLock(question)}
                        >
                          {question.locked
                            ? "🔒 مثبت"
                            : "🔓 تثبيت"}
                        </button>
                      </div>
                    </div>
                    <div className="question-header-badges">
                      <span className="question-type-badge">
                        {typeNames[question.presentationType]}
                      </span>
                      <span className="question-difficulty-badge">
                        {difficultyNames[question.difficulty] || question.difficulty}
                      </span>
                    </div>
                  </div>

                    <div className="question-meta">
                      <span>{question.section}</span>
                      <span>{question.topic}</span>
                      <span>
                        {difficultyNames[question.difficulty] ||
                          `Level ${question.difficulty}`}
                      </span>
                      <span>{typeNames[question.presentationType]}</span>
                      <span>
                        {question.origin === "bank"
                          ? `المصدر: ${question.sourceId}`
                          : "✨ سؤال خارجي"}
                      </span>
                    </div>

                    <div className="question-content">
                    <div className="question-text-panel">
                      <div className="question-text">
                        <QuestionTextBlock text={question.text} stored={question} />
                      </div>
                    </div>

                    {extractIpRanges(
                      question.text
                    ).length >= 2 && (
                      <div className="structured-data-block">
                        <div className="structured-data-title">
                          المعطيات مرتبة
                        </div>

                        <div className="exam-table-wrap">
                          <table className="exam-data-table">
                            <thead>
                              <tr>
                                <th>
                                  الخيار
                                </th>

                                <th>
                                  بداية النطاق
                                </th>

                                <th>
                                  نهاية النطاق
                                </th>

                                <th>
                                  إجابة الطالب
                                </th>
                              </tr>
                            </thead>

                            <tbody>
                              {extractIpRanges(
                                question.text
                              ).map(
                                (
                                  row,
                                  rowIndex
                                ) => (
                                  <tr
                                    key={
                                      question.examQuestionId +
                                      "-range-" +
                                      rowIndex
                                    }
                                  >
                                    <td className="choice-letter">
                                      {
                                        [
                                          "أ",
                                          "ب",
                                          "ج",
                                          "د",
                                          "هـ",
                                          "و"
                                        ][
                                          rowIndex
                                        ] ||
                                        rowIndex +
                                          1
                                      }
                                    </td>

                                    <td dir="ltr">
                                      {row.start}
                                    </td>

                                    <td dir="ltr">
                                      {row.end}
                                    </td>

                                    <td className="student-answer-cell">
                                      <span className="answer-square" />
                                    </td>
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {getWordBank(
                      question
                    ).length > 0 && (
                      <div className="word-bank-box">
                        <div className="word-bank-title">
                          مخزن الكلمات
                        </div>

                        <div className="word-bank-items">
                          {getWordBank(
                            question
                          ).map(
                            (
                              word,
                              wordIndex
                            ) => (
                              <span
                                key={
                                  question.examQuestionId +
                                  "-word-" +
                                  wordIndex
                                }
                              >
                                {word}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    {question.options.length > 0 && (
                      <ol className="question-options">
                        {question.options.map((option, optionIndex) => (
                          <li key={`${question.examQuestionId}-o-${optionIndex}`}>
                            {option.text || option.value || ""}
                          </li>
                        ))}
                      </ol>
                    )}

                    {question.fields.length > 0 && (
                      <div className="question-fields-preview">
                        {question.fields.map((field, fieldIndex) => (
                          <div
                            className="field-preview"
                            key={`${question.examQuestionId}-f-${fieldIndex}`}
                          >
                            <span>
                              {field.label || `حقل ${fieldIndex + 1}`}
                            </span>
                            <div className="blank-line" />
                          </div>
                        ))}
                      </div>
                    )}

                    <div
                      className={`question-image-slot ${
                        question.image.exists && question.image.visible
                          ? "image-visible"
                          : ""
                      }`}
                    >
                      {question.image.exists && question.image.visible ? (
                        <>
                          {question.image.assets.map((asset, assetIndex) => (
                            <img
                              key={`${question.examQuestionId}-img-${assetIndex}`}
                              src={asset.dataUrl}
                              alt={`صورة توضيحية للسؤال ${index + 1}`}
                            />
                          ))}

                          <div className="image-controls">
                            <button onClick={() => toggleImage(question)}>
                              إخفاء الصورة
                            </button>
                            <input
                              id={`question-image-upload-${question.examQuestionId}`}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              hidden
                              onChange={event => {
                                const file =
                                  event.currentTarget.files?.[0];

                                if (file) {
                                  void uploadQuestionImage(
                                    question,
                                    file
                                  );
                                }

                                event.currentTarget.value = "";
                              }}
                              disabled={
                                question.locked ||
                                Boolean(
                                  imageBusy[
                                    question.examQuestionId
                                  ]
                                )
                              }
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const input =
                                  document.getElementById(
                                    `question-image-upload-${question.examQuestionId}`
                                  ) as HTMLInputElement | null;

                                input?.click();
                              }}
                              disabled={
                                question.locked ||
                                Boolean(
                                  imageBusy[
                                    question.examQuestionId
                                  ]
                                )
                              }
                            >
                              ⬆ رفع صورة
                            </button>
                            <button
                              className={
                                imageBusy[
                                  question.examQuestionId
                                ]
                                  ? "image-generate-button is-loading"
                                  : "image-generate-button"
                              }
                              onClick={() =>
                                generateQuestionImage(
                                  question
                                )
                              }
                              disabled={
                                question.locked ||
                                Boolean(
                                  imageBusy[
                                    question.examQuestionId
                                  ]
                                )
                              }
                            >
                              {imageBusy[
                                question.examQuestionId
                              ]
                                ? "جاري إنشاء الصورة..."
                                : "إعادة بناء الصورة"}
                            </button>
                            <button onClick={() =>
                              deleteQuestionImage(
                                question
                              )
                            }
                            disabled={
                              question.locked
                            }>
                              حذف الصورة
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="hidden-image-placeholder">
                          <span>🖼</span>
                          <strong>صورة السؤال مخفية / غير موجودة</strong>
                          <p>
                            يمكن للذكاء الاصطناعي إنشاء صورة توضيحية ملائمة لهذا السؤال.
                          </p>

                          {imageNotice[
                            question.examQuestionId
                          ] && (
                            <div
                              className={
                                imageBusy[
                                  question.examQuestionId
                                ]
                                  ? "image-status-line is-working"
                                  : "image-status-line"
                              }
                            >
                              {imageBusy[
                                question.examQuestionId
                              ] && (
                                <span className="mini-spinner" />
                              )}

                              <span>
                                {
                                  imageNotice[
                                    question.examQuestionId
                                  ]
                                }
                              </span>
                            </div>
                          )}
                          <div className="image-controls">
                            {question.image.exists && (
                              <button onClick={() => toggleImage(question)}>
                                إظهار الصورة
                              </button>
                            )}
                            <input
                              id={`question-image-upload-${question.examQuestionId}`}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              hidden
                              onChange={event => {
                                const file =
                                  event.currentTarget.files?.[0];

                                if (file) {
                                  void uploadQuestionImage(
                                    question,
                                    file
                                  );
                                }

                                event.currentTarget.value = "";
                              }}
                              disabled={
                                question.locked ||
                                Boolean(
                                  imageBusy[
                                    question.examQuestionId
                                  ]
                                )
                              }
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const input =
                                  document.getElementById(
                                    `question-image-upload-${question.examQuestionId}`
                                  ) as HTMLInputElement | null;

                                input?.click();
                              }}
                              disabled={
                                question.locked ||
                                Boolean(
                                  imageBusy[
                                    question.examQuestionId
                                  ]
                                )
                              }
                            >
                              ⬆ رفع صورة
                            </button>
                            <button
                              className={
                                imageBusy[
                                  question.examQuestionId
                                ]
                                  ? "image-generate-button is-loading"
                                  : "image-generate-button"
                              }
                              onClick={() =>
                                generateQuestionImage(
                                  question
                                )
                              }
                              disabled={
                                question.locked ||
                                Boolean(
                                  imageBusy[
                                    question.examQuestionId
                                  ]
                                )
                              }
                            >
                              {imageBusy[
                                question.examQuestionId
                              ]
                                ? "جاري إنشاء الصورة..."
                                : "إنشاء صورة بالذكاء الاصطناعي"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    </div>

                    <details className="question-advanced-tools">
                      <summary>
                        <IconChevronDown size={14} className="details-chevron" />
                        <span>أدوات متقدمة</span>
                      </summary>
                      <div className="question-advanced-body">
                    <div className="question-action-bar">
                      <button onClick={() =>
                          runBankQuestionAction(
                            question
                          )
                        }
                        disabled={
                          question.locked ||
                          Boolean(
                            questionBusy[
                              question.examQuestionId
                            ]
                          )
                        }>
                        🔄 تغيير السؤال
                      </button>

                      <label className="select-action">
                        🎚 الصعوبة
                        <select
                          value={question.difficulty}
                          onChange={event =>
                            runBankQuestionAction(
                              question,
                              {
                                difficulty:
                                  Number(
                                    event.target.value
                                  )
                              }
                            )
                          }
                          disabled={
                            question.locked ||
                            Boolean(
                              questionBusy[
                                question.examQuestionId
                              ]
                            )
                          }
                        >
                          <option value={1}>Easy</option>
                          <option value={2}>Easy-Medium</option>
                          <option value={3}>Medium</option>
                          <option value={4}>Harder</option>
                          <option value={5}>Advanced</option>
                        </select>
                      </label>

                      <label className="select-action">
                        🧩 النوع
                        <select
                          value={question.presentationType}
                          onChange={event =>
                            convertQuestionType(
                              question,
                              event.target.value as
                                ExamQuestion["presentationType"]
                            )
                          }
                          disabled={
                            question.locked ||
                            Boolean(
                              questionBusy[
                                question.examQuestionId
                              ]
                            )
                          }
                        >
                          <option value="multipleChoice">أمريكي</option>
                          <option value="fillBlank">أكمل الناقص</option>
                          <option value="wordBank">مخزن كلمات</option>
                          <option value="open">مفتوح</option>
                          <option value="matching">طابق</option>
                          <option value="ordering">رتّب</option>
                        </select>
                      </label>

                      <button onClick={() =>
                          runAiQuestionAction(
                            question,
                            "external"
                          )
                        }
                        disabled={
                          question.locked ||
                          Boolean(
                            questionBusy[
                              question.examQuestionId
                            ]
                          )
                        }>
                        ✨ بناء سؤال خارجي
                      </button>

                      <button
                        onClick={() =>
                          generateQuestionImage(
                            question
                          )
                        }
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      >
                        {imageBusy[
                          question.examQuestionId
                        ]
                          ? "⏳ جاري إنشاء الصورة..."
                          : "🖼 إنشاء / تغيير صورة"}
                      </button>
                    </div>

                    <div className="per-question-ai">
                      <label>
                        ✍ تعليمات خاصة لهذا السؤال
                        <textarea
                          value={question.aiInstruction}
                          onChange={event =>
                            changeAiInstruction(
                              question,
                              event.target.value
                            )
                          }
                          placeholder="مثال: اجعل السؤال أسهل، غيّر الأرقام وحافظ على الفكرة، حوّله إلى سيناريو عملي، أو أنشئ له رسمة توضيحية..."
                        />
                      </label>

                      <button
                        className="secondary-primary-button"
                        onClick={() =>
                          runAiQuestionAction(
                            question,
                            "modify"
                          )
                        }
                        disabled={
                          !question.aiInstruction.trim() ||
                          question.locked ||
                          Boolean(
                            questionBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      >
                        🤖 تطبيق التعديل
                      </button>
                    </div>

                    <details className="teacher-note-panel">
                      <summary>ملاحظة خاصة للمعلم</summary>
                      <textarea
                        value={question.teacherNote}
                        onChange={event =>
                          changeTeacherNote(
                            question,
                            event.target.value
                          )
                        }
                        placeholder="هذه الملاحظة لا تظهر في نسخة الطالب."
                      />
                    </details>

                    <div className="question-footer-actions">
                      <button
                        onClick={() =>
                          setAnswerVisibility(current => ({
                            ...current,
                            [question.examQuestionId]: !answerShown
                          }))
                        }
                      >
                        👁 {answerShown ? "إخفاء الإجابة" : "نموذج الإجابة"}
                      </button>
                      <button onClick={() =>
                          undoQuestion(
                            question
                          )
                        }
                        disabled={
                          getHistory(
                            question
                          ).length === 0
                        }>↩ تراجع</button>
                      <button onClick={() =>
                          redoQuestion(
                            question
                          )
                        }
                        disabled={
                          getRedoStack(
                            question
                          ).length === 0
                        }>↪ إعادة</button>
                      <button onClick={() =>
                          restoreOriginalQuestion(
                            question
                          )
                        }
                        disabled={
                          getHistory(
                            question
                          ).length === 0
                        }>↩ الرجوع للأصل</button>
                    </div>

                    {answerShown && renderAnswer(question.answer)}
                      </div>
                    </details>
                  </article>
                );
              })}
            </div>

            {qualityReport !== null && (
              <div
                className={
                  qualityReport.length === 0
                    ? "quality-report quality-good"
                    : "quality-report quality-warning"
                }
              >
                <div className="quality-report-heading">
                  <strong>
                    {qualityReport.length === 0
                      ? "✓ الامتحان جاهز"
                      : "⚠ تقرير فحص الجودة"}
                  </strong>

                  <button
                    onClick={() =>
                      setQualityReport(null)
                    }
                  >
                    ×
                  </button>
                </div>

                {qualityReport.length === 0 ? (
                  <p>
                    لم يتم العثور على مشاكل أساسية في الامتحان.
                  </p>
                ) : (
                  <>
                    <ul>
                      {qualityReport.map(issue => (
                        <li key={issue.id}>
                          {issue.message}
                        </li>
                      ))}
                    </ul>

                    {qualityReport.some(issue => issue.autoFixable) && (
                      <div className="quality-autofix-actions">
                        <button onClick={runAutoFix} disabled={autoFixBusy}>
                          {autoFixBusy
                            ? (autoFixProgress
                              ? "⏳ جارٍ إصلاح الامتحان... السؤال " + autoFixProgress.current + " من " + autoFixProgress.total
                              : "⏳ جارٍ إصلاح الامتحان...")
                            : "✨ تصحيح جميع الأخطاء"}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {preAutoFixSnapshot && !autoFixBusy && (
                  <div className="quality-autofix-actions">
                    <button onClick={undoAutoFix}>↩ التراجع عن الإصلاح التلقائي</button>
                  </div>
                )}
              </div>
            )}

            {actionNotice && (
              <div className="bottom-action-notice">
                {actionNotice}
              </div>
            )}

            {/* previewMode==="edit" gate is the ONLY thing hiding this section during the
                نسخة الطالب/نسخة المعلم overlay - App.css's .preview-student/.preview-teacher
                hide-list does NOT include .theme-picker-card, so do not remove this guard. */}
            {previewMode === "edit" && exam && (
              <section className="theme-picker-card">
                <div className="section-title-row">
                  <strong>🎨 اختر تنسيق الامتحان</strong>
                </div>
                <div className="theme-picker-grid">
                  {EXAM_THEMES.map(themeOption => {
                    const active = normalizeExamTheme(exam.presentationTheme) === themeOption;
                    return (
                      <button
                        type="button"
                        key={themeOption}
                        className={"theme-card" + (active ? " selected" : "")}
                        onClick={() => setExamTheme(themeOption)}
                      >
                        <ThemeMiniPreview theme={themeOption} />
                        <strong>{THEME_LABELS[themeOption].name}</strong>
                        <span>{THEME_LABELS[themeOption].description}</span>
                        {active && <em className="theme-card-check">✓ تم الاختيار</em>}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="theme-preview-open-btn"
                  onClick={() => setThemePreviewOpen(true)}
                >
                  👁 معاينة هذا التنسيق
                </button>
              </section>
            )}

            {themePreviewOpen && previewMode === "edit" && exam &&
              createPortal(
                <Suspense fallback={null}><ExamPreview exam={exam} onClose={() => setThemePreviewOpen(false)} /></Suspense>,
                document.body
              )}

            <div className="bottom-actions-card">
              <button
                onClick={() =>
                  saveExamArtifact(
                    "exam"
                  )
                }
                disabled={
                  saveBusy !== null
                }
              >
                {saveBusy === "exam"
                  ? SAVE_LABELS.saving
                  : SAVE_LABELS.saveExam}
              </button>

              <button
                onClick={
                  saveExamAsCopy
                }
                disabled={
                  saveBusy !== null
                }
              >
                💾 حفظ نسخة جديدة
              </button>

              <button
                onClick={() =>
                  saveExamArtifact(
                    "template"
                  )
                }
                disabled={
                  saveBusy !== null
                }
              >
                {saveBusy === "template"
                  ? "⏳ جارٍ حفظ القالب..."
                  : "📋 حفظ كقالب"}
              </button>

              <button
                onClick={
                  runQualityCheck
                }
              >
                ✅ فحص جودة الامتحان
              </button>

              <button
                onClick={
                  autoDistributeMarks
                }
              >
                ⚖️ توزيع العلامات
              </button>

              <button
                onClick={
                  showStudentCopy
                }
              >
                👨‍🎓 نسخة الطالب
              </button>

              <button
                onClick={
                  showTeacherCopy
                }
              >
                👨‍🏫 نسخة المعلم
              </button>

              <button
                className="export-ai-button"
                onClick={
                  downloadExamForAI
                }
                disabled={
                  exportBusy
                }
              >
                {exportBusy
                  ? "⏳ جارٍ تجهيز الملف..."
                  : "⬇️ تنزيل ملف للـ AI"}
              </button>
            </div>
            </div>
            </div>
          </section>
        )}
      </section>
      )}

      {structuredImportOpen && (
        <Suspense fallback={<div className="platform-loading">⏳ جارٍ فتح أداة الاستيراد…</div>}>
          <SmartStructuredExamImportWizard
            token={token}
            onClose={() => setStructuredImportOpen(false)}
            onOpenInBuilder={openImportedStructuredExam}
          />
        </Suspense>
      )}

      {structuredBuilderOpen && structuredExam && (
        // Phase 21E.2 (B) — the builder overlay is a modal dialog named by the builder's toolbar heading (BUILDER_TITLE_ID in
        // StructuredExamBuilder.tsx); the builder makes it modal (focus in / back, Tab wrap, Escape through the unsaved guard).
        <div className="structured-builder-overlay" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="sb-builder-title" tabIndex={-1}>
          <Suspense fallback={<div className="platform-loading">⏳ جارٍ تحميل مبنى الامتحان…</div>}>
            <StructuredExamBuilder
              exam={structuredExam}
              onChange={updateStructuredExam}
              onTypingEnd={structuredHistory.endTyping}
              layout={builderLayout}
              onLayoutChange={changeBuilderLayout}
              startTool={builderStartTool}
              onStartToolConsumed={() => setBuilderStartTool(null)}
              onOpenAssignments={() => { setStructuredBuilderOpen(false); goToWorkspace("assignments"); }}
              onSave={saveStructuredExam}
              onExit={() => { setStructuredBuilderOpen(false); }}
              saving={structuredSaving}
              notice={structuredNotice}
              error={structuredError}
              requestQuestionImage={requestStructuredQuestionImage}
              onUndo={structuredHistory.undo}
              onRedo={structuredHistory.redo}
              canUndo={structuredHistory.canUndo}
              canRedo={structuredHistory.canRedo}
              saveState={examSaveState(structuredHistory.history, structuredSaving || studio.autosaving)}
              onIdleSave={builderLayout === "studio" ? studio.autosaveDraft : undefined}
              recoveryScope={teacherProfile?.teacherId || undefined}
              onRecover={structuredHistory.recover}
              bankPicker={structuredBankPicker}
              governance={structuredGovernance}
              presets={structuredPresets}
              onOpenExamFromPreset={openExamFromPreset}
              simulations={structuredSimulations}
              meshAssets={structuredMeshAssets}
              aiAuthor={structuredAiAuthor}
              returnFocusTo={() => continueStructuredRef.current ?? savedExamsToggleRef.current}
            />
          </Suspense>
          {structuredConflict && (
            <Suspense fallback={null}>
              <SaveConflictDialog conflict={structuredConflict} busy={structuredSaving} onClose={studio.dismissConflict}
                onReloadServer={() => { void studio.reloadFromServer(); }} onSaveAsCopy={studio.saveAsCopy} onReplaceServer={studio.replaceServer} />
            </Suspense>
          )}
        </div>
      )}
      </TeacherAccessContext.Provider>
    </TeacherAppShell>
  );
}

export default App;



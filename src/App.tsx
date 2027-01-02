import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { ONCE_SHOWN_LEAVE } from "./bagrutScreens/onceShown";
import { lazyWithRetry } from "./lazyWithRetry";
// 21E.1 — App.tsx is in the initial bundle: its dialogs (the marks-distribution choice and the shared confirmation through
// useDeferredConfirm) load on first use, so the dialog layer never ships at startup (bundle guard).
const Dialog = lazy(lazyWithRetry(() => import("./ui/Dialog"), "teacher-marks-distribution-dialog"));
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
import { isStructuredExam } from "./examShape";   // P2 — not ./examTypes: that module carries the question type catalog
import type { StructuredExam, BuilderImageAsset } from "./examTypes";
import { useAutoRefresh } from "./ui/useAutoRefresh";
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
import { useBagrutAlerts, useBagrutEntry } from "./bagrutScreens/bagrutEntry";
import { useVolunteerEntry } from "./volunteerScreens/volunteerEntry";
import { TeacherAccessContext } from "./shell/teacherAccessContext";   // Tadris+ P8-B1
import { type TeacherNavId } from "./shell/teacherNav";
import { NO_PROJECT_ATTENTION, projectAttentionOf, type ProjectAttention, type ProjectsSummaryResponse } from "./projects/projectAttention";
import { queueItemKey, queueNeighbour, queueView, type ProjectDrillTarget, type ProjectEvaluationQueue, type ProjectEvaluationQueueItem, type ProjectStudentRef } from "./projects/drillTarget";
import type { AssignmentDrill, AssignmentDrillTarget } from "./assignments/drillTarget";
import type { ExamCompose } from "./assignments/examCompose";
import type { LessonCompose, LessonComposeTarget } from "./tutoring/lessonCompose";
import { rebuildSummary } from "./flatExam/flatExamModel";
import { buildDraftFromImportedQuestions, buildExamCopy } from "./flatExam/examEdits";
export { buildExamCopy };
import { preloadBuilderPage } from "./flatExam/builderPagePreload";
import TeacherBuilderPageGate from "./flatExam/TeacherBuilderPageGate";   // H2-5
import { useExamRequest } from "./flatExam/useExamRequest";
export type { TopicOption } from "./flatExam/useExamRequest";
import { useExamTemplates } from "./flatExam/useExamTemplates";
import { useSavedExams } from "./flatExam/useSavedExams";
import { useLegacyExamEditor } from "./flatExam/useLegacyExamEditor";   // H2-3
import { buildQualityIssues, type QualityIssue, type QualityIssueCode } from "./examDraftQualityChecks";
export { buildQualityIssues, type QualityIssue, type QualityIssueCode };
import type { ExamTheme } from "./examTheme";
import type { ComposerPrefill } from "./examRequestRouting";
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
import { resolveTeacherDisplayName } from "./teacher/teacherProfile";
import { useTeacherSession } from "./session/useTeacherSession";   // H2-2
import "./login-pro.css";
import { isLearningLocation } from "./learning/learningRoute";
import { isBagrutLocation } from "./bagrutScreens/bagrutRoute";   // BGR26 — a «بجروتي+» link (#/bagrut/…) opens the module
import { endTeacherServerSession } from "./teacher/teacherServerLogout";
import { LoginPage, SessionCheckPage } from "./signin/LoginPage";   // H2-5
import StudentEntry from "./session/StudentEntry";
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


// Sign-out hotfix — App keeps everything a session opened, listed or typed in its own state. Ending the session replaces that whole
// instance (a new key), so nothing of it can reach whoever signs in next on the same tab, whatever state is added later; an answer still on
// its way belongs to the replaced instance and changes nothing.
function App() {
  const [session, setSession] = useState(0);
  return <SessionApp key={session} resumeStored={session === 0} onSessionEnded={() => setSession(n => n + 1)} />;
}

/** `resumeStored`: only the page's first session may continue a stored one; after a sign-out the next starts signed out, whatever the storage holds. */
function SessionApp({ resumeStored, onSessionEnded }: { resumeStored: boolean; onSessionEnded: () => void }) {
  const {
    token, loggedIn, sessionRole, sessionDisplayName, sessionChecking, sessionValidated, retrySessionValidation, teacherSessionReady, teacherShellPending,
    teacherAccess, retryTeacherAccess, teacherTrial, sessionSchool, schoolBadge, teacherProfile, setTeacherProfile, recoveryTeacherId,
    signInForm,
    apiRequest, handleLogin, handleLogout
  } = useTeacherSession({
    resumeStored, onSessionEnded,
    // Phase L.2 — a Learning Materials link that brought the teacher to the sign-in page is honoured after it; otherwise every
    // teacher lands on the welcome page (TeacherHome), which offers only the destinations their access opens.
    onSignedIn: () => setTeacherView(isLearningLocation() ? "learning" : isBagrutLocation() ? "bagrut" : "home")
  });
  // 21E.1 — every confirmation goes through the shared accessible ConfirmDialog (never window.confirm / window.prompt);
  // the marks-distribution choice («متساوٍ» / «حسب الصعوبة») is a small Dialog instead of the former window.prompt("1" | "2").
  const { confirm, confirmDialog } = useDeferredConfirm();
  const marksByDifficultyRef = useRef<HTMLButtonElement>(null);                  // focus starts on «حسب الصعوبة» (the former prompt default «2»)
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

  // ES8 — the finalized exam handed to the assignments wizard (the same discipline).
  const [examCompose, setExamCompose] = useState<ExamCompose | null>(null);
  const examComposeSeq = useRef(0);
  const consumeExamCompose = (seq: number) => setExamCompose(d => (d && d.seq === seq ? null : d));

  function goToWorkspace(tab: "dashboard" | "students" | "assignments" | "audit") {
    setTeacherView("platform");
    setWorkspaceTab(tab);
    setAssignmentDrill(null);
    setLessonCompose(null);
    setExamCompose(null);
    if (tab === "assignments") studio.assignmentsVisited();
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
    setExamCompose(null);                                                       // ES8: nor the exam from the Studio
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
  // 21E.1 slice 2 — once a teacher session is validated, warm the confirmation dialog on idle (no initial-bundle growth; a failed
  // prefetch is silent and never reloads — see prefetchConfirmDialog).
  useEffect(() => { if (!teacherSessionReady) return; return whenIdle(prefetchConfirmDialog); }, [teacherSessionReady]);
  // H2-5 — the builder page normally came with the shell; if it did not, it is asked for again now and on every move between pages, so it is
  // there before it is opened. A no-op once it is loaded; a failure is silent and never reloads.
  useEffect(() => { if (teacherSessionReady) void preloadBuilderPage(); }, [teacherSessionReady, teacherView]);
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
  const [builderError, setBuilderError] = useState("");

  // Lifted above ImportQuestionsPanel (rather than owned inside it) so uploaded files, extraction
  // state, extracted questions, selections, and duplicate-check results all survive navigating
  // away to the Exam Draft and back — the panel would otherwise lose all of this on unmount.
  const [importSession, setImportSession] = useState<ImportSessionState>(() => createEmptyImportSession());
  const [themePreviewOpen, setThemePreviewOpen] = useState(false);

  const [actionNotice, setActionNotice] = useState("");

  const request = useExamRequest({
    apiRequest, setBuilderError,
    closeExam: () => setExam(null),
    startNewExam: () => {
      setExam(null);
      // A freshly generated legacy exam becomes the active exam — clear any active structured exam.
      structuredHistory.clear();
      setStructuredBuilderOpen(false);
    },
    openCreated: created => {
      setExam(created);
      setHasUnsavedChanges(true);
    }
  });
  const { examPrompt, setExamPrompt, aiProvider, plan, setPlan, composerPrefill, generateBusy, topicsCatalog } = request;
  // H2-4 — the two lists. The exam that one of them opens replaces the page's own state here.
  const saved = useSavedExams({
    apiRequest, confirm, setBuilderError, setActionNotice,
    openStructured: (...opened) => { studio.openExam(...opened); setStructuredBuilderOpen(true); },
    // Opening a legacy exam clears any active structured exam so the active source is the legacy one.
    openFlat: loadedExam => {
      structuredHistory.clear();
      setStructuredBuilderOpen(false);
      setExam(loadedExam);
      setPlan(loadedExam.plan || null);
      setExamPrompt(loadedExam.originalRequest || loadedExam.plan?.originalRequest || "");
      setPreviewMode("edit");
      setAnswerVisibility({});
      setQualityReport(null);
    }
  });
  const { savedExamsOpen, loadSavedExams, openSavedExam } = saved;
  const examTemplates = useExamTemplates({
    apiRequest, confirm, generateBusy, setBuilderError, setActionNotice,
    openGenerated: (freshExam, template) => {
      setPlan(template.plan);
      setExamPrompt(template.originalRequest || template.plan.originalRequest || "");
      setExam(freshExam);
      setPreviewMode("edit");
      setHasUnsavedChanges(true);
    }
  });

  const editor = useLegacyExamEditor({
    apiRequest, confirm, loggedIn, recoveryTeacherId, aiProvider, plan, setPlan, examPrompt, setExamPrompt, templatesOpen: examTemplates.templatesOpen, setBuilderError, setActionNotice,
    afterCopySaved: async () => { if (savedExamsOpen) await loadSavedExams(); }
  });
  const {
    exam, setExam, marksDistributionOpen, setMarksDistributionOpen, marksDistributionUsed, setAnswerVisibility, setPreviewMode, setQualityReport, setHasUnsavedChanges,
    applyMarksDistribution
  } = editor;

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

  // Builds a full ExamDraft locally from questions the teacher selected in the file-import panel -
  // no call to /api/generate-exam or the Question Bank selection algorithm, since these questions
  // were already chosen manually (mirrors how a bank-replace via question-bank-action.js never
  // re-runs generation either).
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
  function openExamFromPreset(next: StructuredExam, notice = "✓ أُنشئ امتحان جديد من القالب الأكاديمي — راجعه ثم احفظه ليصبح مسودة على الخادم.") {
    studio.openExam(next, "unsaved", null, notice);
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
      // ES3 — the Studio starts without a placeholder question: its empty section offers the ways to add the first one.
      sections: [newSection({ title: "القسم الأول", questions: builderLayout === "studio" ? [] : [newQuestion("multipleChoice")] })]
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

  // §13 — while a stored session is being validated, show a small existing-style loading state instead of
  // rendering an authenticated (teacher or student) app from stale sessionStorage metadata.
  // P2 — a validated teacher session keeps this screen while the shell's chunk is still on its way (idle until the preload effect
  // above starts it, then loading), so the shell then renders directly: no loading step and no Suspense fallback. A failed preload
  // does not hold it: the gate's lazy path then loads the shell with its one-shot recovery.
  // At most TEACHER_SHELL_WAIT_MS, and only until the first attempt settles: a slow or hung chunk then goes on exactly as without the
  // preload (the gate's lazy path), and a later attempt (after a failure) never brings this screen back over the workspace.
  if ((sessionChecking && loggedIn) || teacherShellPending) return <SessionCheckPage />;

  if (!loggedIn) return <LoginPage form={signInForm} onSubmit={handleLogin} />;

  // §2 — a stored session exists (loggedIn) and its boot probe finished, but the server could not AUTHORITATIVELY
  // confirm the role (transient 5xx/429/network/malformed 200). We deliberately do NOT enter the app on the stale
  // stored role — that could fire a wrong-role request and destroy a valid session. Instead we hold a calm retry
  // state: the token/session is fully preserved, and "retry" re-probes /api/platform-session until an authoritative
  // role is established (or a real 401 clears it).
  if (!sessionValidated) return <SessionCheckPage onRetry={retrySessionValidation} checking={sessionChecking} />;

  if (sessionRole === "student") return <StudentEntry token={token} displayName={sessionDisplayName} onLogout={handleLogout} school={schoolBadge} />;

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
      onRetryAccess={retryTeacherAccess}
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
            examCompose={examCompose}
            onExamComposeConsumed={consumeExamCompose}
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

      {teacherView === "builder" && (
          <TeacherBuilderPageGate request={request} saved={saved} templates={examTemplates} editor={editor} builderError={builderError} actionNotice={actionNotice}
            confirm={confirm} themePreviewOpen={themePreviewOpen} setThemePreviewOpen={setThemePreviewOpen} structured={{
              structuredExam, structuredBuilderOpen, setStructuredBuilderOpen, setStructuredImportOpen, builderLayout, changeBuilderLayout, continueStructuredRef, savedExamsToggleRef,
              structuredPresets, homePresetsOpen, setHomePresetsOpen, openExamFromPreset, openNewStructuredExam, composeNewStructuredExam, openComposerFromRequest, openStructuredFromLegacy
            }} />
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
              onOpenAssignments={examId => { setStructuredBuilderOpen(false); goToWorkspace("assignments"); if (examId) setExamCompose({ examId, seq: ++examComposeSeq.current }); }}
              saveFacts={{ issue: studio.saveIssue, conflict: structuredConflict !== null, onOpenConflict: studio.openConflict, neverSaved: studio.neverSaved, unassigned: studio.unassigned }}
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
          {structuredConflict && studio.conflictOpen && (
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



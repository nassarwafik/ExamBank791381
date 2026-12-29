// Phase 11D — deployment-recovery INVENTORY guard. Every user-facing code-split view below must stay wrapped in the
// one-shot stale-chunk recovery (`lazy(lazyWithRetry(() => import("<module>"), "<stable key>"))`), with its own stable,
// literal, unique key (a key is the sessionStorage marker `examBankChunkReload:<key>` — never user data). This is an
// explicit allowlist, not a blind scan of every "lazy": reverting one of these to a plain `lazy(() => import(...))`,
// changing its key, or reusing a key fails here by name.
import { describe, it, expect } from "vitest";

const RAW = import.meta.glob(["./App.tsx", "./session/StudentEntry.tsx", "./flatExam/TeacherBuilderPageGate.tsx", "./flatExam/BuilderSetup.tsx", "./flatExam/FlatExamView.tsx", "./bagrutScreens/BagrutPage.tsx", "./shell/TeacherAppShellGate.tsx", "./questionContent.tsx", "./teacher/TeacherIdentity.tsx", "./AssignmentReview.tsx", "./TeacherPlatform.tsx", "./gradebook/LazyClassGradebook.tsx", "./tutoring/LazyTutoringLessons.tsx", "./StudentPortal.tsx", "./projects/StudentProjectPanel.tsx", "./projects/examForm/ExamFormDiagramStarts.tsx", "./reports/ReportsCenter.tsx", "./learning/LearningMaterialsPage.tsx", "./learning/training/LearningReaderWithTraining.tsx", "./ui/useDeferredConfirm.tsx", "./learning/reader/LearningReader.tsx", "./learning/reader/PracticeBlockView.tsx", "./learning/search/LibrarySearch.tsx", "./owner/OwnerEntry.tsx", "./owner/OwnerApp.tsx", "./owner/OwnerBagrut.tsx", "./owner/OwnerLibrary.tsx", "./owner/OwnerLibrarySubmissions.tsx", "./invite/InviteEntry.tsx", "./handoff/HandoffEntry.tsx", "./qrLogin/QrEntry.tsx", "./qrLogin/QrSignInEntry.tsx", "./pwa/DeferredInstallGuidanceDialog.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const ALL = import.meta.glob(["./**/*.ts", "./**/*.tsx", "!./**/*.test.ts", "!./**/*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** [file, component, module path, stable key] — the protected lazy views. */
const PROTECTED: [string, string, string, string][] = [
  // App.tsx — role gates and teacher / builder destinations
  ["./session/StudentEntry.tsx", "StudentPortal", "../StudentPortal", "student-portal"],
  // P2 (initial bundle headroom) — the teacher's app shell: its own chunk behind the gate, which renders it directly once preloaded.
  ["./shell/TeacherAppShellGate.tsx", "TeacherAppShell", "./TeacherAppShell", "teacher-app-shell"],
  ["./App.tsx", "TeacherPlatform", "./TeacherPlatform", "teacher-platform"],
  ["./App.tsx", "ProjectTracker", "./projects/ProjectTracker", "teacher-project-tracker"],
  ["./App.tsx", "ProjectHub", "./projects/ProjectHub", "teacher-project-hub"],
  ["./App.tsx", "TeacherHome", "./teacher/TeacherHome", "teacher-home"],   // the teacher's welcome page («الرئيسية»)
  ["./App.tsx", "ReportsCenter", "./reports/ReportsCenter", "teacher-reports"],
  ["./App.tsx", "ExamBankPage", "./bank/ExamBankPage", "teacher-exam-bank"],
  ["./App.tsx", "LearningMaterialsPage", "./learning/LearningMaterialsPage", "teacher-learning-materials"],
  ["./App.tsx", "TeacherGamesPage", "./games/TeacherGamesPage", "teacher-games"],
  // BGR5 — «بجروتي+»: the screens of the Bagrut follow-up load only when a teacher with a layer or a homeroom class opens them.
  ["./App.tsx", "BagrutPage", "./bagrutScreens/BagrutPage", "teacher-bagrut"],
  // BGR44 — «بناء الطبقة»: only the coordinator of a layer the owner opened loads it.
  ["./bagrutScreens/BagrutPage.tsx", "BagrutBuild", "./BagrutBuild", "bagrut-build"],
  // TV9 — «تطوعي+»: the teacher's «التطوع» screens load only when an account with a scope in the module opens them.
  ["./App.tsx", "VolunteerPage", "./volunteerScreens/VolunteerPage", "teacher-volunteer"],
  ["./App.tsx", "TeacherMessagesPage", "./messages/TeacherMessagesPage", "teacher-messages"],
  ["./App.tsx", "ReviewInboxPage", "./governance/ReviewInboxPage", "teacher-review-inbox"],
  ["./App.tsx", "StructuredExamBuilder", "./StructuredExamBuilder", "structured-exam-builder"],
  ["./App.tsx", "SmartStructuredExamImportWizard", "./SmartStructuredExamImportWizard", "smart-structured-import"],
  // Phase 21F.0 — the save-conflict dialog («تعارض في الحفظ») loads on first conflict, with the same stale-chunk recovery.
  ["./App.tsx", "SaveConflictDialog", "./studio/SaveConflictDialog", "save-conflict-dialog"],
  // Phase 21F.7 — «امتحاناتي» (the Studio home) and its academic-preset library, opened from the home.
  ["./flatExam/BuilderSetup.tsx", "StudioExamsHome", "../studio/StudioExamsHome", "studio-exams-home"],
  ["./flatExam/BuilderSetup.tsx", "ExamRouteCard", "../ExamRouteCard", "exam-route-card"],   // Phase 21I
  ["./flatExam/BuilderSetup.tsx", "HomePresetLibrary", "../presets/PresetLibraryPanel", "studio-home-presets"],
  // E4 — the teacher's read-only question text (App.tsx's builder draft and availability preview, through questionContent's
  // wrapper) loads on demand: it left the initial graph (bundle relief)
  ["./questionContent.tsx", "QuestionTextBlockView", "./QuestionTextBlock", "teacher-question-text"],
  // Phase 19E bundle relief — the question import destination and the teacher profile dialog load on demand
  ["./App.tsx", "ImportQuestionsPanel", "./ImportQuestionsPanel", "teacher-import-questions"],
  ["./teacher/TeacherIdentity.tsx", "TeacherProfileDialog", "./TeacherProfileDialog", "teacher-profile-dialog"],
  // Phase 19E — the teacher rubric grading panel loads on demand inside the assignment review
  ["./AssignmentReview.tsx", "RubricGradingPanel", "./openResponse/RubricGradingPanel", "teacher-rubric-grading"],
  // Phase 20B — the trusted SmartSim review panel (and its plugin review chunk) loads on demand inside the assignment review
  ["./AssignmentReview.tsx", "SmartSimReviewView", "./trustedSim/SmartSimReviewView", "teacher-smartsim-review"],
  // Phase 20D — the composite review tree loads on demand inside the assignment review
  ["./AssignmentReview.tsx", "CompositeReviewView", "./composite/CompositeReviewView", "teacher-composite-review"],
  // Phase 21A.1 — the chart-selection review loads on demand inside the assignment review
  ["./AssignmentReview.tsx", "ChartSelectionReview", "./charts/ChartSelectionReview", "teacher-chart-review"],
  // Phase 21A.2 — graph-selection review must retain the same stale-chunk recovery guarantee.
  ["./AssignmentReview.tsx", "FunctionGraphSelectionReview", "./functionGraphs/FunctionGraphSelectionReview", "teacher-graph-review"],
  // Phase 21C — semantic 3D selection review is another protected lazy review view.
  ["./AssignmentReview.tsx", "Scene3DSelectionReview", "./interactive3d/Scene3DSelectionReview", "teacher-scene3d-review"],
  // Phase 21D-B.3 — the realistic 3D model (mesh part selection) review loads on demand inside the assignment review, and the flat-exam
  // theme preview dialog left the initial graph (bundle relief) with the same stale-chunk recovery guarantee.
  ["./AssignmentReview.tsx", "MeshPartSelectionReview", "./meshModels/MeshPartSelectionReview", "teacher-mesh-review"],
  // AUTO-A8b — the automatonDesign@1 review (both machines drawn, the stored separating word): teacher-only lazy chunk
  ["./AssignmentReview.tsx", "AutomatonDesignReview", "./automata/AutomatonDesignReview", "teacher-automaton-review"],
  ["./AssignmentReview.tsx", "MachineDesignReview", "./automata/MachineDesignReview", "teacher-machine-review"],
  // AUTO-A15b — the machineTrace@1 review (the student's rows beside the true run): teacher-only lazy chunk
  ["./AssignmentReview.tsx", "MachineTraceReview", "./automata/MachineTraceReview", "teacher-trace-review"],
  // H2-5 — the builder page: its own chunk behind the gate, which renders it directly once preloaded.
  ["./flatExam/TeacherBuilderPageGate.tsx", "TeacherBuilderPage", "./TeacherBuilderPage", "teacher-builder-page"],
  ["./flatExam/FlatExamView.tsx", "ExamPreview", "../ExamPreview", "teacher-theme-preview"],
  // nested views
  ["./TeacherPlatform.tsx", "TeacherDashboard", "./TeacherDashboard", "teacher-dashboard"],
  // Class gradebook GB3 — «سجل العلامات» under the selected class, its own chunk behind a one-line wrapper (TeacherPlatform keeps one Suspense).
  ["./gradebook/LazyClassGradebook.tsx", "ClassGradebookPanel", "./ClassGradebookPanel", "class-gradebook"],
  // Tadris+ TU1 — «الحصص» of a tutoring class, its own chunk behind the same kind of one-line wrapper.
  ["./tutoring/LazyTutoringLessons.tsx", "TutoringLessonsPanel", "./TutoringLessonsPanel", "tutoring-lessons"],
  ["./reports/ReportsCenter.tsx", "ReportView", "./ReportViews", "teacher-report-views"],
  ["./reports/ReportsCenter.tsx", "ReportsOverview", "./ReportsOverview", "teacher-reports-overview"],   // Reports R-5a — the hub overview (its own lazy chunk)
  ["./StudentPortal.tsx", "StudentReader", "./student/StudentReader", "student-reader"],
  // DG1 — «محرّر المخططات» on the student's project page loads on demand (its own chunk)
  ["./projects/StudentProjectPanel.tsx", "DiagramEditorTool", "../studentTools/DiagramEditorTool", "student-diagram-editor"],
  // DG20 — the teacher's preview of a form question's starting template loads on demand (the templates stay out of the teacher page)
  ["./projects/examForm/ExamFormDiagramStarts.tsx", "TemplatePreview", "./TemplatePreview", "exam-form-template-preview"],
  ["./learning/LearningMaterialsPage.tsx", "LearningReaderWithTraining", "./training/LearningReaderWithTraining", "learning-reader-with-training"],
  ["./learning/training/LearningReaderWithTraining.tsx", "LearningTrainingRunner", "./LearningTrainingRunner", "learning-training-runner"],
  // 21E.1 — the dialog layer stays out of the startup bundle: App.tsx's marks-distribution Dialog and the shared confirmation
  // loaded on first use by useDeferredConfirm (bundle guard: no initial-graph file carries the dialog layer).
  ["./App.tsx", "Dialog", "./ui/Dialog", "teacher-marks-distribution-dialog"],
  ["./ui/useDeferredConfirm.tsx", "LazyConfirmDialog", "./ConfirmDialog", "shared-confirm-dialog"],
  // 21E L3-B — the search panel loads on demand in the Reader («بحث») and in the teacher library; one key per call site.
  ["./learning/reader/LearningReader.tsx", "LearningSearchPanel", "../search/LearningSearchPanel", "reader-search-panel"],
  // Phase T7 — the course book's student tools (CourseToolDock: the course's set in the exam's tool bar) load on demand in the Reader.
  ["./learning/reader/LearningReader.tsx", "CourseToolDock", "../../studentTools/CourseToolDock", "reader-student-tools"],
  // «إعدادات القراءة» loads on its first open: the Reader's first load stays within its budget (the dialog layer is not in it).
  // CS5 — «ملاحظاتي», opened on demand (the Reader's first-load budget)
  ["./learning/reader/LearningReader.tsx", "AnnotationsPanel", "../annotations/AnnotationsPanel", "reader-annotations"],
  ["./learning/reader/LearningReader.tsx", "ReadingSettingsDialog", "./ReadingSettingsDialog", "reader-settings-dialog"],
  // CS4 — the worked solution of an exam question, shown after its answer
  ["./learning/reader/PracticeBlockView.tsx", "SolutionText", "./SolutionText", "reader-solution"],
  ["./learning/search/LibrarySearch.tsx", "LearningSearchPanel", "./LearningSearchPanel", "library-search-panel"],
  // Tadris+ P1-A2 — the platform owner's screens (#/owner) load through their own lazy boundary.
  ["./owner/OwnerEntry.tsx", "OwnerApp", "./OwnerApp", "owner-app"],
  // Tadris+ P6-E — the owner's «استيراد امتحان» (parser, checks, safe repair) loads only when opened in «بنك الامتحانات».
  ["./owner/OwnerLibrary.tsx", "OwnerLibraryImport", "./OwnerLibraryImport", "owner-library-import"],
  // BGR7 — «بجروتي+»: the owner's reading of a layer's report loads only when «تقرير الطبقة» is opened.
  ["./owner/OwnerBagrut.tsx", "OwnerBagrutReport", "./OwnerBagrutReport", "owner-bagrut-report"],
  ["./owner/OwnerApp.tsx", "OwnerTeacherDashboard", "./OwnerTeacherDashboard", "owner-teacher-dashboard"],   // the owner's «لوحة البيانات» of one teacher (full screen)
  // Tadris+ SK2 (H8-3) — «عزل المدارس» under «المدارس»: the school-isolation mode and what observe recorded.
  ["./owner/OwnerApp.tsx", "OwnerSchoolIsolation", "./OwnerSchoolIsolation", "owner-school-isolation"],
  // Tadris+ P6-F — the exams teachers send (lazy in «بنك الامتحانات»), and the exam preview inside it.
  ["./owner/OwnerLibrary.tsx", "OwnerLibrarySubmissions", "./OwnerLibrarySubmissions", "owner-library-submissions"],
  ["./owner/OwnerLibrarySubmissions.tsx", "ExamPreview", "../ExamPreview", "owner-submission-preview"],
  // Tadris+ P2-A2b — the teacher invitation / reset page (#/invite/<token>) loads through its own lazy boundary.
  ["./invite/InviteEntry.tsx", "InviteApp", "./InviteApp", "invite-app"],
  // Tadris+ P4-D — the owner → own-teacher-workspace handoff page (#/handoff/<ticket>): its own lazy chunk, like the invitation page.
  ["./handoff/HandoffEntry.tsx", "HandoffApp", "./HandoffApp", "handoff-app"],
  // Tadris+ QR-2 — the QR approval page (its own surface) and the sign-in pages' QR panel load on demand.
  ["./qrLogin/QrEntry.tsx", "QrApp", "./QrApp", "qr-app"],
  ["./qrLogin/QrSignInEntry.tsx", "QrSignInPanel", "./QrSignInPanel", "qr-sign-in-panel"],
  // PWA-INSTALL-ALL — the «تثبيت التطبيق» guidance dialog of the startup surfaces (sign-in pages, teacher shell) loads on its first open.
  ["./pwa/DeferredInstallGuidanceDialog.tsx", "InstallGuidanceDialog", "./InstallGuidanceDialog", "install-guidance-dialog"],
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

describe("deployment-recovery inventory (11D)", () => {
  it.each(PROTECTED)("%s: %s = lazy(lazyWithRetry(() => import(%j), %j))", (file, name, mod, key) => {
    const src = RAW[file];
    expect(src, file).toBeTruthy();
    const decl = new RegExp("const\\s+" + name + "\\s*=\\s*lazy\\(\\s*lazyWithRetry\\(\\s*\\(\\)\\s*=>\\s*import\\(\\s*\"" + esc(mod) + "\"\\s*\\)\\s*,\\s*\"" + esc(key) + "\"\\s*\\)\\s*\\)");
    expect(src, name + " must keep its one-shot deployment recovery").toMatch(decl);
  });

  it("no inventoried file declares a plain React.lazy(() => import(...)) any more", () => {
    for (const [file, src] of Object.entries(RAW)) expect(src, file).not.toMatch(/\blazy\(\s*\(\)\s*=>\s*import\(/);
  });

  it("recovery keys are stable literals and unique — in this table and across every lazyWithRetry call in src/", () => {
    const keys = PROTECTED.map(p => p[3]);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z][a-z0-9-]*$/);                         // no ids, no user data, no templates
    const literal = Object.entries(ALL).flatMap(([file, src]) => [...src.matchAll(/lazyWithRetry\(\s*\(\)\s*=>\s*import\([^)]*\)\s*,\s*"([^"]+)"\s*\)/g)].map(m => [file, m[1]] as const));
    const seen = new Map<string, string>();
    for (const [file, key] of literal) { expect(seen.has(key), `key "${key}" reused in ${file} and ${seen.get(key)}`).toBe(false); seen.set(key, file); }
    expect([...seen.keys()].sort()).toEqual([...keys].sort());                               // every literal key is inventoried here
    // the visual registry's keys live in their own namespace, so they can never collide with a view key
    for (const k of keys) expect(k.startsWith("learning-visual:")).toBe(false);
    expect(ALL["./learning/visuals/registry.ts"]).toMatch(/lazyWithRetry\(importer, "learning-visual:" \+ id\)/);
  });
});

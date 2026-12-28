#!/usr/bin/env node
// H2-0 — mutation campaign for the CHARACTERIZATION PINS of src/App.tsx (AGENTS.md §9): each mutant is a slip an extraction phase
// (H2-1 … H2-5) could make while moving code — a reset forgotten, an argument dropped, a guard lost — and must be killed by a pin. Same
// engine and rules as scripts/mutate-p2a2b.mjs; `find` is matched with any whitespace between its words (App.tsx breaks lines between
// almost every token), exactly once, and `replace` takes the place of the whole match.
//
//   node scripts/mutate-h20.mjs [ids]        (ids separated by commas; run it in a worktree of its own, never beside another test run)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const FILES = ["src/App.tsx", ...["flatExamModel", "exportForAi", "questionActions", "autoFix", "templates", "examInstruction", "loadTools", "examEdits", "useLegacyExamEditor", "aiExportDocument", "useSavedExams", "useExamTemplates", "useExamRequest"].map(f => "src/flatExam/" + f + ".ts"), "src/flatExam/BuilderSetup.tsx", "src/flatExam/FlatExamView.tsx", "src/signin/LoginPage.tsx", "src/session/StudentEntry.tsx", "src/flatExam/TeacherBuilderPage.tsx", "src/flatExam/TeacherBuilderPageGate.tsx", "src/flatExam/builderPagePreload.ts", "src/shell/teacherAppShellPreload.ts", "src/session/useTeacherSession.ts", "src/session/storedSession.ts"];   // H2-1 to H2-5 moved parts of App.tsx here
const suite = name => "src/App." + name + ".h20.test.tsx";
const [SESSION, REQUEST, EDITOR, IMAGES, SAVING, EXPORT, SAVED, TEMPLATES, SERVICES, STATE] = ["session", "examRequest", "flatEditor", "questionImages", "saveQuality", "exportForAi", "savedRecovery", "templates", "builderServices", "unsavedAndResets"].map(suite);
const [LAZY, LAZY_EXAM, LAZY_FAILURE, LAZY_REPAIR] = ["src/flatExam/lazyTools.h21.test.tsx", "src/flatExam/lazyToolsExam.h21.test.tsx", "src/flatExam/lazyToolsFailure.h21.test.tsx", "src/flatExam/lazyRepair.h21.test.tsx"];   // H2-1
const [EDITS, EXPORT_DOC, LISTS] = ["src/flatExam/examEdits.h23.test.ts", "src/flatExam/aiExportDocument.h23.test.ts", "src/flatExam/savedLists.h24.test.tsx"];   // H2-3, H2-4
const [PAGE, PLATFORM] = ["src/flatExam/builderPage.h25.test.tsx", "src/AppShell.lazyTeacherPlatform.8e.test.tsx"];   // H2-5
const mutant = (id, tests, what, find, replace, ...also) => ({ id: "H20-" + id, tests: [tests].flat(), what, edits: [[find, replace], ...also] });

export const MUTANTS = [
  // session
  mutant("S1", SESSION, "the sign-in code is sent untrimmed", "userCode: userCode.trim(), password })", "userCode, password })"),
  mutant("S2", SESSION, "the display name is not stored", '"examBankSessionDisplayName", data.displayName || "" );', '"examBankSessionDisplayName", "" );'),
  mutant("S3", SESSION, "the tracking code is lost", 'withTrackingCode(data.error || "تعذر تسجيل الدخول.", response.status, response)', 'data.error || "تعذر تسجيل الدخول."'),
  // Sign-out hotfix — the state of a session ends with its instance (it replaced the separate resets that S4, S5, S12, Z1 and Z2 dropped)
  mutant("S13", [SESSION, SERVICES], "signing out keeps the instance and everything in it", "<SessionApp key={session} ", "<SessionApp "),
  mutant("S15", SERVICES, "a late 401 of another teacher page ends the next session", "if (ended && ended !== token) return;", ""),
  mutant("S16", SESSION, "a stored session that cannot be deleted signs the teacher back in", "resumeStored={session === 0}", "resumeStored"),
  mutant("S14", SERVICES, "a late 401 of an ended session ends the next one", "if (sessionEndedRef.current) return;", ""),
  mutant("S6", SESSION, "a 401 no longer signs the teacher out", 'if (response.status === 401 && sessionRole === "teacher") {', "if (false) {"),
  mutant("S7", SESSION, "the expired-session event also signs a student out", 'if (sessionRole === "teacher") handleLogout();', "handleLogout();"),
  mutant("S8", SESSION, "the teacher's sign-out does not reach the server", "endTeacherServerSession(token); handleLogout();", "handleLogout();"),
  mutant("S9", SESSION, "every local sign-out reaches the server", "function handleLogout() {", "function handleLogout() { endTeacherServerSession(token);"),
  mutant("S10", SESSION, "a dropped connection shows the browser's words", "throw new Error(NETWORK_ERROR_TEXT);", 'throw new Error("Failed to fetch");'),
  mutant("S11", SESSION, "the Authorization header is dropped", 'headers.set("Authorization", `Bearer ${token}`);', ""),
  // the exam request
  mutant("R1", REQUEST, "an unknown topic of the plan is kept", ".filter(topic => knownTopicCodes.has(topic));", ";"),
  mutant("R2", REQUEST, "no topic selected is sent as «no restriction»", "if (topicsCatalog.length > 0 && topics.length === 0) {", "if (false) {"),
  mutant("R3", REQUEST, "a late availability answer replaces the newer one", "if (availabilityRequestId.current !== requestId) { return; } setAvailability(prev => ({ availableCount: result.availableCount,", "setAvailability(prev => ({ availableCount: result.availableCount,"),
  mutant("R4", REQUEST, "the excluded topics are not sent", ".filter(code => !selectedTopics.includes(code))", ".filter(() => false)"),
  mutant("R5", REQUEST, "the teacher's question count is ignored", "manualQuestionCount || plan.totalQuestions)", "plan.totalQuestions)"),
  mutant("R6", REQUEST, "a created exam is not unsaved work", "setExam(created); setHasUnsavedChanges(true);", "setExam(created);"),
  mutant("R7", REQUEST, "a later filter clears the preview", "preview: preview ? result.preview : prev?.preview", "preview: result.preview"),
  // the flat editor
  mutant("E1", EDITOR, "a negative mark is kept", "marks: Math.max(0, marks)", "marks"),
  mutant("E2", EDITOR, "an edit is not unsaved work", "updater: (question: ExamQuestion) => ExamQuestion ) { setHasUnsavedChanges( true );", "updater: (question: ExamQuestion) => ExamQuestion ) {"),
  mutant("E3", EDITOR, "a replacement takes the server's marks", "marks: currentQuestion.marks, locked:", "locked:"),
  mutant("E4", EDITOR, "a replacement keeps what could be redone", "history, redoStack: [] }; } export function extractIpRanges(", "history, redoStack: currentQuestion.redoStack }; } export function extractIpRanges("),
  mutant("E5", EDITOR, "the history is not bounded", "cloneQuestion( currentQuestion ) ].slice(-30);", "cloneQuestion( currentQuestion ) ];"),
  mutant("E6", EDITOR, "undo forgets the version it leaves", 'previous.redoStack = redoWithCurrent(question);', 'previous.redoStack = getRedoStack(question);'),
  mutant("E7", EDITOR, "«الرجوع للأصل» goes back one step only", 'cloneQuestion(history[0]);', 'cloneQuestion(history[history.length - 1]);'),
  mutant("E8", EDITOR, "the type conversion sends the picture's bytes", "image: { ...question.image, assets: [] }, history: [], redoStack: [] };", "image: question.image, history: [], redoStack: [] };"),
  mutant("E9", EDITOR, "the type conversion replaces the picture", "marks: question.marks, image: question.image };", "marks: question.marks };"),
  mutant("E10", EDITOR, "a wrong converted type is accepted", "result.question .presentationType !== targetType", "false"),
  mutant("E11", EDITOR, "a copy keeps the lock", "copy.locked = false;", ""),
  mutant("E12", EDITOR, "the remainder of the marks is lost", "remainder > 0", "false"),
  mutant("E13", EDITOR, "the two ways of distributing are swapped", 'question => mode === "1" ? 1', 'question => mode === "2" ? 1'),
  mutant("E14", EDITOR, "the student's copy shows the answers", '"student" ); setAnswerVisibility( {} );', '"student" );'),
  mutant("E15", EDITOR, "the bank is not told which questions the exam uses", "...options, usedBankQuestionIds, usedFamilyKeys", "...options"),
  mutant("E16", EDITOR, "the summary misses the CLI questions", "cli += 1;", ""),
  // pictures
  mutant("I1", IMAGES, "any file type is accepted", "!allowedTypes.has( contentType )", "false"),
  mutant("I2", IMAGES, "the size limit is off by one", "file.size > maxBytes", "file.size >= maxBytes"),
  mutant("I3", IMAGES, "an uploaded picture cannot be undone", 'replacingImage(question, { exists: true, visible: true, origin: "uploaded", assets: [asset], prompt: null })', 'current => ({ ...replacingImage(question, { exists: true, visible: true, origin: "uploaded", assets: [asset], prompt: null })(current), history: current.history })'),
  mutant("I4", IMAGES, "the AI's prompt is lost", 'assets: [result.asset], prompt: result.prompt', 'assets: [result.asset], prompt: null'),
  mutant("I5", IMAGES, "removing a picture cannot be undone", 'replacingImage(question, noImage())', 'current => ({ ...current, redoStack: [], image: noImage() })'),
  // saving and quality
  mutant("Q1", SAVING, "a template is saved as an exam", "JSON.stringify({ kind, exam })", 'JSON.stringify({ kind: "exam", exam })'),
  mutant("Q2", SAVING, "«حفظ الامتحان» clears the unsaved state (a behaviour change)", '"✓ تم حفظ الامتحان بنجاح." );', '"✓ تم حفظ الامتحان بنجاح." ); setHasUnsavedChanges(false);'),
  mutant("Q3", SAVING, "the page is left without asking", 'window.addEventListener("beforeunload", handleBeforeUnload);', ""),
  mutant("Q4", SAVING, "saving a copy continues on the original", "setExam( copy ); setHasUnsavedChanges(", "setHasUnsavedChanges("),
  mutant("Q5", SAVING, "the open list is not read again after a copy", 'if (savedExamsOpen) await loadSavedExams(); }', '}'),
  mutant("Q6", SAVING, "one failed repair stops the others", "failedQuestionIds.add(questionId); }", "failedQuestionIds.add(questionId); break; }"),
  mutant("Q7", SAVING, "what the AI could not repair is not named", "if (issue.questionId && failedQuestionIds.has(issue.questionId) && AI_FIXABLE_CODES.includes(issue.code)) {", "if (false) {"),
  mutant("Q8", SAVING, "a repaired question cannot be undone", "questionById.set(questionId, buildReplacementWithHistory(question, { ...question, ...response.patch }));", "questionById.set(questionId, { ...question, ...response.patch });"),
  mutant("Q9", SAVING, "undoing the repair restores nothing", "setExam(preAutoFixSnapshot);", ""),
  // the export
  mutant("X1", EXPORT, "the student's part carries the answers", "return studentQuestion;", "return { ...studentQuestion, answer };"),
  mutant("X2", EXPORT, "a picture that cannot be fetched is dropped", 'dataUrl: asset.dataUrl, prompt:', 'dataUrl: "", prompt:'),
  mutant("X3", EXPORT, "the export ignores the teacher's refusal", '"تم إيقاف التصدير حتى تراجع الملاحظات." ); return;', '"تم إيقاف التصدير حتى تراجع الملاحظات." );'),
  mutant("X4", EXPORT, "the file's address is never released", "URL.revokeObjectURL( url );", ""),
  mutant("X5", EXPORT, "the file name's pattern is «corrected» (a behaviour change)", '/\\\\s+/g', "/\\s+/g"),
  mutant("X6", EXPORT, "the range pattern is «corrected» (a behaviour change)", String.raw`/\\b((?:\\d{1,3}\\.){3}\\d{1,3})\\s*[–—-]\\s*((?:\\d{1,3}\\.){3}\\d{1,3})\\b/g`, String.raw`/\b((?:\d{1,3}\.){3}\d{1,3})\s*[–—-]\s*((?:\d{1,3}\.){3}\d{1,3})\b/g`),
  mutant("X7", EXPORT, "a failed export leaves the buttons waiting", '"⚠ تعذر تنزيل ملف AI." ); } finally { setExportBusy( false );', '"⚠ تعذر تنزيل ملف AI." ); } finally {'),
  mutant("X8", EXPORT, "the word bank keeps repeated words", "new Set( values .map( value => value.trim() ) .filter( Boolean ) )", "values .map( value => value.trim() ) .filter( Boolean )"),
  // saved exams and the recovery draft
  mutant("V1", SAVED, "opening keeps the old report", "setAnswerVisibility({}); setQualityReport(null); }", "setAnswerVisibility({}); }"),
  mutant("V2", SAVED, "opening keeps the preview mode", 'loadedExam.plan?.originalRequest || ""); setPreviewMode("edit");', 'loadedExam.plan?.originalRequest || "");'),
  mutant("V3", SAVED, "a deletion removes every other row", "saved.blobName !== item.blobName", "saved.blobName === item.blobName"),
  mutant("V4", SAVED, "the draft holds pictures of any size", 'value.length > RECOVERY_PICTURE_LIMIT', 'false'),
  mutant("V5", SAVED, "the draft holds the undo versions", "question.history = []; question.redoStack = []; if (", "if ("),
  mutant("V6", SAVED, "the draft is written on every keystroke", "}, 1800 );", "}, 0 );"),
  mutant("V7", SAVED, "a restored draft is not unsaved work", 'setPreviewMode( "edit" ); setHasUnsavedChanges( true ); setRecoveryAvailable( false );', 'setPreviewMode( "edit" ); setRecoveryAvailable( false );'),
  mutant("V8", SAVED, "«تجاهل» only hides the draft", "function discardRecoveryDraft() { removeRecoveryDraft( recoveryTeacherId );", "function discardRecoveryDraft() {"),
  mutant("V9", SAVED, "a saved copy leaves the draft behind", "result.savedAt || now ); removeRecoveryDraft( recoveryTeacherId );", "result.savedAt || now );"),
  mutant("V10", SAVED, "restoring deletes the stored draft (a behaviour change)", "function restoreRecoveryDraft() { try {", "function restoreRecoveryDraft() { try { queueMicrotask(() => removeRecoveryDraft(recoveryTeacherId));"),
  // templates and the instruction for the whole exam
  mutant("T1", TEMPLATES, "the template's details are not applied", "mergeTemplateIntoGeneratedExam( generated.exam, template );", "generated.exam;"),
  mutant("T2", TEMPLATES, "a template without a plan is sent", "if (!template.plan) {", "if (false) {"),
  mutant("T3", TEMPLATES, "the panel stays open after using a template", "openGenerated(freshExam, template); setTemplatesOpen(false);", "openGenerated(freshExam, template);"),
  mutant("T4", TEMPLATES, "a locked question is changed", "if ( currentQuestion.locked ) { continue; }", ""),
  mutant("T5", TEMPLATES, "the second replacement does not know what the first brought", "if ( replacement .bankQuestionId ) {", "if (false) {"),
  mutant("T6", TEMPLATES, "the operations run without asking", '"تم إلغاء تطبيق التعليمات العامة." ); return;', '"تم إلغاء تطبيق التعليمات العامة." );'),
  mutant("T7", TEMPLATES, "an operation's own instruction is ignored", "operation .instruction || globalInstruction .trim()", "globalInstruction .trim()"),
  // the builder's services and arriving exams
  mutant("B1", SERVICES, "the bank picker loses its scope", 'scope: { subjectId: "networking", courseId: "791381" },', ""),
  mutant("B2", SERVICES, "the uploads lose the session", '(tokenRef.current ? { "x-builder-token": tokenRef.current, Authorization: "Bearer " + tokenRef.current } : {})', "({})"),
  mutant("B3", SERVICES, "the picture's prompt reaches the exam", 'return { id: asset.id, origin: "ai-generated",', 'return { ...result, id: asset.id, origin: "ai-generated",'),
  mutant("B4", SERVICES, "opening a flat exam keeps the structured one", "structuredHistory.clear(); setStructuredBuilderOpen(false); setExam(loadedExam);", "setStructuredBuilderOpen(false); setExam(loadedExam);"),
  mutant("B5", SERVICES, "imported questions are added without counting them", "questions: merged, summary: rebuildSummary(merged),", "questions: merged,"),
  mutant("B6", SERVICES, "a library copy keeps the former plan", 'const draftTitle = (title || examSnapshot?.title || "امتحان") + " (نسخة قابلة للتعديل)"; setPlan(null);', 'const draftTitle = (title || examSnapshot?.title || "امتحان") + " (نسخة قابلة للتعديل)";'),
  mutant("B7", SERVICES, "the AI author's scenario goes to the question route", '"/api/ai-scenario-author"', '"/api/ai-question-author"'),
  mutant("B8", SERVICES, "the bank picker is a new object on every render", "const structuredBankPicker = useMemo<BankPickerService>(() => ({", "const structuredBankPicker = ((make: () => BankPickerService, _deps: unknown[]) => make())(() => ({"),
  // Review Fix 1 — the independent reviewer's own planted defects (Z1 … Z30) that survived the first set of pins
  mutant("Z3", STATE, "analysing keeps the open exam", "closeExam(); setAvailability(null); try {", "setAvailability(null); try {"),
  mutant("Z4", SERVICES, "an exam from the bank keeps the structured one", "clear any active structured exam. structuredHistory.clear();", "clear any active structured exam.\n"),
  mutant("Z5", SERVICES, "an exam of imported questions keeps the former plan", "setPlan(null); structuredHistory.clear(); setStructuredBuilderOpen(false); setExam(buildDraftFromImportedQuestions(questions, \"امتحان من أسئلة مستوردة\"));", "structuredHistory.clear(); setStructuredBuilderOpen(false); setExam(buildDraftFromImportedQuestions(questions, \"امتحان من أسئلة مستوردة\"));"),
  mutant("Z6", SERVICES, "an exam of imported questions keeps the structured one", "structuredHistory.clear(); setStructuredBuilderOpen(false); setExam(buildDraftFromImportedQuestions(questions, \"امتحان من أسئلة مستوردة\"));", "setStructuredBuilderOpen(false); setExam(buildDraftFromImportedQuestions(questions, \"امتحان من أسئلة مستوردة\"));"),
  mutant("Z7", STATE, "distributing the marks is not unsaved work", 'withMarks(current, marks)); setHasUnsavedChanges( true );', 'withMarks(current, marks));'),
  mutant("Z8", STATE, "moving a question is not unsaved work", "direction: -1 | 1 ) { setHasUnsavedChanges( true );", "direction: -1 | 1 ) {"),
  mutant("Z9", STATE, "deleting a question is not unsaved work", "if (!confirmed) { return; } setHasUnsavedChanges( true );", "if (!confirmed) { return; }"),
  mutant("Z10", STATE, "the exam's details are not unsaved work", "field: keyof ExamMetadata, value: string ) { setHasUnsavedChanges( true );", "field: keyof ExamMetadata, value: string ) {"),
  mutant("Z11", STATE, "the theme is not kept", "{ ...current, presentationTheme: theme,", "{ ...current,"),
  mutant("Z12", STATE, "the theme is not unsaved work", ': current ); setHasUnsavedChanges(true); }', ': current ); }'),
  mutant("Z13", EXPORT, "a picture still being made is no remark", 'if (imageBusy[question.examQuestionId]) issues.push(', 'if (false) issues.push('),
  mutant("Z14", SAVING, "the repair request loses the word bank", "wordBank: question.wordBank,", ""),
  mutant("Z15", STATE, "the instruction for the whole exam is not unsaved work", "setHasUnsavedChanges( true ); setGlobalInstruction(", "setGlobalInstruction("),
  mutant("Z16", IMAGES, "an uploaded picture keeps what could be redone", 'replacingImage(question, { exists: true, visible: true, origin: "uploaded", assets: [asset], prompt: null })', 'current => ({ ...replacingImage(question, { exists: true, visible: true, origin: "uploaded", assets: [asset], prompt: null })(current), redoStack: current.redoStack })'),
  mutant("Z17", EDITOR, "the former error stays after a bank action", "setBuilderError(\"\"); setQuestionLoading( question.examQuestionId, true ); try { const { requestBankQuestion }", "setQuestionLoading( question.examQuestionId, true ); try { const { requestBankQuestion }"),
  mutant("Z18", STATE, "a template keeps the preview mode", "setExam(freshExam); setPreviewMode(\"edit\");", "setExam(freshExam);"),
  mutant("Z19", EXPORT, "the file name's class loses its «u»", "/[<>:\"/\\\\|?*\\\\u0000-\\\\u001F]/g", "/[<>:\"/\\\\|?*0-\\\\001F]/g"),
  mutant("Z20", SAVING, "the mark of last resort is 1", ": 5; issuesBefore", ": 1; issuesBefore"),
  mutant("Z22", EDITOR, "the type conversion ignores the chosen model", "question: questionForAi, instruction, provider", "question: questionForAi, instruction, provider: \"glm\""),
  mutant("Z23", EXPORT, "the remarks are not capped", "preflightIssues .slice( 0, 6 )", "preflightIssues"),
  mutant("Z24", SERVICES, "an exam opened from the bank page stays there", "await openSavedExam(item); setTeacherView(\"builder\");", "await openSavedExam(item);"),
  mutant("Z25", SERVICES, "the structured library copy keeps the source's id", "...copy, examId: newExamId(), title: (title", "...copy, title: (title"),
  mutant("Z27", SAVED, "the draft holds the exam's request", 'exam: recoveryExam( exam ), plan, examPrompt,', 'exam: recoveryExam( exam ), plan, examPrompt: exam.originalRequest,'),
  mutant("Z28", SAVED, "restoring ignores the draft's own plan and request", "payload.plan || payload.exam.plan", "payload.exam.plan"),
  mutant("Z28b", SAVED, "restoring ignores the draft's own request", "payload.examPrompt || payload.exam", "payload.exam"),
  mutant("Z29", SAVED, "a saved copy keeps the recovery bar", "removeRecoveryDraft( recoveryTeacherId ); setRecoveryAvailable( false ); setActionNotice( \"✓ تم حفظ نسخة", "removeRecoveryDraft( recoveryTeacherId ); setActionNotice( \"✓ تم حفظ نسخة"),
  mutant("Z30", EDITOR, "an exam without a total is distributed over nothing", "exam.totalMarks || 100", "exam.totalMarks"),
  // Review Fix 2 — the survivors of the re-review (N1 … N22)
  mutant("N1", SERVICES, "the services keep the first render's request helper", "useEffect(() => { apiRequestRef.current = apiRequest; });", ""),
  mutant("N2", SERVICES, "the uploads keep the first render's session", "useEffect(() => { tokenRef.current = token; });", ""),
  mutant("N3", TEMPLATES, "the analysis of the whole exam ignores the chosen model", "globalInstruction .trim(), exam, provider", "globalInstruction .trim(), exam, provider: \"glm\""),
  mutant("N4", TEMPLATES, "the edits of the whole exam ignore the chosen model", "globalInstruction .trim(), provider", "globalInstruction .trim(), provider: \"glm\""),
  mutant("N5", SERVICES, "an exam of imported questions is not unsaved work", "\"امتحان من أسئلة مستوردة\")); setHasUnsavedChanges(true);", "\"امتحان من أسئلة مستوردة\"));"),
  mutant("N6", SERVICES, "added questions are not unsaved work", "updatedAt: new Date().toISOString() }; }); setHasUnsavedChanges(true); setTeacherView(\"builder\");", "updatedAt: new Date().toISOString() }; }); setTeacherView(\"builder\");"),
  mutant("N7", SAVED, "a request typed after the last edit never reaches the draft", "exam, plan, examPrompt, hasUnsavedChanges, recoveryTeacherId ]", "exam, plan, hasUnsavedChanges, recoveryTeacherId ]"),
  mutant("N8", SESSION, "the sign-in form can be sent twice", "className=\"auth-submit primary-button\" disabled={loginBusy}", "className=\"auth-submit primary-button\""),
  mutant("N10", SAVED, "restoring keeps the preview mode", "\"\" ); setPreviewMode( \"edit\" ); setHasUnsavedChanges( true ); setRecoveryAvailable( false );", "\"\" ); setHasUnsavedChanges( true ); setRecoveryAvailable( false );"),
  mutant("N11", STATE, "the exam's warnings are not shown", "{exam.warnings.length > 0 && (", "{false && ("),
  mutant("N13", REQUEST, "a failed creation brings the former exam back", "startNewExam: () => { setExam(null);", "startNewExam: () => {"),
  mutant("N14", STATE, "a save keeps the former error", "return; } setBuilderError(\"\"); setActionNotice(\"\"); setSaveBusy( kind );", "return; } setActionNotice(\"\"); setSaveBusy( kind );"),
  mutant("N16", SERVICES, "saving a structured exam does not read the open list again", "afterSave: () => loadSavedExamsRef.current() }", "afterSave: () => {} }"),
  mutant("N20", SERVICES, "opening a structured exam leaves the list open", "result.etag : undefined); setSavedExamsOpen(false);", "result.etag : undefined);"),
  mutant("N22", SERVICES, "a flat library copy keeps the structured exam", "setExamPrompt(\"\"); structuredHistory.clear(); setStructuredBuilderOpen(false);", "setExamPrompt(\"\"); setStructuredBuilderOpen(false);"),
  // H2-1 — the tools load on demand
  mutant("L1", LAZY, "everyone who opens the page downloads the tools", "if (flatToolsWanted) loadFlatExamTools()", "loadFlatExamTools()"),
  mutant("L2", LAZY_EXAM, "the tools wait for the first click", "if (flatToolsWanted) loadFlatExamTools()", "if (false) loadFlatExamTools()"),
  mutant("L3", LAZY, "the templates panel does not prepare the tools", "Boolean(exam) || templatesOpen;", "Boolean(exam);"),
  mutant("L4", LAZY_FAILURE, "a tool that did not load shows the browser's words", "catch { throw new Error(FLAT_TOOLS_ERROR_TEXT); }", "catch (e) { throw e; }"),
  mutant("L5", LAZY_REPAIR, "an edit made while the tool loads is lost", "const current = latestExamRef.current;", "const current = exam;"),
  mutant("L9", LAZY_REPAIR, "a repair replaces an exam opened meanwhile", "if (!current || current.examId !== exam.examId) {", "if (!current) {"),
  mutant("L10", LAZY_REPAIR, "a repair that worked keeps the former load error", 'setBuilderError(shown => shown === FLAT_TOOLS_ERROR_TEXT ? "" : shown);', ""),
  mutant("L11", LAZY_REPAIR, "a repair clears an error that is not its own", 'shown === FLAT_TOOLS_ERROR_TEXT ? "" : shown', '""'),
  mutant("L12", LAZY_REPAIR, "a repair that never ran drops the undo of the former one", "const { repairExam } = await loadFlatExamTools();", "setPreAutoFixSnapshot(null); const { repairExam } = await loadFlatExamTools();"),
  mutant("L13", LAZY_REPAIR, "the repair keeps more fields than the table has rows", "fields.length = table.rows.length;", ""),
  mutant("L6", LAZY_FAILURE, "a repair that never ran is silent", 'setBuilderError(error instanceof Error ? error.message : "تعذر الإصلاح التلقائي.");', ""),
  mutant("L7", EDITOR, "the conversion ignores the chosen model", "requestTypeConversion(apiRequest, question, targetType, aiProvider)", 'requestTypeConversion(apiRequest, question, targetType, "glm")'),
  mutant("L8", EDITOR, "the AI's edit ignores the chosen model", "requestAiQuestion(apiRequest, question, action, instruction, aiProvider)", 'requestAiQuestion(apiRequest, question, action, instruction, "glm")'),
  // H2-2 — the seams between the session and the page
  mutant("K1", "src/session/sessionSeams.h22.test.tsx", "«إعادة المحاولة» of the access reads nothing", "function retryTeacherAccess() { setTeacherAccessNonce(n => n + 1); }", "function retryTeacherAccess() { }"),
  mutant("K2", ["src/App.learningRoute.l2.test.tsx", "src/AppShell.p3c.test.tsx"], "a sign-in lands on the builder", ': isBagrutLocation() ? "bagrut" : "home") });', ': isBagrutLocation() ? "bagrut" : "builder") });'),
  mutant("K3", "src/session/sessionSeams.h22.test.tsx", "teacher-only work starts before the server confirmed the role", "teacherSessionReady: sessionValidated && !!token", "teacherSessionReady: !!token"),
  mutant("K4", "src/session/sessionSeams.h22.test.tsx", "signing out leaves the recovery draft on the computer", "removeRecoveryDraft( recoveryTeacherId ); try { sessionStorage", "try { sessionStorage"),
  mutant("K5", "src/session/sessionSeams.h22.test.tsx", "«إعادة المحاولة» of the session check reads nothing", "setSessionProbeNonce(n => n + 1);", ""),
  // H2-3 — the pure edits and the pure export document, by their own tests
  mutant("M1", EDITS, "the last question can be moved past the end", "target >= exam.questions.length", "target > exam.questions.length"),
  mutant("M2", EDITS, "moving changes the exam it was given", "const questions = [...exam.questions]; [questions[index]", "const questions = exam.questions; [questions[index]"),
  mutant("M3", EDITS, "what is left of the marks goes to the smallest fractions", "b.fraction - a.fraction", "a.fraction - b.fraction"),
  mutant("M4", EDITS, "the versions are not bounded", "const VERSIONS_KEPT = 30;", "const VERSIONS_KEPT = 300;"),
  mutant("M5", EDITS, "a new picture's undo returns to a later version", "const history = versionsWithCurrent(before); return current => ({ ...current, history,", "return current => ({ ...current, history: versionsWithCurrent(current),"),
  mutant("M6", EDITS, "a detail replaces the others", "...(exam.metadata || {}), [field]: value", "[field]: value"),
  mutant("M7", EDITS, "the recovery draft empties the open exam's versions", "const copy = JSON.parse(JSON.stringify(source)) as ExamDraft; for", "const copy = source; for"),
  mutant("M8", EXPORT_DOC, "every question carries the first one's pictures", "images: pictures[index]", "images: pictures[0]"),
  mutant("M9", EXPORT_DOC, "the answer key loses the answers", "marks: question.marks, answer: question.answer }) );", "marks: question.marks }) );"),
  // H2-4 — the two lists, by their own tests
  mutant("M10", LISTS, "a save starts from no version", 'typeof result.etag === "string" && result.etag ? result.etag : undefined', "undefined"),
  mutant("M11", LISTS, "a converted exam keeps the old one's id", "...converted, examId: newExamId(),", "...converted,"),
  mutant("M12", LISTS, "a structured exam is converted again", "if (isStructuredExam(loaded)) { await openSavedExam(item); return; }", ""),
  mutant("M13", LISTS, "a template is used while an exam is being generated", "if (templatesBusy || generateBusy) return;", "if (templatesBusy) return;"),
  mutant("M14", LISTS, "a saved exam is deleted without the teacher's yes", 'item.title + "؟" }); if (!confirmed) return; setSavedExamsBusy(true);', 'item.title + "؟" }); void confirmed; setSavedExamsBusy(true);'),
  mutant("M15", LISTS, "a template is deleted without the teacher's yes", 'item.title + "؟" }); if (!confirmed) return; setTemplatesBusy(true);', 'item.title + "؟" }); void confirmed; setTemplatesBusy(true);'),
  mutant("M16", LISTS, "closing the list reads it again", "setSavedExamsOpen(false); return; } setSavedExamsOpen(true);", "setSavedExamsOpen(false); } else setSavedExamsOpen(true);"),
  mutant("M17", LISTS, "a second template is used while the first is on its way", "if (templatesBusy || generateBusy) return;", "if (generateBusy) return;"),
  // H2-5 — the pages: the builder's gate and its preload, and the wiring of the pages before the teacher's workspace
  mutant("P1", PAGE, "the builder page shows a loading step although it is loaded", "const [ready] = useState(loadedBuilderPage);", "const [ready] = useState<ReturnType<typeof loadedBuilderPage>>(null);"),
  mutant("P2", [PAGE, PLATFORM], "the builder page is not loaded with the shell", "const page = preloadBuilderPage();", "const page = Promise.resolve(); void preloadBuilderPage;"),
  mutant("P3", PAGE, "a failed load of the builder page costs the shell", "catch { /* left to the page's own first use */ }", "catch (error) { throw error; }"),
  mutant("P4", PAGE, "a preload that lands later remounts the page", "const [ready] = useState(loadedBuilderPage); if (ready)", "const ready = loadedBuilderPage(); void useState; if (ready)"),
  mutant("P5", PAGE, "«إعادة المحاولة» does nothing", "onClick={onRetry}", "onClick={() => {}}"),
  mutant("P6", PAGE, "the session card is remounted when the check fails", "<SessionCheckPage onRetry", "<SessionCheckPage key=\"retry\" onRetry"),
  mutant("P7", PAGE, "a slow builder page holds the shell", "await withinTeacherShellWait(page, BUILDER_PAGE_WAIT_MS);", "await page;"),
  mutant("P8", PAGE, "a builder page that failed to load is not asked for again", "if (teacherSessionReady) void preloadBuilderPage();", "void preloadBuilderPage;"),
  mutant("P9", PAGE, "moving between pages does not ask for a builder page that failed", "}, [teacherSessionReady, teacherView]);", "}, [teacherSessionReady]);")
];

const originals = FILES.map(name => { const file = path.join(root, name), bytes = readFileSync(file); return { name, file, bytes, hash: sha(bytes), text: bytes.toString("utf8") }; });
const restore = () => {
  for (const o of originals) {
    writeFileSync(o.file, o.bytes);
    if (sha(readFileSync(o.file)) !== o.hash) { console.error("RESTORE FAILED for " + o.name); process.exit(3); }
  }
};
let running = null;
const stop = () => { try { if (running) process.kill(-running, "SIGKILL"); } catch { /* it has just ended */ } };
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stop(); restore(); process.exit(130); });

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pattern = find => new RegExp(find.trim().split(/\s+/).map(escape).join("\\s+"), "g");
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const results = [];
/** One run of the given test files. The whole process group is stopped at the time limit, so no orphan overlaps the next mutant. */
const vitest = tests => new Promise(resolve => {
  const run = spawn("npx", ["vitest", "run", ...tests], { cwd: root, detached: true, env: { ...process.env, DEBUG_PRINT_LIMIT: "0" } });
  running = run.pid;
  let out = "", timedOut = false;
  run.stdout.on("data", d => { out += d; });
  run.stderr.on("data", d => { out += d; });
  const timer = setTimeout(() => { timedOut = true; stop(); }, 300000);
  run.on("close", status => { clearTimeout(timer); running = null; resolve({ status, out, timedOut }); });
});
// A red suite would «kill» every mutant: the campaign starts only from a green one.
const unknown = [...(only || [])].filter(id => !MUTANTS.some(m => m.id === id));
if (unknown.length) { console.error("Unknown mutant ids: " + unknown.join(", ")); process.exit(2); }
const chosen = MUTANTS.filter(x => !only || only.has(x.id));
const clean = await vitest([...new Set(chosen.flatMap(m => m.tests))]);
if (clean.status !== 0) { console.error("The suite is not green on the unmutated file; nothing was planted."); process.exit(2); }
for (const m of chosen) {
  const holders = m.edits.map(([find]) => originals.flatMap(o => [...o.text.matchAll(pattern(find))].map(() => o)));
  if (holders.some(h => h.length !== 1)) { results.push({ ...m, verdict: "INVALID" }); console.log(m.id + " INVALID (a find did not match exactly once)"); continue; }
  let verdict, killer = "";
  try {
    const planted = new Map();
    m.edits.forEach(([find, replace], i) => { const o = holders[i][0]; planted.set(o, (planted.get(o) ?? o.text).replace(pattern(find), () => replace)); });
    for (const [o, text] of planted) writeFileSync(o.file, text);
    const { status, out, timedOut } = await vitest(m.tests);
    if (timedOut) verdict = "TIMEOUT";
    else if (status === 0) verdict = "SURVIVED";
    // A test that ran into its own time limit is a timeout too, unless another one failed on an assertion.
    else if (/Test timed out in/.test(out) && !/AssertionError|TestingLibraryElementError/.test(out)) verdict = "TIMEOUT";
    else {
      const failed = out.match(/FAIL\s+(\S+)\s+>\s+([^\n]+)/);
      verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
      killer = failed ? failed[1] + " > " + failed[2].trim() : "";
    }
  } finally { restore(); }
  results.push({ ...m, verdict });
  console.log(m.id + " " + verdict + " — " + m.what + (killer ? "\n    killed by: " + killer : ""));
}
const status = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout.trim();
const killed = results.filter(r => r.verdict === "KILLED").length;
console.log("\nH2-0: " + killed + "/" + results.length + " KILLED; " + originals.length + " files restored byte-for-byte (sha256 checked); git status: " + (status ? "\n" + status : "clean"));
process.exitCode = killed === results.length ? 0 : 1;

// Phase 21G.1 — the assignment composer's state, extracted unchanged from AssignmentsPanel: where the content comes from (the open
// exam, a saved exam, the 791381 library), the library browser (search, category, preview, copy to the builder) and the form fields
// (class, title, instructions, window, attempts, duration, policy, publish). The create request itself stays with the workspace
// controller, which owns the list and the busy state.
import { useEffect, useMemo, useRef, useState } from "react";
import { TYPE_SUGGESTIONS, type AssignmentType } from "./assignmentType";
import { libraryAssignmentType, libraryTypeNote } from "./libraryAssignmentType";
import { BUILTIN_TEMPLATES, appliedTemplateNote, teacherTemplateOf, templateFromForm, type AssignmentTemplate } from "./assignmentTemplates";
import type { AttemptPolicy } from "./attemptPolicy";
import type { ResultsRelease } from "./resultsRelease";
import type { LatePolicy } from "./latePolicy";
import { assignmentWindowIssues } from "./assignmentWindow";
import { filterLibraryCatalog, catalogCategories, type LibraryCatalogItem } from "../examLibrary";
import { examHasQuestions, examQuestionCount } from "../examTypes";
import { localDate, type AssignmentsApi } from "./assignmentsApi";
import type { Classroom, Exam, SavedExam, SourceMode } from "./types";

export const DEFAULT_INSTRUCTIONS = "أجب عن جميع الأسئلة واقرأ التعليمات جيدًا قبل البدء.";

type ComposerDeps = {
  api: AssignmentsApi;
  current: Exam | null;
  active: Classroom[];
  onCopyLibraryExamToBuilder?: (examSnapshot: Exam, title: string) => void;
  setError: (v: string) => void;
  setNotice: (v: string) => void;
  /** Tadris+ P8-B1 — the sources the teacher's access allows (absent → all, as before). `own`: «امتحاناتي»; `saved`: the list of
   *  saved exams may be read; `library`: «المكتبة الرسمية». */
  sources?: { own: boolean; saved: boolean; library: boolean };
};

export function useAssignmentComposer({ api, current, active, onCopyLibraryExamToBuilder, setError, setNotice, sources = { own: true, saved: true, library: true } }: ComposerDeps) {
  // Phase 21G.6 — the target classes (one copy of the assignment per class, D4). The first active class is chosen once, when the
  // classes arrive; after that only the teacher (or a finished create) changes the selection — it is never re-filled behind them.
  const [classIds, setClassIds] = useState<string[]>([]), classDefaulted = useRef(false);
  const [title, setTitle] = useState(""), [instructions, setInstructions] = useState(DEFAULT_INSTRUCTIONS);
  const [openAt, setOpenAt] = useState(localDate(0)), [dueAt, setDueAt] = useState(localDate(72));
  const [maxAttempts, setMaxAttempts] = useState(1), [durationMinutes, setDurationMinutes] = useState(0), [attemptPolicy, setAttemptPolicy] = useState<AttemptPolicy>("continuous"), [resultsRelease, setResultsRelease] = useState<ResultsRelease>("immediate");
  const [publish, setPublish] = useState(false);
  // P4 — the optional type; picking one applies its suggested settings to the form (owner decision: «اختبار» → one attempt, results
  // after the due date). The note says what changed; the teacher can change any of it in the later steps.
  const [assignmentType, setAssignmentTypeState] = useState<AssignmentType | "">(""), [typeNote, setTypeNote] = useState("");
  // P4 (owner request: link the type to library items) — where the type came from: the teacher's own choice always wins (also
  // «بدون نوع»); a library item sets it only while the teacher has not chosen, and moving to the teacher's own content clears it.
  const typeOrigin = useRef<"" | "teacher" | "library">(""), libraryType = useRef<AssignmentType | "">("");
  function applyType(v: AssignmentType | "", why = "") {
    setAssignmentTypeState(v);
    const s = v ? TYPE_SUGGESTIONS[v] : undefined;
    if (s) { setMaxAttempts(s.maxAttempts); setResultsRelease(s.resultsRelease); }
    setTypeNote([why, s ? s.note : ""].filter(Boolean).join(" "));
  }
  function setAssignmentType(v: AssignmentType | "") { typeOrigin.current = "teacher"; applyType(v); }
  function typeFromLibrary(v: AssignmentType | "") {
    libraryType.current = v;
    if (typeOrigin.current === "teacher") return;
    if (v) { typeOrigin.current = "library"; applyType(v, libraryTypeNote(v)); }
    else if (typeOrigin.current === "library") { typeOrigin.current = ""; applyType(""); }
  }
  function leaveLibraryType() { if (typeOrigin.current === "library") { typeOrigin.current = ""; applyType(""); } }
  const [latePolicy, setLatePolicy] = useState<LatePolicy | null>(null);   // D5 (item 10) — off by default
  // P5 — «ابدأ من قالب»: the built-in templates and the teacher's own (read once, when the create form first opens). Applying one
  // sets the type (as the teacher's choice: a library item never replaces it) and every setting and the instructions; the content,
  // the classes and the title are never touched.
  const [teacherTemplates, setTeacherTemplates] = useState<AssignmentTemplate[]>([]), [templatesState, setTemplatesState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [templateMax, setTemplateMax] = useState(30), [templateBusy, setTemplateBusy] = useState(""), [appliedTemplateId, setAppliedTemplateId] = useState(""), [templateNote, setTemplateNote] = useState("");
  async function loadTemplates() {
    if (templatesState === "loading" || templatesState === "ready") return;
    setTemplatesState("loading");
    try {
      const r = await api<{ items?: unknown[]; max?: number }>("/api/assignment-templates", { method: "POST", body: JSON.stringify({ action: "list" }) });
      setTeacherTemplates((r.items || []).map(teacherTemplateOf).filter((t): t is AssignmentTemplate => !!t));
      if (typeof r.max === "number" && r.max > 0) setTemplateMax(r.max);
      setTemplatesState("ready");
    } catch { setTemplatesState("error"); }
  }
  function applyTemplate(t: AssignmentTemplate) {
    typeOrigin.current = "teacher"; setAssignmentTypeState(t.assignmentType); setTypeNote("");
    setOpenAt(localDate(0)); setDueAt(t.dueAfterHours ? localDate(t.dueAfterHours) : "");
    setMaxAttempts(t.maxAttempts); setDurationMinutes(t.durationMinutes); setAttemptPolicy(t.attemptPolicy); setResultsRelease(t.resultsRelease);
    setLatePolicy(t.dueAfterHours ? t.latePolicy : null); setInstructions(t.instructions);
    setAppliedTemplateId(t.id); setTemplateNote(appliedTemplateNote(t));
  }
  async function saveTemplate(name: string): Promise<boolean> {
    if (templateBusy || !name.trim()) return false;
    setTemplateBusy("save"); setError(""); setNotice("");
    try {
      const template = templateFromForm(name, { assignmentType, openAt, dueAt, maxAttempts, durationMinutes, attemptPolicy, resultsRelease, latePolicy, instructions });
      const r = await api<{ item?: unknown }>("/api/assignment-templates", { method: "POST", body: JSON.stringify({ action: "create", template }) });
      const saved = teacherTemplateOf(r.item);
      if (saved) setTeacherTemplates(x => [saved, ...x.filter(y => y.id !== saved.id)]);
      setNotice("✓ حُفظ القالب «" + template.name + "». ستجده في «ابدأ من قالب» عند إنشاء واجب جديد.");
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ القالب."); return false; } finally { setTemplateBusy(""); }
  }
  async function deleteTemplate(t: AssignmentTemplate) {
    if (templateBusy || t.builtin) return;
    setTemplateBusy(t.id); setError(""); setNotice("");
    try {
      await api("/api/assignment-templates", { method: "POST", body: JSON.stringify({ action: "delete", templateId: t.id }) });
      setTeacherTemplates(x => x.filter(y => y.id !== t.id));
      if (appliedTemplateId === t.id) setAppliedTemplateId("");
      setNotice("✓ حُذف القالب «" + t.name + "».");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حذف القالب."); } finally { setTemplateBusy(""); }
  }
  const [savedExams, setSavedExams] = useState<SavedExam[]>([]), [examSource, setExamSource] = useState(current ? "current" : ""), [savedExam, setSavedExam] = useState<Exam | null>(null), [examLoading, setExamLoading] = useState(false);
  const [sourceMode, setSourceMode] = useState<SourceMode>("mine");
  const [libraryCatalog, setLibraryCatalog] = useState<LibraryCatalogItem[]>([]), [libraryLoading, setLibraryLoading] = useState(false), [librarySearch, setLibrarySearch] = useState(""), [libraryCategory, setLibraryCategory] = useState(""), [librarySelectedId, setLibrarySelectedId] = useState(""), [libraryExam, setLibraryExam] = useState<Exam | null>(null);
  const [preview, setPreview] = useState<{ title: string; exam: Exam } | null>(null), [previewBusyId, setPreviewBusyId] = useState(""), [copyBusyId, setCopyBusyId] = useState("");

  const sourceExam = sourceMode === "library" ? libraryExam : (examSource === "current" ? current : savedExam);
  useEffect(() => { if (!classDefaulted.current && active[0]) { classDefaulted.current = true; setClassIds([active[0].classId]); } }, [active]);
  const toggleClass = (id: string) => setClassIds(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]));
  const setAllClasses = (on: boolean) => setClassIds(on ? active.map(c => c.classId) : []);
  useEffect(() => { if (current && examSource === "" && examHasQuestions(current)) setExamSource("current"); }, [current, examSource]);

  async function loadSavedExams() {
    // Tadris+ P8-B1 — without «امتحاناتي» the composer starts on the library (this runs with the workspace's first load / refresh).
    if (!sources.own || !sources.saved) { setSavedExams([]); if (!sources.own && sources.library && sourceMode === "mine") void switchSourceMode("library"); return; }
    try { const r = await api<{ exams: SavedExam[] }>("/api/saved-exams"); setSavedExams(r.exams || []); } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل الامتحانات المحفوظة."); }
  }
  async function chooseExam(value: string) {
    setExamSource(value); setSavedExam(null); setError(""); setNotice(""); leaveLibraryType();
    if (!value) { return; }
    if (value === "current") {
      if (current?.title) setTitle(current.title);
      return;
    }
    const meta = savedExams.find(x => x.blobName === value);
    setExamLoading(true);
    try {
      const r = await api<{ exam: Exam }>("/api/saved-exams", { method: "POST", body: JSON.stringify({ action: "load", blobName: value }) });
      setSavedExam(r.exam || null); setTitle(String(r.exam?.title || meta?.title || "")); setNotice("✓ تم اختيار الامتحان المحفوظ.");
    } catch (e) { setExamSource(""); setError(e instanceof Error ? e.message : "تعذر فتح الامتحان المحفوظ."); } finally { setExamLoading(false); }
  }
  async function switchSourceMode(mode: SourceMode) {
    setSourceMode(mode); setError(""); setNotice("");
    if (mode === "library") { if (librarySelectedId && libraryType.current) typeFromLibrary(libraryType.current); } else leaveLibraryType();
    if (mode === "library" && !libraryCatalog.length && !libraryLoading) {
      setLibraryLoading(true);
      try { const r = await api<{ catalog: LibraryCatalogItem[] }>("/api/exam-library"); setLibraryCatalog(r.catalog || []); }
      catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل المكتبة الرسمية."); }
      finally { setLibraryLoading(false); }
    }
  }
  async function chooseLibraryItem(it: LibraryCatalogItem) {
    if (!it.publishable || examLoading) return;
    setLibrarySelectedId(it.libraryItemId); setLibraryExam(null); setError(""); setNotice("");
    setExamLoading(true);
    try {
      const r = await api<{ item: { examSnapshot: Exam; activityType?: string } }>("/api/exam-library/" + encodeURIComponent(it.libraryItemId));
      setLibraryExam(r.item?.examSnapshot || null); setTitle(String(r.item?.examSnapshot?.title || it.title || "")); setNotice("✓ تم اختيار «" + it.title + "» من المكتبة الرسمية.");
      typeFromLibrary(r.item?.examSnapshot ? libraryAssignmentType(r.item) : "");
    } catch (e) { setLibrarySelectedId(""); typeFromLibrary(""); setError(e instanceof Error ? e.message : "تعذر فتح عنصر المكتبة."); } finally { setExamLoading(false); }
  }
  // Preview reuses the ONE faithful renderer (ExamPreview), whose toSafePreviewExam() deep-scrubs every grading secret from the
  // whole exam (sections / cover / parts / fields / options) — so previewing any item (including needs_review ones) is safe and never
  // reveals answers, and structured exams keep their sections / cover instead of being flattened.
  async function openPreview(it: LibraryCatalogItem) {
    if (previewBusyId) return;
    setPreviewBusyId(it.libraryItemId); setError("");
    try {
      const r = await api<{ item: { examSnapshot: Exam } }>("/api/exam-library/" + encodeURIComponent(it.libraryItemId));
      setPreview({ title: it.title, exam: (r.item?.examSnapshot || {}) as Exam });
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر فتح المعاينة."); } finally { setPreviewBusyId(""); }
  }
  async function copyLibraryItem(it: LibraryCatalogItem) {
    if (!onCopyLibraryExamToBuilder || copyBusyId) return;
    setCopyBusyId(it.libraryItemId); setError(""); setNotice("");
    try {
      const r = await api<{ item: { examSnapshot: Exam; answerKeys?: boolean } }>("/api/exam-library/" + encodeURIComponent(it.libraryItemId));
      // Tadris+ P6-A — an item served WITHOUT its answer keys is never copied into the builder (it would lose its answers).
      if (r.item?.answerKeys === false) { setError("نسخ امتحان المكتبة إلى الباني يحتاج صلاحية «رؤية مفاتيح الإجابة». تواصل مع إدارة المنصة."); return; }
      if (r.item?.examSnapshot) onCopyLibraryExamToBuilder(r.item.examSnapshot, it.title);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر نسخ العنصر إلى الباني."); } finally { setCopyBusyId(""); }
  }
  const libraryFiltered = useMemo(() => filterLibraryCatalog(libraryCatalog, { search: librarySearch, category: libraryCategory }), [libraryCatalog, librarySearch, libraryCategory]);
  const libraryCats = useMemo(() => catalogCategories(libraryCatalog), [libraryCatalog]);
  const sourceCount = examQuestionCount(sourceExam);
  const windowIssues = assignmentWindowIssues(openAt, dueAt);

  return {
    fields: { classIds, setClassIds, toggleClass, setAllClasses, title, setTitle, instructions, setInstructions, openAt, setOpenAt, dueAt, setDueAt, maxAttempts, setMaxAttempts, durationMinutes, setDurationMinutes, attemptPolicy, setAttemptPolicy, resultsRelease, setResultsRelease, latePolicy, setLatePolicy, publish, setPublish, assignmentType, setAssignmentType, typeNote },
    source: { sourceMode, switchSourceMode, sources, sourceExam, sourceCount, current, hasCurrent: !!(current && examHasQuestions(current)), savedExams, examSource, chooseExam, examLoading, loadSavedExams },
    library: { libraryLoading, libraryFiltered, libraryCats, librarySearch, setLibrarySearch, libraryCategory, setLibraryCategory, librarySelectedId, chooseLibraryItem, openPreview, previewBusyId, copyLibraryItem: onCopyLibraryExamToBuilder ? copyLibraryItem : undefined, copyBusyId },
    templates: { builtin: BUILTIN_TEMPLATES, mine: teacherTemplates, state: templatesState, max: templateMax, busy: templateBusy, appliedId: appliedTemplateId, note: templateNote, load: loadTemplates, apply: applyTemplate, save: saveTemplate, remove: deleteTemplate },
    preview, closePreview: () => setPreview(null),
    // The chosen content, previewed by the ONE faithful renderer (ExamPreview scrubs every grading secret).
    previewSelected: () => { if (sourceExam) setPreview({ title: String(sourceExam.title || title), exam: sourceExam }); },
    windowIssues
  };
}
export type AssignmentComposerState = ReturnType<typeof useAssignmentComposer>;

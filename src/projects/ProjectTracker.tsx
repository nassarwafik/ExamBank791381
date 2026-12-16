import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { trackerGet } from "./api";
import ProjectDashboard from "./ProjectDashboard";
import ProjectStudentCards from "./ProjectStudentCards";
import ProjectStudentDetail from "./ProjectStudentDetail";
import ProjectAnalytics from "./ProjectAnalytics";
import ProjectStageSettings from "./ProjectStageSettings";
import ProjectBulkReview from "./ProjectBulkReview";
import ActionMenu from "../ui/ActionMenu";
import EmptyState from "../ui/EmptyState";
import { useConfirm } from "../ui/useConfirm";
import StatusBadge from "../ui/StatusBadge";
import { IconDashboard, IconStudents, IconReports, IconEdit, IconRefresh, IconLock, IconCheck } from "../icons";
import type { ProjectClass, StudentFilter, TrackMeta } from "./types";
import type { ClassAttention } from "./projectAttention";
import type { BulkMode } from "./ProjectBulkReview";
import type { ProjectDrillTarget, ProjectEvaluationQueueView, ProjectStudentRef } from "./drillTarget";
import "../projects-pro.css";
import "./projects-cards.css";
import { projectLook } from "./projectLook";
import ProjectIcon from "./projectIcons";
import { useCan } from "../shell/teacherAccessContext";

export type ProjectView = "dashboard" | "students" | "bulk" | "analytics" | "settings";
type Props = {
  token: string; projectCode: string;
  /** Called after a successful mutation that can change global ready-for-review counts (status change, template
   * update, project reset) so App re-reads its aggregated projects-summary. Never for note-only updates. */
  onReadyChanged?: () => void;
  /** Phase 9D — App's transient drill target (a Today Hub evaluation row). Applied ONLY after this project's class list
   * has loaded and the class exists in it; a target for another project is ignored; null = normal tracker. */
  drillTarget?: ProjectDrillTarget | null;
  /** Phase 9F — App's evaluation queue session view (position + neighbours); shown ONLY while the open student is in
   * Evaluation Focus Mode. Moves and completion reports go back to App (the single owner of the session). */
  evaluationQueue?: ProjectEvaluationQueueView | null;
  onEvaluationQueueMove?: (dir: -1 | 1) => void;
  onEvaluationQueueComplete?: (ref: ProjectStudentRef) => void;
  /** A manual student open / view change / class change left the drill flow (App ends the session). */
  onEvaluationFocusExit?: () => void;
  /** Phase 9G — the final-session panel's «العودة إلى لوحة اليوم» (App ends the session and shows the dashboard). */
  onEvaluationQueueFinish?: () => void;
  /** 9G review — «العودة إلى آخر طالب في الجلسة»: open the queue's terminal item directly (App, fresh drill seq). */
  onEvaluationQueueReturnToTerminal?: () => void;
  /** Phase P6 — what waits per active class of THIS project (App's projects-summary read): stages ready for review and
   * the students' own marks awaiting confirmation. Shown in the class selector and on «التقييم الجماعي». */
  attentionByClass?: Record<string, ClassAttention>;
};

// Phase P6 — «3 بانتظار الفحص · 2 حدّدها الطلاب» (empty when nothing waits).
function attentionText(a: ClassAttention | undefined): string {
  if (!a) return "";
  const parts: string[] = [];
  if (a.ready > 0) parts.push(a.ready + " بانتظار الفحص");
  if (a.selfReported > 0) parts.push(a.selfReported + " حدّدها الطلاب");
  return parts.join(" · ");
}

const VIEWS: { key: ProjectView; label: string; icon: (size: number) => React.ReactNode }[] = [
  { key: "dashboard", label: "لوحة المشروع", icon: s => <IconDashboard size={s} /> },
  { key: "students", label: "تقدّم الطلاب", icon: s => <IconStudents size={s} /> },
  { key: "bulk", label: "التقييم الجماعي", icon: s => <IconCheck size={s} /> },
  { key: "analytics", label: "الإحصائيات", icon: s => <IconReports size={s} /> },
  { key: "settings", label: "إعداد المراحل", icon: s => <IconEdit size={s} /> }
];

/**
 * Project workspace (UX-6a): ONE compact toolbar (project context, labelled class selector, read-only
 * badge, aria-pressed view switch, overflow refresh) above the selected view. The shell owns the page
 * title and breadcrumb, so there is no hero and no extra h1 here. Request model is unchanged: classes once
 * per project, then the resource of the current view for the selected class; the student list stays mounted
 * (hidden) while a student profile is open, so returning re-reads it only after a mutation.
 */
export default function ProjectTracker({ token, projectCode, onReadyChanged, drillTarget = null, evaluationQueue = null, onEvaluationQueueMove, onEvaluationQueueComplete, onEvaluationFocusExit, onEvaluationQueueFinish, onEvaluationQueueReturnToTerminal, attentionByClass = {} }: Props) {
  const [classes, setClasses] = useState<ProjectClass[]>([]);
  // The project whose class list `classes` currently holds ("" until the first successful read). A drill target is
  // validated ONLY against a list loaded for the SAME project, and a stale classes response (an earlier project) is
  // dropped by the request sequence below, so it can neither repopulate the selector nor apply an older target.
  const [classesFor, setClassesFor] = useState("");
  const classesSeq = useRef(0);
  const appliedDrillSeq = useRef(0);
  const [classId, setClassId] = useState("");
  const [view, setView] = useState<ProjectView>("dashboard");
  // Phase P6 — the review mode «التقييم الجماعي» opens on when reached from a dashboard shortcut (else its own default).
  const [bulkMode, setBulkMode] = useState<BulkMode | null>(null);
  // PC6 — the filter «تقدّم الطلاب» opens on when reached from a dashboard figure (else «الكل», as before).
  const [studentsFilter, setStudentsFilter] = useState<StudentFilter>("all");
  const focusStudentsOnOpen = useRef(false);
  const [title, setTitle] = useState("");
  const [tracks, setTracks] = useState<TrackMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openStudentId, setOpenStudentId] = useState("");
  // Phase P4 — the student list as the teacher sees it (order, filter, search), for the profile's «السابق / التالي».
  const [listedStudents, setListedStudents] = useState<{ studentId: string; displayName: string }[]>([]);
  const onListedStudents = useCallback((list: { studentId: string; displayName: string }[]) => setListedStudents(list), []);
  // Phase 9E — Evaluation Focus Mode: the drill `seq` that opened the current student (0 = the student was opened by
  // hand, or the focus was cleared by ordinary navigation: class / view / project change, manual open, back).
  const [evaluationFocusSeq, setEvaluationFocusSeq] = useState(0);
  const [viewNonce, setViewNonce] = useState(0);
  const [studentsNonce, setStudentsNonce] = useState(0);
  const studentsDirty = useRef(false);
  const studentOpener = useRef<HTMLElement | null>(null);
  const focusStudentsPending = useRef(false);
  const contextRef = useRef<HTMLDivElement | null>(null);
  const studentsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  // Phase P-1 (B5) — unsaved «إعداد المراحل» edits: changing the class, the view or refreshing asks first instead of
  // silently discarding them; closing / reloading the tab gets the browser's own warning.
  const [settingsDirty, setSettingsDirty] = useState(false);
  const onSettingsDirty = useCallback((d: boolean) => setSettingsDirty(d), []);
  // Phase P4 — unsaved scores in «جدول العلامات» are guarded the same way.
  const [gridDirty, setGridDirty] = useState(false);
  const onGridDirty = useCallback((d: boolean) => setGridDirty(d), []);
  const unsaved = settingsDirty || gridDirty;
  const { confirm, confirmDialog } = useConfirm();
  // Runs `action` at once when nothing is unsaved (unchanged synchronous behaviour); otherwise only after the teacher
  // chooses to discard the edits.
  function afterSettingsGuard(action: () => void) {
    if (!unsaved) { action(); return; }
    const message = settingsDirty ? "لديك تعديلات غير محفوظة في إعداد المراحل. هل تريد تجاهلها؟" : "في «جدول العلامات» علامات لم تُحفظ بعد. هل تريد تجاهلها؟";
    void confirm({ title: "تعديلات غير محفوظة", message, confirmLabel: "تجاهل التعديلات", cancelLabel: "متابعة التعديل", tone: "danger" })
      .then(ok => { if (ok) { setSettingsDirty(false); setGridDirty(false); action(); } });   // the grid reports again if it stays mounted
  }
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  async function loadClasses() {
    const seq = ++classesSeq.current, code = projectCode;
    setLoading(true); setError("");
    try {
      const r = await trackerGet<{ classes: ProjectClass[]; title: string; tracks: TrackMeta[] }>(token, code, "classes");
      if (seq !== classesSeq.current) return;                                   // a newer read (another project) superseded this one
      const list = r.classes || [];
      setClasses(list); setClassesFor(code); setTitle(r.title || ""); setTracks(r.tracks || []);
      if (!classId || !list.some(c => c.classId === classId)) {
        const first = list.find(c => c.status === "active") || list[0];
        setClassId(first ? first.classId : "");
      }
    } catch (e) { if (seq === classesSeq.current) setError(e instanceof Error ? e.message : "تعذر تحميل صفوف المشروع."); }
    finally { if (seq === classesSeq.current) setLoading(false); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setView("dashboard"); setOpenStudentId(""); setEvaluationFocusSeq(0); void loadClasses(); }, [projectCode]);
  // Forward transition (hub → workspace): focus lands on the workspace context.
  useEffect(() => { contextRef.current?.focus(); }, [projectCode]);
  // Phase 9D — apply App's drill target exactly once per `seq`, and only when: it names THIS project, the class list
  // was loaded for THIS project (so it runs AFTER the projectCode reset above, never before it), and the class is in
  // that list. Then: select the class, switch to «تقدّم الطلاب», open the student — the SAME state the teacher reaches
  // by hand, so ProjectStudentDetail (and the server's membership check) behave exactly as usual. A target for another
  // project waits (App will change projectCode); an unknown class is consumed without opening anything.
  useEffect(() => {
    if (!drillTarget || drillTarget.seq === appliedDrillSeq.current) return;
    if (drillTarget.projectCode !== projectCode || classesFor !== projectCode) return;
    appliedDrillSeq.current = drillTarget.seq;
    if (!classes.some(c => c.classId === drillTarget.classId)) return;
    studentsDirty.current = false; studentOpener.current = null;
    setClassId(drillTarget.classId); setView("students"); setOpenStudentId(drillTarget.studentId);
    setEvaluationFocusSeq(drillTarget.seq);                                    // 9E: this student was opened for evaluation
  }, [drillTarget, projectCode, classesFor, classes]);

  // 9E/9F — leaving the drill flow by hand: no focus mode for what follows, and App ends the evaluation session.
  function leaveFocusFlow() { if (evaluationFocusSeq) onEvaluationFocusExit?.(); setEvaluationFocusSeq(0); }
  function changeClass(next: string) { setClassId(next); setOpenStudentId(""); setBulkMode(null); leaveFocusFlow(); studentsDirty.current = false; }
  function changeView(next: ProjectView) { setView(next); setOpenStudentId(""); setBulkMode(null); setStudentsFilter("all"); leaveFocusFlow(); studentsDirty.current = false; }
  // Phase P6 — a dashboard shortcut: «التقييم الجماعي» on the list that waits (ready stages, or the students' own marks).
  function openBulk(mode: BulkMode) { changeView("bulk"); setBulkMode(mode); }
  // PC6 — a dashboard figure: «تقدّم الطلاب» on the list it counts; focus lands on the list's heading (a forward transition).
  function openStudentsFiltered(filter: StudentFilter) { changeView("students"); setStudentsFilter(filter); focusStudentsOnOpen.current = true; }
  useEffect(() => {
    if (view !== "students" || !focusStudentsOnOpen.current) return;
    focusStudentsOnOpen.current = false;
    studentsHeadingRef.current?.focus();
  }, [view]);
  function openStudent(studentId: string, trigger?: HTMLElement | null) {
    studentOpener.current = trigger instanceof HTMLElement ? trigger : null;
    studentsDirty.current = false;
    onEvaluationFocusExit?.();                                                 // a manual open is never Evaluation Focus Mode → the session ends
    setEvaluationFocusSeq(0);
    setOpenStudentId(studentId);
  }
  // Phase P4 — «الطالب السابق / التالي» outside Evaluation Focus Mode: the next profile of the SAME list. A mutation made
  // in the previous profile still re-reads the list on the way back (studentsDirty is kept); back focus lands on the
  // list heading (the original opener belongs to another student).
  function openSibling(studentId: string) {
    studentOpener.current = null;
    setEvaluationFocusSeq(0);
    setOpenStudentId(studentId);
  }
  const siblingIndex = listedStudents.findIndex(s => s.studentId === openStudentId);
  const siblings = siblingIndex < 0 ? null : { previous: listedStudents[siblingIndex - 1] || null, next: listedStudents[siblingIndex + 1] || null, position: siblingIndex + 1, total: listedStudents.length };
  function closeStudent() {
    setOpenStudentId(""); setEvaluationFocusSeq(0);
    focusStudentsPending.current = true;
    if (studentsDirty.current) { studentsDirty.current = false; setStudentsNonce(n => n + 1); }
  }
  // Back transition: focus returns to the original "فتح ملف الطالب" when it is still mounted, otherwise the
  // students heading (the list stays mounted while the profile is open, so the opener usually survives).
  useEffect(() => {
    if (openStudentId || !focusStudentsPending.current) return;
    focusStudentsPending.current = false;
    const el = studentOpener.current; studentOpener.current = null;
    if (el && el.isConnected) el.focus(); else studentsHeadingRef.current?.focus();
  }, [openStudentId]);

  const activeClasses = useMemo(() => classes.filter(c => c.status === "active"), [classes]);
  const archivedClasses = useMemo(() => classes.filter(c => c.status === "archived"), [classes]);
  const selected = useMemo(() => classes.find(c => c.classId === classId) || null, [classes, classId]);
  const readOnly = selected?.status === "archived";
  // Tadris+ P8-B1b — every write of /api/project-tracker needs projects.tracker.manage: without it the workspace is read only (the
  // group evaluation and the stage settings are not offered; the dashboard has no shortcuts into them). Presentation only.
  const manage = useCan()("projects.tracker.manage");
  const views = manage ? VIEWS : VIEWS.filter(v => v.key !== "bulk" && v.key !== "settings");
  const locked = readOnly || !manage;
  const trackNames = tracks.map(t => t.title).join(" · ");
  const look = projectLook(projectCode);
  const selectedAttention = attentionByClass[classId];
  const classWaiting = selectedAttention && !readOnly ? selectedAttention.ready + selectedAttention.selfReported : 0;

  return (
    <section className="eb-project-workspace">
      <div className="eb-project-toolbar" role="region" aria-label="مساحة عمل المشروع" ref={contextRef} tabIndex={-1}>
        {/* PC3 — the project's round topic cover in its tone (the hub card's look); the text is unchanged. */}
        <div className="eb-project-context eb-pc-context" data-tone={look.tone}>
          <span className="eb-pc-context-cover" aria-hidden="true"><ProjectIcon icon={look.icon} size={22} /></span>
          <div className="eb-pc-context-text">
            <p className="eb-project-context-title"><strong>{title || "مشروع " + projectCode}</strong><span className="eb-project-context-code">الرمز {projectCode}</span></p>
            {trackNames && <p className="eb-project-context-tracks">{trackNames}</p>}
          </div>
        </div>
        <div className="eb-project-toolbar-controls">
          <label className="eb-field-inline eb-project-class-field">الصف
            <select value={classId} onChange={e => { const next = e.target.value; afterSettingsGuard(() => changeClass(next)); }} disabled={!classes.length}>
              {!classes.length && <option value="">—</option>}
              {activeClasses.length > 0 && (
                <optgroup label="الصفوف النشطة">
                  {activeClasses.map(c => { const waiting = attentionText(attentionByClass[c.classId]); return <option key={c.classId} value={c.classId}>{c.name} — {c.schoolYear}{waiting ? " (" + waiting + ")" : ""}</option>; })}
                </optgroup>
              )}
              {archivedClasses.length > 0 && (
                <optgroup label="السنوات السابقة / الصفوف المؤرشفة">
                  {archivedClasses.map(c => <option key={c.classId} value={c.classId}>{c.name} — {c.schoolYear} (مؤرشف)</option>)}
                </optgroup>
              )}
            </select>
          </label>
          {readOnly && <StatusBadge tone="warn" className="eb-project-readonly"><IconLock size={14} aria-hidden="true" />مؤرشف — للقراءة فقط</StatusBadge>}
          <div className="eb-segmented eb-project-views" role="group" aria-label="أقسام المشروع">
            {views.map(v => (
              <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => { if (v.key !== view || v.key === "students") afterSettingsGuard(() => changeView(v.key)); }} disabled={!classId}>{v.icon(16)}<span>{v.label}</span>{v.key === "bulk" && classWaiting > 0 && <span className="eb-view-count" aria-label={attentionText(selectedAttention)}>{classWaiting}</span>}</button>
            ))}
          </div>
          <ActionMenu label="المزيد من إجراءات المشروع">
            <button type="button" className="eb-menu-item" onClick={() => afterSettingsGuard(() => { void loadClasses(); setViewNonce(n => n + 1); })} disabled={loading}><IconRefresh size={16} />تحديث</button>
          </ActionMenu>
        </div>
      </div>

      {error && <div className="platform-error assignment-inline-message" role="alert">{error} <button type="button" className="eb-button is-small" onClick={() => void loadClasses()}>إعادة المحاولة</button></div>}
      {loading && !classes.length && !error && <p className="eb-muted" role="status">جارٍ تحميل صفوف المشروع...</p>}

      {!loading && !error && !classes.length ? (
        <EmptyState title="لا يوجد صف مرتبط بهذا المشروع بعد." description={"فعّل المشروع (" + projectCode + ") للصف من صفحة «الصفوف والطلاب»."} />
      ) : classId && tracks.length > 0 ? (
        <div className="eb-project-body" key={viewNonce}>
          {view === "dashboard" && <ProjectDashboard token={token} projectCode={projectCode} classId={classId} tracks={tracks} readOnly={locked} onOpenBulk={openBulk} onOpenStudents={openStudentsFiltered} />}
          {view === "students" && (
            <>
              <div hidden={!!openStudentId}>
                <ProjectStudentCards token={token} projectCode={projectCode} classId={classId} tracks={tracks} initialFilter={studentsFilter} reloadNonce={studentsNonce} headingRef={studentsHeadingRef} onOpenStudent={openStudent} onVisibleChange={onListedStudents} />
              </div>
              {openStudentId && (
                <ProjectStudentDetail token={token} projectCode={projectCode} classId={classId} studentId={openStudentId} tracks={tracks}
                  onBack={closeStudent} onChanged={() => { studentsDirty.current = true; }} onReadyChanged={onReadyChanged} evaluationFocusSeq={evaluationFocusSeq}
                  siblings={evaluationFocusSeq ? null : siblings} onOpenSibling={openSibling}
                  evaluationQueue={evaluationFocusSeq ? evaluationQueue : null} onEvaluationQueueMove={onEvaluationQueueMove} onEvaluationQueueFinish={onEvaluationQueueFinish} onEvaluationQueueReturnToTerminal={onEvaluationQueueReturnToTerminal}
                  onEvaluationComplete={onEvaluationQueueComplete ? () => onEvaluationQueueComplete({ projectCode, classId, studentId: openStudentId }) : undefined} />
              )}
            </>
          )}
          {view === "bulk" && manage && <ProjectBulkReview key={bulkMode || "auto"} token={token} projectCode={projectCode} classId={classId} tracks={tracks} readOnly={!!readOnly} onReadyChanged={onReadyChanged} onDirtyChange={onGridDirty} initialMode={bulkMode} />}
          {view === "analytics" && <ProjectAnalytics token={token} projectCode={projectCode} classId={classId} tracks={tracks} />}
          {view === "settings" && manage && <ProjectStageSettings token={token} projectCode={projectCode} classId={classId} tracks={tracks} readOnly={!!readOnly} onReadyChanged={onReadyChanged} onDirtyChange={onSettingsDirty} />}
        </div>
      ) : null}
      {confirmDialog}
    </section>
  );
}

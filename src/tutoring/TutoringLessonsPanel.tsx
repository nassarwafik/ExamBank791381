import { useCallback, useEffect, useRef, useState } from "react";
import SectionHeader from "../ui/SectionHeader";
import EmptyState from "../ui/EmptyState";
import StatusBadge, { type BadgeTone } from "../ui/StatusBadge";
import { useConfirm } from "../ui/useConfirm";
import { useCan } from "../shell/teacherAccessContext";
import { isStaleEdit } from "../teacherFetch";
import { newRequestKey } from "../bank/bankQuestionModel";
import { IconPlus, IconEdit } from "../icons";
import LessonDialog, { type LessonDialogMode } from "./LessonDialog";
import StudentTimeline from "./StudentTimeline";   // Tadris+ TU4
import type { LessonRosterStudent } from "./LazyTutoringLessons";
import { type ClassAssignmentOption, type LessonFields, type LessonStatus, type TeacherLesson, cancelSeriesFrom, createLesson, linkAssignment, loadClassAssignments, loadLessons, setLessonStatus, shiftSeriesFrom, updateLesson } from "./tutoringApi";
import SeriesShiftDialog from "./SeriesShiftDialog";   // Tadris+ TU11
import { durationText, lessonsCount, lessonWhen } from "./lessonTime";
import type { LessonComposeTarget } from "./lessonCompose";
import { ASSIGNMENT_CREATE_CAPS } from "../assignments/assignmentCaps";
import "./tutoring.css";

// Tadris+ TU1 — «الحصص» of a tutoring class, for its teacher (docs/enterprise-individual-tutoring-tu-plan.md §3.2): plan a lesson, add
// the class's assignments to it as its tasks, finish it with a summary for the class and a note for each student, or cancel it. The
// server decides every rule (tenancy, class type, archive, revision); the buttons only mirror them.
const STATUS: Record<LessonStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: "مخطّطة", tone: "info" }, done: { label: "تمّت", tone: "success" }, cancelled: { label: "أُلغيت", tone: "neutral" }
};
const STALE_TEXT = "حُفظت نسخة أحدث من هذه الحصة من جهاز أو نافذة أخرى. حمّلنا النسخة الأحدث: راجعها ثم أعد المحاولة.";

type Load = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; lessons: TeacherLesson[] };
type Editing = { mode: LessonDialogMode; lesson: TeacherLesson | null } | null;

/** Tadris+ TU11 — the later lessons a series action on `lesson` would change: same series, later place, planned, time still ahead. */
export function laterPlannedInSeries(lessons: TeacherLesson[], lesson: TeacherLesson, nowMs = Date.now()): TeacherLesson[] {
  const s = lesson.series;
  if (!s) return [];
  return lessons.filter(l => l.lessonId !== lesson.lessonId && l.series?.seriesId === s.seriesId && l.series.index > s.index && l.status === "planned" && Date.parse(l.scheduledAt) > nowMs);
}

export default function TutoringLessonsPanel({ token, classroom, classActive, students, reviewRefreshKey, onOpenReview, onComposeForLesson }: {
  token: string; classroom: { classId: string; name: string }; classActive: boolean; students: LessonRosterStudent[];
  /** Tadris+ TU4 — changes when the grading page closes, so the timeline reloads; and the opener of an attempt's grading page. */
  reviewRefreshKey?: number; onOpenReview?: (assignmentId: string, studentId: string, attemptNumber: number) => void;
  /** Tadris+ TU6 — «مهمة جديدة لهذه الحصة»: opens the assignment wizard on this class; the created task joins this lesson. */
  onComposeForLesson?: (target: LessonComposeTarget) => void;
}) {
  const classId = classroom.classId;
  const can = useCan();
  const { confirm, confirmDialog } = useConfirm();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [assignments, setAssignments] = useState<ClassAssignmentOption[]>([]);
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [notice, setNotice] = useState("");
  const createKey = useRef("");
  const seriesKey = useRef<{ op: string; key: string }>({ op: "", key: "" });   // TU11: one key per series action, kept for a retry
  const [shifting, setShifting] = useState<TeacherLesson | null>(null);
  const keyFor = (op: string) => { if (seriesKey.current.op !== op) seriesKey.current = { op, key: newRequestKey() }; return seriesKey.current.key; };
  const manage = classActive && can("classes.class.manage");
  // TU6 — the shortcut needs both: changing the lesson (the link) and creating an assignment (the wizard). Presentation only; the server
  // decides each request.
  const compose = manage && !!onComposeForLesson && ASSIGNMENT_CREATE_CAPS.some(c => can(c));

  // Reads the class's lessons; an answer that arrives after the panel is gone is ignored (the panel is keyed by class).
  const fetchLessons = useCallback(() => {
    let live = true;
    const done = loadLessons(token, classId)
      .then(r => { if (live) setLoad({ status: "ready", lessons: r.lessons }); })
      .catch(e => { if (live) setLoad({ status: "error", error: e instanceof Error ? e.message : "تعذر تحميل الحصص." }); });
    return { done, cancel: () => { live = false; } };
  }, [token, classId]);
  const refresh = useCallback(() => fetchLessons().done, [fetchLessons]);
  useEffect(() => fetchLessons().cancel, [fetchLessons]);
  useEffect(() => {
    if (!manage || !can("assignments.assignment.view")) return;
    let live = true;
    loadClassAssignments(token, classId).then(list => { if (live) setAssignments(list); }).catch(() => { /* the task picker stays empty */ });
    return () => { live = false; };
  }, [token, classId, manage, can]);

  const replace = (lesson: TeacherLesson) => setLoad(l => l.status === "ready" ? { status: "ready", lessons: l.lessons.map(x => x.lessonId === lesson.lessonId ? lesson : x) } : l);

  async function run(work: () => Promise<string>) {
    if (busy) return;
    setBusy(true); setNotice("");
    try { setNotice(await work()); }
    catch (e) {
      if (isStaleEdit(e, "LESSON_STALE")) { await refresh(); setNotice(STALE_TEXT); }
      else setNotice(e instanceof Error ? e.message : "تعذر الحفظ.");
    } finally { setBusy(false); }
  }

  async function submitDialog(fields: LessonFields) {
    if (!editing || busy) return;
    const { mode, lesson } = editing;
    setBusy(true); setDialogError("");
    try {
      if (mode === "create") {
        if (!createKey.current) createKey.current = newRequestKey();
        const r = await createLesson(token, classId, fields, createKey.current);
        createKey.current = "";
        await refresh();
        setNotice(r.lessons && r.lessons.length > 1 ? "✓ أُنشئت " + lessonsCount(r.lessons.length) + "، واحدة كل أسبوع." : "✓ أُنشئت الحصة.");
      } else if (lesson) {
        let current = lesson;
        if (Object.keys(fields).length) current = (await updateLesson(token, classId, lesson.lessonId, lesson.revision, fields)).lesson;
        if (mode === "finish" && current.status !== "done") current = (await setLessonStatus(token, classId, lesson.lessonId, "done")).lesson;
        replace(current);
        setNotice(mode === "finish" ? "✓ انتهت الحصة. يرى الطلاب الملخص وملاحظاتهم الآن." : "✓ حُفظت الحصة.");
      }
      setEditing(null);
    } catch (e) {
      if (isStaleEdit(e, "LESSON_STALE")) { await refresh(); setEditing(null); setNotice(STALE_TEXT); }
      else setDialogError(e instanceof Error ? e.message : "تعذر الحفظ.");
    } finally { setBusy(false); }
  }

  async function changeStatus(lesson: TeacherLesson, status: LessonStatus) {
    if (status === "cancelled" && !(await confirm({ title: "إلغاء الحصة؟", message: "تبقى الحصة ومهامها محفوظة، ويراها الطلاب «أُلغيت». يمكنك إعادتها إلى «مخطّطة» لاحقًا.", confirmLabel: "إلغاء الحصة", cancelLabel: "رجوع" }))) return;
    await run(async () => { replace((await setLessonStatus(token, classId, lesson.lessonId, status)).lesson); return status === "cancelled" ? "✓ أُلغيت الحصة." : "✓ أُعيدت الحصة إلى «مخطّطة»."; });
  }
  async function cancelFrom(lesson: TeacherLesson) {
    const later = laterPlannedInSeries(lessons, lesson).length;
    const total = later + 1;
    if (!(await confirm({ title: "إلغاء هذه الحصة وما بعدها؟", message: "تُلغى " + (total === 2 ? "حصتان" : lessonsCount(total)) + " من هذه السلسلة: هذه الحصة والحصص المخطّطة بعدها. تبقى الحصص المنتهية كما هي، ويصل الطلاب إشعار. يمكنك إعادة أي حصة إلى «مخطّطة» لاحقًا.", confirmLabel: "إلغاء الحصص", cancelLabel: "رجوع" }))) return;
    await run(async () => {
      const r = await cancelSeriesFrom(token, classId, lesson.lessonId, keyFor("cancel:" + lesson.lessonId));
      seriesKey.current = { op: "", key: "" };
      await refresh();
      return r.changed > 1 ? "✓ أُلغيت " + lessonsCount(r.changed) + "." : "✓ أُلغيت الحصة.";
    });
  }
  async function shiftFrom(lesson: TeacherLesson, toAt: string) {
    if (busy) return;
    setBusy(true); setDialogError("");
    try {
      const r = await shiftSeriesFrom(token, classId, lesson.lessonId, lesson.scheduledAt, toAt, keyFor("shift:" + lesson.lessonId + ":" + toAt));
      seriesKey.current = { op: "", key: "" };
      await refresh();
      setShifting(null);
      setNotice(r.changed > 1 ? "✓ نُقلت " + lessonsCount(r.changed) + " إلى مواعيدها الجديدة." : "✓ نُقلت الحصة.");
    } catch (e) {
      if (isStaleEdit(e, "LESSON_STALE")) { await refresh(); setShifting(null); setNotice(STALE_TEXT); }
      else setDialogError(e instanceof Error ? e.message : "تعذر النقل.");
    } finally { setBusy(false); }
  }

  const toggleTask = (lesson: TeacherLesson, assignmentId: string, link: boolean) =>
    run(async () => { replace((await linkAssignment(token, classId, lesson.lessonId, assignmentId, link)).lesson); return link ? "✓ أُضيفت المهمة إلى الحصة." : "✓ أُزيلت المهمة من الحصة."; });

  const lessons = load.status === "ready" ? load.lessons : [];
  return (
    <section className="eb-tu-panel" aria-labelledby="eb-tu-panel-title">
      <SectionHeader level={2} id="eb-tu-panel-title" title="الحصص" count={load.status === "ready" ? lessons.length : undefined}
        description="خطّط الحصص، وأضف إليها مهامها من واجبات الصف، واكتب ملخّصًا بعد كل حصة."
        actions={manage ? <button type="button" className="eb-button is-primary is-small" onClick={() => { setDialogError(""); setEditing({ mode: "create", lesson: null }); }} disabled={busy}><IconPlus size={16} />حصة جديدة</button> : undefined} />
      {notice && <p className="platform-notice" role="status" aria-live="polite">{notice}</p>}
      {load.status === "loading" && <p className="eb-muted" role="status">جارٍ تحميل الحصص...</p>}
      {load.status === "error" && <div className="platform-error" role="alert">{load.error} <button type="button" className="eb-button is-quiet is-small" onClick={() => { setLoad({ status: "loading" }); void refresh(); }}>إعادة المحاولة</button></div>}
      {load.status === "ready" && !lessons.length && <EmptyState compact title="لا توجد حصص بعد." description={manage ? "أنشئ أول حصة لهذا الصف، ثم أضف إليها مهامها." : undefined} />}
      {lessons.length > 0 && <ol className="eb-tu-list">
        {lessons.map(lesson => {
          const linked = new Set(lesson.assignments.map(a => a.assignmentId));
          const addable = assignments.filter(a => !linked.has(a.assignmentId));
          const editable = manage && lesson.status !== "cancelled";
          return (
            <li key={lesson.lessonId} className={"eb-tu-lesson is-" + lesson.status}>
              <div className="eb-tu-lesson-head">
                <h3>{lesson.title}</h3>
                <StatusBadge tone={STATUS[lesson.status].tone}>{STATUS[lesson.status].label}</StatusBadge>
              </div>
              <p className="eb-tu-when">{lessonWhen(lesson.scheduledAt)}{lesson.durationMinutes ? " · " + durationText(lesson.durationMinutes) : ""}{lesson.series ? " · الحصة " + lesson.series.index + " من " + lesson.series.count + (lesson.series.everyWeeks === 2 ? " (كل أسبوعين)" : "") : ""}</p>
              {lesson.teacherNote && <p className="eb-tu-note"><strong>ملاحظتي: </strong>{lesson.teacherNote}</p>}
              <div className="eb-tu-tasks">
                <span className="eb-tu-label">المهام</span>
                {lesson.assignments.length === 0 && <span className="eb-muted">لا توجد مهام بعد.</span>}
                <ul>
                  {lesson.assignments.map(a => (
                    <li key={a.assignmentId} className="eb-chip">
                      {a.missing ? "واجب غير متاح" : a.title}{a.status === "draft" ? " (مسودة: لا يراها الطلاب)" : ""}
                      {editable && <button type="button" className="eb-tu-chip-remove" aria-label={"إزالة " + (a.title || "المهمة") + " من الحصة"} onClick={() => void toggleTask(lesson, a.assignmentId, false)} disabled={busy}>×</button>}
                    </li>
                  ))}
                </ul>
                {editable && compose && <button type="button" className="eb-button is-small eb-tu-new-task" onClick={() => onComposeForLesson?.({ classId, lessonId: lesson.lessonId, lessonTitle: lesson.title })} disabled={busy}><IconPlus size={16} />مهمة جديدة لهذه الحصة</button>}
                {editable && addable.length > 0 && <label className="eb-tu-add-task">
                  <span className="eb-visually-hidden">إضافة مهمة إلى {lesson.title}</span>
                  <select value="" onChange={e => { if (e.target.value) void toggleTask(lesson, e.target.value, true); }} disabled={busy}>
                    <option value="">+ إضافة مهمة من واجبات الصف</option>
                    {addable.map(a => <option key={a.assignmentId} value={a.assignmentId}>{a.title}{a.status === "draft" ? " (مسودة)" : ""}</option>)}
                  </select>
                </label>}
              </div>
              {lesson.status === "done" && (lesson.studentSummary || Object.keys(lesson.studentNotes).length > 0) && <div className="eb-tu-summary">
                {lesson.studentSummary && <p><strong>الملخص للطلاب: </strong>{lesson.studentSummary}</p>}
                {Object.keys(lesson.studentNotes).length > 0 && <p className="eb-muted">{Object.keys(lesson.studentNotes).length === 1 ? "ملاحظة لطالب واحد" : "ملاحظات لـ " + Object.keys(lesson.studentNotes).length + " طلاب"}</p>}
              </div>}
              {manage && <div className="eb-tu-actions">
                {lesson.status === "planned" && <>
                  <button type="button" className="eb-button is-primary is-small" onClick={() => { setDialogError(""); setEditing({ mode: "finish", lesson }); }} disabled={busy}>إنهاء الحصة</button>
                  <button type="button" className="eb-button is-small" onClick={() => { setDialogError(""); setEditing({ mode: "edit", lesson }); }} disabled={busy}><IconEdit size={16} />تعديل</button>
                  <button type="button" className="eb-button is-quiet is-small" onClick={() => void changeStatus(lesson, "cancelled")} disabled={busy}>إلغاء الحصة</button>
                  {lesson.series && Date.parse(lesson.scheduledAt) > Date.now() && <>
                    <button type="button" className="eb-button is-quiet is-small" onClick={() => { setDialogError(""); setShifting(lesson); }} disabled={busy}>نقل هذه الحصة وما بعدها</button>
                    {laterPlannedInSeries(lessons, lesson).length > 0 && <button type="button" className="eb-button is-quiet is-small" onClick={() => void cancelFrom(lesson)} disabled={busy}>إلغاء هذه الحصة وما بعدها</button>}
                  </>}
                </>}
                {lesson.status === "done" && <>
                  <button type="button" className="eb-button is-small" onClick={() => { setDialogError(""); setEditing({ mode: "finish", lesson }); }} disabled={busy}><IconEdit size={16} />تعديل الملخص والملاحظات</button>
                  <button type="button" className="eb-button is-quiet is-small" onClick={() => void changeStatus(lesson, "planned")} disabled={busy}>إعادة إلى «مخطّطة»</button>
                </>}
                {lesson.status === "cancelled" && <button type="button" className="eb-button is-quiet is-small" onClick={() => void changeStatus(lesson, "planned")} disabled={busy}>إعادة إلى «مخطّطة»</button>}
              </div>}
            </li>
          );
        })}
      </ol>}
      {load.status === "ready" && lessons.length > 0 && can("assignments.assignment.view") && <StudentTimeline token={token} classId={classId} className={classroom.name} students={students} refreshKey={reviewRefreshKey} onOpenReview={onOpenReview} />}
      {editing && <LessonDialog key={(editing.lesson?.lessonId || "new") + editing.mode} mode={editing.mode} lesson={editing.lesson} students={students} busy={busy} error={dialogError}
        onClose={() => { setEditing(null); setDialogError(""); }} onSubmit={fields => void submitDialog(fields)} />}
      {shifting && <SeriesShiftDialog lesson={shifting} following={laterPlannedInSeries(lessons, shifting).length} busy={busy} error={dialogError}
        onClose={() => { setShifting(null); setDialogError(""); }} onSubmit={toAt => void shiftFrom(shifting, toAt)} />}
      {confirmDialog}
    </section>
  );
}

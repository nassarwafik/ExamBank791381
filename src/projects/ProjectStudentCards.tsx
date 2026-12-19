import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { trackerGet, remindStudents } from "./api";
import { useConfirm } from "../ui/useConfirm";
import { filterStudentCards, fmtDate } from "./helpers";
import { stageStatusLabel, toneForTrack } from "./teacherPresentation";
import ProgressBar from "../ui/ProgressBar";
import ProgressRing from "../ui/ProgressRing";
import StatusBadge from "../ui/StatusBadge";
import EmptyState from "../ui/EmptyState";
import VisuallyHidden from "../ui/VisuallyHidden";
import { IconChevronBack } from "../icons";
import { cardLook, cardStateWithForm, formsByStudent, FORM_STATUS_TEXT, isStalled, remindSummary, sortStudentCards, STUDENT_SORTS, type CardForm, type StudentSort } from "./studentCardsView";
import "./studentCards.css";
import "./projects-cards.css";
import { nameInitials } from "./projectLook";
import { fmtGrade, projectRankVisual } from "./projectPerformance";
import type { StudentCard, StudentFilter, TrackMeta } from "./types";
import { useDevicePref, oneOf } from "../ui/devicePrefs";   // Tadris+ P8-B2b

type Props = {
  token: string; projectCode: string; classId: string; tracks: TrackMeta[];
  /** Bumped by the workspace when a student profile mutation means the list must be re-read. */
  reloadNonce?: number;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  onOpenStudent: (studentId: string, trigger: HTMLElement) => void;
  /** Phase P4 — the students as currently shown (filter + search applied, in order): the profile's «السابق / التالي». */
  onVisibleChange?: (students: { studentId: string; displayName: string }[]) => void;
  /** PC6 — the filter the list opens on (a dashboard figure); the teacher's chips change it as usual. */
  initialFilter?: StudentFilter;
};

const FILTERS: { key: StudentFilter; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "ready", label: "جاهزون للفحص" },
  { key: "self", label: "حدّدوا مراحل" },
  { key: "late", label: "متأخرون" },
  { key: "not_started", label: "لم يبدأوا" },
  { key: "complete", label: "مكتملون" },
  { key: "stale", label: "بلا تحديث" }
];
const DEFAULT_LATE_THRESHOLD = 40;
// Phase PN1 — the server's limit of student ids per «ذكّر» request.
const REMIND_BATCH = 200;

type StudentsView = "cards" | "table";
const STUDENTS_VIEWS = oneOf<StudentsView>(["cards", "table"]);

// The class's student cards for one project: ONE `students` read per class/project (and per explicit reload);
// search and filters are client-side over the already-loaded cards (zero requests). Card values are the
// exact API fields; nothing is recomputed here.
export default function ProjectStudentCards({ token, projectCode, classId, tracks, reloadNonce = 0, headingRef, onOpenStudent, onVisibleChange, initialFilter = "all" }: Props) {
  const [cards, setCards] = useState<StudentCard[]>([]);
  // The class's exam form per student (owner request 2026-12-17): empty when the project has no form, the class's form was
  // never opened, or the list could not be read — then the cards read exactly as before (stages only).
  const [forms, setForms] = useState<Map<string, CardForm>>(() => new Map());
  const [lateThreshold, setLateThreshold] = useState(DEFAULT_LATE_THRESHOLD);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StudentFilter>(initialFilter);
  // Phase P-5 — the teacher's order and view (cards or a compact table); both apply to the same filtered list.
  const [sort, setSort] = useState<StudentSort>("name");
  const [view, setView] = useDevicePref<StudentsView>("view.projectStudents", "cards", STUDENTS_VIEWS);   // Tadris+ P8-B2b — on this device
  // Phase P-1 — only the LATEST read may populate the cards: a slower response for a previously selected class is dropped.
  const seq = useRef(0);
  // Phase PN1 — the teacher's «ذكّر الطلاب»: a reminder (bell + an automatic message in the student's conversation) to the students
  // shown (one student is reminded from their profile, so each card keeps its one action). The server sends it only to a student who still has work left, at most once an hour; `remindNote` says
  // what happened. Not offered on a read-only (archived) class.
  const [readOnly, setReadOnly] = useState(false);
  const [reminding, setReminding] = useState("");
  const [remindNote, setRemindNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  async function load() {
    const mine = ++seq.current;
    setLoading(true); setError("");
    try {
      // The students response carries the class config so the "late" threshold is never hard-coded.
      // The form list is read alongside and never blocks the cards: a refusal (no form, not opened) or a failure is «no form».
      const formList = trackerGet<{ students?: unknown }>(token, projectCode, "exam-form-students", { classId }).catch(() => null);
      const r = await trackerGet<{ students: StudentCard[]; config?: { lateThreshold?: number }; readOnly?: boolean }>(token, projectCode, "students", { classId });
      const formRows = await formList;
      if (mine !== seq.current) return;
      setCards(r.students || []);
      setReadOnly(r.readOnly === true);
      setForms(formsByStudent(formRows));
      if (r.config && Number.isFinite(Number(r.config.lateThreshold))) setLateThreshold(Number(r.config.lateThreshold));
    } catch (e) { if (mine === seq.current) setError(e instanceof Error ? e.message : "تعذر تحميل الطلاب."); }
    finally { if (mine === seq.current) setLoading(false); }
  }
  // A new class / project starts with no cards (never the previous class's students); a reload keeps them until it lands.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setCards([]); setForms(new Map()); setRemindNote(null); }, [classId, projectCode]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [classId, projectCode, reloadNonce]);

  const visible = useMemo(() => sortStudentCards(filterStudentCards(cards, filter, search, lateThreshold, forms), sort), [cards, filter, search, lateThreshold, sort, forms]);
  useEffect(() => { onVisibleChange?.(visible.map(c => ({ studentId: c.studentId, displayName: c.displayName }))); }, [visible, onVisibleChange]);

  async function remind(studentIds: string[] | null) {
    setReminding("all"); setRemindNote(null);
    const total = { sent: 0, nothing: 0, alreadySent: 0, failed: 0 };
    try {
      // The whole class in one request; a filtered list in batches the server accepts (at most REMIND_BATCH ids each).
      const batches = studentIds ? Array.from({ length: Math.ceil(studentIds.length / REMIND_BATCH) }, (_, i) => studentIds.slice(i * REMIND_BATCH, (i + 1) * REMIND_BATCH)) : [null];
      for (const ids of batches) {
        const r = await remindStudents(token, projectCode, classId, ids);
        total.sent += r.sent || 0; total.nothing += r.nothing || 0; total.alreadySent += r.alreadySent || 0; total.failed += r.failed || 0;
      }
      setRemindNote({ tone: total.failed && !total.sent ? "error" : "ok", text: remindSummary(total) });
    } catch (e) { setRemindNote({ tone: "error", text: e instanceof Error && e.message ? e.message : "تعذر إرسال التذكير." }); }
    finally { setReminding(""); }
  }
  async function remindShown() {
    const whole = filter === "all" && !search.trim();
    const ok = await confirm({
      title: "تذكير الطلاب بالمشروع",
      message: "يصل كل طالب من " + (whole ? "طلاب الصف" : "الطلاب الظاهرين (" + visible.length + ")") + " ما زال له عمل في المشروع إشعارٌ ورسالة تلقائية في محادثته معك: نسبة تقدّمه، وما بقي له في كل مسار، وحالة الاستمارة مع رابط لإكمالها. لا يصل الطالبَ تذكيرٌ ثانٍ خلال ساعة.",
      confirmLabel: "أرسل التذكير"
    });
    if (ok) await remind(whole ? null : visible.map(c => c.studentId));
  }

  return (
    <section className="eb-project-students" aria-labelledby="eb-project-students-title">
      {confirmDialog}
      <h2 id="eb-project-students-title" className="eb-subheading" ref={headingRef} tabIndex={-1}>تقدّم الطلاب</h2>
      {loading && !cards.length && !error && <p className="eb-muted" role="status">جارٍ تحميل الطلاب...</p>}
      {error && <div className="platform-error assignment-inline-message" role="alert">{error} <button type="button" className="eb-button is-small" onClick={() => void load()}>إعادة المحاولة</button></div>}
      {!loading && !error && !cards.length && <EmptyState title="لم يبدأ أي طالب المشروع بعد." description="تظهر بطاقات الطلاب هنا بمجرد وجود طلاب في الصف." />}
      {cards.length > 0 && (
        <>
          <div className="eb-project-students-controls">
            <label className="eb-field-inline eb-project-search">بحث<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="ابحث باسم الطالب أو الكود" /></label>
            <div className="eb-chip-group" role="group" aria-label="تصفية الطلاب">
              {FILTERS.map(f => <button key={f.key} type="button" className="eb-chip-button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>)}
            </div>
            <p className="eb-muted eb-project-students-count" role="status">{visible.length} من {cards.length} طالب</p>
          </div>
          <div className="eb-project-students-tools">
            <label className="eb-field-inline">الترتيب<select value={sort} onChange={e => setSort(e.target.value as StudentSort)}>
              {STUDENT_SORTS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select></label>
            {!readOnly && visible.length > 0 && (
              <button type="button" className="eb-button is-small eb-project-remind" disabled={!!reminding} onClick={() => void remindShown()}>{reminding === "all" ? "جارٍ إرسال التذكير…" : "ذكّر الطلاب"}</button>
            )}
            <div className="eb-segmented" role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>بطاقات</button>
              <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>جدول</button>
            </div>
          </div>
          {remindNote && <p className={remindNote.tone === "error" ? "platform-error assignment-inline-message" : "eb-muted eb-project-remind-note"} role={remindNote.tone === "error" ? "alert" : "status"}>{remindNote.text}</p>}
          {visible.length && view === "table" ? (
            <div className="students-table-wrap eb-project-students-table" role="region" aria-label="جدول تقدّم الطلاب" tabIndex={0}>
              <table className="students-table">
                <thead><tr>
                  <th scope="col">الطالب</th><th scope="col">التقدم العام</th>
                  {tracks.map(t => <th key={t.trackId} scope="col">{t.title}</th>)}
                  {forms.size > 0 && <th scope="col">الاستمارة</th>}
                  <th scope="col">{stageStatusLabel("ready_for_review")}</th><th scope="col">{stageStatusLabel("in_progress")}</th><th scope="col">{stageStatusLabel("approved")}</th>
                  <th scope="col">الحالة</th><th scope="col">آخر تحديث</th><th scope="col"><VisuallyHidden>الإجراء</VisuallyHidden></th>
                </tr></thead>
                <tbody>{visible.map(c => {
                  const form = forms.get(c.studentId);
                  const state = cardStateWithForm(c, form);
                  return (
                    <tr key={c.studentId} className={isStalled(c) ? "is-stale" : undefined}>
                      <th scope="row"><strong>{c.displayName}</strong>{c.code ? <span className="eb-muted"> {c.code}</span> : null}</th>
                      <td dir="ltr">{c.overallProgress}%</td>
                      {tracks.map(t => <td key={t.trackId} dir="ltr">{c.trackProgress[t.trackId] || 0}%</td>)}
                      {forms.size > 0 && <td>{form ? <><span dir="ltr">{form.percent}%</span> <span className="eb-muted">{FORM_STATUS_TEXT[form.status]}</span></> : "—"}</td>}
                      <td>{c.readyForReviewCount}</td><td>{c.counts.in_progress}</td><td>{c.counts.approved}</td>
                      <td>{state ? <StatusBadge tone={state.tone}>{state.label}</StatusBadge> : <span className="eb-muted">قيد التنفيذ</span>}</td>
                      <td>{fmtDate(c.updatedAt)}</td>
                      <td><button type="button" className="eb-button is-primary is-small" onClick={e => onOpenStudent(c.studentId, e.currentTarget)}>فتح ملف الطالب</button></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          ) : visible.length ? (
            <ul className="eb-student-cards">
              {visible.map(c => {
                const form = forms.get(c.studentId);
                const state = cardStateWithForm(c, form);
                // PC2 — one tone per card, from the same reading as its badge (plus «ready» when stages wait for review).
                // Green only when everything is done, the form included; every stage done but the form not handed in → its own tone.
                const look = cardLook(c, form);
                return (
                <li key={c.studentId} className={"eb-student-card eb-pc-student" + (look === "complete" ? " is-complete" : "") + (isStalled(c) ? " is-stale" : "")} data-state={look}>
                  <div className="eb-student-card-head">
                    <span className="eb-pc-avatar" aria-hidden="true">{nameInitials(c.displayName)}</span>
                    <div className="eb-student-card-name"><strong>{c.displayName}</strong>{c.code ? <span className="eb-muted">{c.code}</span> : null}</div>
                    {state ? <StatusBadge tone={state.tone}>{state.label}</StatusBadge> : null}
                  </div>
                  <div className="eb-pc-progress">
                    <ProgressBar label="التقدم العام" value={c.overallProgress} tone="primary" size="sm" className="eb-pc-overall" />
                    <div className="eb-pc-tracks">
                      {tracks.map((t, i) => <ProgressBar key={t.trackId} label={t.title} value={c.trackProgress[t.trackId] || 0} tone={toneForTrack(i)} size="sm" />)}
                    </div>
                  </div>
                  {form && (
                    <div className="eb-pc-form" data-form={form.status} data-done={form.done ? "" : undefined}>
                      <ProgressRing value={form.percent} label="تعبئة الاستمارة" size={52} tone={form.done ? "success" : "primary"} />
                      <span className="eb-pc-form-text"><strong>الاستمارة</strong><span>{FORM_STATUS_TEXT[form.status]}</span></span>
                    </div>
                  )}
                  {typeof c.grade === "number" && c.projectTier && (
                    <p className="eb-student-card-perf"><span>العلامة: <strong dir="ltr">{fmtGrade(c.grade)}</strong></span><span>قوة المشروع: <strong>{projectRankVisual(c.projectTier).title}</strong></span></p>
                  )}
                  <p className="eb-student-card-counts">
                    <span data-kind="approved" data-zero={c.counts.approved ? undefined : ""}>{stageStatusLabel("approved")} {c.counts.approved}</span>
                    <span data-kind="ready" data-zero={c.readyForReviewCount ? undefined : ""}>{stageStatusLabel("ready_for_review")} {c.readyForReviewCount}</span>
                    {(c.selfReportedCount || 0) > 0 && <span className="eb-student-card-self" data-kind="self">حدّدها الطالب {c.selfReportedCount}</span>}
                    <span data-kind="progress" data-zero={c.counts.in_progress ? undefined : ""}>{stageStatusLabel("in_progress")} {c.counts.in_progress}</span>
                    <span data-kind="todo" data-zero={c.counts.not_started ? undefined : ""}>{stageStatusLabel("not_started")} {c.counts.not_started}</span>
                  </p>
                  <div className="eb-student-card-foot">
                    <small className="eb-muted">آخر تحديث: {fmtDate(c.updatedAt)}</small>
                    <button type="button" className="eb-button is-primary is-small" onClick={e => onOpenStudent(c.studentId, e.currentTarget)}>فتح ملف الطالب<IconChevronBack size={14} aria-hidden="true" /></button>
                  </div>
                </li>
                );
              })}
            </ul>
          ) : <EmptyState compact title="لا يوجد طلاب مطابقون للتصفية." description="جرّب تصنيفًا آخر أو امسح كلمة البحث." />}
        </>
      )}
    </section>
  );
}

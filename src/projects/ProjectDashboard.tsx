import { useEffect, useRef, useState } from "react";
import { trackerGet } from "./api";
import ProgressBar from "../ui/ProgressBar";
import { toneForTrack } from "./teacherPresentation";
import StatCard from "../ui/StatCard";
import EmptyState from "../ui/EmptyState";
import { IconCheck, IconChevronBack, IconDashboard, IconStudents, IconEye, IconLayers, IconFlag, IconUser } from "../icons";
import { projectLook } from "./projectLook";
import "./project-dashboard-cards.css";
import type { ClassSummary, StudentFilter, TrackMeta } from "./types";
import type { BulkMode } from "./ProjectBulkReview";
import ProjectExamFormControl from "./ProjectExamFormControl";

type Props = {
  token: string; projectCode: string; classId: string; tracks: TrackMeta[];
  /** Phase P6 — archived classes are read-only: no review shortcuts. */
  readOnly?: boolean;
  /** Phase P6 — open «التقييم الجماعي» on the list that waits (ready stages, or the students' own marks). */
  onOpenBulk?: (mode: BulkMode) => void;
  /** PC6 — open «تقدّم الطلاب» on the list a figure counts (the same filter chips the teacher can press there). */
  onOpenStudents?: (filter: StudentFilter) => void;
};

// Overview of one class in one project: exactly the existing `summary` payload, presented as the shared
// StatCards (four primary operational counts + stale hint, plus «لم يبدأوا» (P-5c) and the students' own marks (P6) when there
// are any) and semantic progress bars. Nothing is recomputed.
export default function ProjectDashboard({ token, projectCode, classId, tracks, readOnly = false, onOpenBulk, onOpenStudents }: Props) {
  const [summary, setSummary] = useState<ClassSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Phase P-1 — only the LATEST read may populate the view: a slower response for a previously selected class is dropped.
  const seq = useRef(0);

  async function load() {
    const mine = ++seq.current;
    setLoading(true); setError("");
    try {
      const r = await trackerGet<{ summary: ClassSummary }>(token, projectCode, "summary", { classId });
      if (mine === seq.current) setSummary(r.summary);
    } catch (e) { if (mine === seq.current) setError(e instanceof Error ? e.message : "تعذر تحميل لوحة المشروع."); }
    finally { if (mine === seq.current) setLoading(false); }
  }
  // A new class / project never shows the previous one's numbers while it loads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setSummary(null); void load(); }, [classId, projectCode]);

  if (loading && !summary) return <p className="eb-muted" role="status">جارٍ تحميل لوحة المشروع...</p>;
  if (error) return <div className="platform-error assignment-inline-message" role="alert">{error} <button type="button" className="eb-button is-small" onClick={() => void load()}>إعادة المحاولة</button></div>;
  if (!summary) return null;
  if (!summary.studentCount) return <EmptyState title="لا يوجد طلاب في هذا الصف بعد." description="أضف طلابًا إلى الصف من صفحة «الصفوف والطلاب» ليظهر تقدّمهم هنا." />;
  const selfStages = summary.totalSelfReportedStages || 0, selfStudents = summary.studentsSelfReported || 0;
  // «مكتملون» = every stage done and the exam form handed in, where the class has a form (the same reading as the green card
  // and the «مكتملون» filter); the students who finished the stages but not the form are named in the hint.
  const withForm = typeof summary.completedWithFormCount === "number";
  const completed = withForm ? summary.completedWithFormCount! : summary.completedCount;
  const formPending = withForm ? Math.max(0, summary.completedCount - completed) : 0;
  const notStarted = summary.notStartedCount || 0;                       // Phase P-5c — the server's count (P-5b rule)
  const shortcuts = !readOnly && onOpenBulk && (summary.totalReadyStages > 0 || selfStages > 0);
  // PC6 — each figure opens the list it counts: a student count opens «تقدّم الطلاب» on the matching filter, a stage count opens
  // «التقييم الجماعي» on its list when the teacher may review (else the students it belongs to). The figure itself becomes ONE
  // button stretched over its tile (CSS), so the label and hint keep their text; the number is the button's visible text and its
  // accessible name says where it goes. Navigation only: nothing is read or written here.
  const canBulk = !readOnly && !!onOpenBulk;
  const go = (value: number, label: string, target: string, open?: () => void) => open
    ? <button type="button" className="eb-pc-stat-go" aria-label={label + ": " + value + " — " + target} onClick={open}>{value}<IconChevronBack size={14} aria-hidden="true" /></button>
    : value;
  const toStudents = (f: StudentFilter) => onOpenStudents ? () => onOpenStudents(f) : undefined;
  const STUDENTS = "اعرضهم في «تقدّم الطلاب»";
  const readyTarget = canBulk ? "افحصها في «التقييم الجماعي»" : STUDENTS;
  const openReady = canBulk ? () => onOpenBulk!("ready") : toStudents("ready");
  const openSelf = canBulk ? () => onOpenBulk!("self") : toStudents("self");
  const selfTarget = canBulk ? "أكّدها في «التقييم الجماعي»" : STUDENTS;
  // The «بلا تحديث» count in the hint opens its own filter; the hint's text is unchanged (the number is the button's text).
  const staleHint = onOpenStudents && summary.staleCount > 0
    ? <>{"بلا تحديث " + summary.staleDays + "+ أيام: "}<button type="button" className="eb-pc-stat-sub" aria-label={"بلا تحديث " + summary.staleDays + "+ أيام: " + summary.staleCount + " — " + STUDENTS} onClick={toStudents("stale")}>{summary.staleCount}</button></>
    : "بلا تحديث " + summary.staleDays + "+ أيام: " + summary.staleCount;

  // PD1 (owner request 2026-12-18) — the project's toned head (projectLook: networks blue, web rose, databases amber, any other the
  // primary colour), a round icon on every figure and toned cards below; the figures, texts and targets are unchanged.
  const look = projectLook(projectCode);
  return (
    <section className="eb-project-overview eb-pc-dash" data-tone={look.tone} aria-labelledby="eb-project-overview-title">
      <div className="eb-pc-dash-head">
        <span className="eb-pc-dash-cover" aria-hidden="true"><IconDashboard size={22} /></span>
        <div className="eb-pc-dash-head-text">
          <h2 id="eb-project-overview-title" className="eb-subheading">لوحة المشروع</h2>
          <p>تقدّم الصف في المشروع. اضغط أي رقم لفتح قائمته.</p>
        </div>
      </div>
      <div className="eb-stat-grid is-primary eb-project-stats eb-pc-stats">
        <StatCard primary label="الطلاب" value={go(summary.studentCount, "الطلاب", STUDENTS, toStudents("all"))} icon={<IconStudents size={18} />} />
        <StatCard primary label="مكتملون" value={go(completed, "مكتملون", STUDENTS, toStudents("complete"))} tone="success" hint={withForm ? (formPending > 0 ? "بانتظار الاستمارة: " + formPending : "المراحل والاستمارة") : undefined} icon={<IconCheck size={18} />} />
        <StatCard primary label="ينتظرون الفحص" value={go(summary.studentsReadyForReview, "ينتظرون الفحص", STUDENTS, toStudents("ready"))} tone={summary.studentsReadyForReview > 0 ? "attention" : "neutral"} icon={<IconEye size={18} />} />
        <StatCard primary label="مراحل جاهزة للفحص" value={go(summary.totalReadyStages, "مراحل جاهزة للفحص", readyTarget, openReady)} tone="info" hint={staleHint} icon={<IconLayers size={18} />} />
        {notStarted > 0 && <StatCard primary label="لم يبدأوا" value={go(notStarted, "لم يبدأوا", STUDENTS, toStudents("not_started"))} tone="attention" hint="لم يبدأ أي مرحلة بعد" icon={<IconFlag size={18} />} />}
        {selfStages > 0 && <StatCard primary label="حدّدها الطلاب" value={go(selfStages, "حدّدها الطلاب", selfTarget, openSelf)} tone="attention" hint={"من " + selfStudents + " طالب — بانتظار تأكيدك"} icon={<IconUser size={18} />} />}
      </div>
      {shortcuts && (
        <div className="eb-project-review-shortcuts" role="group" aria-label="ما ينتظرك">
          {summary.totalReadyStages > 0 && <button type="button" className="eb-button is-primary" onClick={() => onOpenBulk("ready")}><IconCheck size={16} aria-hidden="true" />فحص المراحل الجاهزة ({summary.totalReadyStages})</button>}
          {selfStages > 0 && <button type="button" className={"eb-button" + (summary.totalReadyStages > 0 ? "" : " is-primary")} onClick={() => onOpenBulk("self")}><IconCheck size={16} aria-hidden="true" />تأكيد ما حدّده الطلاب ({selfStages})</button>}
        </div>
      )}
      {/* Phase F2-UI — the project's exam form for this class (shown only for a project that ships one). */}
      <ProjectExamFormControl token={token} projectCode={projectCode} classId={classId} readOnly={readOnly} />
      <div className="eb-project-progress-card">
        <ProgressBar label="التقدم العام للصف" value={summary.avgOverall} tone="primary" />
        <div className="eb-project-track-bars">
          {tracks.map((t, i) => <ProgressBar key={t.trackId} label={"متوسط " + t.title} value={summary.trackAverages[t.trackId] || 0} tone={toneForTrack(i)} size="sm" />)}
        </div>
      </div>
    </section>
  );
}

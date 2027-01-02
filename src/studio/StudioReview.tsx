import { useContext, useId, useMemo } from "react";
import type { BuilderQuestionType, StructuredExam } from "../examTypes";
import type { StructuredIssue } from "../examQuality";
import type { FinalizationDecision } from "../examFinalization";
import type { IssueTarget } from "../builder/issueIndex";
import type { ToolbarItem } from "../builder/BuilderToolbar";
import { QUESTION_TYPE_LABELS } from "../examTypes";
import { buildAssessmentProfile, blueprintCognitiveLevels, difficultyValues } from "../assessmentBlueprint";
import { IconWarning, IconInfo, IconCheck, IconEye, IconChevronBack, IconFile } from "../icons";
import { questionReadiness, readinessState, readinessTitle, reviewItems, distribution, blockerCount, warningCount, type DistributionRow, type ReviewItem, type ReadinessState } from "./studioReview";
import { fmtMarks as fmt, marksSummary } from "./studioMarks";
import MarksNote from "./MarksNote";
import { ReviewFixContext } from "./reviewFix";
import { SimpleViewContext } from "./simpleView";
import type { StudioStepKey } from "./studioSteps";

// Phase 21F.6 — the Studio's review step: is the exam ready, what must be fixed, and what does it assess. Every figure is the builder's
// own: the ONE finalization decision (blockers / warnings, the exact refusal the final save applies), the issue index's targets
// («إصلاح» opens the issue in its card, through the builder's openIssue) and the assessment profile (official marks per section /
// type / cognitive level / difficulty). Nothing is re-validated or scored here.

type Props = {
  exam: StructuredExam;
  decision: FinalizationDecision;
  issuesOfQuestion: ReadonlyMap<string, readonly StructuredIssue[]>;
  targets: ReadonlyMap<StructuredIssue, IssueTarget>;
  /** The builder's tools that review uses (coverage, policies, readiness, blueprint): the same items as the «أدوات» menu. */
  tools: readonly ToolbarItem[];
  onOpenIssue: (target: IssueTarget, issue: StructuredIssue) => void;
  onPreview: () => void;
  onStep: (step: StudioStepKey) => void;
  /** Phase T12 — what the student will find in the exam's tool bar, and the way back to its panel (the setup step). */
  studentTools?: { text: string; onEdit: () => void };
};

const STATE_NOTE: Record<ReadinessState, string> = {
  empty: "أضف أسئلة في خطوة المحتوى، ثم عُد للمراجعة.",
  blocked: "أصلح العوائق في القائمة؛ الاعتماد النهائي يرفض الامتحان ما دامت موجودة.",
  review: "التنبيهات لا تمنع الاعتماد. راجعها قبل النشر.",
  ready: "لا شيء يمنع الاعتماد."
};
const SOURCE_TEXT: Record<ReviewItem["source"], string> = { structural: "بنية الامتحان", quality: "بوابة جودة", policy: "سياسة الجودة" };
const RING_R = 70, RING_C = 2 * Math.PI * RING_R;
const qCount = (n: number) => (n === 1 ? "سؤال واحد" : n === 2 ? "سؤالان" : n >= 3 && n <= 10 ? n + " أسئلة" : n + " سؤالًا");

export default function StudioReview({ exam, decision, issuesOfQuestion, targets, tools, onOpenIssue, onPreview, onStep, studentTools }: Props) {
  const sections = exam.sections;
  const readiness = useMemo(() => questionReadiness(sections, issuesOfQuestion, decision.canFinalize), [sections, issuesOfQuestion, decision.canFinalize]);
  const state = readinessState(readiness, decision);
  const items = useMemo(() => reviewItems(decision, targets), [decision, targets]);
  const blockers = items.filter(i => i.level === "blocker"), warnings = items.filter(i => i.level === "warning");
  const charts = useMemo(() => {
    const profile = buildAssessmentProfile(exam);
    const total = profile.totalOfficialMarks;
    const levels = [...blueprintCognitiveLevels(exam.blueprint)].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const levelLabel = new Map(levels.map(l => [l.id, l.label]));
    const classified = Object.keys(profile.byCognitiveLevel).some(k => k !== "unspecified");
    const rated = Object.keys(profile.byDifficulty).some(k => k !== "unspecified");
    const bySection = new Map(sections.map((s, i) => [s.id, "القسم " + (i + 1) + (s.title?.trim() ? ": " + s.title.trim() : "")]));
    return {
      sections: distribution(profile.bySection, k => bySection.get(k) ?? k, total, sections.map(s => s.id)),
      types: distribution(profile.byType, k => (k === "unspecified" ? "غير محدد" : QUESTION_TYPE_LABELS[k as BuilderQuestionType] ?? k), total),
      levels: classified ? distribution(profile.byCognitiveLevel, k => (k === "unspecified" ? "غير مصنّف" : levelLabel.get(k) ?? k), total, levels.map(l => l.id), true) : null,
      difficulty: rated ? distribution(profile.byDifficulty, k => (k === "unspecified" ? "غير محددة" : "الصعوبة " + k), total, difficultyValues(exam.blueprint).map(String), true) : null,
      unclassified: profile.unclassified.count
    };
  }, [exam, sections]);
  const tool = (key: string) => tools.find(t => t.key === key && !t.disabled);
  const marks = useMemo(() => marksSummary(sections), [sections]);
  // ES1 — every fix is announced to the workspace, whose next-step button then leads back here.
  const { begin } = useContext(ReviewFixContext);
  const simple = useContext(SimpleViewContext);
  const fixOf = (item: ReviewItem): { label: string; run: () => void } | null => {
    const fix = item.fix;
    if (!fix) return null;
    if (fix.kind === "issue") return { label: "إصلاح", run: () => { begin(); onOpenIssue(fix.target, fix.issue); } };
    if (fix.kind === "cover") return { label: "فتح", run: () => { begin("cover"); onStep("setup"); } };
    if (fix.kind === "content") return { label: "فتح", run: () => { begin(); onStep("content"); } };
    const t = tool(fix.kind);
    return t ? { label: "فتح", run: () => { begin(); t.onSelect(); } } : null;
  };
  // The first blocker that leads somewhere; a warning is never offered as a problem to fix first.
  const firstFix = blockers.map(item => ({ item, fix: fixOf(item) })).find(x => x.fix);
  const reviewTools = ["readiness", "coverage", "policy", "blueprint"].map(tool).filter((t): t is ToolbarItem => !!t);
  const percent = state === "empty" ? 0 : readiness.share;
  // The ring is about the questions only, so its tone is too: an exam-level blocker never turns it red.
  const ringTone = state === "empty" ? "" : readiness.error ? "is-blocked" : readiness.warn ? "is-review" : "is-ready";

  // ES8 — what the exam assesses: beside the issues in the professional view, behind «تحليل الامتحان» in the simple one.
  const byMarks = (
    <>
            <section className="st-panel" aria-labelledby="st-review-sections">
              <h3 id="st-review-sections">العلامات حسب الأقسام</h3>
              <Bars rows={charts.sections} label="العلامات حسب الأقسام" />
            </section>
            <section className="st-panel" aria-labelledby="st-review-types">
              <h3 id="st-review-types">أنواع الأسئلة</h3>
              <Bars rows={charts.types} label="أنواع الأسئلة" teal />
            </section>
    </>
  );
  const byLevel = (
    <>
          <section className="st-panel" aria-labelledby="st-review-levels">
            <h3 id="st-review-levels">المستويات المعرفية</h3>
            {charts.levels ? <Bars rows={charts.levels} label="المستويات المعرفية" />
              : <p className="st-sub">لم تُصنَّف الأسئلة بعد حسب المستوى المعرفي. صنّفها من تبويب «التصنيف» في لوحة خصائص السؤال.</p>}
          </section>
          <section className="st-panel" aria-labelledby="st-review-difficulty">
            <h3 id="st-review-difficulty">الصعوبة</h3>
            {charts.difficulty ? <Bars rows={charts.difficulty} label="الصعوبة" teal />
              : <p className="st-sub">لم تُحدَّد صعوبة الأسئلة بعد.</p>}
          </section>
    </>
  );

  return (
    <div className="st-step-view st-review" data-studio-step="review">
      <div className="st-step-grid">
        <header className="st-step-head">
          <div>
            <h2>مراجعة الامتحان</h2>
            <p>ما يجب إصلاحه قبل الاعتماد، وكيف تتوزّع العلامات على الأقسام والأنواع والمستويات.</p>
          </div>
          <div className="st-row-actions">
            <button type="button" className="st-btn" onClick={onPreview}><IconEye size={16} aria-hidden="true" />معاينة كما يراه الطالب</button>
            <button type="button" className="st-btn is-primary" onClick={() => onStep("publish")}>{simple ? "الانتقال إلى الاعتماد" : "الانتقال إلى النشر"}<IconChevronBack size={16} aria-hidden="true" /></button>
          </div>
        </header>
        <div className={"st-cols" + (simple ? " is-two" : "")}>
          <div className="st-review-side">
          <section className="st-panel" aria-labelledby="st-review-ready">
            <h3 id="st-review-ready">جاهزية الامتحان للاعتماد</h3>
            <p className={"st-ready-state is-" + state} data-readiness={state} data-blocker-count={blockers.length}>
              <b>{readinessTitle(state, blockers.length, warnings.length)}</b>
              <span>{simple && state === "empty" ? "أضف أسئلة في خطوة «الأسئلة»، ثم عُد للمراجعة." : STATE_NOTE[state]}</span>
              {state === "blocked" && readiness.error === 0 && <span>لا يوجد خطأ مانع داخل أي سؤال؛ العائق على مستوى الامتحان أو أحد أقسامه.</span>}
            </p>
            {firstFix?.fix && <button type="button" className="st-btn is-primary" onClick={firstFix.fix.run} aria-describedby="st-review-first">إصلاح أول مشكلة</button>}
            {firstFix?.fix && <p id="st-review-first" className="st-sub">{firstFix.item.message}</p>}
            {state === "empty" && !firstFix && <button type="button" className="st-btn is-primary" onClick={() => onStep("content")}>إضافة أسئلة</button>}
            <dl className="st-kv">
              <dt>الأقسام</dt><dd>{sections.length}</dd>
              <dt>المجموع المعتمد</dt><dd>{fmt(marks.official)}</dd>
              {marks.reasons.length > 0 && <><dt>مجموع علامات الأسئلة قبل تطبيق سقف القسم</dt><dd>{fmt(marks.beforeCap)}</dd></>}
            </dl>
            <MarksNote marks={marks} numberShown />
          </section>
          <section className="st-panel" aria-labelledby="st-review-questions">
            <h3 id="st-review-questions">حالة الأسئلة</h3>
            <div className={"st-ring " + ringTone} role="img" aria-label={"أسئلة بلا أخطاء مانعة " + (readiness.ok + readiness.warn) + " من " + readiness.total + " (" + percent + "%)"}>
              <svg viewBox="0 0 170 170" width="170" height="170" aria-hidden="true">
                <circle cx="85" cy="85" r={RING_R} className="st-ring-track" />
                <circle cx="85" cy="85" r={RING_R} className="st-ring-fill" strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - percent / 100)} />
              </svg>
              <span className="st-ring-v" aria-hidden="true">{percent}%<small>بلا أخطاء مانعة</small></span>
            </div>
            <dl className="st-kv">
              <dt>بلا ملاحظات</dt><dd>{readiness.ok}</dd>
              <dt>بتنبيهات</dt><dd>{readiness.warn}</dd>
              <dt>بأخطاء مانعة</dt><dd>{readiness.error}</dd>
            </dl>
          </section>
          </div>
          <section className="st-panel" aria-labelledby="st-review-issues">
            <h3 id="st-review-issues">ما يجب إصلاحه</h3>
            <p className="st-sub">{blockers.length ? blockerCount(blockers.length) : "لا عوائق"} · {warnings.length ? warningCount(warnings.length) : "لا تنبيهات"}</p>
            {items.length === 0
              ? <p className="st-review-empty"><IconCheck size={18} aria-hidden="true" />لا توجد مشكلات. الامتحان جاهز للنشر.</p>
              : <>
                  {blockers.length > 0 && <ReviewList items={blockers} fixOf={fixOf} label="العوائق" note="تمنع الاعتماد حتى تُصلَح." />}
                  {warnings.length > 0 && <ReviewList items={warnings} fixOf={fixOf} label="التنبيهات" note="لا تمنع الاعتماد." />}
                </>}
          </section>
          {!simple && <div className="st-review-side">{byMarks}</div>}
        </div>
        <div className="st-cols is-three">
          {!simple && byLevel}
          {studentTools && (
            <section className="st-panel" aria-labelledby="st-review-student-tools" data-review-panel="student-tools">
              <h3 id="st-review-student-tools">أدوات الطالب</h3>
              <p className="st-sub">{studentTools.text}</p>
              <div className="st-row-actions">
                <button type="button" className="st-btn is-small" onClick={studentTools.onEdit}>تعديل أدوات الطالب</button>
              </div>
            </section>
          )}
          <section className="st-panel" aria-labelledby="st-review-tools">
            <h3 id="st-review-tools">أدوات المراجعة</h3>
            {charts.unclassified > 0 && <p className="st-sub">{qCount(charts.unclassified)} بلا موضوع رئيسي في المخطط.</p>}
            {reviewTools.length
              ? <ul className="st-tool-list">{reviewTools.map(t => (
                  <li key={t.key} className="st-tool">
                    <span className="st-tool-ic" aria-hidden="true">{t.icon ?? <IconFile size={18} />}</span>
                    <b>{t.label}</b>
                    <button type="button" className="st-btn is-small" onClick={t.onSelect} aria-haspopup={t.dialog ? "dialog" : undefined} aria-label={"فتح " + t.label}>فتح</button>
                  </li>
                ))}</ul>
              : <p className="st-sub">لا توجد أدوات مراجعة لهذا الامتحان.</p>}
          </section>
        </div>
        {simple && (
          <details className="st-analysis">
            <summary>تحليل الامتحان: العلامات والأنواع والمستويات والصعوبة</summary>
            <div className="st-cols is-two">{byMarks}{byLevel}</div>
          </details>
        )}
      </div>
    </div>
  );
}

/** ES8 — the blockers, then the warnings: two lists with their own headings, so a warning is never read as something that must be fixed. */
function ReviewList({ items, fixOf, label, note }: { label: string; note: string; items: readonly ReviewItem[]; fixOf: (item: ReviewItem) => { label: string; run: () => void } | null }) {
  const base = "st-rv-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (<>
    <h4 className="st-issue-head">{label} ({items.length}) <span>{note}</span></h4>
    <ul className="st-issue-list" aria-label={label}>
      {items.map((item, n) => {
        const fix = fixOf(item);
        const id = base + "-" + n;
        return (
          <li key={item.id} className={"st-issue " + (item.level === "blocker" ? "is-error" : "is-warn")} data-review-level={item.level}>
            <span className="st-issue-ic">{item.level === "blocker" ? <IconWarning size={16} role="img" aria-label="عائق" /> : <IconInfo size={16} role="img" aria-label="تنبيه" />}</span>
            <div><b id={id}>{item.message}</b><span>{item.place ? item.place + " · " : ""}{SOURCE_TEXT[item.source]}</span></div>
            {fix ? <button type="button" className="st-btn is-small" onClick={fix.run} aria-describedby={id}>{fix.label}</button> : <span />}
          </li>
        );
      })}
    </ul>
  </>);
}

function Bars({ rows, label, teal = false }: { rows: readonly DistributionRow[]; label: string; teal?: boolean }) {
  if (!rows.length) return <p className="st-sub">لا توجد بيانات بعد.</p>;
  return (
    <ul className="st-bars" aria-label={label}>
      {rows.map(r => (
        <li key={r.key} className="st-bar">
          <span className="st-bar-label">{r.label}</span>
          <span className="st-bar-track" aria-hidden="true"><i className={teal ? "is-teal" : undefined} style={{ inlineSize: r.share + "%" }} /></span>
          <b>{r.share}%</b>
          <span className="st-visually-hidden">: {qCount(r.count)}، {fmt(r.marks)} من العلامات</span>
        </li>
      ))}
    </ul>
  );
}

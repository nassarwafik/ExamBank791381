import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BuilderQuestion, BuilderSection, StructuredExam, BuilderImageAsset } from "../examTypes";
import type { StructuredIssue } from "../examQuality";
import type { ExamSaveState } from "../examHistory";
import type { AiImageRequestQuestion } from "../questionMedia";
import type { BuilderActions } from "../builder/builderActions";
import type { ToolbarItem } from "../builder/BuilderToolbar";
import type { FinalizationDecision } from "../examFinalization";
import ActionMenu from "../ui/ActionMenu";
import Dialog from "../ui/Dialog";
import { useMediaQuery } from "../ui/useMediaQuery";
import { SAVE_LABELS } from "../teacher/saveLabels";
import { IconChevronBack, IconUndo, IconRedo, IconEye, IconSave, IconCheck, IconPlus, IconMore, IconOutline, IconSliders, IconFile, IconLayers, IconKeyboard, IconSearch } from "../icons";
import { listQuestionTypes } from "../questionTypeCatalog";
import { newQuestion } from "../examBuilderState";
import { questionLabelOf } from "../builder/issueIndex";
import { isTextEditingTarget } from "../examHistoryShortcuts";
import StudioCommandPalette, { type StudioCommand } from "./StudioCommandPalette";
import { StudioStepper, StudioSaveStatus } from "./StudioPrimitives";
import SaveAlerts from "./SaveAlerts";
import { saveView, type StudioSaveFacts } from "./saveFacts";
import { SIMPLE_STEPS, STUDIO_STEPS, type StudioStepKey, type InspectorTab } from "./studioSteps";
import StudioOutline from "./StudioOutline";
import { questionReadiness, readinessState } from "./studioReview";
import { fmtMarks, marksSummary } from "./studioMarks";
import { readStudioView, writeStudioView, type StudioView } from "./studioPreference";
import { finalizeReasons } from "./finalizeReasons";
import { ReviewFixContext, type ReviewFixFocus, type ReviewFixValue } from "./reviewFix";
import { useStableHandlers } from "./useStableHandlers";
import { placeAtIndex, type InsertPlace } from "./insertPlace";
import { SimpleViewContext } from "./simpleView";
import StudioCanvas from "./StudioCanvas";
import StudioInspector, { type InspectorTarget } from "./StudioInspector";
import "./studio.css";

// Phase 21F.3 / 21F.4 — the Exam Studio workspace: the top bar (back · title · status | the four steps | save state · history ·
// tools · preview · save · next), and, in the content step, the outline · canvas · inspector. Purely a presentation of the
// structured builder: every handler, gate, history step and save rule is the builder's (StructuredExamBuilder passes them in),
// so the Studio and the classic layout can never disagree about what an action does.

export type StudioWorkspaceProps = {
  exam: StructuredExam;
  headingId: string;
  heading: string;
  scope: string;
  actions: BuilderActions;
  saving: boolean;
  saveState?: ExamSaveState;
  saveFacts?: StudioSaveFacts;
  mediaPending: boolean;
  mediaWait: string;
  pendingMediaIds: ReadonlySet<string>;
  notice?: string;
  error?: string;
  onExit?: () => void;
  onTitle: (title: string) => void;
  history?: { onUndo?: () => void; onRedo?: () => void; canUndo: boolean; canRedo: boolean };
  onSaveDraft?: () => void;
  onFinalize?: () => void;
  finalizeBlocked: boolean;
  decision: FinalizationDecision;
  addItems: ToolbarItem[];
  /** ES3 — the place the next question from the bank or the AI goes to (said right before its dialog opens). */
  onInsertPlace: (place: InsertPlace) => void;
  toolItems: ToolbarItem[];
  onPreview: () => void;
  step: StudioStepKey;
  onStep: (step: StudioStepKey) => void;
  activeId: string | null;
  onActivate: (questionId: string | null) => void;
  /** ES3 — open a question just added: the cursor goes to its text. */
  onWrite: (questionId: string) => void;
  inspectorSectionId: string | null;
  onOpenSection: (sectionId: string | null) => void;
  inspectorTab: InspectorTab;
  onInspectorTab: (tab: InspectorTab) => void;
  selectedIds: ReadonlySet<string>;
  flashId: string;
  issuesOfSection: ReadonlyMap<string, readonly StructuredIssue[]>;
  issuesOfQuestion: ReadonlyMap<string, readonly StructuredIssue[]>;
  questionIssuesOfSection: ReadonlyMap<string, ReadonlyMap<string, readonly StructuredIssue[]>>;
  revealedQuestions: ReadonlyMap<string, number>;
  requestQuestionImage?: (q: AiImageRequestQuestion) => Promise<BuilderImageAsset>;
  onAddSection: () => void;
  /** ES7 — the two ways to set many marks, beside the total: share out a total, or select the questions and give them one mark. */
  onDistributeMarks?: () => void;
  onSelectAll?: () => void;
  bulkBar?: ReactNode;
  /** The non-content steps (setup / review / publish) are rendered by the builder through these slots. */
  stepViews: Partial<Record<StudioStepKey, ReactNode>>;
};

const FINALIZE_WHY_ID = "st-finalize-why";
const NO_SECTIONS: readonly BuilderSection[] = [];
/** ES3 — the entries whose questions go to a place in the exam (the whole-exam composer has none). */
const PLACED_ITEMS: readonly string[] = ["bank", "paste", "ai-question", "ai-scenario"];

function MenuItems({ items }: { items: ToolbarItem[] }) {
  return <>{items.map(item => (
    <button key={item.key} type="button" className="eb-menu-item sb-menu-item" data-action={item.key} onClick={item.onSelect} disabled={item.disabled} aria-haspopup={item.dialog ? "dialog" : undefined} title={item.title}>
      {item.icon && <span className="sb-menu-icon" aria-hidden="true">{item.icon}</span>}
      <span className="sb-menu-label">{item.label}</span>
      {item.badge && <span className="sb-menu-badge">{item.badge}</span>}
    </button>
  ))}</>;
}

export default function StudioWorkspace(p: StudioWorkspaceProps) {
  const { exam, step } = p;
  const sections = exam.sections ?? NO_SECTIONS;
  const wide = !useMediaQuery("(max-width: 1279px)");          // outline + canvas + inspector side by side
  const roomy = !useMediaQuery("(max-width: 1023px)");          // outline beside the canvas
  const phone = useMediaQuery("(max-width: 767px)");
  const [drawer, setDrawer] = useState<"outline" | "inspector" | null>(null);
  // ES2 — the simple or the professional view (null: not chosen yet = professional, with the offer above the sheet). Switching changes
  // what stands around the sheet and nothing else: the canvas keeps its place in the tree, so the open card, its fields, the selection
  // and the history stay, and the card in view stays where it was on the screen.
  const [view, setView] = useState<StudioView | null>(readStudioView);
  const simple = view === "simple";
  const outlineBeside = roomy && !simple, inspectorBeside = wide && !simple;
  const anchor = useRef<{ el: Element; top: number } | null>(null);
  const changeView = (next: StudioView) => {
    const scroller = document.querySelector(".st-studio [data-studio-scroller]");
    const from = scroller?.getBoundingClientRect().top ?? 0;
    const el = scroller && (scroller.querySelector(".st-card.is-active") ?? [...scroller.querySelectorAll(".st-card")].find(c => c.getBoundingClientRect().bottom > from));
    anchor.current = el ? { el, top: el.getBoundingClientRect().top } : null;
    writeStudioView(next);
    setDrawer(null);
    setView(next);
  };
  useLayoutEffect(() => {
    const kept = anchor.current;
    anchor.current = null;
    const scroller = kept?.el.closest("[data-studio-scroller]");
    if (kept && scroller) scroller.scrollTop += kept.el.getBoundingClientRect().top - kept.top;
  }, [view]);
  // Phase 21F.5 — the open insert bar ("sectionId:position"), opened by its «+» or by Ctrl / ⌘ + Enter after the active card.
  const [insertOpen, setInsertOpen] = useState<string | null>(null);
  const stepIndex = STUDIO_STEPS.findIndex(s => s.key === step);
  const nextStep = STUDIO_STEPS[stepIndex + 1]?.key;
  // ES3 — the simple view names three steps; the publish page is the second half of «المراجعة والاعتماد».
  const steps = simple ? SIMPLE_STEPS : STUDIO_STEPS;
  const nextLabel = simple ? (step === "review" ? "الاعتماد" : step === "content" ? "المراجعة" : "الأسئلة") : STUDIO_STEPS[stepIndex + 1]?.label;

  // The inspector's subject: a section opened from its card, else the active question, else nothing.
  const { inspectorSectionId, activeId, issuesOfQuestion } = p;
  const canFinalize = p.decision.canFinalize;
  // Cheap (one pass over the sections), so derived on every render rather than memoized.
  const target: InspectorTarget = (() => {
    if (inspectorSectionId) {
      const si = sections.findIndex(s => s.id === inspectorSectionId);
      if (si >= 0) return { kind: "section", section: sections[si], sectionIndex: si };
    }
    if (activeId) for (let si = 0; si < sections.length; si++) {
      const qi = sections[si].questions.findIndex(q => q.examQuestionId === activeId);
      if (qi >= 0) return { kind: "question", section: sections[si], sectionIndex: si, question: sections[si].questions[qi] as BuilderQuestion, index: qi };
    }
    return null;
  })();

  const readiness = useMemo(() => questionReadiness(sections, issuesOfQuestion, canFinalize), [sections, issuesOfQuestion, canFinalize]);
  const marks = useMemo(() => marksSummary(sections), [sections]);

  // ES1 — a fix started from the review («إصلاح»): while the teacher is in the content or setup step it leads to, the next-step button
  // brings them back. It ends when they reach the review or publish step, or open another exam.
  const [fixState, setFix] = useState<{ examId: string; step: StudioStepKey; active: boolean; focus: ReviewFixFocus }>({ examId: exam.examId, step, active: false, focus: null });
  let fix = fixState;
  if (fix.examId !== exam.examId || fix.step !== step) {
    const keep = fix.active && fix.examId === exam.examId && (step === "content" || step === "setup");
    fix = { examId: exam.examId, step, active: keep, focus: keep ? fix.focus : null };
    setFix(fix);
  }
  const returning = fix.active && (step === "content" || step === "setup");
  const reviewFix = useMemo<ReviewFixValue>(() => ({
    begin: (focus = null) => setFix(prev => ({ ...prev, active: true, focus })),
    focus: fix.focus,
    focused: () => setFix(prev => (prev.focus ? { ...prev, focus: null } : prev))
  }), [fix.focus]);

  const openQuestion = (id: string) => { p.onOpenSection(null); p.onActivate(id); if (!outlineBeside) setDrawer(null); };

  // ── Phase 21F.5 · keyboard: shortcuts, the command palette, drag-and-drop announcements ──
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const locate = (id: string | null) => {
    if (!id) return null;
    for (let si = 0; si < sections.length; si++) { const qi = sections[si].questions.findIndex(q => q.examQuestionId === id); if (qi >= 0) return { si, qi, section: sections[si] }; }
    return null;
  };
  /** Move a question to an exact place (outline drag-and-drop, Alt + ↑ / ↓), and say where it went. */
  const placeQuestion = (questionId: string, toSectionId: string, toIndex: number) => {
    const from = locate(questionId);
    if (!from || p.saving) return;
    p.actions.placeQuestion(p.scope, from.section.id, questionId, toSectionId, toIndex);
    const ti = sections.findIndex(s => s.id === toSectionId);
    const target = sections[ti];
    if (!target) return;
    const same = target.id === from.section.id;
    const position = same && toIndex > from.qi ? toIndex : toIndex + 1;
    setAnnouncement("نُقل السؤال إلى الموضع " + Math.min(position, target.questions.length + (same ? 0 : 1)) + " في القسم " + (ti + 1) + ".");
  };
  /** Alt + ↑ / ↓: one place up / down; across a section boundary into the neighbouring section. */
  const nudge = (questionId: string, delta: -1 | 1) => {
    const at = locate(questionId);
    if (!at) return;
    const { si, qi, section } = at;
    if (delta < 0 && qi > 0) placeQuestion(questionId, section.id, qi - 1);
    else if (delta > 0 && qi < section.questions.length - 1) placeQuestion(questionId, section.id, qi + 2);
    else if (delta < 0 && si > 0) placeQuestion(questionId, sections[si - 1].id, sections[si - 1].questions.length);
    else if (delta > 0 && si < sections.length - 1) placeQuestion(questionId, sections[si + 1].id, 0);
  };
  // ES2 — where a question is added when no «+» says so: after the open question, else at the end of the section being set up, else at the
  // end of the exam. ES3 — the same place whatever it comes from: a new question, the bank or the AI.
  const currentPlace = () => {
    const at = locate(p.activeId);
    const section = at ? at.section : sections.find(s => s.id === p.inspectorSectionId) ?? sections[sections.length - 1];
    return section ? { section, index: at ? at.qi + 1 : section.questions.length } : null;
  };
  /** «إضافة سؤال» opens the insert bar there; focus goes to its first choice (and brings it into view). */
  const [insertFocus, setInsertFocus] = useState<{ key: string } | null>(null);
  const openInsert = () => {
    const at = currentPlace();
    if (!at) return;
    const key = at.section.id + ":" + at.index;
    if (step !== "content") p.onStep("content");
    setInsertOpen(key);
    setInsertFocus({ key });
  };
  useEffect(() => {
    if (insertFocus) [...document.querySelectorAll<HTMLElement>(".st-studio [data-insert]")].find(m => m.dataset.insert === insertFocus.key)?.querySelector<HTMLElement>("button")?.focus();
  }, [insertFocus]);
  const placedAt = (sectionId: string, index: number) => {
    const section = sections.find(s => s.id === sectionId);
    if (section) p.onInsertPlace(placeAtIndex(section, index));
  };
  const addItems = p.addItems.map(item => (PLACED_ITEMS.includes(item.key)
    ? { ...item, onSelect: () => { const at = currentPlace(); if (at) placedAt(at.section.id, at.index); item.onSelect(); } } : item));

  // ES3 — a new exam, still without a question: typing goes to its title, selected so that the first key replaces it. Not on a phone (the
  // keyboard would cover the choices below), and never from under a dialog that opened with the exam (the AI composer).
  const fresh = useRef(!phone && p.saveState !== "saved" && !p.history?.canUndo && !p.history?.canRedo && sections.length > 0 && sections.every(s => s.questions.length === 0));
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!fresh.current) return;
    fresh.current = false;
    const title = titleRef.current, own = title?.closest("[role='dialog']") ?? null;
    if (!title || [...document.querySelectorAll("[role='dialog']")].some(d => d !== own && !d.contains(title))) return;
    title.focus({ preventScroll: true });
    title.select();
  }, []);

  const latest = useRef({ p, nudge, openInsert });
  useEffect(() => { latest.current = { p, nudge, openInsert }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { p: cur, nudge: move } = latest.current;
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest?.(".st-studio")) return;
      const mod = e.ctrlKey || e.metaKey;
      const active = cur.activeId;
      if (mod && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen(true); return; }
      if (mod && !e.altKey && e.key === "Enter" && cur.step === "content") {
        e.preventDefault();
        latest.current.openInsert();
        return;
      }
      if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown") && active && cur.step === "content") { e.preventDefault(); move(active, e.key === "ArrowUp" ? -1 : 1); return; }
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "d" && active && cur.step === "content") {
        e.preventDefault();
        const at = locate(active);
        if (at) cur.actions.duplicateQuestion(cur.scope, at.section.id, active);
        return;
      }
      if (e.key === "?" && !mod && !isTextEditingTarget(e.target)) { e.preventDefault(); setHelpOpen(true); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);                                                                // eslint-disable-line react-hooks/exhaustive-deps

  const commands: StudioCommand[] = [
    ...steps.map(st => ({ id: "step-" + st.key, group: "الخطوات", label: "الانتقال إلى خطوة " + st.label, run: () => p.onStep(st.key) })),
    ...sections.flatMap((sec, si) => sec.questions.map((q, qi) => ({ id: "q-" + q.examQuestionId, group: "الأسئلة",
      label: "السؤال " + questionLabelOf(q.displayNumber, qi) + " في القسم " + (si + 1) + ": " + ((q.text || "").trim().slice(0, 60) || "سؤال بلا نص"),
      run: () => { p.onStep("content"); openQuestion(q.examQuestionId); } }))),
    ...listQuestionTypes().map(d => ({ id: "add-" + d.key, group: "إضافة سؤال", label: "إضافة سؤال: " + d.label, keywords: d.key, disabled: p.saving || sections.length === 0,
      run: () => {
        const at = currentPlace();
        if (!at) return;
        const q = newQuestion(d.key as BuilderQuestion["presentationType"]);
        p.actions.insertQuestion(p.scope, at.section.id, at.index, q);
        p.onStep("content"); p.onOpenSection(null); p.onWrite(q.examQuestionId);
      } })),
    ...[...addItems, ...p.toolItems].map(item => ({ id: "tool-" + item.key, group: "الأدوات", label: item.label, disabled: item.disabled, run: item.onSelect })),
    { id: "preview", group: "الامتحان", label: "معاينة الامتحان كما يراه الطالب", run: p.onPreview },
    ...(p.onSaveDraft ? [{ id: "save", group: "الامتحان", label: SAVE_LABELS.saveDraft, disabled: p.saving || p.mediaPending, run: p.onSaveDraft }] : []),
    { id: "add-section", group: "الامتحان", label: "إضافة قسم جديد", disabled: p.saving, run: p.onAddSection },
    { id: "view", group: "الامتحان", label: simple ? "الانتقال إلى العرض الاحترافي" : "الانتقال إلى العرض المبسّط", run: () => changeView(simple ? "pro" : "simple") },
    { id: "help", group: "الامتحان", label: "اختصارات لوحة المفاتيح", run: () => setHelpOpen(true) }
  ];
  const openSection = (id: string) => { p.onOpenSection(id); if (!inspectorBeside) setDrawer("inspector"); };
  const outline = (
    <StudioOutline sections={sections} activeId={p.activeId} activeSectionId={p.inspectorSectionId} selectedIds={p.selectedIds} issuesOf={p.issuesOfQuestion}
      onPlace={placeQuestion} onNudge={nudge}
      readiness={readiness} examState={readinessState(readiness, p.decision)} blockers={p.decision.blockers.length} warnings={p.decision.warnings.length} marks={marks}
      onShowBlockers={() => { setDrawer(null); p.onStep("review"); }}
      onDistributeMarks={p.onDistributeMarks && (() => { setDrawer(null); p.onDistributeMarks?.(); })} onSelectAll={p.onSelectAll && (() => { setDrawer(null); p.onSelectAll?.(); })} disabled={p.saving} onOpenQuestion={openQuestion} onOpenSection={openSection} onAddSection={p.onAddSection} />
  );
  const inspector = (
    <StudioInspector target={target} tab={p.inspectorTab} onTab={p.onInspectorTab} scope={p.scope} actions={p.actions} sections={sections.map(s => ({ id: s.id, title: s.title }))}
      sectionCount={sections.length} blueprint={exam.blueprint} disabled={p.saving} mediaPending={!!(p.activeId && p.pendingMediaIds.has(p.activeId))}
      requestQuestionImage={p.requestQuestionImage} onOpenQuestionSettings={() => p.onOpenSection(null)} />
  );
  // ES8 — the messages about saving belong to the exam, not to one step: in the sheet on «المحتوى», above the page on every other step.
  const savedView = p.saving ? null : saveView(p.saveFacts, p.saveState);
  const saveAlerts = <SaveAlerts view={savedView} facts={p.saveFacts} notice={p.notice} error={p.error} hasWork={sections.some(s => s.questions.length > 0)} busy={p.saving || p.mediaPending} onSaveDraft={p.onSaveDraft} onFinalize={p.onFinalize} />;
  const header = (
    <>
      {saveAlerts}
      {view === null && (
        <div className="st-view-offer" role="note" data-view-offer>
          <span><b>جديد: العرض المبسّط.</b> مساحة أوسع للكتابة، والأدوات الأقل استخدامًا تحت «المزيد». يمكنك الرجوع في أي وقت.</span>
          <button type="button" className="st-btn is-small" onClick={() => changeView("simple")}>جرّب العرض المبسّط</button>
          <button type="button" className="st-btn is-ghost is-small" onClick={() => changeView("pro")}>إبقاء العرض الحالي</button>
        </div>
      )}
      {p.bulkBar}
    </>
  );
  // ES4 — from a card's button to the control it names, in the panel beside the sheet or the drawer.
  const [tabFocus, setTabFocus] = useState<{ part?: "code" } | null>(null);
  useEffect(() => {
    if (!tabFocus) return;
    const timer = window.setTimeout(() => {                               // after the drawer has taken focus to its first control
      const panel = [...document.querySelectorAll<HTMLElement>(".st-inspector [role='tabpanel']")].at(-1);
      const part = tabFocus.part === "code" ? panel?.querySelector(".sb-code-stimulus") : panel;
      const el = (tabFocus.part && part?.querySelector<HTMLElement>("textarea:not([disabled])")) || part?.querySelector<HTMLElement>("button:not([disabled]), input:not([disabled]):not([type='file']), select:not([disabled])");
      el?.scrollIntoView?.({ block: "nearest" });
      el?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [tabFocus]);
  // Stable identities for what every (memoized) question card receives: an edit re-renders the edited card only.
  const cardEvents = useStableHandlers({
    onActivate: (id: string) => { p.onOpenSection(null); p.onActivate(id); },
    onWrite: (id: string) => { p.onOpenSection(null); p.onWrite(id); },
    onDeactivate: () => p.onActivate(null),
    onOpenTab: (tab: InspectorTab, part?: "code") => { p.onInspectorTab(tab); p.onOpenSection(null); if (!inspectorBeside) setDrawer("inspector"); setTabFocus({ part }); },
    onOpenProperties: () => { p.onOpenSection(null); setDrawer("inspector"); }
  });
  const canvas = (
    <StudioCanvas sections={sections} scope={p.scope} actions={p.actions} activeId={p.activeId} selectedIds={p.selectedIds} flashId={p.flashId} disabled={p.saving}
      issuesOfSection={p.issuesOfSection} questionIssuesOfSection={p.questionIssuesOfSection} revealedQuestions={p.revealedQuestions}
      onActivate={cardEvents.onActivate} onWrite={cardEvents.onWrite} onDeactivate={cardEvents.onDeactivate} onOpenSection={openSection}
      onOpenTab={cardEvents.onOpenTab} onOpenProperties={simple ? cardEvents.onOpenProperties : undefined} onAddSection={p.onAddSection}
      header={header} insertOpen={insertOpen} onInsertOpen={setInsertOpen} insertExtras={p.addItems} subjectLabel={exam.blueprint?.subject?.label} onInsertPlace={placedAt} />
  );
  const bodyClass = "st-body" + (step !== "content" ? " is-wide" : !outlineBeside ? " no-outline no-inspector" : !inspectorBeside ? " no-inspector" : "");
  // ES2 — the tools menu: in the professional view the switch comes last, so every item keeps its place; in the simple view it comes
  // first, followed by what left the bar.
  const viewItem: ToolbarItem = { key: "view", label: simple ? "العرض الاحترافي" : "العرض المبسّط", icon: <IconLayers size={16} />, onSelect: () => changeView(simple ? "pro" : "simple") };
  const menuItems: ToolbarItem[] = !simple ? [...p.toolItems, viewItem] : [viewItem,
    ...(phone ? [{ key: "preview", label: "معاينة الامتحان", icon: <IconEye size={16} />, onSelect: p.onPreview, dialog: true }] : []),
    ...(p.history ? [{ key: "redo", label: "إعادة ما تراجعت عنه", icon: <IconRedo size={16} />, onSelect: () => p.history?.onRedo?.(), disabled: !p.history.canRedo || p.saving }] : []),
    { key: "commands", label: "الأوامر والبحث عن سؤال", icon: <IconSearch size={16} />, onSelect: () => setPaletteOpen(true), dialog: true },
    ...(step === "content" ? [{ key: "properties", label: "لوحة الخصائص", icon: <IconSliders size={16} />, onSelect: () => setDrawer("inspector"), dialog: true }] : []),
    ...p.toolItems];


  const forward = returning ? { step: "review" as const, label: "العودة إلى المراجعة", short: "المراجعة" }
    : nextStep ? { step: nextStep, label: "متابعة إلى " + nextLabel, short: "التالي" } : null;

  return (
    <SimpleViewContext.Provider value={simple}><ReviewFixContext.Provider value={reviewFix}>
      <header className="st-topbar">
        <h1 id={p.headingId} className="st-visually-hidden">{p.heading}</h1>
        <div className="st-topbar-start">
          {p.onExit && <button type="button" className="st-icon-btn sb-tb-exit" onClick={p.onExit} disabled={p.saving} aria-label="رجوع" title="رجوع"><IconChevronBack size={18} /></button>}
          <div className={"st-title" + (simple ? " is-simple" : "")}>
            <span className="st-crumb">{simple ? <span className="st-official" data-official-total>المجموع المعتمد: <b>{fmtMarks(marks.official)}</b></span> : <span className="st-crumb-name">استوديو الامتحان</span>}<StudioSaveStatus state={p.saving ? "saving" : p.saveState} view={savedView} /></span>
            <div className="st-title-row">
              <input ref={titleRef} className="st-title-input" value={exam.title ?? ""} placeholder="امتحان بلا عنوان" aria-label="عنوان الامتحان" onChange={e => p.onTitle(e.target.value)} disabled={p.saving} />
              <span className={"st-chip-dark" + (exam.status === "final" ? " is-final" : "")}>{exam.status === "final" ? "معتمد نهائيًا" : "مسودة"}</span>
            </div>
          </div>
        </div>
        <StudioStepper current={step} steps={steps} onSelect={p.onStep} />
        <div className="st-topbar-end">
          <div className="st-topbar-tools">
          {p.mediaPending && <span className="st-chip-dark" role="status">{p.mediaWait}</span>}
          {step === "content" && !outlineBeside && !phone && <button type="button" className="st-icon-btn" aria-label="هيكل الامتحان" title="هيكل الامتحان" onClick={() => setDrawer("outline")} aria-haspopup="dialog"><IconOutline size={18} /></button>}
          {step === "content" && !wide && !simple && !phone && <button type="button" className="st-icon-btn" aria-label="لوحة الخصائص" title="لوحة الخصائص" onClick={() => setDrawer("inspector")} aria-haspopup="dialog"><IconSliders size={18} /></button>}
          {p.history && <>
            <button type="button" className="st-icon-btn" aria-label="تراجع" title="تراجع (Ctrl+Z)" onClick={p.history.onUndo} disabled={!p.history.canUndo || p.saving}><IconUndo size={18} /></button>
            {!simple && <button type="button" className="st-icon-btn st-redo-btn" aria-label="إعادة" title="إعادة (Ctrl+Y)" onClick={p.history.onRedo} disabled={!p.history.canRedo || p.saving}><IconRedo size={18} /></button>}
          </>}
          {simple && step === "content" && <button type="button" className="st-btn st-add-btn" onClick={openInsert} disabled={p.saving || sections.length === 0}><IconPlus size={16} aria-hidden="true" /><span className="st-add-label">إضافة سؤال</span></button>}
          {!simple && <ActionMenu label="إضافة أسئلة" className="st-menu" icon={<IconPlus size={16} />} text="إضافة"><MenuItems items={[{ key: "manual", label: "سؤال جديد تكتبه", icon: <IconPlus size={16} />, onSelect: openInsert, disabled: p.saving || sections.length === 0 }, ...addItems]} /></ActionMenu>}
          {!simple && <button type="button" className="st-icon-btn st-palette-btn" onClick={() => setPaletteOpen(true)} aria-label="الأوامر (Ctrl+K)" title="الأوامر (Ctrl+K)" aria-haspopup="dialog"><IconSearch size={18} /></button>}
          <ActionMenu label={simple ? "المزيد من أدوات الامتحان" : "أدوات الامتحان"} className="st-menu" icon={<IconMore size={18} />} text={simple ? "المزيد" : undefined}><MenuItems items={menuItems} /></ActionMenu>
          <button type="button" className="st-icon-btn st-preview-btn" onClick={p.onPreview} aria-label="معاينة الامتحان كما يراه الطالب" title="معاينة الامتحان"><IconEye size={18} /></button>
          </div>
          {p.onSaveDraft && <button type="button" className="st-btn st-save-btn" onClick={p.onSaveDraft} disabled={p.saving || p.mediaPending} title={p.mediaPending ? p.mediaWait : undefined}><IconSave size={16} aria-hidden="true" /><span className="st-btn-label">{p.saving ? SAVE_LABELS.saving : SAVE_LABELS.saveDraft}</span></button>}
          {step === "publish" || !forward
            ? p.onFinalize && <button type="button" className={"st-btn is-primary st-next-btn" + (p.finalizeBlocked ? " is-gated" : "")} onClick={p.onFinalize} disabled={p.saving || p.mediaPending} aria-disabled={p.finalizeBlocked || undefined} aria-describedby={p.finalizeBlocked ? FINALIZE_WHY_ID : undefined}><IconCheck size={16} aria-hidden="true" /><span className="st-btn-label">{SAVE_LABELS.finalizeExam}</span></button>
            : <button type="button" className="st-btn is-primary st-next-btn" onClick={() => p.onStep(forward.step)} aria-label={forward.label}><span className="st-btn-label st-long" aria-hidden="true">{forward.label}</span><span className="st-short" aria-hidden="true">{forward.short}</span></button>}
          {step === "publish" && p.finalizeBlocked && <span id={FINALIZE_WHY_ID} className="st-visually-hidden">{finalizeReasons(p.decision).join(" ")}</span>}
        </div>
      </header>

      <div className={bodyClass}>
        {step === "content" ? <>
          {outlineBeside && outline}
          {canvas}
          {inspectorBeside && inspector}
        </> : <><div className="st-step-alerts">{saveAlerts}</div>{p.stepViews[step] ?? <div className="st-step-view"><div className="st-step-grid"><p className="st-summary-note"><IconFile size={16} aria-hidden="true" /> لا يوجد محتوى لهذه الخطوة.</p></div></div>}</>}
      </div>

      {phone && (
        <nav className="st-bottombar" aria-label="أقسام الاستوديو">
          <button type="button" aria-pressed={drawer === "outline"} onClick={() => { p.onStep("content"); setDrawer("outline"); }}><IconOutline size={18} aria-hidden="true" />المخطط</button>
          <button type="button" aria-pressed={step === "content" && drawer === null} onClick={() => { p.onStep("content"); setDrawer(null); }}><IconFile size={18} aria-hidden="true" />{simple ? "الأسئلة" : "المحتوى"}</button>
          <button type="button" aria-pressed={drawer === "inspector"} onClick={() => { p.onStep("content"); setDrawer("inspector"); }}><IconSliders size={18} aria-hidden="true" />الخصائص</button>
          <button type="button" aria-pressed={step === "review"} onClick={() => { setDrawer(null); p.onStep("review"); }}><IconCheck size={18} aria-hidden="true" />المراجعة</button>
        </nav>
      )}

      <Dialog open={drawer === "outline" && !outlineBeside} size="md" title="هيكل الامتحان" onClose={() => setDrawer(null)} className="st-drawer-shell">
        <div className="st-drawer" dir="rtl">{outline}</div>
      </Dialog>
      <p className="st-visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-studio-live>{announcement}</p>
      <StudioCommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      <Dialog open={helpOpen} size="sm" title="اختصارات لوحة المفاتيح" onClose={() => setHelpOpen(false)} className="st-help-dialog">
        <div className="st-drawer" dir="rtl">
          <dl className="st-shortcuts">
            <dt><kbd>Ctrl</kbd> + <kbd>K</kbd></dt><dd>الأوامر: الانتقال إلى سؤال أو خطوة، إضافة سؤال، الأدوات</dd>
            <dt><kbd>Ctrl</kbd> + <kbd>Enter</kbd></dt><dd>إضافة سؤال بعد السؤال المفتوح</dd>
            <dt><kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd></dt><dd>نقل السؤال المفتوح (أو المحدد في المخطط) مكانًا واحدًا، وعبر حدود الأقسام</dd>
            <dt><kbd>Ctrl</kbd> + <kbd>D</kbd></dt><dd>تكرار السؤال المفتوح</dd>
            <dt><kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd></dt><dd>تراجع / إعادة (خارج حقول الكتابة)</dd>
            <dt><kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd></dt><dd>في المخطط: التنقل بين الأسئلة وفتحها</dd>
            <dt><kbd>?</kbd></dt><dd>هذه القائمة</dd>
          </dl>
          <p className="st-cmd-hint"><IconKeyboard size={14} aria-hidden="true" /> على أجهزة Mac استخدم <kbd>⌘</kbd> بدل <kbd>Ctrl</kbd>.</p>
        </div>
      </Dialog>
      <Dialog open={drawer === "inspector" && !inspectorBeside} size="md" title="لوحة الخصائص" onClose={() => setDrawer(null)} className="st-drawer-shell">
        <div className="st-drawer" dir="rtl">{inspector}</div>
      </Dialog>
    </ReviewFixContext.Provider></SimpleViewContext.Provider>
  );
}

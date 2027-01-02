import { lazy, memo, Suspense, useState, type ReactNode } from "react";
import type { BuilderQuestion, BuilderQuestionType, BuilderSection } from "../examTypes";
import type { StructuredIssue } from "../examQuality";
import type { BuilderActions } from "../builder/builderActions";
import { GRADING_POLICY_LABELS } from "../examTypes";
import { newQuestion, sectionMaxMarks } from "../examBuilderState";
import { addScenario, createQuestionInScenario, scenarioOf } from "../scenarioBuilderOps";
import InlineIssues from "../builder/InlineIssues";
import { domIdPart } from "../builder/issueIndex";
import { IconPlus, IconSettings, IconLayers, IconChoice, IconToggle, IconText, IconMore } from "../icons";
import type { ToolbarItem } from "../builder/BuilderToolbar";
import StudioQuestionCard from "./StudioQuestionCard";
import { placeAtIndex } from "./insertPlace";
import { sameTypeQuestion } from "./sameType";
import { readShelf, writeShelf, shelfQuestion, shelfQuick, shelfRows, subjectOfBlueprint, withStar, withUsed, SHELF_STARS_MAX, SHELF_SUBJECTS, type ShelfEntry, type ShelfState, type ShelfSubject } from "./typeShelf";
import { useStableHandlers } from "./useStableHandlers";
import type { InspectorTab } from "./studioSteps";
const QuestionTypePalette = lazy(() => import("../questionTypes/QuestionTypePalette"));
const ScenarioBlockEditor = lazy(() => import("../scenario/ScenarioBlockEditor"));

// Phase 21F.3 / 21F.4 — the Studio canvas: the exam as a sheet. Each section is a card (number, counts, grading rule, title,
// instructions; «إعدادات القسم» opens its settings in the inspector), followed by its scenarios (the existing scenario editor) and
// its questions as Studio cards — collapsed to the student view except the ONE active card. Adding a question opens the existing
// type palette and makes the new question the active one.

type Props = {
  sections: readonly BuilderSection[];
  scope: string;
  actions: BuilderActions;
  activeId: string | null;
  selectedIds: ReadonlySet<string>;
  flashId: string;
  disabled: boolean;
  issuesOfSection: ReadonlyMap<string, readonly StructuredIssue[]>;
  questionIssuesOfSection: ReadonlyMap<string, ReadonlyMap<string, readonly StructuredIssue[]>>;
  revealedQuestions: ReadonlyMap<string, number>;
  onActivate: (questionId: string) => void;
  /** ES3 — open a question just added, ready for writing. */
  onWrite: (questionId: string) => void;
  onDeactivate: () => void;
  onOpenSection: (sectionId: string) => void;
  onOpenTab: (tab: InspectorTab, part?: "code") => void;
  /** ES2 — the simple view: the active card opens its own properties (no panel stands beside the sheet). */
  onOpenProperties?: () => void;
  onAddSection: () => void;
  /** Banners and the bulk-selection bar, shown above the sheet. */
  header?: ReactNode;
  /** Phase 21F.5 — the insert bar between two cards: which one is open ("sectionId:position"), and the bank / AI entries it offers. */
  insertOpen?: string | null;
  onInsertOpen?: (key: string | null) => void;
  insertExtras?: ToolbarItem[];
  /** ES5 — the subject written in the exam's blueprint: its types come first until the teacher chooses a subject. */
  subjectLabel?: string;
  /** ES3 — said before an extra opens: its questions go to this position. */
  onInsertPlace?: (sectionId: string, index: number) => void;
};

// Phase 21F.5 — the types a teacher adds most, one click away in the insert bar (every other type: «كل الأنواع…», the palette).
const QUICK_TYPES: { type: BuilderQuestionType; label: string; icon: ReactNode }[] = [
  { type: "multipleChoice", label: "اختيار من متعدد", icon: <IconChoice size={15} aria-hidden="true" /> },
  { type: "trueFalse", label: "صح أو خطأ", icon: <IconToggle size={15} aria-hidden="true" /> },
  { type: "shortAnswer", label: "إجابة قصيرة", icon: <IconText size={15} aria-hidden="true" /> }
];

const qCount = (n: number) => (n === 1 ? "سؤال واحد" : n === 2 ? "سؤالان" : n >= 3 && n <= 10 ? n + " أسئلة" : n + " سؤالًا");
const mCount = (n: number) => (n === 1 ? "علامة واحدة" : n === 2 ? "علامتان" : n >= 3 && n <= 10 ? n + " علامات" : n + " علامة");

export default memo(StudioCanvas);

function StudioCanvas(props: Props) {
  const { sections, scope, actions, disabled, onWrite, onAddSection, header, insertOpen = null, onInsertOpen, insertExtras = [], onInsertPlace, subjectLabel } = props;
  // The type palette, opened for one section (and, from a scenario, for that scenario: the new question joins it; from an insert bar,
  // at that position).
  const [palette, setPalette] = useState<{ sectionId: string; scenarioId: string | null; index?: number } | null>(null);
  const [shelf, setShelf] = useState(readShelf);
  const changeShelf = (next: ShelfState) => { setShelf(next); writeShelf(next); };
  const subject = shelf.subject ?? subjectOfBlueprint(subjectLabel);
  const rows = shelfRows(shelf, subject);
  const addPicked = (q: BuilderQuestion) => {
    const target = palette;
    setPalette(null);
    if (!target) return;
    const section = sections.find(s => s.id === target.sectionId);
    if (!section) return;
    if (target.scenarioId) { const next = createQuestionInScenario(section, target.scenarioId, q); actions.patchSection(scope, section.id, { scenarios: next.scenarios, questions: next.questions }); }
    else if (target.index !== undefined) actions.insertQuestion(scope, section.id, target.index, q);
    else actions.addQuestion(scope, section.id, q);
    onWrite(q.examQuestionId);
  };
  // ES4 — from the open card: the next question, right after it (after its scenario when it is part of one).
  const after = (sectionId: string, questionId: string) => {
    const section = sections.find(s => s.id === sectionId), at = section ? section.questions.findIndex(q => q.examQuestionId === questionId) : -1;
    if (!section || at < 0) return null;
    const { afterId } = placeAtIndex(section, at + 1);
    return { question: section.questions[at], index: section.questions.findIndex(q => q.examQuestionId === afterId) + 1 };
  };
  const next = useStableHandlers({
    onAddSame: (sectionId: string, questionId: string) => {
      const at = after(sectionId, questionId), q = at && sameTypeQuestion(at.question);
      if (at && q) { actions.insertQuestion(scope, sectionId, at.index, q); onWrite(q.examQuestionId); }
    },
    onAddOther: (sectionId: string, questionId: string) => {
      const at = after(sectionId, questionId);
      if (at) setPalette({ sectionId, scenarioId: null, index: at.index });
    }
  });
  return (
    <main className="st-canvas" aria-label="محتوى الامتحان" data-studio-scroller>
      <div className="st-sheet">
        {header}
        {sections.map((section, si) => (
          <StudioSection key={section.id} {...props} next={next} section={section} index={si} onAddQuestion={() => setPalette({ sectionId: section.id, scenarioId: null })}
            onAddToScenario={scenarioId => setPalette({ sectionId: section.id, scenarioId })}
            renderInsert={onInsertOpen ? (sectionId, position) => {
              const key = sectionId + ":" + position;
              const close = () => onInsertOpen(null);
              return <InsertBar key={"ins-" + key} place={key} start={section.questions.length === 0} first={sections.every(s => s.questions.length === 0)} open={insertOpen === key} disabled={disabled} label={"إضافة سؤال في الموضع " + (position + 1) + " من القسم " + (si + 1)}
                onToggle={() => onInsertOpen(insertOpen === key ? null : key)}
                own={shelfQuick(subject)}
                onQuick={id => { const q = shelfQuestion(id); close(); if (!q) return; changeShelf(withUsed(shelf, id)); actions.insertQuestion(scope, sectionId, position, q); onWrite(q.examQuestionId); }}
                onAll={() => { close(); setPalette({ sectionId, scenarioId: null, index: position }); }}
                extras={insertExtras.map(item => ({ ...item, onSelect: () => { close(); onInsertPlace?.(sectionId, position); item.onSelect(); } }))} />;
            } : undefined} />
        ))}
        <button type="button" className="st-add-zone" onClick={onAddSection} disabled={disabled}><IconPlus size={15} aria-hidden="true" />إضافة قسم</button>
      </div>
      {palette && (
        <Suspense fallback={null}>
          <QuestionTypePalette open onClose={() => setPalette(null)} onPick={key => addPicked(newQuestion(key as BuilderQuestionType))} onPickNode={q => addPicked(q)}
            shelf={{
              subjects: SHELF_SUBJECTS, subject, onSubject: key => changeShelf({ ...shelf, subject: key as ShelfSubject }),
              rows: [{ title: "الشائع", entries: rows.common }, { title: "المفضلة", entries: rows.stars, empty: "اضغط النجمة على أي نوع ليظهر هنا." }, { title: "المستخدم مؤخرًا", entries: rows.recent }],
              starred: id => shelf.stars.includes(id), onStar: id => changeShelf(withStar(shelf, id)), starsFull: shelf.stars.length >= SHELF_STARS_MAX,
              onUse: id => changeShelf(withUsed(shelf, id)), question: shelfQuestion
            }} />
        </Suspense>
      )}
    </main>
  );
}

function StudioSection({ section, index, scope, actions, activeId, selectedIds, flashId, disabled, issuesOfSection, questionIssuesOfSection, revealedQuestions, onActivate, onDeactivate, onOpenSection, onOpenTab, onOpenProperties, next, onAddQuestion, onAddToScenario, renderInsert }: Props & { next: { onAddSame: (sectionId: string, questionId: string) => void; onAddOther: (sectionId: string, questionId: string) => void }; section: BuilderSection; index: number; onAddQuestion: () => void; onAddToScenario: (scenarioId: string) => void; renderInsert?: (sectionId: string, position: number) => ReactNode }) {
  const scenarios = Array.isArray(section.scenarios) ? section.scenarios : [];
  // ES3 — an empty section says so by offering its first question, not by a warning next to the offer.
  const sectionIssues = section.questions.length ? issuesOfSection.get(section.id) : issuesOfSection.get(section.id)?.filter(i => i.code !== "EMPTY_SECTION");
  const qIssues = questionIssuesOfSection.get(section.id);
  const applySection = (next: BuilderSection) => { if (next !== section) actions.patchSection(scope, section.id, { scenarios: next.scenarios, questions: next.questions }); };
  return (
    <>
      <section className="st-section-card" data-section-id={section.id} tabIndex={-1} aria-label={"القسم " + (index + 1) + ": " + (section.title || "قسم بلا عنوان")}>
        <div className="st-section-row">
          <span className="st-section-eyebrow">القسم {index + 1}</span>
          <span className="st-section-meta">{qCount(section.questions.length)} · {mCount(sectionMaxMarks(section))} · {GRADING_POLICY_LABELS[section.gradingPolicy] ?? ""}</span>
          <span className="st-grow" />
          <button type="button" className="st-btn is-ghost is-small" onClick={() => onOpenSection(section.id)} aria-label={"إعدادات القسم " + (index + 1)}><IconSettings size={15} aria-hidden="true" />إعدادات القسم</button>
        </div>
        {sectionIssues && sectionIssues.length > 0 && <InlineIssues id={"sb-issues-s-" + domIdPart(section.id)} issues={sectionIssues} label={"مشكلات القسم " + (index + 1)} />}
        <h3>{section.title || "قسم بلا عنوان"}</h3>
        {section.instructions?.trim() && <p className="st-instr">{section.instructions}</p>}
      </section>
      {scenarios.length > 0 && (
        <Suspense fallback={<p className="st-summary-note" role="status">جارٍ تحميل محرر السيناريو…</p>}>
          <ol className="sb-scenarios st-scenarios" aria-label={"سيناريوهات القسم " + (index + 1)}>
            {scenarios.map((sc, i) => <ScenarioBlockEditor key={sc.id} section={section} scenario={sc} index={i} total={scenarios.length} disabled={disabled} onSection={applySection} onCreateQuestion={() => onAddToScenario(sc.id)} />)}
          </ol>
        </Suspense>
      )}
      {renderInsert?.(section.id, 0)}
      {section.questions.map((q, i) => {
        const sc = scenarioOf(section, q.examQuestionId);
        return (
          <div key={q.examQuestionId} className="st-card-slot">
            <StudioQuestionCard question={q} index={i} total={section.questions.length} sectionId={section.id} scope={scope} actions={actions}
              active={activeId === q.examQuestionId} selected={selectedIds.has(q.examQuestionId)} flash={flashId === q.examQuestionId} disabled={disabled}
              issues={qIssues?.get(q.examQuestionId)} revealIssues={revealedQuestions.get(q.examQuestionId)} scenarioLabel={sc ? (sc.title?.trim() || "سيناريو") : undefined}
              onActivate={onActivate} onDeactivate={onDeactivate} onOpenTab={onOpenTab} onOpenProperties={onOpenProperties} {...next} />
            {renderInsert?.(section.id, i + 1)}
          </div>
        );
      })}
      <div className="st-section-end">
        <button type="button" className="st-add-zone" onClick={onAddQuestion} disabled={disabled} aria-haspopup="dialog" data-add-question data-add-question-section={section.id}><IconPlus size={15} aria-hidden="true" />إضافة سؤال إلى القسم {index + 1}</button>
        <button type="button" className="st-add-zone" onClick={() => applySection(addScenario(section))} disabled={disabled}><IconLayers size={15} aria-hidden="true" />إضافة سيناريو</button>
      </div>
    </>
  );
}

/** Phase 21F.5 — «+» between two cards: the quick types, every type, and the bank / AI entries; the new question takes that place.
 *  ES3 — an empty section shows the choices at once, as the way to start it. */
function InsertBar({ place, start, first, open, disabled, label, onToggle, own, onQuick, onAll, extras }: { own: readonly ShelfEntry[]; place: string; start: boolean; first: boolean; open: boolean; disabled: boolean; label: string; onToggle: () => void; onQuick: (id: string) => void; onAll: () => void; extras: ToolbarItem[] }) {
  return (
    <>
      {!start && <div className={"st-insert" + (open ? " is-open" : "")}>
        <button type="button" className="st-insert-btn" onClick={onToggle} disabled={disabled} aria-expanded={open} aria-label={label} title={label}><IconPlus size={14} aria-hidden="true" /></button>
      </div>}
      {(open || start) && (
        <div className={"st-insert-menu" + (start ? " is-start" : "")} role="group" aria-label={label} data-insert={place}>
          {start && <p className="st-start-line"><b>{first ? "ابدأ بسؤالك الأول" : "أضف أول سؤال في هذا القسم"}</b> اكتبه بنفسك أو خذه من مصدر آخر.</p>}
          {own.map(e => <button key={e.id} type="button" className="st-btn" onClick={() => onQuick(e.id)} disabled={disabled}>{e.label}</button>)}
          {QUICK_TYPES.map(t => <button key={t.type} type="button" className="st-btn" onClick={() => onQuick("type:" + t.type)} disabled={disabled}>{t.icon}{t.label}</button>)}
          <button type="button" className="st-btn" onClick={onAll} disabled={disabled} aria-haspopup="dialog"><IconMore size={15} aria-hidden="true" />كل الأنواع…</button>
          {extras.length > 0 && <span className="st-sep" aria-hidden="true" />}
          {extras.map(item => <button key={item.key} type="button" className={"st-btn" + (item.key.startsWith("ai") ? " is-ai" : "")} onClick={item.onSelect} disabled={item.disabled} aria-haspopup={item.dialog ? "dialog" : undefined}>{item.icon}{item.label}</button>)}
        </div>
      )}
    </>
  );
}

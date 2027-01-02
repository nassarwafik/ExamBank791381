import { useContext, useEffect, useRef, type ReactNode } from "react";
import type { StructuredExam } from "../examTypes";
import type { ToolbarItem } from "../builder/BuilderToolbar";
import { IconChevronBack, IconFile } from "../icons";
import { ReviewFixContext } from "./reviewFix";
import { SimpleViewContext } from "./simpleView";
import type { StudioStepKey } from "./studioSteps";

// Phase 21F.7 — the Studio's setup step: the exam's identity (title), its cover and general instructions (the EXISTING cover editor,
// passed in by the builder) and the design tools a teacher sets up before writing questions (blueprint, quality policies, academic
// presets, presentation). Every tool is the builder's own menu item: the same handler, dialog and gate as the «أدوات» menu.

type Props = {
  exam: StructuredExam;
  onTitle: (title: string) => void;
  coverEditor: ReactNode;
  /** Phase T12 — the «أدوات الطالب» panel (the builder's own StudentToolsEditor), shown as its own titled panel of this step. */
  studentTools?: ReactNode;
  tools: readonly ToolbarItem[];
  disabled: boolean;
  onStep: (step: StudioStepKey) => void;
};

/** The setup tools, in the order a teacher meets them, each with what it is for. */
const SETUP_TOOLS: readonly { key: string; note: string }[] = [
  { key: "blueprint", note: "المادة والمواضيع والأهداف والقيود العددية للامتحان." },
  { key: "policy", note: "القواعد التي تمنع الاعتماد أو تنبّه قبل النشر." },
  { key: "presets", note: "ابدأ من تصميم أكاديمي محفوظ، أو احفظ هذا التصميم كقالب." },
  { key: "studio", note: "السمة والخطوط وشكل الصفحة كما يراها الطالب." }
];
const titleId = "st-setup-title";

export default function StudioSetup({ exam, onTitle, coverEditor, studentTools, tools, disabled, onStep }: Props) {
  const questions = exam.sections.reduce((n, s) => n + s.questions.length, 0);
  const available = SETUP_TOOLS.map(t => ({ ...t, item: tools.find(i => i.key === t.key) })).filter((t): t is { key: string; note: string; item: ToolbarItem } => !!t.item);
  // ES1 — opened from the review to fix the cover: its panel comes into view and takes focus, once.
  const simple = useContext(SimpleViewContext);
  const coverRef = useRef<HTMLElement>(null);
  const { focus, focused } = useContext(ReviewFixContext);
  useEffect(() => {
    if (focus !== "cover") return;
    coverRef.current?.scrollIntoView?.({ block: "start" });
    coverRef.current?.focus({ preventScroll: true });
    focused();
  }, [focus, focused]);
  return (
    <div className="st-step-view st-setup" data-studio-step="setup">
      <div className="st-step-grid">
        <header className="st-step-head">
          <div>
            <h2>{simple ? "بيانات الامتحان" : "إعداد الامتحان"}</h2>
            <p>العنوان، وأدوات الطالب أثناء الامتحان، والغلاف والتعليمات العامة، وأدوات التصميم قبل كتابة الأسئلة.</p>
          </div>
          <div className="st-row-actions">
            <button type="button" className="st-btn is-primary" onClick={() => onStep("content")}>{simple ? "متابعة إلى الأسئلة" : "متابعة إلى المحتوى"}<IconChevronBack size={16} aria-hidden="true" /></button>
          </div>
        </header>
        <div className="st-cols is-two">
          <section className="st-panel" aria-labelledby="st-setup-identity">
            <h3 id="st-setup-identity">هوية الامتحان</h3>
            <label className="st-field" htmlFor={titleId}>
              <span>عنوان الامتحان</span>
              <input id={titleId} className="st-input is-large" value={exam.title ?? ""} placeholder="امتحان بلا عنوان" onChange={e => onTitle(e.target.value)} disabled={disabled} />
            </label>
            <dl className="st-kv">
              <dt>الأقسام</dt><dd>{exam.sections.length}</dd>
              <dt>الأسئلة</dt><dd>{questions}</dd>
              <dt>الحالة</dt><dd>{exam.status === "final" ? "معتمد نهائيًا" : "مسودة"}</dd>
            </dl>
          </section>
          <section className="st-panel" aria-labelledby="st-setup-tools">
            <h3 id="st-setup-tools">أدوات التصميم</h3>
            {available.length
              ? <ul className="st-tool-list">{available.map(({ key, note, item }) => (
                  <li key={key} className="st-tool" data-setup-tool={key}>
                    <span className="st-tool-ic" aria-hidden="true">{item.icon ?? <IconFile size={18} />}</span>
                    <div><b>{item.label}</b><span>{note}</span></div>
                    <button type="button" className="st-btn is-small" onClick={item.onSelect} disabled={item.disabled} aria-haspopup={item.dialog ? "dialog" : undefined} aria-label={"فتح " + item.label}>فتح</button>
                  </li>
                ))}</ul>
              : <p className="st-sub">لا توجد أدوات تصميم متاحة.</p>}
          </section>
        </div>
        {studentTools && (
          <section className="st-panel st-setup-student-tools" aria-label="أدوات الطالب أثناء الامتحان" data-setup-panel="student-tools">
            {studentTools}
          </section>
        )}
        <section ref={coverRef} tabIndex={-1} className="st-panel st-setup-cover" aria-label="الغلاف والتعليمات العامة">
          {coverEditor}
        </section>
      </div>
    </div>
  );
}

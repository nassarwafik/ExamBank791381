// Assignment templates P5 — «ابدأ من قالب» (the top of the create form's first step) and «احفظ هذه الإعدادات كقالب» (its review
// step). Applying a template changes settings and instructions only; the content, the classes and the title stay as they are.
import { useEffect, useRef, useState } from "react";
import IconButton from "../ui/IconButton";
import { IconTrash } from "../icons";
import { assignmentTypeLabel } from "./assignmentType";
import { templateSummary, MAX_TEMPLATE_NAME, type AssignmentTemplate } from "./assignmentTemplates";

export type TemplatesProps = {
  builtin: ReadonlyArray<AssignmentTemplate>;
  mine: ReadonlyArray<AssignmentTemplate>;
  state: "idle" | "loading" | "ready" | "error";
  max: number;
  busy: string;
  appliedId: string;
  note: string;
  load: () => void | Promise<void>;
  apply: (t: AssignmentTemplate) => void;
  save: (name: string) => Promise<boolean>;
  remove: (t: AssignmentTemplate) => void | Promise<void>;
};

function TemplateCard({ t, applied, onApply, onRemove, removing, disabled }: { t: AssignmentTemplate; applied: boolean; onApply: () => void; onRemove?: () => void; removing?: boolean; disabled?: boolean }) {
  const typeTag = t.assignmentType ? assignmentTypeLabel(t.assignmentType) : "بدون نوع";   // not repeated when the name already says it
  return (
    <li className={"eb-template-card" + (applied ? " is-applied" : "")}>
      <button type="button" className="eb-template-apply" aria-pressed={applied} onClick={onApply} disabled={disabled}>
        <span className="eb-template-head"><strong>{t.name}</strong>{typeTag !== t.name && <span className="eb-template-type">{typeTag}</span>}</span>
        <small className="eb-template-summary">{templateSummary(t)}</small>
      </button>
      {onRemove && <IconButton label={"حذف القالب " + t.name} icon={<IconTrash size={16} />} className="eb-template-remove" onClick={onRemove} disabled={disabled} aria-busy={removing || undefined} />}
    </li>
  );
}

export function AssignmentTemplateBar({ templates: t }: { templates: TemplatesProps }) {
  const asked = useRef(false), [confirmId, setConfirmId] = useState("");
  // Read once, when the form first shows the bar (the list is kept while the workspace lives).
  useEffect(() => { if (!asked.current) { asked.current = true; void t.load(); } });
  const confirming = t.mine.find(x => x.id === confirmId) || null;
  return (
    <section className="eb-composer-section eb-template-bar" aria-labelledby="eb-template-bar-title">
      <h3 id="eb-template-bar-title" className="eb-subheading">ابدأ من قالب</h3>
      <p className="eb-muted eb-template-lead">يضبط القالب النوع والمواعيد والمحاولات والقواعد والتعليمات، ولا يغيّر المحتوى أو العنوان أو الصفوف. يمكنك تغيير أي إعداد بعده.</p>
      <ul className="eb-template-list" aria-label="القوالب الجاهزة">
        {t.builtin.map(x => <TemplateCard key={x.id} t={x} applied={t.appliedId === x.id} onApply={() => t.apply(x)} />)}
      </ul>
      <h4 className="eb-template-group">قوالبي</h4>
      {t.state === "loading" && <p className="eb-muted" role="status">جارٍ تحميل قوالبك…</p>}
      {t.state === "error" && <p className="eb-muted" role="status">تعذر تحميل قوالبك الآن؛ القوالب الجاهزة متاحة.</p>}
      {t.state === "ready" && !t.mine.length && <p className="eb-muted">لم تحفظ قوالب بعد. يمكنك حفظ إعدادات أي واجب كقالب من خطوة «المراجعة».</p>}
      {t.mine.length > 0 && <ul className="eb-template-list" aria-label="قوالبي">
        {t.mine.map(x => <TemplateCard key={x.id} t={x} applied={t.appliedId === x.id} onApply={() => t.apply(x)} onRemove={() => setConfirmId(x.id)} removing={t.busy === x.id} disabled={!!t.busy} />)}
      </ul>}
      {confirming && <div className="eb-template-confirm" role="group" aria-label="تأكيد حذف القالب">
        <span>حذف القالب «{confirming.name}»؟ لا يتأثر أي واجب أُنشئ منه.</span>
        <button type="button" className="eb-button is-small is-danger" onClick={() => { setConfirmId(""); void t.remove(confirming); }} disabled={!!t.busy}>حذف القالب</button>
        <button type="button" className="eb-button is-small" onClick={() => setConfirmId("")}>إلغاء</button>
      </div>}
      {t.note && <p className="eb-template-note" role="status">{t.note}</p>}
    </section>
  );
}

export function AssignmentTemplateSave({ templates: t }: { templates: TemplatesProps }) {
  const [name, setName] = useState("");
  const full = t.state === "ready" && t.mine.length >= t.max;
  async function save() { if (await t.save(name)) setName(""); }
  return (
    <fieldset className="eb-template-save">
      <legend className="eb-subheading">احفظ هذه الإعدادات كقالب</legend>
      <p className="eb-muted">يُحفظ النوع والمدة حتى آخر موعد والمحاولات والقواعد والتعليمات، دون المحتوى والعنوان والصفوف.</p>
      <div className="eb-template-save-row">
        <label>اسم القالب<input value={name} maxLength={MAX_TEMPLATE_NAME} onChange={e => setName(e.target.value)} placeholder="مثال: اختبار نهاية الوحدة" /></label>
        <button type="button" className="eb-button is-small" onClick={() => void save()} disabled={!name.trim() || !!t.busy || full} aria-busy={t.busy === "save" || undefined}>حفظ كقالب</button>
      </div>
      {full && <p className="eb-muted" role="status">وصلت إلى الحد الأقصى ({t.max} قالبًا). احذف قالبًا من «ابدأ من قالب» قبل حفظ قالب جديد.</p>}
    </fieldset>
  );
}

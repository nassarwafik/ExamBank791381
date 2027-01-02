import { useId, useMemo, useRef, useState } from "react";
import Dialog from "../ui/Dialog";
import { useConfirm } from "../ui/useConfirm";
import type { BuilderQuestion } from "../examTypes";
import type { InsertOutcome } from "../BankQuestionPicker";
import type { InsertDestination } from "./insertPlace";
import { codeLabel, draftProblems, draftQuestion, PASTE_MAX_CHARS, PASTE_MAX_QUESTIONS, readPastedQuestions, type PastedDraft, type PasteNote } from "./pastedQuestions";
import "./pasteQuestions.css";

// ES6 — «لصق أسئلة من نص»: the text, then an editable preview of what was read, then one explicit insertion at the place shown. Nothing is added
// while a chosen question has a problem; closing adds nothing; the whole group is one step of «تراجع».
type Props = {
  onClose: () => void;
  sections: { id: string; title: string }[];
  defaultSectionId?: string;
  destinationOf: (sectionId: string) => InsertDestination | null;
  onInsert: (questions: BuilderQuestion[], sectionId: string, afterId: string | null) => InsertOutcome | Promise<InsertOutcome>;
  disabled?: boolean;
};
const EXAMPLE = "ما وظيفة الراوتر؟\n- توصيل جهاز بالطاقة\n* ربط الشبكات المختلفة\n- حفظ الملفات\n- طباعة المستندات\nالعلامة: 5";
const questions = (n: number) => (n === 1 ? "سؤال واحد" : n === 2 ? "سؤالان" : n <= 10 ? n + " أسئلة" : n + " سؤالًا");
const added = (n: number) => (n === 1 ? "سؤالًا واحدًا" : n === 2 ? "سؤالين" : questions(n));

export default function PasteQuestionsDialog({ onClose, sections, defaultSectionId, destinationOf, onInsert, disabled }: Props) {
  const uid = useId();
  const [source, setSource] = useState("");
  const [read, setRead] = useState<{ drafts: PastedDraft[]; notes: PasteNote[] } | null>(null);
  const [edited, setEdited] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());   // drafts the teacher leaves out
  const [target, setTarget] = useState(() => sections.find(s => s.id === defaultSectionId)?.id ?? sections[0]?.id ?? "");
  const [marks, setMarks] = useState("1");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const serial = useRef(0);
  const { confirm, confirmDialog } = useConfirm();

  const problems = useMemo(() => new Map((read?.drafts ?? []).map(d => [d.key, draftProblems(d, marks)])), [read, marks]);
  const chosen = (read?.drafts ?? []).filter(d => !left.has(d.key));
  const blocked = chosen.filter(d => problems.get(d.key)?.length);
  const destination = sections.some(s => s.id === target) ? destinationOf(target) : null;
  const tooMany = chosen.length > PASTE_MAX_QUESTIONS, strayLines = read?.notes.length ?? 0;
  const ready = !!read && chosen.length > 0 && !blocked.length && !tooMany && !strayLines && !!destination && !busy && !disabled;

  const readText = () => {
    if (source.length > PASTE_MAX_CHARS) { setError("النص أطول من الحد المسموح. الصقه على دفعات."); return; }
    const next = readPastedQuestions(source);
    if (!next.drafts.length) { setError("لم يُعثر على سؤال في النص."); return; }
    setRead(next); setLeft(new Set()); setEdited(false); setError("");
  };
  const back = async () => {
    if (edited && !(await confirm({ title: "العودة إلى النص", message: "تعديلاتك في المعاينة لا تُكتب في النص، وستضيع عند قراءته من جديد.", confirmLabel: "العودة إلى النص", cancelLabel: "البقاء في المعاينة", tone: "danger" }))) return;
    setRead(null); setError("");
    window.setTimeout(() => textRef.current?.focus(), 0);
  };
  const close = async () => {
    if (busy) return;
    if (edited && !(await confirm({ title: "إغلاق دون إضافة", message: "لم تُضف الأسئلة بعد. ستضيع تعديلاتك في المعاينة.", confirmLabel: "إغلاق", cancelLabel: "متابعة التعديل", tone: "danger" }))) return;
    onClose();
  };
  const change = (key: string, patch: (d: PastedDraft) => Partial<PastedDraft>) => { setEdited(true); setError(""); setRead(r => r && { ...r, drafts: r.drafts.map(d => (d.key === key ? { ...d, ...patch(d) } : d)) }); };
  const insert = async () => {
    if (!ready || !destination) return;
    setBusy(true); setError("");
    const outcome = await onInsert(chosen.map(d => draftQuestion(d, marks)), target, destination.afterId);
    if (outcome === "ok") { onClose(); return; }
    setBusy(false);
    setError(outcome === "missing-target" ? "القسم المستهدف لم يعد موجودًا. اختر قسمًا آخر." : outcome === "missing-place" ? "السؤال الذي كانت الأسئلة ستُضاف بعده لم يعد في مكانه. راجع الوجهة ثم أعد المحاولة." : "تغيّر الامتحان المفتوح ولم يُضف شيء. أعد المحاولة.");
  };
  const note = (n: PasteNote, drop?: () => void) => (
    <li key={n.line + n.message} className={n.blocking ? "is-blocking" : undefined} data-paste-note={n.line}>
      <span>{n.blocking || n.text ? "السطر " + n.line + ": " : ""}{n.message}</span>
      {n.text && <code dir="auto">{n.text}</code>}
      {drop && <button type="button" className="eb-button is-quiet is-small" onClick={drop} aria-label={(n.blocking ? "تجاهل السطر " : "إخفاء ملاحظة السطر ") + n.line}>{n.blocking ? "تجاهل السطر" : "إخفاء"}</button>}
    </li>
  );

  return (
    <>
      <Dialog open onClose={() => { void close(); }} size="lg" title="لصق أسئلة من نص" className="pq-dialog" initialFocusRef={textRef}
        footer={read ? (
          <>
            {error ? <p id={uid + "-state"} className="pq-state is-error" role="alert">{error}</p>
              : <p id={uid + "-state"} className="pq-state" role="status">{tooMany ? "الحد الأقصى " + PASTE_MAX_QUESTIONS + " سؤالًا في المرة الواحدة." : strayLines ? "في أول النص سطر لم يُقرأ." : !chosen.length ? "لم تختر أي سؤال." : blocked.length ? "تحتاج إلى تصحيح: " + questions(blocked.length) + "." : "جاهز للإضافة: " + questions(chosen.length) + "."}</p>}
            <button type="button" className="eb-button" onClick={() => { void back(); }} disabled={busy}>العودة إلى النص</button>
            <button type="button" className="eb-button" onClick={() => { void close(); }} disabled={busy}>إلغاء</button>
            <button type="button" className="eb-button is-primary" onClick={() => { void insert(); }} disabled={!ready} aria-busy={busy || undefined} aria-describedby={uid + "-state"}>{chosen.length ? "إضافة " + added(chosen.length) : "إضافة"}</button>
          </>
        ) : (
          <>
            <button type="button" className="eb-button" onClick={() => { void close(); }}>إلغاء</button>
            <button type="button" className="eb-button is-primary" onClick={readText} disabled={!source.trim()}>معاينة الأسئلة</button>
          </>
        )}>
        {!read ? (
          <div className="pq-body">
            <label className="pq-label" htmlFor={uid + "-text"}>نص الأسئلة</label>
            <textarea id={uid + "-text"} ref={textRef} className="sb-input pq-source" dir="auto" rows={12} value={source} spellCheck={false} onChange={e => { setSource(e.target.value); setError(""); }} placeholder={EXAMPLE} />
            <p className="sb-hint">يُقرأ النص في متصفحك ولا يُرسل إلى أي خدمة.</p>
            <details className="pq-help">
              <summary>طريقة الكتابة</summary>
              <ul>
                <li>اكتب نص السؤال، ثم كل بديل في سطر يبدأ بشرطة ومسافة. ابدأ البديل الصحيح بنجمة ومسافة.</li>
                <li>اكتب العلامة في سطر مثل «العلامة: 5». إن لم تكتبها أُخذت العلامة العامة التي تحددها في المعاينة.</li>
                <li>افصل بين الأسئلة بسطر فارغ. السؤال بلا بدائل يصبح إجابة قصيرة تصححها يدويًا.</li>
                <li>ضع الكود وأوامر الأجهزة بين سطرين من <code dir="ltr">```</code> فتبقى النجوم والشرطات فيها كما هي. اكتب اسم اللغة بعد العلامة الأولى، مثل <code dir="ltr">```csharp</code>، ليُرفق الكود بالسؤال.</li>
              </ul>
              <pre dir="auto">{EXAMPLE}</pre>
              {!source && <button type="button" className="eb-button is-small" onClick={() => setSource(EXAMPLE)}>تجربة المثال</button>}
            </details>
          </div>
        ) : (
          <div className="pq-body">
            <div className="pq-target">
              <label><span>القسم</span><select className="sb-input sb-input-sm" value={destination ? target : ""} disabled={busy} onChange={e => { setTarget(e.target.value); setError(""); }}>{!destination && <option value="">اختر القسم…</option>}{sections.map(s => <option key={s.id} value={s.id}>{s.title || "قسم"}</option>)}</select></label>
              <label><span>علامة السؤال الذي لم تُكتب علامته</span><input className="sb-input sb-input-sm" inputMode="decimal" value={marks} disabled={busy} onChange={e => { setMarks(e.target.value); setError(""); }} /></label>
              {destination && <span className="sb-hint" data-insert-destination>{(chosen.length > 1 ? "ستُضاف الأسئلة " : "سيُضاف السؤال ") + destination.text}</span>}
            </div>
            {read.notes.length > 0 && <ul className="pq-notes">{read.notes.map(n => note(n, () => { setEdited(true); setRead(r => r && { ...r, notes: r.notes.filter(x => x !== n) }); }))}</ul>}
            <ol className="pq-list" aria-label="الأسئلة المقروءة">
              {read.drafts.map((d, i) => {
                const out = left.has(d.key), own = out ? [] : problems.get(d.key) ?? [], name = "السؤال " + (i + 1), ids = uid + d.key;
                return (
                  <li key={d.key} className={"pq-item" + (out ? " is-out" : own.length ? " is-blocked" : "")} data-paste-draft={d.line}>
                    <div className="pq-item-head">
                      <label className="pq-check"><input type="checkbox" checked={!out} disabled={busy} onChange={() => setLeft(prev => { const next = new Set(prev); if (!next.delete(d.key)) next.add(d.key); return next; })} /><b>{name}</b></label>
                      <span className="pq-type">{d.options.length ? "اختيار من متعدد" : "إجابة قصيرة، تصحيح يدوي"}</span>
                      <label className="pq-marks"><span>العلامة</span><input className="sb-input sb-input-sm" inputMode="decimal" value={d.marks} placeholder={marks} disabled={out || busy} aria-label={"علامة " + name} onChange={e => change(d.key, () => ({ marks: e.target.value }))} /></label>
                    </div>
                    {!out && <>
                      {own.length > 0 && <ul className="pq-problems" id={ids + "-p"}>{own.map(m => <li key={m}>{m}</li>)}</ul>}
                      {d.notes.length > 0 && <ul className="pq-notes">{d.notes.map(n => note(n, () => change(d.key, x => ({ notes: x.notes.filter(y => y !== n) }))))}</ul>}
                      <textarea className="sb-input" dir="auto" rows={Math.min(8, Math.max(2, d.text.split("\n").length))} value={d.text} disabled={busy} aria-label={"نص " + name} aria-invalid={own.length > 0 || undefined} aria-describedby={own.length ? ids + "-p" : undefined} onChange={e => change(d.key, () => ({ text: e.target.value }))} />
                      {d.code && <div className="pq-code"><span>كود مرفق: <bdi>{codeLabel(d.code.language)}</bdi></span><button type="button" className="eb-button is-quiet is-small" disabled={busy} aria-label={"إزالة كود " + name} onClick={() => change(d.key, () => ({ code: null }))}>إزالة</button>
                        <textarea className="sb-input" dir="ltr" lang="en" spellCheck={false} rows={Math.min(10, d.code.source.split("\n").length + 1)} value={d.code.source} disabled={busy} aria-label={"كود " + name} onChange={e => change(d.key, x => ({ code: x.code && { ...x.code, source: e.target.value } }))} /></div>}
                      {d.options.map((o, j) => (
                        <div key={o.key} className={"pq-option" + (o.key === d.correct ? " is-correct" : "")}>
                          <label><input type="radio" name={ids} checked={o.key === d.correct} disabled={busy} aria-label={"البديل " + (j + 1) + " هو الصحيح في " + name} onChange={() => change(d.key, () => ({ correct: o.key }))} />الصحيح</label>
                          <input className="sb-input" dir="auto" value={o.text} disabled={busy} aria-label={"البديل " + (j + 1) + " في " + name} onChange={e => change(d.key, x => ({ options: x.options.map(y => (y.key === o.key ? { ...y, text: e.target.value } : y)) }))} />
                          <button type="button" className="eb-button is-quiet is-small" disabled={busy} aria-label={"حذف البديل " + (j + 1) + " من " + name} onClick={() => change(d.key, x => ({ options: x.options.filter(y => y.key !== o.key), correct: x.correct === o.key ? null : x.correct }))}>حذف</button>
                        </div>
                      ))}
                      <button type="button" className="eb-button is-quiet is-small pq-add" disabled={busy} aria-label={"إضافة بديل إلى " + name} onClick={() => change(d.key, x => ({ options: [...x.options, { key: "n" + (serial.current += 1), text: "" }] }))}>+ إضافة بديل</button>
                    </>}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        {!read && error && <p className="sb-banner sb-banner-error" role="alert">{error}</p>}
      </Dialog>
      {confirmDialog}
    </>
  );
}

import { useId, useMemo, useState } from "react";
import Dialog from "../ui/Dialog";
import type { BuilderSection, StructuredExam } from "../examTypes";
import { questionTypeLabel } from "../questionTypeCatalog";
import { currentMarks, firstScope, planMarks, type MarksMode, type MarksStep } from "./marksPlan";
import { draftMarks } from "./pastedQuestions";
import { fmtMarks } from "./studioMarks";
import "./marksPlan.css";

// ES7 — «توزيع العلامات»: the teacher chooses the total and how it is shared; every question shows its marks before and after; nothing changes
// until «تطبيق», which is one step of «تراجع». The arithmetic is marksPlan.ts'.
type Props = {
  exam: StructuredExam;
  onClose: () => void;
  /** Refused ("stale") when the exam is no longer the one the plan was made from. */
  onApply: (changes: ReadonlyMap<string, number>, base: BuilderSection[]) => "ok" | "stale";
  disabled?: boolean;
};
const STEPS: readonly MarksStep[] = [1, 0.5, 0.25];
const MODES: readonly { key: MarksMode; label: string }[] = [{ key: "equal", label: "بالتساوي" }, { key: "section", label: "حسب القسم" }, { key: "type", label: "حسب نوع السؤال" }];
const questions = (n: number) => (n === 1 ? "سؤال واحد" : n === 2 ? "سؤالين" : n <= 10 ? n + " أسئلة" : n + " سؤالًا");

export default function MarksPlanDialog({ exam, onClose, onApply, disabled }: Props) {
  const uid = useId();
  const [scope, setScope] = useState(() => firstScope(exam));
  const [total, setTotal] = useState(() => fmtMarks(currentMarks(exam, firstScope(exam))));
  const [chosenMode, setMode] = useState<MarksMode>("equal");
  const [step, setStep] = useState<MarksStep>(0.5);
  const [shares, setShares] = useState<Readonly<Record<string, string>>>({});
  const [pinned, setPinned] = useState<ReadonlySet<string>>(() => new Set());
  const [stale, setStale] = useState(false);

  const only = exam.sections.find(s => s.id === scope);
  const openSections = exam.sections.filter(s => s.gradingPolicy === "all" && s.questions.length), inScope = only ? only.questions : openSections.flatMap(s => s.questions);
  const modes = MODES.filter(m => m.key === "equal" || (m.key === "section" ? !only && openSections.length > 1 : new Set(inScope.map(q => q.presentationType)).size > 1));
  const mode = modes.some(m => m.key === chosenMode) ? chosenMode : "equal";
  const plan = useMemo(() => planMarks(exam, {
    scope, mode, step, pinned, total: draftMarks(total, ""),
    shares: Object.fromEntries(Object.entries(shares).filter(([, v]) => v.trim()).map(([k, v]) => [k, draftMarks(v, "")]))
  }), [exam, scope, mode, step, pinned, total, shares]);
  const ready = !plan.problems.length && plan.changes.size > 0 && !disabled;
  const sum = (k: "before" | "after") => plan.rows.reduce((n, r) => n + r[k], 0);
  const reset = (next: string) => { setScope(next); setTotal(fmtMarks(currentMarks(exam, next))); setShares({}); setPinned(new Set()); setStale(false); };
  const apply = () => { if (!ready) return; if (onApply(plan.changes, exam.sections) === "ok") onClose(); else setStale(true); };

  return (
    <Dialog open onClose={onClose} size="lg" title="توزيع العلامات" className="mp-dialog"
      footer={<>
        {stale ? <p className="mp-state is-error" role="alert">تغيّر الامتحان ولم يُطبَّق شيء. راجع التوزيع ثم أعد المحاولة.</p>
          : <p id={uid + "-state"} className="mp-state" role="status">{plan.problems.length ? "لا يمكن تطبيق هذا التوزيع بعد." : plan.changes.size ? (only ? "علامات أسئلة القسم: " + fmtMarks(sum("before")) + " ← " + fmtMarks(sum("after")) + "، والمجموع المعتمد: " : "المجموع المعتمد: ") + fmtMarks(plan.before) + " ← " + fmtMarks(plan.after) : "لن تتغير أي علامة."}</p>}
        <button type="button" className="eb-button" onClick={onClose}>إلغاء</button>
        <button type="button" className="eb-button is-primary" onClick={apply} disabled={!ready} aria-describedby={stale ? undefined : uid + "-state"}>{plan.changes.size && !plan.problems.length ? "تطبيق على " + questions(plan.changes.size) : "تطبيق"}</button>
      </>}>
      <div className="mp-body">
        <div className="mp-controls">
          <label><span>ما يُوزَّع</span><select className="sb-input sb-input-sm" value={only ? scope : ""} onChange={e => reset(e.target.value)}>
            <option value="">الامتحان كله</option>{exam.sections.map((s, i) => <option key={s.id} value={s.id}>{"القسم " + (i + 1) + (s.title ? ": " + s.title : "")}</option>)}
          </select></label>
          {plan.kind === "total" && <label><span>المجموع المطلوب</span><input className="sb-input sb-input-sm" inputMode="decimal" value={total} onChange={e => setTotal(e.target.value)} /></label>}
          <label><span>أصغر جزء من العلامة</span><select className="sb-input sb-input-sm" value={step} onChange={e => setStep(Number(e.target.value) as MarksStep)}>{STEPS.map(s => <option key={s} value={s}>{s === 1 ? "علامة كاملة" : s === 0.5 ? "نصف علامة" : "ربع علامة"}</option>)}</select></label>
        </div>
        {plan.kind === "total" && modes.length > 1 && (
          <fieldset className="mp-modes"><legend>طريقة التوزيع</legend>
            {modes.map(m => <label key={m.key}><input type="radio" name={uid + "-mode"} checked={mode === m.key} onChange={() => { setMode(m.key); setShares({}); }} />{m.label}</label>)}
          </fieldset>
        )}
        {mode !== "equal" && plan.kind === "total" && (
          <div className="mp-groups" role="group" aria-label={mode === "section" ? "مجموع كل قسم" : "مجموع كل نوع"}>
            <p className="sb-hint">اكتب مجموعًا لمن تريد. ما تتركه فارغًا يتقاسم الباقي بالتساوي.</p>
            {plan.groups.map(g => <label key={g.key}><span>{g.label} ({questions(g.count)})</span><input className="sb-input sb-input-sm" inputMode="decimal" value={shares[g.key] ?? ""} placeholder={fmtMarks(g.total)} onChange={e => setShares(s => ({ ...s, [g.key]: e.target.value }))} /></label>)}
          </div>
        )}
        {plan.kind === "total" && <dl className="mp-sums"><div><dt>ثابت لا يتغير</dt><dd>{fmtMarks(plan.fixed)}</dd></div><div><dt>المتبقي دون توزيع</dt><dd data-marks-remaining>{fmtMarks(plan.remaining)}</dd></div></dl>}
        {plan.problems.length > 0 && <ul className="mp-problems" role="alert">{[...new Set(plan.problems)].map(x => <li key={x}>{x}</li>)}</ul>}
        {plan.notes.length > 0 && <ul className="mp-notes">{plan.notes.map(x => <li key={x}>{x}</li>)}</ul>}
        {plan.capped.length > 0 && <ul className="mp-notes">{plan.capped.map(c => <li key={c.index}>{"القسم " + (c.index + 1) + (c.title ? " («" + c.title + "»)" : "") + ": يُحتسب بعلامته القصوى " + fmtMarks(c.max) + "، ولا تتغير أسئلته هنا. لتوزيعها اختر القسم وحده."}</li>)}</ul>}
        {plan.rows.length > 0 && (
          <table className="mp-table">
            <thead><tr><th scope="col">السؤال</th><th scope="col">قبل</th><th scope="col">بعد</th><th scope="col">تثبيت</th></tr></thead>
            <tbody>{plan.rows.map(r => {
              const name = "السؤال " + r.label + (only || exam.sections.length < 2 ? "" : " في القسم " + (r.sectionIndex + 1)), after = plan.problems.length ? null : r.after;
              return (
                <tr key={r.id} className={after !== null && after !== r.before ? "is-changed" : undefined} data-marks-row={r.id}>
                  <th scope="row"><b>{name}</b><span>{r.text || "سؤال بلا نص"}</span><small>{questionTypeLabel(r.type)}</small></th>
                  <td>{fmtMarks(r.before)}</td><td>{after === null ? "—" : fmtMarks(after)}</td>
                  <td>{r.fixed === "parts" ? <small>من أجزائه</small> : <label><input type="checkbox" checked={pinned.has(r.id)} aria-label={"تثبيت علامة " + name} onChange={() => setPinned(p => { const n = new Set(p); if (!n.delete(r.id)) n.add(r.id); return n; })} /></label>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </Dialog>
  );
}

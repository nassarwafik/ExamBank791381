import { columnHeader } from "./traceInsights";
import { useState } from "react";
import { EXPR_MAX, okExpr, okTitle, sameColumn, TRACE_FIXED_NAMES, TRACE_ROW_MODES, TRACE_ROW_NAMES, type TraceColumn, type TraceFixedId, type TraceRowMode, type TraceTableSpec } from "./traceTableSpec";

// Visual lab V22 / V23 (docs/enterprise-csharp-trace-table-columns.md §7, §8) — the panel of a method's «جدول التتبّع» columns, used by
// the player after a visual run («الأعمدة…», LabTraceView.tsx) and by the editor before it («أعمدة الجدول…», TraceColumnsSetup.tsx).
// It only CHANGES the spec it is given (onChange / onReset); keeping it is the caller's (useTraceSpecs.ts).

/** V22: «الأعمدة…» — the columns of the method's table: shown or not, their order (↑ / ↓), a title of the user's own; the fixed
 *  columns; when a row is added; «استعد المقترح» returns the automatic table. Every change takes effect at once. */
export default function TraceColumnsPanel({ spec, missing, called, onChange, onReset, id = "lab-tt-columns", testId = "lab-tt-columns", hint, missingText = "غير موجود في هذا التسجيل", exprNote, onRerun }: { spec: TraceTableSpec;
  missing: TraceColumn[]; called: boolean; onChange: (s: TraceTableSpec) => void; onReset: () => void; id?: string; testId?: string; hint?: string; missingText?: string;
  /** V24: what to say beside an expression column (accepted, why not, or that a new recording computes it); null: nothing */
  exprNote?: (c: TraceColumn) => { ok: boolean; text: string } | null;
  /** V24: «أعد التشغيل المرئي», offered beside an expression column the recording has not computed yet */
  onRerun?: () => void }) {
  const gone = (c: TraceColumn) => !c.expr && missing.some(m => sameColumn(m, c));
  // V24: «أضف عمودًا» — an expression of C# the recorder evaluates at every step (accepted only if it changes nothing)
  const [draft, setDraft] = useState("");
  const exprs = spec.columns.filter(c => c.expr).length;
  const fresh: TraceColumn = { method: spec.method, text: draft.trim(), on: true, expr: true };
  const canAdd = okExpr(draft) && exprs < EXPR_MAX && !spec.columns.some(c => sameColumn(c, fresh));
  const add = () => { if (canAdd) { onChange({ ...spec, columns: [...spec.columns, fresh] }); setDraft(""); } };
  const setCol = (i: number, c: TraceColumn | null) => onChange({ ...spec, columns: c ? spec.columns.map((x, j) => (j === i ? c : x)) : spec.columns.filter((_, j) => j !== i) });
  const swap = (i: number, j: number) => {
    const cols = [...spec.columns];
    [cols[i], cols[j]] = [cols[j], cols[i]];
    onChange({ ...spec, columns: cols });
  };
  const retitle = (i: number, text: string) => {
    // eslint-disable-next-line no-control-regex
    const t = text.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 40);
    const { title: _old, ...rest } = spec.columns[i];
    void _old;
    setCol(i, okTitle(t) ? { ...rest, title: t } : rest);
  };
  const fixed: TraceFixedId[] = called ? ["step", "line", "call", "depth", "cond", "ret", "out"] : ["step", "line", "cond", "out"];
  const toggleFixed = (id: TraceFixedId, on: boolean) => onChange({ ...spec, hide: on ? spec.hide.filter(h => h !== id) : [...spec.hide, id] });
  return (
    <section id={id} className="lab-tt-columns" aria-label="أعمدة الجدول" data-testid={testId}>
      <p className="stt-hint">{hint ?? "اختر الأعمدة ورتّبها وسمّها. المقترح من تسجيل البرنامج، ويُحفظ اختيارك على هذا الجهاز فقط."}</p>
      <ol className="lab-tt-col-list">
        {spec.columns.map((c, i) => {
          const head = columnHeader(c, spec.method), isGone = gone(c);
          return (
            <li key={c.method + "\u0000" + c.text + (c.expr ? "\u0000=" : "")} className={isGone ? "is-gone" : undefined}>
              <label className="lab-trace-check"><input type="checkbox" checked={c.on && !isGone} disabled={isGone} onChange={e => setCol(i, { ...c, on: e.target.checked })} /> <span dir="ltr">{head}</span></label>
              {isGone && <span className="stt-hint">{missingText}</span>}
              {c.expr && (() => { const note = exprNote?.(c); return note && <span className={note.ok ? "stt-hint" : "stt-cs-hint"} data-testid="lab-tt-expr-note">{note.text}</span>; })()}
              <input type="text" className="lab-tt-title" value={c.title ?? ""} maxLength={40} placeholder="عنوان (اختياري)" aria-label={"عنوان العمود " + head} onChange={e => retitle(i, e.target.value)} />
              <button type="button" className="learning-trace-btn" disabled={i === 0} aria-label={"انقل " + head + " إلى الأعلى"} onClick={() => swap(i, i - 1)}>↑</button>
              <button type="button" className="learning-trace-btn" disabled={i === spec.columns.length - 1} aria-label={"انقل " + head + " إلى الأسفل"} onClick={() => swap(i, i + 1)}>↓</button>
              {(isGone || c.expr) && <button type="button" className="learning-trace-btn" onClick={() => setCol(i, null)} aria-label={"احذف العمود " + head}>احذف</button>}
            </li>
          );
        })}
      </ol>
      <div className="lab-tt-add">
        <label className="lab-trace-speed">أضف عمودًا (تعبير C#)
          <input type="text" className="lab-tt-title" dir="ltr" lang="en" spellCheck={false} value={draft} maxLength={120} placeholder="n % 10"
            onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }} data-testid="lab-tt-expr-input" />
        </label>
        <button type="button" className="learning-trace-btn" onClick={add} disabled={!canAdd}>أضف</button>
        {onRerun && spec.columns.some(c => c.expr && c.on && exprNote?.(c)?.ok === false && /أعد التشغيل/.test(exprNote(c)!.text)) && (
          <button type="button" className="learning-trace-btn is-next" onClick={onRerun}>أعد التشغيل المرئي</button>
        )}
        <span className="stt-hint">يحسبه المسجِّل بلغة C# في كل خطوة من العملية {spec.method}. يُقبل ما يقرأ القيم فقط: لا إسناد، ولا ++، ولا استدعاء لعملياتك، ولا new. حتى {EXPR_MAX} أعمدة.</span>
      </div>
      <fieldset className="lab-tt-fixed">
        <legend>أعمدة ثابتة</legend>
        {fixed.map(id => <label key={id} className="lab-trace-check"><input type="checkbox" checked={!spec.hide.includes(id)} onChange={e => toggleFixed(id, e.target.checked)} /> {TRACE_FIXED_NAMES[id]}</label>)}
      </fieldset>
      <label className="lab-trace-speed">متى يُضاف سطر
        <select value={spec.rows} onChange={e => onChange({ ...spec, rows: e.target.value as TraceRowMode })} data-testid="lab-tt-rows">
          {TRACE_ROW_MODES.filter(m => m !== "descent" || called || spec.rows === "descent").map(m => <option key={m} value={m}>{TRACE_ROW_NAMES[m]}</option>)}
        </select>
      </label>
      <button type="button" className="learning-trace-btn" onClick={onReset}>استعد المقترح</button>
    </section>
  );
}

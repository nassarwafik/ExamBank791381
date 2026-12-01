import { useEffect, useState } from "react";
import TraceColumnsPanel from "./TraceColumnsPanel";
import { CSharpToolRunError } from "./csharpToolRun";
import { mergeSpec, watchOf, type LabColumnCheck, type LabColumnsMethod, type LabColumnsResult, type TraceColumn, type TraceTableSpec } from "./traceTableSpec";
import type { TraceSpecs } from "./useTraceSpecs";
import "./labTrace.css";

// Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §3.1, §8) — «أعمدة الجدول…» in the C# editor, BEFORE «تشغيل مرئي»:
// the columns of each method's trace table, proposed by the compiler on this device from the program as it is now (the lab compiles
// and reads it — tools/csharp-lab/TraceColumns.cs — and never runs it), chosen, ordered and titled in the same panel as after the run
// (TraceColumnsPanel). What is chosen is kept by the editor (useTraceSpecs) and fills the table in the visual run. A program changed
// after the proposal is said, with «حدّث الاقتراح»; a compile error keeps the last proposal. Its own lazy chunk; display only.

type Props = {
  source: string;
  columns: (source: string, signal?: AbortSignal, checks?: { method: string; text: string }[]) => Promise<LabColumnsResult>;
  tableSpecs: TraceSpecs;
  onClose: () => void;
};

export default function TraceColumnsSetup({ source, columns, tableSpecs, onClose }: Props) {
  // one request at a time: opening asks for the program as it is; «حدّث الاقتراح» asks again. The answer arrives asynchronously only.
  // V24: each request also checks the expression columns written so far (the compiler says, before any run, whether each is accepted)
  const [request, setRequest] = useState(() => ({ source, n: 0, checks: watchOf(tableSpecs.specs) }));
  const [checked, setChecked] = useState<LabColumnCheck[]>([]);
  const [answered, setAnswered] = useState<{ n: number; note: string } | null>(null);
  const [proposal, setProposal] = useState<{ for: string; methods: LabColumnsMethod[] } | null>(null);
  const [method, setMethod] = useState("");
  useEffect(() => {
    const c = new AbortController();
    columns(request.source, c.signal, request.checks).then(r => {
      if (c.signal.aborted) return;
      if (r.status === "ok") { setProposal({ for: request.source, methods: r.methods }); setChecked(r.checks ?? []); }
      setAnswered({ n: request.n, note: r.status === "ok" ? (r.methods.length ? "" : "لا عمليات في البرنامج يُبنى لها جدول.")
        : r.status === "compile-error" ? "خطأ ترجمة: صحّح الكود ثم «حدّث الاقتراح»." : "تعذّرت قراءة الاقتراح. حاول مرة أخرى." });
    }, e => {
      if (c.signal.aborted) return;
      setAnswered({ n: request.n, note: e instanceof CSharpToolRunError && e.message ? e.message : "تعذّر اقتراح الأعمدة الآن. حاول مرة أخرى." });
    });
    return () => c.abort();
  }, [columns, request]);
  const asking = answered?.n !== request.n;
  const note = asking ? "" : answered.note;
  const ask = (specs = tableSpecs.specs) => setRequest(r => ({ source, n: r.n + 1, checks: watchOf(specs) }));
  const exprNote = (c: TraceColumn) => {
    const got = checked.find(x => x.method === c.method && x.text === c.text);
    return !got ? { ok: true, text: "يُفحص عند «حدّث الاقتراح»." } : got.ok ? { ok: true, text: "✓ يُقبل." } : { ok: false, text: "لا يُقبل: " + (got.reason ?? "") };
  };

  const methods = proposal?.methods ?? [];
  const entry = methods.find(m => m.name === "Main")?.name ?? methods[0]?.name ?? "";
  const shown = methods.find(m => m.name === method) ?? methods.find(m => m.name === entry);
  const lines = source.split("\n");
  const merged = shown ? mergeSpec(shown.name, shown.columns.map(({ method: m, text, on }) => ({ method: m, text, on })), tableSpecs.specs[shown.name]) : null;
  const setSpec = (next: TraceTableSpec) => {
    if (!shown) return;
    const automatic = mergeSpec(shown.name, shown.columns.map(({ method: m, text, on }) => ({ method: m, text, on })), null).spec;
    tableSpecs.onSpec(lines, shown.name, JSON.stringify(next) === JSON.stringify(automatic) ? null : next);
    // V24: an expression column just written is checked at once
    if (next.columns.some(c => c.expr && !checked.some(x => x.method === c.method && x.text === c.text))) ask({ ...tableSpecs.specs, [shown.name]: next });
  };
  const stale = !!proposal && proposal.for !== source;

  return (
    <section className="lab-tt-setup" aria-label="أعمدة جدول التتبّع" data-testid="csharp-table-setup">
      <div className="lab-trace-table-head">
        <h4 className="learning-trace-heading">أعمدة جدول التتبّع</h4>
        {methods.length > 1 && (
          <label className="lab-trace-speed">العملية
            <select value={shown?.name ?? ""} onChange={e => setMethod(e.target.value)} dir="ltr" data-testid="csharp-table-setup-method">
              {methods.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="learning-trace-btn" onClick={() => ask()} disabled={asking}>حدّث الاقتراح</button>
        <button type="button" className="learning-trace-btn" onClick={onClose}>إغلاق</button>
      </div>
      <p className="stt-hint">يقترحها المترجم من الكود نفسه على جهازك، دون أن يشغّله. اختر ما تريد قبل «تشغيل مرئي»، فيمتلئ بها «جدول التتبّع» خطوة خطوة. يُحفظ اختيارك على هذا الجهاز فقط.</p>
      <p className="stt-hint" role="status" data-testid="csharp-table-setup-status">
        {asking ? "جارٍ اقتراح الأعمدة… (أول مرة يحمّل المترجم)" : note ? note + (proposal && note.startsWith("خطأ") ? " بقي الاقتراح السابق." : "") : stale ? "تغيّر الكود بعد الاقتراح: «حدّث الاقتراح» ليشمل التغيير." : ""}
      </p>
      {shown && merged && (
        <TraceColumnsPanel id="csharp-tt-columns" testId="csharp-tt-columns" spec={merged.spec} missing={merged.missing} called={shown.name !== entry}
          hint="الأعمدة المختارة تظهر في الجدول؛ الأعمدة غير المختارة مقترحة لمن يريدها."
          missingText="غير موجود في الكود الآن"
          exprNote={exprNote} onChange={setSpec} onReset={() => tableSpecs.onSpec(lines, shown.name, null)} />
      )}
    </section>
  );
}

import { useEffect, useState } from "react";
import type { ColumnsKeeper, KeepClass } from "./bookTraceColumnsClient";
import { EXPR_MAX, type TraceTableSpec } from "./traceTableSpec";

// Visual lab V27b (docs/enterprise-csharp-book-trace-columns.md §2) — «احفظ أعمدة الجدول لطلاب صفّي…»: in the TEACHER's reader, for the
// book example open in the C# editor — the teacher's classes that have this book, what each keeps for this example, and «احفظ» / «احذف»
// per class. The server decides and keeps (bookTraceColumnsClient.ts); this panel only shows what it says.

type Props = { keeper: ColumnsKeeper; example: string; specs: TraceTableSpec[]; onClose: () => void };
type Row = KeepClass & { note: string; busy: boolean };

export default function KeepColumnsPanel({ keeper, example, specs, onClose }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [note, setNote] = useState("جارٍ قراءة صفوفك…");
  useEffect(() => {
    const c = new AbortController();
    keeper.classes(example, c.signal).then(list => {
      if (c.signal.aborted) return;
      setRows(list.map(r => ({ ...r, note: "", busy: false })));
      setNote(list.length ? "" : "لا صفّ لك أُلحق به هذا الكتاب: ألحقه بصفّ أولًا من «الصفوف».");
    }, e => { if (!c.signal.aborted) setNote(e instanceof Error ? e.message : "تعذّر الاتصال الآن."); });
    return () => c.abort();
  }, [keeper, example]);
  const tooMany = specs.length > 12 || specs.some(s => s.columns.filter(c => c.expr).length > EXPR_MAX);
  const act = async (classId: string, keep: boolean) => {
    setRows(rs => rs && rs.map(r => (r.classId === classId ? { ...r, busy: true, note: "" } : r)));
    try {
      await keeper.keep(classId, example, keep ? specs : null);
      setRows(rs => rs && rs.map(r => (r.classId === classId ? { ...r, busy: false, kept: keep ? specs : null, note: keep ? "✓ حُفظت لطلاب هذا الصف." : "حُذفت من هذا الصف." } : r)));
    } catch (e) {
      setRows(rs => rs && rs.map(r => (r.classId === classId ? { ...r, busy: false, note: e instanceof Error ? e.message : "تعذّر الحفظ." } : r)));
    }
  };
  return (
    <section className="lab-tt-setup" aria-label="أعمدة الجدول لطلاب صفّي" data-testid="csharp-keep-columns">
      <div className="lab-trace-table-head">
        <h4 className="learning-trace-heading">أعمدة الجدول لطلاب صفّي</h4>
        <button type="button" className="learning-trace-btn" onClick={onClose}>إغلاق</button>
      </div>
      <p className="stt-hint">
        حين يفتح طالب في الصف هذا المثال في محرر C#، يبدأ «جدول التتبّع» بالأعمدة التي تحفظها هنا ({specs.length ? specs.map(s => s.method).join("، ") : "لا أعمدة مختارة"}).
        يستطيع الطالب تغييرها على جهازه، ومعه «استعد ما اختاره المعلّم».
      </p>
      {!specs.length && <p className="stt-cs-hint">اختر الأعمدة أولًا: «أعمدة الجدول…»، أو «الأعمدة…» في جدول التتبّع.</p>}
      {tooMany && <p className="stt-cs-hint">الأعمدة أكثر من الحدّ (12 عملية، و12 تعبيرًا للعملية).</p>}
      <p className="stt-hint" role="status">{note}</p>
      {rows && rows.length > 0 && (
        <ul className="lab-tt-col-list" data-testid="csharp-keep-classes">
          {rows.map(r => (
            <li key={r.classId}>
              <bdi>{r.name}</bdi>
              <span className="stt-hint">{r.kept ? "محفوظ: " + r.kept.map(s => s.method).join("، ") : "لا أعمدة محفوظة"}</span>
              <button type="button" className="learning-trace-btn is-next" disabled={r.busy || !specs.length || tooMany} onClick={() => void act(r.classId, true)}
                aria-label={"احفظ لصف " + r.name}>احفظ</button>
              {r.kept && <button type="button" className="learning-trace-btn" disabled={r.busy} onClick={() => void act(r.classId, false)} aria-label={"احذف من صف " + r.name}>احذف</button>}
              <span className="stt-hint" role="status">{r.note}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

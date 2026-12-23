import type { PasteResult } from "./bagrutGrid";

const List = ({ items }: { items: string[] }) => (
  <ul className="eb-bg-findings">{items.slice(0, 200).map((t, i) => <li key={i}>{t}</li>)}{items.length > 200 && <li>و{items.length - 200} أخرى</li>}</ul>
);

/** BGR48 — what a paste put in the table (nothing of it saved yet), or why nothing was pasted (design record §60). */
export default function BagrutPasteReport({ result, onHide }: { result: PasteResult; onHide: () => void }) {
  return (
    <div className="eb-bg-section eb-bg-json" role="region" aria-label="نتيجة اللصق">
      {!result.drafts ? (
        <div role="alert"><p className="eb-bg-error">لم يُلصق شيء. صحّح ما يلي في الملف ثم انسخ والصق مرة أخرى:</p><List items={result.problems} /></div>
      ) : (
        <div role="status">
          <p>
            {result.cells ? "لُصقت " + result.cells + " خانة لـ" + result.students + (result.students === 1 ? " طالب" : " طلاب") + "، غير محفوظة بعد: راجعها ثم اضغط «حفظ العلامات»." : "كل ما لُصق يطابق المحفوظ."}
            {result.replaced > 0 && <strong> {result.replaced} منها تحلّ محلّ علامة محفوظة.</strong>}
            {result.cells > 0 && result.unchanged > 0 && " " + result.unchanged + " خانة تطابق المحفوظ."}
          </p>
          <p>{result.byName ? "بحسب أسماء الطلاب" : "بحسب ترتيب الجدول"}: من <bdi>{result.first}</bdi> إلى <bdi>{result.last}</bdi>. الأعمدة: {result.columns.map((n, i) => <span key={i}>{i > 0 && "، "}<bdi>{n}</bdi></span>)}.</p>
        </div>
      )}
      {result.skipped.length > 0 && <details open><summary>{result.drafts ? "لم يُلصق" : "ولم يُعرف مكانه"} ({result.skipped.length})</summary><List items={result.skipped} /></details>}
      <button type="button" className="eb-button" onClick={onHide}>إخفاء</button>
    </div>
  );
}

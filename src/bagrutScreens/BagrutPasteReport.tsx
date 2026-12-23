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
            {result.cells ? <>لُصق في الجدول ولم يُحفظ بعد: الخانات {result.cells}، الطلاب {result.students}. راجعها ثم اضغط «حفظ العلامات».</> : "كل ما لُصق يطابق المحفوظ."}
            {result.replaced > 0 && <strong> خانات تحلّ محلّ محفوظ: {result.replaced}.</strong>}
            {result.cells > 0 && result.unchanged > 0 && " خانات تطابق المحفوظ: " + result.unchanged + "."}
          </p>
          <p>{result.byName ? "بحسب أسماء الطلاب" : "بحسب ترتيب الجدول"}: من <bdi>{result.first}</bdi> إلى <bdi>{result.last}</bdi>.</p>
          <p>أول قيمة تحت كل عمود: {result.sample.map((x, i) => <span key={i}>{i > 0 && "، "}<bdi>{x.name}</bdi> = <bdi>{x.value}</bdi> (<bdi>{x.student}</bdi>)</span>)}.</p>
          {result.partial && <p className="eb-bg-warning">الجدول لا يعرض من لا يتعلّم هذا الموضوع. إن كان في المنسوخ سطر لأحدهم فالعلامات بعده انزاحت: قارن آخر طالب، أو الصق مع عمود الأسماء.</p>}
          {result.magens.length > 0 && <><p className="eb-bg-warning">كلمة الحالة تمحو المجين المحفوظ عند الحفظ:</p><List items={result.magens} /></>}
        </div>
      )}
      {result.skipped.length > 0 && <details open><summary>لم يُلصق ({result.skipped.length})</summary><List items={result.skipped} /></details>}
      <button type="button" className="eb-button" onClick={onHide}>إخفاء</button>
    </div>
  );
}

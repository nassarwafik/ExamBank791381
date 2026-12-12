import { useState } from "react";
import type { BagrutRetention } from "./ownerApi";

/**
 * BGR38 — «بجروتي+»: the owner's retention period for ARCHIVED layers (design record §52). After it, a layer's card says «مستحقة للحذف»;
 * nothing is ever deleted automatically: the owner deletes a due layer himself with «حذف الطبقة» (BGR9), which keeps the change log of
 * its grades and the audit. The server decides what is due; this only shows and sets the period.
 */
const YEARS = Array.from({ length: 15 }, (_, i) => i + 1);
const yearsText = (n: number) => (n === 1 ? "سنة واحدة" : n === 2 ? "سنتان" : n <= 10 ? n + " سنوات" : n + " سنة");

export default function OwnerBagrutRetention({ retention, unreadable, due, busy, onSave }: {
  retention: BagrutRetention | null; unreadable: boolean; due: number; busy: boolean; onSave: (keepYears: number | null, expectedRev: number) => void;
}) {
  const current = retention ? retention.keepYears : null;
  const [chosen, setChosen] = useState(current === null ? "" : String(current));
  const value = chosen === "" ? null : Number(chosen);
  return (
    <form className="eb-owner-actions" aria-label="مدة الاحتفاظ بالطبقات المؤرشفة" onSubmit={e => { e.preventDefault(); if (retention && !busy && value !== current) onSave(value, retention.rev); }}>
      <p className="eb-owner-hint">لا يُحذف شيء تلقائيًّا أبدًا. بعد هذه المدة من أرشفة الطبقة تظهر في بطاقتها «مستحقة للحذف»، وتحذفها أنت بـ«حذف الطبقة» بعد إزالة صفوفها ومركّزيها. سجلّ تغييرات العلامات وسجلّ التدقيق يبقيان.</p>
      {unreadable ? <p className="eb-owner-hint" role="status">تعذّر قراءة مدة الاحتفاظ المحفوظة، فلا تظهر أي طبقة مستحقة للحذف.</p> : (
        <>
          <label className="auth-field"><span>مدة الاحتفاظ بعد الأرشفة</span>
            <div className="auth-input"><select value={chosen} onChange={e => setChosen(e.target.value)}>
              <option value="">بلا مدة (لا تُعرض طبقة مستحقة للحذف)</option>
              {YEARS.map(n => <option key={n} value={String(n)}>{yearsText(n)}</option>)}
            </select></div>
          </label>
          <button type="submit" className="eb-owner-secondary" disabled={busy || value === current}>حفظ المدة</button>
          {due > 0 && <p className="eb-owner-hint" role="status">{due === 1 ? "طبقة واحدة مستحقة للحذف." : due + " طبقات مستحقة للحذف."}</p>}
        </>
      )}
    </form>
  );
}

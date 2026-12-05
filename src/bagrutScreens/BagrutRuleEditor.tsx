import { useMemo, useState } from "react";
import { PERMILLE, validateRuleSet, type RuleSet, type TrackRule } from "../bagrut/engine";
import { labelOf, problemText } from "./bagrutText";
import BagrutSubjectRules from "./BagrutSubjectRules";

/**
 * BGR5 — «بجروتي+»: editing a DRAFT rule set (design record §4.5, §19). The coordinator confirms what the seed leaves open — the units
 * of each subject, the weights, which questionnaires carry a magen, the track requirements, the school-assessed items and the
 * eligibility thresholds. The ENGINE validates the draft as it is typed (the same validation the server runs before storing it): a
 * draft with an error is not sent. Nothing here computes a grade.
 *
 * BGR10 — the subjects are edited in the school's own table layout (BagrutSubjectRules.tsx): main and sub questionnaire numbers, the
 * magen and the share of each questionnaire (an EMPTY field does not enter the grade), the units, and adding a subject or a questionnaire.
 */
const nextId = (prefix: string, taken: readonly string[]) => { let n = taken.length + 1; while (taken.includes(prefix + n)) n++; return prefix + n; };
/** "35" / "33.3" → per mille, or null. */
function permilleOf(text: string): number | null {
  const t = text.trim().replace("%", "").replace(",", ".");
  if (!/^\d{1,3}(\.\d)?$/.test(t)) return null;
  const value = Math.round(Number(t) * 10);
  return value >= 0 && value <= PERMILLE ? value : null;
}
const intOf = (text: string): number | null => (/^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : null);
const percentOf = (permille: number) => (permille % 10 ? (permille / 10).toFixed(1) : String(permille / 10));

export default function BagrutRuleEditor({ rules: initial, busy, onSave, onClose }: { rules: RuleSet; busy: boolean; onSave: (rules: RuleSet) => void; onClose: () => void }) {
  const [rules, setRules] = useState<RuleSet>(initial);
  const [touched, setTouched] = useState(false);
  const [newTrack, setNewTrack] = useState("");
  const [newItem, setNewItem] = useState("");
  const problems = useMemo(() => validateRuleSet(rules), [rules]);
  const errors = problems.filter(p => p.severity === "error"), unconfirmed = problems.filter(p => p.severity === "unconfirmed");
  const change = (next: RuleSet) => { setRules(next); setTouched(true); };
  const setTrack = (index: number, patch: Partial<TrackRule>) => change({ ...rules, tracks: rules.tracks.map((t, i) => (i === index ? { ...t, ...patch } : t)) });
  const numberField = (label: string, value: number | null, apply: (n: number | null) => void, hint = "") => (
    <label className="eb-bg-field is-inline"><span>{label}</span>
      <input type="text" inputMode="numeric" dir="ltr" maxLength={3} value={value === null ? "" : String(value)} onChange={e => { const n = intOf(e.target.value); if (e.target.value.trim() === "") apply(null); else if (n !== null) apply(n); }} />
      {hint && <small className="eb-bg-hint">{hint}</small>}
    </label>
  );

  return (
    <div className="eb-bg-editor" role="group" aria-label="تعديل مسودة القواعد">
      <label className="eb-bg-field"><span>اسم مجموعة القواعد</span><input type="text" maxLength={120} value={rules.label} onChange={e => change({ ...rules, label: e.target.value })} /></label>
      <div className="eb-bg-tools">
        {numberField("علامة النجاح", rules.passMark, n => { if (n !== null) change({ ...rules, passMark: n }); })}
        <label className="eb-bg-field is-inline"><span>إعادة الامتحان</span>
          <select value={rules.retakePolicy} onChange={e => change({ ...rules, retakePolicy: e.target.value === "latest" ? "latest" : "highest" })}><option value="highest">تُحتسب أعلى محاولة</option><option value="latest">تُحتسب آخر محاولة</option></select>
        </label>
        <label className="eb-bg-field is-inline"><span>علامة الاستمارة مع المجين</span>
          <select value={rules.questionnaireRounding} onChange={e => change({ ...rules, questionnaireRounding: e.target.value === "halfUp" ? "halfUp" : "none" })}><option value="none">بلا تقريب قبل الوزن</option><option value="halfUp">تُقرَّب قبل الوزن</option></select>
        </label>
        <label className="eb-bg-field is-inline"><span>نسبة المجين الافتراضية (%)</span>
          <input type="text" inputMode="decimal" dir="ltr" maxLength={5} defaultValue={percentOf(rules.defaultMagenRatioPermille)} onChange={e => { const p = permilleOf(e.target.value); if (p !== null) change({ ...rules, defaultMagenRatioPermille: p }); }} />
        </label>
        {numberField("الحد الأدنى للوحدات", rules.eligibility.minUnits, n => { if (n !== null) change({ ...rules, eligibility: { ...rules.eligibility, minUnits: n } }); })}
        {numberField("مواد 5 وحدات المطلوبة", rules.eligibility.minFiveUnitSubjects, n => { if (n !== null) change({ ...rules, eligibility: { ...rules.eligibility, minFiveUnitSubjects: n } }); })}
        {numberField("عتبة «في خطر»", rules.eligibility.atRiskRequiredGrade, n => change({ ...rules, eligibility: { ...rules.eligibility, atRiskRequiredGrade: n } }), "فارغة = غير مستعملة")}
      </div>

      <h4>المواضيع: النماذج والنسب والوحدات</h4>
      <BagrutSubjectRules rules={rules} change={change} />

      <h4>المسارات ومتطلباتها</h4>
      {rules.tracks.length === 0 && <p className="eb-muted">لا مسار بعد. بلا مسار لا تُحسب حالة الشهادة لأي طالب.</p>}
      {rules.tracks.map((t, i) => (
        <fieldset key={t.trackId} className="eb-bg-track"><legend><bdi>{labelOf(t.labels, t.trackId)}</bdi></legend>
          <label className="eb-bg-field is-inline"><span>اسم المسار</span><input type="text" maxLength={80} value={t.labels.he} onChange={e => setTrack(i, { labels: { ...t.labels, he: e.target.value } })} /></label>
          {t.slots.map((slot, j) => (
            <div key={slot.slotId} className="eb-bg-slot">
              <label className="eb-bg-field is-inline"><span>المطلب</span><input type="text" maxLength={80} value={slot.labels.he} onChange={e => setTrack(i, { slots: t.slots.map((x, k) => (k === j ? { ...x, labels: { ...x.labels, he: e.target.value } } : x)) })} /></label>
              <details><summary>يتحقق بإحدى هذه المواد ({slot.anyOf.length})</summary>
                <div className="eb-bg-checks">
                  {rules.subjects.map(s => <label key={s.subjectId}><input type="checkbox" checked={slot.anyOf.includes(s.subjectId)} onChange={() => setTrack(i, { slots: t.slots.map((x, k) => (k === j ? { ...x, anyOf: x.anyOf.includes(s.subjectId) ? x.anyOf.filter(id => id !== s.subjectId) : [...x.anyOf, s.subjectId] } : x)) })} /> <bdi>{labelOf(s.labels, s.subjectId)}</bdi></label>)}
                </div>
              </details>
              <button type="button" className="eb-bg-link is-danger" onClick={() => setTrack(i, { slots: t.slots.filter((_, k) => k !== j) })}>حذف المطلب</button>
            </div>
          ))}
          <div className="eb-bg-actions">
            <button type="button" className="eb-button is-small" onClick={() => setTrack(i, { slots: [...t.slots, { slotId: nextId("slot-", t.slots.map(x => x.slotId)), labels: { he: "مطلب جديد" }, anyOf: [] }] })}>إضافة مطلب</button>
            <button type="button" className="eb-button is-small" onClick={() => change({ ...rules, tracks: rules.tracks.filter((_, k) => k !== i) })}>حذف المسار</button>
          </div>
        </fieldset>
      ))}
      <div className="eb-bg-tools">
        <label className="eb-bg-field is-inline"><span>مسار جديد</span><input type="text" maxLength={80} value={newTrack} onChange={e => setNewTrack(e.target.value)} /></label>
        <button type="button" className="eb-button is-small" disabled={!newTrack.trim()} onClick={() => { change({ ...rules, tracks: [...rules.tracks, { trackId: nextId("track-", rules.tracks.map(t => t.trackId)), labels: { he: newTrack.trim() }, slots: [] }] }); setNewTrack(""); }}>إضافة مسار</button>
      </div>

      <h4>بنود التقييم المدرسي</h4>
      <ul className="eb-bg-components">
        {rules.eligibility.schoolItems.map((item, i) => (
          <li key={item.itemId}><bdi>{labelOf(item.labels, item.itemId)}</bdi>
            <button type="button" className="eb-bg-link is-danger" onClick={() => change({ ...rules, eligibility: { ...rules.eligibility, schoolItems: rules.eligibility.schoolItems.filter((_, k) => k !== i) } })} aria-label={"حذف بند «" + labelOf(item.labels, item.itemId) + "»"}>حذف</button>
          </li>
        ))}
      </ul>
      <div className="eb-bg-tools">
        <label className="eb-bg-field is-inline"><span>بند جديد</span><input type="text" maxLength={80} value={newItem} onChange={e => setNewItem(e.target.value)} /></label>
        <button type="button" className="eb-button is-small" disabled={!newItem.trim()} onClick={() => { change({ ...rules, eligibility: { ...rules.eligibility, schoolItems: [...rules.eligibility.schoolItems, { itemId: nextId("item-", rules.eligibility.schoolItems.map(x => x.itemId)), labels: { he: newItem.trim() } }] } }); setNewItem(""); }}>إضافة بند</button>
      </div>

      {errors.length > 0 && (
        <div className="eb-bg-error" role="alert"><p>في المسودة {errors.length} خلل يمنع حفظها:</p><ul>{errors.slice(0, 12).map((p, i) => <li key={i}>{problemText(p, rules)}</li>)}</ul></div>
      )}
      {unconfirmed.length > 0 && (
        <div className="eb-bg-warning" role="status"><p>{unconfirmed.length} معلومة لم تُحدَّد بعد. تُحفظ المسودة، ولا تُنشر قبل تحديدها:</p><ul>{unconfirmed.slice(0, 12).map((p, i) => <li key={i}>{problemText(p, rules)}</li>)}{unconfirmed.length > 12 && <li>و{unconfirmed.length - 12} أخرى</li>}</ul></div>
      )}
      <div className="eb-bg-actions">
        <button type="button" className="eb-button is-primary" disabled={busy || errors.length > 0 || !touched} onClick={() => { onSave(rules); setTouched(false); }}>حفظ المسودة</button>
        <button type="button" className="eb-button" disabled={busy} onClick={onClose}>إغلاق المسودة</button>
        {touched && <span className="eb-bg-cell-note">تعديلات غير محفوظة</span>}
      </div>
    </div>
  );
}

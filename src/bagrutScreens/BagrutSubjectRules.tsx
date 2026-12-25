import { useState, type InputHTMLAttributes } from "react";
import { PERMILLE, type ComponentRule, type QuestionnaireRule, type RuleSet, type SubjectRule } from "../bagrut/engine";
import { labelOf } from "./bagrutText";
import { weightText } from "./bagrutView";

/**
 * BGR10 — «بجروتي+»: the subjects of a DRAFT rule set, one table per subject in the school's own layout (owner decision 2026-12-05):
 *
 *   اسم الموضوع | النموذج الرئيسي | رقم النموذج الفرعي | مجين | بجروت | نسبته من الموضوع | عدد الوحدات الكلي
 *
 * Each SUB-QUESTIONNAIRE has its own number, its own magen share (or none) and its own share of the subject; the subject has its main
 * number and its units. **A field left EMPTY does not enter the grade**: an empty magen is «no magen» (the exam is 100%), an empty share
 * keeps the questionnaire LISTED under the subject but never weighed (SubjectRule.listed). Units stay required to publish: they decide
 * the certificate, not a grade. The coordinator can add a subject and add or remove a questionnaire. Everything typed here is checked
 * by the engine as it is typed (the editor above lists the problems); the server checks it again before storing.
 */
type Props = { rules: RuleSet; change: (next: RuleSet) => void };

const CODE_RE = /^\d{3,8}$/;
const percentOf = (permille: number) => (permille % 10 ? (permille / 10).toFixed(1) : String(permille / 10));
/** "35" / "33.3" / "35%" → per mille; "" → null (empty: «does not enter the grade»); anything else → undefined (ignored while typing). */
function permilleOrEmpty(text: string): number | null | undefined {
  const t = text.trim().replace("%", "").replace(",", ".");
  if (!t) return null;
  if (!/^\d{1,3}(\.\d)?$/.test(t)) return undefined;
  const value = Math.round(Number(t) * 10);
  return value >= 0 && value <= PERMILLE ? value : undefined;
}
/** Empty and 0 are both «no magen». */
const magenOf = (text: string) => { const v = permilleOrEmpty(text); return v === 0 ? null : v; };

/**
 * An input that FOLLOWS the stored value. A questionnaire can be in two subjects (English 3 and 4 share «C»): its number, magen and name
 * are typed under one and must show at once under the other. When the stored value changes, the input takes it — unless what is typed
 * in it already means that value (`same`), so the input being typed in is never overwritten while it is typed.
 */
function SyncedInput({ value, same, onText, ...rest }: { value: string; same: (typed: string, stored: string) => boolean; onText: (text: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange">) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) { setSeen(value); if (!same(text, value)) setText(value); }
  return <input {...rest} value={text} onChange={e => { setText(e.target.value); onText(e.target.value); }} />;
}
const sameCode = (typed: string, stored: string) => typed.trim() === stored;
const sameMagen = (typed: string, stored: string) => magenOf(typed) === magenOf(stored);
const sameName = (typed: string, stored: string) => typed === stored || !typed.trim();

const nextId = (prefix: string, taken: ReadonlySet<string>) => { let n = 1; while (taken.has(prefix + n)) n++; return prefix + n; };
const ref = (c: ComponentRule) => ("questionnaire" in c ? "q:" + c.questionnaire : "s:" + c.fromSubject);

/** Every questionnaire some subject still counts or lists. */
const usedQuestionnaires = (subjects: readonly SubjectRule[]) => new Set(subjects.flatMap(s => [...s.components.flatMap(c => ("questionnaire" in c ? [c.questionnaire] : [])), ...(s.listed || [])]));

export default function BagrutSubjectRules({ rules, change }: Props) {
  const [newSubject, setNewSubject] = useState("");
  const setSubjects = (subjects: SubjectRule[], questionnaires: readonly QuestionnaireRule[] = rules.questionnaires) => {
    const used = usedQuestionnaires(subjects);
    change({ ...rules, subjects, questionnaires: questionnaires.filter(q => used.has(q.key)) });   // a questionnaire nobody uses goes
  };
  const setSubject = (subjectId: string, patch: (s: SubjectRule) => SubjectRule) => setSubjects(rules.subjects.map(s => (s.subjectId === subjectId ? patch(s) : s)));
  const setQuestionnaire = (key: string, patch: (q: QuestionnaireRule) => QuestionnaireRule) => change({ ...rules, questionnaires: rules.questionnaires.map(q => (q.key === key ? patch(q) : q)) });

  /** The share of a questionnaire in a subject: a number counts it, EMPTY (or 0) lists it without a weight. */
  const setShare = (s: SubjectRule, key: string, value: number | null) => setSubject(s.subjectId, cur => {
    const counted = cur.components.some(c => "questionnaire" in c && c.questionnaire === key);
    const listed = (cur.listed || []).filter(k => k !== key);
    if (value === null || value === 0) {
      return withListed({ ...cur, components: cur.components.filter(c => !("questionnaire" in c && c.questionnaire === key)) }, counted || (cur.listed || []).includes(key) ? [...listed, key] : listed);
    }
    const components = counted ? cur.components.map(c => ("questionnaire" in c && c.questionnaire === key ? { ...c, weightPermille: value } : c)) : [...cur.components, { questionnaire: key, weightPermille: value }];
    return withListed({ ...cur, components }, listed);
  });
  const setSourceShare = (s: SubjectRule, fromSubject: string, value: number | null) => setSubject(s.subjectId, cur => ({
    ...cur, components: value === null || value === 0 ? cur.components.filter(c => !("fromSubject" in c && c.fromSubject === fromSubject)) : cur.components.map(c => ("fromSubject" in c && c.fromSubject === fromSubject ? { ...c, weightPermille: value } : c))
  }));
  const removeRow = (s: SubjectRule, key: string) => setSubject(s.subjectId, cur => withListed({ ...cur, components: cur.components.filter(c => !("questionnaire" in c && c.questionnaire === key)) }, (cur.listed || []).filter(k => k !== key)));
  const addRow = (s: SubjectRule) => {
    const key = nextId(s.subjectId + ".q", new Set(rules.questionnaires.map(q => q.key)));
    const q: QuestionnaireRule = { key, labels: { he: "نموذج جديد" }, codes: [], kind: "external", magen: null };
    const subjects = rules.subjects.map(x => (x.subjectId === s.subjectId ? withListed(x, [...(x.listed || []), key]) : x));
    setSubjects(subjects, [...rules.questionnaires, q]);
  };
  const referencedBy = (subjectId: string) => rules.tracks.some(t => t.slots.some(slot => slot.anyOf.includes(subjectId))) || rules.subjects.some(x => x.components.some(c => "fromSubject" in c && c.fromSubject === subjectId));
  const addSubject = () => {
    const name = newSubject.trim();
    if (!name) return;
    const subjectId = nextId("subject-", new Set(rules.subjects.map(s => s.subjectId)));
    const key = nextId(subjectId + ".q", new Set(rules.questionnaires.map(q => q.key)));
    setSubjects([...rules.subjects, { subjectId, labels: { he: name }, units: null, components: [{ questionnaire: key, weightPermille: PERMILLE }] }],
      [...rules.questionnaires, { key, labels: { he: name }, codes: [], kind: "external", magen: null }]);
    setNewSubject("");
  };

  return (
    <>
      <p className="eb-muted">لكل موضوع جدول كما في جدول المدرسة. <strong>الخانة الفارغة لا تدخل في العلامة:</strong> مجين فارغ = لا يوجد مجين (البجروت 100%)، ونسبة فارغة = النموذج يظهر تحت الموضوع ولا يُحتسب. عدد الوحدات مطلوب قبل النشر.</p>
      <div className="eb-bg-subject-rules">
        {rules.subjects.map(s => {
          const name = labelOf(s.labels, s.subjectId);
          const sum = s.components.reduce((n, part) => n + part.weightPermille, 0);
          const rows: Array<{ component: ComponentRule | null; key: string }> = [
            ...s.components.map(c => ({ component: c, key: ref(c) })),
            ...(s.listed || []).map(k => ({ component: null, key: "q:" + k }))
          ];
          return (
            <details key={s.subjectId} className="eb-bg-subject-rule">
              <summary><bdi>{name}</bdi> · {s.units === null ? "الوحدات غير محدَّدة" : s.units + " وحدات"}{s.mainCode ? <> · <bdi dir="ltr">{s.mainCode}</bdi></> : null} · <span className={sum === PERMILLE ? "" : "eb-bg-cell is-fail"}>{weightText(sum)}</span></summary>
              <div className="eb-bg-scroll" role="region" aria-label={"توزيع «" + name + "»"} tabIndex={0}>
                <table className="eb-bg-table is-cards is-entry is-rules">
                  <thead><tr><th scope="col">اسم الموضوع</th><th scope="col">النموذج الرئيسي</th><th scope="col">رقم النموذج الفرعي</th><th scope="col">مجين</th><th scope="col">بجروت</th><th scope="col">نسبته من الموضوع</th><th scope="col">عدد الوحدات الكلي</th><th scope="col"><span className="eb-visually-hidden">إجراء</span></th></tr></thead>
                  <tbody>
                    {rows.map(({ component, key }) => {
                      if (component && "fromSubject" in component) {
                        const source = labelOf(rules.subjects.find(x => x.subjectId === component.fromSubject)?.labels, "مادة أخرى");
                        const partName = "نهائي «" + source + "»";
                        return (
                          <tr key={key}>
                            <th scope="row"><bdi>{partName}</bdi></th><td className="is-blank">—</td><td className="is-blank">—</td><td className="is-blank">—</td><td className="is-blank">—</td>
                            <td data-label="نسبته من الموضوع"><input type="text" className="eb-bg-input" inputMode="decimal" dir="ltr" maxLength={5} aria-label={"نسبة «" + partName + "» من «" + name + "»"} defaultValue={percentOf(component.weightPermille)}
                              onChange={e => { const v = permilleOrEmpty(e.target.value); if (v !== undefined) setSourceShare(s, component.fromSubject, v); }} /></td>
                            <td className="is-blank">—</td><td className="is-blank" />
                          </tr>
                        );
                      }
                      const qKey = key.slice(2);
                      const q = rules.questionnaires.find(x => x.key === qKey);
                      if (!q) return null;
                      const qName = labelOf(q.labels, q.key);
                      const magen = q.magen === null ? null : q.magen.ratioPermille ?? rules.defaultMagenRatioPermille;
                      return (
                        <tr key={key}>
                          <th scope="row"><SyncedInput type="text" className="eb-bg-input is-name" maxLength={120} aria-label={"اسم النموذج في «" + name + "»"} value={q.labels.he} same={sameName}
                            onText={he => { if (he.trim()) setQuestionnaire(q.key, x => ({ ...x, labels: { ...x.labels, he } })); }} /></th>
                          <td className="is-blank">—</td>
                          <td data-label="رقم النموذج الفرعي"><SyncedInput type="text" className="eb-bg-input" inputMode="numeric" dir="ltr" maxLength={8} aria-label={"رقم النموذج الفرعي «" + qName + "»"} value={q.codes[0] || ""} same={sameCode}
                            onText={text => { const v = text.trim(); if (!v) setQuestionnaire(q.key, x => ({ ...x, codes: x.codes.slice(1) })); else if (CODE_RE.test(v)) setQuestionnaire(q.key, x => ({ ...x, codes: [v, ...x.codes.slice(1).filter(c => c !== v)] })); }} /></td>
                          <td data-label="مجين"><SyncedInput type="text" className="eb-bg-input" inputMode="decimal" dir="ltr" maxLength={5} placeholder="لا يوجد" aria-label={"مجين «" + qName + "»"} value={magen === null ? "" : percentOf(magen)} same={sameMagen}
                            onText={text => { const v = permilleOrEmpty(text); if (v === undefined) return; setQuestionnaire(q.key, x => ({ ...x, magen: v === null || v === 0 ? null : { ...(x.magen || {}), ratioPermille: v } })); }} /></td>
                          <td data-label="بجروت">{magen === null ? "100%" : percentOf(PERMILLE - magen) + "%"}</td>
                          <td data-label="نسبته من الموضوع"><input type="text" className="eb-bg-input" inputMode="decimal" dir="ltr" maxLength={5} placeholder="لا يُحتسب" aria-label={"نسبة «" + qName + "» من «" + name + "»"} defaultValue={component ? percentOf(component.weightPermille) : ""}
                            onChange={e => { const v = permilleOrEmpty(e.target.value); if (v !== undefined) setShare(s, q.key, v); }} /></td>
                          <td className="is-blank">—</td>
                          <td><button type="button" className="eb-bg-link is-danger" onClick={() => removeRow(s, q.key)} aria-label={"إزالة «" + qName + "» من «" + name + "»"}>إزالة</button></td>
                        </tr>
                      );
                    })}
                    <tr className="is-subject">
                      <th scope="row"><input type="text" className="eb-bg-input is-name" maxLength={120} aria-label={"اسم الموضوع «" + name + "»"} defaultValue={s.labels.he}
                        onChange={e => { const he = e.target.value; if (he.trim()) setSubject(s.subjectId, x => ({ ...x, labels: { ...x.labels, he } })); }} /></th>
                      <td data-label="النموذج الرئيسي"><input type="text" className="eb-bg-input" inputMode="numeric" dir="ltr" maxLength={8} aria-label={"النموذج الرئيسي «" + name + "»"} defaultValue={s.mainCode || ""}
                        onChange={e => { const v = e.target.value.trim(); if (!v) setSubject(s.subjectId, x => withMainCode(x, null)); else if (CODE_RE.test(v)) setSubject(s.subjectId, x => withMainCode(x, v)); }} /></td>
                      <td className="is-blank">—</td><td className="is-blank">—</td><td className="is-blank">—</td>
                      <td data-label="مجموع النسب" className={sum === PERMILLE ? "" : "eb-bg-cell is-fail"}>{weightText(sum)}</td>
                      <td data-label="عدد الوحدات الكلي"><input type="text" className="eb-bg-input" inputMode="numeric" dir="ltr" maxLength={2} aria-label={"وحدات «" + name + "»"} defaultValue={s.units === null ? "" : String(s.units)}
                        onChange={e => { const t = e.target.value.trim(); if (!t) setSubject(s.subjectId, x => ({ ...x, units: null })); else if (/^\d{1,2}$/.test(t)) setSubject(s.subjectId, x => ({ ...x, units: Number(t) })); }} /></td>
                      <td className="is-blank" />
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="eb-bg-actions">
                <button type="button" className="eb-button is-small" onClick={() => addRow(s)}>إضافة نموذج</button>
                <button type="button" className="eb-button is-small" disabled={referencedBy(s.subjectId)} title={referencedBy(s.subjectId) ? "مستعمل في مسار أو في موضوع آخر" : undefined}
                  onClick={() => setSubjects(rules.subjects.filter(x => x.subjectId !== s.subjectId))}>حذف الموضوع</button>
              </div>
            </details>
          );
        })}
      </div>
      <div className="eb-bg-tools">
        <label className="eb-bg-field is-inline"><span>موضوع جديد</span><input type="text" maxLength={120} value={newSubject} onChange={e => setNewSubject(e.target.value)} /></label>
        <button type="button" className="eb-button is-small" disabled={!newSubject.trim()} onClick={addSubject}>إضافة موضوع</button>
      </div>
    </>
  );
}

/** `listed` is written only when it holds something, so a subject without one keeps the exact shape it had. */
function withListed(s: SubjectRule, listed: readonly string[]): SubjectRule {
  const { listed: _drop, ...rest } = s;
  void _drop;
  return listed.length ? { ...rest, listed } : rest;
}
function withMainCode(s: SubjectRule, mainCode: string | null): SubjectRule {
  const { mainCode: _drop, ...rest } = s;
  void _drop;
  return mainCode ? { ...rest, mainCode } : rest;
}

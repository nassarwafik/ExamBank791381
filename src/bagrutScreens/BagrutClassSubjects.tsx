import { useEffect, useMemo, useRef, useState } from "react";
import { errorText } from "../userFacingErrors";
import type { CompiledRules } from "../bagrut/engine";
import { bagrutApi, type BagrutHomeroom, type BagrutScopeRef, type SaveItem, type SaveResult } from "./bagrutApi";
import { subjectCode, subjectName } from "./bagrutText";
import { classPlanSubjects } from "./bagrutView";

/**
 * BGR10 — «بجروتي+»: the SUBJECTS OF A CLASS (owner decision 2026-12-05, design record §24). Every class learns its own subjects, so
 * the homeroom teacher or the layer's coordinator chooses them ONCE for the whole class instead of one card at a time.
 *
 *   A subject every student has is ticked; one only some have is shown half ticked, with the count. Only the subjects the user CHANGES
 *   are applied: a ticked subject is added to every student of the class, an unticked one removed from every student. A subject left
 *   untouched keeps each student's own choice (an elective of one student stays hers), and so do the track and the school items.
 *
 * Each student is sent with the revision the class was read at (op «plan.set», the same save as the card): a record changed elsewhere is
 * refused for that student alone. Removing a subject from the plan deletes no grade: an entered grade stays in the record.
 */
const SAVE_CHUNK = 60;
const REFUSAL: Record<string, string> = { BAGRUT_STALE: "تغيّر سجله منذ فتح الجدول", BAGRUT_PLAN_INVALID: "مواد غير معروفة في القواعد", BAGRUT_NOT_FOUND: "لم يعد في هذا الصف" };

type Props = { token: string; scopeRef: BagrutScopeRef; compiled: CompiledRules; room: BagrutHomeroom; busy: boolean; onBusy: (busy: boolean) => void; onSaved: () => Promise<void> };

function Tick({ checked, mixed, label, onChange, disabled }: { checked: boolean; mixed: boolean; label: string; onChange: () => void; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = mixed; }, [mixed]);
  return <input ref={ref} type="checkbox" checked={checked} aria-checked={mixed ? "mixed" : checked} aria-label={label} disabled={disabled} onChange={onChange} />;
}

export default function BagrutClassSubjects({ token, scopeRef, compiled, room, busy, onBusy, onSaved }: Props) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refused, setRefused] = useState<{ name: string; reason: string }[]>([]);
  const students = room.students;
  const counts = useMemo(() => Object.fromEntries(compiled.rules.subjects.map(s => [s.subjectId, students.filter(st => st.record.plan.subjects.includes(s.subjectId)).length])), [compiled, students]);
  const items: SaveItem[] = useMemo(() => students.flatMap(st => {
    const subjects = classPlanSubjects(compiled, st.record.plan.subjects, touched);
    const same = subjects.length === st.record.plan.subjects.length && subjects.every(id => st.record.plan.subjects.includes(id));
    return same ? [] : [{ studentId: st.userId, expectedRev: st.record.rev, ops: [{ kind: "plan.set" as const, trackId: st.record.plan.trackId, subjects, schoolItemsDone: st.record.plan.schoolItemsDone }] }];
  }), [compiled, students, touched]);

  function toggle(subjectId: string) {
    const all = counts[subjectId] === students.length && students.length > 0;
    const current = Object.prototype.hasOwnProperty.call(touched, subjectId) ? touched[subjectId] : all;
    setTouched({ ...touched, [subjectId]: !current });
    setNotice("");
  }

  async function save() {
    if (busy || !items.length) return;
    onBusy(true); setError(""); setNotice(""); setRefused([]);
    const results: SaveResult[] = [];
    try {
      for (let i = 0; i < items.length; i += SAVE_CHUNK) results.push(...(await bagrutApi.save(token, scopeRef, items.slice(i, i + SAVE_CHUNK))).results);
    } catch (e) {
      setError(errorText(e, "تعذّر حفظ مواضيع الصف."));
    }
    if (results.length) await onSaved();
    const saved = results.filter(r => r.ok).length;
    const nameOf = (id: string) => students.find(s => s.userId === id)?.displayName || id;
    const bad = results.filter(r => !r.ok).map(r => ({ name: nameOf(r.studentId), reason: REFUSAL[r.code || ""] || "تعذّر الحفظ" }));
    setRefused(bad);
    if (!bad.length && results.length) setTouched({});
    if (saved) setNotice("حُفظت مواضيع " + saved + (saved === 1 ? " طالب." : " طلاب."));
    onBusy(false);
  }

  if (!students.length) return <p className="eb-muted">لا يوجد طلاب في هذا الصف بعد.</p>;
  return (
    <section className="eb-bg-section" aria-labelledby="eb-bg-class-subjects">
      <h3 id="eb-bg-class-subjects">مواضيع الصف: <bdi>{room.name}</bdi></h3>
      <p className="eb-bg-hint">اختر المواضيع التي يتعلّمها الصف مرة واحدة لجميع طلابه. الموضوع الذي تغيّره يُضاف إلى كل طالب أو يُزال من كل طالب؛ وما لم تغيّره يبقى كما اختير لكل طالب في بطاقته. إزالة موضوع لا تحذف أي علامة أُدخلت.</p>
      <div className="eb-bg-checks is-columns">
        {compiled.rules.subjects.map(s => {
          const n = counts[s.subjectId], has = Object.prototype.hasOwnProperty.call(touched, s.subjectId);
          const checked = has ? touched[s.subjectId] : n === students.length, mixed = !has && n > 0 && n < students.length;
          const name = subjectName(compiled, s.subjectId), code = subjectCode(compiled, s.subjectId);
          return (
            <label key={s.subjectId} className={has ? "is-dirty" : undefined}>
              <Tick checked={checked} mixed={mixed} label={"«" + name + "» لكل طلاب الصف"} disabled={busy} onChange={() => toggle(s.subjectId)} />
              {" "}<bdi>{name}</bdi>{code && <span className="eb-bg-code" dir="ltr">{code}</span>}
              <span className="eb-bg-cell-note">{has ? (touched[s.subjectId] ? "يُضاف للجميع" : "يُزال من الجميع") : n + " من " + students.length}</span>
            </label>
          );
        })}
      </div>
      <div className="eb-bg-actions">
        <button type="button" className="eb-button is-primary" disabled={busy || !items.length} onClick={() => void save()}>حفظ مواضيع الصف ({items.length} {items.length === 1 ? "طالب" : "طلاب"})</button>
        <button type="button" className="eb-button" disabled={busy || !Object.keys(touched).length} onClick={() => { setTouched({}); setRefused([]); }}>تراجع</button>
      </div>
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {refused.length > 0 && <div className="eb-bg-error" role="alert"><p>لم تُحفظ مواضيع {refused.length}:</p><ul>{refused.map((r, i) => <li key={i}><bdi>{r.name}</bdi>: {r.reason}</li>)}</ul></div>}
    </section>
  );
}

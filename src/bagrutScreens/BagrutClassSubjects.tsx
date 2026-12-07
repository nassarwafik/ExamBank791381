import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { errorText } from "../userFacingErrors";
import type { CompiledRules } from "../bagrut/engine";
import { bagrutApi, type BagrutHomeroom, type BagrutScopeRef, type SaveResult } from "./bagrutApi";
import { labelOf, subjectCode, subjectName } from "./bagrutText";
import { changeLevel, changeSubject, classPlanSubjects, classSaveItems, levelFamilies, levelText, type LevelFamily, type PlanChanges } from "./bagrutView";

/**
 * BGR10 / BGR12 — «بجروتي+»: the SUBJECTS OF A CLASS (owner decisions 2026-12-05 and 2026-12-06, design record §24 and §26).
 *
 *   A subject is chosen ONCE for the whole class (its tick), or for SOME of its students («اختيار الطلاب»: 14 of the class learn
 *   Computer Science). A subject learnt at several levels (mathematics at 3, 4 or 5 units) is one row: each student takes ONE level,
 *   chosen for the whole class or student by student; choosing a level drops the student's other levels of it.
 *
 *   Only what the user CHANGES is applied, student by student: a subject left untouched keeps each student's own choice (an elective
 *   of one student stays hers), and so do the track and the school items. BGR14.1: «مسار الصف» puts the whole class on one track
 *   (the certificate is computed only for a student on a track); left «كما هو لكل طالب», each student keeps his own. Each student is sent with the revision the class was read at
 *   (op «plan.set», the same save as the card): a record changed elsewhere is refused for that student alone, and the choice stays on
 *   screen to be saved on the re-read record. Removing a subject from the plan deletes no grade: an entered grade stays in the record.
 */
const SAVE_CHUNK = 60;
const REFUSAL: Record<string, string> = { BAGRUT_STALE: "تغيّر سجله منذ فتح الجدول", BAGRUT_PLAN_INVALID: "مواد غير معروفة في القواعد", BAGRUT_NOT_FOUND: "لم يعد في هذا الصف" };
const NONE = "_none", MIXED = "_mixed", KEEP = "_keep";

type Props = { token: string; scopeRef: BagrutScopeRef; compiled: CompiledRules; room: BagrutHomeroom; busy: boolean; onBusy: (busy: boolean) => void; onSaved: () => Promise<void> };
type Open = { kind: "subject"; subjectId: string } | { kind: "family"; key: string } | null;

function Tick({ checked, mixed, label, onChange, disabled }: { checked: boolean; mixed: boolean; label: string; onChange: () => void; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = mixed; }, [mixed]);
  return <input ref={ref} type="checkbox" checked={checked} aria-checked={mixed ? "mixed" : checked} aria-label={label} disabled={disabled} onChange={onChange} />;
}

export default function BagrutClassSubjects({ token, scopeRef, compiled, room, busy, onBusy, onSaved }: Props) {
  const [changes, setChanges] = useState<PlanChanges>({});
  // BGR14.1 — «مسار الصف»: the track for the whole class (undefined: each student keeps his own; null: none).
  const [track, setTrack] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refused, setRefused] = useState<{ name: string; reason: string }[]>([]);
  const students = room.students;
  const ids = useMemo(() => students.map(st => st.userId), [students]);
  const families = useMemo(() => levelFamilies(compiled), [compiled]);
  const inFamily = useMemo(() => new Set(families.flatMap(f => f.members)), [families]);
  /** Each student's subjects as they will be saved (the record with the changes on it). */
  const after = useMemo(() => new Map(students.map(st => [st.userId, new Set(classPlanSubjects(compiled, st.record.plan.subjects, changes[st.userId] || {}))])), [compiled, students, changes]);
  const before = useMemo(() => new Map(students.map(st => [st.userId, new Set(st.record.plan.subjects)])), [students]);
  const items = useMemo(() => classSaveItems(compiled, students, changes, track), [compiled, students, changes, track]);
  const takes = (studentId: string, subjectId: string) => after.get(studentId)?.has(subjectId) === true;
  const count = (subjectId: string) => ids.filter(id => takes(id, subjectId)).length;
  const countBefore = (subjectId: string) => ids.filter(id => before.get(id)?.has(subjectId)).length;
  const moved = (subjectId: string) => ids.some(id => takes(id, subjectId) !== (before.get(id)?.has(subjectId) === true));

  const change = (next: PlanChanges) => { setChanges(next); setNotice(""); };
  function toggleAll(subjectId: string) {
    const all = ids.length > 0 && count(subjectId) === ids.length;
    change(changeSubject(changes, ids, subjectId, !all, families));
  }
  /** The level a student takes of a family: one subject, none, or (a record from before) several. */
  function levelOf(studentId: string, family: LevelFamily): string {
    const mine = family.members.filter(id => takes(studentId, id));
    return mine.length === 0 ? NONE : mine.length === 1 ? mine[0] : MIXED;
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
    // a refused student keeps his changes: they are applied again to his record as it is read now
    if (!bad.length && results.length) { setChanges({}); setTrack(undefined); }
    if (saved) setNotice("حُفظت مواضيع " + saved + (saved === 1 ? " طالب." : " طلاب."));
    onBusy(false);
  }

  if (!students.length) return <p className="eb-muted">لا يوجد طلاب في هذا الصف بعد.</p>;

  const singles = compiled.rules.subjects.filter(s => !inFamily.has(s.subjectId));
  const openSubject = open?.kind === "subject" ? open.subjectId : null;
  const openFamily = open?.kind === "family" ? families.find(f => f.key === open.key) || null : null;
  const pickPanel = openSubject !== null && (
    <div className="eb-bg-pick-panel" role="group" aria-label={"طلاب «" + subjectName(compiled, openSubject) + "»"}>
      <div className="eb-bg-pick-head">
        <strong>طلاب «<bdi>{subjectName(compiled, openSubject)}</bdi>»: {count(openSubject)} من {ids.length}</strong>
        <button type="button" className="eb-button is-small" disabled={busy} onClick={() => change(changeSubject(changes, ids, openSubject, true, families))}>الكل</button>
        <button type="button" className="eb-button is-small" disabled={busy} onClick={() => change(changeSubject(changes, ids, openSubject, false, families))}>لا أحد</button>
        <button type="button" className="eb-button is-small" onClick={() => setOpen(null)}>إغلاق</button>
      </div>
      <div className="eb-bg-checks is-students">
        {students.map(st => {
          const on = takes(st.userId, openSubject), was = before.get(st.userId)?.has(openSubject) === true;
          return (
            <label key={st.userId} className={on !== was ? "is-dirty" : undefined}>
              <input type="checkbox" checked={on} disabled={busy} aria-label={"«" + subjectName(compiled, openSubject) + "» — " + st.displayName}
                onChange={() => change(changeSubject(changes, [st.userId], openSubject, !on, families))} />
              {" "}<bdi>{st.displayName}</bdi>
            </label>
          );
        })}
      </div>
    </div>
  );
  const levelPanel = openFamily !== null && (
    <div className="eb-bg-pick-panel" role="group" aria-label={"مستويات «" + openFamily.name + "»"}>
      <div className="eb-bg-pick-head">
        <strong>مستوى «<bdi>{openFamily.name}</bdi>» لكل طالب</strong>
        <button type="button" className="eb-button is-small" onClick={() => setOpen(null)}>إغلاق</button>
      </div>
      <div className="eb-bg-checks is-students is-levels">
        {students.map(st => {
          const value = levelOf(st.userId, openFamily);
          const was = openFamily.members.filter(id => before.get(st.userId)?.has(id)).join(",");
          const now = openFamily.members.filter(id => takes(st.userId, id)).join(",");
          return (
            <label key={st.userId} className={was !== now ? "is-dirty" : undefined}>
              <bdi>{st.displayName}</bdi>
              <select value={value} disabled={busy} aria-label={"مستوى «" + openFamily.name + "» — " + st.displayName}
                onChange={e => { if (e.target.value !== MIXED) change(changeLevel(changes, [st.userId], openFamily, e.target.value === NONE ? null : e.target.value)); }}>
                <option value={NONE}>—</option>
                {openFamily.members.map(id => <option key={id} value={id}>{levelText(compiled, id)}</option>)}
                {value === MIXED && <option value={MIXED} disabled>أكثر من مستوى</option>}
              </select>
            </label>
          );
        })}
      </div>
    </div>
  );

  return (
    <section className="eb-bg-section" aria-labelledby="eb-bg-class-subjects">
      <h3 id="eb-bg-class-subjects">مواضيع الصف: <bdi>{room.name}</bdi></h3>
      {compiled.rules.tracks.length > 0 && (
        <div className={"eb-bg-level-row eb-bg-track-row" + (track !== undefined ? " is-dirty" : "")}>
          <label className="eb-bg-level-name" htmlFor="eb-bg-class-track">مسار الصف</label>
          <span className="eb-bg-cell-note">
            {compiled.rules.tracks.map(t => <span key={t.trackId} className="eb-bg-level-count"><bdi>{labelOf(t.labels, t.trackId)}</bdi>: {students.filter(st => st.record.plan.trackId === t.trackId).length}</span>)}
            <span className="eb-bg-level-count">بلا مسار: {students.filter(st => !st.record.plan.trackId).length}</span>
          </span>
          <select id="eb-bg-class-track" value={track === undefined ? KEEP : track ?? NONE} disabled={busy}
            onChange={e => { const v = e.target.value; setTrack(v === KEEP ? undefined : v === NONE ? null : v); setNotice(""); }}>
            <option value={KEEP}>كما هو لكل طالب</option>
            {compiled.rules.tracks.map(t => <option key={t.trackId} value={t.trackId}>{labelOf(t.labels, t.trackId)} — لكل الصف</option>)}
            <option value={NONE}>بلا مسار — لكل الصف</option>
          </select>
        </div>
      )}
      <p className="eb-bg-hint">اختر المواضيع التي يتعلّمها الصف: علامة الموضوع تضيفه لكل طلاب الصف أو تزيله منهم، و«اختيار الطلاب» يحدّده لبعضهم. الموضوع ذو المستويات (3 أو 4 أو 5 وحدات) يأخذ منه كل طالب مستوى واحدًا. ما لم تغيّره يبقى كما اختير لكل طالب في بطاقته، وإزالة موضوع لا تحذف أي علامة أُدخلت.</p>

      {families.length > 0 && (
        <>
          <h4 className="eb-bg-subhead">مواضيع بمستويات</h4>
          <div className="eb-bg-levels">
            {families.map(f => {
              const dirty = f.members.some(moved);
              const none = ids.filter(id => levelOf(id, f) === NONE).length;
              return (
                <div key={f.key} className={"eb-bg-level-row" + (dirty ? " is-dirty" : "")}>
                  <bdi className="eb-bg-level-name">{f.name}</bdi>
                  <span className="eb-bg-cell-note">
                    {f.members.map(id => <span key={id} className="eb-bg-level-count">{levelText(compiled, id)}{subjectCode(compiled, id) && <> (<span dir="ltr">{subjectCode(compiled, id)}</span>)</>}: {count(id)}</span>)}
                    <span className="eb-bg-level-count">بلا: {none}</span>
                  </span>
                  <select value="" disabled={busy} aria-label={"مستوى «" + f.name + "» لكل طلاب الصف"}
                    onChange={e => { const v = e.target.value; if (v) change(changeLevel(changes, ids, f, v === NONE ? null : v)); }}>
                    <option value="">لكل الصف…</option>
                    {f.members.map(id => <option key={id} value={id}>{levelText(compiled, id)}</option>)}
                    <option value={NONE}>بلا هذا الموضوع</option>
                  </select>
                  <button type="button" className="eb-button is-small" aria-expanded={openFamily?.key === f.key} aria-label={"توزيع طلاب «" + f.name + "» على المستويات"} onClick={() => setOpen(openFamily?.key === f.key ? null : { kind: "family", key: f.key })}>
                    توزيع الطلاب
                  </button>
                  {openFamily?.key === f.key && levelPanel}
                </div>
              );
            })}
          </div>
          <h4 className="eb-bg-subhead">مواضيع</h4>
        </>
      )}

      <div className="eb-bg-checks is-columns">
        {singles.map(s => {
          const n = count(s.subjectId), was = countBefore(s.subjectId), dirty = moved(s.subjectId);
          const checked = n === ids.length, mixed = n > 0 && n < ids.length;
          const name = subjectName(compiled, s.subjectId), code = subjectCode(compiled, s.subjectId);
          const note = !dirty ? n + " من " + ids.length : n === ids.length ? "يُضاف للجميع" : n === 0 && was > 0 ? "يُزال من الجميع" : n + " من " + ids.length + " (تغيّر)";
          return (
            <Fragment key={s.subjectId}>
              <div className={"eb-bg-check-item" + (dirty ? " is-dirty" : "")}>
                <label>
                  <Tick checked={checked} mixed={mixed} label={"«" + name + "» لكل طلاب الصف"} disabled={busy} onChange={() => toggleAll(s.subjectId)} />
                  {" "}<bdi>{name}</bdi>{code && <span className="eb-bg-code" dir="ltr">{code}</span>}
                </label>
                <button type="button" className="eb-bg-pick" aria-expanded={openSubject === s.subjectId} aria-label={"اختيار طلاب «" + name + "» (" + note + ")"}
                  onClick={() => setOpen(openSubject === s.subjectId ? null : { kind: "subject", subjectId: s.subjectId })}>
                  {note}
                </button>
              </div>
              {openSubject === s.subjectId && pickPanel}
            </Fragment>
          );
        })}
      </div>

      <div className="eb-bg-actions">
        <button type="button" className="eb-button is-primary" disabled={busy || !items.length} onClick={() => void save()}>حفظ مواضيع الصف ({items.length} {items.length === 1 ? "طالب" : "طلاب"})</button>
        <button type="button" className="eb-button" disabled={busy || (!Object.keys(changes).length && track === undefined)} onClick={() => { setChanges({}); setTrack(undefined); setRefused([]); }}>تراجع</button>
      </div>
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {refused.length > 0 && <div className="eb-bg-error" role="alert"><p>لم تُحفظ مواضيع {refused.length}:</p><ul>{refused.map((r, i) => <li key={i}><bdi>{r.name}</bdi>: {r.reason}</li>)}</ul></div>}
    </section>
  );
}

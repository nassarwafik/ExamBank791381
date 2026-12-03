import { useMemo, useState } from "react";
import StatusBadge from "../ui/StatusBadge";
import type { CompiledRules } from "../bagrut/engine";
import type { BagrutHomeroom } from "./bagrutApi";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, reasonText } from "./bagrutText";
import { STATUS_ORDER, dashboardRows, followUp, matchesSearch, statusCounts } from "./bagrutView";

/**
 * BGR5 — «بجروتي+»: the layer dashboard (design record §8, §19): how many students stand in each certificate status, per homeroom
 * class and in all; «يحتاج متابعة» with the most urgent first; and an instant search by name. A homeroom teacher sees the same for
 * her class. Every status is the server's (the engine, with the cohort's active rules) and is written in words. The identity number
 * is not shown here (owner decision ق4): it is in the student's card.
 */
export default function BagrutDashboard({ compiled, homerooms, onOpenStudent }: { compiled: CompiledRules | null; homerooms: BagrutHomeroom[]; onOpenStudent: (studentId: string) => void }) {
  const [search, setSearch] = useState("");
  const rows = useMemo(() => dashboardRows(homerooms), [homerooms]);
  const counts = useMemo(() => statusCounts(rows), [rows]);
  const urgent = useMemo(() => followUp(rows), [rows]);
  const found = search.trim() ? rows.filter(r => matchesSearch(r.student.displayName, search)) : null;

  if (!rows.length) return <p className="eb-muted">لا يوجد طلاب في هذا النطاق بعد.</p>;
  return (
    <div className="eb-bg-dashboard">
      {!compiled && <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد، فلا تُحسب حالة الشهادة.</p>}
      <ul className="eb-bg-counts" aria-label="الطلاب بحسب حالة الشهادة">
        <li><strong>{rows.length}</strong><span>كل الطلاب</span></li>
        {STATUS_ORDER.map(status => <li key={status} className={"is-" + CERTIFICATE_TONE[status]}><strong>{counts[status]}</strong><span>{CERTIFICATE_LABEL[status]}</span></li>)}
      </ul>

      {homerooms.length > 1 && (
        <div className="eb-bg-scroll" role="region" aria-label="الحالة بحسب الصف" tabIndex={0}>
          <table className="eb-bg-table">
            <caption className="eb-visually-hidden">عدد الطلاب في كل حالة لكل صف تربوي</caption>
            <thead><tr><th scope="col" className="eb-bg-sticky">الصف</th><th scope="col">الطلاب</th>{STATUS_ORDER.map(s => <th key={s} scope="col">{CERTIFICATE_LABEL[s]}</th>)}</tr></thead>
            <tbody>
              {homerooms.map(room => {
                const c = statusCounts(dashboardRows([room]));
                return <tr key={room.classId}><th scope="row" className="eb-bg-sticky"><bdi>{room.name}</bdi></th><td>{room.students.length}</td>{STATUS_ORDER.map(s => <td key={s}>{c[s]}</td>)}</tr>;
              })}
            </tbody>
          </table>
        </div>
      )}

      <label className="eb-bg-field"><span>بحث عن طالب بالاسم</span>
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} autoComplete="off" />
      </label>
      {found && (
        <section aria-label="نتائج البحث">
          {found.length === 0 ? <p className="eb-muted" role="status">لا طالب بهذا الاسم.</p> : (
            <ul className="eb-bg-people">
              {found.map(r => (
                <li key={r.student.userId}>
                  <button type="button" className="eb-bg-student" onClick={() => onOpenStudent(r.student.userId)}><bdi>{r.student.displayName}</bdi></button>
                  <span className="eb-muted"><bdi>{r.className}</bdi></span>
                  {r.status && <StatusBadge tone={CERTIFICATE_TONE[r.status]}>{CERTIFICATE_LABEL[r.status]}</StatusBadge>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {compiled && !found && (
        <section aria-labelledby="eb-bg-followup">
          <h3 id="eb-bg-followup">يحتاج متابعة ({urgent.length})</h3>
          {urgent.length === 0 ? <p className="eb-muted">لا أحد: كل الطلاب مستحقون بحسب القواعد.</p> : (
            <ul className="eb-bg-people">
              {urgent.map(r => (
                <li key={r.student.userId}>
                  <button type="button" className="eb-bg-student" onClick={() => onOpenStudent(r.student.userId)}><bdi>{r.student.displayName}</bdi></button>
                  <span className="eb-muted"><bdi>{r.className}</bdi></span>
                  {r.status && <StatusBadge tone={CERTIFICATE_TONE[r.status]}>{CERTIFICATE_LABEL[r.status]}</StatusBadge>}
                  {r.highestRequired !== null && <span>أعلى علامة مطلوبة: {r.highestRequired}</span>}
                  {r.student.results && r.student.results.estimateDisagrees && <span className="eb-bg-cell-note">التقدير اليدوي يخالف المحسوب</span>}
                  {r.student.results && r.student.results.certificate.reasons[0] && <span className="eb-bg-people-reason">{reasonText(compiled, r.student.results.certificate.reasons[0])}{r.student.results.certificate.reasons.length > 1 ? " (+" + (r.student.results.certificate.reasons.length - 1) + ")" : ""}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

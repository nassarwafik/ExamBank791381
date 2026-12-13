import { useMemo, useState } from "react";
import StatusBadge from "../ui/StatusBadge";
import { IconUser } from "../icons";
import type { CompiledRules } from "../bagrut/engine";
import type { BagrutHomeroom } from "./bagrutApi";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, INTERVENTION_LABEL, reasonText } from "./bagrutText";
import { dueFollowUps, schoolDay } from "./bagrutInterventions";
import { STATUS_ORDER, dashboardRows, matchesSearch, statusCounts, statusSections, type DashboardRow } from "./bagrutView";

/**
 * One student as a CARD (owner request 2026-12-09): a round picture — a generic student icon — the name, the class and the status.
 * The whole card opens the student's card; its button is the name, so a screen reader hears the name and nothing else.
 */
function StudentTile({ row, compiled, detailed, onOpen }: { row: DashboardRow; compiled: CompiledRules | null; detailed: boolean; onOpen: (studentId: string) => void }) {
  const results = row.student.results;
  const reasons = results ? results.certificate.reasons : [];
  return (
    <li className={"eb-bg-tile" + (row.status ? " is-" + CERTIFICATE_TONE[row.status] : "")}>
      <span className="eb-bg-avatar" aria-hidden="true"><IconUser size={26} /></span>
      <span className="eb-bg-tile-body">
        <button type="button" className="eb-bg-student eb-bg-tile-open" onClick={() => onOpen(row.student.userId)}><bdi>{row.student.displayName}</bdi></button>
        <span className="eb-muted eb-bg-tile-class"><bdi>{row.className}</bdi></span>
        {row.status && <StatusBadge tone={CERTIFICATE_TONE[row.status]}>{CERTIFICATE_LABEL[row.status]}</StatusBadge>}
        {detailed && row.highestRequired !== null && <span className="eb-bg-tile-line">أعلى علامة مطلوبة: {row.highestRequired}</span>}
        {detailed && results && results.estimateDisagrees && <span className="eb-bg-cell-note">التقدير اليدوي يخالف المحسوب</span>}
        {detailed && compiled && reasons[0] && <span className="eb-bg-people-reason">{reasonText(compiled, reasons[0])}{reasons.length > 1 ? " (+" + (reasons.length - 1) + ")" : ""}</span>}
      </span>
    </li>
  );
}

/**
 * BGR5 — «بجروتي+»: the layer dashboard (design record §8, §19): how many students stand in each certificate status, per homeroom
 * class and in all; the students in one section per status, the eligible first (owner request 2026-12-13: «مستحق», then «في خطر»,
 * «يحتاج قرارًا», «ينقصه», «غير ممكن»); and an instant search by name. A homeroom teacher sees the same for
 * her class. Every status is the server's (the engine, with the cohort's active rules) and is written in words. The identity number
 * is not shown here (owner decision ق4): it is in the student's card.
 */
export default function BagrutDashboard({ compiled, homerooms, onOpenStudent }: { compiled: CompiledRules | null; homerooms: BagrutHomeroom[]; onOpenStudent: (studentId: string) => void }) {
  const [search, setSearch] = useState("");
  const rows = useMemo(() => dashboardRows(homerooms), [homerooms]);
  const counts = useMemo(() => statusCounts(rows), [rows]);
  const sections = useMemo(() => statusSections(rows), [rows]);
  // BGR34 (§48): the interventions whose follow-up day has come (the school's day), from the records already read.
  const due = useMemo(() => dueFollowUps(homerooms, schoolDay(Date.now())), [homerooms]);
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
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} autoComplete="off" placeholder="اكتب أول حروف الاسم" />
      </label>
      {found && (
        <section aria-label="نتائج البحث">
          {found.length === 0 ? <p className="eb-muted" role="status">لا طالب بهذا الاسم.</p> : (
            <ul className="eb-bg-tiles">
              {found.map(r => <StudentTile key={r.student.userId} row={r} compiled={compiled} detailed={false} onOpen={onOpenStudent} />)}
            </ul>
          )}
        </section>
      )}

      {due.length > 0 && !found && (
        <section aria-labelledby="eb-bg-due">
          <h3 id="eb-bg-due">متابعات حان موعدها ({due.length})</h3>
          <ul className="eb-bg-due-list">
            {due.map(d => (
              <li key={d.intervention.interventionId}>
                <button type="button" className="eb-bg-link" onClick={() => onOpenStudent(d.studentId)}><bdi>{d.displayName}</bdi></button>
                {" — "}{INTERVENTION_LABEL[d.intervention.type] || "—"} · موعد المتابعة <bdi dir="ltr">{d.intervention.followUp}</bdi>
              </li>
            ))}
          </ul>
        </section>
      )}
      {compiled && !found && sections.map(({ status, rows: list }) => {
        const id = "eb-bg-status-" + (status || "unknown");
        return (
          <section key={id} aria-labelledby={id} className={"eb-bg-status-section" + (status ? " is-" + CERTIFICATE_TONE[status] : "")}>
            <h3 id={id}>{status ? CERTIFICATE_LABEL[status] : "لم تُحسب حالته"} ({list.length})</h3>
            <ul className="eb-bg-tiles">
              {list.map(r => <StudentTile key={r.student.userId} row={r} compiled={compiled} detailed onOpen={onOpenStudent} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

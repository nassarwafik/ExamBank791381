import { useEffect, useMemo, useRef, useState } from "react";
import StatusBadge from "../ui/StatusBadge";
import { IconUser } from "../icons";
import type { CompiledRules } from "../bagrut/engine";
import type { BagrutHomeroom } from "./bagrutApi";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, INTERVENTION_LABEL, reasonText } from "./bagrutText";
import { dueFollowUps, schoolDay } from "./bagrutInterventions";
import { NO_FILTER, holdsOf, pickedRows, samePick, shareText, type DashboardFilter, type Hold } from "./bagrutDashboardView";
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
        {detailed && compiled && reasons[0] && <span className="eb-bg-people-reason">{reasonText(compiled, reasons[0], row.student.record.plan.trackId)}{reasons.length > 1 ? " (+" + (reasons.length - 1) + ")" : ""}</span>}
      </span>
    </li>
  );
}

/** BGR47: one group of what holds the certificate back; both numbers of a line show their students. */
function HoldList({ title, holds, total, filter, onPick }: { title: string; holds: Hold[]; total: number; filter: DashboardFilter; onPick: (pick: DashboardFilter["pick"]) => void }) {
  if (!holds.length) return null;
  return (
    <div>
      <h4>{title}</h4>
      <ul className="eb-bg-holds">
        {holds.map(h => {
          const all = { hold: h.key, only: false }, only = { hold: h.key, only: true };
          return (
            <li key={h.key}>
              <button type="button" className="eb-bg-link" aria-pressed={samePick(filter.pick, all)} onClick={() => onPick(all)}><bdi>{h.label}</bdi></button>
              <span><strong>{h.students.length}</strong> من {total} ({shareText(h.students.length, total)})</span>
              {h.only.length > 0 && <button type="button" className="eb-bg-link" aria-pressed={samePick(filter.pick, only)} onClick={() => onPick(only)}>لا يعيقهم غيره: {h.only.length}<span className="eb-visually-hidden"> — {h.label}</span></button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * BGR5 — «بجروتي+»: the layer dashboard (design record §8, §19): how many students stand in each certificate status, per homeroom
 * class and in all; the students in one section per status, the eligible first (owner request 2026-12-13: «مستحق», then «في خطر»,
 * «يحتاج قرارًا», «ينقصه», «غير ممكن»); and an instant search by name. A homeroom teacher sees the same for
 * her class. Every status is the server's (the engine, with the cohort's active rules) and is written in words. The identity number
 * is not shown here (owner decision ق4): it is in the student's card.
 * BGR47 (§61): a share beside every count; a pressed number shows its students (the page keeps the choice while a card is open); and
 * what holds the certificate back, from the engine's own reasons.
 */
export default function BagrutDashboard({ compiled, homerooms, onOpenStudent, filter: kept, onFilter }: {
  compiled: CompiledRules | null; homerooms: BagrutHomeroom[]; onOpenStudent: (studentId: string) => void; filter?: DashboardFilter; onFilter?: (filter: DashboardFilter) => void;
}) {
  const [own, setOwn] = useState(NO_FILTER);
  const wanted = kept ?? own, setFilter = onFilter ?? setOwn;
  const [today, setToday] = useState(() => schoolDay(Date.now()));
  const allButton = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  // BGR47: a page left open past midnight (or a computer that slept) reads the new day's follow-ups.
  useEffect(() => {
    const read = () => setToday(schoolDay(Date.now()));
    const timer = window.setInterval(read, 60_000);
    document.addEventListener("visibilitychange", read);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", read); };
  }, []);
  const everyone = useMemo(() => dashboardRows(homerooms), [homerooms]);
  const room = homerooms.find(h => h.classId === wanted.classId && h.students.length > 0) || null;
  const rows = useMemo(() => (room ? dashboardRows([room]) : everyone), [room, everyone]);
  const counts = useMemo(() => statusCounts(rows), [rows]);
  const unknown = rows.length - STATUS_ORDER.reduce((n, s) => n + counts[s], 0);
  const holds = useMemo(() => (compiled ? holdsOf(compiled, rows) : []), [compiled, rows]);
  // A choice nobody answers to any more (the last of them was put right) is dropped, never an empty page.
  const picked = useMemo(() => pickedRows(rows, holds, wanted.pick), [rows, holds, wanted.pick]);
  // … and so is a class that is gone or empty, with what was pressed in it: the choice never widens by itself.
  const filter: DashboardFilter = wanted.classId && !room ? NO_FILTER : { classId: room ? room.classId : null, pick: picked.length ? wanted.pick : null };
  const dropped = wanted.classId !== filter.classId || !samePick(wanted.pick, filter.pick);
  useEffect(() => { if (dropped) setFilter({ classId: filter.classId, pick: filter.pick }); });
  const sections = useMemo(() => statusSections(filter.pick ? picked : rows), [filter.pick, picked, rows]);
  // BGR34 (§48): the interventions whose follow-up day has come (the school's day), from the records already read.
  const due = useMemo(() => dueFollowUps(homerooms, today), [homerooms, today]);
  const found = search.trim() ? everyone.filter(r => matchesSearch(r.student.displayName, search)) : null;

  const columns = compiled ? STATUS_ORDER : [];   // no active rules: no status, and never a row of zeros
  const show = (next: DashboardFilter) => {
    setSearch(""); setFilter(next);
    // The students are below what was pressed: the page and the keyboard go there.
    if (next.pick || next.classId) window.requestAnimationFrame(() => { list.current?.scrollIntoView?.({ block: "start" }); list.current?.focus({ preventScroll: true }); });
  };
  const back = (next: DashboardFilter) => { setSearch(""); setFilter(next); allButton.current?.focus(); };
  const cell = (classId: string, p: DashboardFilter["pick"]) => (filter.classId === classId && samePick(filter.pick, p) ? back(NO_FILTER) : show({ classId, pick: p }));
  const pick = (p: DashboardFilter["pick"]) => (samePick(filter.pick, p) ? back({ ...filter, pick: null }) : show({ ...filter, pick: p }));
  const pickName = !filter.pick ? "كل الطلاب"
    : "status" in filter.pick ? (filter.pick.status === "unknown" ? "لم تُحسب حالته" : CERTIFICATE_LABEL[filter.pick.status])
    : (holds.find(h => h.key === (filter.pick as { hold: string }).hold)?.label || "") + (filter.pick.only ? " (لا يعيقهم غيره)" : "");
  const card = (status: NonNullable<DashboardRow["status"]> | "unknown", n: number, label: string, tone: string) => (
    <li key={status} className={tone}>
      <button type="button" disabled={!n} aria-pressed={samePick(filter.pick, { status })} onClick={() => pick({ status })}><strong>{n}</strong><span>{label}</span><span className="eb-muted">{shareText(n, rows.length)}</span></button>
    </li>
  );

  if (!everyone.length) return <p className="eb-muted">لا يوجد طلاب في هذا النطاق بعد.</p>;
  return (
    <div className="eb-bg-dashboard">
      {!compiled && <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد، فلا تُحسب حالة الشهادة.</p>}
      <ul className="eb-bg-counts" aria-label="الطلاب بحسب حالة الشهادة">
        <li><button type="button" ref={allButton} aria-pressed={!filter.pick} onClick={() => back({ ...filter, pick: null })}><strong>{rows.length}</strong><span>كل الطلاب</span></button></li>
        {compiled && STATUS_ORDER.map(status => card(status, counts[status], CERTIFICATE_LABEL[status], "is-" + CERTIFICATE_TONE[status]))}
        {compiled && unknown > 0 && card("unknown", unknown, "لم تُحسب حالته", "")}
      </ul>

      {room && <p className="eb-bg-only">الأعداد لصف <bdi>{room.name}</bdi> وحده. <button type="button" className="eb-bg-link" onClick={() => back({ ...filter, classId: null })}>كل الصفوف</button></p>}

      {homerooms.length > 1 && (
        <div className="eb-bg-scroll" role="region" aria-label="الحالة بحسب الصف" tabIndex={0}>
          <table className="eb-bg-table">
            <caption className="eb-visually-hidden">عدد الطلاب في كل حالة لكل صف تربوي</caption>
            <thead><tr><th scope="col" className="eb-bg-sticky">الصف</th><th scope="col">الطلاب</th>{columns.map(s => <th key={s} scope="col">{CERTIFICATE_LABEL[s]}</th>)}</tr></thead>
            <tbody>
              {homerooms.map(h => {
                const c = statusCounts(dashboardRows([h])), here = filter.classId === h.classId, n = h.students.length;
                return (
                  <tr key={h.classId} className={here ? "is-picked" : undefined}>
                    <th scope="row" className="eb-bg-sticky">{n && compiled ? <button type="button" className="eb-bg-link" aria-pressed={here && !filter.pick} onClick={() => cell(h.classId, null)}><bdi>{h.name}</bdi></button> : <bdi>{h.name}</bdi>}</th>
                    <td>{n}</td>
                    {columns.map(s => <td key={s}>{c[s] ? <button type="button" className="eb-bg-link" aria-label={h.name + "، " + CERTIFICATE_LABEL[s] + ": " + c[s] + " (" + shareText(c[s], n) + ")"} aria-pressed={here && samePick(filter.pick, { status: s })} onClick={() => cell(h.classId, { status: s })}>{c[s]} <span className="eb-muted">({shareText(c[s], n)})</span></button> : 0}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {holds.length > 0 && (
        <section aria-labelledby="eb-bg-holds">
          <h3 id="eb-bg-holds">ما يعيق الاستحقاق</h3>
          <p className="eb-muted">قد يعيق الطالب أكثر من سبب، فلا تُجمع الأعداد. اضغط السبب لترى طلابه.</p>
          <HoldList title="يحتاج قرارًا أو عملًا" holds={holds.filter(h => !h.waiting)} total={rows.length} filter={filter} onPick={pick} />
          <HoldList title="بانتظار إكمال الامتحانات" holds={holds.filter(h => h.waiting)} total={rows.length} filter={filter} onPick={pick} />
        </section>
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

      {due.length > 0 && (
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
      <div ref={list} tabIndex={-1} className="eb-bg-shown">
        <p role="status" className="eb-bg-only">{compiled && !found && (filter.pick || room) && <>المعروض: <strong><bdi>{pickName}</bdi></strong>{room && <> في <bdi>{room.name}</bdi></>} ({picked.length} من {rows.length})</>}</p>
        {compiled && !found && filter.pick && <button type="button" className="eb-button is-small" onClick={() => back({ ...filter, pick: null })}>{room ? "عرض كل طلاب الصف" : "عرض كل الطلاب"}</button>}
      </div>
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

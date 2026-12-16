import { useState } from "react";
import type { Item } from "./types";
import { calendarMonth, monthAt, WEEKDAYS } from "./assignmentsCalendar";
import { lifecycleOf, assignmentsLabel } from "./assignmentsHome";
import { assignmentTypeLabel } from "./assignmentType";
import EmptyState from "../ui/EmptyState";

/**
 * Assignments home P3 — the calendar view: the SAME list (class filter, search and time filter already applied) placed on the
 * month by each assignment's submission deadline, in the teacher's local time. Sunday first. Each assignment is a button that opens
 * it exactly like the row's «فتح» (the same results read); its colour follows the row's lifecycle badge and its text says it, so
 * colour is never the only signal. Assignments with no deadline are listed under the month. Kept mounted (hidden) while an
 * assignment page is open, so focus returns to the button that opened it.
 */
export default function AssignmentCalendar({ items, now, onOpen, busy, hidden }: { items: Item[]; now: number; onOpen: (item: Item, trigger: HTMLElement | null) => void; busy: boolean; hidden?: boolean }) {
  const [offset, setOffset] = useState(0);
  const { year, month } = monthAt(now, offset);
  const m = calendarMonth(items, year, month, now);
  const chip = (x: Item) => {
    const life = lifecycleOf(x, now), time = Number.isFinite(Date.parse(x.dueAt)) ? new Date(x.dueAt).toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit" }) : "";
    return (
      <li key={x.assignmentId}>
        <button type="button" className={"eb-cal-item tone-" + life.tone} onClick={e => onOpen(x, e.currentTarget)} disabled={busy}>
          <span className="eb-cal-item-title">{x.title}</span>
          <span className="eb-cal-item-meta">{assignmentTypeLabel(x.assignmentType) ? assignmentTypeLabel(x.assignmentType) + " · " : ""}{life.badge}{time ? " · " + time : ""}{x.className ? " · " + x.className : ""}</span>
        </button>
      </li>
    );
  };
  return (
    <section className="eb-assign-calendar" aria-labelledby="eb-cal-title" hidden={hidden}>
      <div className="eb-cal-head">
        <h2 id="eb-cal-title" className="eb-cal-title" aria-live="polite">{m.title}</h2>
        <div className="eb-cal-nav" role="group" aria-label="التنقل بين الأشهر">
          <button type="button" className="eb-button is-small" onClick={() => setOffset(o => o - 1)}>الشهر السابق</button>
          <button type="button" className="eb-button is-small" onClick={() => setOffset(0)} disabled={offset === 0}>هذا الشهر</button>
          <button type="button" className="eb-button is-small" onClick={() => setOffset(o => o + 1)}>الشهر التالي</button>
        </div>
      </div>
      {items.length === 0
        ? <EmptyState compact title="لا توجد واجبات في هذا العرض." description="غيّر مرشح الصف أو الوقت أو كلمة البحث." />
        : <>
          <table className="eb-cal-grid">
            <caption className="eb-visually-hidden">مواعيد تسليم الواجبات في {m.title}</caption>
            <thead><tr>{WEEKDAYS.map(d => <th key={d} scope="col">{d}</th>)}</tr></thead>
            <tbody>
              {m.weeks.map(w => (
                <tr key={w[0].key}>
                  {w.map(d => (
                    <td key={d.key} className={"eb-cal-day" + (d.inMonth ? "" : " is-outside") + (d.isToday ? " is-today" : "") + (d.items.length ? " has-items" : "")} aria-current={d.isToday ? "date" : undefined} data-day={d.key}>
                      <span className="eb-cal-daynum">{d.day}{d.isToday && <span className="eb-visually-hidden"> (اليوم)</span>}</span>
                      {d.items.length > 0 && <ul className="eb-cal-items" aria-label={"مواعيد " + d.label}>{d.items.map(chip)}</ul>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {m.elsewhere > 0 && <p className="eb-muted eb-cal-elsewhere">و{assignmentsLabel(m.elsewhere)} موعد تسليمها في أشهر أخرى.</p>}
          {m.undated.length > 0 && <div className="eb-cal-undated">
            <h3>بلا موعد تسليم ({m.undated.length})</h3>
            <ul className="eb-cal-items">{m.undated.map(chip)}</ul>
          </div>}
        </>}
    </section>
  );
}

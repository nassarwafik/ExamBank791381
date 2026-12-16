// Assignments home P3 — the calendar view's model (pure): one month as weeks of days (Sunday first, the school week here), each day
// holding the assignments whose submission deadline falls on it in the teacher's LOCAL time, and the assignments with no deadline.
// No React, no requests: the view is a second way of showing the SAME list the master scope already filtered.
import type { Item } from "./types";

export type CalendarDay = { key: string; day: number; label: string; inMonth: boolean; isToday: boolean; items: Item[] };
export type CalendarMonth = { year: number; month: number; title: string; weeks: CalendarDay[][]; undated: Item[]; elsewhere: number };

/** Sunday … Saturday (the header row). */
export const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const pad = (n: number) => String(n).padStart(2, "0");
/** A local calendar date as "YYYY-MM-DD" (never UTC: an 23:30 deadline stays on its own day). */
export const localDayKey = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

/** The month `offset` months away from the month of `now` (0 = this month). */
export function monthAt(now: number, offset: number): { year: number; month: number } {
  const d = new Date(now), m = d.getMonth() + offset;
  const first = new Date(d.getFullYear(), m, 1);
  return { year: first.getFullYear(), month: first.getMonth() };
}

/**
 * The month grid: whole weeks from the Sunday on or before the 1st to the Saturday on or after the last day; the days of the
 * neighbouring months are present (inMonth=false) so every week has seven cells, and they hold their own assignments too.
 * `elsewhere` counts the dated assignments outside the grid, so the view can say they exist.
 */
export function calendarMonth(items: readonly Item[], year: number, month: number, now: number): CalendarMonth {
  const byDay = new Map<string, Item[]>(), undated: Item[] = [];
  for (const x of items) {
    const t = Date.parse(String(x.dueAt || ""));
    if (!Number.isFinite(t)) { undated.push(x); continue; }
    const k = localDayKey(new Date(t));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(x);
  }
  for (const list of byDay.values()) list.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const first = new Date(year, month, 1), last = new Date(year, month + 1, 0);
  const start = new Date(year, month, 1 - first.getDay()), end = new Date(year, month, last.getDate() + (6 - last.getDay()));
  const today = localDayKey(new Date(now)), weeks: CalendarDay[][] = [], seen = new Set<string>();
  for (let d = new Date(start); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const key = localDayKey(d);
    if (d.getDay() === 0) weeks.push([]);
    weeks[weeks.length - 1].push({ key, day: d.getDate(), label: d.toLocaleDateString("ar", { weekday: "long", day: "numeric", month: "long" }), inMonth: d.getMonth() === month, isToday: key === today, items: byDay.get(key) || [] });
    seen.add(key);
  }
  let elsewhere = 0;
  for (const [k, list] of byDay) if (!seen.has(k)) elsewhere += list.length;
  const title = first.toLocaleString("ar", { month: "long", year: "numeric" });
  return { year, month, title, weeks, undated, elsewhere };
}

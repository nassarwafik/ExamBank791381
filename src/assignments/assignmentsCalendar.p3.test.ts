// Assignments home P3 — the month grid (Sunday first, whole weeks, local days), its placement of deadlines, and the reminder rule.
// A zone that is NOT UTC (UTC+2/+3), so a day keyed in UTC instead of local time fails here even on a UTC machine. Node reads TZ
// when a date is converted, and every date below is built after this line; this file runs in its own worker.
process.env.TZ = "Asia/Jerusalem";
import { describe, it, expect } from "vitest";
import { calendarMonth, monthAt, localDayKey, WEEKDAYS } from "./assignmentsCalendar";
import { canRemind, assignmentsLabel } from "./assignmentsHome";
import type { AssignmentProgress, Item } from "./types";

const NOW = new Date(2026, 9, 14, 10, 0, 0).getTime();          // Wednesday 14 October 2026, 10:00 local
const H = 3600 * 1000, D = 24 * H;
const item = (id: string, over: Partial<Item> = {}): Item => ({ assignmentId: id, classId: "c1", className: "صف", title: id, instructions: "", status: "published", openAt: new Date(NOW - D).toISOString(), dueAt: new Date(NOW + 5 * D).toISOString(), questionCount: 1, totalMarks: 10, maxAttempts: 1, ...over });
const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m, d, h, min).toISOString();

describe("calendarMonth", () => {
  it("whole weeks Sunday → Saturday covering the month; neighbouring days marked outside; today marked", () => {
    const m = calendarMonth([], 2026, 9, NOW);
    expect(WEEKDAYS[0]).toBe("الأحد");
    expect(m.weeks.every(w => w.length === 7)).toBe(true);
    expect(m.weeks[0][0].key).toBe("2026-09-27");                 // 1 Oct 2026 is a Thursday → the grid starts Sunday 27 Sep
    expect(m.weeks[0][4]).toMatchObject({ key: "2026-10-01", day: 1, inMonth: true });
    expect(m.weeks.at(-1)!.at(-1)!.key).toBe("2026-10-31");       // 31 Oct 2026 is a Saturday
    expect(m.weeks.flat().filter(d => d.isToday).map(d => d.key)).toEqual(["2026-10-14"]);
    expect(m.weeks.flat().filter(d => !d.inMonth).map(d => d.key)).toEqual(["2026-09-27", "2026-09-28", "2026-09-29", "2026-09-30"]);
  });
  it("a deadline falls on its LOCAL day (late evening and just after midnight), sorted by time; undated and elsewhere counted", () => {
    const items = [item("late", { dueAt: local(2026, 9, 20, 23, 30) }), item("early", { dueAt: local(2026, 9, 20, 8) }), item("next", { dueAt: local(2026, 9, 21, 0, 15) }),
      item("none", { dueAt: "" }), item("bad", { dueAt: "x" }), item("far", { dueAt: local(2027, 0, 5) }), item("edge", { dueAt: local(2026, 8, 28) })];
    const m = calendarMonth(items, 2026, 9, NOW), day = (k: string) => m.weeks.flat().find(d => d.key === k)!;
    expect(day("2026-10-20").items.map(x => x.assignmentId)).toEqual(["early", "late"]);
    expect(day("2026-10-21").items.map(x => x.assignmentId)).toEqual(["next"]);
    expect(day("2026-09-28").items.map(x => x.assignmentId)).toEqual(["edge"]);   // a neighbouring day in the grid shows its own
    expect(m.undated.map(x => x.assignmentId)).toEqual(["none", "bad"]);
    expect(m.elsewhere).toBe(1);
    expect(m.weeks.flat().reduce((n, d) => n + d.items.length, 0) + m.undated.length + m.elsewhere).toBe(items.length);
  });
  it("monthAt crosses years both ways; localDayKey is local, zero-padded", () => {
    expect(monthAt(NOW, 0)).toEqual({ year: 2026, month: 9 });
    expect(monthAt(NOW, 3)).toEqual({ year: 2027, month: 0 });
    expect(monthAt(NOW, -10)).toEqual({ year: 2025, month: 11 });
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("canRemind", () => {
  const p = (id: string, notSubmitted: number): AssignmentProgress => ({ assignmentId: id, classId: "c1", expected: 3, submitted: 3 - notSubmitted, notSubmitted, pendingReview: 0, graded: 0, active: 0, average: null, lastSubmittedAt: "" });
  it("published and still accepting submissions; not when everyone submitted; unknown progress does not hide it", () => {
    expect(canRemind(item("a"), null, NOW)).toBe(true);
    expect(canRemind(item("a", { dueAt: new Date(NOW + 5 * H).toISOString() }), null, NOW)).toBe(true);
    expect(canRemind(item("a", { dueAt: new Date(NOW - 2 * H).toISOString(), latePolicy: { windowHours: 24, deductionPercent: 10 } } as Partial<Item>), null, NOW)).toBe(true);
    expect(canRemind(item("a", { dueAt: new Date(NOW - 3 * D).toISOString() }), null, NOW)).toBe(false);
    expect(canRemind(item("a", { openAt: new Date(NOW + H).toISOString() }), null, NOW)).toBe(false);
    expect(canRemind(item("a", { status: "draft" }), null, NOW)).toBe(false);
    expect(canRemind(item("a", { status: "archived" }), null, NOW)).toBe(false);
    expect(canRemind(item("a"), new Map([["a", p("a", 0)]]), NOW)).toBe(false);
    expect(canRemind(item("a"), new Map([["a", p("a", 1)]]), NOW)).toBe(true);
  });
  it("counted «واجب»", () => {
    expect([1, 2, 3, 11].map(assignmentsLabel)).toEqual(["واجب واحد", "واجبان", "3 واجبات", "11 واجبًا"]);
  });
});

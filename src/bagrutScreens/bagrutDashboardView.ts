// BGR47 — «بجروتي+»: what the dashboard says beyond the counts (design record §61): a share beside a count, what holds the certificate
// back, and which students a pressed number shows. Pure. Every reason is the engine's own (certificate.reasons); this file only groups
// them, counts each student once under a reason, and tells what waits for an exam from what somebody has to do.
import { holdKey, holdReasons, type CertificateStatus, type CompiledRules } from "../bagrut/engine";
import type { BagrutStudent } from "./bagrutApi";
import { holdText } from "./bagrutText";
import type { DashboardRow } from "./bagrutView";

/** «25%» of a group, whole numbers. Never «0%» for somebody nor «100%» while one is left out; "" for an empty group. */
export function shareText(count: number, total: number): string {
  if (total <= 0) return "";
  const percent = Math.round((count / total) * 100);
  if (count > 0 && percent === 0) return "أقل من 1%";
  return (count < total && percent === 100 ? 99 : percent) + "%";
}

export type Hold = {
  key: string; label: string;
  /** Closes by itself when the exams are taken and passed; the others wait for somebody's decision or work. */
  waiting: boolean;
  /** The students it holds back, and those of them nothing else holds back. */
  students: string[]; only: string[];
};
type Held = { key: string; label: string; waiting: boolean };

/** What holds ONE student back (BGR53: worked out by the engine, src/bagrut/engine/holds.ts), in words. */
export function studentHolds(c: CompiledRules, student: BagrutStudent): Held[] {
  const standings = new Map(Object.entries(student.results?.subjects || {}).map(([id, s]) => [id, s.standing]));
  return holdReasons(c, { plan: student.record.plan, reasons: student.results?.certificate.reasons || [], standings }).map(h => ({ key: holdKey(h), label: holdText(h), waiting: h.waiting }));
}
/** Without a track the requirements were not checked at all: nobody can say that nothing else holds the student back. */
const checked = (row: DashboardRow): boolean => !(row.student.results?.certificate.reasons || []).some(r => r.kind === "trackNotChosen" || r.kind === "trackUnknown");

/** What holds back the students of these rows, the most students first; as many, in the engine's order (the track before the units it lacks). */
export function holdsOf(c: CompiledRules, rows: readonly DashboardRow[]): Hold[] {
  const out = new Map<string, Hold>();
  for (const row of rows) {
    const mine = studentHolds(c, row.student);
    for (const h of mine) {
      const hold = out.get(h.key) || { key: h.key, label: h.label, waiting: h.waiting, students: [], only: [] };
      if (!hold.students.includes(row.student.userId)) hold.students.push(row.student.userId);
      if (mine.length === 1 && checked(row) && !hold.only.includes(row.student.userId)) hold.only.push(row.student.userId);
      out.set(h.key, hold);
    }
  }
  return [...out.values()].sort((a, b) => b.students.length - a.students.length);
}

/** What the teacher pressed: a class, and within it one status or one hold (`only`: nothing else holds the student back). */
export type DashboardFilter = { classId: string | null; pick: { status: CertificateStatus | "unknown" } | { hold: string; only: boolean } | null };
export const NO_FILTER: DashboardFilter = { classId: null, pick: null };
export const samePick = (a: DashboardFilter["pick"], b: DashboardFilter["pick"]): boolean => JSON.stringify(a) === JSON.stringify(b);
export function pickedRows(rows: readonly DashboardRow[], holds: readonly Hold[], pick: DashboardFilter["pick"]): DashboardRow[] {
  if (!pick) return [...rows];
  if ("status" in pick) return rows.filter(r => (r.status ?? "unknown") === pick.status);
  const hold = holds.find(h => h.key === pick.hold), ids = new Set(hold ? (pick.only ? hold.only : hold.students) : []);
  return rows.filter(r => ids.has(r.student.userId));
}

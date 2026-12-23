// BGR47 — «بجروتي+»: what the dashboard says beyond the counts (design record §61): a share beside a count, what holds the certificate
// back, and which students a pressed number shows. Pure. Every reason is the engine's own (certificate.reasons); this file only groups
// them, counts each student once under a reason, and tells what waits for an exam from what somebody has to do.
import type { CertificateStatus, CompiledRules } from "../bagrut/engine";
import type { BagrutStudent } from "./bagrutApi";
import { labelOf, slotName, subjectName } from "./bagrutText";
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
type Held = { key: string; label: string; waiting?: boolean };

/**
 * The units (and the 5-unit subjects) the student's OTHER holds would bring once settled, beyond what he has: per requirement or subject
 * as the engine counts them, each group once, at its best level. Infinity when the rules or the plan do not say how many.
 */
function settled(c: CompiledRules, student: BagrutStudent, openOnly: boolean): { units: number; fives: number } {
  const { plan } = student.record, standings = student.results?.subjects || {};
  const slots = (plan.trackId === null ? null : c.track.get(plan.trackId))?.slots || [];
  const groupOf = (id: string) => { const slot = slots.find(s => s.anyOf.includes(id)); return slot ? "slot:" + slot.slotId : "subject:" + id; };
  const unitsOf = (id: string) => c.subject.get(id)?.units ?? 0;
  const gain = new Map<string, number>();
  const has = (group: string) => Math.max(0, ...plan.subjects.filter(id => groupOf(id) === group && standings[id]?.standing === "passed").map(unitsOf));
  const add = (id: string) => gain.set(groupOf(id), Math.max(gain.get(groupOf(id)) || 0, unitsOf(id)));
  // One subject settles a requirement: of those that can, the one that adds the most (a subject may stand in two requirements, and counts once).
  const one = (ids: readonly string[]) => {
    const more = (id: string) => unitsOf(id) - Math.max(gain.get(groupOf(id)) || 0, has(groupOf(id)));
    if (ids.length) add(ids.reduce((a, b) => (more(b) > more(a) ? b : a)));
  };
  const reasons = student.results?.certificate.reasons || [];
  let unknown = false;
  for (const r of reasons) {
    if (r.kind === "slotOpen") for (const id of [r.subjectId, ...plan.subjects.filter(x => slots.find(s => s.slotId === r.slotId)?.anyOf.includes(x) && standings[x]?.standing === "open")]) add(id);
    if (openOnly) continue;
    if (r.kind === "trackNotChosen" || r.kind === "trackUnknown" || r.kind === "subjectUnknown" || r.kind === "unitsUnknown") unknown = true;
    if (r.kind === "subjectNeedsDecision" || r.kind === "subjectInvalid") add(r.subjectId);
  }
  if (!openOnly) for (const r of reasons) {
    if (r.kind === "slotNotChosen") one(slots.find(s => s.slotId === r.slotId)?.anyOf || []);
    if (r.kind === "slotUnreachable") one(r.subjectIds);
  }
  if (unknown) return { units: Infinity, fives: Infinity };
  let units = 0, fives = 0;
  for (const [group, best] of gain) {
    units += Math.max(0, best - has(group));
    if (best >= 5 && has(group) < 5) fives++;
  }
  return { units, fives };
}

/**
 * What holds ONE student back, from the engine's reasons. A shortage of units is most often another hold seen from its other side (no
 * major in the plan is also 5 units and a 5-unit subject short): it is said only when settling all the others would still leave it.
 * A requirement is known by its name, so the same one in two tracks is one line and two that share an id are never one.
 */
export function studentHolds(c: CompiledRules, student: BagrutStudent): Held[] {
  const reasons = student.results?.certificate.reasons || [], track = student.record.plan.trackId;
  const all = settled(c, student, false), open = settled(c, student, true);
  const named = (kind: string, label: string, waiting?: boolean): Held[] => [{ key: kind + ":" + label, label, waiting }];
  // `later`: the subjects still open outside the track's requirements are enough; otherwise nothing he has can bring it.
  const short = (r: { earned: number; reachable: number; min: number }, brings: number, opens: number, plan: string, later: string): Held[] =>
    r.earned + brings >= r.min ? [] : r.reachable + brings - opens < r.min ? named("plan", plan) : named("open", later, true);
  const out = reasons.flatMap((r): Held[] => {
    switch (r.kind) {
      case "trackNotChosen": return named(r.kind, "لم يُحدَّد المسار");
      case "trackUnknown": return named(r.kind, "المسار غير موجود في قواعد الطبقة");
      case "subjectUnknown": return named(r.kind, "مادة في الخطة غير موجودة في قواعد الطبقة");
      case "subjectNeedsDecision": return named(r.kind, "«" + subjectName(c, r.subjectId) + "»: إعفاء يحتاج قرار المركّز");
      case "subjectInvalid": return named(r.kind, "«" + subjectName(c, r.subjectId) + "»: سجل غير مقروء");
      case "unitsUnknown": return named(r.kind, "«" + subjectName(c, r.subjectId) + "»: عدد وحداتها غير محدَّد في القواعد");
      case "slotNotChosen": return named(r.kind, "«" + slotName(c, r.slotId, track) + "»: لا مادة في الخطة لهذا المطلب");
      case "slotOpen": return named(r.kind, "«" + slotName(c, r.slotId, track) + "»: لم تكتمل", true);
      case "slotUnreachable": return named(r.kind, "«" + slotName(c, r.slotId, track) + "»: لا يُبلَغ النجاح بالعلامات المسجَّلة");
      case "unitsShort": return short(r, all.units, open.units, "الوحدات الممكن بلوغها أقل من المطلوب", "وحدات من مواد لم تكتمل");
      case "fiveUnitShort": return short(r, all.fives, open.fives, "مواد 5 وحدات الممكن بلوغها أقل من المطلوب", "مادة 5 وحدات لم تكتمل");
      case "schoolItemMissing": return named(r.kind, "تقييم مدرسي لم يُنجَز: «" + labelOf(c.rules.eligibility.schoolItems.find(i => i.itemId === r.itemId)?.labels, r.itemId) + "»");
    }
  });
  return out.filter((h, i) => out.findIndex(x => x.key === h.key) === i);
}
/** Without a track the requirements were not checked at all: nobody can say that nothing else holds the student back. */
const checked = (row: DashboardRow): boolean => !(row.student.results?.certificate.reasons || []).some(r => r.kind === "trackNotChosen" || r.kind === "trackUnknown");

/** What holds back the students of these rows, the most students first; as many, in the engine's order (the track before the units it lacks). */
export function holdsOf(c: CompiledRules, rows: readonly DashboardRow[]): Hold[] {
  const out = new Map<string, Hold>();
  for (const row of rows) {
    const mine = studentHolds(c, row.student);
    for (const h of mine) {
      const hold = out.get(h.key) || { key: h.key, label: h.label, waiting: Boolean(h.waiting), students: [], only: [] };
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

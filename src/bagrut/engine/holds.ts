// BGR53 — «بجروتي+»: what holds a certificate back, from the engine's own reasons (docs/enterprise-bagrut-bgr-plan.md §61, §67). Moved here
// from the coordinator's dashboard (BGR47), so the principal's counts — made by the API — and the dashboard say the same thing by the SAME
// code. Pure: identifiers and the rule set's names; the wording is the screen's.

import type { CertificateReason, StudentPlan, SubjectStanding } from "./certificate";
import type { CompiledRules, Labels } from "./rules";

export type HeldStudent = Readonly<{ plan: StudentPlan; reasons: readonly CertificateReason[]; standings: ReadonlyMap<string, SubjectStanding> }>;
/** The engine's kinds, but for a shortage: «plan…» nothing the student has can bring it, «open…» the subjects still open are enough. */
export type HoldKind = Exclude<CertificateReason["kind"], "unitsShort" | "fiveUnitShort"> | "planUnits" | "planFives" | "openUnits" | "openFives";
/** `labels`: the subject, the requirement or the school item. `waiting`: closes by itself when the exams are taken and passed. */
export type HoldReason = Readonly<{ kind: HoldKind; labels: Labels | null; waiting: boolean }>;

const nameOf = (labels: Labels | null): string => (labels ? labels.ar || labels.he : "");
/** A requirement is known by its NAME: the same one in two tracks is one line, and two that share an id are never one. */
export const holdKey = (h: HoldReason): string => h.kind + ":" + nameOf(h.labels);

/** The name of a requirement: the student's own track first (another track may give the same id another name). */
function slotLabels(c: CompiledRules, slotId: string, trackId: string | null): Labels {
  for (const t of [...c.rules.tracks].sort((a, b) => Number(b.trackId === trackId) - Number(a.trackId === trackId))) for (const s of t.slots) if (s.slotId === slotId) return s.labels;
  return { he: slotId };
}

/**
 * The units (and the 5-unit subjects) the student's OTHER holds would bring once settled, beyond what he has: per requirement or subject
 * as the engine counts them, each group once, at its best level. Infinity when the rules or the plan do not say how many.
 */
function settled(c: CompiledRules, student: HeldStudent, openOnly: boolean): { units: number; fives: number } {
  const { plan, standings, reasons } = student;
  const slots = (plan.trackId === null ? null : c.track.get(plan.trackId))?.slots || [];
  const groupOf = (id: string) => { const slot = slots.find(s => s.anyOf.includes(id)); return slot ? "slot:" + slot.slotId : "subject:" + id; };
  const unitsOf = (id: string) => c.subject.get(id)?.units ?? 0;
  const gain = new Map<string, number>();
  const has = (group: string) => Math.max(0, ...plan.subjects.filter(id => groupOf(id) === group && standings.get(id) === "passed").map(unitsOf));
  const add = (id: string) => gain.set(groupOf(id), Math.max(gain.get(groupOf(id)) || 0, unitsOf(id)));
  // One subject settles a requirement: of those that can, the one that adds the most (a subject may stand in two requirements, and counts once).
  const one = (ids: readonly string[]) => {
    const more = (id: string) => unitsOf(id) - Math.max(gain.get(groupOf(id)) || 0, has(groupOf(id)));
    if (ids.length) add(ids.reduce((a, b) => (more(b) > more(a) ? b : a)));
  };
  let unknown = false;
  for (const r of reasons) {
    if (r.kind === "slotOpen") for (const id of [r.subjectId, ...plan.subjects.filter(x => slots.find(s => s.slotId === r.slotId)?.anyOf.includes(x) && standings.get(x) === "open")]) add(id);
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
 * What holds ONE student back. A shortage of units is most often another hold seen from its other side (no major in the plan is also 5
 * units and a 5-unit subject short): it is said only when settling all the others would still leave it.
 */
export function holdReasons(c: CompiledRules, student: HeldStudent): HoldReason[] {
  const track = student.plan.trackId, all = settled(c, student, false), open = settled(c, student, true);
  const hold = (kind: HoldKind, labels: Labels | null = null, waiting = false): HoldReason[] => [{ kind, labels, waiting }];
  const subject = (id: string): Labels => c.subject.get(id)?.labels || { he: id };
  // `later`: the subjects still open outside the track's requirements are enough; otherwise nothing he has can bring it.
  const short = (r: { earned: number; reachable: number; min: number }, brings: number, opens: number, plan: HoldKind, later: HoldKind): HoldReason[] =>
    r.earned + brings >= r.min ? [] : r.reachable + brings - opens < r.min ? hold(plan) : hold(later, null, true);
  const out = student.reasons.flatMap((r): HoldReason[] => {
    switch (r.kind) {
      case "trackNotChosen": case "trackUnknown": case "subjectUnknown": return hold(r.kind);
      case "subjectNeedsDecision": case "subjectInvalid": case "unitsUnknown": return hold(r.kind, subject(r.subjectId));
      case "slotNotChosen": case "slotUnreachable": return hold(r.kind, slotLabels(c, r.slotId, track));
      case "slotOpen": return hold(r.kind, slotLabels(c, r.slotId, track), true);
      case "unitsShort": return short(r, all.units, open.units, "planUnits", "openUnits");
      case "fiveUnitShort": return short(r, all.fives, open.fives, "planFives", "openFives");
      case "schoolItemMissing": return hold(r.kind, c.rules.eligibility.schoolItems.find(i => i.itemId === r.itemId)?.labels || { he: r.itemId });
    }
  });
  return out.filter((h, i) => out.findIndex(x => holdKey(x) === holdKey(h)) === i);
}

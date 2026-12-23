// BGR34 — «بجروتي+»: interventions (design record §48). The school's day on this device (the same clock as the server's: Asia/Jerusalem,
// lib/bagrut/clock.js), and the follow-ups that are due — read from the records the page already has. Presentation only: the server
// validates every intervention, and none of it reaches the student.
import type { BagrutHomeroom, BagrutIntervention } from "./bagrutApi";

export const INTERVENTION_TYPES = ["meeting", "parents", "tutoring", "counselor", "plan"] as const;

/** The school's calendar day of an instant: "YYYY-MM-DD" (never the UTC day). */
export function schoolDay(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find(p => p.type === t)?.value || "";
  return get("year") + "-" + get("month") + "-" + get("day");
}

export const interventionsOf = (record: { interventions?: BagrutIntervention[] }): BagrutIntervention[] => (Array.isArray(record.interventions) ? record.interventions : []);

export type DueFollowUp = { studentId: string; displayName: string; intervention: BagrutIntervention };
/** Open interventions whose follow-up day has come (today or before), oldest first. */
export function dueFollowUps(homerooms: BagrutHomeroom[], today: string): DueFollowUp[] {
  const out: DueFollowUp[] = [];
  for (const room of homerooms) for (const s of room.students) for (const iv of interventionsOf(s.record)) {
    if (iv.status === "open" && iv.followUp && iv.followUp <= today && !out.some(d => d.studentId === s.userId && d.intervention.interventionId === iv.interventionId)) out.push({ studentId: s.userId, displayName: s.displayName, intervention: iv });
  }
  return out.sort((a, b) => (a.intervention.followUp || "").localeCompare(b.intervention.followUp || "") || a.displayName.localeCompare(b.displayName));
}

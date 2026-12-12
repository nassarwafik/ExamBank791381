// BGR33 — «بجروتي+»: «جديد منذ زيارتك» (design record §47). What changed in a scope since this device last showed it — computed from
// the roster the page ALREADY reads (each student's record revision): no request, no server change, nothing sent. The device keeps, per
// scope, the revision it last saw of each student (internal ids and numbers only: no name, no grade), through the module of the device's
// preferences (src/ui/devicePrefs.ts): read and written there, validated on read, a failure ignored. Presentation only — no
// permission depends on it, and the change log itself (BGR22) stays the server's.
import { readDevicePref, writeDevicePref } from "../ui/devicePrefs";
import type { BagrutHomeroom, BagrutScopeRef } from "./bagrutApi";

/** The most students one scope is remembered for (a layer is a few hundred); a larger stored map is not trusted. */
export const MAX_SEEN = 2000;
export type Seen = Record<string, number>;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export const seenKey = (ref: BagrutScopeRef): string => "bagrutSeen:" + ref.cohortId + "|" + (ref.scope === "layer" ? "layer" : "class:" + (ref.classId || ""));

/** A stored map: student id → revision. Anything else (a list, a bad id, a negative or fractional number, too many entries) → null. */
export function parseSeen(v: unknown): Seen | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > MAX_SEEN) return null;
  for (const [id, rev] of entries) if (!ID.test(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 0) return null;
  return Object.fromEntries(entries) as Seen;
}

/** Each student's revision in a roster. */
export const revsOf = (homerooms: BagrutHomeroom[]): Seen =>
  Object.fromEntries(homerooms.flatMap(h => h.students.map(s => [s.userId, s.record.rev] as const)));

/** The students whose record moved since `before` (a student new to the scope counts once it has a change). */
export const changedSince = (before: Seen, now: Seen): string[] => Object.keys(now).filter(id => now[id] > (before[id] ?? 0)).sort();

export const readSeen = (ref: BagrutScopeRef): Seen | null => readDevicePref(seenKey(ref), parseSeen);
export function writeSeen(ref: BagrutScopeRef, revs: Seen): void {
  if (Object.keys(revs).length <= MAX_SEEN) writeDevicePref(seenKey(ref), revs);
}

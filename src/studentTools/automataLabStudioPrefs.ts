import { useCallback, useSyncExternalStore } from "react";

// AUTO-S1 (docs/enterprise-automata-lab-a4.md §27) — the PRESENTATION choices of «مختبر الآلات»'s studio layout (a desktop, in full
// screen): which side panel is open, where the divider between the panel and the drawing stands, the drawing's size and whether its
// how-to line shows (AUTO-S4). Device-level only, the discipline
// of the C# studio's preferences (csharpStudioPrefs.ts): ONE fixed localStorage key, literal JSON, no machine, no word, no identity,
// never sent anywhere, every field re-validated on read (fail closed to the default), a storage failure keeps the choice in memory for
// this page. They never touch the machine, a run or an answer.

export type LabPanel = "build" | "checks" | "batch" | "language" | "algos" | "words";
export const LAB_PANELS: readonly LabPanel[] = Object.freeze(["build", "checks", "batch", "language", "algos", "words"]);
export type LabStudioPrefs = { panel: LabPanel; /** The side panel's share of the width, in percent. */ split: number;
  /** AUTO-S4 (§29) — the drawing's size, in percent of its natural size; whether the how-to-draw line shows. */
  zoom: number; hint: boolean };
export const LAB_SPLIT_MIN = 24;
export const LAB_SPLIT_MAX = 60;
export const LAB_ZOOM_MIN = 50;
export const LAB_ZOOM_MAX = 250;
export const LAB_ZOOM_STEP = 25;
export const DEFAULT_LAB_STUDIO_PREFS: Readonly<LabStudioPrefs> = Object.freeze({ panel: "build", split: 38, zoom: 100, hint: true });
export const LAB_STUDIO_PREFS_KEY = "smartassessAutomataLabStudio";

export const clampLabSplit = (n: number) => Math.round(Math.min(LAB_SPLIT_MAX, Math.max(LAB_SPLIT_MIN, n)));
export const clampLabZoom = (n: number) => Math.round(Math.min(LAB_ZOOM_MAX, Math.max(LAB_ZOOM_MIN, n)));
/** The size at which a drawing of `natural` (its own pixels) fits a sheet of `room`, whole percents, inside the limits; 100 when either is unknown. */
export function fitLabZoom(natural: { w: number; h: number }, room: { w: number; h: number }): number {
  if (!(natural.w > 0 && natural.h > 0 && room.w > 0 && room.h > 0)) return 100;
  return clampLabZoom(Math.floor(Math.min(room.w / natural.w, room.h / natural.h) * 100));
}

/** A complete, valid preference object from anything (storage, a patch, junk): unknown fields dropped, bad values defaulted. */
export function normalizeLabStudioPrefs(raw: unknown): LabStudioPrefs {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const d = DEFAULT_LAB_STUDIO_PREFS;
  return {
    panel: LAB_PANELS.includes(o.panel as LabPanel) ? o.panel as LabPanel : d.panel,
    split: typeof o.split === "number" && Number.isFinite(o.split) && o.split >= LAB_SPLIT_MIN && o.split <= LAB_SPLIT_MAX ? Math.round(o.split) : d.split,
    zoom: typeof o.zoom === "number" && Number.isFinite(o.zoom) && o.zoom >= LAB_ZOOM_MIN && o.zoom <= LAB_ZOOM_MAX ? Math.round(o.zoom) : d.zoom,
    hint: typeof o.hint === "boolean" ? o.hint : d.hint,
  };
}

const listeners = new Set<() => void>();
let memory: LabStudioPrefs | null = null;
let snapshot: LabStudioPrefs = { ...DEFAULT_LAB_STUDIO_PREFS };
let loaded = false;
function readStored(): LabStudioPrefs | null {
  try {
    const raw = localStorage.getItem(LAB_STUDIO_PREFS_KEY);
    return raw === null ? null : normalizeLabStudioPrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}
function refresh(): void {
  const next = readStored() ?? memory ?? DEFAULT_LAB_STUDIO_PREFS;
  if (next.panel !== snapshot.panel || next.split !== snapshot.split || next.zoom !== snapshot.zoom || next.hint !== snapshot.hint) snapshot = { ...next };
  loaded = true;
}
export function getLabStudioPrefs(): LabStudioPrefs {
  if (!loaded) refresh();
  return snapshot;
}
export function setLabStudioPrefs(patch: Partial<LabStudioPrefs>): void {
  const next = normalizeLabStudioPrefs({ ...getLabStudioPrefs(), ...patch });
  memory = next;
  try { localStorage.setItem(LAB_STUDIO_PREFS_KEY, JSON.stringify(next)); } catch { /* privacy mode / quota: memory keeps it for this page */ }
  refresh();
  listeners.forEach(l => l());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
/** The studio's preferences and their setter, for a component. */
export function useLabStudioPrefs(): [LabStudioPrefs, (patch: Partial<LabStudioPrefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, getLabStudioPrefs, getLabStudioPrefs);
  return [prefs, useCallback((patch: Partial<LabStudioPrefs>) => setLabStudioPrefs(patch), [])];
}
/** Tests only: forget the in-memory state and the stored value. */
export function resetLabStudioPrefsForTests(): void {
  memory = null; loaded = false; snapshot = { ...DEFAULT_LAB_STUDIO_PREFS };
  try { localStorage.removeItem(LAB_STUDIO_PREFS_KEY); } catch { /* no storage */ }
}

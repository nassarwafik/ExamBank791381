import { useCallback, useSyncExternalStore } from "react";

// AUTO-S1 (docs/enterprise-automata-lab-a4.md §27) — the PRESENTATION choices of «مختبر الآلات»'s studio layout (a desktop, in full
// screen): which side panel is open and where the divider between the panel and the drawing stands. Device-level only, the discipline
// of the C# studio's preferences (csharpStudioPrefs.ts): ONE fixed localStorage key, literal JSON, no machine, no word, no identity,
// never sent anywhere, every field re-validated on read (fail closed to the default), a storage failure keeps the choice in memory for
// this page. They never touch the machine, a run or an answer.

export type LabPanel = "build" | "checks" | "batch" | "language" | "algos" | "words";
export const LAB_PANELS: readonly LabPanel[] = Object.freeze(["build", "checks", "batch", "language", "algos", "words"]);
export type LabStudioPrefs = { panel: LabPanel; /** The side panel's share of the width, in percent. */ split: number };
export const LAB_SPLIT_MIN = 24;
export const LAB_SPLIT_MAX = 60;
export const DEFAULT_LAB_STUDIO_PREFS: Readonly<LabStudioPrefs> = Object.freeze({ panel: "build", split: 38 });
export const LAB_STUDIO_PREFS_KEY = "smartassessAutomataLabStudio";

export const clampLabSplit = (n: number) => Math.round(Math.min(LAB_SPLIT_MAX, Math.max(LAB_SPLIT_MIN, n)));

/** A complete, valid preference object from anything (storage, a patch, junk): unknown fields dropped, bad values defaulted. */
export function normalizeLabStudioPrefs(raw: unknown): LabStudioPrefs {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const d = DEFAULT_LAB_STUDIO_PREFS;
  return {
    panel: LAB_PANELS.includes(o.panel as LabPanel) ? o.panel as LabPanel : d.panel,
    split: typeof o.split === "number" && Number.isFinite(o.split) && o.split >= LAB_SPLIT_MIN && o.split <= LAB_SPLIT_MAX ? Math.round(o.split) : d.split,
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
  if (next.panel !== snapshot.panel || next.split !== snapshot.split) snapshot = { ...next };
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

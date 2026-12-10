import { useCallback, useSyncExternalStore } from "react";

// CE9 (docs/enterprise-csharp-editor-review-ce.md §19; owner request 2026-12-09) — the PRESENTATION choices of the C# editor's studio
// layout (the offline lab page, and the course book's editor in full screen where running is allowed): the code's font size and font,
// the light / dark ground, which side panel is open and where the divider between the program and the panel stands. Device-level only,
// exactly the discipline of the coding workspace's preferences (workspace/editorPreferences.ts): ONE fixed localStorage key, literal
// JSON, no program text, no identity, never sent anywhere, every field re-validated on read (fail closed to the default), a storage
// failure keeps the choice in memory for this page. They never touch the program, its input or a run.

export const STUDIO_FONT_SIZE_MIN = 10;
export const STUDIO_FONT_SIZE_MAX = 32;
/** The fonts offered: fixed ids mapped to system font stacks (no font is downloaded; a missing one falls back to the next). */
export const STUDIO_FONTS: readonly { id: string; label: string; stack: string }[] = Object.freeze([
  { id: "default", label: "الافتراضي", stack: "ui-monospace, SFMono-Regular, Menlo, Consolas, \"Liberation Mono\", monospace" },
  { id: "consolas", label: "Consolas", stack: "Consolas, \"Liberation Mono\", \"Courier New\", monospace" },
  { id: "cascadia", label: "Cascadia Code", stack: "\"Cascadia Code\", \"Cascadia Mono\", Consolas, monospace" },
  { id: "courier", label: "Courier New", stack: "\"Courier New\", Courier, monospace" },
  { id: "lucida", label: "Lucida Console", stack: "\"Lucida Console\", Monaco, monospace" },
  { id: "menlo", label: "Menlo", stack: "Menlo, Monaco, Consolas, monospace" },
]);
export type StudioTheme = "dark" | "light";
export type StudioPanel = "output" | "visual" | "files" | "search";   // CE12: «بحث»
export type StudioPrefs = { fontSize: number; font: string; theme: StudioTheme; panel: StudioPanel; split: number;
  /** CE11c (§21) — the view: long lines wrapped, the minimap, spaces and tabs shown. */
  wordWrap: boolean; minimap: boolean; whitespace: boolean;
  /** L1 (docs/enterprise-csharp-lab-live-plan.md §2) — the compile errors marked while writing (on by default; where the lab can check). */
  liveErrors: boolean;
  /** L3 (docs/enterprise-csharp-lab-live-plan.md §4): «تشغيل» opens the interactive console where this device runs the program. */
  console: boolean;
  /** L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decision 2026-12-10: off at first) — the names after «.» and on Ctrl+Space. */
  completion: boolean };
/** The divider: the program's share of the width, in percent. */
export const STUDIO_SPLIT_MIN = 30;
export const STUDIO_SPLIT_MAX = 75;
export const DEFAULT_STUDIO_PREFS: Readonly<StudioPrefs> = Object.freeze({ fontSize: 16, font: "default", theme: "dark", panel: "output", split: 55, wordWrap: false, minimap: false, whitespace: false, liveErrors: true, console: true, completion: false });
export const STUDIO_PREFS_KEY = "smartassessCSharpStudio";

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const inRange = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
export const clampSplit = (n: number) => Math.round(Math.min(STUDIO_SPLIT_MAX, Math.max(STUDIO_SPLIT_MIN, n)));
export const fontStack = (id: string) => (STUDIO_FONTS.find(f => f.id === id) ?? STUDIO_FONTS[0]).stack;

/** A complete, valid preference object from anything (storage, a patch, junk): unknown fields dropped, bad values defaulted. */
export function normalizeStudioPrefs(raw: unknown): StudioPrefs {
  const o = isObj(raw) ? raw : {};
  const d = DEFAULT_STUDIO_PREFS;
  return {
    fontSize: inRange(o.fontSize, STUDIO_FONT_SIZE_MIN, STUDIO_FONT_SIZE_MAX) && Number.isInteger(o.fontSize) ? o.fontSize : d.fontSize,
    font: typeof o.font === "string" && STUDIO_FONTS.some(f => f.id === o.font) ? o.font : d.font,
    theme: o.theme === "light" || o.theme === "dark" ? o.theme : d.theme,
    panel: o.panel === "output" || o.panel === "visual" || o.panel === "files" || o.panel === "search" ? o.panel : d.panel,
    split: inRange(o.split, STUDIO_SPLIT_MIN, STUDIO_SPLIT_MAX) ? Math.round(o.split) : d.split,
    wordWrap: typeof o.wordWrap === "boolean" ? o.wordWrap : d.wordWrap,
    minimap: typeof o.minimap === "boolean" ? o.minimap : d.minimap,
    whitespace: typeof o.whitespace === "boolean" ? o.whitespace : d.whitespace,
    liveErrors: typeof o.liveErrors === "boolean" ? o.liveErrors : d.liveErrors,
    console: typeof o.console === "boolean" ? o.console : d.console,
    completion: typeof o.completion === "boolean" ? o.completion : d.completion,
  };
}
const same = (a: StudioPrefs, b: StudioPrefs) => a.fontSize === b.fontSize && a.font === b.font && a.theme === b.theme && a.panel === b.panel && a.split === b.split
  && a.wordWrap === b.wordWrap && a.minimap === b.minimap && a.whitespace === b.whitespace && a.liveErrors === b.liveErrors && a.console === b.console && a.completion === b.completion;

const listeners = new Set<() => void>();
let memory: StudioPrefs | null = null;
let snapshot: StudioPrefs = { ...DEFAULT_STUDIO_PREFS };
let loaded = false;
function readStored(): StudioPrefs | null {
  try {
    const raw = localStorage.getItem(STUDIO_PREFS_KEY);
    return raw === null ? null : normalizeStudioPrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}
function refresh(): void {
  const next = readStored() ?? memory ?? DEFAULT_STUDIO_PREFS;
  if (!same(next, snapshot)) snapshot = { ...next };
  loaded = true;
}
export function getStudioPrefs(): StudioPrefs {
  if (!loaded) refresh();
  return snapshot;
}
export function setStudioPrefs(patch: Partial<StudioPrefs>): void {
  const next = normalizeStudioPrefs({ ...getStudioPrefs(), ...patch });
  memory = next;
  try { localStorage.setItem(STUDIO_PREFS_KEY, JSON.stringify(next)); } catch { /* privacy mode / quota: memory keeps it for this page */ }
  refresh();
  listeners.forEach(l => l());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
/** The studio's preferences and their setter, for a component. */
export function useStudioPrefs(): [StudioPrefs, (patch: Partial<StudioPrefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, getStudioPrefs, getStudioPrefs);
  return [prefs, useCallback((patch: Partial<StudioPrefs>) => setStudioPrefs(patch), [])];
}
/** Tests only: forget the in-memory state and the stored value. */
export function resetStudioPrefsForTests(): void {
  memory = null; loaded = false; snapshot = { ...DEFAULT_STUDIO_PREFS };
  try { localStorage.removeItem(STUDIO_PREFS_KEY); } catch { /* no storage */ }
}

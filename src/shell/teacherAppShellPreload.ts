// P2 (initial bundle headroom) — the preload of the teacher's app shell chunk, shared by App.tsx (which starts it as soon as a teacher is
// known) and ./TeacherAppShellGate (which renders the loaded shell directly). A module of its own, without components.
import type { ComponentProps, ComponentType } from "react";
import type TeacherAppShellComponent from "./TeacherAppShell";

export type TeacherAppShellProps = ComponentProps<typeof TeacherAppShellComponent>;

let loadedShell: ComponentType<TeacherAppShellProps> | null = null;
let preloading: Promise<void> | null = null;

/** Starts loading the shell's chunk once; resolves when it is loaded or has failed (never rejects). Deliberately a PLAIN import():
 *  never lazyWithRetry, so a failed preload never reloads the page by itself; a later call tries again, and the gate's lazy path
 *  keeps the one-shot recovery. Same module URL as the gate's lazy component, so the browser's module map serves both.
 *  `load` is the import boundary (tests count / fail it there); production always uses the default plain import. */
export function preloadTeacherAppShell(load: () => Promise<{ default: ComponentType<TeacherAppShellProps> }> = () => import("./TeacherAppShell")): Promise<void> {
  if (loadedShell) return Promise.resolve();
  if (!preloading) preloading = load().then(m => { loadedShell = m.default; }, () => { preloading = null; });
  return preloading;
}

/** The loaded shell component, or null while it is not loaded. */
export const loadedTeacherAppShell = () => loadedShell;
/** True once the shell's module is loaded (the gate then renders it directly). */
export const isTeacherAppShellReady = () => loadedShell !== null;

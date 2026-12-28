// P2 (initial bundle headroom) — the preload of the teacher's app shell chunk, shared by useTeacherSession (which starts it as soon as a teacher is
// known, and keeps its session-check screen while it loads) and ./TeacherAppShellGate (which renders the loaded shell directly). A module
// of its own, without components.
import type { ComponentProps, ComponentType } from "react";
import { preloadBuilderPage } from "../flatExam/builderPagePreload";
import type TeacherAppShellComponent from "./TeacherAppShell";

export type TeacherAppShellProps = ComponentProps<typeof TeacherAppShellComponent>;
/** idle: never asked; loading: the chunk is on its way; ready: loaded; failed: the last attempt failed (a later call tries again). */
export type TeacherAppShellPreloadState = "idle" | "loading" | "ready" | "failed";

/** The longest a teacher's sign-in, or a validated teacher session, waits for the shell's chunk before going on exactly as without
 *  a preload (the gate's lazy path: «جارٍ تحميل مساحة المعلم...», then the shell, with the one-shot recovery). */
export const TEACHER_SHELL_WAIT_MS = 2000;

let loadedShell: ComponentType<TeacherAppShellProps> | null = null;
let preloading: Promise<void> | null = null;
let state: TeacherAppShellPreloadState = "idle";
let settledOnce = false;   // some attempt has loaded or failed: App's session-check hold is over for this page, whatever comes later
const listeners = new Set<() => void>();
const setState = (next: TeacherAppShellPreloadState) => { state = next; listeners.forEach(l => l()); };

/** H2-5 — the longest a loaded shell waits for the builder page. */
const BUILDER_PAGE_WAIT_MS = 500;

/** H2-5 — the shell and the builder page together: both were in the page's first load, so «باني الامتحان» opens at once, as before. The page
 *  never costs the shell: its preload never rejects, and once the shell has arrived it is waited for a moment only (App asks for it again on
 *  idle, and its gate shows a status line if it is opened before it arrives). */
async function loadTeacherWorkspace() {
  const page = preloadBuilderPage();
  const shell = await import("./TeacherAppShell");
  await withinTeacherShellWait(page, BUILDER_PAGE_WAIT_MS);
  return shell;
}

/** Starts loading the shell's chunk once; resolves when it is loaded or has failed (never rejects). Deliberately a PLAIN import():
 *  never lazyWithRetry, so a failed preload never reloads the page by itself; a later call tries again, and the gate's lazy path
 *  keeps the one-shot recovery. Same module URL as the gate's lazy component, so the browser's module map serves both.
 *  `load` is the import boundary (tests count / fail it there); production always uses the default plain import. */
export function preloadTeacherAppShell(load: () => Promise<{ default: ComponentType<TeacherAppShellProps> }> = loadTeacherWorkspace): Promise<void> {
  if (loadedShell) return Promise.resolve();
  if (!preloading) {
    preloading = load().then(m => { loadedShell = m.default; settledOnce = true; setState("ready"); }, () => { preloading = null; settledOnce = true; setState("failed"); });
    setState("loading");
  }
  return preloading;
}

/** Resolves when `preload` settles or after `ms`, whichever comes first (never rejects): a slow or hung chunk never holds the caller
 *  longer than the cap. */
export function withinTeacherShellWait(preload: Promise<void>, ms: number = TEACHER_SHELL_WAIT_MS): Promise<void> {
  return new Promise<void>(resolve => {
    const timer = setTimeout(resolve, ms);
    void preload.then(() => { clearTimeout(timer); resolve(); });
  });
}

/** True once some preload attempt has loaded or failed; a later attempt (after a failure) never brings the session-check hold back. */
export const teacherAppShellPreloadSettled = () => settledOnce;

/** The loaded shell component, or null while it is not loaded. */
export const loadedTeacherAppShell = () => loadedShell;
/** True once the shell's module is loaded (the gate then renders it directly). */
export const isTeacherAppShellReady = () => loadedShell !== null;
/** The preload's state, and a subscription to its changes (App re-renders on them as a normal update). */
export const teacherAppShellPreloadState = (): TeacherAppShellPreloadState => state;
export function subscribeTeacherAppShellPreload(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

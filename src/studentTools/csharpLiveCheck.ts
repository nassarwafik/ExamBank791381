// L1 (docs/enterprise-csharp-lab-live-plan.md §2; owner decision 2026-12-10) — the compile errors marked while the program is written,
// in the C# studio: the program is checked by the on-device lab (compiled, never run) a moment after the last keystroke.

/** How long after the last keystroke the program is checked. */
export const LIVE_CHECK_MS = 600;
/** Plan §2: a check that took longer than this (a long program, a slow computer)… */
export const SLOW_CHECK_MS = 300;
/** …makes the next one wait longer after the last keystroke, so a long program is not compiled again at every short pause. */
export const LIVE_CHECK_SLOW_MS = 1200;
/** The wait before the next check, from how long the last one took (none yet: the usual wait). */
export const checkDelay = (lastMs: number | null): number => (lastMs !== null && lastMs > SLOW_CHECK_MS ? LIVE_CHECK_SLOW_MS : LIVE_CHECK_MS);

/** The status bar's count of compile errors, in Arabic number agreement. */
export const errorCount = (n: number): string =>
  n === 0 ? "لا أخطاء" : n === 1 ? "خطأ واحد" : n === 2 ? "خطآن" : n <= 10 ? n + " أخطاء" : n + " خطأً";

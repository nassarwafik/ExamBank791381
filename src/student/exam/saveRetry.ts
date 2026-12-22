// B2 — automatic retry of a failed answer save (docs/enterprise-exam-save-auto-retry-b2.md). Pure, so the schedule, the jitter and
// the deadline bound are tested on their own; the page (StudentExamPage) owns the timers and every guard around a write.
//
// A save that failed for a transient reason (the network, or a 5xx such as the 503 "busy" answer) is sent again after about 2 s,
// 5 s, 10 s and 20 s. Each delay is spread by ±20 % so that many students who lost the server at the same moment do not all come
// back at the same moment. A delay never runs past the attempt's end: the retry is moved earlier so it still reaches the server
// before the end (a margin of 1 s), and none is scheduled once that margin has passed. The time-up finalize then grades the server's
// draft, as it always did; nothing is sent after the end.

/** The four automatic retries (ms after the failure they follow). */
export const SAVE_RETRY_MS = [2000, 5000, 10000, 20000] as const;
/** ±20 % of each delay. */
export const SAVE_RETRY_JITTER = 0.2;
/** A retry is sent at the latest this long before the attempt's end. */
export const SAVE_DEADLINE_MARGIN_MS = 1000;

/** `base` spread by the jitter: `random` in [0, 1) (Math.random) maps to [base × 0.8, base × 1.2]. */
export function jittered(base: number, random: number): number {
  const r = Number.isFinite(random) ? Math.min(1, Math.max(0, random)) : 0.5;
  return Math.round(base * (1 - SAVE_RETRY_JITTER + 2 * SAVE_RETRY_JITTER * r));
}

/**
 * The delay before the next automatic retry, or null when there is none: `failures` is the number of failed tries already counted
 * before this one (0 → the first retry, ~2 s); after the fourth retry there is no other. `remainingMs` is the attempt's time left
 * on the server-anchored clock (null: the attempt has no end, e.g. a legacy untimed draft).
 */
export function saveRetryDelay(failures: number, random: number, remainingMs: number | null): number | null {
  if (!Number.isInteger(failures) || failures < 0 || failures >= SAVE_RETRY_MS.length) return null;
  const delay = jittered(SAVE_RETRY_MS[failures], random);
  if (remainingMs === null) return delay;
  const room = remainingMs - SAVE_DEADLINE_MARGIN_MS;
  if (!(room > 0)) return null;
  return Math.min(delay, room);
}

/**
 * After the automatic retries are exhausted the page shows the error and «إعادة محاولة الحفظ». A later edit still saves itself, but
 * not sooner than this after the last failure (the last delay, jittered): typing during a long outage never becomes a request per
 * keystroke pause. Near the attempt's end the gap shrinks to the time left (less the margin, at least 0), so an answer typed in the
 * last seconds is still sent before the end when the server is back.
 */
export function exhaustedSaveGap(random: number, remainingMs: number | null): number {
  const gap = jittered(SAVE_RETRY_MS[SAVE_RETRY_MS.length - 1], random);
  if (remainingMs === null) return gap;
  const room = remainingMs - SAVE_DEADLINE_MARGIN_MS;
  return room > 0 ? Math.min(gap, room) : 0;
}

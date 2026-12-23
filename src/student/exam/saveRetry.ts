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
 * on the server-anchored clock: the attempt's end when it is timed, else the assignment's closing time (the due date, or the end of
 * the late window) when it has one; null when it has neither (an untimed attempt with no due date).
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

/**
 * The save that a submit or a strict exit waits for before it is sent (Review Fix 1, M1). It is retried on the short chain the page
 * always used for it — 1 s, 2 s, 4 s, no jitter: the student is waiting for it, and its total (7 s) stays at the behaviour before
 * B2. The same deadline bound applies. Null when no retry is left.
 */
export const ACTION_SAVE_RETRY_MS = [1000, 2000, 4000] as const;
export function actionSaveRetryDelay(failures: number, remainingMs: number | null): number | null {
  if (!Number.isInteger(failures) || failures < 0 || failures >= ACTION_SAVE_RETRY_MS.length) return null;
  const delay: number = ACTION_SAVE_RETRY_MS[failures];
  if (remainingMs === null) return delay;
  const room = remainingMs - SAVE_DEADLINE_MARGIN_MS;
  if (!(room > 0)) return null;
  return Math.min(delay, room);
}

/**
 * Review Fix 2 (Q8) — an automatic retry is scheduled this much ahead of the margin before the end (or the closing time), and none is
 * SENT once the margin is reached: `retryTooLate` is checked again just before each retry goes out, on the server-anchored clock. The
 * lead lets a retry whose timer fires a little late (the browser) still find the margin intact; without it a retry moved to the
 * margin would always be refused by that check.
 */
export const SAVE_SEND_LEAD_MS = 250;
/** The time left that the retry schedules use: the time left less the lead; null when there is no end. */
export function leadRemaining(remainingMs: number | null): number | null {
  return remainingMs === null ? null : remainingMs - SAVE_SEND_LEAD_MS;
}
/** True when a retry may no longer be sent: at or after the end (or closing time) less the margin. Null (no end): never. */
export function retryTooLate(remainingMs: number | null): boolean {
  return remainingMs !== null && remainingMs <= SAVE_DEADLINE_MARGIN_MS;
}

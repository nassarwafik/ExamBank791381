// EX-17 — automatic retry of the start of an attempt (docs/enterprise-ex17-bell-start.md). Pure, so the schedule, the jitter and the
// closing-time bound are tested on their own; the page (StudentExamPage) owns the timer, the wait and every guard around the request.
//
// When a whole class presses «ابدأ» at the bell, every first start takes the assignment's lock on the server, one at a time. A start
// that could not take it in time is answered 503 START_BUSY and NOTHING was written, so the same idempotent start can be sent again.
// The page sends it again by itself after about 1 s, 2 s, 4 s, 8 s and then every 15 s, eight retries in all, each spread by the same
// ±20 % as the save's retries (saveRetry.ts) so that a class that was refused together does not come back together. While it waits the
// student reads «يبدأ الامتحان الآن…», never the save message. The attempt's timer is not running yet (the server stamps the start only
// when it succeeds), so the wait costs the student no exam time; the only bound is the assignment's closing time (the due date, or the
// end of the late window): no retry is sent once that time less the save's 1 s margin is reached (the server would refuse it anyway).
import { jittered, SAVE_DEADLINE_MARGIN_MS } from "./saveRetry";

/** The eight automatic retries of a start (ms after the failure each one follows), before the ±20 % jitter. */
export const START_RETRY_MS = [1000, 2000, 4000, 8000, 15000, 15000, 15000, 15000] as const;

/**
 * The delay before the next automatic retry of the start, or null when there is none: `failures` is the number of failed tries
 * already counted before this one (0 → the first retry, ~1 s); after the eighth retry there is no other. `remainingMs` is the time
 * left before the assignment closes on the server-anchored clock, or null when it has no closing time. A retry that would come after
 * the closing time less the margin is moved earlier to it; none is scheduled once the margin is reached.
 */
export function startRetryDelay(failures: number, random: number, remainingMs: number | null): number | null {
  if (!Number.isInteger(failures) || failures < 0 || failures >= START_RETRY_MS.length) return null;
  const delay = jittered(START_RETRY_MS[failures], random);
  if (remainingMs === null) return delay;
  const room = remainingMs - SAVE_DEADLINE_MARGIN_MS;
  if (!(room > 0)) return null;
  return Math.min(delay, room);
}

/** A failure worth retrying: no answer at all (the network) or a 5xx (503 START_BUSY); the same rule as the save's retries (B2). */
export function isTransientStartFailure(status: number | null): boolean {
  return status === null || status >= 500;
}

/**
 * What the student reads while the start is being retried. `busy`: the last failure was an answer of the server (a 5xx, the class
 * starting together), not a missing answer (the network). `timerNotStarted`: the attempt is timed and has not started on the server
 * (no live attempt in the page's last state). The timer is mentioned only when both hold: a 503 START_BUSY wrote nothing, so the
 * timer is certainly not running; after a missing answer the server may have started it, so nothing is said about it.
 */
export function startRetryText(busy: boolean, timerNotStarted: boolean): string {
  return "يبدأ الامتحان الآن… "
    + (busy ? "يبدأ كثير من زملائك في اللحظة نفسها، ونعيد المحاولة تلقائيًا." : "لم يصل رد الخادم، ونعيد المحاولة تلقائيًا.")
    + (busy && timerNotStarted ? " لم يبدأ عدّاد الوقت بعد، فأبقِ الصفحة مفتوحة." : " أبقِ الصفحة مفتوحة.");
}

/** What the student reads when the server stayed busy through every retry (never the save message): the start button works again. */
export const START_BUSY_TEXT = "تعذّر بدء الامتحان الآن لأن كثيرًا من الطلاب يبدؤون في اللحظة نفسها. اضغط زر البدء مرة أخرى بعد لحظات.";

import { describe, expect, it } from "vitest";
import { ACTION_SAVE_RETRY_MS, SAVE_DEADLINE_MARGIN_MS, SAVE_RETRY_JITTER, SAVE_RETRY_MS, actionSaveRetryDelay, exhaustedSaveGap, jittered, saveRetryDelay } from "./saveRetry";

// B2 — the schedule of the automatic retries of a failed save (docs/enterprise-exam-save-auto-retry-b2.md §2).
describe("B2 — saveRetryDelay: about 2 s, 5 s, 10 s, 20 s, ±20 %, bounded by the attempt's time left", () => {
  it("the owner's schedule, exactly, with no jitter (random 0.5) and no deadline", () => {
    expect(SAVE_RETRY_MS).toEqual([2000, 5000, 10000, 20000]);
    expect(SAVE_RETRY_JITTER).toBe(0.2);
    expect([0, 1, 2, 3].map(n => saveRetryDelay(n, 0.5, null))).toEqual([2000, 5000, 10000, 20000]);
  });

  it("four retries, then none (the error and «إعادة محاولة الحفظ»)", () => {
    expect(saveRetryDelay(4, 0.5, null)).toBeNull();
    expect(saveRetryDelay(5, 0.5, null)).toBeNull();
    for (const bad of [-1, 1.5, Number.NaN]) expect(saveRetryDelay(bad, 0.5, null)).toBeNull();
  });

  it("the jitter spreads each delay over [0.8, 1.2] × base, never outside", () => {
    expect([0, 1, 2, 3].map(n => saveRetryDelay(n, 0, null))).toEqual([1600, 4000, 8000, 16000]);
    expect([0, 1, 2, 3].map(n => saveRetryDelay(n, 1, null))).toEqual([2400, 6000, 12000, 24000]);
    for (let i = 0; i <= 1000; i++) {
      const r = i / 1000;
      for (const [n, base] of SAVE_RETRY_MS.entries()) {
        const d = saveRetryDelay(n, r, null)!;
        expect(d).toBeGreaterThanOrEqual(base * 0.8);
        expect(d).toBeLessThanOrEqual(base * 1.2);
      }
    }
    // A value outside [0, 1) (never from Math.random) is clamped; a non-number means no jitter.
    expect(jittered(2000, -3)).toBe(1600);
    expect(jittered(2000, 7)).toBe(2400);
    expect(jittered(2000, Number.NaN)).toBe(2000);
  });

  it("successive delays grow: the next retry is never sooner than the previous one, whatever the jitter", () => {
    for (let n = 0; n < SAVE_RETRY_MS.length - 1; n++) expect(saveRetryDelay(n, 1, null)!).toBeLessThan(saveRetryDelay(n + 1, 0, null)!);
  });

  it("the deadline: a retry that would land after the attempt's end is moved to 1 s before it; none once that margin has passed", () => {
    expect(SAVE_DEADLINE_MARGIN_MS).toBe(1000);
    expect(saveRetryDelay(3, 0.5, 60000)).toBe(20000);                  // enough time: unchanged
    expect(saveRetryDelay(3, 0.5, 21000)).toBe(20000);                  // exactly fits
    expect(saveRetryDelay(3, 0.5, 12000)).toBe(11000);                  // moved earlier: sent 1 s before the end
    expect(saveRetryDelay(0, 1, 2500)).toBe(1500);
    expect(saveRetryDelay(0, 0.5, 1001)).toBe(1);
    expect(saveRetryDelay(0, 0.5, 1000)).toBeNull();                    // the margin has passed: no retry (the finalize grades the server draft)
    expect(saveRetryDelay(0, 0.5, 0)).toBeNull();
    expect(saveRetryDelay(0, 0.5, -5000)).toBeNull();
    expect(saveRetryDelay(0, 0.5, Number.NaN)).toBeNull();
    // never sent at or after the end: delay < remaining for every remaining time and every jitter
    for (let remaining = 0; remaining <= 30000; remaining += 250) for (const r of [0, 0.5, 0.999]) for (let n = 0; n < 4; n++) {
      const d = saveRetryDelay(n, r, remaining);
      if (d !== null) expect(d).toBeLessThanOrEqual(remaining - SAVE_DEADLINE_MARGIN_MS);
    }
  });

  it("after the retries are exhausted, a later edit waits the last delay (jittered) — no request per edit", () => {
    expect(exhaustedSaveGap(0.5, null)).toBe(20000);
    expect(exhaustedSaveGap(0, null)).toBe(16000);
    expect(exhaustedSaveGap(1, null)).toBe(24000);
    expect(exhaustedSaveGap(0.5, 60000)).toBe(20000);
  });

  it("near the end the gap shrinks so an answer typed in the last seconds is still sent before the end (never after it)", () => {
    expect(exhaustedSaveGap(0.5, 12000)).toBe(11000);
    expect(exhaustedSaveGap(0.5, 1000)).toBe(0);
    expect(exhaustedSaveGap(0.5, -1)).toBe(0);
    for (let remaining = 0; remaining <= 30000; remaining += 250) {
      const gap = exhaustedSaveGap(0.999, remaining);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(Math.max(0, remaining - 1000));
    }
  });
});

describe("B2 Review Fix 1 — actionSaveRetryDelay: the save a submit or a strict exit waits for (1 s, 2 s, 4 s, as before B2)", () => {
  it("the short chain exactly, no jitter, then none", () => {
    expect(ACTION_SAVE_RETRY_MS).toEqual([1000, 2000, 4000]);
    expect([0, 1, 2, 3].map(n => actionSaveRetryDelay(n, null))).toEqual([1000, 2000, 4000, null]);
    expect(actionSaveRetryDelay(-1, null)).toBeNull();
    expect(actionSaveRetryDelay(0.5, null)).toBeNull();
  });
  it("bounded by the time left like every retry: moved to the margin before the end, none once it has passed", () => {
    expect(actionSaveRetryDelay(2, 3000)).toBe(2000);
    expect(actionSaveRetryDelay(0, 1500)).toBe(500);
    expect(actionSaveRetryDelay(0, SAVE_DEADLINE_MARGIN_MS)).toBeNull();
    expect(actionSaveRetryDelay(0, 0)).toBeNull();
  });
});

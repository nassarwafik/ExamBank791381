import { describe, it, expect } from "vitest";
import { START_RETRY_MS, startRetryDelay, isTransientStartFailure, startRetryText, START_BUSY_TEXT } from "./startRetry";
import { SAVE_DEADLINE_MARGIN_MS } from "./saveRetry";

// EX-17 — the pure schedule of the start's automatic retries (docs/enterprise-ex17-bell-start.md).
describe("EX-17 startRetryDelay — schedule, jitter, cap and the closing-time bound", () => {
  it("the schedule is 1 s, 2 s, 4 s, 8 s, then 15 s four times (eight retries)", () => {
    expect([...START_RETRY_MS]).toEqual([1000, 2000, 4000, 8000, 15000, 15000, 15000, 15000]);
    expect(START_RETRY_MS.map((_, i) => startRetryDelay(i, 0.5, null))).toEqual([1000, 2000, 4000, 8000, 15000, 15000, 15000, 15000]);
  });

  it("each delay is spread by ±20 % (random 0 → ×0.8, random → 1 → ×1.2): a class refused together does not return together", () => {
    expect(startRetryDelay(0, 0, null)).toBe(800);
    expect(startRetryDelay(0, 0.999999, null)).toBe(1200);
    expect(startRetryDelay(4, 0, null)).toBe(12000);
    expect(startRetryDelay(4, 0.999999, null)).toBe(18000);
    for (let r = 0; r < 1; r += 0.05) { const d = startRetryDelay(2, r, null)!; expect(d).toBeGreaterThanOrEqual(3200); expect(d).toBeLessThanOrEqual(4800); }
  });

  it("after the eighth retry there is none; a malformed count has none", () => {
    expect(startRetryDelay(START_RETRY_MS.length, 0.5, null)).toBeNull();
    expect(startRetryDelay(99, 0.5, null)).toBeNull();
    expect(startRetryDelay(-1, 0.5, null)).toBeNull();
    expect(startRetryDelay(1.5, 0.5, null)).toBeNull();
    expect(startRetryDelay(Number.NaN, 0.5, null)).toBeNull();
  });

  it("bounded by the closing time: moved earlier to close − margin, none once the margin is reached", () => {
    expect(startRetryDelay(3, 0.5, 60000)).toBe(8000);                              // room enough: unchanged
    expect(startRetryDelay(3, 0.5, 3000)).toBe(3000 - SAVE_DEADLINE_MARGIN_MS);      // moved earlier
    expect(startRetryDelay(0, 0.5, SAVE_DEADLINE_MARGIN_MS)).toBeNull();             // at the margin: none
    expect(startRetryDelay(0, 0.5, 500)).toBeNull();
    expect(startRetryDelay(0, 0.5, -1)).toBeNull();                                  // already closed
    expect(startRetryDelay(0, 0.5, Number.NaN)).toBeNull();
  });

  it("the whole budget is bounded: the eight waits add up to at most 90 s (the jitter's top)", () => {
    const top = START_RETRY_MS.reduce((s, _, i) => s + startRetryDelay(i, 0.999999, null)!, 0);
    expect(top).toBeLessThanOrEqual(90000);
    expect(START_RETRY_MS.reduce((s, d) => s + d, 0)).toBe(75000);
  });
});

describe("EX-17 isTransientStartFailure — the same rule as the save's retries", () => {
  it("no answer (null) and every 5xx are retried; 4xx (401, 403, 409) are not", () => {
    expect(isTransientStartFailure(null)).toBe(true);
    expect(isTransientStartFailure(503)).toBe(true);
    expect(isTransientStartFailure(500)).toBe(true);
    expect(isTransientStartFailure(504)).toBe(true);
    for (const s of [400, 401, 403, 404, 409, 429]) expect(isTransientStartFailure(s)).toBe(false);
  });
});

describe("EX-17 texts — about starting, never about saving", () => {
  it("the retry notice begins «يبدأ الامتحان الآن…» and names the timer only when a busy answer proves it is not running", () => {
    expect(startRetryText(true, true)).toMatch(/^يبدأ الامتحان الآن… /);
    expect(startRetryText(true, true)).toContain("لم يبدأ عدّاد الوقت بعد");
    expect(startRetryText(true, false)).not.toContain("عدّاد");
    expect(startRetryText(false, true)).not.toContain("عدّاد");                    // no answer: the server may have started it
    expect(startRetryText(false, true)).toContain("لم يصل رد الخادم");
    expect(START_BUSY_TEXT).toBe("تعذّر بدء الامتحان الآن لأن كثيرًا من الطلاب يبدؤون في اللحظة نفسها. اضغط زر البدء مرة أخرى بعد لحظات.");   // as pinned by the page test
    for (const t of [startRetryText(true, true), startRetryText(false, false), START_BUSY_TEXT]) expect(t).not.toMatch(/حفظ البيانات|تعارض/);
  });
});

import { describe, it, expect } from "vitest";
import { START_RETRY_MS, startRetryDelay, isTransientStartFailure, startFailureKind, startRetryText, startGiveUpText, START_BUSY_TEXT, START_FAILED_TEXT } from "./startRetry";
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
  it("only the server's START_BUSY code is «busy»: any other 5xx is «server», no answer is «network» (Review Fix 1, F1)", () => {
    expect(startFailureKind(503, "START_BUSY")).toBe("busy");
    expect(startFailureKind(503, "")).toBe("server");                                 // an old server's 503 (the save text, no code)
    expect(startFailureKind(500, "")).toBe("server");
    expect(startFailureKind(500, "START_BUSY_X")).toBe("server");
    expect(startFailureKind(null, "")).toBe("network");
    expect(startFailureKind(null, "START_BUSY")).toBe("network");
  });

  it("the retry notice begins «يبدأ الامتحان الآن…» and names the timer only for START_BUSY with the page's proof that it is not running", () => {
    for (const k of ["busy", "server", "network"] as const) for (const t of [true, false]) expect(startRetryText(k, t)).toMatch(/^يبدأ الامتحان الآن… /);
    expect(startRetryText("busy", true)).toContain("لم يبدأ عدّاد الوقت بعد");
    expect(startRetryText("busy", true)).toContain("الخادم مزدحم بطلبات زملائك");
    expect(startRetryText("busy", false)).not.toContain("عدّاد");
    expect(startRetryText("server", true)).not.toContain("عدّاد");                    // another 5xx: the attempt may have been written
    expect(startRetryText("server", true)).not.toContain("زملائك");
    expect(startRetryText("server", true)).toContain("لم يكتمل البدء بعد");
    expect(startRetryText("network", true)).not.toContain("عدّاد");                   // no answer: the server may have started it
    expect(startRetryText("network", true)).toContain("لم يصل رد الخادم");
    expect(startRetryText("busy", true).match(/يبدأ/g)?.length).toBe(2);              // «يبدأ الامتحان» and «لم يبدأ عدّاد» only (I4)
  });

  it("after the last retry: the busy text only after START_BUSY, a neutral one after any other 5xx", () => {
    expect(START_BUSY_TEXT).toBe("تعذّر بدء الامتحان الآن لأن كثيرًا من الطلاب يبدؤون في اللحظة نفسها. اضغط زر البدء مرة أخرى بعد لحظات.");   // as pinned by the page test
    expect(START_FAILED_TEXT).toBe("تعذّر بدء الامتحان الآن. اضغط زر البدء مرة أخرى بعد لحظات.");   // as pinned by the page test
    expect(startGiveUpText("busy")).toBe(START_BUSY_TEXT);
    expect(startGiveUpText("server")).toBe(START_FAILED_TEXT);
    const all = [START_BUSY_TEXT, START_FAILED_TEXT, ...(["busy", "server", "network"] as const).flatMap(k => [startRetryText(k, true), startRetryText(k, false)])];
    for (const t of all) expect(t).not.toMatch(/حفظ البيانات|تعارض/);
  });
});

// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";

// EX-17 (docs/enterprise-ex17-bell-start.md) — the REAL page with a mocked fetch: a start answered 503 (the class pressing «ابدأ» at the
// bell) or not answered at all is sent again by itself (about 1 s, 2 s, 4 s, 8 s, then every 15 s, ±20 %, eight retries, never at or
// after the assignment's closing time less 1 s), the student reads «يبدأ الامتحان الآن…» meanwhile and NEVER the save message, and
// any other answer (403, 409) is handled at once exactly as before. Synthetic data only.

const ASSIGNMENT_ID = "asg-bell";
const SERVER_NOW = "2026-01-01T10:00:00.000Z";
const START = "2026-01-01T10:00:05.000Z", END = "2026-01-01T11:00:05.000Z";
const SAVE_MESSAGE = "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
// The start's own message after the retries, as the student reads it (pinned here so this file also runs on the baseline for the
// fail-first proof; startRetry.ex17.test.ts asserts the module's START_BUSY_TEXT is this exact text).
const START_BUSY_TEXT = "تعذّر بدء الامتحان الآن لأن كثيرًا من الطلاب يبدؤون في اللحظة نفسها. اضغط زر البدء مرة أخرى بعد لحظات.";
const SERVER_START_BUSY = "يبدأ زملاؤك الامتحان في اللحظة نفسها. حاول مرة أخرى بعد لحظات.";
// Review Fix 1 (F1) — after any 5xx other than START_BUSY nothing is claimed about classmates or the timer (startRetry.ex17.test.ts
// asserts the module's texts are these).
const START_FAILED_TEXT = "تعذّر بدء الامتحان الآن. اضغط زر البدء مرة أخرى بعد لحظات.";
const BUSY_WHY = "الخادم مزدحم بطلبات زملائك في اللحظة نفسها";
const SERVER_WHY = "لم يكتمل البدء بعد";
const TIMER_LINE = "لم يبدأ عدّاد الوقت بعد";

const preStartState = {
  attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "",
  durationMinutes: 60, timed: true, serverNow: SERVER_NOW, activeAttempt: null, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: true, canWrite: false, draftAnswers: {}, draftSavedAt: "", latestResult: null, attempts: []
};
const startedState = { ...preStartState, activeAttempt: { attemptNumber: 1, startedAt: START, endsAt: END }, effectiveAttemptEndsAt: END, canStartAttempt: false, canWrite: true };
const preStartAssignment = {
  assignmentId: ASSIGNMENT_ID, title: "امتحان الجرس", instructions: "تعليمات", openAt: "", dueAt: "", effectiveDueAt: "",
  maxAttempts: 1, durationMinutes: 60, requiresStart: true, timed: true, questionCount: 1, totalMarks: 10,
  exam: { title: "امتحان الجرس", metadata: {}, presentationTheme: "classic", coverPage: { enabled: false } }
};
const fullExam = { title: "امتحان الجرس", metadata: {}, presentationTheme: "classic", coverPage: { enabled: false },
  sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: [{ examQuestionId: "q1", presentationType: "shortAnswer", text: "سؤال الجرس السري", marks: 10 }] }] };
const priorResult = { attemptNumber: 1, submittedAt: "2026-01-01T09:00:00.000Z", score: 8, totalMarks: 10, percentage: 80, manualReviewMarks: 0, finalized: true, timedOut: false };
const completedState = { ...preStartState, attemptsUsed: 1, allowedAttempts: 2, canStartAttempt: true, latestResult: priorResult, attempts: [priorResult] };
const startedState2 = { ...startedState, attemptsUsed: 1, allowedAttempts: 2, latestResult: priorResult, attempts: [priorResult], activeAttempt: { attemptNumber: 2, startedAt: START, endsAt: END } };

const json = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: () => "" } } as unknown as Response);
const busy = (error = SERVER_START_BUSY) => json(503, { ok: false, error, code: "START_BUSY" });

let startCalls = 0, startTimes: number[] = [], examCalls = 0;
let startHandler: (n: number) => Promise<Response>, subGetHandler: (n: number) => Promise<Response>;
let subGetCalls = 0;
function installFetch() {
  startCalls = 0; startTimes = []; examCalls = 0; subGetCalls = 0;
  (globalThis as { fetch?: unknown }).fetch = vi.fn((url: string, init?: RequestInit) => {
    const method = (init && init.method) || "GET";
    if (url.includes("/api/student-submission/")) {
      if (method === "GET") { subGetCalls++; return subGetHandler(subGetCalls); }
      const b = init && init.body ? JSON.parse(String(init.body)) : {};
      if (b.action === "startAttempt") { startCalls++; startTimes.push(performance.now()); return startHandler(startCalls); }
      return json(200, { ok: true, savedAt: SERVER_NOW, draftRevision: 1, serverNow: SERVER_NOW, effectiveAttemptEndsAt: END });
    }
    if (url.includes("/api/student-assignment/")) { examCalls++; return json(200, { ok: true, assignment: { ...preStartAssignment, requiresStart: false, exam: fullExam } }); }
    return json(404, { ok: false, error: "not found" });
  }) as unknown as typeof fetch;
}
const setNavigatorOnline = (v: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, value: v });
function mount(assignment: unknown = preStartAssignment) {
  return render(<StudentExamPage token="t" assignment={assignment as never} studentName="طالب" className="الصف" onBack={() => {}} onLogout={() => {}} />);
}
// The retries wait about 1 s, 2 s, 4 s, 8 s, then 15 s; a faked clock (advancing on its own) skips over them.
const useClock = () => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
const notice = (r: ReturnType<typeof mount>) => r.container.querySelector("[data-testid='start-retry']")?.textContent || "";
const errorText = (r: ReturnType<typeof mount>) => r.container.querySelector(".iex-error")?.textContent || "";
const pageText = (r: ReturnType<typeof mount>) => r.container.textContent || "";

beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  setNavigatorOnline(true);
  installFetch();
  subGetHandler = () => json(200, { ok: true, state: preStartState });
  startHandler = () => json(200, { ok: true, state: startedState });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); setNavigatorOnline(true); });

describe("EX-17 — a start refused while the class starts together is retried by itself, with its own message", () => {
  it("three 503 START_BUSY then 200: retried automatically, «يبدأ الامتحان الآن…» meanwhile, never an error, the questions open", async () => {
    useClock();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    startHandler = n => (n <= 3 ? busy() : json(200, { ok: true, state: startedState }));
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(startCalls).toBe(1));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    expect(notice(r)).toContain("لم يبدأ عدّاد الوقت بعد");             // a 503 wrote nothing: the timer is not running
    expect(r.container.querySelector("[data-testid='start-retry']")?.getAttribute("role")).toBe("status");
    expect(errorText(r)).toBe("");
    for (let i = 0; i < 10 && startCalls < 4; i++) await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(4);
    expect(pageText(r)).not.toContain(SAVE_MESSAGE);
    expect(pageText(r)).not.toContain(SERVER_START_BUSY);
    expect(notice(r)).toBe("");                                           // the notice ends with the start
    // the retries follow the schedule: ~1 s, ~2 s, ~4 s after each failure (random 0.5 → no jitter)
    const gaps = startTimes.slice(1).map((t, i) => t - startTimes[i]);
    expect(gaps[0]).toBeGreaterThanOrEqual(1000); expect(gaps[0]).toBeLessThan(1500);
    expect(gaps[1]).toBeGreaterThanOrEqual(2000); expect(gaps[1]).toBeLessThan(2500);
    expect(gaps[2]).toBeGreaterThanOrEqual(4000); expect(gaps[2]).toBeLessThan(4500);
  });

  it("a 503 START_BUSY whose server text is the SAVE message: never shown; after the eight retries the start's own message and the button again", async () => {
    useClock();
    startHandler = () => busy(SAVE_MESSAGE);
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    for (let i = 0; i < 60 && !errorText(r); i++) {
      expect(pageText(r)).not.toContain(SAVE_MESSAGE);
      await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    }
    await waitFor(() => expect(errorText(r)).toContain(START_BUSY_TEXT));
    expect(startCalls).toBe(9);                                           // the first try and eight retries — bounded
    expect(pageText(r)).not.toContain(SAVE_MESSAGE);
    expect(notice(r)).toBe("");
    const button = r.getByText("بدء المحاولة") as HTMLButtonElement;
    expect(button.disabled).toBe(false);                                  // the student may press again
    await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
    expect(startCalls).toBe(9);                                           // nothing more is sent by itself
  });

  it("no automatic retry at or after the assignment's closing time less 1 s; then the start's own message", async () => {
    useClock();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    // the assignment closes 3 s after the server's time of the page's state
    subGetHandler = () => json(200, { ok: true, state: { ...preStartState, effectiveDueAt: "2026-01-01T10:00:03.000Z" } });
    startHandler = () => busy();
    const r = mount();
    const t0 = await (async () => { await r.findByText("بدء المحاولة"); return performance.now(); })();
    fireEvent.click(r.getByText("بدء المحاولة"));
    for (let i = 0; i < 20 && !errorText(r); i++) await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    await waitFor(() => expect(errorText(r)).toContain(START_BUSY_TEXT));
    // random 0.5: the first retry ~1 s after the failure; the second (2 s on the schedule) is MOVED EARLIER to fit before close − 1 s
    // − the 0.25 s lead (~0.75 s later), so it is still sent; then no room is left. Three requests, all before close − 1 s.
    expect(startCalls).toBe(3);
    const gaps = startTimes.slice(1).map((t, i) => t - startTimes[i]);
    expect(gaps[1]).toBeLessThan(1500);                                   // moved earlier, not the 2 s of the schedule
    for (const t of startTimes.slice(1)) expect(t - t0).toBeLessThan(2000);   // never at or after close − 1 s
    const calls = startCalls;
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(startCalls).toBe(calls);
  });

  it("a closing time learned DURING the wait (a resync: the teacher moved the due date) stops the retry before it is sent", async () => {
    useClock();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    startHandler = () => busy();
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    // The page comes back to the foreground: the read now reports a closing time 0.5 s after the server's time of that read.
    subGetHandler = () => json(200, { ok: true, state: { ...preStartState, serverNow: new Date(Date.parse(SERVER_NOW) + 200).toISOString(), effectiveDueAt: new Date(Date.parse(SERVER_NOW) + 700).toISOString() } });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(subGetCalls).toBe(2));
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    await waitFor(() => expect(errorText(r)).toContain(START_BUSY_TEXT));
    expect(startCalls).toBe(1);                                           // the retry that was waiting is never sent
  });

  it("a closing time already within the margin: no retry at all, the start's own message at once", async () => {
    useClock();
    subGetHandler = () => json(200, { ok: true, state: { ...preStartState, effectiveDueAt: "2026-01-01T10:00:00.900Z" } });
    startHandler = () => busy();
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(errorText(r)).toContain(START_BUSY_TEXT));
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(startCalls).toBe(1);
  });

  it("no answer at all (the network) then 200: retried, and the notice says nothing about the timer (the server may have started it)", async () => {
    useClock();
    let n = 0;
    (globalThis as { fetch?: unknown }).fetch = vi.fn((url: string, init?: RequestInit) => {
      const method = (init && init.method) || "GET";
      if (url.includes("/api/student-submission/") && method === "GET") return json(200, { ok: true, state: preStartState });
      if (url.includes("/api/student-submission/")) { n++; startCalls = n; return n === 1 ? Promise.reject(new TypeError("Failed to fetch")) : json(200, { ok: true, state: startedState }); }
      return json(200, { ok: true, assignment: { ...preStartAssignment, requiresStart: false, exam: fullExam } });
    }) as unknown as typeof fetch;
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("لم يصل رد الخادم"));
    expect(notice(r)).not.toContain("عدّاد");
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(2);
  });

  it("the result page's «بدء محاولة جديدة» is retried the same way", async () => {
    useClock();
    subGetHandler = () => json(200, { ok: true, state: completedState });
    startHandler = n => (n === 1 ? busy() : json(200, { ok: true, state: startedState2 }));
    const r = mount();
    fireEvent.click(await r.findByText(/بدء محاولة جديدة/));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(2);
    expect(pageText(r)).not.toContain(SERVER_START_BUSY);
  });
});

describe("EX-17 Review Fix 1 — which failure is called «busy», when the timer is named, and the late window", () => {
  it("a plain 500 on a timed start: a neutral notice (no classmates, no timer); after the retries the neutral message, never the server's", async () => {
    useClock();
    startHandler = () => json(500, { ok: false, error: "خطأ داخلي في الخادم" });
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    expect(notice(r)).toContain(SERVER_WHY);
    expect(notice(r)).not.toContain("زملائك");
    expect(notice(r)).not.toContain(TIMER_LINE);                          // the attempt may have been written before the 500
    for (let i = 0; i < 60 && !errorText(r); i++) await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    await waitFor(() => expect(errorText(r)).toContain(START_FAILED_TEXT));
    expect(startCalls).toBe(9);
    expect(pageText(r)).not.toContain(START_BUSY_TEXT);
    expect(pageText(r)).not.toContain("خطأ داخلي في الخادم");
    expect(pageText(r)).not.toContain(SAVE_MESSAGE);
  });

  it("an old server's 503 without a code (the save text): retried with the neutral notice, never the save message nor the timer", async () => {
    useClock();
    startHandler = n => (n === 1 ? json(503, { ok: false, error: SAVE_MESSAGE }) : json(200, { ok: true, state: startedState }));
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain(SERVER_WHY));
    expect(notice(r)).not.toContain(TIMER_LINE);
    expect(pageText(r)).not.toContain(SAVE_MESSAGE);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(2);
  });

  it("no answer, then START_BUSY: the busy notice, but never the timer line (the lost first try may have started the attempt)", async () => {
    useClock();
    startHandler = n => (n === 1 ? Promise.reject(new TypeError("Failed to fetch")) : n === 2 ? busy() : json(200, { ok: true, state: startedState }));
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("لم يصل رد الخادم"));
    for (let i = 0; i < 10 && startCalls < 2; i++) await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    await waitFor(() => expect(notice(r)).toContain(BUSY_WHY));
    expect(notice(r)).not.toContain(TIMER_LINE);
    for (let i = 0; i < 10 && startCalls < 3; i++) await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(3);
  });

  it("no answer through every retry: the network's own message at the end, never a text about the server or classmates", async () => {
    useClock();
    startHandler = () => Promise.reject(new TypeError("Failed to fetch"));
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("لم يصل رد الخادم"));
    for (let i = 0; i < 60 && !errorText(r); i++) await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    await waitFor(() => expect(errorText(r)).toContain("تعذر الاتصال بالخادم"));
    expect(startCalls).toBe(9);
    expect(errorText(r)).not.toContain(START_FAILED_TEXT);
    expect(errorText(r)).not.toContain(START_BUSY_TEXT);
  });

  it("START_BUSY while the page's state already has a live attempt («متابعة المحاولة»): never the timer line — it IS running", async () => {
    useClock();
    subGetHandler = () => json(200, { ok: true, state: startedState });
    startHandler = n => (n === 1 ? busy() : json(200, { ok: true, state: startedState }));
    const r = mount();
    fireEvent.click(await r.findByText("متابعة المحاولة"));
    await waitFor(() => expect(notice(r)).toContain(BUSY_WHY));
    expect(notice(r)).not.toContain(TIMER_LINE);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(2);
  });

  it("a start inside the late window (the due date passed, the late cutoff ahead) is retried: the bound is the late cutoff", async () => {
    useClock();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const lateState = { ...preStartState, effectiveDueAt: "2026-01-01T09:59:00.000Z", lateWindow: { active: true, until: "2026-01-01T11:00:00.000Z", deductionPercent: 10 } };
    subGetHandler = () => json(200, { ok: true, state: lateState });
    startHandler = n => (n <= 2 ? busy() : json(200, { ok: true, state: { ...startedState, lateWindow: lateState.lateWindow, effectiveDueAt: lateState.effectiveDueAt } }));
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    for (let i = 0; i < 10 && startCalls < 3; i++) await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(3);
    expect(errorText(r)).toBe("");
  });

  it("503 then 409: the 409 is never retried, even after a 5xx; it keeps its reconciliation and the notice ends", async () => {
    useClock();
    startHandler = n => (n === 1 ? busy() : json(409, { ok: false, error: "لا توجد محاولة إضافية متاحة." }));
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await waitFor(() => expect(errorText(r)).toContain("لا توجد محاولة إضافية متاحة."));
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(startCalls).toBe(2);
    expect(subGetCalls).toBe(2);                                          // mount + the 409 reconciliation read
    expect(notice(r)).toBe("");
  });

  it("two presses before the page re-renders start ONE chain (the double-start guard), never two", async () => {
    useClock();
    startHandler = n => (n === 1 ? busy() : json(200, { ok: true, state: startedState }));
    const r = mount();
    const button = await r.findByText("بدء المحاولة") as HTMLButtonElement;
    await act(async () => { button.click(); button.click(); });          // both clicks land before React disables the button
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    await r.findByText("سؤال الجرس السري");
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(startCalls).toBe(2);                                           // one first try + one retry, a single chain
  });
});

describe("EX-17 — what is NOT retried, and what stops a retry", () => {
  it("a 403 (or any other 4xx) is shown at once, never retried", async () => {
    useClock();
    startHandler = () => json(403, { ok: false, error: "الواجب غير متاح حاليًا." });
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(errorText(r)).toContain("الواجب غير متاح حاليًا."));
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(startCalls).toBe(1);
    expect(notice(r)).toBe("");
  });

  it("a 409 keeps its reconciliation (the authoritative read), never an automatic retry", async () => {
    useClock();
    startHandler = () => json(409, { ok: false, error: "لا توجد محاولة إضافية متاحة." });
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(errorText(r)).toContain("لا توجد محاولة إضافية متاحة."));
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(startCalls).toBe(1);
    expect(subGetCalls).toBe(2);                                          // mount + the 409 reconciliation read
  });

  it("closing the page while a retry waits: nothing more is sent", async () => {
    useClock();
    startHandler = () => busy();
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    r.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
    expect(startCalls).toBe(1);
  });

  it("going offline while a retry waits: nothing is sent offline; the connection message and the button", async () => {
    useClock();
    startHandler = () => busy();
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await waitFor(() => expect(notice(r)).toContain("يبدأ الامتحان الآن…"));
    await act(async () => { setNavigatorOnline(false); window.dispatchEvent(new Event("offline")); });
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    await waitFor(() => expect(errorText(r)).toContain("تعذر الاتصال بالخادم"));
    expect(startCalls).toBe(1);
    expect((r.getByText("بدء المحاولة") as HTMLButtonElement).disabled).toBe(false);
  });

  it("a normal start (200 at once) is unchanged: one request, no notice, the questions open", async () => {
    const r = mount();
    fireEvent.click(await r.findByText("بدء المحاولة"));
    await r.findByText("سؤال الجرس السري");
    expect(startCalls).toBe(1);
    expect(examCalls).toBe(1);
    expect(notice(r)).toBe("");
    expect(errorText(r)).toBe("");
  });
});

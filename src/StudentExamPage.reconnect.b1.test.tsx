// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";

// B1 — recovering unsaved exam answers when the connection returns. The reconnect recovery reads the AUTHORITATIVE state first and
// saves the latest answers only while the server still reports the same writable attempt (#8). These tests drive the real page with
// a scripted fetch whose every read and write can be held, failed or answered late, and check the requests (count and content), the
// simulated server draft and what the student sees:
// - a failed reconnect check (the read) with unsaved answers is retried automatically (1 s, 2 s, 4 s); while every retry fails it sends
//   nothing, and once they are exhausted it offers «إعادة محاولة الحفظ», which saves the latest answer once (before: the page stayed
//   on «تغييرات غير محفوظة» with no retry and no automatic save);
// - a reconnect before the autosave debounce fired: the snapshot composed offline is not sent before the check answers (before: it was
//   sent unchecked, and a successful check sent the same answers a second time);
// - an answer changed while the check is in flight is saved once, at its newest value (before: twice);
// - a failure of a superseded check, or of a check whose attempt context was replaced, never shows the retry;
// - "online" alone never shows «تم الحفظ».

const START = "2026-01-01T10:00:00.000Z";
const SERVER_NOW = "2026-01-01T10:30:00.000Z";
const base = {
  attemptsUsed: 0, allowedAttempts: 2, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "",
  durationMinutes: 0, timed: false, attemptModelVersion: 0, requiresStart: false, serverNow: SERVER_NOW,
  activeAttempt: null as null | Record<string, unknown>, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: false, canWrite: true, draftAnswers: {}, draftSavedAt: "", draftRevision: 0, latestResult: null, attempts: []
};
type Mode = "legacy" | "untimed" | "timed";
const MODES: Mode[] = ["legacy", "untimed", "timed"];
function stateFor(mode: Mode, attemptNumber = 1, startedAt = START): Record<string, unknown> {
  if (mode === "legacy") return { ...base };
  const timed = mode === "timed";
  return { ...base, attemptModelVersion: 2, requiresStart: true, timed, durationMinutes: timed ? 60 : 0,
    activeAttempt: { attemptNumber, startedAt, endsAt: timed ? "2026-01-01T11:30:00.000Z" : "", status: "started", attemptEpoch: 1 },
    effectiveAttemptEndsAt: timed ? "2026-01-01T11:30:00.000Z" : "" };
}
const exam = { title: "امتحان", metadata: {}, presentationTheme: "classic",
  sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: [{ examQuestionId: "q1", presentationType: "shortAnswer", text: "السؤال", marks: 10 }] }] };
const assignmentFor = (mode: Mode) => ({ assignmentId: "asg1", title: "واجب", instructions: "", openAt: "", dueAt: "", effectiveDueAt: "", maxAttempts: 2,
  durationMinutes: mode === "timed" ? 60 : 0, requiresStart: false, timed: false, questionCount: 1, totalMarks: 10, exam });

type Deferred = { promise: Promise<Response>; resolve: (r: Response) => void; reject: (e: unknown) => void };
function deferred(): Deferred {
  let resolve: (r: Response) => void = () => {}, reject: (e: unknown) => void = () => {};
  const promise = new Promise<Response>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
const outage = () => new TypeError("synthetic outage");

// The simulated server: one draft with a revision; reads and writes are scripted per call.
let server: Record<string, unknown>;
let reads: Array<"ok" | "fail" | Deferred> = [], readCount = 0, saves: Array<Record<string, unknown>> = [], log: string[] = [];
let writes: Array<"ok" | "fail"> = [], finalized: Record<string, unknown> | null = null, finalizeGate: Deferred | null = null;
const serverRead = () => response(200, { ok: true, state: server });
function installFetch() {
  reads = []; readCount = 0; saves = []; log = []; writes = []; finalized = null; finalizeGate = null;
  (globalThis as { fetch?: unknown }).fetch = vi.fn((url: string, init?: RequestInit) => {
    const method = (init && init.method) || "GET";
    if (!url.includes("/api/student-submission/")) return Promise.resolve(response(404, { ok: false, error: "nf" }));
    if (method === "GET") {
      readCount++; log.push("get");
      const next = reads.shift() ?? "ok";
      if (next === "ok") return Promise.resolve(serverRead());
      if (next === "fail") return Promise.reject(outage());
      return next.promise;
    }
    const b = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
    if (b.action === "finalizeTimedOutAttempt") {
      // The time-up finalize grades the SERVER draft (the page never uploads answers after the deadline).
      log.push("finalize"); finalized = server.draftAnswers as Record<string, unknown>;
      const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false, timedOut: true };
      server = { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] };
      const answer = response(200, { ok: true, result, state: server });
      return finalizeGate ? finalizeGate.promise.then(() => answer) : Promise.resolve(answer);   // a test may hold the finalize
    }
    if (b.action !== "saveDraft") return Promise.resolve(response(400, { ok: false, error: "unexpected" }));
    if (writes.shift() === "fail") { log.push("save-fail"); return Promise.reject(outage()); }
    saves.push(b); log.push("save:" + JSON.stringify(b.answers));
    const revision = Number(server.draftRevision) + 1;
    server = { ...server, draftAnswers: b.answers, draftRevision: revision, draftSavedAt: "2026-01-01T10:31:0" + Math.min(saves.length, 9) + ".000Z" };
    return Promise.resolve(response(200, { ok: true, savedAt: server.draftSavedAt, draftRevision: revision, serverNow: SERVER_NOW }));
  }) as unknown as typeof fetch;
}
const setNavigatorOnline = (v: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, value: v });
const goOffline = () => { setNavigatorOnline(false); window.dispatchEvent(new Event("offline")); };
const goOnline = () => { setNavigatorOnline(true); window.dispatchEvent(new Event("online")); };
const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));
function mount(mode: Mode) {
  return render(<StudentExamPage token="t" assignment={assignmentFor(mode) as never} studentName="أحمد" className="ص" onBack={() => {}} onLogout={() => {}} />);
}
type Mounted = ReturnType<typeof mount>;
const area = (r: Mounted) => r.container.querySelector("textarea") as HTMLTextAreaElement;
const saveLabel = (r: Mounted) => r.container.querySelector(".iex-progress .iex-save-state")?.textContent || "";
// The page's one retry button is in the sticky bar's save chip (B1 review fix); the card's status keeps the label.
const retryButton = (r: Mounted) => r.container.querySelector(".iex-retry-save") as HTMLButtonElement | null;
const barChip = (r: Mounted) => r.container.querySelector("header.iex-topbar [data-testid='topbar-save']") as HTMLElement | null;
// A positive record of everything the page showed (instead of a short sleep before a "never shown" assertion): every node added
// and every text change is inspected as it happens, so a retry button or an error that appears and disappears is still caught.
function watchPage(r: Mounted) {
  const seen = { retryButton: false, texts: [] as string[] };
  const inspect = (n: Node) => {
    if (n instanceof Element && (n.matches(".iex-retry-save") || n.querySelector(".iex-retry-save"))) seen.retryButton = true;
    if (n.textContent) seen.texts.push(n.textContent);
  };
  const mo = new MutationObserver(records => records.forEach(rec => { rec.addedNodes.forEach(inspect); if (rec.type === "characterData") inspect(rec.target); }));
  mo.observe(r.container, { subtree: true, childList: true, characterData: true });
  return { seen, stop: () => { mo.takeRecords().forEach(rec => rec.addedNodes.forEach(inspect)); mo.disconnect(); return seen; },
    showed: (text: string) => seen.texts.some(t => t.includes(text)) };
}
const savedValues = () => saves.map(s => ((s.answers as Record<string, { value?: string }>).q1 || {}).value);
async function ready(mode: Mode) {
  const r = mount(mode);
  await r.findByPlaceholderText("اكتب إجابتك هنا...");
  await waitFor(() => expect(readCount).toBe(1));
  return r;
}
// Offline, the student types; the autosave debounce (800 ms) passes and is skipped offline (no request).
async function typeOffline(r: Mounted, value: string, waitDebounce = true) {
  goOffline();
  fireEvent.change(area(r), { target: { value } });
  if (waitDebounce) await sleep(900);
  expect(saves.length).toBe(0);
}
function warnsBeforeUnload() {
  const e = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  setNavigatorOnline(true);
  installFetch();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); setNavigatorOnline(true); });

// The automatic retries of the check are driven by a faked clock (it advances on its own; the back-off is skipped over explicitly).
const useClock = () => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
// The check fails on every automatic retry too (1 s, 2 s, 4 s): only then is the error and its button shown.
async function exhaustChecks(r: Mounted, readsBefore: number) {
  await waitFor(() => expect(readCount).toBe(readsBefore + 1));
  for (const [i, ms] of [1000, 2000, 4000].entries()) {
    expect(retryButton(r)).toBeNull();
    await vi.advanceTimersByTimeAsync(ms);
    await waitFor(() => expect(readCount).toBe(readsBefore + 2 + i));
  }
  await waitFor(() => expect(retryButton(r)).not.toBeNull());
}
describe("B1 — a failed reconnect check offers the retry and never writes", () => {
  afterEach(() => { vi.useRealTimers(); });
  for (const mode of MODES) {
    it(mode + ": after the automatic retries fail, the retry appears, nothing is sent, the answer stays; the retry checks then saves the latest answer once", async () => {
      useClock();
      server = stateFor(mode);
      const r = await ready(mode);
      await typeOffline(r, "إجابة 42");
      reads.push("fail", "fail", "fail", "fail");
      goOnline();
      await exhaustChecks(r, 1);
      expect(saveLabel(r)).toContain("تعذر حفظ التغييرات");
      expect(saveLabel(r)).not.toContain("تم الحفظ");                 // "online" is never proof of a save
      expect(saves.length).toBe(0);
      expect(area(r).value).toBe("إجابة 42");
      expect(warnsBeforeUnload()).toBe(true);
      fireEvent.click(retryButton(r)!);
      await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
      expect(log.slice(-2)).toEqual(["get", "save:" + JSON.stringify({ q1: { kind: "text", value: "إجابة 42" } })]);   // the check precedes the write
      expect(savedValues()).toEqual(["إجابة 42"]);
      expect((server.draftAnswers as Record<string, { value: string }>).q1.value).toBe("إجابة 42");
      expect(retryButton(r)).toBeNull();
      expect(warnsBeforeUnload()).toBe(false);
    });
  }

  it("a manual retry whose checks fail again is retried automatically again, keeps the answer and still sends nothing", async () => {
    useClock();
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "مسودة");
    reads.push(...Array<"fail">(8).fill("fail"));
    goOnline();
    await exhaustChecks(r, 1);
    fireEvent.click(retryButton(r)!);
    await waitFor(() => expect(saveLabel(r)).toContain("تتم إعادة المحاولة"));
    await exhaustChecks(r, 5);
    expect(readCount).toBe(9);
    expect(saves.length).toBe(0);
    expect(area(r).value).toBe("مسودة");
  });
});

describe("B1 — a failed check without anything to recover", () => {
  it("nothing unsaved: no error, and a later edit is plain «تغييرات غير محفوظة» (no retry) until its own save", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const page = watchPage(r);
    goOffline();
    reads.push("fail");
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    fireEvent.change(area(r), { target: { value: "بعد" } });
    expect(saveLabel(r)).toContain("تغييرات غير محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["بعد"]);
    expect(readCount).toBe(2);                                          // a failed check with nothing unsaved is not retried
    page.stop();
    expect(page.seen.retryButton).toBe(false);                          // never, at any moment
    expect(page.showed("تعذر")).toBe(false);
  });

  it("a check that fails after the connection dropped again stays offline; the next reconnect starts without a stale error", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    await typeOffline(r, "متقطع");
    const first = deferred(), second = deferred();
    reads.push(first, second);
    const page = watchPage(r);
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    goOffline();
    first.reject(outage());
    await waitFor(() => expect(saveLabel(r)).toContain("غير متصل"));
    goOnline();
    await waitFor(() => expect(readCount).toBe(3));
    second.resolve(serverRead());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["متقطع"]);
    expect(readCount).toBe(3);                                          // the old check's failure scheduled no retry
    page.stop();
    expect(page.seen.retryButton).toBe(false);                          // no error from the old check, at any moment
    expect(page.showed("تعذر")).toBe(false);
  });
});

// Review fix 1 (found by repetition of the test above: about 1 run in 60 stayed on «تغييرات غير محفوظة» after a successful check) —
// the online flag the save path reads (onlineRef) was ALSO written by an effect from the rendered `online` state. When the connection
// returned right after the offline state was rendered, that render's effect ran after the "online" event and set the flag back to
// offline; a save started in that window returned as if offline — no write, no retry. Here the window is hit on purpose: the
// "online" event is sent the moment the offline label is committed (a MutationObserver callback, before that render's effects), and
// the check is answered only after React's next task.
describe("B1 review fix — the online flag is never overwritten by an older render", () => {
  for (const mode of MODES) {
    it(mode + ": reconnect the moment the offline state is shown: the successful check saves the answer", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      await typeOffline(r, "نافذة");
      const first = deferred(), second = deferred();
      reads.push(first, second);
      goOnline();                                                       // check A, held
      await waitFor(() => expect(saveLabel(r)).toContain("تغييرات غير محفوظة"));
      await act(async () => {});                                        // the online render's effects have run
      let reconnected = false;
      const mo = new MutationObserver(() => {
        if (reconnected || !saveLabel(r).includes("غير متصل")) return;
        reconnected = true;
        goOnline();                                                     // check B, before the offline render's effects
        setImmediate(() => second.resolve(serverRead()));               // answered after React's next task
      });
      mo.observe(r.container, { subtree: true, childList: true, characterData: true });
      goOffline();
      first.reject(outage());
      await waitFor(() => expect(reconnected).toBe(true));
      mo.disconnect();
      await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"), { timeout: 3000 });
      expect(savedValues()).toEqual(["نافذة"]);
    });
  }
});

describe("B1 — a reconnect before the autosave debounce", () => {
  afterEach(() => { vi.useRealTimers(); });
  for (const mode of MODES) {
    it(mode + ": a transient check failure: the snapshot composed offline is not sent before a successful check; the automatic retry saves it once, without a click", async () => {
      useClock();
      server = stateFor(mode);
      const r = await ready(mode);
      await typeOffline(r, "سريع", false);                            // the debounce has not fired yet
      reads.push("fail");
      goOnline();
      await waitFor(() => expect(readCount).toBe(2));
      await vi.advanceTimersByTimeAsync(900);                           // past the debounce, before the check's first retry
      expect(saves.length).toBe(0);
      expect(saveLabel(r)).toContain("تتم إعادة المحاولة");
      await vi.advanceTimersByTimeAsync(200);
      await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
      expect(log.slice(1)).toEqual(["get", "get", "save:" + JSON.stringify({ q1: { kind: "text", value: "سريع" } })]);
      expect(retryButton(r)).toBeNull();
    });

    it(mode + ": a successful check: exactly ONE save of the answer", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      await typeOffline(r, "سريع", false);
      goOnline();
      await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
      await sleep(1000);                                                // past the debounce
      expect(savedValues()).toEqual(["سريع"]);
      expect(log.indexOf("get", 1)).toBeLessThan(log.findIndex(c => c.startsWith("save")));
    });
  }

  it("a slow check (answered after the debounce): nothing is sent before it answers, then one save", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    await typeOffline(r, "بطيء", false);
    const slow = deferred();
    reads.push(slow);
    goOnline();
    await sleep(1150);
    expect(saves.length).toBe(0);                                       // no write before the check
    slow.resolve(serverRead());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    await sleep(100);
    expect(savedValues()).toEqual(["بطيء"]);
  });
});

describe("B1 — the answer changes while the check is in flight", () => {
  it("the newest answer is saved once; the older one is never sent", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "قديم");
    const check = deferred();
    reads.push(check);
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    fireEvent.change(area(r), { target: { value: "جديد" } });
    check.resolve(serverRead());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    await sleep(1000);                                                  // the edit's own debounce has passed
    expect(savedValues()).toEqual(["جديد"]);
    expect(area(r).value).toBe("جديد");
  });
});

describe("B1 — stale outcomes of the reconnect check", () => {
  it("a failure of a superseded check shows no retry while the newer check runs; the newer one saves", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "أولى");
    const older = deferred(), newer = deferred();
    reads.push(older, newer);
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    goOffline(); goOnline();                                            // the connection flaps: a second check starts
    await waitFor(() => expect(readCount).toBe(3));
    const page = watchPage(r);
    older.reject(outage());
    newer.resolve(serverRead());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["أولى"]);
    expect(readCount).toBe(3);                                          // the superseded failure scheduled no retry
    page.stop();
    expect(page.seen.retryButton).toBe(false);                          // the newer check decides
    expect(page.showed("تعذر")).toBe(false);
  });

  it("a check overtaken by a newer read (a visibility resync answered first) still saves, on that newer state", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    await typeOffline(r, "متأخر");
    const check = deferred();
    reads.push(check);
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    document.dispatchEvent(new Event("visibilitychange"));             // a newer read, answered at once and applied
    await waitFor(() => expect(readCount).toBe(3));
    await sleep(50);                                                    // an ordering point (the newer read is applied first), not a wait before a negative assertion
    check.resolve(serverRead());                                        // the older check answers last: dropped as stale
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["متأخر"]);
  });

  it("a late failure of a check whose attempt was replaced meanwhile shows no retry on the new attempt", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "المحاولة الأولى");
    const check = deferred();
    reads.push(check);
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    // Another tab submitted attempt 1 and started attempt 2: a visibility resync adopts it (the old answers are discarded).
    server = { ...stateFor("untimed", 2, "2026-01-01T12:00:00.000Z"), attemptsUsed: 1, draftAnswers: { q1: { kind: "text", value: "خادم 2" } } };
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(area(r).value).toBe("خادم 2"));
    const page = watchPage(r);
    fireEvent.change(area(r), { target: { value: "تعديل 2" } });       // unsaved work on attempt 2, its own autosave pending
    check.reject(outage());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["تعديل 2"]);
    expect(saves[0].expectedAttemptNumber).toBe(2);
    expect(readCount).toBe(3);                                          // the old context's failure scheduled no retry
    page.stop();
    expect(page.seen.retryButton).toBe(false);
    expect(page.showed("تعذر")).toBe(false);
  });
});

// Review fix 1 — a failed reconnect check is retried AUTOMATICALLY (1 s, 2 s, 4 s) before the error and its button appear, so a
// transient failure right after the connection returns never leaves the answers unsaved (before: only the button, and a timed
// attempt that ended before the student pressed it was finalized without them). The clock is faked (and advances on its own) so the
// back-off and the deadline are reached without waiting for them.
describe("B1 review fix — the reconnect check is retried automatically", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("timed: reconnect inside the debounce, ONE transient check failure, no click: the answer is saved and is in the finalized draft", async () => {
    useClock();
    const ends = new Date(Date.parse(SERVER_NOW) + 6000).toISOString();
    server = { ...stateFor("timed"), activeAttempt: { attemptNumber: 1, startedAt: START, endsAt: ends, status: "started", attemptEpoch: 1 }, effectiveAttemptEndsAt: ends };
    const r = await ready("timed");
    await typeOffline(r, "سريع", false);
    reads.push("fail");
    goOnline();
    await vi.advanceTimersByTimeAsync(1100);                            // the first automatic retry of the check
    await vi.advanceTimersByTimeAsync(7000);                            // past the deadline; nobody pressed anything
    await waitFor(() => expect(log).toContain("finalize"));
    expect(finalized).toEqual({ q1: { kind: "text", value: "سريع" } });   // graded WITH the answer typed offline
    expect(log.slice(1)).toEqual(["get", "get", "save:" + JSON.stringify({ q1: { kind: "text", value: "سريع" } }), "finalize"]);
    expect(savedValues()).toEqual(["سريع"]);
  });

  it("untimed, flaky: the check fails once and the first write fails too: saved without a click, never written before a successful check", async () => {
    useClock();
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "متذبذب", false);
    reads.push("fail");
    writes.push("fail");
    goOnline();
    await waitFor(() => expect(log.slice(1)).toEqual(["get"]));
    expect(saveLabel(r)).not.toContain("تم الحفظ");
    await vi.advanceTimersByTimeAsync(1100);                            // check retried → ok → write fails → the write's own retry
    await vi.advanceTimersByTimeAsync(2500);                            // (B2: about 2 s after the failure, jittered ×0.8–1.2)
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(log.slice(1)).toEqual(["get", "get", "save-fail", "save:" + JSON.stringify({ q1: { kind: "text", value: "متذبذب" } })]);
    expect((server.draftAnswers as Record<string, { value: string }>).q1.value).toBe("متذبذب");
    expect(retryButton(r)).toBeNull();
    fireEvent.change(area(r), { target: { value: "بعدها" } });        // the check's retrying state ended with it:
    expect(saveLabel(r)).toContain("تغييرات غير محفوظة");             // a new edit is plain pending, not «تتم إعادة المحاولة»
  });

  it("the check keeps failing: «تعذر الحفظ — تتم إعادة المحاولة...» while it is retried 3 times (1 s, 2 s, 4 s); only then the error and its button", async () => {
    useClock();
    server = stateFor("legacy");
    const r = await ready("legacy");
    await typeOffline(r, "مستمر", false);
    reads.push("fail", "fail", "fail", "fail");
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    await waitFor(() => expect(saveLabel(r)).toContain("تتم إعادة المحاولة"));
    expect(retryButton(r)).toBeNull();
    await vi.advanceTimersByTimeAsync(1000); await waitFor(() => expect(readCount).toBe(3));
    expect(retryButton(r)).toBeNull();
    await vi.advanceTimersByTimeAsync(2000); await waitFor(() => expect(readCount).toBe(4));
    expect(retryButton(r)).toBeNull();
    await vi.advanceTimersByTimeAsync(4000); await waitFor(() => expect(readCount).toBe(5));
    await waitFor(() => expect(retryButton(r)).not.toBeNull());
    expect(saveLabel(r)).toContain("تعذر حفظ التغييرات");
    await vi.advanceTimersByTimeAsync(20000);
    expect(readCount).toBe(5);                                          // bounded: nothing more until the student acts
    expect(saves.length).toBe(0);
    fireEvent.click(retryButton(r)!);
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["مستمر"]);
  });

  it("a superseded recovery's pending retry stops, and never clears the newer recovery's «تتم إعادة المحاولة»", async () => {
    useClock();
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "متتابع", false);
    reads.push("fail", "fail");                                        // check A fails, then check B fails; B's retry succeeds
    goOnline();                                                         // check A (read 2): fails, its retry waits 1 s
    await waitFor(() => expect(saveLabel(r)).toContain("تتم إعادة المحاولة"));
    await vi.advanceTimersByTimeAsync(500);
    goOffline(); goOnline();                                            // the connection flaps: check B (read 3) fails, waits 1 s
    await waitFor(() => expect(readCount).toBe(3));
    await vi.advanceTimersByTimeAsync(600);                             // A's back-off ended (B's has not)
    await act(async () => {});                                          // whatever A did is drawn before the label is read
    expect(readCount).toBe(3);                                          // A, superseded, did not read again
    expect(saveLabel(r)).toContain("تتم إعادة المحاولة");             // nor cleared B's retrying state
    expect(saves.length).toBe(0);
    await vi.advanceTimersByTimeAsync(500);                             // B's retry (read 4) succeeds and saves once
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(readCount).toBe(4);
    expect(savedValues()).toEqual(["متتابع"]);
  });

  it("timed: the deadline passes while the check waits for its retry: the retry stops during the time-up finalize (no read while it runs)", async () => {
    useClock();
    const ends = new Date(Date.parse(SERVER_NOW) + 1500).toISOString();
    server = { ...stateFor("timed"), activeAttempt: { attemptNumber: 1, startedAt: START, endsAt: ends, status: "started", attemptEpoch: 1 }, effectiveAttemptEndsAt: ends };
    const r = await ready("timed");
    finalizeGate = deferred();                                          // the finalize request is held until released below
    await typeOffline(r, "متأخر جدًا", false);
    reads.push("fail", "fail", "fail", "fail");
    goOnline();                                                         // the check fails; retries at 1 s and 3 s
    await waitFor(() => expect(readCount).toBe(2));
    await vi.advanceTimersByTimeAsync(1100);                            // the first retry (read 3) fails too
    await waitFor(() => expect(readCount).toBe(3));
    await vi.advanceTimersByTimeAsync(1000);                            // past the deadline: the time-up finalize starts and is held
    await waitFor(() => expect(log).toContain("finalize"));
    const readsAtFinalize = readCount;
    await vi.advanceTimersByTimeAsync(3000);                            // the check's second retry was due meanwhile
    expect(readCount).toBe(readsAtFinalize);                            // it did not run while the attempt was being finalized
    expect(saves.length).toBe(0);                                       // and nothing was written after the deadline
    finalizeGate.resolve(response(200, {}));
    await waitFor(() => expect(r.container.querySelector("textarea")).toBeNull());
    expect(readCount).toBe(readsAtFinalize);
  });

  it("no automatic retry continues after the connection drops again, nor after another attempt was adopted", async () => {
    useClock();
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "أ", false);
    reads.push("fail");
    goOnline();
    await waitFor(() => expect(saveLabel(r)).toContain("تتم إعادة المحاولة"));
    goOffline();
    await vi.advanceTimersByTimeAsync(10000);
    expect(readCount).toBe(2);                                          // the pending retry stopped offline
    expect(saveLabel(r)).toContain("غير متصل");
    reads.push("fail");
    goOnline();                                                         // a new recovery: fails, schedules its own retry
    await waitFor(() => expect(readCount).toBe(3));
    await waitFor(() => expect(saveLabel(r)).toContain("تتم إعادة المحاولة"));
    server = { ...stateFor("untimed", 2, "2026-01-01T12:00:00.000Z"), attemptsUsed: 1, draftAnswers: { q1: { kind: "text", value: "خادم 2" } } };
    document.dispatchEvent(new Event("visibilitychange"));             // attempt 2 adopted (a new save context)
    await waitFor(() => expect(area(r).value).toBe("خادم 2"));
    await vi.advanceTimersByTimeAsync(10000);
    expect(readCount).toBe(4);                                          // only the visibility read: the old context's retry stopped
    expect(saves.length).toBe(0);
    expect(saveLabel(r)).toContain("تم الحفظ");
    expect(retryButton(r)).toBeNull();
  });
});

// B1 review fix (Phase E defect 1) — the save problem stays in view: the sticky bar carries a chip with the canonical label while
// answers are not reaching the server, and the page's ONE retry button once the automatic retries are exhausted.
describe("B1 review fix — the save problem is shown in the sticky bar", () => {
  afterEach(() => { vi.useRealTimers(); });
  for (const mode of MODES) {
    it(mode + ": offline → retrying → error (with the one retry button) → saved (no chip)", async () => {
      useClock();
      server = stateFor(mode);
      const r = await ready(mode);
      expect(barChip(r)).toBeNull();                                    // nothing while everything is saved
      await typeOffline(r, "شريط", false);
      await waitFor(() => expect(barChip(r)?.textContent).toBe("غير متصل — توجد تغييرات لم تصل إلى الخادم"));
      expect(barChip(r)!.className).toContain("is-offline");
      expect(retryButton(r)).toBeNull();                                // no doomed button offline
      reads.push("fail", "fail", "fail", "fail");
      goOnline();
      await waitFor(() => expect(barChip(r)?.textContent).toBe("تعذر الحفظ — تتم إعادة المحاولة..."));
      expect(barChip(r)!.className).toContain("is-retrying");
      await exhaustChecks(r, 1);
      expect(barChip(r)!.className).toContain("is-error");
      expect(barChip(r)!.textContent).toContain("تعذر حفظ التغييرات");
      expect(r.container.querySelectorAll(".iex-retry-save").length).toBe(1);   // moved, never doubled
      expect(barChip(r)!.contains(retryButton(r))).toBe(true);
      expect(r.getAllByRole("button", { name: "إعادة محاولة الحفظ" })).toHaveLength(1);
      expect(barChip(r)!.hasAttribute("aria-live")).toBe(false);       // the page's single announcer speaks, not the chip
      expect(r.container.querySelectorAll(".iex-save-state").length).toBe(1);   // the card keeps the one save-state rendering
      fireEvent.click(retryButton(r)!);
      await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
      expect(barChip(r)).toBeNull();
      expect(savedValues()).toEqual(["شريط"]);
    });
  }
});

// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { copyBinding, copyOwner } from "./student/exam/deviceBinding";
import { render, cleanup, fireEvent, waitFor, act, within } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";

// B2 — automatic retry of a failed answer save (docs/enterprise-exam-save-auto-retry-b2.md). The real page against a scripted fetch
// whose every write can fail on the network, answer 5xx / 409, be applied with its response lost, or be held. The clock is faked
// (it advances on its own; the back-offs are skipped over explicitly) and Math.random is pinned to 0.5, so the jitter is zero and
// the retries come exactly 2 s, 5 s, 10 s and 20 s after the failure they follow (saveRetry.b2.test.ts covers the jitter bounds).
// Each test checks the requests (count, order, time, content), the simulated server draft and what the student sees.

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
function stateFor(mode: Mode, endsInMs = 3600000): Record<string, unknown> {
  if (mode === "legacy") return { ...base };
  const timed = mode === "timed", ends = timed ? new Date(Date.parse(SERVER_NOW) + endsInMs).toISOString() : "";
  return { ...base, attemptModelVersion: 2, requiresStart: true, timed, durationMinutes: timed ? 60 : 0,
    activeAttempt: { attemptNumber: 1, startedAt: START, endsAt: ends, status: "started", attemptEpoch: 1 }, effectiveAttemptEndsAt: ends };
}
const q = (id: string, text: string) => ({ examQuestionId: id, presentationType: "shortAnswer", text, marks: 10 });
const examOf = (two: boolean) => ({ title: "امتحان", metadata: {}, presentationTheme: "classic",
  sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: two ? [q("q1", "السؤال الأول"), q("q2", "السؤال الثاني")] : [q("q1", "السؤال")] }] });
const assignmentFor = (mode: Mode, two = false) => ({ assignmentId: "asg1", title: "واجب", instructions: "", openAt: "", dueAt: "", effectiveDueAt: "", maxAttempts: 2,
  durationMinutes: mode === "timed" ? 60 : 0, requiresStart: false, timed: false, questionCount: two ? 2 : 1, totalMarks: two ? 20 : 10, exam: examOf(two) });

type Deferred = { promise: Promise<Response>; resolve: (r: Response) => void; reject: (e: unknown) => void };
function deferred(): Deferred {
  let resolve: (r: Response) => void = () => {}, reject: (e: unknown) => void = () => {};
  const promise = new Promise<Response>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: () => "" } }) as unknown as Response;
const outage = () => new TypeError("synthetic outage");

// The simulated server: one draft with a revision (QA-8: a write composed from an older revision is refused 409 DRAFT_STALE).
// A write outcome: "ok" | "fail" (no answer: the network) | "lost" (applied, then the response is lost) | an HTTP status (5xx: the
// server failed; 409: the attempt changed) | a Deferred (held). With nothing scripted a write is applied.
type WriteOutcome = "ok" | "fail" | "lost" | number | Deferred;
type Req = { kind: string; at: number; token: string; value?: string; values?: Record<string, string | undefined>; attempt?: unknown };
let server: Record<string, unknown>;
let reads: Array<"ok" | "fail" | Deferred> = [], writes: WriteOutcome[] = [], reqs: Req[] = [], finalized: Record<string, unknown> | null = null;
let submitted: Record<string, unknown> | null = null;
// Review Fix 1: a request of this kind may be held (pause / exit / submit), and the time-up finalize may be refused (5xx).
let holds: Record<string, Deferred> = {}, finalizeStatuses: number[] = [];
const valuesOf = (answers: unknown) => Object.fromEntries(Object.entries((answers || {}) as Record<string, { value?: string }>).map(([k, v]) => [k, v && v.value]));
function apply(b: Record<string, unknown>) {
  const revision = Number(server.draftRevision) + 1;
  server = { ...server, draftAnswers: b.answers, draftRevision: revision, draftSavedAt: "2026-01-01T10:3" + Math.min(revision, 9) + ":0" + Math.min(revision, 9) + ".000Z" };
  return response(200, { ok: true, savedAt: server.draftSavedAt, draftRevision: revision, serverNow: SERVER_NOW });
}
function installFetch() {
  reads = []; writes = []; reqs = []; finalized = null; submitted = null; holds = {}; finalizeStatuses = [];
  (globalThis as { fetch?: unknown }).fetch = vi.fn((url: string, init?: RequestInit) => {
    const method = (init && init.method) || "GET", at = performance.now(), token = new Headers(init?.headers || {}).get("x-student-token") || "";
    if (!url.includes("/api/student-submission/")) return Promise.resolve(response(404, { ok: false, error: "nf" }));
    if (method === "GET") {
      reqs.push({ kind: "get", at, token });
      const next = reads.shift() ?? "ok";
      if (next === "ok") return Promise.resolve(response(200, { ok: true, state: server }));
      if (next === "fail") return Promise.reject(outage());
      return next.promise;
    }
    const b = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
    if (b.action === "finalizeTimedOutAttempt") {
      reqs.push({ kind: "finalize", at, token });
      const refused = finalizeStatuses.shift();
      if (refused) return Promise.resolve(response(refused, { ok: false, error: "تعذر إنهاء المحاولة." }));
      finalized = server.draftAnswers as Record<string, unknown>;   // the time-up finalize grades the SERVER draft
      const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false, timedOut: true };
      server = { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] };
      return Promise.resolve(response(200, { ok: true, result, state: server }));
    }
    if (b.action === "submit") {
      reqs.push({ kind: "submit", at, token, values: valuesOf(b.answers) });
      if (holds.submit) return holds.submit.promise;
      submitted = b.answers as Record<string, unknown>;
      const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false };
      server = { ...server, activeAttempt: null, canWrite: server.attemptModelVersion ? false : true, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] };
      return Promise.resolve(response(200, { ok: true, result, state: server }));
    }
    if (b.action === "pauseAttempt" || b.action === "finalizeIntegrityExit") {
      // a pause carries the answers; an exit grades the SERVER draft, recorded as it was when the exit arrived
      reqs.push({ kind: b.action === "pauseAttempt" ? "pause" : "exit", at, token, values: valuesOf(b.action === "pauseAttempt" ? b.answers : server.draftAnswers), attempt: b.expectedAttemptNumber });
      const hold = holds[b.action === "pauseAttempt" ? "pause" : "exit"];
      if (hold) return hold.promise;
      const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false };
      server = b.action === "pauseAttempt" ? { ...server, activeAttempt: { ...(server.activeAttempt as Record<string, unknown>), status: "paused" } }
        : { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] };
      return Promise.resolve(response(200, { ok: true, result, state: server }));
    }
    if (b.action !== "saveDraft") return Promise.resolve(response(400, { ok: false, error: "unexpected" }));
    const values = valuesOf(b.answers), value = values.q1, rec: Req = { kind: "save", at, token, value, values };
    reqs.push(rec);
    const next = writes.shift() ?? "ok";
    if (next === "fail") { rec.kind = "save-fail"; return Promise.reject(outage()); }
    if (typeof next === "number") { rec.kind = "save-" + next; return Promise.resolve(response(next, { ok: false, error: next === 409 ? "تم بدء محاولة جديدة لهذا الواجب. حدّث الصفحة." : "تعذر الحفظ التلقائي." })); }
    if (typeof next === "object") { rec.kind = "save-held"; return next.promise; }
    if (b.expectedDraftRevision !== undefined && b.expectedDraftRevision !== server.draftRevision) {
      rec.kind = "save-stale"; return Promise.resolve(response(409, { ok: false, code: "DRAFT_STALE", error: "حُفظت إجابات أحدث لهذه المحاولة من جهاز أو نافذة أخرى." }));
    }
    const ok = apply(b);
    if (next === "lost") { rec.kind = "save-lost"; return Promise.reject(outage()); }
    return Promise.resolve(ok);
  }) as unknown as typeof fetch;
}
const setNavigatorOnline = (v: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, value: v });
const goOffline = () => { setNavigatorOnline(false); window.dispatchEvent(new Event("offline")); };
const goOnline = () => { setNavigatorOnline(true); window.dispatchEvent(new Event("online")); };
const useClock = () => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const advanceTo = (at: number) => advance(Math.max(0, at - performance.now()));   // to a moment on the faked clock
const onLogout = vi.fn();
function mount(mode: Mode, opts: { token?: string; two?: boolean } = {}) {
  return render(<StudentExamPage token={opts.token || "t"} assignment={assignmentFor(mode, opts.two) as never} studentName="أحمد" className="ص" onBack={() => {}} onLogout={onLogout} />);
}
type Mounted = ReturnType<typeof mount>;
const area = (r: Mounted) => r.container.querySelector("textarea") as HTMLTextAreaElement;
const type = (r: Mounted, value: string) => fireEvent.change(area(r), { target: { value } });
const saveLabel = (r: Mounted) => r.container.querySelector(".iex-progress .iex-save-state")?.textContent || "";
const saveCard = (r: Mounted) => r.container.querySelector(".iex-progress .iex-save")?.textContent || "";
const retryButton = (r: Mounted) => r.container.querySelector("header.iex-topbar .iex-retry-save") as HTMLButtonElement | null;
const writesSent = () => reqs.filter(x => x.kind.startsWith("save"));
const kinds = (since = 0) => reqs.filter(x => x.at >= since).map(x => x.kind);
// Everything the page showed at any moment (MutationObserver), so "never shown" is checked positively, not after a short sleep.
function watchPage(r: Mounted) {
  const texts: string[] = [];
  const mo = new MutationObserver(records => records.forEach(rec => { rec.addedNodes.forEach(n => { if (n.textContent) texts.push(n.textContent); }); if (rec.type === "characterData" && rec.target.textContent) texts.push(rec.target.textContent); }));
  mo.observe(r.container, { subtree: true, childList: true, characterData: true });
  return { showed: (t: string) => { mo.takeRecords().forEach(rec => rec.addedNodes.forEach(n => { if (n.textContent) texts.push(n.textContent); })); return texts.some(x => x.includes(t)); }, stop: () => mo.disconnect() };
}
let t0 = 0;
async function ready(mode: Mode, opts: { token?: string; two?: boolean } = {}) {
  const r = mount(mode, opts);
  await r.findAllByPlaceholderText("اكتب إجابتك هنا...");
  await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(1));
  t0 = performance.now();
  return r;
}
// The student types; the 800 ms debounce fires and the first write goes out (and fails as scripted).
async function typeAndSend(r: Mounted, value: string) {
  const before = writesSent().length;
  type(r, value);
  await advance(850);
  await waitFor(() => expect(writesSent().length).toBe(before + 1));
  await act(async () => {});
  return performance.now();
}
const SAVED = "تم الحفظ", RETRYING = "تتم إعادة المحاولة", ERROR = "تعذر حفظ التغييرات";

beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  setNavigatorOnline(true);
  installFetch();
  onLogout.mockReset();
  vi.spyOn(Math, "random").mockReturnValue(0.5);   // no jitter: the retries come exactly 2 s, 5 s, 10 s and 20 s after each failure
  vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.clear();
  useClock();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); setNavigatorOnline(true); localStorage.clear(); sessionStorage.clear(); });   // (the strict-exit marker lives in sessionStorage)

describe("B2 — the schedule: about 2 s, 5 s, 10 s, 20 s, then the error and its button", () => {
  for (const mode of MODES) {
    it(mode + ": 503 (busy) once: the retry comes 2 s later, not sooner; «تم الحفظ» only after the server confirmed it", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      const page = watchPage(r);
      writes.push(503);
      await typeAndSend(r, "مشغول");
      const failedAt = writesSent()[0].at;
      expect(kinds()).toEqual(["get", "save-503"]);
      await waitFor(() => expect(saveLabel(r)).toContain(RETRYING));
      await advance(1850);
      expect(writesSent().length).toBe(1);                                // nothing sooner than the back-off
      expect(page.showed(SAVED)).toBe(false);
      await advance(300);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      const retry = writesSent()[1];
      expect(retry.kind).toBe("save");
      expect(retry.at - failedAt).toBeGreaterThanOrEqual(1990);
      expect(retry.at - failedAt).toBeLessThan(2400);
      expect(retry.value).toBe("مشغول");
      expect((server.draftAnswers as Record<string, { value: string }>).q1.value).toBe("مشغول");
      page.stop();
    });
  }

  for (const mode of MODES) {
    it(mode + ": a repeated outage (5xx four times): retried after 2, 5, 10 and 20 s without a click, then saved; never the error meanwhile", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      const page = watchPage(r);
      writes.push(500, 503, "fail", 500);
      await typeAndSend(r, "صامد");
      const gaps: number[] = [];
      for (const ms of [2000, 5000, 10000, 20000]) {
        const n = writesSent().length, last = writesSent()[n - 1].at;
        expect(saveLabel(r)).toContain(RETRYING);
        expect(retryButton(r)).not.toBeNull();                          // the manual retry is offered while it waits
        await advanceTo(last + ms - 150);
        expect(writesSent().length).toBe(n);
        await advanceTo(last + ms + 150);
        await waitFor(() => expect(writesSent().length).toBe(n + 1));
        gaps.push(Math.round((writesSent()[n].at - last) / 100) * 100);
        await act(async () => {});
      }
      expect(gaps).toEqual([2000, 5000, 10000, 20000]);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      expect(page.showed(ERROR)).toBe(false);
      expect(writesSent().map(w => w.kind)).toEqual(["save-500", "save-503", "save-fail", "save-500", "save"]);
      expect(writesSent().every(w => w.value === "صامد")).toBe(true);
      expect(retryButton(r)).toBeNull();
      page.stop();
    });
  }

  it("five failures: the error, «إعادة محاولة الحفظ» and the last confirmed time; nothing more is sent until the student acts (no storm)", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeAndSend(r, "أول");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    writes.push(500, 500, 500, 500, 500);
    await typeAndSend(r, "ثانٍ");
    for (const ms of [2000, 5000, 10000, 20000]) await advance(ms + 100);
    await waitFor(() => expect(saveLabel(r)).toContain(ERROR));
    expect(writesSent().length).toBe(6);
    expect(retryButton(r)).not.toBeNull();
    expect(saveCard(r)).toContain("آخر حفظ مؤكّد");
    await advance(120000);                                               // two minutes: no automatic request
    expect(writesSent().length).toBe(6);
    expect(reqs.filter(x => x.kind === "get").length).toBe(1);
    fireEvent.click(retryButton(r)!);                                    // the check, then one save of the latest answer
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    expect(kinds().slice(-2)).toEqual(["get", "save"]);
    expect(writesSent().at(-1)!.value).toBe("ثانٍ");
  });
});

describe("B2 — what the student sees while it retries", () => {
  it("the last time the server confirmed is shown while a failed save waits for its retry, and replaced when it is confirmed", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    const confirmedTime = saveLabel(r).split("آخر حفظ: ")[1];
    expect(confirmedTime).toMatch(/^\d\d:\d\d:\d\d$/);
    writes.push(503);
    await typeAndSend(r, "جديدة");
    await waitFor(() => expect(saveLabel(r)).toContain(RETRYING));
    expect(saveCard(r)).toContain("آخر حفظ مؤكّد: " + confirmedTime);
    expect(r.container.querySelector("header.iex-topbar [data-testid='topbar-save']")?.textContent).toContain(RETRYING);   // in the sticky bar too
    await advance(2100);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    expect(saveCard(r)).not.toContain("آخر حفظ مؤكّد");
    expect(saveLabel(r)).not.toContain(confirmedTime);
  });

  it("the reconnect check's own short retries (B1) keep their behaviour: no button until they are exhausted", async () => {
    server = stateFor("legacy");
    const r = await ready("legacy");
    goOffline();
    type(r, "دون اتصال");
    await advance(900);
    reads.push("fail", "fail");
    goOnline();
    await waitFor(() => expect(saveLabel(r)).toContain(RETRYING));
    expect(retryButton(r)).toBeNull();
    await advance(1100);
    expect(retryButton(r)).toBeNull();
    await advance(2100);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    expect(writesSent().map(w => w.kind)).toEqual(["save"]);
  });
});

describe("B2 — «إعادة محاولة الحفظ» replaces the pending automatic retry", () => {
  for (const mode of MODES) {
    it(mode + ": pressed while a failed save waits: one check, one save of the latest answer at once; the pending retry never fires", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      writes.push(503, 503);
      await typeAndSend(r, "يدوي");
      await advance(2100);                                               // the first retry fails too; the next waits 5 s
      await waitFor(() => expect(writesSent().length).toBe(2));
      await act(async () => {});
      expect(retryButton(r)).not.toBeNull();
      const pressedAt = performance.now();
      fireEvent.click(retryButton(r)!);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      expect(kinds(pressedAt)).toEqual(["get", "save"]);
      expect(writesSent().at(-1)!.at - pressedAt).toBeLessThan(500);
      await advance(60000);                                              // the cancelled automatic retry (due at 5 s) never runs
      expect(kinds(pressedAt)).toEqual(["get", "save"]);
      expect(writesSent().length).toBe(3);
    });
  }

  it("pressed twice quickly: still one check and one save", async () => {
    server = stateFor("legacy");
    const r = await ready("legacy");
    writes.push(503);
    await typeAndSend(r, "مرتين");
    await waitFor(() => expect(retryButton(r)).not.toBeNull());
    const pressedAt = performance.now(), held = deferred();
    reads.push(held);
    fireEvent.click(retryButton(r)!);
    const again = retryButton(r);
    if (again) fireEvent.click(again);
    held.resolve(response(200, { ok: true, state: server }));
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    await advance(30000);
    expect(writesSent().filter(w => w.at >= pressedAt).length).toBe(1);
  });
});

describe("B2 — no retry storm, never an older answer over a newer one", () => {
  for (const mode of MODES) {
    it(mode + ": typing every second during a 40 s outage sends one write per back-off step, each with the newest answer; the newest is saved", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      const page = watchPage(r);
      writes.push(503, 503, 503, 503);                                   // the server is back for the fifth try (~38 s)
      const start = performance.now();
      for (let i = 1; i <= 40; i++) { type(r, "نص " + i); await advance(1000); }
      await advance(25000);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      const sent = writesSent();
      // Each edit's debounce fires (a second apart), but every write waits for the back-off of the last failure: ~0.8, 2.8, 7.8,
      // 17.8 and 37.8 s, then the last edits once the server is back — not ~40 writes.
      expect(sent.slice(0, 5).map(w => w.kind)).toEqual(["save-503", "save-503", "save-503", "save-503", "save"]);
      expect(sent.length).toBeLessThanOrEqual(7);
      const n = (w: Req) => Number(String(w.value).split(" ")[1]);
      for (let i = 1; i < sent.length; i++) expect(n(sent[i])).toBeGreaterThanOrEqual(n(sent[i - 1]));   // never an older answer after a newer one
      expect(sent.at(-1)!.value).toBe("نص 40");
      expect((server.draftAnswers as Record<string, { value: string }>).q1.value).toBe("نص 40");
      expect(sent[0].at - start).toBeGreaterThan(0);
      expect(page.showed(ERROR)).toBe(false);
      page.stop();
    });
  }

  for (const mode of MODES) {
    it(mode + ": edits while a failed save waits for its retry: sent once, at the retry time (not sooner), the newest only", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      writes.push(503);
      await typeAndSend(r, "قديم");
      const failedAt = writesSent()[0].at;
      await advance(300);
      type(r, "أحدث");                                                   // its debounce (800 ms) ends long before the 2 s retry
      await advance(1000);
      expect(writesSent().length).toBe(1);                              // waits for the back-off
      await advance(900);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      expect(writesSent().map(w => [w.kind, w.value])).toEqual([["save-503", "قديم"], ["save", "أحدث"]]);
      expect(writesSent()[1].at - failedAt).toBeGreaterThanOrEqual(1990);
      await advance(30000);
      expect(writesSent().length).toBe(2);
    });
  }

  it("an edit while the write is in flight and that write fails: the newer answer is the one retried; the older one is never sent again", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held);
    await typeAndSend(r, "أولى");
    type(r, "ثانية");
    await advance(900);                                                  // the second edit's save queues behind the held write
    held.reject(outage());
    await advance(2100);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    expect(writesSent().map(w => [w.kind, w.value])).toEqual([["save-held", "أولى"], ["save", "ثانية"]]);
    expect(area(r).value).toBe("ثانية");
  });

  it("a write that fails after a newer edit superseded it still starts the back-off: the newer answer waits ~2 s, it is not sent at once", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held, 503);
    await typeAndSend(r, "أولى");
    type(r, "ثانية");
    await advance(900);                                                  // the newer edit's save waits behind the held write
    const failedAt = performance.now();
    held.resolve(response(503, { ok: false, error: "تعذر الحفظ التلقائي." }));   // the superseded write fails: the server is busy
    await advance(1500);
    expect(writesSent().length).toBe(1);                                 // the newer answer is not sent into the busy server at once
    await advance(700);
    await waitFor(() => expect(writesSent().length).toBe(2));
    expect(writesSent()[1].value).toBe("ثانية");
    expect(writesSent()[1].at - failedAt).toBeGreaterThanOrEqual(1990);
  });
});

describe("B2 — a lost response (the write reached the server, the answer did not reach the page)", () => {
  for (const mode of MODES) {
    it(mode + ": the retry is refused as stale, merged and saved once more; the server holds the newest answer; «تم الحفظ» only after a confirmed write", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      const page = watchPage(r);
      writes.push("lost");
      await typeAndSend(r, "وصلت");
      expect((server.draftAnswers as Record<string, { value: string }>).q1.value).toBe("وصلت");   // applied on the server…
      expect(saveLabel(r)).not.toContain(SAVED);                        // …but the page was never told
      expect(page.showed(SAVED)).toBe(false);
      await advance(2100);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      expect(writesSent().map(w => w.kind)).toEqual(["save-lost", "save-stale", "save"]);
      expect(writesSent().every(w => w.value === "وصلت")).toBe(true);
      expect((server.draftAnswers as Record<string, { value: string }>).q1.value).toBe("وصلت");
      expect(area(r).value).toBe("وصلت");
      page.stop();
    });
  }
});

describe("B2 — another tab, a refresh, another account", () => {
  it("two tabs of the same attempt: tab A's save fails and waits while tab B saves another answer; A's retry merges, the server holds both", async () => {
    server = stateFor("untimed");
    const a = await ready("untimed", { two: true });
    const b = mount("untimed", { two: true });
    await b.findAllByPlaceholderText("اكتب إجابتك هنا...");
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBe(2));
    writes.push(503);
    await typeAndSend(a, "من أ");                                        // q1 in tab A: refused 503, waits for its retry
    fireEvent.click(within(b.container).getByRole("button", { name: "التالي" }));
    await within(b.container).findByText("السؤال الثاني");
    type(b, "من ب");                                                     // q2 in tab B: saved at once
    await advance(900);
    await waitFor(() => expect(writesSent().at(-1)!.kind).toBe("save"));
    await advance(1300);                                                 // A's retry: refused as stale, merged, saved
    await waitFor(() => expect(saveLabel(a)).toContain(SAVED));
    expect(writesSent().map(w => w.kind)).toEqual(["save-503", "save", "save-stale", "save"]);
    expect(valuesOf(server.draftAnswers)).toEqual({ q1: "من أ", q2: "من ب" });
  });

  it("a refresh while a retry waits: the closed page sends nothing more; the reopened one restores the unsent answer and saves it once", async () => {
    const token = btoa(JSON.stringify({ ver: 2, role: "student", sub: "student-a", sv: 1 })).replace(/=+$/, "") + ".sig";
    server = stateFor("untimed");
    const r = await ready("untimed", { token });
    writes.push(503);
    await typeAndSend(r, "قبل التحديث");
    r.unmount();                                                         // the page goes away with its pending retry
    const closedAt = performance.now();
    await advance(40000);
    expect(writesSent().filter(w => w.at >= closedAt)).toEqual([]);
    const again = mount("untimed", { token });
    await again.findByPlaceholderText("اكتب إجابتك هنا...");
    await advance(1000);
    await waitFor(() => expect(saveLabel(again)).toContain(SAVED));
    expect(area(again).value).toBe("قبل التحديث");
    expect(writesSent().filter(w => w.at >= closedAt).map(w => [w.kind, w.value])).toEqual([["save", "قبل التحديث"]]);
  });

  it("another account: student A signs out while a retry waits; nothing is sent with A's session afterwards, and B's page shows nothing of A's", async () => {
    const tokenOf = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
    server = stateFor("untimed");
    const a = await ready("untimed", { token: tokenOf("student-a") });
    writes.push(503);
    await typeAndSend(a, "إجابة أ");
    a.unmount();                                                         // «تسجيل الخروج»: the portal closes the exam page
    const outAt = performance.now();
    server = stateFor("untimed");                                        // B's own (empty) attempt
    const b = mount("untimed", { token: tokenOf("student-b") });
    await b.findByPlaceholderText("اكتب إجابتك هنا...");
    await advance(40000);
    expect(reqs.filter(x => x.at >= outAt && x.token === tokenOf("student-a"))).toEqual([]);
    expect(area(b).value).toBe("");
    expect(writesSent().filter(w => w.at >= outAt)).toEqual([]);
  });

  it("the session ended (401) during the retries: signed out once, nothing more is retried", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503, 401);
    await typeAndSend(r, "انتهت");
    await advance(2100);
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    await advance(60000);
    expect(writesSent().map(w => w.kind)).toEqual(["save-503", "save-401"]);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});

describe("B2 — a submit while a retry waits", () => {
  for (const mode of MODES) {
    it(mode + ": the submit saves the latest answer at once (not after the back-off), once, then submits; no automatic retry afterwards", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      writes.push(503, 503, 503);
      await typeAndSend(r, "للتسليم");
      await advance(2100);
      await advance(5100);
      await waitFor(() => expect(writesSent().length).toBe(3));          // the next retry would come 10 s later
      await act(async () => {});
      fireEvent.click(await r.findByRole("button", { name: "مراجعة الإجابات" }));
      fireEvent.click(await r.findByRole("button", { name: "تسليم الامتحان" }));
      const confirmedAt = performance.now();
      fireEvent.click(await r.findByRole("button", { name: "تسليم الآن" }));
      await waitFor(() => expect(reqs.some(x => x.kind === "submit")).toBe(true));
      const after = reqs.filter(x => x.at >= confirmedAt);
      expect(after.map(x => x.kind)).toEqual(["save", "submit"]);
      expect(after[1].at - confirmedAt).toBeLessThan(1000);
      expect(valuesOf(submitted)).toEqual({ q1: "للتسليم" });
      await advance(60000);
      expect(writesSent().length).toBe(4);
    });
  }
});

describe("B2 — the attempt's end", () => {
  it("timed: a retry that would come after the end is moved to 1 s before it; the server is back by then: the answer is saved and graded", async () => {
    server = stateFor("timed", 30000);                                   // the attempt ends 30 s from now
    const r = await ready("timed");
    writes.push(503, 503, 503, 503);                                     // the server fails until ~25 s
    const firstAt = await typeAndSend(r, "قبل النهاية");                 // ~0.9 s
    await advance(2100); await advance(5100); await advance(10100);       // retries at ~3 s, ~8 s, ~18 s fail
    await waitFor(() => expect(writesSent().length).toBe(4));
    await act(async () => {});
    const end = reqs[0].at + 30000;                                      // the end on the page's server-anchored clock (first read)
    await advanceTo(end - 1000 - 300);                                   // up to just before the moved retry (20 s after ~18 s would be ~38 s)
    expect(writesSent().length).toBe(4);
    await advanceTo(end - 1000 + 300);
    await waitFor(() => expect(writesSent().length).toBe(5));
    expect(writesSent()[4].kind).toBe("save");
    expect(end - writesSent()[4].at).toBeGreaterThan(500);               // sent before the end
    await advance(5000);
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    expect(valuesOf(finalized)).toEqual({ q1: "قبل النهاية" });
    expect(firstAt).toBeGreaterThan(t0);
  });

  it("timed: the retries are exhausted near the end; an answer typed when the server is back is still sent before the end and graded", async () => {
    server = stateFor("timed", 45000);                                   // the attempt ends 45 s from now
    const r = await ready("timed");
    const end = reqs[0].at + 45000;
    writes.push(503, 503, 503, 503, 503);                                // tries at ~0.8, 2.8, 7.8, 17.8 and 37.8 s all fail
    await typeAndSend(r, "أولى");
    for (let i = 0; i < 8 && writesSent().length < 5; i++) await advance(5000);
    await waitFor(() => expect(writesSent().length).toBe(5));
    await waitFor(() => expect(saveLabel(r)).toContain(ERROR));
    await advanceTo(end - 5000);                                         // the server is back; the student types once more
    type(r, "الأخيرة");
    await advanceTo(end - 1000 + 200);                                   // the gap after the error (20 s) is cut to 1 s before the end
    await waitFor(() => expect(writesSent().length).toBe(6));
    expect(writesSent()[5]).toMatchObject({ kind: "save", value: "الأخيرة" });
    expect(end - writesSent()[5].at).toBeGreaterThan(500);
    await advance(3000);
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    expect(valuesOf(finalized)).toEqual({ q1: "الأخيرة" });
  });

  it("timed: the server keeps failing; no write is sent after the end, and the time-up finalize is not held back by a pending retry", async () => {
    server = stateFor("timed", 6000);                                    // the attempt ends 6 s from now
    const r = await ready("timed");
    for (let i = 0; i < 8; i++) writes.push(500);
    await typeAndSend(r, "متأخر");
    await advance(8000);
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    const finalizeAt = reqs.find(x => x.kind === "finalize")!.at;
    expect(writesSent().filter(w => w.at >= t0 + 6000)).toEqual([]);     // nothing after the end
    expect(finalizeAt - (t0 + 6000)).toBeLessThan(1200);                 // the finalize starts at the end (the countdown tick)
    expect(reqs.slice(reqs.findIndex(x => x.kind === "finalize")).filter(x => x.kind.startsWith("save"))).toEqual([]);
    await advance(60000);
    expect(writesSent().filter(w => w.at >= t0 + 6000)).toEqual([]);
    void r;
  });

  it("timed: an edit whose save comes due after the end but before the countdown notices it is not sent (the page's own clock is checked before every write)", async () => {
    server = stateFor("timed", 6050);                                    // the end falls just after a countdown tick: the next tick is ~1 s later
    const r = await ready("timed");
    const end = reqs[0].at + 6050;
    await advanceTo(end - 700);
    type(r, "في اللحظة الأخيرة");                                        // its save comes due ~0.1 s after the end
    await advanceTo(end + 400);
    expect(writesSent()).toEqual([]);
    await advance(2000);
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    expect(writesSent()).toEqual([]);                                    // nothing was written after the end
  });

  it("timed: the server reports the attempt over (a visibility check) while a retry waits: the finalize starts at once, not after the back-off; nothing more is written", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    writes.push(503);
    await typeAndSend(r, "قبل الإنهاء");
    const failedAt = performance.now();
    await advance(300);                                                  // the retry would come ~2 s after the failure
    server = { ...server, attemptExpired: true, canWrite: false, effectiveAttemptEndsAt: SERVER_NOW,
      activeAttempt: { ...(server.activeAttempt as Record<string, unknown>), endsAt: SERVER_NOW } };   // the teacher ended it / the server's time is up
    const before = reqs.length;
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    const finalizeAt = reqs.find(x => x.kind === "finalize")!.at;
    expect(finalizeAt - failedAt).toBeLessThan(1500);                    // not held back by the pending retry (~2 s)
    await advance(30000);
    expect(reqs.slice(before).filter(x => x.kind.startsWith("save"))).toEqual([]);
    expect(writesSent().length).toBe(1);
    void r;
  });

  it("untimed: a save refused because the attempt is over (409) while a newer edit's save waits in the queue: that save is not sent; the finalize grades the server draft", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred(), check = deferred();
    writes.push(held);
    await typeAndSend(r, "أولى");
    server = { ...server, attemptExpired: true, canWrite: false };      // the due date passed (QA2-2): the server closes the attempt
    reads.push(check);
    held.resolve(response(409, { ok: false, error: "انتهى وقت المحاولة." }));
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBe(2));   // the reconcile check is in flight
    type(r, "ثانية");
    await advance(900);                                                  // the newer edit's save is queued behind the refused one
    check.resolve(response(200, { ok: true, state: server }));
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    await advance(30000);
    expect(writesSent().map(w => [w.kind, w.value])).toEqual([["save-held", "أولى"]]);   // nothing written into the closed attempt
    void r;
  });
});

describe("B2 — 409 conflicts during the retries", () => {
  for (const mode of MODES) {
    it(mode + ": another device saved meanwhile (DRAFT_STALE): the retry is merged and saved at once; the back-off restarts", async () => {
      server = stateFor(mode, 3600000);
      const r = await ready(mode, { two: true });
      writes.push(503);
      await typeAndSend(r, "هنا");
      server = { ...server, draftAnswers: { q2: { kind: "text", value: "هناك" } }, draftRevision: Number(server.draftRevision) + 1 };   // another device
      await advance(2100);
      await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
      expect(writesSent().map(w => w.kind)).toEqual(["save-503", "save-stale", "save"]);
      expect(writesSent()[2].at - writesSent()[1].at).toBeLessThan(500);   // merged and sent at once, not after another back-off
      expect(valuesOf(server.draftAnswers)).toEqual({ q1: "هنا", q2: "هناك" });
    });
  }

  for (const mode of ["untimed", "timed"] as Mode[]) {
    it(mode + ": the attempt changed meanwhile (409): no blind retry; the page reconciles and nothing is written into the new attempt", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      writes.push(503, 409);
      await typeAndSend(r, "قديمة");
      server = { ...stateFor(mode), activeAttempt: { attemptNumber: 2, startedAt: "2026-01-01T10:29:00.000Z", endsAt: (stateFor(mode).activeAttempt as { endsAt: string }).endsAt, status: "started", attemptEpoch: 1 }, attemptsUsed: 1, draftAnswers: { q1: { kind: "text", value: "الجديدة" } }, draftRevision: 7 };
      await advance(2100);
      await waitFor(() => expect(area(r).value).toBe("الجديدة"));
      await advance(60000);
      expect(writesSent().map(w => w.kind)).toEqual(["save-503", "save-409"]);
      expect(valuesOf(server.draftAnswers)).toEqual({ q1: "الجديدة" });
    });
  }
});

describe("B2 — the connection drops during the back-off", () => {
  it("offline while a retry waits: nothing is sent offline; on reconnect the check runs and the answer is saved at once (the old back-off does not delay it)", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503, 503);
    await typeAndSend(r, "انقطاع");
    await advance(2100);                                                 // the second try fails; the next would come 5 s later
    await waitFor(() => expect(writesSent().length).toBe(2));
    await act(async () => { goOffline(); });
    await advance(60000);
    expect(writesSent().length).toBe(2);
    const backAt = performance.now();
    await act(async () => { goOnline(); });
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    expect(kinds(backAt)).toEqual(["get", "save"]);
    expect(writesSent().at(-1)!.at - backAt).toBeLessThan(500);
  });

  it("a slow reconnect (the check answers after 3 s): nothing is written before it answers, then once", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    writes.push("fail");
    await typeAndSend(r, "بطيء");
    await act(async () => { goOffline(); });
    const held = deferred();
    reads.push(held);
    const backAt = performance.now();
    await act(async () => { goOnline(); });
    await advance(3000);
    expect(writesSent().filter(w => w.at >= backAt)).toEqual([]);
    held.resolve(response(200, { ok: true, state: server }));
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    expect(writesSent().filter(w => w.at >= backAt).map(w => w.kind)).toEqual(["save"]);
  });
});

describe("B2 — the back-off restarts with the server's answer and ends with its save context", () => {
  it("after a confirmed save the back-off starts again from 2 s: a later failure is retried 2 s after it, not 5 s", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503);
    await typeAndSend(r, "أولى");
    await advance(2100);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));          // the retry was confirmed
    writes.push(503);
    const failedAt = await typeAndSend(r, "ثانية");                      // a later failure
    await advance(1700);
    expect(writesSent().length).toBe(3);
    await advance(500);
    await waitFor(() => expect(writesSent().length).toBe(4));
    expect(writesSent()[3].at - failedAt).toBeLessThan(2600);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
  });

  it("a 409 answer (another device saved: DRAFT_STALE) restarts the back-off: the merged save's failure is retried 2 s after it, not 5 s", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503, "ok", 503);
    const firstFail = await typeAndSend(r, "من هنا");
    server = { ...server, draftAnswers: { q2: { kind: "text", value: "من جهاز آخر" } }, draftRevision: Number(server.draftRevision) + 1 };   // another device saved meanwhile
    await advanceTo(firstFail + 2100);
    await waitFor(() => expect(writesSent().length).toBe(3));             // the retry was refused as stale; the merged save failed (503)
    expect(writesSent().map(w => w.kind)).toEqual(["save-503", "save-stale", "save-503"]);
    const mergedFail = performance.now();
    await advance(1700);
    expect(writesSent().length).toBe(3);
    await advance(600);
    await waitFor(() => expect(writesSent().length).toBe(4));
    expect(writesSent()[3].at - mergedFail).toBeLessThan(2600);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
  });

  it("another attempt is adopted while a failed save of the old one waits: the old retry is dropped, and the new attempt's first save goes after the usual 0.8 s", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503, 503);
    const firstFail = await typeAndSend(r, "في المحاولة الأولى");
    await advanceTo(firstFail + 2100);
    await waitFor(() => expect(writesSent().length).toBe(2));            // the next retry would come 5 s later
    await act(async () => {});
    server = { ...stateFor("untimed"), activeAttempt: { attemptNumber: 2, startedAt: "2026-01-01T10:29:00.000Z", endsAt: "", status: "started", attemptEpoch: 1 }, attemptsUsed: 1 };   // another tab started attempt 2
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(area(r).value).toBe(""));                 // attempt 2's (empty) draft is shown
    type(r, "في المحاولة الثانية");
    const typedAt = performance.now();
    await advance(1000);
    await waitFor(() => expect(writesSent().length).toBe(3));
    expect(writesSent()[2]).toMatchObject({ kind: "save", value: "في المحاولة الثانية" });
    expect(writesSent()[2].at - typedAt).toBeLessThan(1500);             // not after the old attempt's back-off
    await advance(30000);
    expect(writesSent().filter(w => w.value === "في المحاولة الأولى").length).toBe(2);   // the old attempt's answer was never sent again
  });

  it("«حفظ مؤقت والخروج» while a failed save waits: the pause (which carries the answers) is sent at once, not after the back-off", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "pausable" };
    const r = await ready("untimed");
    writes.push(503, 503);
    const firstFail = await typeAndSend(r, "قبل الإيقاف");
    await advanceTo(firstFail + 2100);
    await waitFor(() => expect(writesSent().length).toBe(2));            // the next retry would come 5 s later
    await act(async () => {});
    fireEvent.click(r.getByRole("button", { name: "حفظ مؤقت والخروج" }));
    fireEvent.click(await r.findByRole("button", { name: "حفظ والخروج" }));
    const confirmedAt = performance.now();
    await waitFor(() => expect(reqs.some(x => x.kind === "pause")).toBe(true));
    const pause = reqs.find(x => x.kind === "pause")!;
    expect(pause.at - confirmedAt).toBeLessThan(1500);
    expect(pause.values).toEqual({ q1: "قبل الإيقاف" });
    await advance(30000);
    expect(writesSent().length).toBe(2);                                 // the pending retry never fired
  });

  it("strict: «إنهاء المحاولة والمغادرة» while a failed save waits: the latest answer is saved at once, then the exit; the pending retry never fires", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    writes.push(503, 503);
    const firstFail = await typeAndSend(r, "قبل المغادرة");
    await advanceTo(firstFail + 2100);
    await waitFor(() => expect(writesSent().length).toBe(2));            // the next retry would come 5 s later
    await act(async () => {});
    fireEvent.click(r.getAllByRole("button", { name: /العودة|رجوع/ })[0]);
    fireEvent.click(await r.findByRole("button", { name: "إنهاء المحاولة والمغادرة" }));
    const confirmedAt = performance.now();
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    const after = reqs.filter(x => x.at >= confirmedAt).map(x => x.kind);
    expect(after).toEqual(["save", "exit"]);
    expect(reqs.find(x => x.kind === "exit")!.at - confirmedAt).toBeLessThan(1500);
    expect(server.draftAnswers).toEqual({});                             // closed by the exit (its result shown)
    await advance(30000);
    expect(writesSent().length).toBe(3);
  });

  it("strict: the exit while the reconnect check (B1) waits for its retry: the check ends there — the exit's save and the exit only, no further check", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    goOffline();
    type(r, "دون اتصال");
    await advance(900);
    expect(writesSent()).toEqual([]);
    reads.push("fail");
    goOnline();
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBe(2));   // the check failed; its retry would come 1 s later
    await waitFor(() => expect(saveLabel(r)).toContain(RETRYING));
    fireEvent.click(r.getAllByRole("button", { name: /العودة|رجوع/ })[0]);
    fireEvent.click(await r.findByRole("button", { name: "إنهاء المحاولة والمغادرة" }));
    const confirmedAt = performance.now();
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    await advance(10000);
    expect(reqs.filter(x => x.at >= confirmedAt).map(x => x.kind)).toEqual(["save", "exit"]);
    expect(writesSent().map(w => w.value)).toEqual(["دون اتصال"]);
  });

  it("no «إعادة محاولة الحفظ» while the submit is in progress, even when its save is retried", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    type(r, "قبل التسليم");
    writes.push(503);
    fireEvent.click(await r.findByRole("button", { name: "مراجعة الإجابات" }));
    fireEvent.click(await r.findByRole("button", { name: "تسليم الامتحان" }));
    fireEvent.click(await r.findByRole("button", { name: "تسليم الآن" }));
    await waitFor(() => expect(writesSent().length).toBe(2));
    await waitFor(() => expect(saveLabel(r)).toContain(RETRYING));       // the submit's save failed and waits for its retry
    expect(retryButton(r)).toBeNull();                                   // the submit is in progress: no second save path
    await advance(2200);
    await waitFor(() => expect(reqs.some(x => x.kind === "submit")).toBe(true));
    expect(valuesOf(submitted)).toEqual({ q1: "قبل التسليم" });
  });
});

describe("B2 — closing the page", () => {
  it("the page closes while a write is in flight; that write fails afterwards: no retry is sent", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held);
    await typeAndSend(r, "عند الإغلاق");
    r.unmount();
    held.reject(outage());
    await advance(60000);
    expect(writesSent().length).toBe(1);
  });
});

// ── Review Fix 1 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const exitBack = async (r: Mounted) => {
  fireEvent.click(r.getAllByRole("button", { name: /العودة|رجوع/ })[0]);
  fireEvent.click(await r.findByRole("button", { name: "إنهاء المحاولة والمغادرة" }));
  return performance.now();
};
const submitNow = async (r: Mounted) => {
  fireEvent.click(await r.findByRole("button", { name: "مراجعة الإجابات" }));
  fireEvent.click(await r.findByRole("button", { name: "تسليم الامتحان" }));
  fireEvent.click(await r.findByRole("button", { name: "تسليم الآن" }));
  return performance.now();
};
const pauseNow = async (r: Mounted) => {
  fireEvent.click(r.getByRole("button", { name: "حفظ مؤقت والخروج" }));
  fireEvent.click(await r.findByRole("button", { name: "حفظ والخروج" }));
  return performance.now();
};
const since = (at: number) => reqs.filter(x => x.at >= at).map(x => x.kind);
async function exhaust(r: Mounted, value: string) {                     // five failed tries: the error and its button
  writes.push(500, 500, 500, 500, 500);
  await typeAndSend(r, value);
  for (let i = 0; i < 10 && writesSent().length < 5; i++) await advance(5000);
  await waitFor(() => expect(writesSent().length).toBe(5));
  await waitFor(() => expect(saveLabel(r)).toContain(ERROR));
  expect(retryButton(r)).not.toBeNull();
}

describe("B2 Review Fix 1 — the strict exit's save (H1)", () => {
  it("strict: the exit's save fails and waits: no «إعادة محاولة الحفظ»; the save is retried, confirmed, and only then the exit is sent — it grades the latest answer", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    type(r, "الأحدث");
    writes.push(503);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));            // the exit's save failed (503) and waits for its retry
    await act(async () => {});
    expect(retryButton(r)).toBeNull();                                   // no second save path while the exit owns the queue
    await advance(1100);
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    expect(since(at)).toEqual(["save-503", "save", "exit"]);             // save first, then the exit — as before B2
    expect(reqs.find(x => x.kind === "exit")!.values).toEqual({ q1: "الأحدث" });   // the exit graded the latest answer
  });

  it("strict: the exit's save keeps failing: the short chain (1 s, 2 s, 4 s) ends, then the exit — never before its save's last try", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    type(r, "الأحدث");
    writes.push(503, 503, 503, 503);
    const at = await exitBack(r);
    for (let i = 0; i < 12 && !reqs.some(x => x.kind === "exit"); i++) { expect(retryButton(r)).toBeNull(); await advance(1000); }
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    expect(since(at)).toEqual(["save-503", "save-503", "save-503", "save-503", "exit"]);
    const ex = reqs.find(x => x.kind === "exit")!, lastSave = writesSent()[writesSent().length - 1];
    expect(ex.at).toBeGreaterThanOrEqual(lastSave.at);
    expect(ex.at - at).toBeLessThanOrEqual(7500);                        // the chain before B2 took 7 s
  });
});

describe("B2 Review Fix 1 — a request in flight when the student submits, pauses or exits (M1)", () => {
  it("pause: the request in flight fails after the click: no new chain — the pause (which carries the answers) is sent at once", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "pausable" };
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held, 503, 503, 503);
    await typeAndSend(r, "أثناء الطلب");
    const at = await pauseNow(r);
    const failedAt = performance.now();
    held.resolve(response(503, { ok: false, error: "busy" }));
    await waitFor(() => expect(reqs.some(x => x.kind === "pause")).toBe(true));
    const pause = reqs.find(x => x.kind === "pause")!;
    expect(pause.at - failedAt).toBeLessThan(500);
    expect(pause.values).toEqual({ q1: "أثناء الطلب" });
    await advance(60000);
    expect(since(at)).toEqual(["pause"]);                                // the failed request was never retried
  });

  it("strict exit: the request in flight fails after the click: the exit's own save goes at once on the short chain; the exit follows within 7 s", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held, 503, 503, 503, 503);
    await typeAndSend(r, "أثناء الطلب");
    await exitBack(r);
    const failedAt = performance.now();
    held.resolve(response(503, { ok: false, error: "busy" }));
    for (let i = 0; i < 10 && !reqs.some(x => x.kind === "exit"); i++) await advance(1000);
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    const after = reqs.filter(x => x.at >= failedAt);
    expect(after.map(x => x.kind)).toEqual(["save-503", "save-503", "save-503", "save-503", "exit"]);
    expect(after[0].at - failedAt).toBeLessThan(500);                    // at once, not after a back-off
    expect(after[4].at - failedAt).toBeLessThanOrEqual(7500);            // before B2: 7 s
  });

  it("submit: the request in flight fails after the click and the server stays busy: the submit's save goes at once, the short chain ends within 7 s with «تعذر حفظ إجاباتك…»; nothing is submitted or retried afterwards", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    const held = deferred();
    writes.push(held, 503, 503, 503, 503, 503, 503);
    await typeAndSend(r, "أثناء الطلب");
    await submitNow(r);
    const failedAt = performance.now();
    held.resolve(response(503, { ok: false, error: "busy" }));
    for (let i = 0; i < 10 && !(r.container.textContent || "").includes("تعذر حفظ إجاباتك"); i++) await advance(1000);
    await waitFor(() => expect(r.container.textContent).toContain("تعذر حفظ إجاباتك"));
    const after = reqs.filter(x => x.at >= failedAt);
    expect(after.map(x => x.kind)).toEqual(["save-503", "save-503", "save-503", "save-503"]);
    expect(after[0].at - failedAt).toBeLessThan(500);
    expect(performance.now() - failedAt).toBeLessThanOrEqual(8000);       // before B2: about 14 s
    await advance(60000);
    expect(reqs.filter(x => x.at >= failedAt).length).toBe(4);
  });

  it("submit: the request in flight fails after the click, the server is back: the submit's save goes at once, then the submit", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held);
    await typeAndSend(r, "أثناء الطلب");
    await submitNow(r);
    const failedAt = performance.now();
    held.resolve(response(503, { ok: false, error: "busy" }));
    await waitFor(() => expect(reqs.some(x => x.kind === "submit")).toBe(true));
    expect(reqs.filter(x => x.at >= failedAt).map(x => x.kind)).toEqual(["save", "submit"]);
    expect(reqs.find(x => x.kind === "submit")!.at - failedAt).toBeLessThan(500);
    expect(valuesOf(submitted)).toEqual({ q1: "أثناء الطلب" });
  });
});

describe("B2 Review Fix 1 — an untimed attempt with a due date (M2)", () => {
  const dueIn = (ms: number) => new Date(Date.parse(SERVER_NOW) + ms).toISOString();
  it("the retries are bounded by the due date (1 s before it, server-anchored): none at or after it — the error and its button instead", async () => {
    server = { ...stateFor("untimed"), effectiveDueAt: dueIn(3000) };
    const r = await ready("untimed");
    const due = reqs[0].at + 3000;
    writes.push(503, 503, 503);
    await typeAndSend(r, "قبل الموعد");                                  // fails at ~0.85 s
    await advance(20000);
    const sent = writesSent();
    expect(sent.length).toBe(2);                                         // the 2 s retry was moved to 1 s before the due date; no other
    expect(due - sent[1].at).toBeGreaterThanOrEqual(900);
    expect(sent.filter(w => w.at >= due)).toEqual([]);
    expect(saveLabel(r)).toContain(ERROR);
    expect(retryButton(r)).not.toBeNull();
  });

  it("a late window: the bound is its end, not the due date", async () => {
    server = { ...stateFor("untimed"), effectiveDueAt: dueIn(-60000), lateWindow: { active: true, until: dueIn(5000), deductionPercent: 10 } };
    const r = await ready("untimed");
    const until = reqs[0].at + 5000;                                     // (Review Fix 2: 5 s, so the 2 s retry still fits before the lead)
    writes.push(503, 503, 503);
    await typeAndSend(r, "في نافذة التأخير");
    await advance(20000);
    const sent = writesSent();
    expect(sent.length).toBe(3);                                         // 2 s fits; the 5 s one is moved to 1.25 s before the window's end
    expect(sent[1].at - sent[0].at).toBeGreaterThan(1900);
    expect(until - sent[2].at).toBeGreaterThanOrEqual(900);
    expect(sent.filter(w => w.at >= until)).toEqual([]);
    expect(saveLabel(r)).toContain(ERROR);
  });

  it("no due date: an untimed attempt stays unbounded (the four retries run)", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503, 503, 503, 503);
    await typeAndSend(r, "بلا موعد");
    for (let i = 0; i < 10 && writesSent().length < 5; i++) await advance(5000);
    await waitFor(() => expect(writesSent().length).toBe(5));
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
  });
});

describe("B2 Review Fix 1 — after the page closes, a flapping connection, a hidden strict page (L1, L2, L3)", () => {
  it("a save queued behind a request in flight is not sent after the page closes, even when that request succeeds", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held);
    await typeAndSend(r, "أولى");
    type(r, "ثانية");
    await advance(900);                                                  // the newer edit's save is queued behind the held one
    r.unmount();
    const closedAt = performance.now();
    held.resolve(response(200, { ok: true, savedAt: "2026-01-01T10:31:01.000Z", draftRevision: 1 }));
    await advance(30000);
    expect(reqs.filter(x => x.at >= closedAt)).toEqual([]);
  });

  it("offline and back while a request is in flight; it fails after the return: nothing is written before the reconnect check answers, then once", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    const held = deferred(), check = deferred();
    writes.push(held);
    await typeAndSend(r, "تذبذب");
    reads.push(check);
    await act(async () => { goOffline(); });
    const backAt = performance.now();
    await act(async () => { goOnline(); });
    held.reject(outage());
    await advance(6000);
    expect(writesSent().filter(w => w.at >= backAt)).toEqual([]);
    check.resolve(response(200, { ok: true, state: server }));
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    await advance(3000);
    expect(writesSent().filter(w => w.at >= backAt).map(w => w.kind)).toEqual(["save"]);
  });

  it("strict: the page is hidden (the exit is signalled) while a failed save waits: that retry is not sent after the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    holds.exit = deferred();                                             // the page has not yet applied the closed state
    writes.push(503);
    await typeAndSend(r, "قبل الإخفاء");
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    const hiddenAt = performance.now();
    await advance(10000);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    expect(since(hiddenAt)).toEqual(["exit"]);
    void r;
  });
});

describe("B2 Review Fix 1 — the back-off's own state (reviewer's survivors R1, R5, R6, R7, R11)", () => {
  it("a request of the replaced attempt fails after another attempt was adopted: the new attempt's first save is not delayed, and its own failure is retried after 2 s", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    const held = deferred();
    writes.push(held);
    await typeAndSend(r, "في المحاولة الأولى");
    server = { ...stateFor("untimed"), activeAttempt: { attemptNumber: 2, startedAt: "2026-01-01T10:29:00.000Z", endsAt: "", status: "started", attemptEpoch: 1 }, attemptsUsed: 1 };
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(area(r).value).toBe(""));
    held.resolve(response(503, { ok: false, error: "busy" }));          // the old attempt's request fails now
    await act(async () => {});
    writes.push(503);
    type(r, "في المحاولة الثانية");
    const typedAt = performance.now();
    await advance(1000);
    await waitFor(() => expect(writesSent().length).toBe(2));
    expect(writesSent()[1].at - typedAt).toBeLessThan(1500);            // not delayed by the old attempt's failure
    const failedAt = writesSent()[1].at;
    await advance(1700);
    expect(writesSent().length).toBe(2);
    await advance(600);
    await waitFor(() => expect(writesSent().length).toBe(3));            // the new attempt's first retry: 2 s (its count starts at 0)
    expect(writesSent()[2].at - failedAt).toBeLessThan(2600);
  });

  it("«إعادة محاولة الحفظ» after four failures starts the count again: a failure after it is retried after 2 s, not shown as the error at once", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    writes.push(503, 503, 503, 503);
    await typeAndSend(r, "بعد الزر");
    for (let i = 0; i < 6 && writesSent().length < 4; i++) await advance(5000);
    await waitFor(() => expect(writesSent().length).toBe(4));            // the fourth retry would come 20 s later
    await act(async () => {});
    await waitFor(() => expect(retryButton(r)).not.toBeNull());
    writes.push(503);
    fireEvent.click(retryButton(r)!);
    await waitFor(() => expect(writesSent().length).toBe(5));            // check, then save → 503
    const failedAt = writesSent()[4].at;
    await act(async () => {});
    expect(saveLabel(r)).toContain(RETRYING);
    expect(saveLabel(r)).not.toContain(ERROR);
    await advance(2200);
    await waitFor(() => expect(writesSent().length).toBe(6));
    expect(writesSent()[5].at - failedAt).toBeLessThan(2600);
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
  });

  it("timed: the time-up finalize is refused (5xx) and waits for its retry: no «إعادة محاولة الحفظ» once the time is up, though the save error stays", async () => {
    server = stateFor("timed", 6000);
    const r = await ready("timed");
    writes.push(500, 500, 500, 500, 500);
    finalizeStatuses.push(503);
    await typeAndSend(r, "قبل النهاية");
    await advance(4500);
    await waitFor(() => expect(saveLabel(r)).toContain(ERROR));          // near the end no retry is left: the error and its button
    expect(retryButton(r)).not.toBeNull();
    await advance(2000);
    await waitFor(() => expect(reqs.some(x => x.kind === "finalize")).toBe(true));
    await act(async () => {});
    expect(retryButton(r)).toBeNull();
  });

  it("the error, then «حفظ مؤقت والخروج» (its request held): no «إعادة محاولة الحفظ» while pausing", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "pausable" };
    const r = await ready("untimed");
    await exhaust(r, "قبل الإيقاف");
    holds.pause = deferred();
    await pauseNow(r);
    await waitFor(() => expect(reqs.some(x => x.kind === "pause")).toBe(true));
    await act(async () => {});
    expect(retryButton(r)).toBeNull();
    holds.pause.resolve(response(200, { ok: true, state: server }));
  });
});

describe("B2 Review Fix 1 — the short chain belongs to the action only", () => {
  it("a submit whose save failed (short chain): a later edit's failure is retried on the usual schedule again (2 s), not shown as the error at once", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    type(r, "قبل التسليم");
    writes.push(503, 503, 503, 503);
    await submitNow(r);
    for (let i = 0; i < 12 && !(r.container.textContent || "").includes("تعذر حفظ إجاباتك"); i++) await advance(1000);
    await waitFor(() => expect(r.container.textContent).toContain("تعذر حفظ إجاباتك"));
    expect(reqs.some(x => x.kind === "submit")).toBe(false);
    fireEvent.click(r.getByRole("button", { name: "العودة للحل" }));     // back to the questions
    writes.push(503);
    const before = writesSent().length;
    type(r, "بعد التسليم الفاشل");
    await advance(900);
    await waitFor(() => expect(writesSent().length).toBe(before + 1));
    const failedAt = writesSent()[before].at;
    await act(async () => {});
    expect(saveLabel(r)).toContain(RETRYING);
    await advance(1700);
    expect(writesSent().length).toBe(before + 1);                         // not the short chain's 1 s
    await advance(600);
    await waitFor(() => expect(writesSent().length).toBe(before + 2));
    expect(writesSent()[before + 1].at - failedAt).toBeLessThan(2600);
  });

  it("strict: while the exit's save waits for its retry, «تسليم الآن» sends nothing: the exit follows its own save", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    type(r, "الأحدث");
    writes.push(503, 503);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    fireEvent.click(await r.findByRole("button", { name: "مراجعة الإجابات" }));
    fireEvent.click(await r.findByRole("button", { name: "تسليم الامتحان" }));
    await act(async () => {});
    const confirmSubmit = r.queryByRole("button", { name: "تسليم الآن" });
    if (confirmSubmit) fireEvent.click(confirmSubmit);                   // (offered only if the submit did not refuse)
    expect(confirmSubmit).toBeNull();
    for (let i = 0; i < 10 && !reqs.some(x => x.kind === "exit"); i++) await advance(1000);
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    expect(since(at)).toEqual(["save-503", "save-503", "save", "exit"]);
    expect(reqs.find(x => x.kind === "exit")!.values).toEqual({ q1: "الأحدث" });
  });
});

describe("B2 Review Fix 1 — the closing time checked again just before a retry is sent (M2)", () => {
  it("untimed: a read while a retry waits shows the server's clock already past the due date: the retry is not sent; the error and its button", async () => {
    const due = Date.parse(SERVER_NOW) + 10000;
    server = { ...stateFor("untimed"), effectiveDueAt: new Date(due).toISOString() };
    const r = await ready("untimed");
    writes.push(503, 503);
    await typeAndSend(r, "قبل الموعد");                                  // fails; its retry is due 2 s later, well before the due date
    const late = deferred();
    late.resolve(response(200, { ok: true, state: { ...server, serverNow: new Date(due + 500).toISOString() } }));   // the device clock was behind
    reads.push(late);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(2));
    await advance(5000);
    expect(writesSent().length).toBe(1);
    await waitFor(() => expect(saveLabel(r)).toContain(ERROR));
    expect(retryButton(r)).not.toBeNull();
  });
});

describe("B2 Review Fix 1 — a strict exit refused because another attempt is live (409)", () => {
  it("the page goes on: «إعادة محاولة الحفظ» is offered again while a failed save waits, and the usual schedule (2 s) is back", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    holds.exit = deferred();
    await exitBack(r);
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    holds.exit.resolve(response(409, { ok: false, error: "تم بدء محاولة جديدة." }));
    delete holds.exit;
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(2));   // the page re-reads the state
    await act(async () => {});
    writes.push(503, 503);
    type(r, "بعد الرفض");
    await advance(900);
    await waitFor(() => expect(writesSent().length).toBe(2));
    const failedAt = writesSent()[1].at;
    await act(async () => {});
    expect(saveLabel(r)).toContain(RETRYING);
    expect(retryButton(r)).not.toBeNull();
    await advance(1500);
    expect(writesSent().length).toBe(2);                                 // not the exit's short chain (1 s)
    await advance(800);
    await waitFor(() => expect(writesSent().length).toBe(3));
    expect(writesSent()[2].at - failedAt).toBeGreaterThan(1900);
  });
});

describe("B2 Review Fix 1 — the strict exit's guards hold on their own", () => {
  it("strict: even if «إعادة محاولة الحفظ» were pressed during the exit's save, the exit still follows that save (manualSave refuses)", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    type(r, "الأحدث");
    writes.push(503);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    await act(async () => {});
    const btn = retryButton(r);                                          // hidden on this page; a press is tried when it is not
    if (btn) { const check = deferred(); reads.push(check); fireEvent.click(btn); await advance(500); check.resolve(response(200, { ok: true, state: server })); }
    await advance(5000);
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    expect(since(at).filter(k => k !== "get")).toEqual(["save-503", "save", "exit"]);
    expect(reqs.find(x => x.kind === "exit")!.values).toEqual({ q1: "الأحدث" });
  });

  it("strict: the page is hidden while the save error is shown: once the attempt is ended there, «إعادة محاولة الحفظ» is gone", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await exhaust(r, "قبل الإخفاء");
    holds.exit = deferred();
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(reqs.some(x => x.kind === "exit")).toBe(true));
    await act(async () => {});
    expect(retryButton(r)).toBeNull();
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  });
});

// ── Review Fix 2 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const backButton = (r: Mounted) => r.getAllByRole("button", { name: /العودة|رجوع/ })[0] as HTMLButtonElement;
async function strictWithLatestUnsaved(r: Mounted) {
  await typeAndSend(r, "محفوظة");
  await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
  type(r, "الأحدث");
}
async function pressBackAgain(r: Mounted) {                              // a second press, confirmed if the page asks again
  fireEvent.click(backButton(r));
  await act(async () => {});
  const again = r.queryByRole("button", { name: "إنهاء المحاولة والمغادرة" });
  if (again) fireEvent.click(again);
  return !!again;
}
const exitOf = () => reqs.find(x => x.kind === "exit");

describe("B2 Review Fix 2 — nothing cuts the strict exit's own save short (H1b)", () => {
  it("a second back press while the exit's save waits for its retry: no second confirmation; the save is retried and the exit follows it with the latest answer", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    writes.push(503, 503);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    await act(async () => {});
    expect(backButton(r).disabled).toBe(true);                           // the back control is disabled during the exit
    expect(area(r).disabled).toBe(true);                                 // and no answer can change meanwhile
    expect(await pressBackAgain(r)).toBe(false);                         // no second «مغادرة الامتحان» dialog
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["save-503", "save-503", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });

  it("a second back press during the exit save's second wait (two failures already): the short chain runs to its end, then the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    writes.push(503, 503, 503);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    await advance(1100);
    await waitFor(() => expect(writesSent().length).toBe(3));            // failed twice; the next try waits 2 s
    await pressBackAgain(r);
    await advance(300);
    expect(exitOf()).toBeUndefined();
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["save-503", "save-503", "save-503", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(exitOf()!.at - at).toBeGreaterThanOrEqual(2900);
  });
});

describe("B2 Review Fix 2 — the connection drops while the exit's save waits (M3)", () => {
  it("an outage shorter than 1 s: nothing is sent while offline; on reconnect the save goes first, then the exit, with the latest answer", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    writes.push("fail");
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    await act(async () => { goOffline(); });
    const offAt = performance.now();
    await advance(500);
    expect(reqs.filter(x => x.at >= offAt)).toEqual([]);                 // no exit sent offline
    await act(async () => { goOnline(); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-fail", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });

  it("an outage longer than the short chain: nothing at all while offline (no exit); after the reconnect the save, then the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    writes.push("fail");
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    await act(async () => { goOffline(); });
    const offAt = performance.now();
    await advance(15000);
    expect(reqs.filter(x => x.at >= offAt)).toEqual([]);
    const backAt = performance.now();
    await act(async () => { goOnline(); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-fail", "save", "exit"]);
    expect(writesSent()[2].at - backAt).toBeLessThan(500);               // saved right after the reconnect
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });
});

describe("B2 Review Fix 2 — the connection and the exit's save, other orders (M3)", () => {
  it("the exit's save is in flight when the connection drops and fails offline: it waits for the connection, then the save, then the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    const held = deferred();
    writes.push(held);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    await act(async () => { goOffline(); });
    const offAt = performance.now();
    await act(async () => { held.reject(outage()); });
    await advance(15000);
    expect(reqs.filter(x => x.at >= offAt)).toEqual([]);
    const backAt = performance.now();
    await act(async () => { goOnline(); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-held", "save", "exit"]);
    expect(writesSent()[2].at - backAt).toBeLessThan(500);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });

  it("the exit is confirmed while offline: nothing is sent until the connection returns; then the save, then the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    await act(async () => { goOffline(); });
    type(r, "الأحدث");
    await advance(1000);
    const offAt = performance.now();
    await exitBack(r);
    await advance(15000);
    expect(reqs.filter(x => x.at >= offAt)).toEqual([]);
    await act(async () => { goOnline(); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(offAt).filter(k => k !== "get")).toEqual(["save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });

  it("a quick offline / online while the exit's save is in flight, then it fails (503): it is retried on its own chain before the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    const held = deferred(), read = deferred();
    writes.push(held);
    const at = await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    reads.push(read);                                                    // the reconnect's check is slow
    await act(async () => { goOffline(); goOnline(); });
    await act(async () => { held.resolve(response(503, { ok: false, error: "busy" })); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);   // the reconnect's check is still pending: the exit does not wait for it
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-held", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    await act(async () => { read.resolve(response(200, { ok: true, state: server })); });
  });
});

describe("B2 Review Fix 2 — the exit after a refusal, a merge, a close, an adopted attempt", () => {
  it("the exit refused (409, the attempt is still live): the student can go on — «تسليم الآن» submits", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await typeAndSend(r, "محفوظة");
    await waitFor(() => expect(saveLabel(r)).toContain(SAVED));
    holds.exit = deferred();
    await exitBack(r);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    holds.exit.resolve(response(409, { ok: false, error: "تم بدء محاولة جديدة." }));
    delete holds.exit;
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(2));
    await act(async () => {});
    expect(backButton(r).disabled).toBe(false);
    await submitNow(r);
    await waitFor(() => expect(reqs.some(x => x.kind === "submit")).toBe(true));
  });

  it("the exit's save is refused DRAFT_STALE (another tab saved): the merged draft is saved first, then the exit grades it", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed", { two: true });
    await strictWithLatestUnsaved(r);
    server = { ...server, draftRevision: Number(server.draftRevision) + 1, draftAnswers: { q1: { kind: "text", value: "محفوظة" }, q2: { kind: "text", value: "من تبويب آخر" } } };
    const at = await exitBack(r);
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-stale", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث", q2: "من تبويب آخر" });
  });

  it("the page closes while the exit's save waits: nothing is sent afterwards — neither the save nor the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    writes.push(503);
    await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    r.unmount();
    const closedAt = performance.now();
    await advance(10000);
    expect(reqs.filter(x => x.at >= closedAt)).toEqual([]);
  });

  it("another attempt is adopted while the exit's save waits: the exit names the attempt it was confirmed for", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    writes.push(503);
    await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    server = { ...stateFor("untimed"), attemptPolicy: "strict", activeAttempt: { attemptNumber: 2, startedAt: "2026-01-01T10:29:00.000Z", endsAt: "", status: "started", attemptEpoch: 1 }, attemptsUsed: 1 };
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(exitOf()!.attempt).toBe(1);
  });
});

describe("B2 Review Fix 2 — no retry once the margin before the closing time is reached (Q8)", () => {
  it("untimed: the server clock shows 0.5 s left before the due date when a retry is due: it is not sent; the error and its button", async () => {
    const due = Date.parse(SERVER_NOW) + 20000;
    server = { ...stateFor("untimed"), effectiveDueAt: new Date(due).toISOString() };
    const r = await ready("untimed");
    writes.push(503, 503);
    await typeAndSend(r, "قبل الموعد");
    const retryAt = writesSent()[0].at + 2000;                           // the 2 s retry, well before the due date by the page's clock
    const late = deferred();
    late.resolve(response(200, { ok: true, state: { ...server, serverNow: new Date(due - 500 - (retryAt - performance.now())).toISOString() } }));
    reads.push(late);                                                    // the device clock was 17 s behind the server's
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(2));
    await advance(5000);
    expect(writesSent().length).toBe(1);
    await waitFor(() => expect(saveLabel(r)).toContain(ERROR));
    expect(retryButton(r)).not.toBeNull();
  });
});

// ── Review Fix 3 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
// M4: a confirmed strict exit is finished even when the page is left inside the app (back, the task list) during its save; after a
// sign-out nothing is sent; a durable marker (student + assignment + attempt) makes the next open finish it (save, then exit).
const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const TOKEN_A = tokenFor("student-a"), TOKEN_B = tokenFor("student-b");
const SESSION_KEY = "examBankBuilderToken";
// B3 (L11): the durable marker is stored under an opaque name (deviceBinding.ts) and names its student only by the opaque owner.
const durableMarker = (sub: string) => localStorage.getItem("examBankStrictExit:v2:" + copyBinding(sub, "asg1"));
const endedResult = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false };
async function strictExitStarted(writesFirst: WriteOutcome[]) {
  server = { ...stateFor("untimed"), attemptPolicy: "strict" };
  sessionStorage.setItem(SESSION_KEY, TOKEN_A);                          // the tab's platform session (signed in as A)
  const r = await ready("untimed", { token: TOKEN_A });
  await strictWithLatestUnsaved(r);
  writes.push(...writesFirst);
  const at = await exitBack(r);
  await waitFor(() => expect(writesSent().length).toBe(2));
  return { r, at };
}
let textareaShown = false, reopenWatch: MutationObserver | null = null;
async function reopenAs(token: string) {
  const at = performance.now();
  textareaShown = false;                                                 // whether any answer field appears at any moment on this page
  reopenWatch?.disconnect();
  reopenWatch = new MutationObserver(rs => rs.forEach(rec => rec.addedNodes.forEach(n => { if (n instanceof Element && (n.matches("textarea") || n.querySelector("textarea"))) textareaShown = true; })));
  reopenWatch.observe(document.body, { subtree: true, childList: true });
  const r = mount("untimed", { token });
  await waitFor(() => expect(reqs.filter(x => x.kind === "get" && x.at >= at).length).toBeGreaterThanOrEqual(1));
  return { r, at };
}

describe("B2 Review Fix 3 — the page left inside the app during the exit's save (M4)", () => {
  it("online: the exit's save waits for its retry when the student leaves the page; the retry and then the exit are still sent — nothing else", async () => {
    const { r, at } = await strictExitStarted([503]);
    expect(JSON.parse(durableMarker("student-a")!)).toMatchObject({ attemptNumber: 1, startedAt: START, owner: copyOwner("student-a") });
    r.unmount();                                                         // the browser's back / the task list: the page is unmounted
    const leftAt = performance.now();
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    await advance(5000);
    expect(since(leftAt)).toEqual(["save", "exit"]);                    // only the flow's own save and the exit, nothing else
    expect(since(at)).toEqual(["save-503", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(exitOf()!.token).toBe(TOKEN_A);
    expect(server.activeAttempt).toBeNull();                             // the strict attempt is ended
    expect(durableMarker("student-a")).toBeNull();                      // and its marker removed once the exit is confirmed
  });

  it("online: the exit's save is in flight when the student leaves; it succeeds, then the exit is sent", async () => {
    const held = deferred();
    const { r, at } = await strictExitStarted([held]);
    r.unmount();
    await act(async () => { held.resolve(apply({ answers: { q1: { kind: "text", value: "الأحدث" } } })); });
    for (let i = 0; i < 5 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["save-held", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(server.activeAttempt).toBeNull();
  });

  it("offline: the student leaves the page during the outage; nothing is sent while offline; after the reconnect the save, then the exit", async () => {
    const { r, at } = await strictExitStarted(["fail"]);
    await act(async () => { goOffline(); });
    r.unmount();
    const leftAt = performance.now();
    await advance(30000);
    expect(reqs.filter(x => x.at >= leftAt)).toEqual([]);
    const backAt = performance.now();
    await act(async () => { goOnline(); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["save-fail", "save", "exit"]);
    expect(writesSent()[2].at - backAt).toBeLessThan(500);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(server.activeAttempt).toBeNull();
  });

  it("the exit's save in flight fails after the student left the page: its retry is still sent, then the exit", async () => {
    const held = deferred();
    const { r, at } = await strictExitStarted([held]);
    r.unmount();
    await act(async () => { held.resolve(response(503, { ok: false, error: "تعذر الحفظ التلقائي." })); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["save-held", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });

  it("DRAFT_STALE on the exit's save after the student left the page: the server's draft is still read and merged, the merged draft saved, then the exit", async () => {
    const { r, at } = await strictExitStarted([503]);
    server = { ...server, draftRevision: Number(server.draftRevision) + 1, draftAnswers: { q1: { kind: "text", value: "من جهاز آخر" } } };
    r.unmount();
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-503", "save-stale", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
  });

  it("the left page's exit flow leaves no connection listener behind once it ends", async () => {
    const added: EventListenerOrEventListenerObject[] = [], removed: EventListenerOrEventListenerObject[] = [];
    const add = vi.spyOn(window, "addEventListener"), rem = vi.spyOn(window, "removeEventListener");
    try {
      const { r } = await strictExitStarted([503]);
      add.mockClear(); rem.mockClear();
      r.unmount();
      for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
      await waitFor(() => expect(exitOf()).toBeTruthy());
      await advance(2000);
      for (const [t, h] of add.mock.calls) if (t === "online" || t === "offline") added.push(h as EventListenerOrEventListenerObject);
      for (const [t, h] of rem.mock.calls) if (t === "online" || t === "offline") removed.push(h as EventListenerOrEventListenerObject);
      expect(added.length).toBeGreaterThan(0);                           // the flow followed the connection after the unmount …
      expect(added.filter(h => !removed.includes(h))).toEqual([]);       // … and removed every listener it added
    } finally { add.mockRestore(); rem.mockRestore(); }
  });

  it("sign-out while an earlier save is in flight and the exit's save waits behind it: that save and the exit are never sent", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("untimed", { token: TOKEN_A });
    const held = deferred();
    writes.push(held);
    await typeAndSend(r, "محفوظة");                                      // in flight
    type(r, "الأحدث");
    await exitBack(r);                                                   // the exit's save is queued behind it
    await act(async () => {});
    sessionStorage.removeItem(SESSION_KEY);
    r.unmount();
    const outAt = performance.now();
    await act(async () => { held.resolve(apply({ answers: { q1: { kind: "text", value: "محفوظة" } } })); });
    await advance(30000);
    expect(reqs.filter(x => x.at >= outAt)).toEqual([]);
    expect(writesSent().map(w => w.kind)).toEqual(["save-held"]);
    expect(durableMarker("student-a")).not.toBeNull();
  });

  it("sign-out during the exit's save: nothing is sent with A's session afterwards; A's marker stays; A signs in again and opens the exam: no edit — the save, then the exit", async () => {
    const { r } = await strictExitStarted([503]);
    sessionStorage.removeItem(SESSION_KEY);                              // «تسجيل الخروج»: the session leaves the tab, then the page closes
    r.unmount();
    const outAt = performance.now();
    await advance(30000);
    expect(reqs.filter(x => x.at >= outAt)).toEqual([]);
    expect(server.activeAttempt).not.toBeNull();
    expect(durableMarker("student-a")).not.toBeNull();
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const { r: again, at } = await reopenAs(TOKEN_A);
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["get", "save", "exit"]);
    expect(writesSent()[writesSent().length - 1].value).toBe("الأحدث");
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(textareaShown).toBe(false);                                   // never the questions again
    expect(again.container.querySelector("textarea")).toBeNull();
    expect(server.activeAttempt).toBeNull();
    expect(durableMarker("student-a")).toBeNull();
  });
});

describe("B2 Review Fix 3 — reopening an attempt whose strict exit is pending", () => {
  async function closeTabDuringExitSave() {
    const held = deferred();
    const { r } = await strictExitStarted([held]);
    sessionStorage.clear();                                              // the tab is gone: its session storage with it
    window.dispatchEvent(new Event("pagehide"));
    r.unmount();
    const closedAt = performance.now();
    await act(async () => { held.reject(outage()); });                   // the request in flight dies with the tab
    await advance(10000);
    expect(reqs.filter(x => x.at >= closedAt)).toEqual([]);
    expect(exitOf()).toBeUndefined();
  }

  it("a tab closed during the exit's save, then the exam opened again (new tab, same student): no edit — the newest device copy is saved, then the exit", async () => {
    await closeTabDuringExitSave();
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const { r, at } = await reopenAs(TOKEN_A);
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["get", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(exitOf()!.attempt).toBe(1);
    expect(textareaShown).toBe(false);                                   // the questions were never shown again
    expect(r.container.textContent).toContain("النتيجة");
    expect(durableMarker("student-a")).toBeNull();
  });

  it("the exam opened again after the server already ended the attempt: the ended state only — no save, no exit; the marker is removed", async () => {
    await closeTabDuringExitSave();
    server = { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, latestResult: endedResult, attempts: [endedResult] };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const { r, at } = await reopenAs(TOKEN_A);
    await advance(5000);
    expect(since(at)).toEqual(["get"]);
    expect(r.container.querySelector("textarea")).toBeNull();
    expect(durableMarker("student-a")).toBeNull();
  });

  it("the exam opened again after the attempt's time is up: no save, no exit; the marker is removed (the server's time-up governs)", async () => {
    await closeTabDuringExitSave();
    server = { ...server, attemptExpired: true, canWrite: false };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const { at } = await reopenAs(TOKEN_A);
    await advance(5000);
    expect(since(at).filter(k => k.startsWith("save") || k === "exit")).toEqual([]);
    expect(durableMarker("student-a")).toBeNull();
  });

  it("while the reopened page's save is in flight, a reconnect, a visible page and «عرض النتيجة» send no exit: the exit follows the save", async () => {
    await closeTabDuringExitSave();
    const held = deferred();
    writes.push(held);
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const { r, at } = await reopenAs(TOKEN_A);
    await waitFor(() => expect(since(at)).toEqual(["get", "save-held"]));
    await act(async () => { goOnline(); });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    const show = r.queryByRole("button", { name: "عرض النتيجة" });
    if (show) await act(async () => { fireEvent.click(show); });
    await advance(3000);
    expect(exitOf()).toBeUndefined();
    await act(async () => { held.resolve(apply({ answers: { q1: { kind: "text", value: "الأحدث" } } })); });
    for (let i = 0; i < 5 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    await advance(3000);
    expect(since(at).filter(k => k !== "get")).toEqual(["save-held", "exit"]);   // a read on the reconnect is harmless
    expect(show).not.toBeNull();
  });

  it("a reload with the marker while the exit's save waits (same tab): no edit — the save, then the exit", async () => {
    const { r } = await strictExitStarted([503]);
    sessionStorage.removeItem(SESSION_KEY);                              // a reload ends this page's JavaScript: nothing more from it
    r.unmount();
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const { r: again, at } = await reopenAs(TOKEN_A);
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at)).toEqual(["get", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث" });
    expect(textareaShown).toBe(false);
    expect(again.container.querySelector("textarea")).toBeNull();
  });

  it("the exam opened again inside the app while the left page's exit flow still waits: one flow at a time — its save, then the exit; nothing is saved after the exit", async () => {
    const { r, at } = await strictExitStarted([503]);
    r.unmount();                                                         // back to the task list (the flow goes on) …
    await reopenAs(TOKEN_A);                                             // … and straight back into the exam
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    await advance(10000);
    const ex = exitOf()!;
    expect(writesSent().filter(w => w.at > ex.at)).toEqual([]);
    expect(since(at).filter(k => k !== "get" && k !== "exit")).toEqual(["save-503", "save"]);
    expect(ex.values).toEqual({ q1: "الأحدث" });
    expect(textareaShown).toBe(false);
  });

  it("another student on the same device: A's pending exit (lost while A's page was hidden) is ignored — B's attempt is not ended and nothing of A's is sent", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const a = await ready("untimed", { token: TOKEN_A });
    await typeAndSend(a, "إجابة أ");
    await waitFor(() => expect(saveLabel(a)).toContain(SAVED));
    type(a, "إجابة أ الأحدث");
    holds.exit = deferred();                                             // A's keepalive exit never arrives
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(exitOf()).toBeTruthy());
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    sessionStorage.removeItem(SESSION_KEY);
    a.unmount();
    delete holds.exit;
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };        // B's own live attempt (the same attempt number and start)
    sessionStorage.setItem(SESSION_KEY, TOKEN_B);
    const { r: b, at } = await reopenAs(TOKEN_B);
    await b.findByPlaceholderText("اكتب إجابتك هنا...");
    await advance(3000);
    expect(area(b).disabled).toBe(false);
    expect(area(b).value).toBe("");
    expect(reqs.filter(x => x.at >= at && (x.kind === "exit" || x.token === TOKEN_A))).toEqual([]);
    expect(writesSent().filter(w => w.at >= at)).toEqual([]);
    expect(server.activeAttempt).not.toBeNull();
  });
});

describe("B2 Review Fix 3 — the exit's saves: coalesced reconnects (L7), a merge read that fails (L8)", () => {
  it("ten reconnects while the exit's save keeps failing: one exit save at a time — its short chain (4 tries), then the exit; nothing after it", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed");
    await strictWithLatestUnsaved(r);
    for (let i = 0; i < 60; i++) writes.push(503);
    const at = await exitBack(r);
    for (let i = 0; i < 10; i++) {
      await advance(300);
      await act(async () => { goOffline(); });
      await advance(200);
      await act(async () => { goOnline(); });
    }
    for (let i = 0; i < 30 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    await advance(5000);
    const ex = exitOf()!;
    expect(writesSent().filter(w => w.at >= at && w.at <= ex.at).length).toBe(4);
    expect(writesSent().filter(w => w.at > ex.at)).toEqual([]);
  });

  it("DRAFT_STALE on the exit's save and the merge read fails once: the read is tried again within the exit's chain; the merged draft is saved, then the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed", { two: true });
    await strictWithLatestUnsaved(r);
    server = { ...server, draftRevision: Number(server.draftRevision) + 1, draftAnswers: { q1: { kind: "text", value: "محفوظة" }, q2: { kind: "text", value: "من تبويب آخر" } } };
    reads.push("fail");
    const at = await exitBack(r);
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-stale", "save-stale", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث", q2: "من تبويب آخر" });
  });

  it("DRAFT_STALE on the exit's save, the connection drops before the merged save: nothing while offline; after the reconnect the merged save, then the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    const r = await ready("untimed", { two: true });
    await strictWithLatestUnsaved(r);
    server = { ...server, draftRevision: Number(server.draftRevision) + 1, draftAnswers: { q1: { kind: "text", value: "محفوظة" }, q2: { kind: "text", value: "من تبويب آخر" } } };
    const held = deferred();
    reads.push(held);                                                    // the merge read is held
    const at = await exitBack(r);
    await advance(200);
    await act(async () => { goOffline(); });
    const offAt = performance.now();
    await act(async () => { held.resolve(response(200, { ok: true, state: server })); });
    await advance(15000);
    expect(reqs.filter(x => x.at > offAt)).toEqual([]);
    await act(async () => { goOnline(); });
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(since(at).filter(k => k !== "get")).toEqual(["save-stale", "save", "exit"]);
    expect(exitOf()!.values).toEqual({ q1: "الأحدث", q2: "من تبويب آخر" });
  });
});

describe("B2 Review Fix 3 — the margin and the end, pinned (L6)", () => {
  it("timed: an answer typed 1.6 s before the end is sent (a first send is not held back by the retry margin)", async () => {
    server = { ...stateFor("timed", 4000) };
    const r = await ready("timed");
    await advanceTo(t0 + 2400);
    type(r, "اللحظة الأخيرة");
    await advance(1000);
    expect(writesSent().map(w => w.value)).toEqual(["اللحظة الأخيرة"]);
  });

  it("untimed with a due date: an answer typed 1.6 s before the due date is sent", async () => {
    server = { ...stateFor("untimed"), effectiveDueAt: new Date(Date.parse(SERVER_NOW) + 4000).toISOString() };
    const r = await ready("untimed");
    await advanceTo(t0 + 2400);
    type(r, "قبل الموعد");
    await advance(1000);
    expect(writesSent().map(w => w.value)).toEqual(["قبل الموعد"]);
  });

  for (const [leftMs, sentAgain] of [[900, false], [1150, true]] as const) {
    it(`untimed: the server clock shows ${leftMs} ms left before the due date when a retry is due: ${sentAgain ? "it is sent (more than the 1 s margin)" : "it is not sent (within the 1 s margin)"}`, async () => {
      const due = Date.parse(SERVER_NOW) + 20000;
      server = { ...stateFor("untimed"), effectiveDueAt: new Date(due).toISOString() };
      const r = await ready("untimed");
      writes.push(503);
      await typeAndSend(r, "قرب الموعد");
      const retryAt = writesSent()[0].at + 2000;
      const late = deferred();
      late.resolve(response(200, { ok: true, state: { ...server, serverNow: new Date(due - leftMs - (retryAt - performance.now())).toISOString() } }));
      reads.push(late);
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
      await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(2));
      await advance(5000);
      expect(writesSent().length).toBe(sentAgain ? 2 : 1);
      if (!sentAgain) await waitFor(() => expect(saveLabel(r)).toContain(ERROR));
    });
  }

  it("timed, strict: the exit's chain is bounded by the end — its last retry is moved before the end, and the exit is sent before the end", async () => {
    server = { ...stateFor("timed", 5200), attemptPolicy: "strict" };
    const r = await ready("timed");
    await strictWithLatestUnsaved(r);
    writes.push(503, 503, 503);
    const at = await exitBack(r);
    const end = t0 + 5200;
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(exitOf()!.at).toBeLessThan(end);
    expect(writesSent().filter(w => w.at >= at).every(w => end - w.at >= 1000)).toBe(true);
    expect(writesSent().filter(w => w.at >= at).length).toBe(3);
  });
});

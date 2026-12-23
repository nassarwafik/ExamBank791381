// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

// B1 review fix 2 — the reconnect recovery never writes into an attempt other than the one it started for. A question whose card
// could not be displayed leaves a REPORT (question id + code) that rides with every save and with the submit (Phase 21E.3); while
// the server has not confirmed it, the page counts it as unsaved and the reconnect recovery retries it like an unsaved answer.
// Before this fix that unconfirmed report outlived the attempt it belonged to:
// - the submit carried it, but did not mark it confirmed (it marked only the answers), and
// - the recovery re-bound itself to whatever attempt its read adopted.
// So a reconnect check waiting for its automatic retry while the student submitted (variant B, new with the automatic retry), a
// reconnect on the result screen (variant A, older), or a reconnect after another device submitted (variant C, older) read the
// next legacy attempt and wrote an empty draft with the FIRST attempt's report into it: the server pre-creates attempt 2 with that
// report, and a blank answer to that question in attempt 2 is then held for the teacher instead of graded.
// The same unconfirmed report also keeps a recovery alive while a submit or a time-up finalize runs; it must not write then.
// Fake data only; the card failure is simulated as in StudentExamPage.renderFailure.21e3.test.tsx.

const ctl = vi.hoisted(() => ({ mode: "throw" as "ok" | "throw" }));
vi.mock("./questionTypes/studentRegistry", async importOriginal => {
  const orig = await importOriginal<typeof import("./questionTypes/studentRegistry")>();
  function Controlled({ onAnswer }: { onAnswer: (a: unknown) => void }) {
    if (ctl.mode === "throw") throw new Error("internal detail");
    return <label>رقم <input aria-label="الإجابة الرقمية" onChange={e => onAnswer({ kind: "numeric", value: e.target.value })} /></label>;
  }
  return { ...orig, resolveStudentRenderer: (raw: unknown, v: unknown) => (raw === "numericResponse" ? { key: "numericResponse", version: 1, label: "إجابة رقمية", ownsImage: false, Renderer: Controlled } : orig.resolveStudentRenderer(raw, v)) };
});
import StudentExamPage from "./StudentExamPage";

const START = "2026-01-01T10:00:00.000Z";
const SERVER_NOW = "2026-01-01T10:30:00.000Z";
const Q1 = { examQuestionId: "q1", presentationType: "multipleChoice", text: "ما هي عاصمة فلسطين؟", marks: 2, options: [{ text: "القدس" }, { text: "رام الله" }] };
const QN = { examQuestionId: "qn", type: "numericResponse", questionTypeVersion: 1, text: "كم عدد طبقات نموذج OSI؟", marks: 1 };
const Q3 = { examQuestionId: "q3", presentationType: "open", text: "اشرح مفهوم الشبكة المحلية.", marks: 3 };
const exam = { title: "امتحان", metadata: {}, presentationTheme: "default", questions: [Q1, QN, Q3] };
type Mode = "legacy" | "untimed" | "timed";
const assignmentFor = (mode: Mode) => ({ assignmentId: "asgB1r2", title: "واجب الشبكات", instructions: "", openAt: "", dueAt: "", effectiveDueAt: "", maxAttempts: 2,
  durationMinutes: mode === "timed" ? 60 : 0, requiresStart: false, timed: false, questionCount: 3, totalMarks: 6, exam });
const base = {
  attemptsUsed: 0, allowedAttempts: 2, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "",
  durationMinutes: 0, timed: false, attemptModelVersion: 0, requiresStart: false, serverNow: SERVER_NOW,
  activeAttempt: null as null | Record<string, unknown>, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: false, canWrite: true, draftAnswers: {}, draftSavedAt: "", draftRevision: 0, latestResult: null as unknown, attempts: [] as unknown[]
};
function stateFor(mode: Mode, attemptNumber = 1, startedAt = START, endsAt = "2026-01-01T11:30:00.000Z"): Record<string, unknown> {
  if (mode === "legacy") return { ...base };
  const timed = mode === "timed";
  return { ...base, attemptModelVersion: 2, requiresStart: true, timed, durationMinutes: timed ? 60 : 0,
    activeAttempt: { attemptNumber, startedAt, endsAt: timed ? endsAt : "", status: "started", attemptEpoch: 1 },
    effectiveAttemptEndsAt: timed ? endsAt : "" };
}
const resultOf = (n: number) => ({ attemptNumber: n, submittedAt: SERVER_NOW, score: 2, totalMarks: 6, percentage: 33.3, manualReviewMarks: 1, finalized: false, gradingStatus: "pendingReview", teacherFeedback: "", technicalHolds: 1 });
// What the server holds once attempt 1 of a legacy assignment with two attempts was submitted: the next attempt may be written.
const legacyAfterSubmit = () => ({ ...base, attemptsUsed: 1, canAttempt: true, canWrite: true, draftAnswers: {}, draftRevision: 7, latestResult: resultOf(1), attempts: [resultOf(1)] });

type Deferred = { promise: Promise<Response>; resolve: (r: Response) => void };
function deferred(): Deferred {
  let resolve: (r: Response) => void = () => {};
  const promise = new Promise<Response>(res => { resolve = res; });
  return { promise, resolve };
}
const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: () => "" } }) as unknown as Response;
const outage = () => new TypeError("synthetic outage");

// The simulated server. Every request is logged in order (GET, or the POST action); reads, draft writes and the submit are scripted.
let server: Record<string, unknown>;
let reads: Array<"ok" | "fail" | Deferred> = [], writes: Array<"ok" | "fail"> = [], log: string[] = [];
let saves: Array<Record<string, unknown>> = [], submitGate: Deferred | null = null, finalizeGate: Deferred | null = null;
let afterSubmit: () => Record<string, unknown> = legacyAfterSubmit;
function installFetch() {
  reads = []; writes = []; log = []; saves = []; submitGate = null; finalizeGate = null; afterSubmit = legacyAfterSubmit;
  (globalThis as { fetch?: unknown }).fetch = vi.fn((url: string, init?: RequestInit) => {
    const method = (init && init.method) || "GET";
    if (!url.includes("/api/student-submission/")) return Promise.resolve(response(404, { ok: false, error: "nf" }));
    if (method === "GET") {
      log.push("get");
      const next = reads.shift() ?? "ok";
      if (next === "fail") return Promise.reject(outage());
      if (next === "ok") return Promise.resolve(response(200, { ok: true, state: server }));
      return next.promise;
    }
    const b = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
    if (b.action === "saveDraft") {
      if (writes.shift() === "fail") { log.push("saveDraft-fail"); return Promise.reject(outage()); }
      log.push("saveDraft"); saves.push(b);
      // As the real server: a legacy write after a submit pre-creates the next attempt, and the report is stored on the draft.
      server = { ...server, draftAnswers: b.answers, draftRevision: Number(server.draftRevision) + 1, draftSavedAt: "2026-01-01T10:31:00.000Z",
        ...(Array.isArray(b.renderFailures) ? { draftRenderFailures: b.renderFailures } : {}) };
      return Promise.resolve(response(200, { ok: true, savedAt: server.draftSavedAt, draftRevision: server.draftRevision, serverNow: SERVER_NOW }));
    }
    if (b.action === "submit") {
      log.push("submit");
      const accept = () => { server = afterSubmit(); return response(200, { ok: true, result: resultOf(1), state: server }); };
      return submitGate ? submitGate.promise.then(r => (r.status === 200 ? accept() : r)) : Promise.resolve(accept());
    }
    if (b.action === "finalizeTimedOutAttempt") {
      log.push("finalize");
      const result = { ...resultOf(1), timedOut: true };
      const answer = () => { server = { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] }; return response(200, { ok: true, result, state: server }); };
      return finalizeGate ? finalizeGate.promise.then(answer) : Promise.resolve(answer());
    }
    return Promise.resolve(response(400, { ok: false, error: "unexpected" }));
  }) as unknown as typeof fetch;
}
const setNavigatorOnline = (v: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, value: v });
const goOffline = () => { setNavigatorOnline(false); window.dispatchEvent(new Event("offline")); };
const goOnline = () => { setNavigatorOnline(true); window.dispatchEvent(new Event("online")); };
const reconnect = async () => { await act(async () => { goOffline(); }); await act(async () => { goOnline(); }); };
const next = () => fireEvent.click(screen.getByRole("button", { name: "التالي" }));
const reads_ = () => log.filter(e => e === "get").length;
// The faked clock advances on its own; the back-offs are skipped over explicitly.
const useClock = () => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
// B2 — a failed save is retried automatically after about 2 s, 5 s, 10 s and 20 s (±20 %): five tries in all. Skip over them until
// the given number of failed tries is logged.
async function skipSaveRetries(fails: number) {
  for (let i = 0; i < 20 && log.filter(e => e === "saveDraft-fail").length < fails; i++) await vi.advanceTimersByTimeAsync(5000);
  await waitFor(() => expect(log.filter(e => e === "saveDraft-fail").length).toBe(fails));
}

beforeEach(() => {
  window.scrollTo = (() => {}) as unknown as typeof window.scrollTo;
  window.scrollBy = (() => {}) as unknown as typeof window.scrollBy;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  setNavigatorOnline(true);
  installFetch();
  ctl.mode = "throw";
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); setNavigatorOnline(true); });

// Attempt 1: the student answers q1 (saved), then reaches qn, whose card cannot be displayed. The report's own save fails on every
// try (the network drops each request; five tries since B2), so the server never confirmed the report: the page counts it as unsaved.
async function answeredWithUnconfirmedReport(mode: Mode) {
  server = stateFor(mode);
  render(<StudentExamPage token="t" assignment={assignmentFor(mode) as never} studentName="أحمد" className="الحادي عشر" onBack={vi.fn()} onLogout={vi.fn()} />);
  await screen.findByText("ما هي عاصمة فلسطين؟");
  fireEvent.click(screen.getByLabelText("القدس"));
  await vi.advanceTimersByTimeAsync(900);
  await waitFor(() => expect(log).toContain("saveDraft"));
  writes.push("fail", "fail", "fail", "fail", "fail");
  next();
  await screen.findByTestId("question-recovery");
  await vi.advanceTimersByTimeAsync(1300);                               // the report's sync fires…
  await waitFor(() => expect(log.filter(e => e === "saveDraft-fail").length).toBe(1));
  await skipSaveRetries(5);                                              // …and its retries (B2: 2 s, 5 s, 10 s, 20 s) fail too
  expect(saves.length).toBe(1);
  expect(saves[0].renderFailures).toBeUndefined();                      // the server holds the answer, not the report
}
async function toReview() {
  next();
  await screen.findByText("اشرح مفهوم الشبكة المحلية.");
  fireEvent.click(await screen.findByRole("button", { name: "مراجعة الإجابات" }));
  await screen.findByRole("button", { name: "تسليم الامتحان" });
}
async function pressSubmit() {
  fireEvent.click(screen.getByRole("button", { name: "تسليم الامتحان" }));
  fireEvent.click(await screen.findByRole("button", { name: "تسليم الآن" }));
}

describe("B1 review fix 2 — no write after a submit into the next attempt", () => {
  it("legacy (variant B): a reconnect check waits for its automatic retry, the student submits meanwhile: after the submit nothing more is sent", async () => {
    useClock();
    await answeredWithUnconfirmedReport("legacy");
    await toReview();
    reads.push("fail", "fail", "fail");                                  // the check fails; its retries at 1 s, 3 s and 7 s are pending
    await reconnect();
    await waitFor(() => expect(reads_()).toBe(2));
    await pressSubmit();
    await screen.findByText(/تم تسليم المحاولة 1/);
    expect(reads_()).toBeLessThan(5);                                     // a retry of the check was still pending at the submit
    const submitAt = log.indexOf("submit");
    const submitted = saves.length;
    await vi.advanceTimersByTimeAsync(12000);
    await act(async () => {});
    expect(log.slice(submitAt + 1)).toEqual([]);                          // the pending retry stopped: no read, no write
    expect(saves.length).toBe(submitted);
    expect(server.draftRenderFailures).toBeUndefined();                   // attempt 2 holds no report of attempt 1
  });

  it("legacy (variant A): offline and back online on the result screen: the check reads, nothing is written", async () => {
    useClock();
    await answeredWithUnconfirmedReport("legacy");
    await toReview();
    await pressSubmit();
    await screen.findByText(/تم تسليم المحاولة 1/);
    const submitAt = log.indexOf("submit");
    await reconnect();
    await waitFor(() => expect(log.slice(submitAt + 1)).toContain("get"));
    await vi.advanceTimersByTimeAsync(12000);
    await act(async () => {});
    expect(log.slice(submitAt + 1).filter(e => e !== "get")).toEqual([]);
    expect(server.draftRenderFailures).toBeUndefined();
    expect(screen.getByText(/تم تسليم المحاولة 1/)).toBeTruthy();
  });

  it("legacy (variant C): another device submitted attempt 1; this tab reconnects: it shows the result and writes nothing into attempt 2", async () => {
    useClock();
    await answeredWithUnconfirmedReport("legacy");
    server = legacyAfterSubmit();                                         // submitted elsewhere; attempt 2 may be written
    const before = log.length;
    await reconnect();
    await waitFor(() => expect(log.slice(before)).toContain("get"));
    await screen.findAllByText(/المحاولة 1/);                             // the result of attempt 1 is shown
    await vi.advanceTimersByTimeAsync(12000);
    await act(async () => {});
    expect(log.slice(before).filter(e => e !== "get")).toEqual([]);
    expect(server.draftRenderFailures).toBeUndefined();
  });

  it("untimed (variant C): another device submitted attempt 1 and started attempt 2; this tab reconnects and adopts it: nothing is written into attempt 2", async () => {
    useClock();
    await answeredWithUnconfirmedReport("untimed");
    server = { ...stateFor("untimed", 2, "2026-01-01T12:00:00.000Z"), attemptsUsed: 1, latestResult: resultOf(1), attempts: [resultOf(1)] };
    const before = log.length;
    await reconnect();
    await waitFor(() => expect(log.slice(before)).toContain("get"));
    await screen.findByText("ما هي عاصمة فلسطين؟");                       // attempt 2 adopted, from its first question
    await vi.advanceTimersByTimeAsync(12000);
    await act(async () => {});
    expect(log.slice(before).filter(e => e !== "get")).toEqual([]);
    expect(server.draftRenderFailures).toBeUndefined();
  });
});

describe("B1 review fix 2 — no write while a submit or a time-up finalize runs", () => {
  it("legacy: the check's automatic retry comes due while the submit is in flight: nothing is written until it is answered, nor after", async () => {
    useClock();
    await answeredWithUnconfirmedReport("legacy");
    await toReview();
    reads.push("fail", "fail", "fail");
    await reconnect();
    await waitFor(() => expect(reads_()).toBe(2));
    submitGate = deferred();                                              // the submit is held on the server
    await pressSubmit();
    await waitFor(() => expect(log).toContain("submit"));
    const submitAt = log.indexOf("submit");
    await vi.advanceTimersByTimeAsync(12000);                             // every retry of the check came due meanwhile
    await act(async () => {});
    expect(log.slice(submitAt + 1)).toEqual([]);                          // not a write racing the submit
    submitGate.resolve(response(200, {}));
    await screen.findByText(/تم تسليم المحاولة 1/);
    await vi.advanceTimersByTimeAsync(12000);
    await act(async () => {});
    expect(log.slice(submitAt + 1)).toEqual([]);
    expect(server.draftRenderFailures).toBeUndefined();
  });

  it("timed: the deadline passes during a submit the server then refuses; while the time-up finalize runs, a reconnect writes nothing", async () => {
    useClock();
    const ends = new Date(Date.parse(SERVER_NOW) + 60000).toISOString();
    const timed = () => stateFor("timed", 1, START, ends);
    server = timed();
    render(<StudentExamPage token="t" assignment={assignmentFor("timed") as never} studentName="أحمد" className="الحادي عشر" onBack={vi.fn()} onLogout={vi.fn()} />);
    await screen.findByText("ما هي عاصمة فلسطين؟");
    fireEvent.click(screen.getByLabelText("القدس"));
    await vi.advanceTimersByTimeAsync(900);
    await waitFor(() => expect(log).toContain("saveDraft"));
    writes.push("fail", "fail", "fail", "fail", "fail");
    next();
    await screen.findByTestId("question-recovery");
    await vi.advanceTimersByTimeAsync(1300);
    await skipSaveRetries(5);
    await toReview();
    submitGate = deferred();
    finalizeGate = deferred();
    await pressSubmit();
    await waitFor(() => expect(log).toContain("submit"));
    await vi.advanceTimersByTimeAsync(60000);                             // the deadline passes while the submit is in flight
    await waitFor(() => expect(log).toContain("finalize"));               // the time-up finalize starts (held)
    const held = deferred();
    reads.push(held);                                                     // the page's reconcile read after the refusal is held too
    server = { ...timed(), attemptExpired: true };
    submitGate.resolve(response(409, { ok: false, error: "انتهى وقت المحاولة." }));
    await waitFor(() => expect(log.filter(e => e === "get").length).toBeGreaterThan(1));
    const finalizeAt = log.indexOf("finalize");
    await reconnect();                                                     // the connection drops and returns meanwhile
    await vi.advanceTimersByTimeAsync(12000);
    await act(async () => {});
    expect(log.slice(finalizeAt + 1).filter(e => e.startsWith("saveDraft"))).toEqual([]);
    held.resolve(response(200, { ok: true, state: server }));
    finalizeGate.resolve(response(200, {}));
    await vi.advanceTimersByTimeAsync(2000);
    await act(async () => {});
    expect(log.slice(finalizeAt + 1).filter(e => e.startsWith("saveDraft"))).toEqual([]);
  });
});

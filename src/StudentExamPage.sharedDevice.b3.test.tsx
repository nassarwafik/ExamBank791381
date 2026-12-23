// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi, onTestFinished } from "vitest";
import { render, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";

// B3 — shared-device protection (docs/enterprise-shared-device-protection-b3.md). The real page against the B2 scripted fetch (copied
// from StudentExamPage.saveRetry.b2.test.tsx; every request also records whether it was sent with keepalive). Two students use the
// same device one after the other; the exam's device copies (the D1 answer copy, the B2 strict-exit marker) are checked through the
// storage itself and through what each page shows and sends. Synthetic ids and answers only.
const START = "2026-01-01T10:00:00.000Z";
const SERVER_NOW = "2026-01-01T10:30:00.000Z";
const base = {
  attemptsUsed: 0, allowedAttempts: 2, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "",
  durationMinutes: 0, timed: false, attemptModelVersion: 0, requiresStart: false, serverNow: SERVER_NOW,
  activeAttempt: null as null | Record<string, unknown>, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: false, canWrite: true, draftAnswers: {}, draftSavedAt: "", draftRevision: 0, latestResult: null, attempts: []
};
type Mode = "legacy" | "untimed" | "timed";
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
type Req = { kind: string; at: number; token: string; value?: string; values?: Record<string, string | undefined>; attempt?: unknown; keepalive?: boolean };
let server: Record<string, unknown>;
let reads: Array<"ok" | "fail" | Deferred> = [], writes: WriteOutcome[] = [], reqs: Req[] = [];
// Review Fix 1: a request of this kind may be held (pause / exit / submit), and the time-up finalize may be refused (5xx).
let holds: Record<string, Deferred> = {}, finalizeStatuses: number[] = [];
const valuesOf = (answers: unknown) => Object.fromEntries(Object.entries((answers || {}) as Record<string, { value?: string }>).map(([k, v]) => [k, v && v.value]));
function apply(b: Record<string, unknown>) {
  const revision = Number(server.draftRevision) + 1;
  server = { ...server, draftAnswers: b.answers, draftRevision: revision, draftSavedAt: "2026-01-01T10:3" + Math.min(revision, 9) + ":0" + Math.min(revision, 9) + ".000Z" };
  return response(200, { ok: true, savedAt: server.draftSavedAt, draftRevision: revision, serverNow: SERVER_NOW });
}
function installFetch() {
  reads = []; writes = []; reqs = []; holds = {}; finalizeStatuses = [];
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
      // the time-up finalize grades the SERVER draft
      const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false, timedOut: true };
      server = { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] };
      return Promise.resolve(response(200, { ok: true, result, state: server }));
    }
    if (b.action === "submit") {
      reqs.push({ kind: "submit", at, token, values: valuesOf(b.answers) });
      if (holds.submit) return holds.submit.promise;
      const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false };
      server = { ...server, activeAttempt: null, canWrite: server.attemptModelVersion ? false : true, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] };
      return Promise.resolve(response(200, { ok: true, result, state: server }));
    }
    if (b.action === "pauseAttempt" || b.action === "finalizeIntegrityExit") {
      // a pause carries the answers; an exit grades the SERVER draft, recorded as it was when the exit arrived
      reqs.push({ kind: b.action === "pauseAttempt" ? "pause" : "exit", at, token, values: valuesOf(b.action === "pauseAttempt" ? b.answers : server.draftAnswers), attempt: b.expectedAttemptNumber, keepalive: !!init?.keepalive });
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
const onLogout = vi.fn();
function mount(mode: Mode, opts: { token?: string; two?: boolean } = {}) {
  return render(<StudentExamPage token={opts.token || "t"} assignment={assignmentFor(mode, opts.two) as never} studentName="أحمد" className="ص" onBack={() => {}} onLogout={onLogout} />);
}
type Mounted = ReturnType<typeof mount>;
const area = (r: Mounted) => r.container.querySelector("textarea") as HTMLTextAreaElement;
const type = (r: Mounted, value: string) => fireEvent.change(area(r), { target: { value } });
const writesSent = () => reqs.filter(x => x.kind.startsWith("save"));
// Everything the page showed at any moment (MutationObserver), so "never shown" is checked positively, not after a short sleep.
function watchPage(r: Mounted) {
  const texts: string[] = [];
  const mo = new MutationObserver(records => records.forEach(rec => { rec.addedNodes.forEach(n => { if (n.textContent) texts.push(n.textContent); }); if (rec.type === "characterData" && rec.target.textContent) texts.push(rec.target.textContent); }));
  mo.observe(r.container, { subtree: true, childList: true, characterData: true });
  return { showed: (t: string) => { mo.takeRecords().forEach(rec => rec.addedNodes.forEach(n => { if (n.textContent) texts.push(n.textContent); })); return texts.some(x => x.includes(t)); }, stop: () => mo.disconnect() };
}
async function ready(mode: Mode, opts: { token?: string; two?: boolean } = {}) {
  const r = mount(mode, opts);
  await r.findAllByPlaceholderText("اكتب إجابتك هنا...");
  await waitFor(() => expect(reqs.filter(x => x.kind === "get").length).toBeGreaterThanOrEqual(1));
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

// ── B3 helpers ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Only APIs that existed before B3 are used here (readJournal / writeJournal / rememberStrictExit / pendingStrictExit), so the same
// file runs against the baseline page for the fail-first evidence.
import { readJournal } from "./student/exam/answerJournal";
import { rememberStrictExit, pendingStrictExit } from "./student/exam/strictExitMarker";
const DAY = 24 * 3600 * 1000;
const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const TOKEN_A = tokenFor("student-a"), TOKEN_B = tokenFor("student-b");
const SESSION_KEY = "examBankBuilderToken";
const answerOf = (j: { answers: Record<string, unknown> } | null) => (j?.answers.q1 as { value?: string } | undefined)?.value;
// Every storage entry (name or content) that shows one of the ids, except the tab's own session token.
function leaks(ids: string[], where: "local" | "session") {
  const s = where === "local" ? localStorage : sessionStorage, out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i)!;
    if (k === SESSION_KEY) continue;
    const v = s.getItem(k) || "";
    if (ids.some(id => k.includes(id) || v.includes(id))) out.push(where + ":" + k);
  }
  return out;
}
// The student types while the connection is down, and the page is closed with that answer unsent (the D1 copy keeps it).
async function typeOfflineAndClose(token: string, value: string) {
  const r = await ready("untimed", { token });
  goOffline();
  type(r, value);
  await advance(900);
  expect(writesSent().filter(w => w.value === value)).toEqual([]);
  r.unmount();
  goOnline();
}
const exitBack = async (r: Mounted) => {
  fireEvent.click(r.getAllByRole("button", { name: /العودة|رجوع/ })[0]);
  fireEvent.click(await r.findByRole("button", { name: "إنهاء المحاولة والمغادرة" }));
  return performance.now();
};
const exitOf = () => reqs.find(x => x.kind === "exit");
const beforeUnloadHeld = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const endedState = () => { const result = { attemptNumber: 1, submittedAt: SERVER_NOW, score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 10, finalized: false };
  return { ok: true, result, state: { ...server, activeAttempt: null, canWrite: false, attemptsUsed: 1, draftAnswers: {}, latestResult: result, attempts: [result] } }; };
// Date.now() moved by `ms` (the device clock some days later); the page's timers stay on the faked clock.
function deviceClockAhead(ms: number) { const real = Date.now(); return vi.spyOn(Date, "now").mockImplementation(() => real + ms); }

describe("B3 — one student's device copy is never another student's (the same computer, one after the other)", () => {
  it("PIN: A's unsent answer is never shown to B or sent with B's session; it stays for A, and A's next open restores and sends it", async () => {
    server = stateFor("untimed");
    await typeOfflineAndClose(TOKEN_A, "إجابة الطالب الأول");
    expect(answerOf(readJournal("student-a", "asg1"))).toBe("إجابة الطالب الأول");
    const before = reqs.length;
    const b = mount("untimed", { token: TOKEN_B });                      // the same assignment and the same attempt identity
    const seen = watchPage(b);
    await b.findAllByPlaceholderText("اكتب إجابتك هنا...");
    await advance(3000);
    expect(seen.showed("إجابة الطالب الأول")).toBe(false);
    expect(area(b).value).toBe("");
    expect(b.queryByTestId("journal-restored")).toBeNull();
    expect(reqs.slice(before).filter(x => x.kind.startsWith("save"))).toEqual([]);
    expect(answerOf(readJournal("student-a", "asg1"))).toBe("إجابة الطالب الأول");
    seen.stop(); b.unmount();
    const a = await ready("untimed", { token: TOKEN_A });
    await waitFor(() => expect(area(a).value).toBe("إجابة الطالب الأول"));
    await advance(1000);
    await waitFor(() => expect(writesSent().some(w => w.value === "إجابة الطالب الأول" && w.token === TOKEN_A)).toBe(true));
    expect(writesSent().some(w => w.token === TOKEN_B)).toBe(false);
  });

  it("the device copy's name and content show neither the student id nor the assignment id (the next person reads no one's ids)", async () => {
    server = stateFor("untimed");
    await typeOfflineAndClose(TOKEN_A, "نص سري");
    expect(answerOf(readJournal("student-a", "asg1"))).toBe("نص سري");   // the copy is there…
    expect(leaks(["student-a", "asg1"], "local")).toEqual([]);           // …under a name and with a content that hold no id
    expect(leaks(["student-a"], "session")).toEqual([]);
  });
});

describe("B3 — the cleanup never removes answers that may still be sent", () => {
  it("untimed, due in 7 days: the copy is still restored and sent when the page opens 4 days later (D1 removed it after 3 days)", async () => {
    server = { ...stateFor("untimed"), effectiveDueAt: new Date(Date.parse(SERVER_NOW) + 7 * DAY).toISOString() };
    await typeOfflineAndClose(TOKEN_A, "قبل العطلة");
    deviceClockAhead(4 * DAY);
    const a = await ready("untimed", { token: TOKEN_A });
    await waitFor(() => expect(area(a).value).toBe("قبل العطلة"));
    await advance(1000);
    await waitFor(() => expect(writesSent().some(w => w.value === "قبل العطلة")).toBe(true));
  });

  it("untimed with no due date: the copy is still restored 10 days later (no known end: kept 30 days after its last edit)", async () => {
    server = stateFor("untimed");
    await typeOfflineAndClose(TOKEN_A, "واجب مفتوح");
    deviceClockAhead(10 * DAY);
    const a = await ready("untimed", { token: TOKEN_A });
    await waitFor(() => expect(area(a).value).toBe("واجب مفتوح"));
  });

  it("untimed with no due date, 30 days after the last edit (owner backstop, 2026-12-23): any exam page opening removes the copy", async () => {
    server = stateFor("untimed");
    await typeOfflineAndClose(TOKEN_A, "منذ شهر");
    deviceClockAhead(30 * DAY + 60000);
    await ready("untimed", { token: TOKEN_B });
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankAnswerJournal"))).toEqual([]);
  });

  it("PIN: timed, the attempt ended more than 3 days ago: the copy is removed when any exam page opens on the device", async () => {
    server = stateFor("timed", 60000);                                   // ends one minute after the server's now
    await typeOfflineAndClose(TOKEN_A, "بعد النهاية بأيام");
    expect(readJournal("student-a", "asg1")).not.toBeNull();
    deviceClockAhead(3 * DAY + 5 * 60000);
    server = stateFor("untimed");
    await ready("untimed", { token: TOKEN_B });
    expect(readJournal("student-a", "asg1")).toBeNull();
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankAnswerJournal"))).toEqual([]);
  });
});

describe("B3 (L10) — a strict-exit marker for another attempt is never acted on and is removed", () => {
  const OTHERS: Array<[string, { attemptNumber: number; startedAt: string; attemptEpoch: number }]> = [
    ["another attempt number", { attemptNumber: 2, startedAt: START, attemptEpoch: 1 }],
    ["another start time", { attemptNumber: 1, startedAt: "2026-01-01T09:00:00.000Z", attemptEpoch: 1 }],
    ["another epoch (after a pause)", { attemptNumber: 1, startedAt: START, attemptEpoch: 2 }]
  ];
  for (const [label, other] of OTHERS) {
    it("PIN: " + label + ": the live attempt stays editable, no exit is sent, the marker is removed", async () => {
      server = { ...stateFor("untimed"), attemptPolicy: "strict" };
      rememberStrictExit("asg1", other, "student-a");
      sessionStorage.setItem(SESSION_KEY, TOKEN_A);
      const r = await ready("untimed", { token: TOKEN_A });
      expect(pendingStrictExit("asg1", "student-a")).toBeNull();
      await advance(5000);
      expect(exitOf()).toBeUndefined();
      expect(area(r).disabled).toBe(false);
      await typeAndSend(r, "ما زالت المحاولة مفتوحة");
      expect(writesSent()[0].value).toBe("ما زالت المحاولة مفتوحة");
    });
  }

  it("PIN: another student's marker for the same attempt identity: A's attempt stays editable, no exit, and B's marker is left for B", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    rememberStrictExit("asg1", { attemptNumber: 1, startedAt: START, attemptEpoch: 1 }, "student-b");
    sessionStorage.clear();                                              // B's tab is gone; A signs in on a new tab of the same device
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("untimed", { token: TOKEN_A });
    await advance(5000);
    expect(exitOf()).toBeUndefined();
    expect(area(r).disabled).toBe(false);
    expect(pendingStrictExit("asg1", "student-b")).not.toBeNull();
  });
});

describe("B3 (L11) — the durable marker holds no id and is pruned once its attempt is over", () => {
  it("after a confirmed strict exit, no storage entry shows the student id, and the device storage not the assignment id", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("untimed", { token: TOKEN_A });
    await typeAndSend(r, "محفوظة");
    type(r, "الأحدث");
    writes.push(503);                                                    // the exit's save waits for its retry: the marker is there
    await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    expect(pendingStrictExit("asg1", "student-a")).not.toBeNull();
    expect(leaks(["student-a", "asg1"], "local")).toEqual([]);
    expect(leaks(["student-a"], "session")).toEqual([]);                 // the per-tab copy names the assignment only (this tab)
    for (let i = 0; i < 10 && !exitOf(); i++) await advance(1000);       // the flow ends (its retry, then the exit)
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(pendingStrictExit("asg1", "student-a")).toBeNull();
  });

  it("a marker whose attempt ended more than 3 days ago is removed when an exam page opens on the device (B2 never pruned it)", async () => {
    const clock = deviceClockAhead(-5 * DAY);
    rememberStrictExit("asg9", { attemptNumber: 1, startedAt: START, attemptEpoch: 1 }, "student-a", DAY);                // written 5 days ago, ended 4 days ago
    clock.mockRestore();
    sessionStorage.clear();                                              // written in a tab closed since (its per-tab copy went with it)
    expect(pendingStrictExit("asg9", "student-a")).not.toBeNull();
    server = stateFor("untimed");
    await ready("untimed", { token: TOKEN_B });
    expect(pendingStrictExit("asg9", "student-a")).toBeNull();
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankStrictExit"))).toEqual([]);
  });

  it("a timed strict exit left unanswered (A signed out during its save): its marker records the attempt's end and leaves the device 3 days after it", async () => {
    server = { ...stateFor("timed", 10 * 60000), attemptPolicy: "strict" };   // ends 10 minutes after the server's now
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("timed", { token: TOKEN_A });
    await typeAndSend(r, "محفوظة");
    type(r, "الأحدث");
    writes.push(503);
    await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    sessionStorage.removeItem(SESSION_KEY);                              // «تسجيل الخروج» during the exit's save: the flow is abandoned
    r.unmount();
    await advance(10000);
    expect(exitOf()).toBeUndefined();
    expect(pendingStrictExit("asg1", "student-a")).not.toBeNull();       // B2: kept for A's next open
    sessionStorage.clear();
    const twoDays = deviceClockAhead(2 * DAY);
    server = stateFor("untimed");
    const b = await ready("untimed", { token: TOKEN_B });
    expect(pendingStrictExit("asg1", "student-a")).not.toBeNull();       // within its end + 3 days: kept
    b.unmount(); twoDays.mockRestore();
    deviceClockAhead(3 * DAY + 11 * 60000);
    await ready("untimed", { token: TOKEN_B });
    expect(pendingStrictExit("asg1", "student-a")).toBeNull();           // its end + 3 days passed: the server ended that attempt long ago
  });

  it("a timed strict attempt left by closing the page (pagehide exit, unanswered): its marker records the attempt's end and leaves 3 days after it", async () => {
    server = { ...stateFor("timed", 10 * 60000), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("timed", { token: TOKEN_A });
    await typeAndSend(r, "محفوظة");
    holds.exit = deferred();                                             // the exit request is lost with the page (never answered)
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    await waitFor(() => expect(exitOf()).toBeDefined());
    r.unmount();
    expect(pendingStrictExit("asg1", "student-a")).not.toBeNull();
    sessionStorage.clear();
    const twoDays = deviceClockAhead(2 * DAY);
    server = stateFor("untimed");
    const b = await ready("untimed", { token: TOKEN_B });
    expect(pendingStrictExit("asg1", "student-a")).not.toBeNull();
    b.unmount(); twoDays.mockRestore();
    deviceClockAhead(3 * DAY + 11 * 60000);
    await ready("untimed", { token: TOKEN_B });
    expect(pendingStrictExit("asg1", "student-a")).toBeNull();
  });

  it("PIN: a marker whose attempt has no known end is kept (30 days later it still stops the attempt from being continued)", async () => {
    const clock = deviceClockAhead(-30 * DAY);
    rememberStrictExit("asg9", { attemptNumber: 1, startedAt: START, attemptEpoch: 1 }, "student-a");
    clock.mockRestore();
    sessionStorage.clear();
    server = stateFor("untimed");
    await ready("untimed", { token: TOKEN_B });
    expect(pendingStrictExit("asg9", "student-a")).not.toBeNull();
  });
});

describe("B3 (L9) — the marker cannot be stored on this device", () => {
  it("storage refuses the marker: while the exit is in flight the tab asks before closing, and the exit request outlives the page (keepalive)", async () => {
    // The device storage refuses the durable marker (any version); everything else is stored as usual.
    const real = localStorage;
    vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k),
      removeItem: (k: string) => real.removeItem(k), clear: () => real.clear(),
      setItem: (k: string, v: string) => { if (k.startsWith("examBankStrictExit:v")) throw new DOMException("full", "QuotaExceededError"); real.setItem(k, v); } });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("untimed", { token: TOKEN_A });
    await typeAndSend(r, "محفوظة");
    type(r, "الأحدث");
    holds.exit = deferred();
    await exitBack(r);
    await waitFor(() => expect(exitOf()).toBeTruthy());                  // the exit's save is confirmed; the exit itself is in flight
    expect(writesSent()[writesSent().length - 1].value).toBe("الأحدث");
    expect(Object.keys(real).filter(k => k.startsWith("examBankStrictExit"))).toEqual([]);   // no durable marker
    expect(exitOf()!.keepalive).toBe(true);
    expect(beforeUnloadHeld()).toBe(true);                               // nothing is unsaved, but the attempt is not ended yet
    await act(async () => { holds.exit.resolve(response(200, endedState())); });
    await advance(100);
    expect(beforeUnloadHeld()).toBe(false);                              // the flow ended: nothing is held any more
  });

  it("storage keeps the marker: no prompt during the exit (the next open finishes it), and the exit request is still keepalive", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("untimed", { token: TOKEN_A });
    await typeAndSend(r, "محفوظة");
    type(r, "الأحدث");
    holds.exit = deferred();
    await exitBack(r);
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(pendingStrictExit("asg1", "student-a")).not.toBeNull();
    expect(beforeUnloadHeld()).toBe(false);
    expect(exitOf()!.keepalive).toBe(true);
    await act(async () => { holds.exit.resolve(response(200, endedState())); });
  });
});

// ── Review Fix 1 (the independent review of the first B3 head) ─────────────────────────────────────────────────────────────────
// The device storage refuses (throws) the writes whose name `refused` accepts; everything else is stored as usual.
function refuseWrites(refused: (k: string) => boolean) {
  const real = localStorage;
  vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k),
    removeItem: (k: string) => real.removeItem(k), clear: () => real.clear(),
    setItem: (k: string, v: string) => { if (refused(k)) throw new DOMException("full", "QuotaExceededError"); real.setItem(k, v); } });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  return real;
}
const V1_A = "examBankAnswerJournal:v1:student-a:asg1";
// The copy left by the version before B3 (D1's v1 shape, ids in its name): written by the page, then turned into that shape.
async function v1CopyOf(value: string) {
  await typeOfflineAndClose(TOKEN_A, value);
  const v2k = Object.keys(localStorage).find(k => k.startsWith("examBankAnswerJournal:v2:"));
  if (v2k) {
    const j = JSON.parse(localStorage.getItem(v2k)!);
    localStorage.removeItem(v2k);
    localStorage.setItem(V1_A, JSON.stringify({ v: 1, studentId: "student-a", assignmentId: "asg1", attempt: j.attempt, generation: j.generation, base: j.base, answers: j.answers, at: j.at }));
  }
  expect(localStorage.getItem(V1_A)).not.toBeNull();
}

describe("B3 Review Fix 1 (F1) — the copy left before the update is never deleted unseen", () => {
  it("RVP1: a v1 copy opened on a device whose storage is full: restored and sent (or kept), never deleted unseen", async () => {
    server = stateFor("untimed");
    await v1CopyOf("قبل التحديث");
    const real = refuseWrites(k => k.startsWith("examBankAnswerJournal"));
    const a = await ready("untimed", { token: TOKEN_A });
    await advance(1500);
    const shown = area(a).value, sent = writesSent().some(w => w.kind === "save" && w.value === "قبل التحديث"), left = real.getItem(V1_A) !== null;
    expect({ shown, sentOrKept: sent || left }).toEqual({ shown: "قبل التحديث", sentOrKept: true });
  });

  it("full storage and the save fails: the v1 copy is shown and stays on the device until a save is confirmed, then it goes", async () => {
    server = stateFor("untimed");
    await v1CopyOf("ما زالت غير مرسلة");
    const real = refuseWrites(k => k.startsWith("examBankAnswerJournal"));
    writes.push("fail");                                                 // the restored answers' save gets no answer (the network)
    const a = await ready("untimed", { token: TOKEN_A });
    await waitFor(() => expect(writesSent().some(w => w.kind === "save-fail")).toBe(true));
    await advance(1000);                                                 // before its retry (2 s)
    expect(area(a).value).toBe("ما زالت غير مرسلة");
    expect(real.getItem(V1_A)).not.toBeNull();                           // the page adopted the server draft, but nothing was sent
    await advance(2000);                                                 // the retry is confirmed: now it may go
    await waitFor(() => expect(writesSent().some(w => w.kind === "save" && w.value === "ما زالت غير مرسلة")).toBe(true));
    await waitFor(() => expect(real.getItem(V1_A)).toBeNull());
  });
});

describe("B3 Review Fix 1 (RP6) — the copy records the attempt's TRUE end (never an earlier one)", () => {
  const dueIn7Days = () => ({ ...stateFor("untimed"), effectiveDueAt: new Date(Date.parse(SERVER_NOW) + 7 * DAY).toISOString() });
  it("untimed, due in 7 days: opened 1 hour before due + 3 days, the copy is still restored", async () => {
    server = dueIn7Days();
    await typeOfflineAndClose(TOKEN_A, "قبل نهاية المهلة");
    deviceClockAhead(10 * DAY - 3600000);
    const a = await ready("untimed", { token: TOKEN_A });
    await waitFor(() => expect(area(a).value).toBe("قبل نهاية المهلة"));
  });
  it("untimed, due in 7 days: opened 1 hour after due + 3 days, the copy is gone (its end is recorded, not the 30-day backstop)", async () => {
    server = dueIn7Days();
    await typeOfflineAndClose(TOKEN_A, "بعد نهاية المهلة");
    deviceClockAhead(10 * DAY + 3600000);
    const a = await ready("untimed", { token: TOKEN_A });
    await advance(1000);
    expect(area(a).value).toBe("");
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankAnswerJournal"))).toEqual([]);
  });
});

describe("B3 Review Fix 1 (R11, RP3) — a resumed strict exit", () => {
  it("R11: an exit left unanswered, no known end, reopened 31 days later: the newest copy is still there and saved before the exit", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const r = await ready("untimed", { token: TOKEN_A });
    await typeAndSend(r, "محفوظة");
    type(r, "الأحدث");
    writes.push(503);
    await exitBack(r);
    await waitFor(() => expect(writesSent().length).toBe(2));
    sessionStorage.removeItem(SESSION_KEY);                              // «تسجيل الخروج» during the exit's save: the flow is abandoned
    r.unmount();
    await advance(10000);
    expect(exitOf()).toBeUndefined();
    sessionStorage.clear();
    deviceClockAhead(31 * DAY);
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    const before = reqs.length;
    mount("untimed", { token: TOKEN_A });
    await waitFor(() => expect(exitOf()).toBeTruthy());
    const after = reqs.slice(before), exitAt = after.findIndex(x => x.kind === "exit");
    expect(after.slice(0, exitAt).filter(x => x.kind === "save").map(x => x.value)).toContain("الأحدث");
    expect(exitOf()!.values!.q1).toBe("الأحدث");                         // the exit grades the server draft: the newest answer
  });

  it("RP3: the resumed exit cannot store its durable marker: the tab asks before closing until the exit is answered", async () => {
    server = { ...stateFor("untimed"), attemptPolicy: "strict" };
    refuseWrites(k => k.startsWith("examBankStrictExit:v"));
    rememberStrictExit("asg1", { attemptNumber: 1, startedAt: START, attemptEpoch: 1 }, "student-a");   // this tab's copy only
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankStrictExit"))).toEqual([]);
    sessionStorage.setItem(SESSION_KEY, TOKEN_A);
    holds.exit = deferred();
    mount("untimed", { token: TOKEN_A });                                 // reloaded: the exit is resumed before any question
    await waitFor(() => expect(exitOf()).toBeTruthy());
    expect(exitOf()!.keepalive).toBe(true);
    expect(beforeUnloadHeld()).toBe(true);
    await act(async () => { holds.exit.resolve(response(200, endedState())); });
    await advance(100);
    expect(beforeUnloadHeld()).toBe(false);
  });
});

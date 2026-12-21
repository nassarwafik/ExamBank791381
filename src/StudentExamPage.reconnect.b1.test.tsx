// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";

// B1 — recovering unsaved exam answers when the connection returns. The reconnect recovery reads the AUTHORITATIVE state first and
// saves the latest answers only while the server still reports the same writable attempt (#8). These tests drive the real page with
// a scripted fetch whose every read and write can be held, failed or answered late, and check the requests (count and content), the
// simulated server draft and what the student sees:
// - a failed reconnect check (the read) with unsaved answers offers «إعادة محاولة الحفظ»; it sends nothing, and the retry saves the
//   latest answer once (before: the page stayed on «تغييرات غير محفوظة» with no retry and no automatic save);
// - a reconnect before the autosave debounce fired: the debounced write composed offline is not sent before the check answers
//   (before: it was sent unchecked, and a successful check sent the same answers a second time);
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
const serverRead = () => response(200, { ok: true, state: server });
function installFetch() {
  reads = []; readCount = 0; saves = []; log = [];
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
    if (b.action !== "saveDraft") return Promise.resolve(response(400, { ok: false, error: "unexpected" }));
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
const retryButton = (r: Mounted) => r.container.querySelector(".iex-progress .iex-retry-save") as HTMLButtonElement | null;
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

describe("B1 — a failed reconnect check offers the retry and never writes", () => {
  for (const mode of MODES) {
    it(mode + ": the retry appears, nothing is sent, the answer stays; the retry checks then saves the latest answer once", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      await typeOffline(r, "إجابة 42");
      reads.push("fail");
      goOnline();
      await waitFor(() => expect(readCount).toBe(2));
      await waitFor(() => expect(retryButton(r)).not.toBeNull());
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

  it("a second failed check keeps the retry and still sends nothing", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    await typeOffline(r, "مسودة");
    reads.push("fail", "fail");
    goOnline();
    await waitFor(() => expect(retryButton(r)).not.toBeNull());
    fireEvent.click(retryButton(r)!);
    await waitFor(() => expect(readCount).toBe(3));
    await waitFor(() => expect(retryButton(r)).not.toBeNull());
    expect(saves.length).toBe(0);
    expect(area(r).value).toBe("مسودة");
  });
});

describe("B1 — a failed check without anything to recover", () => {
  it("nothing unsaved: no error, and a later edit is plain «تغييرات غير محفوظة» (no retry) until its own save", async () => {
    server = stateFor("untimed");
    const r = await ready("untimed");
    goOffline();
    reads.push("fail");
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    await sleep(50);
    expect(retryButton(r)).toBeNull();
    fireEvent.change(area(r), { target: { value: "بعد" } });
    await sleep(50);
    expect(saveLabel(r)).toContain("تغييرات غير محفوظة");
    expect(retryButton(r)).toBeNull();
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["بعد"]);
  });

  it("a check that fails after the connection dropped again stays offline; the next reconnect starts without a stale error", async () => {
    server = stateFor("timed");
    const r = await ready("timed");
    await typeOffline(r, "متقطع");
    const first = deferred(), second = deferred();
    reads.push(first, second);
    goOnline();
    await waitFor(() => expect(readCount).toBe(2));
    goOffline();
    first.reject(outage());
    await sleep(50);
    expect(saveLabel(r)).toContain("غير متصل");
    goOnline();
    await waitFor(() => expect(readCount).toBe(3));
    await sleep(50);
    expect(retryButton(r)).toBeNull();                                  // the new check is running: no error from the old one
    second.resolve(serverRead());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["متقطع"]);
  });
});

describe("B1 — a reconnect before the autosave debounce", () => {
  for (const mode of MODES) {
    it(mode + ": a failed check: the debounced write composed offline is not sent; the retry is offered", async () => {
      server = stateFor(mode);
      const r = await ready(mode);
      await typeOffline(r, "سريع", false);                            // the debounce has not fired yet
      reads.push("fail");
      goOnline();
      await sleep(1000);                                                // past the debounce
      expect(saves.length).toBe(0);
      expect(retryButton(r)).not.toBeNull();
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
    older.reject(outage());
    await sleep(50);
    expect(retryButton(r)).toBeNull();                                  // the newer check decides
    expect(saves.length).toBe(0);
    newer.resolve(serverRead());
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["أولى"]);
    expect(retryButton(r)).toBeNull();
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
    await sleep(50);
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
    fireEvent.change(area(r), { target: { value: "تعديل 2" } });       // unsaved work on attempt 2, its own autosave pending
    check.reject(outage());
    await sleep(50);
    expect(retryButton(r)).toBeNull();
    await waitFor(() => expect(saveLabel(r)).toContain("تم الحفظ"));
    expect(savedValues()).toEqual(["تعديل 2"]);
    expect(saves[0].expectedAttemptNumber).toBe(2);
  });
});

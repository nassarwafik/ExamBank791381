// EX-17 — starting an exam when the whole class presses «ابدأ» at the bell (docs/enterprise-ex17-bell-start.md).
//
// REAL student-submission handler over the REAL in-memory container (ETag-conditional writes), with the real assignment lock unless a
// test injects its own through the handler's DI seam (deps.withAssignmentLock). Every name and answer here is synthetic.
//
//  1. A start refused because the assignment lock stayed busy (or its storage retries ran out) answers its OWN retryable 503:
//     code START_BUSY and a message about starting — never «حدث تعارض مؤقت أثناء حفظ البيانات» — and writes nothing.
//  2. An idempotent repeat on a live attempt is answered from the request's own read, without the lock and without a write; the same
//     attempt comes back (never restarted). A paused or expired attempt is refused exactly as before.
//  3. A first start still takes the lock; its attempt number is decided under the lock (from the document read inside the mutation,
//     never from the request's earlier read) and so is the idempotent answer to two first starts of the same student.
//  4. A class of 30 starting at once under an Azure-like lease (a held lease REFUSES at once) with a client that retries START_BUSY:
//     every student ends with exactly one attempt numbered 1, no save message is ever answered, and every repeat skips the lock.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { handler: submission } = require("../src/functions/student-submission.js");
const { withAssignmentLock, AssignmentLockBusyError } = require("../src/lib/assignment-lock.js");
const { StorageConflictError } = require("../src/lib/platform-storage.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");
const { instrumentReadCost } = require("./helpers/read-cost.js");

const UP = "platform/users/", CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/", LP = "platform/locks/";
const EXAM = "exam-bell";
const SAVE_MESSAGE = "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
const NOW = "2026-12-01T08:00:00.000Z";
const QUESTIONS = [{ examQuestionId: "q1", presentationType: "shortAnswer", text: "اكتب", marks: 4, answer: { text: "ok", values: ["ok"] } }];
const SNAPSHOT = { examId: EXAM, title: "امتحان", sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: QUESTIONS }] };

function school(students, over = {}) {
  const seed = {};
  seed[CP + "ca.json"] = { classId: "ca", name: "صف", status: "active", active: true, ownerId: "teacher-a" };
  for (let s = 0; s < students; s++) seed[UP + "ca-s" + s + ".json"] = { userId: "ca-s" + s, role: "student", active: true, archived: false, classId: "ca", ownerId: "teacher-a", authVersion: 1, displayName: "طالب " + s, code: "S" + s };
  seed[AP + EXAM + ".json"] = { schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: EXAM, classId: "ca", ownerId: "teacher-a", status: "published", title: "امتحان", createdAt: NOW, publishedAt: NOW, openAt: "", dueAt: "2099-06-30T20:00:00.000Z", durationMinutes: 60, maxAttempts: 1, totalMarks: 4, questionCount: 1, examSnapshot: SNAPSHOT, ...over };
  return createMemoryContainer(seed);
}
const deps = (ctx, sid, over = {}) => ({ requireStudentAuth: () => ({ ok: true, user: { sub: sid, sv: 1 } }), container: ctx.container, ...over });
const start = (ctx, sid, over) => submission({ method: "POST", params: { assignmentId: EXAM }, json: async () => ({ action: "startAttempt" }) }, deps(ctx, sid, over));
const post = (ctx, sid, body, over) => submission({ method: "POST", params: { assignmentId: EXAM }, json: async () => body }, deps(ctx, sid, over));
const getState = (ctx, sid) => submission({ method: "GET", params: { assignmentId: EXAM } }, deps(ctx, sid));
const subName = sid => SP + EXAM + "/" + sid + ".json";
const identity = st => ({ expectedAttemptNumber: st.activeAttempt.attemptNumber, expectedStartedAt: st.activeAttempt.startedAt });
const BUSY_LOCK = async (_c, id) => { throw new AssignmentLockBusyError(id); };
const countingLock = (inner = withAssignmentLock) => { const lock = async (c, id, fn) => { lock.calls++; return inner(c, id, fn); }; lock.calls = 0; return lock; };
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
// The state minus the server's clock, to compare two answers about the same attempt.
const stable = st => { const { serverNow: _serverNow, ...rest } = st; return rest; };

afterEach(() => { vi.useRealTimers(); });

describe("EX-17 (1) — a start refused by a busy assignment answers its own retryable 503, never the save message", () => {
  it("lock busy → 503 START_BUSY with a start message; no submission document is written", async () => {
    const ctx = school(1);
    const r = await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK });
    expect(r.status).toBe(503);
    expect(r.jsonBody.code).toBe("START_BUSY");
    expect(r.jsonBody.ok).toBe(false);
    expect(r.jsonBody.error).not.toBe(SAVE_MESSAGE);
    expect(r.jsonBody.error).not.toMatch(/حفظ/);
    expect(r.jsonBody.error).toMatch(/[؀-ۿ]/);
    expect(ctx.getJson(subName("ca-s0"))).toBeFalsy();
  });

  it("storage retries exhausted while starting → the same 503 START_BUSY (nothing written)", async () => {
    const ctx = school(1);
    const r = await start(ctx, "ca-s0", { withAssignmentLock: async (_c, _id, fn) => fn(), mutateJsonWithRetry: async () => { throw new StorageConflictError("exhausted"); } });
    expect(r.status).toBe(503);
    expect(r.jsonBody.code).toBe("START_BUSY");
    expect(r.jsonBody.error).not.toBe(SAVE_MESSAGE);
    expect(ctx.getJson(subName("ca-s0"))).toBeFalsy();
  });

  it("the save path is unchanged: a save refused by a busy lock keeps its own message (no START_BUSY code)", async () => {
    const ctx = school(1, { durationMinutes: 0, attemptModelVersion: 1 });   // legacy untimed: every save takes the lock
    const r = await post(ctx, "ca-s0", { action: "saveDraft", answers: { q1: { kind: "text", value: "x" } } }, { withAssignmentLock: BUSY_LOCK });
    expect(r.status).toBe(503);
    expect(r.jsonBody.error).toBe(SAVE_MESSAGE);
    expect(r.jsonBody.code).toBeUndefined();
  });
});

describe("EX-17 (2) — the idempotent repeat on a live attempt is answered without the lock and without a write", () => {
  it("a second start while the lock is busy returns the SAME live attempt (200), takes no lock and writes nothing", async () => {
    const ctx = school(1);
    const first = await start(ctx, "ca-s0");
    expect(first.status).toBe(200);
    const lock = countingLock(BUSY_LOCK), rc = instrumentReadCost(ctx.container);
    const again = await start(ctx, "ca-s0", { withAssignmentLock: lock });
    expect(again.status).toBe(200);
    expect(lock.calls).toBe(0);
    expect(rc.snapshot().uploads).toBe(0);
    expect(rc.uploadsOf(LP)).toBe(0);
    expect(again.jsonBody.state.activeAttempt).toEqual(first.jsonBody.state.activeAttempt);   // same number, startedAt, endsAt: never restarted
    expect(stable(again.jsonBody.state)).toEqual(stable(first.jsonBody.state));
    expect(ctx.getJson(subName("ca-s0")).attempts).toEqual([]);
  });

  it("its answer is exactly the state a read of the same instant gives (no field invented or dropped)", async () => {
    const ctx = school(1);
    await start(ctx, "ca-s0");
    const again = await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK });
    const read = await getState(ctx, "ca-s0");
    expect(stable(again.jsonBody.state)).toEqual(stable(read.jsonBody.state));
  });

  it("a repeat costs the request's own reads only: 4 downloads, 0 writes (it was 7 downloads and 2 write calls under the lock)", async () => {
    const ctx = school(1);
    await start(ctx, "ca-s0");
    const rc = instrumentReadCost(ctx.container);
    expect((await start(ctx, "ca-s0")).status).toBe(200);
    expect(rc.snapshot().downloads).toBe(4);
    expect(rc.snapshot().uploads).toBe(0);
    expect(rc.snapshot().lists).toBe(0);
  });

  it("a PAUSED attempt is still refused (409) — a start never resumes it, with or without the lock", async () => {
    const ctx = school(1, { attemptModelVersion: 3, attemptPolicy: "pausable" });
    const first = await start(ctx, "ca-s0");
    expect(first.status).toBe(200);
    const st = first.jsonBody.state;
    const paused = await post(ctx, "ca-s0", { action: "pauseAttempt", answers: {}, ...identity(st), expectedAttemptEpoch: st.activeAttempt.attemptEpoch });
    expect(paused.status).toBe(200);
    const lock = countingLock();
    const again = await start(ctx, "ca-s0", { withAssignmentLock: lock });
    expect(again.status).toBe(409);
    expect(lock.calls).toBe(0);
    expect(ctx.getJson(subName("ca-s0")).activeAttempt.status).toBe("paused");
  });

  it("an EXPIRED attempt is still refused (409 «انتهى وقت المحاولة»), never returned as live", async () => {
    const ctx = school(1);
    await start(ctx, "ca-s0");
    const doc = ctx.getJson(subName("ca-s0"));
    doc.activeAttempt.startedAt = "2026-01-01T08:00:00.000Z"; doc.activeAttempt.endsAt = "2026-01-01T09:00:00.000Z";
    ctx.setJson(subName("ca-s0"), doc);
    const again = await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK });
    expect(again.status).toBe(409);
    expect(again.jsonBody.error).toBe("انتهى وقت المحاولة.");
  });

  it("an archived class or an unpublished assignment refuses the repeat as before (403), before any lock", async () => {
    const ctx = school(1);
    await start(ctx, "ca-s0");
    const cls = ctx.getJson(CP + "ca.json"); ctx.setJson(CP + "ca.json", { ...cls, status: "archived" });
    expect((await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK })).status).toBe(403);
    ctx.setJson(CP + "ca.json", cls);
    const a = ctx.getJson(AP + EXAM + ".json"); ctx.setJson(AP + EXAM + ".json", { ...a, status: "archived" });
    expect((await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK })).status).toBe(403);
  });
});

describe("EX-17 Review Fix 1 — the repeat's clock, a malformed stored attempt, and START_BUSY confined to the start", () => {
  it("the repeat carries the server's CURRENT clock (serverNow of this instant, the same as a read's), never an earlier one", async () => {
    // The page anchors its countdown on the start answer's serverNow: a stale one would shift the student's visible time.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T08:00:00.000Z"));
    const ctx = school(1);
    const first = await start(ctx, "ca-s0");
    expect(first.jsonBody.state.serverNow).toBe("2026-12-01T08:00:00.000Z");
    vi.setSystemTime(new Date("2026-12-01T08:01:30.000Z"));
    const again = await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK });
    expect(again.status).toBe(200);
    expect(again.jsonBody.state.serverNow).toBe("2026-12-01T08:01:30.000Z");
    expect(again.jsonBody.state).toEqual((await getState(ctx, "ca-s0")).jsonBody.state);   // the whole state, clock included
  });

  it("a stored attempt without startedAt (malformed) is never answered as live: the start takes the lock and creates a proper attempt", async () => {
    const ctx = school(1);
    ctx.setJson(subName("ca-s0"), { assignmentId: EXAM, studentId: "ca-s0", classId: "ca", attempts: [], activeAttempt: { attemptNumber: 1, status: "started" }, draftAnswers: {} });
    const lock = countingLock();
    const r = await start(ctx, "ca-s0", { withAssignmentLock: lock });
    expect(r.status).toBe(200);
    expect(lock.calls).toBe(1);
    expect(r.jsonBody.state.activeAttempt).toBeTruthy();
    expect(r.jsonBody.state.activeAttempt.attemptNumber).toBe(1);
    expect(Date.parse(r.jsonBody.state.activeAttempt.startedAt)).toBeGreaterThan(0);
  });

  // Every other write keeps the save message and no code when the lock is busy or the storage retries run out (L2).
  const THROWS = { "lock busy": () => new AssignmentLockBusyError(EXAM), "storage retries exhausted": () => new StorageConflictError("exhausted") };
  const failingMut = make => ({ mutateJsonWithRetry: async () => { throw make(); } });
  const expectSaveConflict = r => { expect(r.status).toBe(503); expect(r.jsonBody.error).toBe(SAVE_MESSAGE); expect(r.jsonBody.code).toBeUndefined(); };
  const ANSWERS = { q1: { kind: "text", value: "x" } };
  for (const [why, make] of Object.entries(THROWS)) {
    it(`${why}: saveDraft, submit and finalizeTimedOutAttempt answer the save message, never START_BUSY`, async () => {
      const ctx = school(1);
      const st = (await start(ctx, "ca-s0")).jsonBody.state;
      expectSaveConflict(await post(ctx, "ca-s0", { action: "saveDraft", answers: ANSWERS, ...identity(st) }, failingMut(make)));
      expectSaveConflict(await post(ctx, "ca-s0", { action: "submit", answers: ANSWERS, ...identity(st) }, failingMut(make)));
      expectSaveConflict(await post(ctx, "ca-s0", { action: "finalizeTimedOutAttempt", ...identity(st) }, failingMut(make)));
    });

    it(`${why}: pauseAttempt and resumeAttempt answer the save message, never START_BUSY`, async () => {
      const ctx = school(1, { attemptModelVersion: 3, attemptPolicy: "pausable" });
      const st = (await start(ctx, "ca-s0")).jsonBody.state;
      const epoch = st.activeAttempt.attemptEpoch;
      expect(typeof epoch).toBe("number");
      const pauseBody = { action: "pauseAttempt", answers: ANSWERS, ...identity(st), expectedAttemptEpoch: epoch };
      expectSaveConflict(await post(ctx, "ca-s0", pauseBody, failingMut(make)));
      const paused = await post(ctx, "ca-s0", pauseBody);
      expect(paused.status).toBe(200);
      expectSaveConflict(await post(ctx, "ca-s0", { action: "resumeAttempt", ...identity(st), expectedAttemptEpoch: epoch + 1 }, failingMut(make)));
    });
  }

  it("legacy untimed: a submit refused by a busy lock keeps the save message (no START_BUSY code)", async () => {
    const ctx = school(1, { durationMinutes: 0, attemptModelVersion: 1 });
    expectSaveConflict(await post(ctx, "ca-s0", { action: "submit", answers: ANSWERS }, { withAssignmentLock: BUSY_LOCK }));
  });
});

describe("EX-17 (3) — a first start keeps the lock, and decides under it", () => {
  it("a first start takes the lock exactly once and creates attempt 1", async () => {
    const ctx = school(1);
    const lock = countingLock();
    const r = await start(ctx, "ca-s0", { withAssignmentLock: lock });
    expect(r.status).toBe(200);
    expect(lock.calls).toBe(1);
    expect(r.jsonBody.state.activeAttempt.attemptNumber).toBe(1);
  });

  it("a first start whose lock is busy writes NO attempt (it may be retried as a first start)", async () => {
    const ctx = school(1);
    expect((await start(ctx, "ca-s0", { withAssignmentLock: BUSY_LOCK })).status).toBe(503);
    const r = await start(ctx, "ca-s0");
    expect(r.status).toBe(200);
    expect(r.jsonBody.state.activeAttempt.attemptNumber).toBe(1);
  });

  it("two first starts of the same student at once: one attempt, both answers carry the SAME startedAt", async () => {
    const ctx = school(1);
    const [a, b] = await Promise.all([start(ctx, "ca-s0"), start(ctx, "ca-s0")]);
    expect(a.status).toBe(200); expect(b.status).toBe(200);
    expect(a.jsonBody.state.activeAttempt).toEqual(b.jsonBody.state.activeAttempt);
    const doc = ctx.getJson(subName("ca-s0"));
    expect(doc.activeAttempt.attemptNumber).toBe(1);
    expect(doc.attempts).toEqual([]);
  });

  it("a first start whose read was taken BEFORE another first start committed returns that attempt (decided under the lock), never a second one", async () => {
    // Deterministic order and distinct clocks: start X reads (no document) and waits at the lock; start Y of the same student runs to
    // the end at 08:00:00; X gets the lock at 08:00:05. X must answer Y's attempt — same startedAt, the stored document untouched.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T08:00:00.000Z"));
    const ctx = school(1);
    const gate = deferred(), entered = deferred();
    const gated = async (c, id, fn) => { entered.resolve(); await gate.promise; return withAssignmentLock(c, id, fn); };
    const x = start(ctx, "ca-s0", { withAssignmentLock: gated });
    await entered.promise;
    const y = await start(ctx, "ca-s0");
    expect(y.status).toBe(200);
    const stored = ctx.getJson(subName("ca-s0")).activeAttempt;
    vi.setSystemTime(new Date("2026-12-01T08:00:05.000Z"));
    gate.resolve();
    const r = await x;
    expect(r.status).toBe(200);
    expect(r.jsonBody.state.activeAttempt).toEqual(y.jsonBody.state.activeAttempt);
    expect(r.jsonBody.state.activeAttempt.startedAt).toBe("2026-12-01T08:00:00.000Z");
    expect(ctx.getJson(subName("ca-s0")).activeAttempt).toEqual(stored);
    expect(ctx.getJson(subName("ca-s0")).attempts).toEqual([]);
  });

  it("the attempt number comes from the document read UNDER the lock, not from the request's earlier read", async () => {
    // maxAttempts 2. Start X reads (no document), then waits at the lock; meanwhile the same student starts and submits attempt 1.
    // When X gets the lock it must create attempt 2 — the request's own earlier read (no attempt) must not decide the number.
    const ctx = school(1, { maxAttempts: 2 });
    const gate = deferred(), entered = deferred();
    const gated = async (c, id, fn) => { entered.resolve(); await gate.promise; return withAssignmentLock(c, id, fn); };
    const x = start(ctx, "ca-s0", { withAssignmentLock: gated });
    await entered.promise;
    const one = await start(ctx, "ca-s0");
    expect(one.status).toBe(200);
    const done = await post(ctx, "ca-s0", { action: "submit", answers: { q1: { kind: "text", value: "ok" } }, submitKey: "submit-key-one", ...identity(one.jsonBody.state) });
    expect(done.status).toBe(200);
    gate.resolve();
    const r = await x;
    expect(r.status).toBe(200);
    expect(r.jsonBody.state.activeAttempt.attemptNumber).toBe(2);
    expect(ctx.getJson(subName("ca-s0")).attempts.map(t => t.attemptNumber)).toEqual([1]);
  });

  it("the attempt limit is checked again under the lock: the same race with maxAttempts 1 is refused (409), no attempt 2", async () => {
    const ctx = school(1, { maxAttempts: 1 });
    const gate = deferred(), entered = deferred();
    const gated = async (c, id, fn) => { entered.resolve(); await gate.promise; return withAssignmentLock(c, id, fn); };
    const x = start(ctx, "ca-s0", { withAssignmentLock: gated });
    await entered.promise;
    const one = await start(ctx, "ca-s0");
    await post(ctx, "ca-s0", { action: "submit", answers: { q1: { kind: "text", value: "ok" } }, submitKey: "submit-key-one", ...identity(one.jsonBody.state) });
    gate.resolve();
    const r = await x;
    expect(r.status).toBe(409);
    const doc = ctx.getJson(subName("ca-s0"));
    expect(doc.activeAttempt).toBeNull();
    expect(doc.attempts.map(t => t.attemptNumber)).toEqual([1]);
  });
});

// An Azure-like lease on the in-memory container: a held lease REFUSES a second holder at once (409 LeaseAlreadyPresent) instead of
// queuing it, as Blob Storage does. The real withAssignmentLock then retries with its own back-off and throws its busy error.
function azureLikeLease(container) {
  const held = new Set(); let refused = 0;
  const orig = container.getBlobClient.bind(container);
  container.getBlobClient = name => {
    const client = orig(name);
    client.getBlobLeaseClient = () => {
      let mine = false;
      return {
        async acquireLease() { await new Promise(r => setTimeout(r, 1)); if (held.has(name)) { refused++; const e = new Error("LeaseAlreadyPresent"); e.statusCode = 409; e.code = "LeaseAlreadyPresent"; throw e; } held.add(name); mine = true; },
        async releaseLease() { await new Promise(r => setTimeout(r, 1)); if (mine) { held.delete(name); mine = false; } }
      };
    };
    return client;
  };
  return { get refused() { return refused; } };
}

describe("EX-17 (4) — a class of 30 at the bell under a refusing lease, with a client that retries START_BUSY", () => {
  it("every student ends with exactly one attempt numbered 1; no save message; every repeat skips the lock", async () => {
    const N = 30, ctx = school(N), lease = azureLikeLease(ctx.container);
    // A short lock budget (3 lease tries, 1–2 ms apart) so refusals really happen in a test-sized run.
    const lock = countingLock((c, id, fn) => withAssignmentLock(c, id, fn, { attempts: 3, baseDelayMs: 1 }));
    const replies = [];
    const client = async sid => {
      for (let i = 0; i < 200; i++) {
        const r = await start(ctx, sid, { withAssignmentLock: lock });
        replies.push(r);
        if (r.status !== 503) return r;
        expect(r.jsonBody.code).toBe("START_BUSY");
        await new Promise(res => setTimeout(res, 1 + (i % 3)));
      }
      throw new Error("never started");
    };
    const ids = Array.from({ length: N }, (_, s) => "ca-s" + s);
    const firsts = await Promise.all(ids.map(client));
    expect(lease.refused, "the lease really refused some starts (the model is exercised)").toBeGreaterThan(0);
    expect(replies.filter(r => r.status === 503).length, "some starts were answered START_BUSY and retried").toBeGreaterThan(0);
    expect(replies.some(r => r.jsonBody && r.jsonBody.error === SAVE_MESSAGE)).toBe(false);
    firsts.forEach(r => { expect(r.status).toBe(200); expect(r.jsonBody.state.activeAttempt.attemptNumber).toBe(1); });
    ids.forEach(sid => { const doc = ctx.getJson(subName(sid)); expect(doc.activeAttempt.attemptNumber, sid).toBe(1); expect(doc.attempts, sid).toEqual([]); });
    expect(ctx.names(SP + EXAM + "/").length).toBe(N);
    // Then the whole class presses again (a reload, a second press): no lock, no write, the same attempts.
    const callsBefore = lock.calls, rc = instrumentReadCost(ctx.container);
    const again = await Promise.all(ids.map(sid => start(ctx, sid, { withAssignmentLock: lock })));
    again.forEach((r, i) => { expect(r.status).toBe(200); expect(r.jsonBody.state.activeAttempt).toEqual(firsts[i].jsonBody.state.activeAttempt); });
    expect(lock.calls - callsBefore).toBe(0);
    expect(rc.snapshot().uploads).toBe(0);
  });
});

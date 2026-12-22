import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

// Phase R1 (owner decision 2026-12-22) — a coding target that stayed "pending" WITHOUT a dispatch (the host stopped between saving
// the attempt and dispatching it) is offered to the teacher's bulk retry once it has waited 10 minutes:
//   • the server-derived gradebook status counts it as STALE (with a dispatched target that lost its callback), so the bulk retry
//     button appears — the client stays presentation only;
//   • bulk retry takes a pending target ONLY from that age, so the button never races the normal post-commit dispatch;
//   • everything else is unchanged: the same revision, job id and grading key are re-sent (the Runner deduplicates), a complete
//     target is never touched, no mark is decided or zeroed, a freshly dispatched target is left alone, and the route keeps its
//     capability (assignments.grading.grade).
// Fail-first on 3f947d1f: a never-dispatched pending target is counted as "pending" at any age (no button), and bulk retry
// re-dispatches a pending target saved seconds ago.
const require_ = createRequire(import.meta.url);
const X = require_("./fixtures/coding-17d-a.js");
const { F, MIN } = X;
const official = () => require_("../src/lib/coding/official-grading.js");
const R = () => require_("../src/lib/coding/grading-recovery.js");
const routes = () => require_("../src/functions/coding-grading-recovery.js");
const grading = () => require_("../src/functions/coding-grading.js");
const results = () => require_("../src/functions/assignment-results.js");

const teacherAuth = () => ({ ok: true, user: { sub: F.CANARY.teacherId } });
function addStudent(ctx, id) {
  ctx.setJson("platform/users/" + id + ".json", { schemaVersion: 3, role: "student", userId: id, displayName: "طالب " + id.slice(-3), code: "C" + id.slice(-3), classId: F.CLASS_ID, active: true, archived: false, authVersion: 1 });
}
/** Students sid(1..n), one committed coding attempt each (the REAL planner), aged into the named situation. */
function classroom(situations) {
  const ctx = F.seed({ a: F.assignment({}, { short: false }), doc: null });
  situations.forEach((s, i) => {
    const studentId = X.sid(i + 1);
    addStudent(ctx, studentId);
    X.commitAttempt(ctx, { studentId });
    const pending = m => X.age(ctx, { studentId, state: "pending", minutesAgo: m });
    if (s === "stuck") pending(15);                                   // never dispatched, saved 15 minutes ago
    else if (s === "queued") pending(1);                              // saved a minute ago: the normal dispatch is still due
    else if (s === "fresh") X.age(ctx, { studentId, state: "dispatched", minutesAgo: 5 });
    else if (s === "stale") X.age(ctx, { studentId, state: "dispatched", minutesAgo: 45 });
    else if (s === "complete") X.age(ctx, { studentId, state: "complete", minutesAgo: 30 });
    else if (s === "retryable") X.age(ctx, { studentId, state: "retryable", technicalCode: "RUNNER_BUSY", minutesAgo: 1 });
    else throw new Error("unknown situation " + s);
  });
  return ctx;
}
const bulk = (ctx, { fetch = F.runnerFetch(), now = Date.now } = {}) =>
  R().bulkRetryAssignment(ctx.container, { assignmentId: F.AID, actor: F.CANARY.teacherId }, { env: X.ENV, fetch, now }, null);
const gradebook = async ctx => {
  const res = await results().handler(F.teacherRequest("/api/assignment-results?assignmentId=" + F.AID, null, "GET"), { requireBuilderAuth: teacherAuth, getContainer: () => ctx.container }, null);
  expect(res.status).toBe(200);
  return res.jsonBody;
};
const etagOf = (ctx, i) => ctx.store.get(X.subName(F.AID, X.sid(i))).etag;

describe("R1-S — the gradebook status counts a never-dispatched pending target as stale from 10 minutes", () => {
  const now = Date.parse("2026-12-22T12:00:00.000Z"), at = ms => new Date(now - ms).toISOString();
  const status = targets => official().codingGradingStatus({ codingGrading: { version: 1, targets } }, now);

  it("S1 the threshold is 10 minutes, exported once and shared with the bulk retry", () => {
    expect(official().STUCK_PENDING_MS).toBe(10 * MIN);
    expect(official().STALE_DISPATCHED_MS).toBe(30 * MIN);                                          // unchanged
  });

  it("S2 pending under 10 minutes stays pending; at 10 minutes or more it is stale", () => {
    expect(status({ a: { state: "pending", updatedAt: at(10 * MIN - 1000) } })).toEqual({ pending: 1, retryable: 0, stale: 0 });
    expect(status({ a: { state: "pending", updatedAt: at(10 * MIN) } })).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(status({ a: { state: "pending", updatedAt: at(10 * MIN + 1000) } })).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(status({ a: { state: "pending", updatedAt: at(17 * 60 * MIN) } })).toEqual({ pending: 0, retryable: 0, stale: 1 });
  });

  it("S3 the age is read from the server-set updatedAt (a force regrade resets it), never from createdAt; no timestamp = old", () => {
    // a force-regraded revision keeps the first revision's createdAt; it is pending since its own updatedAt
    expect(status({ a: { state: "pending", createdAt: at(3 * 60 * MIN), updatedAt: at(2 * MIN) } })).toEqual({ pending: 1, retryable: 0, stale: 0 });
    expect(status({ a: { state: "pending", createdAt: at(2 * MIN), updatedAt: at(11 * MIN) } })).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(status({ a: { state: "pending" } })).toEqual({ pending: 0, retryable: 0, stale: 1 });             // as the recovery policy
    expect(status({ a: { state: "pending", updatedAt: "not a date" } })).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(status({ a: { state: "pending", updatedAt: at(-5 * MIN) } })).toEqual({ pending: 1, retryable: 0, stale: 0 });   // a clock ahead
  });

  it("S4 dispatched, retryable, complete and review-required targets are classified exactly as before", () => {
    expect(status({ a: { state: "dispatched", updatedAt: at(25 * MIN) } })).toEqual({ pending: 1, retryable: 0, stale: 0 });
    expect(status({ a: { state: "dispatched", updatedAt: at(30 * MIN) } })).toEqual({ pending: 1, retryable: 0, stale: 0 });   // strictly more than 30
    expect(status({ a: { state: "dispatched", updatedAt: at(45 * MIN) } })).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(status({ a: { state: "retryable", updatedAt: at(1 * MIN) } })).toEqual({ pending: 0, retryable: 1, stale: 0 });
    expect(status({ a: { state: "complete", updatedAt: at(60 * MIN) }, b: { state: "reviewRequired", updatedAt: at(60 * MIN) } })).toBeNull();
  });

  it("S5 mixed targets in one attempt", () => {
    expect(status({
      a: { state: "pending", updatedAt: at(15 * MIN) }, b: { state: "pending", updatedAt: at(1 * MIN) }, c: { state: "dispatched", updatedAt: at(5 * MIN) },
      d: { state: "dispatched", updatedAt: at(45 * MIN) }, e: { state: "retryable", updatedAt: at(1 * MIN) }, f: { state: "complete", updatedAt: at(90 * MIN) }
    })).toEqual({ pending: 2, retryable: 1, stale: 2 });
  });
});

describe("R1-G — the teacher's gradebook offers the bulk retry for a stuck pending target", () => {
  it("G1 a stuck pending target alone → stale in its row and in the assignment summary; nothing leaks", async () => {
    const body = await gradebook(classroom(["stuck"]));
    const row = body.students.find(s => s.studentId === X.sid(1));
    expect(row.latestResult.codingGrading).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(body.codingSummary).toEqual({ pending: 0, retryable: 0, stale: 1 });
    const text = JSON.stringify(body);
    for (const leak of ["technicalCode", "cg_", "gradingKey", "recovery", "updatedAt"]) expect(text).not.toContain(leak);
  });

  it("G2 a pending target saved under 10 minutes ago → still «in grading» (no retry offered)", async () => {
    const body = await gradebook(classroom(["queued"]));
    expect(body.codingSummary).toEqual({ pending: 1, retryable: 0, stale: 0 });
  });

  it("G3 mixed classroom: stuck + queued + fresh dispatched + stale dispatched + retryable + complete", async () => {
    const body = await gradebook(classroom(["stuck", "queued", "fresh", "stale", "retryable", "complete"]));
    expect(body.codingSummary).toEqual({ pending: 2, retryable: 1, stale: 2 });
    const rows = Object.fromEntries(body.students.map(s => [s.studentId, s.latestResult && s.latestResult.codingGrading]));
    expect(rows[X.sid(1)]).toEqual({ pending: 0, retryable: 0, stale: 1 });
    expect(rows[X.sid(2)]).toEqual({ pending: 1, retryable: 0, stale: 0 });
    expect(rows[X.sid(3)]).toEqual({ pending: 1, retryable: 0, stale: 0 });
    expect(rows[X.sid(6)]).toBeUndefined();
  });
});

describe("R1-B — bulk retry re-dispatches exactly what the gradebook offers", () => {
  it("B1 a stuck pending target is re-sent at the SAME revision, job id and grading key; queued / fresh / complete are untouched", async () => {
    const ctx = classroom(["stuck", "queued", "fresh", "complete"]);
    const planned = X.target(ctx, { studentId: X.sid(1) });
    const gradeBefore = X.grade(ctx, { studentId: X.sid(1) });
    const untouched = [2, 3, 4].map(i => etagOf(ctx, i));
    const fetch = F.runnerFetch();
    const r = await bulk(ctx, { fetch });
    expect(r).toMatchObject({ status: 200, scheduled: 1, dispatched: 1, retryable: 0, hasMore: false });
    expect(fetch.jobs().map(j => j.jobId)).toEqual([planned.jobId]);
    expect(X.target(ctx, { studentId: X.sid(1) })).toMatchObject({ state: "dispatched", revision: planned.revision, jobId: planned.jobId, gradingKey: planned.gradingKey });
    expect(X.grade(ctx, { studentId: X.sid(1) })).toEqual(gradeBefore);                               // no mark decided by the dispatch
    expect([2, 3, 4].map(i => etagOf(ctx, i))).toEqual(untouched);
    expect(X.target(ctx, { studentId: X.sid(2) }).state).toBe("pending");
  });

  it("B2 a pending target saved under 10 minutes ago is never dispatched by the button — even beside a retryable target", async () => {
    const ctx = classroom(["queued", "retryable"]);
    const etag = etagOf(ctx, 1), fetch = F.runnerFetch();
    const r = await bulk(ctx, { fetch });
    expect(r).toMatchObject({ status: 200, scheduled: 1, hasMore: false });
    expect(fetch.jobs().map(j => j.jobId)).toEqual([X.target(ctx, { studentId: X.sid(2) }).jobId]);
    expect(etagOf(ctx, 1)).toBe(etag);
  });

  it("B3 the same target becomes eligible once it has waited 10 minutes (the clock, not the request, decides)", async () => {
    const ctx = classroom(["queued"]);
    const t0 = Date.now();
    const fetch = F.runnerFetch();
    expect(await bulk(ctx, { fetch, now: () => t0 + 8 * MIN })).toMatchObject({ scheduled: 0 });
    expect(await bulk(ctx, { fetch, now: () => t0 + 9 * MIN + 30 * 1000 })).toMatchObject({ scheduled: 1, dispatched: 1 });
    expect(fetch.jobs()).toHaveLength(1);
  });

  it("B3b at the boundary the summary and the bulk retry agree, to the millisecond: 10 min − 1 ms → 0 and 0; exactly 10 min → 1 and 1", async () => {
    // Review Fix 1 (RF-1): the stamp and the clock are both fixed, so a bulk retry that reads the clock (or the threshold)
    // even a second apart from the gradebook summary fails here.
    const T0 = Date.parse("2026-12-22T12:00:00.000Z");
    for (const [dt, want] of [[10 * MIN - 1, 0], [10 * MIN, 1]]) {
      const ctx = classroom(["stuck"]);
      const name = X.subName(F.AID, X.sid(1)), doc = ctx.getJson(name);
      doc.attempts[0].codingGrading.targets.auto1.updatedAt = new Date(T0).toISOString();
      ctx.setJson(name, doc);
      const summary = official().codingGradingStatus(ctx.getJson(name).attempts[0], T0 + dt);
      const fetch = F.runnerFetch();
      const r = await bulk(ctx, { fetch, now: () => T0 + dt });
      expect([summary.stale, r.scheduled], "at +" + dt + " ms").toEqual([want, want]);
      expect(fetch.jobs()).toHaveLength(want);
      expect(summary.pending + summary.stale).toBe(1);
    }
  });

  it("B4 the number the gradebook offers equals the number one bulk retry schedules (no button without work, no work without the button)", async () => {
    const ctx = classroom(["stuck", "queued", "fresh", "stale", "retryable", "complete", "stuck"]);
    const offered = (await gradebook(ctx)).codingSummary;
    const r = await bulk(ctx);
    expect(r.scheduled).toBe(offered.retryable + offered.stale);
    expect(r.scheduled).toBe(4);
  });

  it("B5 idempotent: a second click re-sends nothing; the callback applies once; a repeated callback changes nothing; never a zero while the Runner is down", async () => {
    const ctx = classroom(["stuck"]);
    const fetch = F.runnerFetch();
    await bulk(ctx, { fetch });
    expect(await bulk(ctx, { fetch })).toMatchObject({ scheduled: 0 });                              // now freshly dispatched
    expect(fetch.jobs()).toHaveLength(1);
    const job = fetch.jobs()[0];
    const cb = () => grading().callbackHandler(F.callbackRequest(F.callbackBody(job, F.CANARY.expected)), { getContainer: () => ctx.container, env: F.ENV });
    expect((await cb()).status).toBe(200);
    const applied = X.grade(ctx, { studentId: X.sid(1) });
    expect(applied.score).toBeGreaterThan(0);
    await cb();
    expect(X.grade(ctx, { studentId: X.sid(1) })).toEqual(applied);
    expect(X.target(ctx, { studentId: X.sid(1) }).state).toBe("complete");
    expect(await bulk(ctx, { fetch })).toMatchObject({ scheduled: 0 });                              // complete: never touched
    expect(fetch.jobs()).toHaveLength(1);

    const down = classroom(["stuck"]);
    const busy = F.runnerFetch(async () => ({ status: 503, json: { ok: false, code: "RUNNER_BUSY" } }));
    expect(await bulk(down, { fetch: busy })).toMatchObject({ scheduled: 1, dispatched: 0, retryable: 1 });
    expect(X.target(down, { studentId: X.sid(1) })).toMatchObject({ state: "retryable", revision: 1 });
    expect(X.grade(down, { studentId: X.sid(1) }).manualReview).toBe(true);
  });

  it("B6 the route keeps its capability (assignments.grading.grade) and its body contract", async () => {
    const { capabilityFor } = require_("../src/lib/access/route-capabilities.js");
    expect(capabilityFor("coding-grading-recovery.js", "*")).toBe("assignments.grading.grade");
    const ctx = classroom(["stuck"]);
    const call = (body, auth = teacherAuth) => routes().bulkRetryHandler(F.teacherRequest("/api/coding/bulk-retry", body), { requireBuilderAuth: auth, getContainer: () => ctx.container, env: X.ENV, fetch: F.runnerFetch() }, null);
    expect((await call({ assignmentId: F.AID }, () => ({ ok: false, response: { status: 401, jsonBody: { ok: false } } }))).status).toBe(401);
    expect(X.target(ctx, { studentId: X.sid(1) }).state).toBe("pending");
    const ok = await call({ assignmentId: F.AID });
    expect(ok.jsonBody).toEqual({ ok: true, scheduled: 1, dispatched: 1, retryable: 0, hasMore: false });
  });
});

// BGR57 — «بجروتي+»: grade review requests (docs/enterprise-bagrut-bgr-plan.md §65). The owner's decisions of 2026-12-24: the homeroom teacher or
// the coordinator answers; a fixed reason and an optional grade, no free text; one open request a questionnaire, five in all, again after 14
// days or once the marks changed; a fixed answer that changes no grade. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { recordedManagedToken } from "./fixtures/managed-session.js";
import { ALIA, BASIL, CARMEL, DANA, NAMES, T0, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: tasks } = await import("../src/functions/bagrut-tasks.js");
const { handler: staff } = await import("../src/functions/bagrut-reviews.js");
const { handler: student } = await import("../src/functions/student-bagrut-review.js");
const { handler: card } = await import("../src/functions/student-bagrut.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { reviewsName } = cjs("../src/lib/bagrut/reviews.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { buildCohortExport } = cjs("../src/lib/bagrut/export.js");
const { eraseCohort } = cjs("../src/lib/bagrut/cohort-delete.js");

const DAY = 86_400_000, LAYER = { scope: "layer" }, CLASS_A = { scope: "homeroom", classId: "cA" }, CLASS_B = { scope: "homeroom", classId: "cB" };
let p, cohortId;
const record = id => p.mem.getJson(recordName(cohortId, id));
const stored = id => p.mem.getJson(reviewsName(cohortId, id));
const tokenOf = id => { const u = p.mem.getJson("platform/users/" + id + ".json"); return createStudentToken({ userId: id, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId }); };
function studentReq({ token = "", method = "POST", body = {}, query = {}, header = "x-student-token" } = {}) {
  const url = new URL("https://x.invalid/api/student-bagrut-review?" + new URLSearchParams(query));
  return { method, url: url.href, params: {}, query: url.searchParams, headers: { get: k => (String(k).toLowerCase() === header ? token : null) }, json: async () => body };
}
const ask = (id, questionnaire = "ict.ext", reason = "exam", expected = null, deps = p.deps, extra = {}) => student(studentReq({ token: tokenOf(id), body: { questionnaire, reason, expected, ...extra } }), deps);
const mine = async id => (await student(studentReq({ token: tokenOf(id), method: "GET" }), p.deps)).jsonBody;
const list = (who, scope = LAYER, deps = p.deps) => staff(req({ token: p.token[who], query: { cohortId, ...scope } }), deps);
const marks = (id, key) => (record(id).grades[key] || []).map(a => ({ status: a.status, exam: a.exam, magen: a.magen }));
const seenNow = (id, reviewId) => { const r = stored(id)?.reviews.find(x => x.reviewId === reviewId); return r ? marks(id, r.questionnaire) : []; };
const answer = (who, scope, studentId, reviewId, value, deps = p.deps, seen = seenNow(studentId, reviewId)) => staff(req({ method: "POST", action: "answer", token: p.token[who], body: { cohortId, ...scope, studentId, reviewId, answer: value, seen } }), deps);
const said = r => [r.status, r.jsonBody.code || "ok"];
const enter = async (studentId, ops, who = studentId === "s201" ? BASIL : ALIA) => {
  const r = await records(req({ method: "POST", action: "save", token: p.token[who], body: { cohortId, ...(who === BASIL ? CLASS_B : CLASS_A), students: [{ studentId, expectedRev: record(studentId)?.rev ?? 0, ops }] } }), p.deps);
  expect(r.jsonBody.results[0].ok, JSON.stringify(r.jsonBody)).toBe(true);
};
const mark = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, ...extra });
const first = (id, key = "ict.ext") => record(id).grades[key][0].attemptId;
const idOf = (id, i = 0) => stored(id).reviews[i].reviewId;
const at = (ms, ...who) => { p.clock.t = ms; for (const w of who) p.token[w] = recordedManagedToken(p.mem, { accountId: w, sid: ("d" + w.slice(-2)).padEnd(32, "0"), authVersion: 1 }, { nowMs: ms }).token; };
const audit = action => p.mem.names("platform/audit/").map(n => p.mem.getJson(n)).filter(e => e.action === action);

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
  await enter("s101", [{ kind: "plan.set", trackId: null, subjects: ["ict", "history"], schoolItemsDone: [] }, mark("ict.ext", 60), { kind: "grade.set", questionnaire: "history.ext1", status: "absent", exam: null, magen: null }, mark("math.35381", 85)]);
  await enter("s201", [{ kind: "plan.set", trackId: null, subjects: ["ict"], schoolItemsDone: [] }, mark("ict.ext", 41)]);
});

describe("BGR57 the student asks", () => {
  it("a request on a grade of the own card is kept, recorded without a grade, and touches no grade", async () => {
    const before = JSON.stringify(record("s101")), shown = JSON.stringify((await card(studentReq({ token: tokenOf("s101"), method: "GET" }), p.deps)).jsonBody);
    const r = await ask("s101", "ict.ext", "exam", 80);
    expect([r.status, r.headers["Cache-Control"], r.jsonBody.ok, r.jsonBody.writable]).toEqual([200, "no-store", true, true]);
    expect(r.jsonBody.reviews).toEqual([{ questionnaire: "ict.ext", labels: expect.any(Object), codes: expect.any(Array), reason: "exam", expected: 80, askedAt: new Date(T0).toISOString(), status: "open", answer: null, answeredAt: null }]);
    expect(r.jsonBody.reviews[0].labels.he).not.toBe("ict.ext");
    expect(await mine("s101")).toEqual(r.jsonBody);
    expect(stored("s101").reviews[0]).toMatchObject({ was: [{ status: "graded", exam: 60, magen: null }], status: "open" });
    expect([JSON.stringify(record("s101")) === before, JSON.stringify((await card(studentReq({ token: tokenOf("s101"), method: "GET" }), p.deps)).jsonBody) === shown]).toEqual([true, true]);
    const [event] = audit("bagrut.review.asked");
    expect([event.actor, event.targetId, event.details]).toEqual(["s101", "s101", { cohortId, reviewId: idOf("s101"), questionnaire: "ict.ext", reason: "exam" }]);
  });

  it("what is not a request on the own card is refused and writes nothing", async () => {
    const before = snapshot(p.mem);
    const bad = [["ict.ext", "rude"], ["ict.ext", ""], ["ict.ext", "exam", 101], ["ict.ext", "exam", -1], ["ict.ext", "exam", "80"], ["ict.ext", "exam", 80.5], ["", "exam"], [{ a: 1 }, "exam"], ["x".repeat(65), "exam"],
      ["nothing", "missing"], ["arabic.grammar", "missing"],           // a paper of the rules that is not on this student's card
      ["ict.alt", "magen"], ["ict.alt", "exam"], ["ict.ext", "status"], ["history.ext1", "status", 70]];   // no exam grade · no status to dispute · a status is no number
    for (const b of bad) expect([b, said(await ask("s101", ...b))]).toEqual([b, [400, "BAGRUT_REVIEW_INVALID"]]);
    expect((await student(studentReq({ token: tokenOf("s101"), body: null }), p.deps)).status).toBe(400);
    expect(snapshot(p.mem)).toBe(before);
    for (const good of [["ict.alt", "missing", 90], ["history.ext1", "status"], ["math.35381", "magen", 0]]) expect([good, said(await ask("s101", ...good))]).toEqual([good, [200, "ok"]]);   // «others» of the card too
  });

  it("the request names nobody: a named student, layer or answer is ignored; free text is not kept", async () => {
    const r = await student(studentReq({ token: tokenOf("s101"), query: { studentId: "s201" }, body: { questionnaire: "ict.ext", reason: "exam", expected: 80, studentId: "s201", cohortId: "bc_00000000000000ff", status: "answered", answer: "corrected", note: "نص-حرّ" } }), p.deps);
    expect(r.status).toBe(200);
    expect([stored("s201"), JSON.stringify(stored("s101")).includes("نص-حرّ"), stored("s101").reviews[0].status]).toEqual([null, false, "open"]);
    expect((await mine("s201")).reviews).toEqual([]);
    for (const token of [p.token[ALIA], p.token[CARMEL], p.owner, "", "a.b.c"]) for (const header of ["x-student-token", "authorization"]) for (const method of ["GET", "POST"]) {
      expect((await student(studentReq({ method, header, token: header === "authorization" ? "Bearer " + token : token, body: { questionnaire: "ict.ext", reason: "exam" } }), p.deps)).status).toBe(401);
    }
    expect((await student(studentReq({ token: tokenOf("s101"), method: "DELETE" }), p.deps)).status).toBe(405);
  });

  it("one open request a questionnaire; five in all", async () => {
    expect((await ask("s101")).status).toBe(200);
    expect(said(await ask("s101", "ict.ext", "missing"))).toEqual([409, "BAGRUT_REVIEW_OPEN"]);
    for (const q of ["ict.alt", "history.ext1", "history.ext2", "history.alt"]) expect([q, said(await ask("s101", q, "missing"))]).toEqual([q, [200, "ok"]]);
    expect(said(await ask("s101", "math.35381"))).toEqual([409, "BAGRUT_REVIEW_LIMIT"]);
    expect(stored("s101").reviews).toHaveLength(5);
    await answer(ALIA, CLASS_A, "s101", idOf("s101", 1), "confirmed");
    expect(said(await ask("s101", "math.35381"))).toEqual([200, "ok"]);
  });

  it("after an answer: again in 14 days, or at once when the marks changed", async () => {
    await ask("s101");
    await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed");
    const again = await ask("s101");
    expect([...said(again), again.jsonBody.againAt]).toEqual([409, "BAGRUT_REVIEW_WAIT", new Date(T0 + 14 * DAY).toISOString()]);
    p.clock.t = T0 + 14 * DAY - 1;
    expect(said(await ask("s101"))).toEqual([409, "BAGRUT_REVIEW_WAIT"]);
    p.clock.t = T0 + 14 * DAY;
    expect(said(await ask("s101"))).toEqual([200, "ok"]);
    at(T0 + 14 * DAY, ALIA);
    await enter("s101", [mark("ict.ext", 65, { attemptId: first("s101") })]);
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101", 1), "corrected"))).toEqual([200, "ok"]);
    expect(said(await ask("s101"))).toEqual([409, "BAGRUT_REVIEW_WAIT"]);   // the marks are those the answer left
    await enter("s101", [mark("ict.ext", 66, { attemptId: first("s101") })]);
    expect(said(await ask("s101"))).toEqual([200, "ok"]);
  });

  it("an archived layer is read and takes neither a request nor an answer; no card, no requests", async () => {
    await ask("s101");
    p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), status: "archived", archivedAt: "2026-12-02T00:00:00Z" });
    const before = snapshot(p.mem);
    expect([(await mine("s101")).writable, (await mine("s101")).reviews.length]).toEqual([false, 1]);
    expect(said(await ask("s101", "ict.alt", "missing"))).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed"))).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect((await list(ALIA, CLASS_A)).jsonBody.open).toHaveLength(1);
    expect(snapshot(p.mem)).toBe(before);
    p.mem.setJson("platform/users/s101.json", { ...p.mem.getJson("platform/users/s101.json"), classId: "cZ", sharedClasses: [] });
    expect(said(await student(studentReq({ token: tokenOf("s101"), method: "GET" }), p.deps))).toEqual([404, "BAGRUT_NO_CARD"]);
  });
});

describe("BGR57 the staff answer", () => {
  it("the homeroom teacher sees her class's, the coordinator the layer's: what was asked, and the marks then and now", async () => {
    await ask("s101", "ict.ext", "exam", 80);
    p.clock.t += 60e3;
    await ask("s201", "ict.ext", "missing");
    const all = (await list(CARMEL)).jsonBody, a = (await list(ALIA, CLASS_A)).jsonBody, b = (await list(BASIL, CLASS_B)).jsonBody;
    expect([all, a, b].map(l => l.open.map(r => r.studentId))).toEqual([["s101", "s201"], ["s101"], ["s201"]]);   // the oldest first
    expect(a.open[0]).toMatchObject({ displayName: "طالب تجريبي 101", questionnaire: "ict.ext", reason: "exam", expected: 80, was: [{ status: "graded", exam: 60, magen: null }], now: [{ status: "graded", exam: 60, magen: null }], changed: false });
    await enter("s101", [mark("ict.ext", 80, { attemptId: first("s101") })]);
    expect((await list(ALIA, CLASS_A)).jsonBody.open[0]).toMatchObject({ was: [{ exam: 60 }], now: [{ exam: 80 }], changed: true });
  });

  it("«corrected» is refused until the marks really changed; the answer changes no grade and names nobody to the student", async () => {
    await ask("s101", "ict.ext", "exam", 80);
    const before = snapshot(p.mem);
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "corrected"))).toEqual([409, "BAGRUT_REVIEW_UNCHANGED"]);
    expect(snapshot(p.mem)).toBe(before);
    await enter("s101", [mark("ict.ext", 60, { attemptId: first("s101"), sessionId: "summer" })]);   // the session is no mark
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "corrected"))).toEqual([409, "BAGRUT_REVIEW_UNCHANGED"]);
    await enter("s101", [mark("ict.ext", 80, { attemptId: first("s101") })]);
    const rec = JSON.stringify(record("s101"));
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "corrected"))).toEqual([200, "ok"]);
    expect(JSON.stringify(record("s101"))).toBe(rec);
    const seen = await mine("s101");
    expect(seen.reviews[0]).toMatchObject({ status: "answered", answer: "corrected", answeredAt: new Date(T0).toISOString() });
    expect([ALIA, NAMES[ALIA], "answeredBy", "reviewId", "was", "then", "cohortId", cohortId].filter(x => JSON.stringify(seen).includes(JSON.stringify(x).slice(1, -1)))).toEqual([]);
    expect(audit("bagrut.review.answered").map(e => [e.actor, e.details])).toEqual([[ALIA, { cohortId, reviewId: idOf("s101"), questionnaire: "ict.ext", answer: "corrected" }]]);
    expect(seen.magen.includes("ict.ext") && !seen.magen.includes("ict.alt")).toBe(true);
    const { open, answered, days } = (await list(CARMEL)).jsonBody;
    expect([open, days, answered.map(r => [r.studentId, r.answer, r.answeredByName])]).toEqual([[], 30, [["s101", "corrected", NAMES[ALIA]]]]);
    at(T0 + 30 * DAY, ALIA);
    expect((await list(ALIA, CLASS_A)).jsonBody.answered).toEqual([]);
  });

  it("whoever answers first closes it; an answer is one of three; a request that is not there is a 404", async () => {
    await ask("s101");
    for (const bad of ["", "ok", null, { a: 1 }]) expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), bad))).toEqual([400, "BAGRUT_REVIEW_INVALID"]);
    expect(said(await answer(ALIA, CLASS_A, "s101", "rv_0000000000000000", "confirmed"))).toEqual([404, "BAGRUT_NOT_FOUND"]);
    expect(said(await answer(CARMEL, LAYER, "s101", idOf("s101"), "seeTeacher"))).toEqual([200, "ok"]);
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed"))).toEqual([409, "BAGRUT_REVIEW_ANSWERED"]);
    expect(stored("s101").reviews[0]).toMatchObject({ answer: "seeTeacher", answeredBy: CARMEL });
  });

  it("an answer is about the marks on the screen: other marks now, and it is refused", async () => {
    await ask("s101");
    const old = marks("s101", "ict.ext");
    await enter("s101", [mark("ict.ext", 80, { attemptId: first("s101") })]);
    for (const seen of [old, undefined, null, "x", [null], [{ status: "graded" }]]) for (const value of ["confirmed", "corrected"]) {
      expect(said(await staff(req({ method: "POST", action: "answer", token: p.token[ALIA], body: { cohortId, ...CLASS_A, studentId: "s101", reviewId: idOf("s101"), answer: value, seen } }), p.deps))).toEqual([409, "BAGRUT_REVIEW_MOVED"]);
    }
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed"))).toEqual([200, "ok"]);
  });

  it("the newest first: the student's requests, and what was answered", async () => {
    for (const q of ["ict.ext", "ict.alt", "history.ext2"]) { await ask("s101", q, "missing"); p.clock.t += 60e3; }
    expect((await mine("s101")).reviews.map(r => r.questionnaire)).toEqual(["history.ext2", "ict.alt", "ict.ext"]);
    for (const i of [1, 0]) { await answer(ALIA, CLASS_A, "s101", idOf("s101", i), "confirmed"); p.clock.t += 60e3; }
    expect((await list(ALIA, CLASS_A)).jsonBody.answered.map(r => r.questionnaire)).toEqual(["ict.ext", "ict.alt"]);
  });

  it("nobody else: another class's teacher, a stranger, a principal, a subject teacher, a coordinator without his factor", async () => {
    await ask("s101");
    const id = idOf("s101");
    const doc = p.mem.getJson(cohortDocName(cohortId));
    p.mem.setJson(cohortDocName(cohortId), { ...doc, principals: [{ accountId: DANA, addedAt: "2026-12-01T00:00:00Z", addedBy: "owner" }] });
    for (const [who, scope] of [[BASIL, CLASS_A], [DANA, CLASS_A], [DANA, LAYER], [ALIA, LAYER], [DANA, { scope: "principal" }], [ALIA, { scope: "subject" }]]) {
      expect([who, scope, (await list(who, scope)).status, (await answer(who, scope, "s101", id, "confirmed")).status]).toEqual([who, scope, 404, 404]);
    }
    expect((await answer(BASIL, CLASS_B, "s101", id, "confirmed")).status).toBe(404);   // his own class, not his student
    p.clock.t += 9 * 3600e3; at(p.clock.t, CARMEL);
    expect([(await list(CARMEL)).jsonBody.code, (await answer(CARMEL, LAYER, "s101", id, "confirmed")).jsonBody.code]).toEqual(["BAGRUT_STEP_UP_REQUIRED", "BAGRUT_STEP_UP_REQUIRED"]);
    expect(stored("s101").reviews[0].status).toBe("open");
    expect((await staff(req({ token: "x", query: { cohortId, ...CLASS_A } }), p.deps)).status).toBe(401);
    expect((await staff(req({ method: "POST", action: "other", token: p.token[CARMEL], body: { cohortId, ...LAYER } }), p.deps)).status).toBe(404);
  });
});

describe("BGR57 recording, numbers, failures", () => {
  it("nothing happens unrecorded; a lost race changes nothing and is said so", async () => {
    const down = { ...p.deps, recordAuditEventStrict: async () => { throw new Error("audit down"); } };
    expect((await ask("s101", "ict.ext", "exam", null, down)).status).toBe(503);
    expect(stored("s101")).toBe(null);
    await ask("s101");
    expect((await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed", down)).status).toBe(503);
    expect(stored("s101").reviews[0].status).toBe("open");
    const race = { ...p.deps, recordAuditEventStrict: async () => { p.mem.setJson(reviewsName(cohortId, "s101"), { ...stored("s101"), rev: 9 }); } };
    expect(said(await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed", race))).toEqual([409, "BAGRUT_STALE"]);
    expect([stored("s101").rev, stored("s101").reviews[0].status, audit("bagrut.review.answered.not-applied").length]).toEqual([9, "open", 1]);
  });

  it("two first requests at once: one is kept, the other is refused", async () => {
    const other = { schemaVersion: 1, cohortId, studentId: "s101", rev: 1, reviews: [{ reviewId: "rv_00000000000000aa", questionnaire: "ict.alt", reason: "missing", expected: null, askedAt: "2026-12-02T09:00:00.000Z", was: [], status: "open" }] };
    const race = { ...p.deps, recordAuditEventStrict: async () => { p.mem.setJson(reviewsName(cohortId, "s101"), other); } };
    expect(said(await ask("s101", "ict.ext", "exam", null, race))).toEqual([409, "BAGRUT_STALE"]);
    expect(stored("s101")).toEqual(other);
  });

  it("a write whose reply was lost is not said to have failed", async () => {
    const client = p.mem.container.getBlockBlobClient.bind(p.mem.container), name = reviewsName(cohortId, "s101");
    p.mem.container.getBlockBlobClient = n => { const c = client(n); if (n !== name) return c; return Object.assign(Object.create(c), { download: (...a) => c.download(...a), upload: async (...a) => { await c.upload(...a); throw new Error("connection lost"); } }); };
    expect((await ask("s101")).status).toBe(503);
    expect([stored("s101").reviews.length, audit("bagrut.review.asked").length, audit("bagrut.review.asked.not-applied").length]).toEqual([1, 1, 0]);
  });

  it("an unreadable document is a 503 for everybody, never «no requests»", async () => {
    await ask("s101");
    const good = stored("s101");
    for (const broken of [{ ...good, reviews: null }, { ...good, studentId: "s201" }, { ...good, schemaVersion: 2 }, { ...good, reviews: [{ ...good.reviews[0], status: "gone" }] }, { ...good, reviews: [{ ...good.reviews[0], status: "answered" }] }]) {
      p.mem.setJson(reviewsName(cohortId, "s101"), broken);
      expect([(await student(studentReq({ token: tokenOf("s101"), method: "GET" }), p.deps)).status, (await list(ALIA, CLASS_A)).status, (await tasks(req({ token: p.token[ALIA] }), p.deps)).status]).toEqual([503, 503, 503]);
    }
  });

  it("the number on the button: open requests of the own scopes, once each, before the second factor", async () => {
    await ask("s101"); await ask("s101", "ict.alt", "missing"); await ask("s201");
    const numbers = async who => { const b = (await tasks(req({ token: p.token[who] }), p.deps)).jsonBody; return [b.reviews, b.scopes.map(s => s.reviews)]; };
    expect([await numbers(ALIA), await numbers(BASIL), await numbers(CARMEL)]).toEqual([[2, [2]], [1, [1]], [3, [3]]]);
    await answer(ALIA, CLASS_A, "s101", idOf("s101"), "confirmed");
    expect([await numbers(ALIA), await numbers(CARMEL)]).toEqual([[1, [1]], [2, [2]]]);
    expect((await own(p, "add-coordinator", { cohortId, accountId: ALIA })).status).toBe(200);   // a coordinator with a class of her own: each request once
    expect(await numbers(ALIA)).toEqual([2, [2, 1]]);
    const own2 = await own(p, "remove-homeroom", { cohortId, classId: "cA" });   // a class that left the layer: its students' requests are nobody's there
    expect([own2.status, await numbers(CARMEL)]).toEqual([200, [1, [1]]]);
  });

  it("the layer's deletion (and the owner's copy before it) takes the requests with it, and keeps their audit events", async () => {
    await ask("s101");
    expect((await buildCohortExport(p.mem.container, p.mem.getJson(cohortDocName(cohortId)), { nowMs: T0 })).reviews).toEqual([stored("s101")]);
    p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), status: "deleting", homerooms: [], coordinators: [] });
    expect((await eraseCohort(p.deps.container || p.mem.container, cohortId)).reviews).toBe(1);
    expect([stored("s101"), audit("bagrut.review.asked").length]).toEqual([null, 1]);
  });
});

// BGR21 — «بجروتي+»: the Excel import applied in SLICES (docs/enterprise-bagrut-bgr-plan.md §35). The API runs as the Static Web App's
// managed functions, whose requests are cut off after a fixed time; a whole layer is applied one bounded slice per request, and every
// request is decided again from the start. Real handlers, an in-memory container, synthetic data only (the BGR4 workbook).
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIA, BASIL, CARMEL, DANA, platform, req, own, cohortWithCoordinator, stepUp, snapshot, activateSeedRules } from "./fixtures/bagrut-platform.js";
import { readXlsxWorkbook } from "../../src/reports/xlsxRead.ts";

const cjs = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const { handler: imports } = await import("../src/functions/bagrut-import.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { studentCodeHash } = await import("../src/lib/student-auth.js");
const { recordName, BAGRUT_CHANGES, voidName } = cjs("../src/lib/bagrut/records.js");
const { batchName } = cjs("../src/lib/bagrut/import.js");
const storage = cjs("../src/lib/platform-storage.js");
const { SENSITIVE_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");

const expected = JSON.parse(readFileSync(join(HERE, "fixtures", "bagrut", "expected.json"), "utf8"));
const grid = await readXlsxWorkbook(readFileSync(join(HERE, "fixtures", "bagrut", "sample-class-workbook.xlsx")));
const SHEETS = { "יב 01": "cA", "יב 02": "cB", "יב 03": "cC" };
const NOBODY = "000000136", OUTSIDE = "000000135", MOVED = "000000113";
const userIdOf = identity => "u" + identity.slice(-3);
const call = (handler, p, who, { action = "", body = null, query = null, deps = {} } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] || who }), { ...p.deps, ...deps });
const changes = (p, cohortId) => p.mem.names(BAGRUT_CHANGES(cohortId));
const strip = text => text.replace(/"enteredAt":"[^"]*"|ib_[a-f0-9]{16}/g, "");

/** The BGR4 school: three homerooms and an account for every identity number of the workbook but three. */
async function school() {
  const p = platform();
  p.mem.setJson("platform/classes/cC.json", { schemaVersion: 1, classId: "cC", name: "يب 03 تجريبي", ownerId: BASIL, studentIds: [] });
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: DANA, studentIds: [] });
  const byClass = { cA: [], cB: [], cC: [], cOut: [] };
  const seen = new Set();
  for (const s of expected.students) {
    if (seen.has(s.identity) || s.identity === NOBODY) continue;
    seen.add(s.identity);
    const classId = s.identity === OUTSIDE ? "cOut" : s.identity === MOVED ? "cA" : SHEETS[s.sheet];
    const userId = userIdOf(s.identity), ownerId = classId === "cA" ? ALIA : classId === "cOut" ? DANA : BASIL;
    p.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "حساب " + userId, classId, ownerId, identityNumber: s.identity, code: s.identity });
    p.mem.setJson("platform/auth/" + studentCodeHash(s.identity) + ".json", { userId });
    byClass[classId].push(userId);
  }
  for (const [classId, ids] of Object.entries(byClass)) p.mem.setJson("platform/classes/" + classId + ".json", { ...p.mem.getJson("platform/classes/" + classId + ".json"), studentIds: ids });
  const { cohortId, secret } = await cohortWithCoordinator(p);
  await own(p, "add-homeroom", { cohortId, classId: "cC" });
  await activateSeedRules(p, cohortId);
  return { p, cohortId, secret };
}
const preview = (p, cohortId) => call(imports, p, CARMEL, { action: "preview", body: { cohortId, grid, sheetClasses: SHEETS } });
const apply = (p, cohortId, pre, deps = {}, extra = {}) => call(imports, p, CARMEL, { action: "apply", body: { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest, ...extra }, deps });
/** The browser's loop: ask again while lines remain and the last slice made progress. → every answer. */
async function applyAll(p, cohortId, pre, deps = {}, extra = {}) {
  const answers = [await apply(p, cohortId, pre, deps, extra)];
  for (let i = 0; i < 50; i++) {
    const last = answers[answers.length - 1].jsonBody;
    if (last.status === "applied" || !(last.remaining > 0) || !(last.progressed > 0)) break;
    answers.push(await apply(p, cohortId, pre, deps, extra));
  }
  return answers;
}

let p, cohortId;
beforeEach(async () => { ({ p, cohortId } = await school()); });

describe("BGR21 — one request applies one bounded slice", () => {
  it("a slice stops at its student count; the slices together write exactly what one whole application writes", async () => {
    const pre = await preview(p, cohortId);
    const first = await apply(p, cohortId, pre, { importSlice: { maxStudents: 7 } });
    expect([first.status, first.jsonBody.status, first.jsonBody.progressed, first.jsonBody.remaining]).toEqual([200, "applying", 7, 27]);
    expect(Object.keys(p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId)).applied).length).toBe(7);   // the ledger holds the slice
    const rest = await applyAll(p, cohortId, pre, { importSlice: { maxStudents: 7 } });
    const answers = [first, ...rest];
    expect(answers.map(a => [a.jsonBody.status, a.jsonBody.progressed, a.jsonBody.remaining])).toEqual([["applying", 7, 27], ["applying", 7, 20], ["applying", 7, 13], ["applying", 7, 6], ["applied", 6, 0]]);
    expect(answers.at(-1).jsonBody.students).toEqual({ applied: 34, unchanged: 0, skipped: 0 });
    // The confirmation is recorded ONCE, before the first slice; every student once, by its own event.
    const events = p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n));
    expect(events.filter(e => e.action === "bagrut.import.apply").length).toBe(1);
    expect(events.filter(e => e.action === "bagrut.record.changed" && e.details.source === "import:" + pre.jsonBody.batchId).length).toBe(34);
    // Exactly what one uninterrupted application of the whole batch writes.
    const clean = await school();
    const whole = await apply(clean.p, clean.cohortId, await preview(clean.p, clean.cohortId));
    expect([whole.jsonBody.status, whole.jsonBody.progressed, whole.jsonBody.remaining]).toEqual(["applied", 34, 0]);
    expect(changes(p, cohortId).length).toBe(changes(clean.p, clean.cohortId).length);
    expect(answers.at(-1).jsonBody.changes).toBe(whole.jsonBody.changes);
    for (const s of expected.students) {
      const a = p.mem.getJson(recordName(cohortId, userIdOf(s.identity))), b = clean.p.mem.getJson(recordName(clean.cohortId, userIdOf(s.identity)));
      expect([s.sheet + "!" + s.row, a && strip(JSON.stringify(a.grades))]).toEqual([s.sheet + "!" + s.row, b && strip(JSON.stringify(b.grades))]);
    }
    // Asking again once it is applied changes nothing.
    const after = snapshot(p.mem);
    const again = await apply(p, cohortId, pre, { importSlice: { maxStudents: 7 } });
    expect([again.jsonBody.status, again.jsonBody.progressed, again.jsonBody.remaining, again.jsonBody.students, snapshot(p.mem) === after]).toEqual(["applied", 0, 0, { applied: 34, unchanged: 0, skipped: 0 }, true]);
  });

  it("a slice stops at its time budget — before a student, never in the middle of one", async () => {
    const pre = await preview(p, cohortId);
    let wall = 0;
    // A wall clock that moves 1 s each time it is read: the budget of 4.5 s is used up after a few students.
    const deps = { sliceClock: () => (wall += 1000), importSlice: { budgetMs: 4500 } };
    const first = await apply(p, cohortId, pre, deps);
    expect(first.jsonBody.status).toBe("applying");
    expect(first.jsonBody.progressed).toBeGreaterThan(0);
    expect(first.jsonBody.progressed).toBeLessThan(34);
    // Every student written is in the ledger, and every student in the ledger is written: none half done.
    const ledger = p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId)).applied;
    const written = expected.students.map(s => userIdOf(s.identity)).filter(id => p.mem.has(recordName(cohortId, id)));
    expect(Object.keys(ledger).sort()).toEqual([...new Set(written)].sort());
    expect(first.jsonBody.progressed + first.jsonBody.remaining).toBe(34);
    const rest = await applyAll(p, cohortId, pre, deps);
    expect(rest.at(-1).jsonBody).toMatchObject({ status: "applied", remaining: 0, students: { applied: 34, unchanged: 0, skipped: 0 } });
  });

  it("every slice is decided again: a second factor older than ten minutes, or a coordinator removed, stops it — nothing written", async () => {
    const slice = { importSlice: { maxStudents: 5 } };
    // A coordinator the owner removed after the first slice: the next slice is «does not exist», and writes nothing.
    const pre = await preview(p, cohortId);
    await apply(p, cohortId, pre, slice);
    expect((await own(p, "remove-coordinator", { cohortId, accountId: CARMEL })).status).toBe(200);
    const removedAt = snapshot(p.mem, [AUDIT_PREFIX, "platform/audit-index/"]);
    const removed = await apply(p, cohortId, pre, slice);
    expect([removed.status, removed.jsonBody.code, snapshot(p.mem, [AUDIT_PREFIX, "platform/audit-index/"]) === removedAt]).toEqual([404, "BAGRUT_NOT_FOUND", true]);
    expect(Object.keys(p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId)).applied).length).toBe(5);

    // A second factor older than ten minutes: the next slice asks for a fresh one, writes nothing, and continues after it.
    const other = await school();
    const pre2 = await preview(other.p, other.cohortId);
    await apply(other.p, other.cohortId, pre2, slice);
    const mid = snapshot(other.p.mem);
    other.p.clock.t += SENSITIVE_WINDOW_MS;
    const stale = await apply(other.p, other.cohortId, pre2, slice);
    expect([stale.status, stale.jsonBody.code, snapshot(other.p.mem) === mid]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED", true]);
    await stepUp(other.p, other.secret);
    const next = await apply(other.p, other.cohortId, pre2, slice);
    expect([next.jsonBody.progressed, next.jsonBody.remaining]).toEqual([5, 24]);
  });

  it("a slice that fails mid-way keeps in the ledger every student it wrote (the ledger is written every few students and on failure)", async () => {
    const pre = await preview(p, cohortId);
    let n = 0, storedAtEleven = -1;
    const failed = await apply(p, cohortId, pre, { afterStudent: async () => {
      // While the slice runs: the first ten students are already in the stored ledger (a host recycled now — no exception, no
      // second chance to write — would lose at most the students since the last write, never apply one twice).
      if (++n === 11) storedAtEleven = Object.keys(p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId)).applied).length;
      if (n === 13) throw new Error("the function host was recycled");
    } });
    expect([failed.status, storedAtEleven]).toEqual([503, 10]);
    const ledger = p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId)).applied;
    expect(Object.keys(ledger).length).toBe(13);
    const resumed = await applyAll(p, cohortId, pre);
    expect(resumed.at(-1).jsonBody).toMatchObject({ status: "applied", remaining: 0, students: { applied: 34, unchanged: 0, skipped: 0 } });
  });

  it("a student whose record keeps changing under the import is left for later: the batch stays «applying» and says how many remain", async () => {
    const pre = await preview(p, cohortId);
    const target = recordName(cohortId, userIdOf("000000102"));
    // Every conditional write of that one record loses its race (another writer got there first).
    const original = storage.uploadJsonConditional;
    storage.uploadJsonConditional = async (container, name, value, etag) => {
      if (name === target) { const e = new Error("conflict"); e.statusCode = 412; throw e; }
      return original(container, name, value, etag);
    };
    try {
      const answer = await apply(p, cohortId, pre);
      expect([answer.jsonBody.status, answer.jsonBody.remaining, answer.jsonBody.progressed]).toEqual(["applying", 1, 33]);
    } finally { storage.uploadJsonConditional = original; }
    const done = await apply(p, cohortId, pre);
    expect([done.jsonBody.status, done.jsonBody.remaining, done.jsonBody.progressed, done.jsonBody.students]).toEqual(["applied", 0, 1, { applied: 34, unchanged: 0, skipped: 0 }]);
  });
});

describe("BGR21 — a save's change documents are written a bounded number at a time", () => {
  it("never more at once than the read concurrency, more than one when there are several; a failure voids exactly what was written", async () => {
    const pre = await preview(p, cohortId);
    let live = 0, peak = 0;
    const slow = async (container, name, value, etag) => { live++; peak = Math.max(peak, live); await new Promise(r => setTimeout(r, 2)); live--; return storage.uploadJsonConditional(container, name, value, etag); };
    const one = await apply(p, cohortId, pre, { writeChange: slow, importSlice: { maxStudents: 3 } });
    expect(one.jsonBody.progressed).toBe(3);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(storage.getReadConcurrency());

    // A manual save of several grades whose third change document cannot be written: 503, the record does not move, and every change
    // document that WAS written (the writes in flight finish before the failure is reported) is marked void.
    const ops = ["history.ext1", "history.ext2", "history.alt", "civics.ext1", "civics.ext2"].map(q => ({ kind: "grade.set", questionnaire: q, status: "graded", exam: 70 }));
    let k = 0;
    const third = async (container, name, value, etag) => { if (++k === 3) { await new Promise(r => setTimeout(r, 1)); throw new Error("storage down"); } await new Promise(r => setTimeout(r, 3)); return storage.uploadJsonConditional(container, name, value, etag); };
    const before = JSON.stringify(p.mem.getJson(recordName(cohortId, "s101")));
    const saved = await call(records, p, ALIA, { action: "save", body: { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: 0, ops }] }, deps: { writeChange: third } });
    expect([saved.status, saved.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    expect(JSON.stringify(p.mem.getJson(recordName(cohortId, "s101")))).toBe(before);
    const orphans = changes(p, cohortId).map(n => p.mem.getJson(n)).filter(c => c.studentId === "s101");
    expect(orphans.length).toBe(ops.length - 1);
    expect(orphans.every(c => p.mem.has(voidName(cohortId, c.changeId)))).toBe(true);
  });
});

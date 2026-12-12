// BGR22 — «بجروتي+»: «آخر التغييرات» read correctly and cheaply (docs/enterprise-bagrut-bgr-plan.md §36).
//   · a change is APPLIED exactly when the student's record lists it (design §4.6, docs/operations-bagrut-pilot.md §2) — not «unless a
//     void mark exists»: a record restored to an earlier version, or a write the host never finished, shows its changes as not applied;
//   · a homeroom teacher sees the class's changes even when the rest of the layer changed much more since (no fixed window of 500);
//   · the screen's half-minute refresh reads almost nothing when nothing changed, and older changes are read page by page.
// Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, BASIL, CARMEL, platform, req, cohortWithCoordinator, activateSeedRules } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { recordName, changeName, BAGRUT_CHANGES } = cjs("../src/lib/bagrut/records.js");

const INVERT_BASE = 9999999999999;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const LAYER = { scope: "layer" };
let p, cohortId;

/** Every read of a document, counted: the test wraps the container the handlers get. */
function counting(p) {
  const counts = { reads: 0, lists: 0 };
  const c = p.mem.container;
  const wrapped = Object.create(c);
  wrapped.getBlobClient = name => { const b = c.getBlobClient(name); return { ...b, download: (...a) => { counts.reads++; return b.download(...a); }, deleteIfExists: (...a) => b.deleteIfExists(...a) }; };
  wrapped.listBlobsFlat = opts => { counts.lists++; return c.listBlobsFlat(opts); };
  return { counts, deps: { ...p.deps, getContainer: () => wrapped } };
}
const feed = (who, scope, extra = {}, deps = p.deps) => history(req({ token: p.token[who], query: { cohortId, ...scope, ...extra } }), deps);
const save = (who, scope, studentId, expectedRev, ops) => records(req({ method: "POST", action: "save", token: p.token[who], body: { cohortId, ...scope, students: [{ studentId, expectedRev, ops }] } }), p.deps);
const grade = (questionnaire, exam) => ({ kind: "grade.set", questionnaire, status: "graded", exam });
/** A change document as the records library writes it, for a student, at a time — written straight to storage (synthetic history). */
function plantChange(studentId, atMs, n) {
  const changeId = "ch_" + n.toString(16).padStart(16, "0");
  const key = String(INVERT_BASE - atMs).padStart(13, "0") + "-" + changeId;
  p.mem.setJson(changeName(cohortId, key), { schemaVersion: 1, changeId, key, cohortId, studentId, kind: "grade.set", questionnaire: "history.ext1", attemptId: "at_" + n.toString(16).padStart(12, "0"), before: null, after: { status: "graded", exam: 60 }, baseRev: 0, actor: BASIL, actorName: "معلّم تجريبي ب", at: new Date(atMs).toISOString(), source: "manual" });
  return key;
}

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
});

describe("BGR22 — «applied» is what the student's record says", () => {
  it("a record restored to an earlier version: the changes after it are shown NOT applied (the pilot runbook's restore rule)", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [grade("history.ext1", 60)]);
    const restorePoint = p.mem.getJson(recordName(cohortId, "s101"));
    p.clock.t += 60_000;
    await save(ALIA, HOMEROOM, "s101", 1, [grade("history.ext2", 70)]);
    // The owner restores the student's record to its earlier version (docs/operations-bagrut-pilot.md §2.1, step 2).
    p.mem.setJson(recordName(cohortId, "s101"), restorePoint);
    const r = await feed(ALIA, HOMEROOM);
    expect(r.status).toBe(200);
    expect(r.jsonBody.changes.map(c => [c.questionnaire, c.applied])).toEqual([["history.ext2", false], ["history.ext1", true]]);
  });

  it("a change recorded whose record write never happened (the host stopped between the two): not applied, and not revertible", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [grade("history.ext1", 60)]);
    const orphan = plantChange("s101", p.clock.t + 1000, 1);         // a change document no record lists, and no «void» mark
    const r = await feed(CARMEL, LAYER);
    expect(r.jsonBody.changes.map(c => [c.key === orphan, c.applied])).toEqual([[true, false], [false, true]]);
    // Only THE STUDENT's record decides: another student's record that lists the key (a corrupted record) does not make it applied.
    await save(ALIA, HOMEROOM, "s102", 0, [grade("history.ext1", 61)]);
    const other = p.mem.getJson(recordName(cohortId, "s102"));
    p.mem.setJson(recordName(cohortId, "s102"), { ...other, changeKeys: [...other.changeKeys, orphan] });
    const again = await feed(CARMEL, LAYER);
    const byKind = again.jsonBody.changes.map(c => [c.studentId, c.key === orphan, c.applied]).sort((a, b) => String(a).localeCompare(String(b)));
    expect(byKind).toEqual([["s101", false, true], ["s101", true, false], ["s102", false, true]]);
  });
});

describe("BGR22 — the class's changes, however much the rest of the layer changed", () => {
  it("600 newer changes of another class do not hide a homeroom teacher's three", async () => {
    for (const [i, q] of ["history.ext1", "history.ext2", "history.alt"].entries()) { await save(ALIA, HOMEROOM, "s101", i, [grade(q, 60 + i)]); p.clock.t += 1000; }
    for (let n = 0; n < 600; n++) plantChange("s201", p.clock.t + 1000 + n, 100 + n);
    const mine = await feed(ALIA, HOMEROOM);
    expect(mine.jsonBody.changes.map(c => c.questionnaire)).toEqual(["history.alt", "history.ext2", "history.ext1"]);
    expect(mine.jsonBody.changes.every(c => c.studentId === "s101")).toBe(true);
    // The other class's teacher sees only hers, a page at a time, never one of class cA.
    const theirs = await feed(BASIL, { scope: "homeroom", classId: "cB" });
    expect(theirs.jsonBody.changes.length).toBeGreaterThanOrEqual(100);
    expect(theirs.jsonBody.changes.every(c => c.studentId === "s201")).toBe(true);
  });

  it("older changes are read page by page: every change once, in order, none of another class; a tampered cursor is refused", async () => {
    for (let n = 0; n < 250; n++) plantChange(n % 2 ? "s101" : "s102", p.clock.t - 1e6 + n, 1000 + n);
    for (let n = 0; n < 40; n++) plantChange("s201", p.clock.t - 2e6 + n, 5000 + n);
    const seen = [];
    let next = null, pages = 0;
    do {
      const r = await feed(ALIA, HOMEROOM, next ? { after: next } : {});
      expect(r.status).toBe(200);
      seen.push(...r.jsonBody.changes);
      next = r.jsonBody.next;
      pages++;
    } while (next && pages < 20);
    expect(pages).toBeGreaterThan(1);
    expect(seen.length).toBe(250);
    expect(new Set(seen.map(c => c.key)).size).toBe(250);
    expect(seen.map(c => c.key)).toEqual([...seen.map(c => c.key)].sort());
    expect(seen.every(c => c.studentId === "s101" || c.studentId === "s102")).toBe(true);
    const bad = await feed(ALIA, HOMEROOM, { after: "not-a-cursor" });
    expect([bad.status, bad.jsonBody.code]).toEqual([400, "BAGRUT_FEED_CURSOR_INVALID"]);
  });
});

describe("BGR22 — the half-minute refresh reads almost nothing when nothing changed", () => {
  it("«since» the newest change shown, settled for a minute: «unchanged», with one listing and only the scope's own reads", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [grade("history.ext1", 60)]);
    await save(ALIA, HOMEROOM, "s102", 0, [grade("history.ext1", 61)]);
    const first = await feed(CARMEL, LAYER);
    const newest = first.jsonBody.newest;
    expect(newest).toBe(first.jsonBody.changes[0].key);

    // Less than a minute after the newest change: it may still be in flight, so the whole page is read again.
    p.clock.t += 10_000;
    const early = await feed(CARMEL, LAYER, { since: newest });
    expect([early.jsonBody.unchanged, early.jsonBody.changes.length]).toEqual([undefined, 2]);

    p.clock.t += 60_000;
    const quiet = counting(p);
    const settled = await feed(CARMEL, LAYER, { since: newest }, quiet.deps);
    expect(settled.status).toBe(200);
    expect(settled.jsonBody).toMatchObject({ ok: true, unchanged: true, newest });
    expect(settled.jsonBody.changes).toBeUndefined();
    const full = counting(p);
    await feed(CARMEL, LAYER, {}, full.deps);
    expect(quiet.counts.lists).toBe(1);
    expect(quiet.counts.reads).toBeLessThan(full.counts.reads);
    expect(quiet.counts.reads).toBeLessThanOrEqual(6);               // the scope's documents (cohort, second factor, pointers, classes)

    // A new change: the whole page again, with the new newest.
    await save(ALIA, HOMEROOM, "s101", 1, [grade("history.ext2", 62)]);
    const fresh = await feed(CARMEL, LAYER, { since: newest });
    expect([fresh.jsonBody.unchanged, fresh.jsonBody.changes.length, fresh.jsonBody.newest === newest]).toEqual([undefined, 3, false]);
  });

  it("a homeroom teacher cannot tell that another class changed: the answer is «unchanged» either way", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [grade("history.ext1", 60)]);
    const mine = (await feed(ALIA, HOMEROOM)).jsonBody.newest;
    p.clock.t += 120_000;
    const before = await feed(ALIA, HOMEROOM, { since: mine });
    await save(BASIL, { scope: "homeroom", classId: "cB" }, "s201", 0, [grade("history.ext1", 50)]);   // another class changes
    p.clock.t += 120_000;
    const after = await feed(ALIA, HOMEROOM, { since: mine });
    expect([before.jsonBody, after.jsonBody]).toEqual([{ ok: true, via: "homeroom", unchanged: true, newest: mine }, { ok: true, via: "homeroom", unchanged: true, newest: mine }]);
  });

  it("a «since» or «after» that is not well formed is never trusted: a malformed «since» reads the whole page", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [grade("history.ext1", 60)]);
    p.clock.t += 120_000;
    const r = await feed(ALIA, HOMEROOM, { since: "../../platform/users/s101" });
    expect([r.status, r.jsonBody.unchanged, r.jsonBody.changes.length]).toEqual([200, undefined, 1]);
    expect(p.mem.names(BAGRUT_CHANGES(cohortId)).length).toBe(1);
    // A stray name in the changes folder that is not a change key, newest in the listing and a minute old: sent back as «since», it
    // is still not trusted — the whole page is read.
    const stray = String(INVERT_BASE - (p.clock.t - 60_000)).padStart(13, "0") + "-stray";
    p.mem.setJson(BAGRUT_CHANGES(cohortId) + stray + ".json", {});
    const strayed = await feed(ALIA, HOMEROOM, { since: stray });
    expect([strayed.status, strayed.jsonBody.unchanged, strayed.jsonBody.changes.map(c => c.questionnaire)]).toEqual([200, undefined, ["history.ext1"]]);
  });
});

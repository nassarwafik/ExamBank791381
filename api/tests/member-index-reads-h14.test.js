// Phase H1-4 (docs/enterprise-h1-4-index-reads.md; PF-06, owner decision ق8) — the SEVEN TEACHER READS on the member index of H1-3,
// shadow first, then authoritative, always with the full read as the fallback. Driven through the REAL handlers over the in-memory
// container, on worlds built by the H1-2 / H1-3 scenario framework (500 and 1000 synthetic users):
//
//   A. the library: the mode (only exactly "shadow" / "on"), the trust gate (one reason per unsafe state), the unmaintained-write record
//      (strict, throttled, fail closed, guarded by the writer deadline), the bounded, privacy-safe signal;
//   B. equivalence: after H1-3's failure and race scenarios (maintenance on, a settled repair) every read answers the SAME in off,
//      shadow and on, the shadow sees no trusted difference, and on serves from the index;
//   C. every unsafe state falls back to the full read (and says why), with the answer still identical to the full read;
//   D. the shadow never changes an answer: storage failures on the index path, a comparator that throws, a signal that cannot be written,
//      a shadow past its time budget; a race is decided on the fields membership depends on only; a persistent fault's signal writes
//      are throttled per class without losing a count;
//   E. the documented limitation (a pin): writes made with BOTH settings off leave no record.
// Synthetic data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const MI = require("../src/lib/member-index.js");
const R = require("../src/lib/member-index-reads.js");
const comparator = require("../src/lib/index-safety/membership-index-comparator.js");
const storage = require("../src/lib/platform-storage.js");
const W = require("./helpers/index-safety/world.js");
const H = require("./helpers/index-safety/h14-reads.js");
const { createH13Adapter, generateH13History } = require("./helpers/index-safety/h13-adapter.js");
const { runScenario, plainContainer, storageError } = require("./helpers/index-safety/scenario-runner.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");

const ENV_KEYS = ["MEMBER_INDEX_MAINTENANCE", "MEMBER_INDEX_READS", "LEGACY_DATA_OWNER"];
let savedEnv;
// the faked Date only moves FORWARD across the file (worlds are shared between tests: a repair's time is never in the future)
let lastNow = H.NOW_MS;
beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(lastNow);
});
afterEach(() => {
  lastNow = Date.now() + 1000;
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const k of ENV_KEYS) { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; }
});
/** The clock of the scenario, the repair and the reads: the faked Date, so every time the code reads agrees. */
const clock = { now: () => Date.now(), advance: ms => { vi.setSystemTime(Date.now() + (Number(ms) || 0)); return Date.now(); } };
const AFTER_MARGIN = MI.UNMAINTAINED_MARGIN_MS + 1000;
/** The default shadow budget: bounded, and long enough for an index path of one class (seconds, not minutes). */
const SHADOW_BUDGET_DEFAULT_OK = ms => Number.isFinite(ms) && ms >= 1000 && ms <= 10000;

// ---------------------------------------------------------------------------------------------------------------------------- worlds
const readJson = (memory, name) => { const e = memory.store.get(name); return e ? JSON.parse(e.content.toString("utf8")) : null; };
const classDocs = memory => memory.names(W.CLASS_PREFIX).map(n => readJson(memory, n)).filter(Boolean);
const studentsOf = memory => memory.names(W.USER_PREFIX).map(n => readJson(memory, n)).filter(d => d && d.role === "student");

/**
 * A world of `users` students with its index SETTLED, then H1-3's writers run through the scenario runner (with `faults` and the
 * `schedule`), coursework added (a published assignment per class, submissions), and — unless `settleAfter` is false — the repair applied
 * again until settled. → { world, memory, aids, cases(n) }.
 */
async function preparedWorld({ users = 500, seed = 41, steps = 140, faults = [], schedule = { kind: "sequential" }, settleAfter = true } = {}) {
  const world = W.buildWorld({ seed, users });
  const memory = W.seedContainer(world);
  await H.settleIndex(plainContainer(memory), clock);
  const adapter = createH13Adapter({ clock });
  const ops = generateH13History(world, { seed: seed + 1, steps });
  const result = await runScenario({ name: "h14-history-" + users, memory, adapter, ops, truthOptions: MI.INDEX_POPULATION, clock, schedule, faults, faultSeed: seed });
  expect(result.summary.maxFalseNegatives).toBe(0);
  clock.advance(MI.PENDING_TTL_MS + 1);                                    // every writer token has expired
  if (settleAfter) await H.settleIndex(plainContainer(memory), clock);
  const owners = new Map(classDocs(memory).map(c => [c.classId, typeof c.ownerId === "string" && c.ownerId ? c.ownerId : null]));
  const aids = H.addCoursework(memory, [...owners.keys()].sort(), id => owners.get(id));
  return { world, memory, aids, owners, injected: result.injected };
}
/** The classes a test reads: legacy (capitals), unowned, the class with most shared students, the one with most moved-out students. */
function pickClasses(prep, n = 4) {
  const { memory, owners } = prep;
  const ids = [...owners.keys()].sort();
  const studs = studentsOf(memory);
  const score = (f) => ids.map(id => [id, studs.filter(u => f(u, id)).length]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const picked = new Set();
  const add = id => { if (id && picked.size < n) picked.add(id); };
  add(ids.find(id => id.startsWith("LEGACY")));
  add(ids.find(id => owners.get(id) === null && !id.startsWith("LEGACY")));
  add(score((u, id) => (u.sharedClasses || []).some(s => s.classId === id))[0][0]);
  add(score((u, id) => (u.transferHistory || []).some(t => t.fromClassId === id))[0][0]);
  for (const id of ids) add(id);
  return [...picked];
}
const ctxOf = (prep, classId, extra = {}) => ({ sub: prep.owners.get(classId) || prep.world.teacherIds.find(t => !/^t_[a-f0-9]{16}$/.test(t)), classId, aid: prep.aids[classId], ...extra });
const READ_NAMES = Object.keys(H.READS);

function addCounters(total, reads) {
  for (const [read, c] of Object.entries(reads)) {
    const t = total[read] || (total[read] = { served: 0, fallback: {}, trusted: { equal: 0, different: 0, raced: 0 }, untrusted: { equal: 0, different: 0, reasons: {} }, throws: 0 });
    t.served += c.served || 0;
    for (const [k, v] of Object.entries(c.fallback || {})) t.fallback[k] = (t.fallback[k] || 0) + v;
    for (const k of ["equal", "different", "raced"]) t.trusted[k] += (c.shadow && c.shadow.trusted && c.shadow.trusted[k]) || 0;
    for (const k of ["equal", "different"]) t.untrusted[k] += (c.shadow && c.shadow.untrusted && c.shadow.untrusted[k]) || 0;
    for (const [k, v] of Object.entries((c.shadow && c.shadow.untrusted && c.shadow.untrusted.reasons) || {})) t.untrusted.reasons[k] = (t.untrusted.reasons[k] || 0) + v;
    t.throws += (c.shadow && c.shadow.throws) || 0;
  }
  return total;
}
/**
 * Every read of `cases` in off, shadow and on, each on its own copy of `memory` (raw bytes, listed in blob-name order): the three answers
 * must be IDENTICAL. → the counters of the shadow runs and of the on runs, summed per read. `wrap(container)` may wrap the storage of
 * the shadow and on runs (a fault); `mode options` set maintenance.
 */
async function expectSameInEveryMode(memory, cases, { wrap = c => c, maintenance = "on", reads = READ_NAMES } = {}) {
  const on = {}, sh = {};
  for (const ctx of cases) {
    for (const name of reads) {
      const off = await H.runRead(name, H.copySorted(memory), ctx, undefined, { maintenance });
      expect(off.status, name).toBeLessThan(500);
      const cs = H.copySorted(memory), co = H.copySorted(memory);
      const wcs = wrap(cs.container, "shadow"), wco = wrap(co.container, "on");
      const shadow = await H.runRead(name, wcs, ctx, "shadow", { maintenance });
      const auth = await H.runRead(name, wco, ctx, "on", { maintenance });
      expect({ read: name, classId: ctx.classId, mode: "shadow", answer: shadow }).toEqual({ read: name, classId: ctx.classId, mode: "shadow", answer: off });
      expect({ read: name, classId: ctx.classId, mode: "on", answer: auth }).toEqual({ read: name, classId: ctx.classId, mode: "on", answer: off });
      addCounters(sh, R.instanceCounters(wcs).reads);
      addCounters(on, R.instanceCounters(wco).reads);
    }
  }
  return { on, shadow: sh };
}
const sum = (counters, f) => Object.values(counters).reduce((n, c) => n + f(c), 0);
const memberReads = counters => Object.fromEntries(Object.entries(counters).filter(([k]) => !k.endsWith(".classes")));

// ========================================================================================================================= A. library
describe("H1-4 A — the library: mode, trust gate, unmaintained-write record, signal", () => {
  it("the mode is \"shadow\" or \"on\" only for exactly those values; anything else (absent, case, spaces, other words) is off", () => {
    const of = v => MI.readsModeOf({}, v === undefined ? {} : { MEMBER_INDEX_READS: v });
    expect(of("on")).toBe("on");
    expect(of("shadow")).toBe("shadow");
    for (const v of [undefined, "", "off", "OFF", "On", "ON", " on", "on ", "Shadow", "shadow ", "SHADOW", "true", "1", "yes", "enforce", "authoritative", "on,shadow"]) expect({ v, mode: of(v) }).toEqual({ v, mode: "off" });
    expect(MI.readsModeOf({ memberIndexReads: { mode: "on" } }, {})).toBe("on");
    expect(MI.readsModeOf({ memberIndexReads: { mode: "ON" } }, { MEMBER_INDEX_READS: "on" })).toBe("off");
    expect(R.isOff({})).toBe(true);
  });

  it("the trust gate: one reason per unsafe state, null only for a SETTLED repair whose scan began after the last unmaintained write + margin", () => {
    const settled = { at: 5e6, scanStartedAt: 5e6, complete: true, settled: true, recheckNotBefore: 0 };
    const st = (lastRepair, extra = {}) => ({ schemaVersion: 1, kind: "member-index-state", quarantine: {}, lastRepair, ...extra });
    expect(R.trustReason(st(settled), true)).toBe(null);
    expect(R.trustReason(st(settled), false)).toBe("maintenanceOff");
    expect(R.trustReason(null, true)).toBe("stateMalformed");
    expect(R.trustReason(st(null), true)).toBe("notSettled");
    expect(R.trustReason(st({ ...settled, settled: false }), true)).toBe("notSettled");            // complete is not enough
    expect(R.trustReason(st({ ...settled, complete: false }), true)).toBe("notSettled");
    expect(R.trustReason(st({ ...settled, settled: "true" }), true)).toBe("notSettled");
    const { scanStartedAt, ...old } = settled;
    expect(scanStartedAt).toBe(5e6);
    expect(R.trustReason(st(old), true)).toBe("repairPredatesReads");
    expect(R.trustReason(st(settled, { unmaintained: { lastAt: 5e6 - MI.UNMAINTAINED_MARGIN_MS } }), true)).toBe(null);
    expect(R.trustReason(st(settled, { unmaintained: { lastAt: 5e6 - MI.UNMAINTAINED_MARGIN_MS + 1 } }), true)).toBe("maintenanceWasOff");
    expect(R.trustReason(st(settled, { unmaintained: { lastAt: 9e9 } }), true)).toBe("maintenanceWasOff");
    expect(R.trustReason(st(settled, { unmaintained: { lastAt: "x" } }), true)).toBe("stateMalformed");
    expect(R.trustReason(st(settled, { unmaintained: [] }), true)).toBe("stateMalformed");
  });

  it("the teacher keys: the tenant's own account, plus «@unowned» exactly when unowned classes are visible to it", () => {
    expect(R.tenantKeys(null)).toEqual({ reason: "singleTenant" });
    expect(R.tenantKeys("@unowned")).toEqual({ reason: "nonCanonicalTenant" });
    expect(R.tenantKeys(" teacher")).toEqual({ reason: "nonCanonicalTenant" });
    expect(R.tenantKeys("teacher.1@school.test", {})).toEqual({ keys: ["teacher.1@school.test", MI.UNOWNED_KEY] });
    expect(R.tenantKeys("t_00112233445566aa", {})).toEqual({ keys: ["t_00112233445566aa"] });                        // a console account: never
    expect(R.tenantKeys("t_00112233445566aa", { LEGACY_DATA_OWNER: " t_00112233445566aa " })).toEqual({ keys: ["t_00112233445566aa", MI.UNOWNED_KEY] });
    expect(R.tenantKeys("teacher.1@school.test", { LEGACY_DATA_OWNER: "someone-else" })).toEqual({ keys: ["teacher.1@school.test"] });
  });

  it("an unmaintained writer records first while the reads are shadow/on — throttled per process, never moved back — and nothing while they are off", async () => {
    const mem = createMemoryContainer();
    mem.setJson(W.userBlob("u1"), { role: "student", userId: "u1", classId: "c1" });
    const deps = mode => ({ memberIndex: { enabled: false, now: () => clock.now() }, ...(mode ? { memberIndexReads: { mode } } : {}) });
    await MI.mutateUser(mem.container, "u1", u => ({ ...u, classId: "c2" }), { deps: deps() });
    expect(mem.names(MI.MEMBER_INDEX_PREFIX)).toEqual([]);                                     // reads off: exactly H1-3 (nothing recorded)
    await MI.mutateUser(mem.container, "u1", u => ({ ...u, classId: "c3" }), { deps: deps("shadow") });
    const t0 = clock.now();
    expect(readJson(mem, MI.STATE_NAME).unmaintained).toEqual({ lastAt: t0 });
    const etag = mem.store.get(MI.STATE_NAME).etag;
    clock.advance(MI.UNMAINTAINED_MARK_THROTTLE_MS - 1);
    await MI.createUser(mem.container, "u2", { role: "student", userId: "u2", classId: "c1" }, () => storage.uploadJsonConditional(mem.container, W.userBlob("u2"), { role: "student", userId: "u2", classId: "c1" }, null), { deps: deps("on") });
    expect(mem.store.get(MI.STATE_NAME).etag).toBe(etag);                                       // throttled: covered by the record of t0
    clock.advance(1);
    await MI.mutateUser(mem.container, "u1", u => ({ ...u, classId: "c4" }), { deps: deps("on") });
    expect(readJson(mem, MI.STATE_NAME).unmaintained).toEqual({ lastAt: t0 + MI.UNMAINTAINED_MARK_THROTTLE_MS });
    // a non-canonical key is never indexed: with maintenance ON it is an unmaintained write too
    const other = createMemoryContainer();
    await MI.mutateUser(other.container, "bad id", () => ({ role: "student", userId: "bad id", classId: "c1" }), { deps: { memberIndex: { enabled: true, now: () => clock.now() }, memberIndexReads: { mode: "on" } } });
    expect(readJson(other, MI.STATE_NAME).unmaintained).toEqual({ lastAt: clock.now() });
    // an unmaintained DELETE records nothing (a deleted document can only leave an extra id)
    const third = createMemoryContainer();
    third.setJson(W.userBlob("u9"), { role: "student", userId: "u9", classId: "c1" });
    await MI.deleteUser(third.container, "u9", () => storage.deleteBlob(third.container, W.userBlob("u9")), { deps: deps("on") });
    expect(third.names(MI.MEMBER_INDEX_PREFIX)).toEqual([]);
  });

  it("FAIL CLOSED: when the record cannot be written the source write is refused; past the writer deadline the commit is refused", async () => {
    const mem = createMemoryContainer();
    mem.setJson(W.userBlob("u1"), { role: "student", userId: "u1", classId: "c1" });
    const before = mem.store.get(W.userBlob("u1")).etag;
    const failing = { ...mem.container, getBlockBlobClient: name => (name === MI.STATE_NAME ? { upload: async () => { throw storageError(503, "ServerBusy"); } } : mem.container.getBlockBlobClient(name)) };
    const deps = { memberIndex: { enabled: false, now: () => clock.now() }, memberIndexReads: { mode: "on" } };
    await expect(MI.mutateUser(failing, "u1", u => ({ ...u, classId: "c2" }), { deps })).rejects.toMatchObject({ statusCode: 503 });
    expect(mem.store.get(W.userBlob("u1")).etag).toBe(before);
    // the deadline: a mutator that is retried after WRITER_DEADLINE_MS since the covering record is refused before its commit
    let calls = 0;
    const slowMutate = async (c, name, fn) => { calls++; clock.advance(MI.WRITER_DEADLINE_MS); return storage.mutateJsonWithRetry(c, name, fn); };
    await expect(MI.mutateUser(mem.container, "u1", u => ({ ...u, classId: "c2" }), { deps, mutate: slowMutate })).rejects.toMatchObject({ code: "INDEX_WRITER_DEADLINE" });
    expect(calls).toBe(1);
    expect(readJson(mem, W.userBlob("u1")).classId).toBe("c1");
  });

  it("the unmaintained mark never moves BACK: a later record carrying an earlier time (another process, a slow retry) keeps the latest", async () => {
    const mem = createMemoryContainer();
    // two processes (two client objects: each has its own throttle), the second one's clock 10 s behind
    const a = { ...mem.container }, b = { ...mem.container };
    const t = clock.now();
    expect(await MI.recordUnmaintained(a, { memberIndex: { now: () => t } })).toEqual({ recorded: true, coveredAt: t });
    expect(await MI.recordUnmaintained(b, { memberIndex: { now: () => t - 10000 } })).toEqual({ recorded: true, coveredAt: t - 10000 });
    expect(readJson(mem, MI.STATE_NAME).unmaintained).toEqual({ lastAt: t });
    // and a later time still moves it forward
    expect((await MI.recordUnmaintained({ ...mem.container }, { memberIndex: { now: () => t + 5 } })).recorded).toBe(true);
    expect(readJson(mem, MI.STATE_NAME).unmaintained).toEqual({ lastAt: t + 5 });
  });

  it("each process reports its mode in the signal (a random id, its mode, when it last flushed): at most INSTANCES_MAX lines, the latest kept", async () => {
    const mem = createMemoryContainer();
    const old = Object.fromEntries(Array.from({ length: R.INSTANCES_MAX + 10 }, (_, i) => ["old-" + String(i).padStart(2, "0"), { mode: i % 2 ? "on" : "shadow", lastSeenAt: new Date(clock.now() - (i + 1) * 60000).toISOString() }]));
    mem.setJson(R.SIGNAL_NAME, { schemaVersion: 1, kind: "member-index-reads-signal", since: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(), reads: {}, recent: [], instances: old });
    mem.setJson(W.userBlob("u1"), { role: "student", userId: "u1", classId: "c1" });
    const deps = { memberIndex: { enabled: true, now: () => clock.now() }, memberIndexReads: { mode: "shadow" } };
    await R.classUserDocs(mem.container, { read: R.READS.ITEM_ANALYSIS, classIds: ["c1"], populations: ["membership"], fullScan: async () => [readJson(mem, W.userBlob("u1"))], deps });
    const stored = readJson(mem, R.SIGNAL_NAME).instances;
    const me = R.instanceCounters(mem.container).id;
    expect(Object.keys(stored).length).toBe(R.INSTANCES_MAX);
    expect(stored[me]).toEqual({ mode: "shadow", lastSeenAt: new Date(clock.now()).toISOString() });
    expect(stored["old-00"]).toBeTruthy();
    expect(stored["old-" + String(R.INSTANCES_MAX + 9)]).toBeUndefined();                          // the oldest lines go
    const status = await R.readsStatus(mem.container, { memberIndex: { enabled: true }, memberIndexReads: { mode: "on" } });
    expect(status.mode).toBe("on");
    expect(status.instance.id).toBe(me);
    expect(status.signal.lastShadowOrOnSeenAt).toBe(new Date(clock.now()).toISOString());
    expect(Object.keys(status.signal.instances).length).toBe(R.INSTANCES_MAX);
  });

  it("the signal: counts and hashed keys only — no user id, class id, teacher id, name or message — at most RECENT_MAX recent violations", async () => {
    const prep = await preparedWorld({ users: 500, seed: 43, steps: 20 });
    const memory = H.copySorted(prep.memory);
    const classId = pickClasses(prep, 1)[0];
    // a trusted index that LACKS a member: delete one member's id from the class entry (outside any writer) — a real difference
    const entry = readJson(memory, MI.classEntryName(classId));
    const victim = entry.memberIds.find(id => studentsOf(memory).some(u => u.userId === id && !u.archived && u.classId === classId));
    memory.setJson(MI.classEntryName(classId), { ...entry, memberIds: entry.memberIds.filter(id => id !== victim) });
    const ctx = ctxOf(prep, classId);
    // one read per flush interval: a violation of the same class forces a signal write at most once a minute per process (L5)
    for (let i = 0; i < R.RECENT_MAX + 5; i++) { await H.runRead("roster", memory, ctx, "shadow"); clock.advance(R.FLUSH_INTERVAL_MS); }
    const signal = readJson(memory, R.SIGNAL_NAME);
    expect(signal).toMatchObject({ schemaVersion: 1, kind: "member-index-reads-signal" });
    expect(signal.recent.length).toBe(R.RECENT_MAX);
    expect(signal.reads["manage-students.roster.members"].shadow.trusted.different).toBe(R.RECENT_MAX + 5);
    expect(signal.recent[0]).toMatchObject({ read: "manage-students.roster.members", kind: "difference", falseNegatives: 1, missing: 1 });
    expect(signal.recent[0].keyHash).toMatch(/^[0-9a-f]{12}$/);
    const text = JSON.stringify(signal);
    const secrets = [victim, classId, ctx.sub, ...studentsOf(memory).slice(0, 50).flatMap(u => [u.userId, u.displayName, u.familyName, u.code])];
    for (const s of secrets) expect({ leaked: s, found: text.includes(s) }).toEqual({ leaked: s, found: false });
  });
});

// ====================================================================================================================== B. equivalence
describe("H1-4 B — after H1-3's failure and race scenarios, every read answers the same in off, shadow and on (500 and 1000 users)", () => {
  const FAULTS = [
    { type: "fail", kind: "write", nth: 5 }, { type: "lostResponse", kind: "write", nth: 13 }, { type: "etagConflict", kind: "write", nth: 21 },
    { type: "crash", kind: "write", nth: 34 }, { type: "crashAfter", kind: "write", nth: 47 }, { type: "fail", kind: "read", prefix: MI.CLASS_ENTRY_PREFIX, nth: 9 },
    { type: "lostResponse", kind: "write", prefix: MI.CLASS_ENTRY_PREFIX, nth: 30 }, { type: "fail", kind: "delete", nth: 3 }
  ];
  for (const [users, schedule] of [[500, { kind: "sequential" }], [1000, { kind: "seeded", seed: 61, concurrency: 4 }]]) {
    it(users + " users, writers with faults (" + schedule.kind + "), maintenance on, a settled repair: zero shadow differences, on served, answers identical", async () => {
      const prep = await preparedWorld({ users, seed: users === 500 ? 51 : 53, steps: users === 500 ? 160 : 220, faults: FAULTS, schedule });
      expect(prep.injected.length).toBeGreaterThanOrEqual(5);
      const cases = pickClasses(prep, 4).map(id => ctxOf(prep, id));
      const { on, shadow } = await expectSameInEveryMode(prep.memory, cases);
      for (const read of Object.values(R.READS)) expect({ read, seen: !!shadow[read] }).toEqual({ read, seen: true });
      const odd = Object.fromEntries(Object.entries(shadow).filter(([, c]) => c.trusted.different + c.throws + c.untrusted.equal + c.untrusted.different));
      expect(odd).toEqual({});
      expect(sum(shadow, c => c.trusted.equal)).toBeGreaterThan(0);
      expect(sum(on, c => Object.values(c.fallback).reduce((a, b) => a + b, 0))).toBe(0);
      for (const read of Object.values(R.READS)) expect({ read, served: on[read].served > 0 }).toEqual({ read, served: true });
    }, 240000);
  }

  it("two writers of the SAME students race (seeded interleaving) with no repair after them: the shadow stays trusted-equal, on serves", async () => {
    // the index stays settled from before the writers: maintenance on keeps it safe, so the reads trust it without a new repair
    const prep = await preparedWorld({ users: 500, seed: 57, steps: 120, schedule: { kind: "seeded", seed: 7, concurrency: 6 }, settleAfter: false });
    const cases = pickClasses(prep, 3).map(id => ctxOf(prep, id));
    const { on, shadow } = await expectSameInEveryMode(prep.memory, cases);
    const state = readJson(prep.memory, MI.STATE_NAME);
    if (state.lastRepair.settled === true) {
      expect(sum(shadow, c => c.trusted.different + c.throws)).toBe(0);
      expect(sum(on, c => c.served)).toBeGreaterThan(0);
    } else {
      expect(sum(on, c => c.served)).toBe(0);                                                     // a repair among the writers left it unsettled
      expect(sum(memberReads(on), c => c.fallback.notSettled || 0)).toBeGreaterThan(0);
    }
  }, 240000);
});

// ======================================================================================================================= C. fallbacks
describe("H1-4 C — every unsafe state falls back to the full read, says why, and answers exactly as the full read", () => {
  /** A fresh prepared world per size (built once per test; each test changes a copy). */
  const worlds = {};
  async function base(users) {
    if (!worlds[users]) worlds[users] = await preparedWorld({ users, seed: users === 500 ? 71 : 73, steps: users === 500 ? 80 : 120 });
    const prep = worlds[users];
    // the system time of the shared world moves on with every test; re-settle on a copy so its repair is the latest
    return { ...prep, memory: H.copySorted(prep.memory) };
  }
  const setState = (memory, change) => memory.setJson(MI.STATE_NAME, change(readJson(memory, MI.STATE_NAME)));
  const fallbacksOf = (counters, reason) => sum(memberReads(counters), c => c.fallback[reason] || 0);

  for (const users of [500, 1000]) {
    it(users + " users — NOT SETTLED (complete but a re-check owed) and a repair from before this phase (no scanStartedAt)", async () => {
      const prep = await base(users);
      const cases = pickClasses(prep, 2).map(id => ctxOf(prep, id));
      setState(prep.memory, s => ({ ...s, lastRepair: { ...s.lastRepair, settled: false, recheckNotBefore: Date.now() + 1 } }));
      const a = await expectSameInEveryMode(prep.memory, cases);
      expect(sum(a.on, c => c.served)).toBe(0);
      expect(fallbacksOf(a.on, "notSettled")).toBeGreaterThan(0);
      expect(sum(a.shadow, c => c.trusted.equal + c.trusted.different)).toBe(0);
      setState(prep.memory, s => ({ ...s, lastRepair: { ...s.lastRepair, settled: true, recheckNotBefore: 0, scanStartedAt: undefined } }));
      const b = await expectSameInEveryMode(prep.memory, cases);
      expect(sum(b.on, c => c.served)).toBe(0);
      expect(fallbacksOf(b.on, "repairPredatesReads")).toBeGreaterThan(0);
    }, 240000);

    it(users + " users — maintenance OFF now, and ONCE OFF: a write the index missed is never served; a fresh settled repair restores it", async () => {
      const prep = await base(users);
      const [classId] = pickClasses(prep, 1);
      // a student of ANOTHER class moves into `classId` while maintenance is off and the reads are on: the index of classId lacks them
      const mover = studentsOf(prep.memory).find(u => u.classId !== classId && !u.archived && !(u.sharedClasses || []).length && prep.owners.get(u.classId) === prep.owners.get(classId));
      const container = prep.memory.container;
      await H.withEnv({ MEMBER_INDEX_MAINTENANCE: undefined, MEMBER_INDEX_READS: "on" }, () => MI.mutateUser(container, mover.userId, u => ({ ...u, classId })));
      expect(readJson(prep.memory, MI.classEntryName(classId)).memberIds).not.toContain(mover.userId);
      expect(readJson(prep.memory, MI.STATE_NAME).unmaintained).toEqual({ lastAt: Date.now() });
      const cases = [ctxOf(prep, classId)];
      // maintenance off NOW: the full read
      const off = await expectSameInEveryMode(prep.memory, cases, { maintenance: "off" });
      expect(sum(off.on, c => c.served)).toBe(0);
      expect(fallbacksOf(off.on, "maintenanceOff")).toBeGreaterThan(0);
      // maintenance back on, nothing repaired: ONCE OFF — still the full read (the roster lists the mover)
      const once = await expectSameInEveryMode(prep.memory, cases);
      expect(sum(memberReads(once.on), c => c.served)).toBe(0);
      expect(fallbacksOf(once.on, "maintenanceWasOff")).toBeGreaterThan(0);
      const roster = await H.runRead("roster", H.copySorted(prep.memory), cases[0], "on");
      expect(roster.body.students.map(s => s.studentId || s.userId)).toContain(mover.userId);
      // a repair whose scan begins INSIDE the margin does not count, even settled
      await H.settleIndex(plainContainer(prep.memory), clock);
      const early = readJson(prep.memory, MI.STATE_NAME);
      if (early.lastRepair.scanStartedAt < early.unmaintained.lastAt + MI.UNMAINTAINED_MARGIN_MS) {
        const still = await expectSameInEveryMode(prep.memory, cases, { reads: ["roster"] });
        expect(fallbacksOf(still.on, "maintenanceWasOff")).toBeGreaterThan(0);
      }
      // past the margin, a fresh settled repair: served again, the mover in the index and in the answer
      clock.advance(AFTER_MARGIN);
      await H.settleIndex(plainContainer(prep.memory), clock);
      expect(readJson(prep.memory, MI.classEntryName(classId)).memberIds).toContain(mover.userId);
      const back = await expectSameInEveryMode(prep.memory, cases);
      expect(sum(back.on, c => Object.values(c.fallback).reduce((x, y) => x + y, 0))).toBe(0);
      expect(sum(back.shadow, c => c.trusted.different)).toBe(0);
    }, 240000);

    it(users + " users — the margin is measured from the repair's SCAN START: a repair that began inside it is not trusted even when it ENDED after it", async () => {
      const prep = await base(users);
      const [classId] = pickClasses(prep, 1);
      const m = prep.memory;
      // an unmaintained-write record (a reader saw maintenance off): nothing for the repair to add, so ONE pass settles
      const mark = (await MI.recordUnmaintained({ ...m.container }, { memberIndex: { now: () => clock.now() } })).coveredAt;
      // the scan begins 10 s before mark + margin; listing the users takes 60 s, so the repair ENDS 50 s after mark + margin
      clock.advance(MI.UNMAINTAINED_MARGIN_MS - 10000);
      const c = plainContainer(m);
      let slowed = false;
      const slow = { ...c, listBlobsFlat: o => { if (!slowed && o && String(o.prefix || "").startsWith(W.USER_PREFIX)) { slowed = true; clock.advance(60000); } return c.listBlobsFlat(o); } };
      await MI.repairMemberIndex(slow, { apply: true, deps: { memberIndex: { enabled: true, now: () => clock.now() } } });
      expect(slowed).toBe(true);
      const last = readJson(m, MI.STATE_NAME).lastRepair;
      expect(last.settled).toBe(true);
      expect(last.scanStartedAt).toBeLessThan(mark + MI.UNMAINTAINED_MARGIN_MS);
      expect(last.at).toBeGreaterThanOrEqual(mark + MI.UNMAINTAINED_MARGIN_MS);
      const a = await expectSameInEveryMode(m, [ctxOf(prep, classId)]);
      expect(sum(memberReads(a.on), c => c.served)).toBe(0);
      expect(fallbacksOf(a.on, "maintenanceWasOff")).toBeGreaterThan(0);
      expect(sum(a.shadow, c => c.trusted.equal + c.trusted.different + c.trusted.raced)).toBe(0);
    }, 240000);

    it(users + " users — a QUARANTINED, MALFORMED (shape / bytes) or MISSING entry: the full read for that class", async () => {
      const prep = await base(users);
      const [classId] = pickClasses(prep, 1);
      const name = MI.classEntryName(classId);
      const cases = [ctxOf(prep, classId)];
      const variants = {
        quarantined: m => setState(m, s => ({ ...s, quarantine: { ...s.quarantine, [name]: { firstSeenAt: Date.now(), reason: "INDEX_ENTRY_MALFORMED" } } })),
        entryMalformedShape: m => m.setJson(name, { ...readJson(m, name), population: "something-else" }),
        entryMalformedBytes: m => { const e = m.store.get(name); m.store.set(name, { ...e, content: Buffer.from("{\"schemaVersion\":1,\"memberIds\":[", "utf8"), etag: e.etag + "-x" }); },
        entryMissing: m => m.store.delete(name)
      };
      const reasonOf = { quarantined: "quarantined", entryMalformedShape: "entryMalformed", entryMalformedBytes: "entryMalformed", entryMissing: "entryMissing" };
      for (const [variant, damage] of Object.entries(variants)) {
        const m = H.copySorted(prep.memory);
        damage(m);
        const r = await expectSameInEveryMode(m, cases);
        expect({ variant, served: sum(memberReads(r.on), c => c.served) }).toEqual({ variant, served: 0 });
        expect({ variant, reason: fallbacksOf(r.on, reasonOf[variant]) > 0 }).toEqual({ variant, reason: true });
        expect({ variant, trusted: sum(memberReads(r.shadow), c => c.trusted.equal + c.trusted.different) }).toEqual({ variant, trusted: 0 });
      }
    }, 240000);

    it(users + " users — a STORAGE ERROR on the state, on an entry or on a member document, and a MALFORMED state: the full read", async () => {
      const prep = await base(users);
      const [classId] = pickClasses(prep, 1);
      const cases = [ctxOf(prep, classId)];
      const member = readJson(prep.memory, MI.classEntryName(classId)).memberIds[0];
      /** Fails ONE download of `name` (a transient 503): the first in on (the index path reads first), the `shadowNth` in shadow (the full
       *  read is served first there; it must not meet the failure). The full read of the fallback after it does not meet it. */
      const failOnce = (name, shadowNth = 1) => (c, mode) => {
        let seen = 0;
        const nth = mode === "shadow" ? shadowNth : 1;
        return { ...c, getBlobClient: n => { const b = c.getBlobClient(n); return n === name ? { ...b, download: async () => { if (++seen === nth) throw storageError(503, "ServerBusy"); return b.download(); } } : b; } };
      };
      const runs = [
        ["stateUnavailable", failOnce(MI.STATE_NAME)],
        ["storageError", failOnce(MI.classEntryName(classId))],
        ["storageError", failOnce(W.userBlob(member), 2)]
      ];
      for (const [reason, wrap] of runs) {
        const r = await expectSameInEveryMode(prep.memory, cases, { wrap, reads: ["roster", "gradebook", "reconcile"] });
        expect({ reason, fallback: fallbacksOf(r.on, reason) > 0 }).toEqual({ reason, fallback: true });
      }
      for (const [variant, bytes] of [["unparseable", "{not json"], ["wrong shape", JSON.stringify({ schemaVersion: 2, kind: "member-index-state", quarantine: {} })]]) {
        const m = H.copySorted(prep.memory);
        const e = m.store.get(MI.STATE_NAME);
        m.store.set(MI.STATE_NAME, { ...e, content: Buffer.from(bytes, "utf8"), etag: e.etag + "-x" });
        const r = await expectSameInEveryMode(m, cases, { reads: ["roster", "progress"] });
        expect({ variant, served: sum(r.on, c => c.served), malformed: sum(r.on, c => c.fallback.stateMalformed || 0) > 0 }).toEqual({ variant, served: 0, malformed: true });
      }
    }, 240000);
  }

  it("NO TENANT (single mode) and a tenant id the index cannot name: the teacher-classes reads use the full read", async () => {
    const prep = await base(500);
    const [classId] = pickClasses(prep, 1);
    const single = { ...ctxOf(prep, classId), am: "single" };
    const r1 = await expectSameInEveryMode(prep.memory, [single], { reads: ["progress", "roster"] });
    expect(r1.on["assignment-progress.classes"].fallback.singleTenant).toBe(1);
    const odd = { ...ctxOf(prep, classId), sub: "@unowned" };
    const r2 = await expectSameInEveryMode(prep.memory, [odd], { reads: ["progress"] });
    expect(r2.on["assignment-progress.classes"].fallback.nonCanonicalTenant).toBe(1);
  }, 120000);

  it("a class key that is not canonical, or one entry missing among several, never narrows the read", async () => {
    const prep = await base(500);
    const container = prep.memory.container;
    const full = async () => [{ role: "student", userId: "x", classId: " a" }];
    const deps = { memberIndex: { enabled: true }, memberIndexReads: { mode: "on" } };
    await expect(R.classUserDocs(container, { read: "t", classIds: [" a"], populations: ["membership"], fullScan: full, deps })).resolves.toEqual(await full());
    expect(R.instanceCounters(container).reads.t.fallback.nonCanonicalKey).toBe(1);
    const [a, b] = pickClasses(prep, 2);
    prep.memory.store.delete(MI.classEntryName(b));
    await expect(R.classUserDocs(container, { read: "t2", classIds: [a, b], populations: ["membership"], fullScan: full, deps })).resolves.toEqual(await full());
    expect(R.instanceCounters(container).reads.t2.fallback.entryMissing).toBe(1);
  }, 120000);
});

// ============================================================================================ E. the documented limitation (a pin)
describe("H1-4 E — LIMITATION (design record §12 item 1, a PIN, not a guarantee): writes made with BOTH settings off leave no record", () => {
  it("a move made with maintenance off AND the reads off is invisible to the gate; the owner rule (repair until settled) closes it", async () => {
    const prep = await preparedWorld({ users: 500, seed: 87, steps: 30 });
    const m = H.copySorted(prep.memory);
    const [classId] = pickClasses(prep, 1);
    const mover = studentsOf(m).find(u => u.classId !== classId && !u.archived && !(u.sharedClasses || []).length && prep.owners.get(u.classId) === prep.owners.get(classId));
    // both settings off: the writer is exactly H1-3's plain write — nothing is recorded (reads OFF must stay byte-identical)
    await H.withEnv({ MEMBER_INDEX_MAINTENANCE: undefined, MEMBER_INDEX_READS: undefined }, () => MI.mutateUser(m.container, mover.userId, u => ({ ...u, classId })));
    expect(readJson(m, MI.STATE_NAME).unmaintained).toBeUndefined();
    expect(readJson(m, MI.classEntryName(classId)).memberIds).not.toContain(mover.userId);
    const ctx = ctxOf(prep, classId);
    const full = await H.runRead("roster", H.copySorted(m), ctx, undefined);
    const served = await H.runRead("roster", H.copySorted(m), ctx, "on");
    const ids = r => r.body.students.map(s => s.userId);
    expect(ids(full)).toContain(mover.userId);
    expect(ids(served)).not.toContain(mover.userId);                   // THE GAP: why the owner must repair after such a period
    // the owner rule: repair until settled (and verify) before shadow / on — the answer is the full read's again
    clock.advance(AFTER_MARGIN);
    await H.settleIndex(plainContainer(m), clock);
    expect((await MI.verifyMemberIndex(m.container)).ok).toBe(true);
    expect(await H.runRead("roster", H.copySorted(m), ctx, "on")).toEqual(await H.runRead("roster", H.copySorted(m), ctx, undefined));
  }, 120000);
});

// =========================================================================================================== D. the shadow never leaks
describe("H1-4 D — the shadow never changes an answer, a status or a request's success", () => {
  it("a comparator that throws, an index path whose every read fails, and a signal that cannot be written: answers identical to off", async () => {
    const prep = await preparedWorld({ users: 500, seed: 81, steps: 40 });
    const cases = pickClasses(prep, 2).map(id => ctxOf(prep, id));
    // 1. the comparator throws
    const spy = vi.spyOn(comparator, "computeMembershipTruth").mockImplementation(() => { throw new TypeError("comparator exploded"); });
    const r1 = await expectSameInEveryMode(prep.memory, cases);
    expect(sum(r1.shadow, c => c.throws)).toBeGreaterThan(0);
    spy.mockRestore();
    // 2. every read under platform/member-index/ fails, and every write of the signal fails
    const broken = c => ({
      ...c,
      getBlobClient: n => { const b = c.getBlobClient(n); return n.startsWith(MI.MEMBER_INDEX_PREFIX) ? { ...b, download: async () => { throw storageError(500, "InternalError"); }, getProperties: async () => { throw storageError(500, "InternalError"); } } : b; },
      getBlockBlobClient: n => (n === R.SIGNAL_NAME ? { upload: async () => { throw storageError(503, "ServerBusy"); } } : c.getBlockBlobClient(n))
    });
    // (the archive is left out here: its own class write is a MAINTAINED writer, which fails closed when the index cannot be read)
    const r2 = await expectSameInEveryMode(prep.memory, cases, { wrap: broken, reads: READ_NAMES.filter(n => n !== "archive") });
    expect(sum(r2.on, c => c.served)).toBe(0);
    expect(sum(r2.shadow, c => c.trusted.equal + c.trusted.different)).toBe(0);
    // 3. a storage call that THROWS synchronously on the index path (not a rejected promise)
    const sync = c => ({ ...c, getBlobClient: n => { if (n.startsWith(MI.CLASS_ENTRY_PREFIX)) throw new RangeError("sync failure"); return c.getBlobClient(n); } });
    await expectSameInEveryMode(prep.memory, cases, { wrap: sync, reads: ["roster", "gradebook", "archive"] });
  }, 240000);

  it("each read proves ITS OWN population: a moved-out or archived student missing from the entry is a difference only for the reads that list them", async () => {
    const prep = await preparedWorld({ users: 500, seed: 85, steps: 160 });
    const studs = studentsOf(prep.memory);
    // a student who moved out of X (transferHistory) and has a submission there: the gradebook lists them as «منقول»
    const moved = studs.find(u => (u.transferHistory || []).some(t => t.fromClassId !== u.classId && prep.aids[t.fromClassId] && prep.memory.store.has(H.SP + prep.aids[t.fromClassId] + "/" + u.userId + ".json") && !(u.sharedClasses || []).some(s => s.classId === t.fromClassId)));
    expect(moved).toBeTruthy();
    const x = moved.transferHistory.find(t => t.fromClassId !== moved.classId).fromClassId;
    // an archived student of Y: the roster with archived students lists them, the plain roster does not
    const archived = studs.find(u => u.archived === true && !(u.transferHistory || []).length && !(u.sharedClasses || []).length && u.classId !== x);
    expect(archived).toBeTruthy();
    const y = archived.classId;
    const m = H.copySorted(prep.memory);
    for (const [classId, id] of [[x, moved.userId], [y, archived.userId]]) {
      const e = readJson(m, MI.classEntryName(classId));
      expect(e.memberIds).toContain(id);
      m.setJson(MI.classEntryName(classId), { ...e, memberIds: e.memberIds.filter(v => v !== id) });   // an index fault, still «settled»
    }
    const diff = async (read, classId) => {
      const c = H.copySorted(m);
      const off = await H.runRead(read, H.copySorted(m), ctxOf(prep, classId), undefined);
      expect(await H.runRead(read, c, ctxOf(prep, classId), "shadow")).toEqual(off);               // the shadow serves the full read
      return Object.values(R.instanceCounters(c.container).reads).reduce((n, r) => n + r.shadow.trusted.different, 0);
    };
    expect(await diff("gradebook", x)).toBe(1);                                                       // membership + movedOut
    expect(await diff("itemAnalysis", x)).toBe(0);                                                    // membership only
    expect(await diff("rosterArchived", y)).toBe(1);                                                  // rosterWithArchived
    expect(await diff("roster", y)).toBe(0);                                                          // membership only
  }, 120000);

  it("the signal loses nothing: a count recorded while a flush is in flight reaches the stored signal with the next flush", async () => {
    const prep = await preparedWorld({ users: 500, seed: 89, steps: 20 });
    const [bad, good] = pickClasses(prep, 2);
    const m = H.copySorted(prep.memory);
    // the entry of `bad` lacks a member (an index fault, still «settled»): each shadow read of it is a violation (an immediate flush)
    const e = readJson(m, MI.classEntryName(bad));
    const victim = e.memberIds.find(id => studentsOf(m).some(u => u.userId === id && !u.archived && u.classId === bad));
    m.setJson(MI.classEntryName(bad), { ...e, memberIds: e.memberIds.filter(id => id !== victim) });
    // the signal's next upload waits until a trusted-EQUAL read (no flush of its own: within the minute) has been counted
    let gate = null, release = null;
    const c = m.container;
    const gated = { ...c, getBlockBlobClient: n => {
      const b = c.getBlockBlobClient(n);
      return n === R.SIGNAL_NAME && gate ? { upload: async (...a) => { const g = gate; gate = null; await g; return b.upload(...a); } } : b;
    } };
    await H.runRead("roster", gated, ctxOf(prep, good), "shadow");                                   // 1st flush: the signal exists
    gate = new Promise(r => { release = r; });
    const inFlight = H.runRead("roster", gated, ctxOf(prep, bad), "shadow");                         // a violation: its flush waits
    for (let i = 0; i < 50 && gate; i++) await new Promise(r => setImmediate(r));
    expect(gate).toBe(null);                                                                          // the upload is in flight
    await H.runRead("roster", gated, ctxOf(prep, good), "shadow");                                   // counted while it is in flight
    release();
    await inFlight;
    clock.advance(R.FLUSH_INTERVAL_MS);                                                              // (the same class forces once a minute)
    await H.runRead("roster", gated, ctxOf(prep, bad), "shadow");                                    // a second violation: flushes again
    const stored = readJson(m, R.SIGNAL_NAME).reads["manage-students.roster.members"].shadow.trusted;
    expect(stored).toEqual({ equal: 2, different: 2, raced: 0 });
    expect(readJson(m, R.SIGNAL_NAME).recent.length).toBe(2);
  }, 120000);

  /** A copy of the world whose class entry LACKS `victims` (an index fault, still «settled»), and a container that runs `during()` once,
   *  when the shadow first reads that entry (after the full read, before the index documents and the race re-check). */
  function faultWithWrite(prep, classId, victims, during) {
    const m = H.copySorted(prep.memory);
    const entry = readJson(m, MI.classEntryName(classId));
    m.setJson(MI.classEntryName(classId), { ...entry, memberIds: entry.memberIds.filter(id => !victims.includes(id)) });
    const c = m.container;
    let fired = false;
    const container = { ...c, getBlobClient: n => { if (n === MI.classEntryName(classId) && !fired) { fired = true; during(m); } return c.getBlobClient(n); } };
    return { m, container };
  }
  const rawEdit = (m, userId, change) => { const name = W.userBlob(userId); m.setJson(name, change(readJson(m, name))); };

  it("a race is decided on the fields membership depends on: a missing member whose document changed only in an UNRELATED field is a difference", async () => {
    const prep = await preparedWorld({ users: 500, seed: 91, steps: 20 });
    const [classId] = pickClasses(prep, 1);
    const victim = studentsOf(prep.memory).find(u => u.classId === classId && !u.archived && !(u.sharedClasses || []).length);
    // the student signs in during the shadow: a raw write of a stamp, every reference kept
    const { container } = faultWithWrite(prep, classId, [victim.userId], m => rawEdit(m, victim.userId, u => ({ ...u, lastLoginAt: "2026-03-01T10:00:05.000Z" })));
    const off = await H.runRead("roster", H.copySorted(prep.memory), ctxOf(prep, classId), undefined);
    const shadow = await H.runRead("roster", container, ctxOf(prep, classId), "shadow");
    expect(shadow.body.students.map(s => s.userId)).toContain(victim.userId);                          // the full read is served
    expect(shadow.body.students.length).toBe(off.body.students.length);
    expect(R.instanceCounters(container).reads["manage-students.roster.members"].shadow.trusted).toMatchObject({ different: 1, raced: 0 });
  }, 120000);

  it("a race needs EVERY differing document changed: one changed (in a membership field) and one unchanged is a difference", async () => {
    const prep = await preparedWorld({ users: 500, seed: 93, steps: 20 });
    const [classId] = pickClasses(prep, 1);
    const [a, b] = studentsOf(prep.memory).filter(u => u.classId === classId && !u.archived && !(u.sharedClasses || []).length);
    const other = [...prep.owners.keys()].find(id => id !== classId);
    // during the shadow, A's transfer history gains a line (a membership field); B is not touched
    const { container } = faultWithWrite(prep, classId, [a.userId, b.userId], m => rawEdit(m, a.userId, u => ({ ...u, transferHistory: [...(u.transferHistory || []), { fromClassId: other, toClassId: classId, at: "2026-03-01T10:00:05.000Z" }] })));
    await H.runRead("roster", container, ctxOf(prep, classId), "shadow");
    expect(R.instanceCounters(container).reads["manage-students.roster.members"].shadow.trusted).toMatchObject({ different: 1, raced: 0 });
    // control: when BOTH changed in a membership field, it is a race
    const both = faultWithWrite(prep, classId, [a.userId, b.userId], m => { for (const id of [a.userId, b.userId]) rawEdit(m, id, u => ({ ...u, transferHistory: [...(u.transferHistory || []), { fromClassId: other, toClassId: classId, at: "2026-03-01T10:00:05.000Z" }] })); });
    await H.runRead("roster", both.container, ctxOf(prep, classId), "shadow");
    expect(R.instanceCounters(both.container).reads["manage-students.roster.members"].shadow.trusted).toMatchObject({ different: 0, raced: 1 });
  }, 120000);

  // Follow-up FU1 (independent re-review of H1-4, L-a): ONE CASE PER RACE FIELD. A missing member (or class) whose document changes, during
  // the shadow, in that field ALONE is a race; the same document changed only in an unrelated field is a difference. The table must name
  // exactly the fields of RACE_FIELDS, so a field added there needs its own case here.
  it("each race field alone makes a race, and an unrelated field does not (student: 7 fields, class: 2)", async () => {
    const prep = await preparedWorld({ users: 200, seed: 97, steps: 20 });
    const studs = studentsOf(prep.memory);
    const homeOnly = classId => studs.find(u => u.classId === classId && !u.archived && !(u.sharedClasses || []).length);
    const [classId] = [...prep.owners.keys()].sort().filter(id => MI.isTeacherAccountKey(prep.owners.get(id)) && homeOnly(id));
    const owner = prep.owners.get(classId), victim = homeOnly(classId), other = [...prep.owners.keys()].sort().find(id => id !== classId);
    const otherOwner = prep.world.teacherIds.find(t => t !== owner && MI.isTeacherAccountKey(t));
    const AT2 = "2026-03-01T10:00:05.000Z";
    const STUDENT = {
      userId: u => ({ ...u, userId: u.userId + "x" }),
      role: u => ({ ...u, role: "teacher" }),
      archived: u => ({ ...u, archived: true }),
      classId: u => ({ ...u, classId: other }),
      sharedClasses: u => ({ ...u, sharedClasses: [...(u.sharedClasses || []), { classId: other, addedAt: AT2, addedBy: "owner-synthetic" }] }),
      transferHistory: u => ({ ...u, transferHistory: [...(u.transferHistory || []), { fromClassId: other, toClassId: classId, at: AT2 }] }),
      sharedHistory: u => ({ ...u, sharedHistory: [...(u.sharedHistory || []), { classId: other, action: "removed", at: AT2, by: "owner-synthetic" }] })
    };
    const CLASS = { classId: c => ({ ...c, classId: c.classId + "x" }), ownerId: c => ({ ...c, ownerId: otherOwner }) };
    expect({ userId: Object.keys(STUDENT), classId: Object.keys(CLASS) }).toEqual({ userId: [...R.RACE_FIELDS.userId], classId: [...R.RACE_FIELDS.classId] });
    const unrelatedStudent = u => ({ ...u, displayName: "اسم آخر", lastLoginAt: AT2 }), unrelatedClass = c => ({ ...c, name: "صف معاد تسميته", updatedAt: AT2 });

    const studentVerdict = async change => {
      const { container } = faultWithWrite(prep, classId, [victim.userId], m => rawEdit(m, victim.userId, change));
      await H.runRead("roster", container, ctxOf(prep, classId), "shadow");
      const t = R.instanceCounters(container).reads["manage-students.roster.members"].shadow.trusted;
      return { different: t.different, raced: t.raced };
    };
    const classVerdict = async change => {
      const m = H.copySorted(prep.memory), name = MI.teacherEntryName(owner), entry = readJson(m, name);
      m.setJson(name, { ...entry, classIds: entry.classIds.filter(id => id !== classId) });         // the teacher's entry lacks the class
      const c = m.container;
      let fired = false;
      const container = { ...c, getBlobClient: n => { if (n === name && !fired) { fired = true; m.setJson(W.classBlob(classId), change(readJson(m, W.classBlob(classId)))); } return c.getBlobClient(n); } };
      await H.runRead("roster", container, ctxOf(prep, classId), "shadow");
      expect(fired).toBe(true);
      const t = R.instanceCounters(container).reads["manage-students.roster.classes"].shadow.trusted;
      return { different: t.different, raced: t.raced };
    };
    const got = {}, want = {};
    for (const [field, change] of Object.entries(STUDENT)) {
      got["student." + field] = { alone: await studentVerdict(change), unrelated: await studentVerdict(unrelatedStudent) };
      want["student." + field] = { alone: { different: 0, raced: 1 }, unrelated: { different: 1, raced: 0 } };
    }
    for (const [field, change] of Object.entries(CLASS)) {
      got["class." + field] = { alone: await classVerdict(change), unrelated: await classVerdict(unrelatedClass) };
      want["class." + field] = { alone: { different: 0, raced: 1 }, unrelated: { different: 1, raced: 0 } };
    }
    expect(got).toEqual(want);
  }, 120000);

  it("a persistent fault forces a signal write at most once a minute per class per process — and never loses a count", async () => {
    const prep = await preparedWorld({ users: 500, seed: 95, steps: 20 });
    const [x, y] = pickClasses(prep, 2);
    const m = H.copySorted(prep.memory);
    for (const classId of [x, y]) {
      const e = readJson(m, MI.classEntryName(classId));
      const victim = e.memberIds.find(id => studentsOf(m).some(u => u.userId === id && !u.archived && u.classId === classId));
      m.setJson(MI.classEntryName(classId), { ...e, memberIds: e.memberIds.filter(id => id !== victim) });
    }
    const c = m.container;
    let uploads = 0;
    const counting = { ...c, getBlockBlobClient: n => { const b = c.getBlockBlobClient(n); return n === R.SIGNAL_NAME ? { upload: async (...a) => { uploads++; return b.upload(...a); } } : b; } };
    const different = () => (readJson(m, R.SIGNAL_NAME) || { reads: {} }).reads["manage-students.roster.members"]?.shadow.trusted.different || 0;
    await H.runRead("roster", counting, ctxOf(prep, x), "shadow");                                   // the first violation of X: written
    const first = uploads;
    expect(first).toBeGreaterThan(0);
    expect(different()).toBe(1);
    for (let i = 0; i < 2; i++) await H.runRead("roster", counting, ctxOf(prep, x), "shadow");       // the same class, the same minute
    expect(uploads).toBe(first);                                                                      // no signal write at all
    expect(R.instanceCounters(counting).reads["manage-students.roster.members"].shadow.trusted.different).toBe(3);
    await H.runRead("roster", counting, ctxOf(prep, y), "shadow");                                   // ANOTHER class: its own write
    expect(uploads).toBe(first + 1);
    expect(different()).toBe(4);                                                                       // the counts of X went with it
    expect(readJson(m, R.SIGNAL_NAME).recent.length).toBe(4);
    clock.advance(R.FLUSH_INTERVAL_MS);
    await H.runRead("roster", counting, ctxOf(prep, x), "shadow");                                   // a minute later X is written again
    expect(uploads).toBeGreaterThan(first + 1);
    expect(different()).toBe(5);
  }, 120000);

  it("the shadow has a TIME BUDGET: past it the full read is answered at once, a timeout is counted, and the late work changes nothing", async () => {
    const mem = createMemoryContainer();
    const doc = { role: "student", userId: "u1", classId: "c1" };
    mem.setJson(W.userBlob("u1"), doc);
    let finish = null;
    const late = new Promise(r => { finish = r; setTimeout(r, 2500); });                             // (never longer than 2.5 s)
    const c = mem.container;
    const slow = { ...c, getBlobClient: n => { const b = c.getBlobClient(n); return n === MI.STATE_NAME ? { ...b, download: async () => { await late; throw storageError(500, "InternalError"); } } : b; } };
    const deps = { memberIndex: { enabled: true, now: () => clock.now() }, memberIndexReads: { mode: "shadow", shadowBudgetMs: 50 } };
    const t0 = performance.now();
    const docs = await R.classUserDocs(slow, { read: R.READS.ITEM_ANALYSIS, classIds: ["c1"], populations: ["membership"], fullScan: async () => [doc], deps });
    const elapsed = performance.now() - t0;
    expect(docs).toEqual([doc]);
    expect(elapsed).toBeLessThan(1500);
    const counters = () => R.instanceCounters(slow).reads[R.READS.ITEM_ANALYSIS].shadow;
    expect(counters().timeouts).toBe(1);
    finish();                                                                                         // the abandoned work now fails
    for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
    expect(counters()).toMatchObject({ timeouts: 1, throws: 0, trusted: { equal: 0, different: 0, raced: 0 }, untrusted: { equal: 0, different: 0 } });
    expect(SHADOW_BUDGET_DEFAULT_OK(R.SHADOW_BUDGET_MS)).toBe(true);
  }, 30000);

  it("a RACE is not a violation: a writer that changes a member between the full read and the index read is counted as raced", async () => {
    const prep = await preparedWorld({ users: 500, seed: 83, steps: 20 });
    const [classId] = pickClasses(prep, 1);
    const memory = H.copySorted(prep.memory);
    const member = studentsOf(memory).find(u => u.classId === classId && !u.archived && !(u.sharedClasses || []).length);
    const target = [...prep.owners.keys()].find(id => id !== classId && prep.owners.get(id) === prep.owners.get(classId)) || [...prep.owners.keys()].find(id => id !== classId);
    // the move lands (through the maintained writer) right after the full read listed and read the users
    // (the roster reads the state twice: first for the teacher's classes, then for the class's members — the move lands at the second)
    let stateReads = 0;
    const c = memory.container;
    const racing = { ...c, getBlobClient: n => {
      const b = c.getBlobClient(n);
      if (n === MI.STATE_NAME) return { ...b, download: async () => { if (++stateReads !== 2) return b.download(); await H.withEnv({ MEMBER_INDEX_MAINTENANCE: "on", MEMBER_INDEX_READS: undefined }, () => MI.mutateUser(c, member.userId, u => ({ ...u, classId: target }))); return b.download(); } };
      return b;
    } };
    const before = await H.runRead("roster", H.copySorted(memory), ctxOf(prep, classId), undefined);
    const shadow = await H.runRead("roster", racing, ctxOf(prep, classId), "shadow");
    expect(shadow).toEqual(before);                                                               // the shadow served the full read
    const counters = R.instanceCounters(racing).reads["manage-students.roster.members"].shadow;
    expect(counters.trusted).toMatchObject({ different: 0, raced: 1 });
    expect(readJson(memory, R.SIGNAL_NAME) === null || readJson(memory, R.SIGNAL_NAME).recent.length === 0).toBe(true);
  }, 120000);
});

// Phase H1-3 (docs/enterprise-h1-3-membership-index.md; PF-06, owner decision ق8) — the per-class member index and the per-teacher class
// index (api/src/lib/member-index.js), proven with the H1-2 framework as EQUIVALENCE with the full scan, on 500 and 1000 synthetic users:
//
//   A. the four comparator recommendations of the H1-2 review and re-review rec 3 (each test failed first on the baseline comparator);
//   B. the library: the population, the switch (OFF by default: the plain writer, byte for byte), the entry shape, fail closed;
//   C. scenarios through the scenario runner after EVERY storage step: the build from empty, seeded histories of every writer
//      (sequential and concurrent), a 503 / 412 / lost response on EACH step of each writer, lease faults, a crash in both positions,
//      the writer deadline and the token expiry, the repair and the rebuild among the writers, damaged entries (unparseable, wrong
//      shape, deleted from outside), a late removal, the create-only race, and the wider read populations.
// Each scenario ends EQUIVALENT with the full scan, or is detected as a VIOLATION and repaired to EQUIVALENT. Synthetic data only.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/lib/index-safety/membership-index-comparator.js");
const MI = require("../src/lib/member-index.js");
const storage = require("../src/lib/platform-storage.js");
const W = require("./helpers/index-safety/world.js");
const R = require("./helpers/index-safety/reference-index.js");
const { createH13Adapter, generateH13History } = require("./helpers/index-safety/h13-adapter.js");
const { runScenario, createChecker, plainContainer, createClock } = require("./helpers/index-safety/scenario-runner.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");

// ---------------------------------------------------------------------------------------------------------------------------- helpers
const kindsOf = report => [...new Set(C.INDEX_NAMES.flatMap(n => report.indexes[n].violations.map(v => v.kind)))].sort();

const POP = MI.INDEX_POPULATION;
const startClock = () => createClock();

/** A world with its index built from empty (ungated), and the adapter bound to the scenario's clock. */
async function freshWorld(users = 500, seed = 31) {
  const world = W.buildWorld({ seed, users });
  const memory = W.seedContainer(world);
  const clock = startClock();
  const adapter = createH13Adapter({ clock });
  await adapter.rebuild(plainContainer(memory));
  return { world, memory, clock, adapter };
}
/**
 * A copy of a store with FRESH ETags (never two blobs' histories sharing an ETag), for one scenario of a family. The source's documents
 * are read once per source state (its change counter) and written into each copy as new JSON, exactly as before.
 */
const cloneSources = new WeakMap();
function cloneMemory(memory) {
  let src = cloneSources.get(memory);
  if (!src || src.version !== memory.store.version) {
    src = { version: memory.store.version, docs: [...memory.store].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([name, entry]) => [name, JSON.parse(entry.content.toString("utf8"))]) };
    cloneSources.set(memory, src);
  }
  const copy = createMemoryContainer();
  for (const [name, doc] of src.docs) copy.setJson(name, doc);
  return copy;
}
const check = (memory, adapter, options = POP) => createChecker(memory, adapter, options)();
const compact = r => (r ? { at: r.at, counts: r.report.counts, kinds: kindsOf(r.report), fn: r.report.indexes.classMembers.falseNegatives.slice(0, 2), fnT: r.report.indexes.teacherClasses.falseNegatives.slice(0, 2), truth: r.report.truthIssues.slice(0, 2) } : null);
function expectSafeThroughout(result) {
  expect(compact(result.firstViolation), result.scenario).toBeNull();
  expect(result.summary.maxFalseNegatives, result.scenario).toBe(0);
  expect(result.final.ok, result.scenario).toBe(true);
}
async function repairAndExpectExact(memory, adapter, clock) {
  if (clock) clock.advance(MI.PENDING_TTL_MS + 1);                    // every writer token has expired: nothing left in flight
  await adapter.rebuild(plainContainer(memory));
  const report = check(memory, adapter);
  expect(report.verdict).toBe("EQUIVALENT");
  for (const [name, options] of Object.entries(MI.READ_POPULATIONS)) expect({ read: name, ok: check(memory, adapter, options).ok }).toEqual({ read: name, ok: true });
  return report;
}
const studentsOf = memory => memory.names(W.USER_PREFIX).map(n => memory.getJson(n)).filter(d => d && d.role === "student").sort((a, b) => (a.userId < b.userId ? -1 : 1));
function pickMember(memory, { shared = false, exclude = [] } = {}) {
  return studentsOf(memory).find(u => !u.archived && !exclude.includes(u.userId) && (shared ? (u.sharedClasses || []).length > 0 : !(u.sharedClasses || []).length));
}
const otherClass = (world, classId, n = 0) => world.classes.map(c => c.classId).filter(c => c !== classId && !c.startsWith("LEGACY")).sort()[n];

// ======================================================================================== A. the index's scan (comparator rec 3, half 2)
describe("H1-3 A — the index's own listing proves itself complete (the comparator tests are in membership-comparator-recs-h13)", () => {
  it("rec 3: the index's own scan follows every continuation token, and a failing page stops it (never a smaller school)", async () => {
    const memory = createMemoryContainer();
    for (let i = 0; i < 12; i++) memory.setJson(W.userBlob("p" + String(i).padStart(2, "0")), { role: "student", userId: "p" + String(i).padStart(2, "0"), classId: "c1" });
    const pages = [];
    const paged = { ...memory.container, listBlobsFlat: o => { const l = memory.container.listBlobsFlat(o); return { ...l, byPage: p => { pages.push(p && p.continuationToken ? "next" : "first"); return l.byPage({ ...p, maxPageSize: 5 }); } }; } };
    const listed = await MI.listAllNames(paged, W.USER_PREFIX);
    expect(listed).toMatchObject({ complete: true });
    expect(listed.names.length).toBe(12);
    expect(pages).toEqual(["first", "next", "next"]);                                // three pages: every token followed
    let n = 0;
    const failing = { ...memory.container, listBlobsFlat: o => { const l = memory.container.listBlobsFlat(o); return { ...l, byPage: p => { if (++n === 2) throw Object.assign(new Error("ServerBusy"), { statusCode: 503 }); return l.byPage({ ...p, maxPageSize: 5 }); } }; } };
    await expect(MI.listAllNames(failing, W.USER_PREFIX)).rejects.toThrow("ServerBusy");
  });

  it("a reference that is not a canonical string (null, a number, padded, undefined) is never a class of the population", () => {
    expect(MI.classReferences({ role: "student", classId: "c1", transferHistory: [{ fromClassId: null }, { fromClassId: 7 }, { fromClassId: " c2" }], sharedHistory: [{ classId: undefined }] })).toEqual(["c1"]);
  });
});

// ===================================================================================================================== B. the library
describe("H1-3 B — the library: population, switch, entry shape, fail closed", () => {
  it("the population: home (archived too), shared, transferHistory.fromClassId and sharedHistory; a teacher document references nothing", () => {
    const user = { role: "student", userId: "u1", classId: "c1", archived: true, sharedClasses: [{ classId: "c2" }, { classId: "c1" }, { classId: "bad id" }], transferHistory: [{ fromClassId: "c0", toClassId: "c1" }], sharedHistory: [{ classId: "c3", action: "added" }, { classId: "c3", action: "removed" }] };
    expect(MI.classReferences(user)).toEqual(["c0", "c1", "c2", "c3"]);
    expect(MI.classReferences({ role: "teacher", userId: "t", classId: "c1" })).toEqual([]);
    expect(MI.classReferences(null)).toEqual([]);
    expect(MI.ownerKeyOf({ classId: "c1" })).toBe(MI.UNOWNED_KEY);
    expect(MI.ownerKeyOf({ classId: "c1", ownerId: "t_00000000000000aa" })).toBe("t_00000000000000aa");
    expect(MI.ownerKeyOf({ classId: "c1", ownerId: " spaced" })).toBe(null);
    // each read population is a subset of the index population, on this document
    for (const [name, p] of Object.entries(MI.READ_POPULATIONS)) for (const c of ["c0", "c1", "c2", "c3", "c9"]) if (p.memberPredicate(user, c)) expect({ name, c, inIndex: MI.classReferences(user).includes(c) }).toEqual({ name, c, inIndex: true });
  });

  it("the switch is OFF unless the server setting is exactly \"on\"", () => {
    expect(MI.isMaintenanceEnabled({}, {})).toBe(false);
    for (const v of ["", "1", "true", "ON", "On", " on", "yes"]) expect(MI.isMaintenanceEnabled({}, { MEMBER_INDEX_MAINTENANCE: v })).toBe(false);
    expect(MI.isMaintenanceEnabled({}, { MEMBER_INDEX_MAINTENANCE: "on" })).toBe(true);
    expect(MI.isMaintenanceEnabled({}, process.env)).toBe(false);                     // the test run, like production, has no setting
  });

  it("OFF: each maintained writer is exactly the caller's own call — same function, same arguments, nothing else touched", async () => {
    const memory = createMemoryContainer({ [W.userBlob("u1")]: { role: "student", userId: "u1", classId: "c1" } });
    const calls = [];
    const mutate = async (c, name, fn) => { calls.push(["mutate", name]); return fn(null); };
    const fn = () => ({ role: "student", userId: "u1", classId: "c2" });
    expect(await MI.mutateUser(memory.container, "u1", fn, { mutate })).toEqual(fn());
    expect(await MI.createUser(memory.container, "u2", fn(), async () => { calls.push(["create"]); return "etag"; })).toBe("etag");
    expect(await MI.deleteUser(memory.container, "u1", async () => { calls.push(["delete"]); return { succeeded: true }; })).toEqual({ succeeded: true });
    expect(await MI.mutateClass(memory.container, "c1", c => c, { mutate })).toBe(null);
    expect(await MI.createClass(memory.container, "c9", { classId: "c9" }, async () => { calls.push(["createClass"]); })).toBe(undefined);
    expect(await MI.deleteClass(memory.container, "c9", async () => { calls.push(["deleteClass"]); })).toBe(undefined);
    expect(await MI.writeClassConditional(memory.container, "c9", null, { classId: "c9" }, async () => { calls.push(["writeClass"]); return "e"; })).toBe("e");
    expect(calls).toEqual([["mutate", W.userBlob("u1")], ["create"], ["delete"], ["mutate", W.classBlob("c1")], ["createClass"], ["deleteClass"], ["writeClass"]]);
    expect(memory.names(MI.MEMBER_INDEX_PREFIX)).toEqual([]);
  });

  it("ON: a writer adds before it commits, clears its token and verified-removes after; the entry has the declared shape", async () => {
    const memory = createMemoryContainer({ [W.userBlob("u1")]: { role: "student", userId: "u1", classId: "c1" } });
    const clock = startClock(), adapter = createH13Adapter({ clock });
    await adapter.rebuild(memory.container);
    expect(memory.getJson(MI.classEntryName("c1"))).toEqual({ schemaVersion: 1, kind: "class-members", classId: "c1", population: "class-references-v1", memberIds: ["u1"], pending: [] });
    await adapter.apply(memory.container, { type: "move", userId: "u1", to: "c2" });
    expect(memory.getJson(MI.classEntryName("c2"))).toMatchObject({ memberIds: ["u1"], pending: [] });
    expect(memory.getJson(MI.classEntryName("c1"))).toMatchObject({ memberIds: [], pending: [] });
    await adapter.apply(memory.container, { type: "transfer", userId: "u1", to: "c3" });
    expect(memory.getJson(MI.classEntryName("c2"))).toMatchObject({ memberIds: ["u1"] });   // c2 is in its transferHistory now
    expect(memory.getJson(MI.classEntryName("c3"))).toMatchObject({ memberIds: ["u1"] });
    expect(check(memory, adapter).verdict).toBe("EQUIVALENT");
  });

  it("ON: a mutator that changes the document IN PLACE (as manage-students' move does) still adds the new class before the commit", async () => {
    let entryAtCommit = null;
    const memory = createMemoryContainer({ [W.userBlob("u1")]: { role: "student", userId: "u1", classId: "c1" } }, {
      beforeConditionalUpload(name, api) { if (name === W.userBlob("u1")) entryAtCommit = api.getJson(MI.classEntryName("c2")); }
    });
    const adapter = createH13Adapter({ clock: startClock() });
    await adapter.rebuild(memory.container);
    const inPlace = current => { current.classId = "c2"; return current; };
    await MI.mutateUser(memory.container, "u1", inPlace, { deps: adapter.deps });
    expect(entryAtCommit).toMatchObject({ memberIds: ["u1"] });                     // added before the function's result was committed
    expect(memory.getJson(MI.classEntryName("c2")).memberIds).toEqual(["u1"]);
    expect(memory.getJson(MI.classEntryName("c1")).memberIds).toEqual([]);
    expect(check(memory, adapter).verdict).toBe("EQUIVALENT");
  });

  it("ON: an entry that cannot be read, or has the wrong shape, is never taken as empty — the writer fails and writes nothing", async () => {
    for (const bad of ["{\"schemaVersion\":1,\"memberIds\":[", JSON.stringify({ schemaVersion: 1, kind: "class-members", classId: "c2", population: "class-references-v1", memberIds: "u9" }), JSON.stringify({ schemaVersion: 2, kind: "class-members", classId: "c2", population: "class-references-v1", memberIds: [] })]) {
      const memory = createMemoryContainer({ [W.userBlob("u1")]: { role: "student", userId: "u1", classId: "c1" } });
      memory.store.set(MI.classEntryName("c2"), { content: Buffer.from(bad, "utf8"), etag: "x-1", contentType: "" });
      const adapter = createH13Adapter({ clock: startClock() });
      await expect(adapter.apply(memory.container, { type: "move", userId: "u1", to: "c2" })).rejects.toThrow();
      expect(memory.getJson(W.userBlob("u1")).classId).toBe("c1");
      expect(memory.store.get(MI.classEntryName("c2")).content.toString("utf8")).toBe(bad);
    }
  });

  it("the VERIFIED REMOVE fails closed: a live token, a token stamped in the future, an unreadable document or a storage error keeps the id", async () => {
    const clock = startClock(), adapter = createH13Adapter({ clock });
    const seed = { [W.userBlob("u1")]: { role: "student", userId: "u1", classId: "c2" } };
    const entry = pending => ({ schemaVersion: 1, kind: "class-members", classId: "c1", population: "class-references-v1", memberIds: ["u1"], pending });
    const run = async (pending, container = null) => {
      const memory = createMemoryContainer({ ...seed, [MI.classEntryName("c1")]: entry(pending) });
      return { r: await MI.verifiedRemove(container ? container(memory) : memory.container, MI.SPECS.user, "c1", "u1", adapter.deps), memory };
    };
    expect((await run([{ id: "u1", token: "tok-a", at: clock.now() - 1000 }])).r).toBe("deferred");
    expect((await run([{ id: "u1", token: "tok-a", at: clock.now() + 10 * MI.PENDING_TTL_MS }])).r).toBe("deferred");   // a skewed clock
    expect((await run([{ id: "u1", token: "tok-a", at: clock.now() - MI.PENDING_TTL_MS }])).r).toBe("removed");          // expired
    const failingRead = memory => ({ ...memory.container, getBlobClient: name => { const c = memory.container.getBlobClient(name); return name === W.userBlob("u1") ? { ...c, download: async () => { throw Object.assign(new Error("ServerBusy"), { statusCode: 503 }); } } : c; } });
    const failed = await run([], failingRead);
    expect(failed.r).toBe("deferred");
    expect(failed.memory.getJson(MI.classEntryName("c1")).memberIds).toEqual(["u1"]);
    const corrupt = memory => { memory.store.set(W.userBlob("u1"), { ...memory.store.get(W.userBlob("u1")), content: Buffer.from("{", "utf8") }); return memory.container; };
    expect((await run([], corrupt)).r).toBe("deferred");
    expect((await run([])).r).toBe("removed");
  });

  it("the repair is a DRY RUN by default (writes nothing), and refuses to apply while maintenance is off", async () => {
    const { memory } = await freshWorld(500, 5);
    const empty = cloneMemory(memory);
    for (const name of empty.names(MI.MEMBER_INDEX_PREFIX)) empty.store.delete(name);
    const before = [...empty.store.keys()].sort();
    const dry = await MI.repairMemberIndex(empty.container, { deps: { memberIndex: { enabled: true } } });
    expect(dry.mode).toBe("dryRun");
    expect(dry.indexes.classMembers.missingIds).toBeGreaterThan(500);
    expect([...empty.store.keys()].sort()).toEqual(before);
    await expect(MI.repairMemberIndex(empty.container, { apply: true })).rejects.toMatchObject({ code: "MAINTENANCE_OFF" });
    expect([...empty.store.keys()].sort()).toEqual(before);
  });
});

// ===================================================================================================================== C. scenarios
describe("H1-3 C — equivalence with the full scan after every storage step (500 and 1000 synthetic users)", () => {
  it("the REBUILD from empty is EQUIVALENT on 500 and 1000 users, for the index population and every read population", async () => {
    for (const users of [500, 1000]) {
      const { memory, adapter } = await freshWorld(users, 41);
      const report = check(memory, adapter);
      expect(report.verdict).toBe("EQUIVALENT");
      expect(report.counts.truthIssues).toBe(0);
      for (const [name, options] of Object.entries(MI.READ_POPULATIONS)) expect({ users, name, ok: check(memory, adapter, options).ok }).toEqual({ users, name, ok: true });
      const verified = await MI.verifyMemberIndex(memory.container);
      expect(verified.ok).toBe(true);
      expect(verified.index.verdict).toBe("EQUIVALENT");
    }
  });

  it("500 users, a seeded history of EVERY writer, sequential: no false negative after any step; EQUIVALENT after the repair", async () => {
    const { world, memory, clock, adapter } = await freshWorld(500, 43);
    const ops = generateH13History(world, { seed: 43, steps: 170 });
    const archived = ops.find(o => o.type === "archive");
    ops.push({ id: "op9999", type: "unarchive", userId: archived.userId });         // a restore (the seeded history rarely draws one)
    const types = new Set(ops.map(o => o.type));
    for (const t of ["create", "move", "transfer", "withdraw", "archive", "unarchive", "delete", "readd", "shareIn", "unshare", "createClass", "transferClass", "bulkImport", "bulkMove"]) expect({ t, present: types.has(t) }).toEqual({ t, present: true });
    const result = await runScenario({ name: "h13-history-500", memory, adapter, ops, truthOptions: POP, clock });
    expectSafeThroughout(result);
    await repairAndExpectExact(memory, adapter, clock);
  });

  it("1000 users, a seeded history with FOUR writers at a time (seeded interleaving): no false negative after any step", async () => {
    const { world, memory, clock, adapter } = await freshWorld(1000, 47);
    const ops = generateH13History(world, { seed: 47, steps: 110 });
    const result = await runScenario({ name: "h13-history-1000", memory, adapter, ops, truthOptions: POP, clock, schedule: { kind: "seeded", seed: 47, concurrency: 4 } });
    expectSafeThroughout(result);
    await repairAndExpectExact(memory, adapter, clock);
  });

  it("class writers (create, rename, archive, transfer, no owner, delete) keep the teacher index safe and end EQUIVALENT", async () => {
    const { world, memory, clock, adapter } = await freshWorld(500, 53);
    const [a, b] = world.classes.filter(c => c.ownerId).map(c => c.classId).sort();
    const t2 = world.teacherIds.slice().sort()[1];
    const ops = [
      { id: "op1", type: "createClass", classId: "cls-new-one", ownerId: world.teacherIds[0], n: 1 },
      { id: "op2", type: "createClass", classId: "cls-new-two", ownerId: null, n: 2 },
      { id: "op3", type: "renameClass", classId: a, n: 3 },
      { id: "op4", type: "archiveClass", classId: a },
      { id: "op5", type: "transferClass", classId: b, to: t2 },
      { id: "op6", type: "transferClass", classId: "cls-new-two", to: t2 },
      { id: "op7", type: "unownClass", classId: a },
      { id: "op8", type: "deleteClass", classId: "cls-new-one" }
    ];
    const result = await runScenario({ name: "class-writers", memory, adapter, ops, truthOptions: POP, clock });
    expectSafeThroughout(result);
    expect(Object.values(result.outcomes).every(o => o.outcome === "applied")).toBe(true);
    expect(check(memory, adapter).verdict).toBe("EQUIVALENT");
    expect(memory.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toContain(a);
    expect(memory.getJson(MI.teacherEntryName(t2)).classIds).toEqual(expect.arrayContaining([b, "cls-new-two"]));
  });

  // A 503 (fail), a 412 (etagConflict; 409 on a create-only write), a lost response and a crash on EACH storage step of each writer.
  it("a 503, a 412/409, a lost response and a crash on EACH step of each writer: never a false negative; EQUIVALENT after the repair", async () => {
    const { world, memory } = await freshWorld(500, 59);
    const sharedOne = pickMember(memory, { shared: true });
    const plain = pickMember(memory, { exclude: [sharedOne.userId] });
    const target = otherClass(world, plain.classId);
    const t2 = world.teacherIds.slice().sort()[1];
    const ownedClass = world.classes.filter(c => c.ownerId && c.ownerId !== t2).map(c => c.classId).sort()[0];
    const writers = [
      { id: "op1", type: "move", userId: plain.userId, to: target },
      { id: "op1", type: "transfer", userId: sharedOne.userId, to: otherClass(world, sharedOne.classId, 1) },
      { id: "op1", type: "shareIn", userId: plain.userId, classId: target },
      { id: "op1", type: "unshare", userId: sharedOne.userId, classId: sharedOne.sharedClasses[0].classId },
      { id: "op1", type: "delete", userId: sharedOne.userId },
      { id: "op1", type: "create", userId: "u-new-0000-4000-8000-000000000001", classId: target, n: 9001 },
      { id: "op1", type: "createClass", classId: "cls-fault-new", ownerId: t2, n: 9002 },
      { id: "op1", type: "transferClass", classId: ownedClass, to: t2 }
    ];
    let runs = 0;
    for (const op of writers) {
      const clean = cloneMemory(memory), cleanAdapter = createH13Adapter({ clock: startClock() });
      const dry = await runScenario({ name: "count-" + op.type, memory: clean, adapter: cleanAdapter, ops: [op], truthOptions: POP });
      const steps = dry.steps.filter(s => s.op === "op1").length;
      expect({ op: op.type, applied: dry.outcomes.op1.outcome }).toEqual({ op: op.type, applied: "applied" });
      expect(steps, op.type).toBeGreaterThanOrEqual(2);
      for (let k = 1; k <= steps; k++) {
        for (const type of ["fail", "etagConflict", "lostResponse", "crash"]) {
          const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
          const result = await runScenario({ name: op.type + "-" + type + "-at-" + k, memory: m, adapter, ops: [op], truthOptions: POP, clock, faults: [{ type, nth: k }] });
          expectSafeThroughout(result);
          await repairAndExpectExact(m, adapter, clock);
          runs++;
        }
      }
    }
    expect(runs).toBeGreaterThanOrEqual(200);
  }, 240000);

  it("two writers of the SAME student race with no lock (move there and back, transfer and share): the ETag and the tokens keep it safe", async () => {
    const { world, memory, clock, adapter } = await freshWorld(500, 61);
    const u = pickMember(memory), a = u.classId, b = otherClass(world, a), c = otherClass(world, a, 1);
    for (const phases of [
      [{ op: "op1", until: { kind: "write", name: W.userBlob(u.userId) } }, { op: "op2", until: { kind: "write", name: W.userBlob(u.userId) } }, { op: "op1" }],
      [{ op: "op1", until: { kind: "write", name: MI.classEntryName(b) } }, { op: "op2" }, { op: "op1" }],
      [{ op: "op2", until: { kind: "write", name: W.userBlob(u.userId) } }, { op: "op1" }]
    ]) {
      const m = cloneMemory(memory), ad = createH13Adapter({ clock });
      const ops = [{ id: "op1", type: "move", userId: u.userId, to: b }, { id: "op2", type: "move", userId: u.userId, to: a }, { id: "op3", type: "shareIn", userId: u.userId, classId: c }, { id: "op4", type: "transfer", userId: u.userId, to: c }];
      const result = await runScenario({ name: "same-student-race", memory: m, adapter: ad, ops, truthOptions: POP, clock, schedule: { kind: "phases", phases } });
      expectSafeThroughout(result);
      await repairAndExpectExact(m, ad, clock);
    }
    void adapter;
  });

  it("lease faults: REFUSED and EXPIRED leases break the H1-2 reference index (§13 item 2); H1-3 holds no lease, so the same race stays safe", async () => {
    const world = W.buildWorld({ seed: 67, users: 500 });
    const ref = W.seedContainer(world);
    await R.referenceIndex.rebuild(plainContainer(ref));
    const u = studentsOf(ref).find(s => !s.archived && !(s.sharedClasses || []).length);
    const a = u.classId, b = otherClass(world, a);
    const ops = [{ id: "op1", type: "move", userId: u.userId, to: b }, { id: "op2", type: "move", userId: u.userId, to: a }];
    const phases = [{ op: "op1", until: { kind: "write", name: W.userBlob(u.userId) } }, { op: "op2", until: { kind: "write", name: W.userBlob(u.userId) } }, { op: "op1" }];
    const expired = await runScenario({ name: "ref-lease-expired", memory: cloneMemory(ref), adapter: R.referenceIndex, ops, schedule: { kind: "phases", phases }, faults: [{ type: "leaseExpired", kind: "lock", op: "op2" }] });
    expect(expired.firstViolation).not.toBeNull();                                    // the stale removal deleted a re-added member
    expect(expired.firstViolation.report.counts.falseNegatives).toBe(1);
    const refused = await runScenario({ name: "ref-lease-refused", memory: cloneMemory(ref), adapter: R.referenceIndex, ops, faults: [{ type: "leaseRefused", kind: "lock", op: "op2" }] });
    expect(refused.outcomes.op2).toMatchObject({ outcome: "failed", error: "LeaseAlreadyPresent" });
    // H1-3 on the same world, the same operations and the same interleaving (the lock faults have nothing to hit)
    const memory = W.seedContainer(world), clock = startClock(), adapter = createH13Adapter({ clock });
    await adapter.rebuild(plainContainer(memory));
    const h13 = await runScenario({ name: "h13-same-race", memory, adapter, ops, truthOptions: POP, clock, schedule: { kind: "phases", phases }, faults: [{ type: "leaseExpired", kind: "lock" }, { type: "leaseRefused", kind: "lock" }] });
    expectSafeThroughout(h13);
    expect(h13.injected).toEqual([]);
    await repairAndExpectExact(memory, adapter, clock);
  });

  it("a CRASH after the add and before the commit, and after the commit and before the removal: safe; the repair after the token TTL ends EQUIVALENT", async () => {
    const { world, memory } = await freshWorld(500, 71);
    const u = pickMember(memory), to = otherClass(world, u.classId);
    for (const [type, at] of [["crash", { kind: "write", prefix: W.USER_PREFIX }], ["crashAfter", { kind: "write", prefix: W.USER_PREFIX }], ["crashAfter", { kind: "write", prefix: MI.CLASS_ENTRY_PREFIX }]]) {
      const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
      const result = await runScenario({ name: "crash-" + type, memory: m, adapter, ops: [{ id: "op1", type: "move", userId: u.userId, to }], truthOptions: POP, clock, faults: [{ type, ...at }] });
      expect(result.outcomes.op1.outcome).toBe("crashed");
      expectSafeThroughout(result);
      // before the TTL the crashed writer's token still protects its id: a repair now keeps it (an extra pointer at worst)
      await adapter.rebuild(plainContainer(m));
      expect(check(m, adapter).ok).toBe(true);
      await repairAndExpectExact(m, adapter, clock);
    }
  });

  it("the WRITER DEADLINE: a writer that stalls after its add never commits; the TOKEN TTL: a remover waits for a live token, not for an expired one", async () => {
    const { world, memory } = await freshWorld(500, 73);
    const u = pickMember(memory), to = otherClass(world, u.classId);
    const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
    const stalled = await runScenario({ name: "deadline", memory: m, adapter, ops: [{ id: "op1", type: "move", userId: u.userId, to }], truthOptions: POP, clock, faults: [{ type: "slow:" + (MI.WRITER_DEADLINE_MS + 1), kind: "write", prefix: MI.CLASS_ENTRY_PREFIX + to }] });
    expect(stalled.outcomes.op1).toMatchObject({ outcome: "failed", error: "INDEX_WRITER_DEADLINE" });
    expectSafeThroughout(stalled);
    expect(m.getJson(W.userBlob(u.userId)).classId).toBe(u.classId);               // nothing written
    // a live token (a writer between its add and its commit) defers a removal; once expired, the removal goes through
    const entry = m.getJson(MI.classEntryName(to));
    m.setJson(MI.classEntryName(to), { ...entry, memberIds: [...new Set([...entry.memberIds, u.userId])].sort(), pending: [{ id: u.userId, token: "tok-live", at: clock.now() }] });
    expect(await MI.verifiedRemove(m.container, MI.SPECS.user, to, u.userId, adapter.deps)).toBe("deferred");
    clock.advance(MI.PENDING_TTL_MS);
    expect(await MI.verifiedRemove(m.container, MI.SPECS.user, to, u.userId, adapter.deps)).toBe("removed");
    expect(check(m, adapter).verdict).toBe("EQUIVALENT");
  });

  it("the REPAIR and the REBUILD FROM EMPTY run AMONG the writers (1000 users, seeded interleaving): no false negative after any step", async () => {
    for (const fromEmpty of [false, true]) {
      const { world, memory, clock, adapter } = await freshWorld(1000, 79);
      if (fromEmpty) for (const name of memory.names(MI.MEMBER_INDEX_PREFIX)) memory.store.delete(name);
      const history = generateH13History(world, { seed: 79, steps: 60 });
      const ops = [];
      history.forEach((op, i) => { ops.push(op); if (i % 15 === 3) ops.push({ id: op.id + "rep", type: "repair" }); });
      if (fromEmpty) ops.unshift({ id: "op0000rep", type: "repair" });
      const result = await runScenario({ name: "repair-among-writers-" + (fromEmpty ? "empty" : "built"), memory, adapter, ops, truthOptions: POP, clock, schedule: { kind: "seeded", seed: 79, concurrency: 4 } });
      if (fromEmpty) {
        // an EMPTY index is a detected VIOLATION until the rebuild has added every member; it is never mistaken for a correct one
        expect(result.steps[0].ok).toBe(false);
        expect(result.final.ok).toBe(true);
      } else expectSafeThroughout(result);
      expect(Object.entries(result.outcomes).filter(([id, o]) => id.endsWith("rep") && o.outcome !== "applied")).toEqual([]);
      await repairAndExpectExact(memory, adapter, clock);
    }
  }, 120000);

  it("a repair forced into the gap of a writer (between its add and its commit, and between its commit and its removal) never drops the member", async () => {
    const { world, memory } = await freshWorld(500, 83);
    const u = pickMember(memory), to = otherClass(world, u.classId);
    for (const until of [{ kind: "write", name: MI.classEntryName(to) }, { kind: "write", name: W.userBlob(u.userId) }]) {
      const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
      const ops = [{ id: "op1", type: "move", userId: u.userId, to }, { id: "op2", type: "repair" }];
      const result = await runScenario({ name: "repair-in-gap", memory: m, adapter, ops, truthOptions: POP, clock, schedule: { kind: "phases", phases: [{ op: "op1", until }, { op: "op2" }, { op: "op1" }] } });
      expectSafeThroughout(result);
      expect(result.outcomes.op2.outcome).toBe("applied");
      await repairAndExpectExact(m, adapter, clock);
    }
  });

  it("a repair that ADDS missing ids to an entry while a writer's fresh add sits in it (add done, commit pending) keeps that add (a union)", async () => {
    const { world, memory } = await freshWorld(500, 87);
    const u = pickMember(memory), to = otherClass(world, u.classId);
    const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
    const entry = m.getJson(MI.classEntryName(to));
    expect(entry.memberIds.length).toBeGreaterThan(1);
    m.setJson(MI.classEntryName(to), { ...entry, memberIds: entry.memberIds.slice(1) });   // a member missing: the repair must add it
    const ops = [{ id: "op1", type: "move", userId: u.userId, to }, { id: "op2", type: "repair" }];
    const phases = [{ op: "op1", until: { kind: "write", name: MI.classEntryName(to) } }, { op: "op2" }, { op: "op1" }];
    const result = await runScenario({ name: "repair-adds-beside-a-writer", memory: m, adapter, ops, truthOptions: POP, clock, schedule: { kind: "phases", phases } });
    expect(result.outcomes.op2.report.classMembers.added).toBe(1);
    expect(result.outcomes.op1.outcome).toBe("applied");
    // the damaged entry is a detected violation until the repair; after it, never a false negative (the writer's add survived)
    const afterRepair = result.steps.findIndex(st => st.op === "op1" && st.kind === "write" && st.name === W.userBlob(u.userId));
    expect(afterRepair).toBeGreaterThan(-1);
    expect(result.steps.slice(afterRepair).every(st => st.falseNegatives === 0)).toBe(true);
    expect(m.getJson(MI.classEntryName(to)).memberIds).toContain(u.userId);
    await repairAndExpectExact(m, adapter, clock);
  });

  it("SETTLED (L4): a repair that added ids owes a re-check; only a complete repair whose scan began after its time, adding nothing, settles", async () => {
    let t = 1_800_000_000_000;
    const deps = { memberIndex: { enabled: true, now: () => t } };
    const mem = createMemoryContainer();
    mem.setJson("platform/classes/c1.json", { classId: "c1", ownerId: "t_a" });
    mem.setJson("platform/users/u1.json", { userId: "u1", role: "student", classId: "c1" });
    const first = await MI.repairMemberIndex(mem.container, { apply: true, deps });   // the build from empty: adds every id
    expect(first.recheckAfterMs).toBe(MI.QUARANTINE_MS);
    const last = async () => (await MI.readState(mem.container)).state.lastRepair;
    expect(await last()).toMatchObject({ complete: true, settled: false, recheckNotBefore: t + MI.QUARANTINE_MS });
    t += 1000;
    await MI.repairMemberIndex(mem.container, { apply: true, deps });                // too soon: adds nothing, but the re-check stays owed
    expect(await last()).toMatchObject({ complete: true, recheckAfterMs: 0, settled: false, recheckNotBefore: t - 1000 + MI.QUARANTINE_MS });
    t += MI.QUARANTINE_MS;
    await MI.repairMemberIndex(mem.container, { apply: true, deps });                // after the time, adds nothing: settled
    expect(await last()).toMatchObject({ complete: true, recheckAfterMs: 0, settled: true, recheckNotBefore: 0 });
    mem.setJson(MI.classEntryName("c1"), MI.entryDoc(MI.SPECS.user, "c1", [], []));   // an id lost from outside: the next repair adds it
    t += 1000;
    await MI.repairMemberIndex(mem.container, { apply: true, deps });
    expect(await last()).toMatchObject({ settled: false, recheckNotBefore: t + MI.QUARANTINE_MS });
  });

  it("a repair whose listing fails (503) part-way writes nothing and deletes nothing", async () => {
    const { memory, clock, adapter } = await freshWorld(500, 89);
    const m = cloneMemory(memory);
    const entry = MI.classEntryName(studentsOf(m)[0].classId);
    m.setJson(entry, { ...m.getJson(entry), memberIds: [] });                       // a damaged index the repair would fix
    const before = new Map([...m.store].map(([n, e]) => [n, e.etag]));
    const result = await runScenario({ name: "repair-listing-503", memory: m, adapter, ops: [{ id: "op1", type: "repair" }], truthOptions: POP, clock, faults: [{ type: "fail", kind: "list", nth: 1 }] });
    expect(result.outcomes.op1).toMatchObject({ outcome: "failed", error: "ServerBusy" });
    expect(new Map([...m.store].map(([n, e]) => [n, e.etag]))).toEqual(before);
  });

  it("a repair whose READ of one user document fails (503) stops with nothing written (never an index of a smaller school)", async () => {
    const { memory, clock, adapter } = await freshWorld(500, 91);
    const m = cloneMemory(memory);
    for (const name of m.names(MI.CLASS_ENTRY_PREFIX)) m.store.delete(name);           // a rebuild from empty
    const before = [...m.store.keys()].sort();
    const result = await runScenario({ name: "repair-read-503", memory: m, adapter, ops: [{ id: "op1", type: "repair" }], truthOptions: POP, clock, faults: [{ type: "fail", kind: "read", prefix: W.USER_PREFIX, nth: 7 }] });
    expect(result.outcomes.op1).toMatchObject({ outcome: "failed", error: "ServerBusy" });
    expect([...m.store.keys()].sort()).toEqual(before);
  });

  it("DAMAGED entries — unparseable, wrong shape, deleted from outside — are detected; writers fail closed; the repair heals them", async () => {
    const { world, memory } = await freshWorld(500, 97);
    const u = pickMember(memory), home = u.classId, to = otherClass(world, home);
    const name = MI.classEntryName(home);
    for (const damage of [{ type: "corrupt", name }, { type: "externalWrite", name, value: { schemaVersion: 1, kind: "teacher-classes", teacherId: home, classIds: [] } }, { type: "externalDelete", name }]) {
      const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
      const ops = [{ id: "op0", ...damage }, { id: "op1", type: "move", userId: pickMember(m, { exclude: [u.userId] }) ? u.userId : u.userId, to: home === to ? otherClass(world, home, 1) : to }, { id: "op2", type: "shareIn", userId: pickMember(m, { exclude: [u.userId] }).userId, classId: home }];
      const result = await runScenario({ name: "damage-" + damage.type, memory: m, adapter, ops, truthOptions: POP, clock });
      expect(result.firstViolation, damage.type).not.toBeNull();                      // detected at once, never read as a correct entry
      if (damage.type !== "externalDelete") {
        expect(result.outcomes.op2, damage.type).toMatchObject({ outcome: "failed" });  // a writer facing it fails closed
        // first repair: quarantined, not replaced (a writer that added before the damage may still be in flight)
        const first = await MI.repairMemberIndex(m.container, { apply: true, deps: adapter.deps });
        expect(first.quarantine.recorded).toEqual([name]);
        expect(check(m, adapter).ok).toBe(false);
        const early = await MI.repairMemberIndex(m.container, { apply: true, deps: adapter.deps });   // before the quarantine ends
        expect(early.quarantine).toMatchObject({ recorded: [], waiting: [name], replaced: [] });
        clock.advance(MI.QUARANTINE_MS);
        const second = await MI.repairMemberIndex(m.container, { apply: true, deps: adapter.deps });
        expect(second.quarantine.replaced).toEqual([name]);
      } else {
        // deleted from outside: the writers re-create the entry; the repair adds every member back, and says when to check again
        const first = await MI.repairMemberIndex(m.container, { apply: true, deps: adapter.deps });
        expect(first.recheckAfterMs).toBe(MI.QUARANTINE_MS);
      }
      await repairAndExpectExact(m, adapter, clock);
      expect((await MI.readState(m.container)).state.quarantine).toEqual({});
    }
  });

  it("two repairs replace the SAME quarantined entry and a writer adds between them: the later replace keeps its ETag condition and waits", async () => {
    // Repair B scans and loads the quarantined entry, then stalls at its replace; repair A replaces the entry; a writer then adds u2.
    // B's replace is conditional on the ETag it loaded, so it refuses and the entry is left «waiting» with the writer's add. A replace
    // without that condition would overwrite the entry with B's older scan and lose u2.
    let t = 1_800_000_000_000;
    const deps = { memberIndex: { enabled: true, now: () => t } };
    const mem = createMemoryContainer();
    mem.setJson("platform/classes/c1.json", { classId: "c1", ownerId: "t_a" });
    mem.setJson("platform/users/u1.json", { userId: "u1", role: "student", classId: "c1" });
    await MI.repairMemberIndex(mem.container, { apply: true, deps });
    const name = MI.classEntryName("c1");
    mem.setJson(name, { damaged: true });                                                 // damaged from outside
    expect((await MI.repairMemberIndex(mem.container, { apply: true, deps })).quarantine.recorded).toEqual([name]);
    t += MI.QUARANTINE_MS + 1000;
    let releaseB, reachedB;
    const gateB = new Promise(r => { releaseB = r; }), atGate = new Promise(r => { reachedB = r; });
    const base = mem.container;
    const B = new Proxy(base, { get(tg, k) {
      const v = tg[k];
      if (k !== "getBlockBlobClient") return typeof v === "function" ? v.bind(tg) : v;
      return n => {
        const c = v.call(tg, n);
        if (n !== name) return c;
        return new Proxy(c, { get(ct, ck) { const cv = ct[ck]; if (ck !== "upload") return typeof cv === "function" ? cv.bind(ct) : cv; return async (...a) => { reachedB(); await gateB; return cv.apply(ct, a); }; } });
      };
    } });
    const repairB = MI.repairMemberIndex(B, { apply: true, deps });                       // scans and loads, then waits at its replace
    await atGate;
    const a = await MI.repairMemberIndex(base, { apply: true, deps });                    // repair A replaces first
    expect(a.quarantine.replaced).toEqual([name]);
    const u2 = { userId: "u2", role: "student", classId: "c1" };
    await MI.createUser(base, "u2", u2, () => storage.uploadJsonConditional(base, "platform/users/u2.json", u2, null), { deps });
    expect(mem.getJson(name).memberIds).toEqual(["u1", "u2"]);
    releaseB();
    const b = await repairB;
    expect(b.quarantine).toMatchObject({ replaced: [], waiting: [name] });
    expect(mem.getJson(name).memberIds).toEqual(["u1", "u2"]);                            // the writer's add survives
    const v = await MI.verifyMemberIndex(base);
    expect(v.ok).toBe(true);
    expect(v.index.counts.falseNegatives).toBe(0);
  });

  it("a LATE removal replayed after a re-add, and a client retry after a lost response: never a false negative", async () => {
    const { world, memory } = await freshWorld(500, 101);
    const u = pickMember(memory), a = u.classId, b = otherClass(world, a);
    const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
    const ops = [
      { id: "op1", type: "move", userId: u.userId, to: b }, { id: "op2", type: "move", userId: u.userId, to: a },
      { id: "op3", type: "lateRemove", userId: u.userId, classId: a },               // the removal of op1, delivered again, late
      { id: "op4", type: "delete", userId: u.userId }, { id: "op5", type: "readd", userId: u.userId, classId: b, n: 7 },
      { id: "op6", type: "lateRemove", userId: u.userId, classId: b }
    ];
    const result = await runScenario({ name: "late-remove", memory: m, adapter, ops, truthOptions: POP, clock });
    expectSafeThroughout(result);
    expect(result.outcomes.op3.result).toBe("kept");
    // a lost response on a create, then the client's retry: the second create is refused (409), the student exists once, indexed
    const m2 = cloneMemory(memory), ad2 = createH13Adapter({ clock });
    const id = "u-retry-0000-4000-8000-000000000001";
    const retry = await runScenario({ name: "retry-after-lost", memory: m2, adapter: ad2, ops: [{ id: "op1", type: "create", userId: id, classId: a, n: 1 }, { id: "op2", type: "create", userId: id, classId: a, n: 1 }], truthOptions: POP, clock, faults: [{ type: "lostResponse", kind: "write", prefix: W.USER_PREFIX, op: "op1" }] });
    expectSafeThroughout(retry);
    expect(retry.outcomes.op2).toMatchObject({ outcome: "failed" });
    expect(m2.getJson(MI.classEntryName(a)).memberIds).toContain(id);
    await repairAndExpectExact(m2, ad2, clock);
  });

  it("the VERIFIED REMOVE reads the ENTRY before the DOCUMENT: a writer's whole add → commit → clear in the gap between its two reads keeps the member", async () => {
    // The stale id: u has just moved b → a and that move's removal from b has not run yet (u is still listed in b, no token). A
    // remover of u from b (that late removal) reads ONE blob; then a move of u back a → b runs to completion (add with a token,
    // commit, token cleared); then the remover reads its second blob and decides. Read in this order (the entry, then the document),
    // the remover sees the move's commit and keeps u. Read the other way round, it would hold the document from BEFORE the move and an
    // entry from AFTER the token was cleared, and remove u from the class the document now names: a false negative.
    const { world, memory } = await freshWorld(500, 107);
    const u = pickMember(memory), a = u.classId, b = otherClass(world, a);
    const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
    const entryB = MI.classEntryName(b), stale = m.getJson(entryB);
    m.setJson(entryB, { ...stale, memberIds: [...stale.memberIds, u.userId].sort() });
    const ops = [{ id: "op1", type: "lateRemove", userId: u.userId, classId: b }, { id: "op2", type: "move", userId: u.userId, to: b }];
    const schedule = { kind: "phases", phases: [{ op: "op1", until: { kind: "read" } }, { op: "op2" }, { op: "op1" }] };
    const result = await runScenario({ name: "remove-read-order", memory: m, adapter, ops, schedule, truthOptions: POP, clock });
    // the interleaving really happened: the remover read one blob, then the writer's whole run, then the remover's second read
    const order = result.steps.map(s => s.op + ":" + s.kind + ":" + s.name);
    const r1 = order.findIndex(x => x.startsWith("op1:read:")), r2 = order.findIndex((x, i) => i > r1 && x.startsWith("op1:read:"));
    const commit = order.indexOf("op2:write:" + W.USER_PREFIX + u.userId + ".json");
    const clear = order.findIndex((x, i) => i > commit && x === "op2:write:" + entryB);
    expect(r1).toBeGreaterThanOrEqual(0);
    expect(commit).toBeGreaterThan(r1);
    expect(clear).toBeGreaterThan(commit);
    expect(r2).toBeGreaterThan(clear);
    expectSafeThroughout(result);
    expect(result.outcomes.op1.result).toBe("kept");
    expect(m.getJson(W.USER_PREFIX + u.userId + ".json").classId).toBe(b);
    expect(m.getJson(entryB).memberIds).toContain(u.userId);
    await repairAndExpectExact(m, adapter, clock);
  });

  it("the CREATE-ONLY race: the first member of a new class meets a concurrent creator (409) and retries; nobody is lost", async () => {
    const { memory } = await freshWorld(500, 103);
    const m = cloneMemory(memory), clock = startClock(), adapter = createH13Adapter({ clock });
    const ops = [{ id: "op1", type: "createClass", classId: "cls-race", ownerId: null, n: 1 },
      { id: "op2", type: "create", userId: "u-race-a-0000-4000-8000-00000000000a", classId: "cls-race", n: 2 },
      { id: "op3", type: "create", userId: "u-race-b-0000-4000-8000-00000000000b", classId: "cls-race", n: 3 }];
    const result = await runScenario({ name: "create-race", memory: m, adapter, ops, truthOptions: POP, clock, schedule: { kind: "roundRobin" }, faults: [{ type: "etagConflict", kind: "write", prefix: MI.classEntryName("cls-race") }] });
    expect(result.injected.length).toBe(1);
    expectSafeThroughout(result);
    expect(m.getJson(MI.classEntryName("cls-race")).memberIds.length).toBe(2);
    await repairAndExpectExact(m, adapter, clock);
  });

  it("the WIDER read populations: archived students stay in their home class's entry, moved-out students in the class they left", async () => {
    const { world, memory, clock, adapter } = await freshWorld(1000, 107);
    const u = pickMember(memory), v = pickMember(memory, { exclude: [u.userId] }), s = pickMember(memory, { shared: true });
    const sharedIn = s.sharedClasses[0].classId;
    const ops = [
      { id: "op1", type: "archive", userId: u.userId },
      { id: "op2", type: "transfer", userId: v.userId, to: otherClass(world, v.classId) },
      { id: "op3", type: "unshare", userId: s.userId, classId: sharedIn }
    ];
    const result = await runScenario({ name: "wider-reads", memory, adapter, ops, truthOptions: POP, clock });
    expectSafeThroughout(result);
    expect(memory.getJson(MI.classEntryName(u.classId)).memberIds).toContain(u.userId);    // archived: still in its home entry
    expect(memory.getJson(MI.classEntryName(v.classId)).memberIds).toContain(v.userId);    // moved out: still in the class it left
    expect(memory.getJson(MI.classEntryName(sharedIn)).memberIds).toContain(s.userId);     // left a shared class: still there
    for (const [name, options] of Object.entries(MI.READ_POPULATIONS)) {
      const report = check(memory, adapter, options);
      expect({ name, ok: report.ok, fn: report.counts.falseNegatives }).toEqual({ name, ok: true, fn: 0 });
    }
    // an index of CANONICAL membership only would lose both wider populations: the comparator proves it with their predicates
    const canonical = createH13Adapter({ clock });
    const narrow = cloneMemory(memory);
    for (const n of narrow.names(MI.CLASS_ENTRY_PREFIX)) { const e = narrow.getJson(n); narrow.setJson(n, { ...e, memberIds: e.memberIds.filter(id => { const d = narrow.getJson(W.userBlob(id)); return d && require("../src/lib/class-membership.js").isStudentInClass(d, e.classId); }) }); }
    expect(check(narrow, canonical, MI.READ_POPULATIONS.membership).ok).toBe(true);
    expect(check(narrow, canonical, MI.READ_POPULATIONS.rosterWithArchived).counts.falseNegatives).toBeGreaterThan(0);
    expect(check(narrow, canonical, MI.READ_POPULATIONS.movedOut).counts.falseNegatives).toBeGreaterThan(0);
  });
});

// ================================================================================================================ D. performance note
/** Counts the storage calls a piece of code makes (reads = downloads and property reads; lists = listing pages). */
function counting(memory) {
  const n = { read: 0, write: 0, delete: 0, list: 0 };
  const base = memory.container;
  const container = {
    getBlobClient(name) { const c = base.getBlobClient(name); return { download: o => (n.read++, c.download(o)), getProperties: o => (n.read++, c.getProperties(o)), deleteIfExists: o => (n.delete++, c.deleteIfExists(o)) }; },
    getBlockBlobClient(name) { const c = base.getBlockBlobClient(name); return { upload: (b, l, o) => (n.write++, c.upload(b, l, o)) }; },
    listBlobsFlat(o) { const inner = base.listBlobsFlat(o); return { [Symbol.asyncIterator]() { const it = inner[Symbol.asyncIterator](); return { next: () => it.next() }; }, byPage(p) { const pages = inner.byPage(p); return { next: () => (n.list++, pages.next()), [Symbol.asyncIterator]() { return this; } }; } }; }
  };
  return { n, container, reset: () => { for (const k of Object.keys(n)) n[k] = 0; } };
}

// Hotfix H1-3 test cost — the oracle's memo (scenario-runner.js createChecker) changes no answer for the REAL index either: repairs
// among four writers, a damaged entry and a writer facing it, with the memo off, on, and in "verify" mode (every check computed from
// scratch AND compared with what the memo would have answered).
describe("H1-3 E — the oracle's memo changes no answer (hotfix H1-3 test cost)", () => {
  it("repairs among writers and a damaged entry: off, on and verify give the same answers after every step", async () => {
    const run = async checkerMemo => {
      const { world, memory, clock, adapter } = await freshWorld(150, 83);
      const history = generateH13History(world, { seed: 83, steps: 30 });
      const ops = [];
      history.forEach((op, i) => { ops.push(op); if (i % 14 === 5) ops.push({ id: op.id + "rep", type: "repair" }); });
      ops.splice(12, 0, { id: "op-damage", type: "corrupt", name: MI.classEntryName(pickMember(memory).classId) });
      return runScenario({ name: "memo-" + checkerMemo, memory, adapter, ops, truthOptions: POP, clock, schedule: { kind: "seeded", seed: 83, concurrency: 4 }, checkerMemo });
    };
    const answers = r => ({ steps: r.steps, final: r.final, firstViolation: r.firstViolation, outcomes: r.outcomes, summary: r.summary });
    const off = await run(false), on = await run(true), verify = await run("verify");
    expect(off.firstViolation).not.toBeNull();
    expect(answers(on)).toEqual(answers(off));
    expect(answers(verify)).toEqual(answers(off));
    expect(on.checks.calls).toBe(off.summary.steps + 1);
    // each reuse really happened: in "verify" mode each was checked against the computed answer; in the default mode the unchanged-store
    // reuse (the counter AND every entry by identity, FU1) really answered without a scan
    for (const kind of ["unchangedStore", "sameTruth", "sameVerdict"]) expect({ kind, used: verify.checks[kind] > 0 }).toEqual({ kind, used: true });
    expect(on.checks.unchangedStore).toBe(verify.checks.unchangedStore);
    expect(on.checks.unchangedStore).toBeGreaterThan(0);
  });

  // Follow-up FU1 (independent review of the test-cost hotfix, F1): the H1-3 candidate loader parses an entry again when its stored
  // BYTES change, even under the same ETag (the twin of the H1-2 D test, through createH13Adapter's own loader).
  it("the H1-3 candidate loader sees bytes replaced under the same ETag, and the entry put back", async () => {
    const { memory, adapter } = await freshWorld(150, 85);
    const check = createChecker(memory, adapter, POP);
    expect(check().ok).toBe(true);
    const name = MI.classEntryName(pickMember(memory).classId), entry = memory.store.get(name);
    memory.store.set(name, { ...entry, content: Buffer.from("{\"memberIds\":[", "utf8") });   // same ETag, other bytes
    expect(memory.store.get(name).etag).toBe(entry.etag);
    expect(kindsOf(check())).toContain("unreadable");
    expect(kindsOf(createChecker(memory, adapter, POP)())).toContain("unreadable");          // a fresh checker, the same adapter's loader
    memory.store.set(name, entry);
    expect(check().ok).toBe(true);
  });

  // Follow-up FU1 (F2): the per-call options are part of the memo's key. One checker asked for two populations, with nothing stored in
  // between, gives each population's own answer (the same as a fresh checker), in either order.
  it("one checker asked for two read populations with no write between them gives each its own answer", async () => {
    const { world, memory, adapter } = await freshWorld(150, 87);
    const u = pickMember(memory), from = u.classId;
    await adapter.apply(plainContainer(memory), { id: "op1", type: "transfer", userId: u.userId, to: otherClass(world, from) });
    const left = memory.getJson(MI.classEntryName(from));
    memory.setJson(MI.classEntryName(from), { ...left, memberIds: left.memberIds.filter(id => id !== u.userId) });   // the moved-out member lost
    const { membership, movedOut } = MI.READ_POPULATIONS;
    const freshOf = options => createChecker(memory, adapter, options)();
    expect(freshOf(membership).ok).toBe(true);
    expect(freshOf(movedOut).counts.falseNegatives).toBe(1);
    for (const order of [[membership, movedOut, membership], [movedOut, membership, movedOut]]) {
      const one = createChecker(memory, adapter, POP);
      for (const options of order) expect(one(options)).toEqual(freshOf(options));
    }
  });
});

describe("H1-3 D — the performance note (counted, not timed): blob reads of a lookup, writes per membership change", () => {
  it("one class's members: the index lookup reads 1 entry + its members; the full scan lists and reads every user document", async () => {
    const rows = [];
    for (const users of [500, 1000]) {
      const { world, memory, clock, adapter } = await freshWorld(users, 109);
      const classId = world.classes.map(c => c.classId).filter(c => !c.startsWith("LEGACY")).sort()[0];
      const c = counting(memory);
      // the index lookup: the entry, then each member's document (the reader still checks membership on the document: H1-4)
      const entry = await storage.downloadJsonOrNull(c.container, MI.classEntryName(classId));
      const docs = await Promise.all(entry.memberIds.map(id => storage.downloadJsonOrNull(c.container, W.userBlob(id))));
      const lookup = { ...c.n };
      const members = docs.filter(d => d && require("../src/lib/class-membership.js").isStudentClassMember(d, classId)).length;
      c.reset();
      const scan = await MI.listAllNames(c.container, W.USER_PREFIX);
      await Promise.all(scan.names.map(name => storage.downloadJsonOrNull(c.container, name)));
      const full = { ...c.n };
      rows.push({ users, entryIds: entry.memberIds.length, members, lookupReads: lookup.read, fullScanReads: full.read, fullScanListPages: full.list });
      expect(lookup.read).toBe(1 + entry.memberIds.length);
      expect(full.read).toBe(memory.names(W.USER_PREFIX).length);
      expect(lookup.read * 10).toBeLessThan(full.read);
      void clock; void adapter;
    }
    console.log("H1-3 performance (lookup vs full scan):", JSON.stringify(rows));
  });

  it("write amplification per membership change (maintenance ON), counted on the storage calls", async () => {
    const { world, memory, clock } = await freshWorld(500, 113);
    const adapter = createH13Adapter({ clock });
    const u = pickMember(memory), s = pickMember(memory, { exclude: [u.userId] });
    const to = otherClass(world, u.classId), third = otherClass(world, s.classId, 2);
    const t2 = world.teacherIds.slice().sort()[1];
    const ownedClass = world.classes.filter(c => c.ownerId && c.ownerId !== t2).map(c => c.classId).sort()[0];
    const measure = async op => { const c = counting(memory); await adapter.apply(c.container, op); return { ...c.n }; };
    const plain = async () => { const c = counting(memory); await storage.mutateJsonWithRetry(c.container, W.userBlob(s.userId), cur => ({ ...cur, updatedAt: "x" })); return { ...c.n }; };
    const rows = {
      plainWrite: await plain(),
      move: await measure({ type: "move", userId: u.userId, to }),
      archive: await measure({ type: "archive", userId: s.userId }),
      shareIn: await measure({ type: "shareIn", userId: s.userId, classId: third }),
      create: await measure({ type: "create", userId: "u-perf-0000-4000-8000-000000000001", classId: to, n: 1 }),
      delete: await measure({ type: "delete", userId: "u-perf-0000-4000-8000-000000000001" }),
      transferClass: await measure({ type: "transferClass", classId: ownedClass, to: t2 })
    };
    console.log("H1-3 write amplification:", JSON.stringify(rows));
    expect(rows.plainWrite).toEqual({ read: 1, write: 1, delete: 0, list: 0 });
    expect(rows.archive).toEqual({ read: 1, write: 1, delete: 0, list: 0 });            // no reference changed: no index call at all
    // a move: the document (1 read + 1 write), the add (1 read + 1 write), the token cleared (1 read + 1 write), the old class's
    // verified removal (entry read + document read + 1 write)
    expect(rows.move).toEqual({ read: 5, write: 4, delete: 0, list: 0 });
    expect(rows.shareIn).toEqual({ read: 3, write: 3, delete: 0, list: 0 });
    expect(rows.transferClass).toEqual({ read: 5, write: 4, delete: 0, list: 0 });
    expect(check(memory, adapter).verdict).toBe("EQUIVALENT");
  });
});

"use strict";
// Phase H1-2 (docs/enterprise-h1-2-index-safety-framework.md §5) — the FAULT AND RACE SCENARIO RUNNER of the index-safety framework.
//
// It replays a sequence of writer operations through an INDEX ADAPTER (the index under test: the reference model of this phase,
// H1-3's real index later) over the in-memory container, one STORAGE STEP at a time:
//
//   • every storage call an operation makes (a read, a conditional write, a delete, a lock, an unlock, and each item or page of a
//     listing) waits at a GATE; the runner releases one gated call at a time, so the writer's own steps and the index-update steps of
//     several operations interleave in an order the schedule chooses — sequential, round robin, a seeded random order, or explicit
//     phases that force one race;
//   • a FAULT PLAN injects storage failures at chosen calls: a failed write, read or listing step (503), a lost response (the write is
//     stored but the caller sees a time-out), an ETag conflict (a concurrent writer touched the blob just before a conditional write;
//     on a blob that does not exist yet, a concurrent creator won the create-only race → 409 BlobAlreadyExists, as real storage
//     answers) and, by matching every write after the k-th one of an operation, a partial batch. H1-3 (design record
//     docs/enterprise-h1-3-membership-index.md §8) added: a lease REFUSED (409 LeaseAlreadyPresent, as real storage refuses a second
//     lease at once), a lease EXPIRED (the lock is granted although another operation still holds it: two holders), and a CRASH — the
//     operation stops for ever at that call, before it (`crash`) or after it landed (`crashAfter`), with no handler and no `finally`
//     (a lock it holds stays held);
//   • H1-3 also added a FAKE CLOCK (`clock`, advanced by an { type: "advanceClock", ms } event) for code that reads the time, and the
//     external events `externalDelete` (an entry deleted from outside) and `externalWrite` (well-formed JSON of the wrong shape);
//   • after EVERY step the comparator (api/src/lib/index-safety/membership-index-comparator.js) checks the candidate index against the
//     ground truth of a full scan of the stored documents — the oracle reads the store directly, never through a gate or a fault.
//
// An adapter is { apply(container, op) → Promise, rebuild(container) → Promise, loadCandidate(memory) → candidate }. The runner knows
// nothing about the index layout. Everything is deterministic: the same world, operations, schedule and faults give the same report.
const { AsyncLocalStorage } = require("node:async_hooks");
const { isDeepStrictEqual } = require("node:util");
const { computeMembershipTruth, compareMembershipIndex } = require("../../../src/lib/index-safety/membership-index-comparator.js");
const { USER_PREFIX, CLASS_PREFIX, createRng } = require("./world.js");

function storageError(statusCode, code) {
  const e = new Error(code);
  e.statusCode = statusCode;
  e.code = code;
  return e;
}

/** setImmediate runs after every pending microtask: the in-memory container does no I/O, so every operation is then at a gate or done. */
async function settle(rounds = 3) { for (let i = 0; i < rounds; i++) await new Promise(resolve => setImmediate(resolve)); }

/**
 * A fault plan. Each spec: { type, kind: "read" | "write" | "delete" | "list", prefix?, op?, nth? (1-based, among the calls it matches),
 * times? (default 1; Infinity = every later match), rate? (a seeded probability instead of nth) }.
 * Types: "fail" (503 before the call), "lostResponse" (the call happens, then a 500 time-out), "etagConflict" (a conditional write
 * meets a blob a concurrent writer has just touched → 412 from the store itself; 409 BlobAlreadyExists when the blob did not exist).
 * A listing step is named "list:<prefix>". H1-3: "crash" / "crashAfter" (the operation stops for ever before / after the call),
 * "leaseRefused" / "leaseExpired" (kind "lock" only: a 409, or a lease granted while another operation holds it) and "slow:<ms>"
 * (the scenario's clock advances by ms during the call).
 */
function createFaultPlan(specs = [], seed = 1) {
  const rng = createRng(seed);
  const state = specs.map(spec => ({ spec, seen: 0, fired: 0 }));
  const injected = [];
  return {
    injected,
    take(opId, desc) {
      for (const s of state) {
        const { spec } = s;
        if (desc.kind === "lock" && spec.kind !== "lock") continue;      // only a spec that names the lock sees it (H1-3)
        if (spec.kind && spec.kind !== desc.kind) continue;
        if (spec.prefix && !String(desc.name).startsWith(spec.prefix)) continue;
        if (spec.op && spec.op !== opId) continue;
        s.seen++;
        const times = spec.times === undefined ? 1 : spec.times;
        if (s.fired >= times) continue;
        const hit = spec.rate !== undefined ? rng.next() < spec.rate : s.seen >= (spec.nth || 1);
        if (!hit) continue;
        s.fired++;
        injected.push({ op: opId, kind: desc.kind, name: desc.name, type: spec.type });
        return spec.type;
      }
      return null;
    }
  };
}

const NEVER = () => new Promise(() => {});

async function performWithFault(type, desc, perform, memory, onCrash, clock) {
  if (!type) return perform();
  if (type.startsWith("slow:")) { if (!clock) throw new Error("a slow call needs the scenario's clock"); clock.advance(Number(type.slice(5))); return perform(); }
  if (type === "fail") throw storageError(503, "ServerBusy");
  if (type === "lostResponse") { await perform(); throw storageError(500, "OperationTimedOut"); }
  if (type === "crash") { onCrash(); return NEVER(); }                       // stops before the call: nothing after it ever runs
  if (type === "crashAfter") { await perform(); onCrash(); return NEVER(); }  // the call landed, then the operation stopped
  if (type === "leaseRefused") throw storageError(409, "LeaseAlreadyPresent");
  if (type === "leaseExpired") return undefined;                              // granted without waiting for the current holder
  if (type === "etagConflict") {
    const entry = memory.store.get(desc.name);
    if (!entry) throw storageError(409, "BlobAlreadyExists");                // a concurrent creator won the create-only race
    memory.store.set(desc.name, { ...entry, etag: entry.etag + "-touched" });   // the same bytes under a new ETag: a concurrent write
    return perform();
  }
  throw new Error("unknown fault type " + type);
}

// Hotfix H1-3 test cost — ONE AsyncLocalStorage for every gate. Each scenario used to create its own, and Node propagates EVERY enabled
// instance into every new promise for the rest of the process (instances are never disabled), so a file that runs hundreds of
// scenarios slowed down with each one. The context now names its gate: an operation is gated only by the gate that started it, as
// before (another gate's operation, or code outside any operation, passes straight through).
const operationContext = new AsyncLocalStorage();

/** The gate and the gated container: the same surface as the in-memory container, every call one scheduled step. */
function createGatedStorage(memory, faults, { onCrash = () => {}, clock = null } = {}) {
  const gate = {};                                                // this gate's identity in the shared context
  const pending = [];
  const base = memory.container;
  async function step(desc, perform) {
    const store = operationContext.getStore();
    const ctx = store && store.gate === gate ? store : null;
    if (!ctx) return perform();                                   // outside an operation (a rebuild between scenarios): not gated
    const item = { opId: ctx.opId, desc, fault: null, release: null };
    await new Promise(resolve => { item.release = resolve; pending.push(item); });
    item.fault = desc.kind === "unlock" ? null : faults.take(ctx.opId, desc);
    // lock faults are lease faults only; a storage fault type on a lock, or a lease fault elsewhere, is ignored
    const leaseFault = item.fault === "leaseRefused" || item.fault === "leaseExpired";
    if ((desc.kind === "lock") !== leaseFault && item.fault !== "crash") item.fault = null;
    return performWithFault(item.fault, desc, perform, memory, () => onCrash(ctx.opId), clock);
  }
  const container = {
    getBlobClient(name) {
      const client = base.getBlobClient(name);
      return {
        download: () => step({ kind: "read", name }, () => client.download()),
        getProperties: () => step({ kind: "read", name }, () => client.getProperties()),
        deleteIfExists: options => step({ kind: "delete", name }, () => client.deleteIfExists(options)),
        getBlobLeaseClient() {
          const lease = client.getBlobLeaseClient();
          return { acquireLease: () => step({ kind: "lock", name }, () => lease.acquireLease()), releaseLease: () => step({ kind: "unlock", name }, () => lease.releaseLease()) };
        }
      };
    },
    getBlockBlobClient(name) {
      const client = base.getBlockBlobClient(name);
      return { upload: (body, length, options) => step({ kind: "write", name }, () => client.upload(body, length, options)) };
    },
    // A listing: each listed item (for await) and each page (byPage) is one gated, faultable step, so a writer can create or delete a
    // blob between two of them — a paged listing is not a snapshot — and a 503 can stop it part-way.
    listBlobsFlat(options) {
      const inner = base.listBlobsFlat(options);
      const name = "list:" + String((options && options.prefix) || "");
      return {
        async *[Symbol.asyncIterator]() {
          const it = inner[Symbol.asyncIterator]();
          for (;;) { const r = await step({ kind: "list", name }, () => it.next()); if (r.done) return; yield r.value; }
        },
        byPage(pageOptions) {
          const pages = inner.byPage(pageOptions);
          return { next: () => step({ kind: "list", name }, () => pages.next()), [Symbol.asyncIterator]() { return this; } };
        }
      };
    }
  };
  return { container, pending, runOp: (opId, fn) => operationContext.run({ gate, opId }, fn) };
}

// The parsed records of each store, shared by every checker of that store (a WeakMap keyed by the memory container): a record is parsed
// once per (ETag, stored bytes), never once per checker.
const recordCaches = new WeakMap();

/**
 * The oracle: the full scan of the stored documents (parsed once per ETag) and the adapter's candidate, compared. `truthOptions` are the
 * comparator's options (H1-3 passes the population its index stores).
 *
 * Hotfix H1-3 test cost — the oracle remembers its last answer and gives it again only when it would compute exactly the same thing:
 *   - the truth is a pure function of the scanned records and the options (computeMembershipTruth reads nothing else and changes
 *     nothing); a record is the same object while its blob keeps its ETag and its stored bytes, so the SAME records in the SAME
 *     order with the SAME options give the same truth, and it is reused;
 *   - the verdict is a pure function of the truth and the candidate (compareMembershipIndex changes neither); an adapter whose
 *     loadCandidate parses once per ETag (candidate-loader.js; reference-index.js) hands the SAME entry objects for unchanged blobs, so the same truth and
 *     the same entries in the same order give the same verdict, and it is reused. An adapter that builds new objects never matches.
 *   - when NOTHING was stored since the last check, the last verdict is given again without scanning or loading the candidate. That
 *     is decided in two steps (follow-up FU1, reviews F4 and FU1-1): the store's change counter (`memory.store.version`, advanced by
 *     every set, delete and clear) is unchanged, AND one walk of the store finds, in the same order, the very entry objects of the
 *     last full check, each still holding the same content buffer and the same ETag. The counter alone would miss an entry changed
 *     in place, without the store's set (api/tests/analytics-read-cache-pa.test.js does that); the walk catches it, and also an entry
 *     replaced past the counter. The walk compares references only (no name, no parse), so it costs far less than the scan. The truth
 *     and the candidate are functions of the store alone (the adapter contract: loadCandidate(memory)). Bytes changed INSIDE a stored
 *     buffer are not seen, here or by the parse caches; nothing does that.
 * Otherwise every call scans the store, loads the candidate and decides afresh whether anything changed. `{ memo: false }` computes
 * every call from scratch; `{ memo: "verify" }` computes every call from scratch AND checks that what the memo would have answered
 * (each of the three reuses) is deep-equal to it (the proof test).
 */
function createChecker(memory, adapter, truthOptions, { memo = true } = {}) {
  let cache = recordCaches.get(memory);
  if (!cache) { cache = new Map(); recordCaches.set(memory, cache); }
  function records(prefix) {
    const out = [];
    for (const [name, entry] of memory.store) {
      if (!name.startsWith(prefix) || !name.endsWith(".json")) continue;
      let kept = cache.get(name);
      if (!kept || kept.etag !== entry.etag || kept.content !== entry.content) {   // the bytes replaced under the same ETag: read again
        const id = name.slice(prefix.length, -".json".length);
        let rec;
        try { rec = { name, id, doc: JSON.parse(entry.content.toString("utf8")) }; } catch { rec = { name, id, unreadable: "unparseable JSON" }; }
        kept = { etag: entry.etag, content: entry.content, rec };
        cache.set(name, kept);
      }
      out.push(kept.rec);
    }
    return out;
  }
  const sameItems = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
  let last = null;                                                // { version, users, classes, options, truth, candidate, report }
  const fresh = (scan, options, candidate) => {
    const truth = computeMembershipTruth(scan, options);
    return { truth, report: compareMembershipIndex(truth, candidate) };
  };
  const versionOf = () => (typeof memory.store.version === "number" ? memory.store.version : null);
  const stats = { calls: 0, unchangedStore: 0, sameTruth: 0, sameVerdict: 0 };
  /** Every stored entry of the last full check, flat: entry, its content buffer, its ETag (FU1-1). */
  const watch = () => { const out = []; for (const e of memory.store.values()) out.push(e, e.content, e.etag); return out; };
  const untouched = seen => {
    if (!seen) return false;
    let i = 0;
    for (const e of memory.store.values()) {
      if (i >= seen.length || e !== seen[i] || e.content !== seen[i + 1] || e.etag !== seen[i + 2]) return false;
      i += 3;
    }
    return i === seen.length;
  };
  const checker = (options = truthOptions) => {
    stats.calls++;
    const version = versionOf();
    // nothing stored since the last check: the store's change counter (memory-container.js) AND every entry by identity (FU1)
    const unchangedStore = !!last && version !== null && last.version === version && last.options === options && untouched(last.seen);
    if (unchangedStore) stats.unchangedStore++;
    if (memo === true && unchangedStore) return last.report;
    const scan = { users: records(USER_PREFIX), classes: records(CLASS_PREFIX) };
    const candidate = adapter.loadCandidate(memory);
    if (memo === false) return fresh(scan, options, candidate).report;
    const sameTruth = !!last && last.options === options && sameItems(last.users, scan.users) && sameItems(last.classes, scan.classes);
    if (sameTruth) stats.sameTruth++;
    const truth = sameTruth ? last.truth : computeMembershipTruth(scan, options);
    const sameCandidate = sameTruth && sameItems(last.candidate.classMembers, candidate.classMembers) && sameItems(last.candidate.teacherClasses, candidate.teacherClasses);
    if (sameCandidate) stats.sameVerdict++;
    const report = sameCandidate ? last.report : compareMembershipIndex(truth, candidate);
    if (memo === "verify") {
      const check = fresh(scan, options, candidate);
      if (!isDeepStrictEqual(check.truth, truth) || !isDeepStrictEqual(check.report, report) || (unchangedStore && !isDeepStrictEqual(check.report, last.report)))
        throw new Error("scenario checker: a remembered answer differs from the computed one");
    }
    last = { version, seen: version === null ? null : watch(), users: scan.users, classes: scan.classes, options, truth, candidate, report };
    return report;
  };
  checker.stats = stats;                                          // how often each reuse applied (counted in every mode)
  return checker;
}

/** The order in which pending calls are released. */
function createPicker(schedule, ops) {
  const order = ops.map(op => op.id);
  const position = id => order.indexOf(id);
  let last = -1;
  const roundRobin = list => {
    const sorted = [...list].sort((a, b) => position(a.opId) - position(b.opId));
    const next = sorted.find(p => position(p.opId) > last) || sorted[0];
    last = position(next.opId);
    return next;
  };
  if (schedule.kind === "seeded") { const rng = createRng(schedule.seed); return { pick: list => list[rng.int(list.length)], after: () => {} }; }
  if (schedule.kind === "phases") {
    // [{ op, until?: { kind, name? } }] — prefer the phase's operation; the phase ends after that operation's step `until` (for example
    // the write of its user document; with no `name`, its FIRST step of that kind, whatever it names), or when it finished. A preferred
    // operation that is blocked (a lock) lets the others run.
    let phase = 0;
    return {
      pick: list => {
        const current = schedule.phases[phase];
        const want = current && list.find(p => p.opId === current.op);
        return want || roundRobin(list);
      },
      after: (item, finished) => {
        const current = schedule.phases[phase];
        if (current && current.until && item.opId === current.op && item.desc.kind === current.until.kind && (current.until.name === undefined || item.desc.name === current.until.name)) phase++;
        while (schedule.phases[phase] && finished.has(schedule.phases[phase].op)) phase++;
      }
    };
  }
  return { pick: roundRobin, after: () => {} };
}

/**
 * Runs one scenario → a JSON-ready report. `ops` are the adapter's operations ({ id, type, … }); { type: "corrupt", name } is an
 * external event the runner applies itself (a stored entry overwritten with bytes that are not JSON). `schedule`: { kind:
 * "sequential" } (default), { kind: "roundRobin" }, { kind: "seeded", seed, concurrency }, { kind: "phases", phases }.
 * `checkerMemo`: the oracle's memo (createChecker): true (default), false (every check from scratch) or "verify" (both, compared).
 * `expect`: "ok" (default) asserts nothing itself — the caller reads `everyStepOk`, `firstViolation`, `final`.
 */
async function runScenario({ name, memory, adapter, ops, schedule = { kind: "sequential" }, faults = [], faultSeed = 1, maxSteps = 200000, truthOptions, clock = null, checkerMemo = true }) {
  const plan = createFaultPlan(faults, faultSeed);
  const crashed = new Set();
  const gated = createGatedStorage(memory, plan, { onCrash: opId => crashed.add(opId), clock });
  const check = createChecker(memory, adapter, truthOptions, { memo: checkerMemo });
  const picker = createPicker(schedule, ops);
  const capacity = schedule.kind === "sequential" ? 1 : schedule.kind === "seeded" ? (schedule.concurrency || 3) : Infinity;
  const queue = [...ops], live = new Set(), finished = new Set(), outcomes = {};
  const summary = { steps: 0, okSteps: 0, exactSteps: 0, maxFalseNegatives: 0, maxFalsePositives: 0 };
  const stepLog = [];
  let firstViolation = null;
  const observe = (at, report) => {
    summary.steps++;
    if (report.ok) summary.okSteps++;
    if (report.exact) summary.exactSteps++;
    summary.maxFalseNegatives = Math.max(summary.maxFalseNegatives, report.counts.falseNegatives);
    summary.maxFalsePositives = Math.max(summary.maxFalsePositives, report.counts.falsePositives);
    stepLog.push({ ...at, ok: report.ok, exact: report.exact, falseNegatives: report.counts.falseNegatives, falsePositives: report.counts.falsePositives, violations: report.counts.violations });
    if (!report.ok && !firstViolation) firstViolation = { at, report };
  };
  const start = op => {
    live.add(op.id);
    gated.runOp(op.id, () => adapter.apply(gated.container, op, { clock })).then(
      result => { outcomes[op.id] = { type: op.type, outcome: "applied", ...(result || {}) }; },
      error => { outcomes[op.id] = { type: op.type, outcome: "failed", error: String((error && (error.code || error.name)) || "Error") }; }
    ).finally(() => { live.delete(op.id); finished.add(op.id); });
  };
  const fill = () => {
    while (queue.length && live.size < capacity) {
      const op = queue.shift();
      if (op.type === "corrupt") {
        const entry = memory.store.get(op.name);
        if (entry) memory.store.set(op.name, { ...entry, content: Buffer.from("{\"schemaVersion\":1,\"memberIds\":[", "utf8"), etag: entry.etag + "-corrupt" });
        outcomes[op.id] = { type: op.type, outcome: entry ? "applied" : "failed" };
        finished.add(op.id);
        observe({ op: op.id, kind: "corrupt", name: op.name }, check());
        continue;
      }
      if (op.type === "externalWrite" || op.type === "externalDelete") {
        const entry = memory.store.get(op.name);
        if (entry && op.type === "externalDelete") memory.store.delete(op.name);
        if (entry && op.type === "externalWrite") memory.store.set(op.name, { ...entry, content: Buffer.from(JSON.stringify(op.value), "utf8"), etag: entry.etag + "-external" });
        outcomes[op.id] = { type: op.type, outcome: entry ? "applied" : "failed" };
        finished.add(op.id);
        observe({ op: op.id, kind: op.type, name: op.name }, check());
        continue;
      }
      if (op.type === "advanceClock") {
        if (!clock) throw new Error("scenario " + name + ": advanceClock without a clock");
        clock.advance(op.ms);
        outcomes[op.id] = { type: op.type, outcome: "applied" };
        finished.add(op.id);
        continue;
      }
      start(op);
    }
  };
  observe({ op: null, kind: "start", name: "" }, check());
  fill();
  await settle();
  let stalled = 0;
  // a crashed operation is abandoned: it never finishes, and it holds whatever it held (nothing runs its handlers)
  const reap = () => { for (const id of crashed) if (live.has(id)) { live.delete(id); finished.add(id); outcomes[id] = { type: (ops.find(o => o.id === id) || {}).type, outcome: "crashed" }; } };
  while (summary.steps < maxSteps) {
    reap();
    if (!gated.pending.length) {
      if (!live.size && !queue.length) break;
      if (!live.size) { fill(); await settle(); continue; }
      await settle();
      if (!gated.pending.length && ++stalled > 50) throw new Error("scenario " + name + ": every live operation is blocked (deadlock)");
      continue;
    }
    stalled = 0;
    const item = picker.pick(gated.pending);
    gated.pending.splice(gated.pending.indexOf(item), 1);
    item.release();
    await settle();
    reap();
    observe({ op: item.opId, kind: item.desc.kind, name: item.desc.name, fault: item.fault }, check());
    picker.after(item, finished);
    fill();
    await settle();
  }
  const final = check();
  return {
    scenario: name,
    everyStepOk: summary.okSteps === summary.steps,
    summary,
    firstViolation,
    final,
    steps: stepLog,
    outcomes,
    injected: plan.injected,
    checks: { ...check.stats }
  };
}

/**
 * The container to use OUTSIDE a scenario (a bootstrap or a repair between scenarios): every call passes straight through, from a
 * test file. (The storage-names guard of the root suite records only what api/src code writes; the index layout of these tests is
 * not part of the protection inventory, so it must never be written by an api/src frame on the raw in-memory container.)
 */
function plainContainer(memory) { return createGatedStorage(memory, createFaultPlan([])).container; }

/** A deterministic fake clock (H1-3): { now(), advance(ms) }. */
function createClock(startMs = Date.UTC(2026, 0, 5, 8, 0, 0)) {
  let t = startMs;
  return { now: () => t, advance: ms => { t += Number(ms) || 0; return t; } };
}

module.exports = { runScenario, createFaultPlan, createGatedStorage, createChecker, plainContainer, settle, storageError, createClock };

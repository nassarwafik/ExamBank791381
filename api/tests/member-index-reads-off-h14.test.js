// Phase H1-4 (docs/enterprise-h1-4-index-reads.md §3) — with MEMBER_INDEX_READS OFF (the default, and any value other than exactly
// "shadow" or "on") every read makes EXACTLY the storage calls it made before this phase, in the same order, and answers the same:
// the trace of each read (each download, property read, upload, delete and listing, with its blob name) is compared across the
// setting's values, with maintenance on and off, on the success paths and on error paths (an unknown assignment, a class of another
// teacher, a failing listing). The new module is not even entered. The teacher-wide student listing (no classId) is never switched:
// its trace is the same in every mode. Synthetic data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const R = require("../src/lib/member-index-reads.js");
const MI = require("../src/lib/member-index.js");
const W = require("./helpers/index-safety/world.js");
const H = require("./helpers/index-safety/h14-reads.js");
const { plainContainer, storageError } = require("./helpers/index-safety/scenario-runner.js");
const students = require("../src/functions/manage-students.js");

const ENV_KEYS = ["MEMBER_INDEX_MAINTENANCE", "MEMBER_INDEX_READS", "LEGACY_DATA_OWNER"];
let savedEnv;
beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(H.NOW_MS);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const k of ENV_KEYS) { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; }
});

/** A container that records every storage call (kind and blob name, in order); `failList` makes one listing prefix fail. */
function traced(container, { failList = null } = {}) {
  const trace = [];
  const wrapped = {
    getBlobClient(name) {
      const b = container.getBlobClient(name);
      return {
        download: (...a) => { trace.push("read " + name); return b.download(...a); },
        getProperties: (...a) => { trace.push("props " + name); return b.getProperties(...a); },
        deleteIfExists: (...a) => { trace.push("delete " + name); return b.deleteIfExists(...a); },
        getBlobLeaseClient: () => { trace.push("lease " + name); return b.getBlobLeaseClient(); }
      };
    },
    getBlockBlobClient(name) {
      const b = container.getBlockBlobClient(name);
      return { upload: (...a) => { trace.push("write " + name); return b.upload(...a); } };
    },
    listBlobsFlat(options) {
      const prefix = String((options && options.prefix) || "");
      trace.push("list " + prefix);
      if (failList && prefix === failList) throw storageError(503, "ServerBusy");
      return container.listBlobsFlat(options);
    }
  };
  return { container: wrapped, trace };
}

async function world() {
  const w = W.buildWorld({ seed: 91, users: 120 });
  const memory = W.seedContainer(w);
  const clock = { now: () => Date.now(), advance: ms => { vi.setSystemTime(Date.now() + ms); return Date.now(); } };
  await H.settleIndex(plainContainer(memory), clock);                                     // an index exists and is settled: off must ignore it
  const owners = new Map(w.classes.map(c => [c.classId, c.ownerId]));
  const aids = H.addCoursework(memory, w.classes.map(c => c.classId), id => owners.get(id));
  const owned = w.classes.find(c => c.ownerId && !c.classId.startsWith("LEGACY"));
  const other = w.classes.find(c => c.ownerId && c.ownerId !== owned.ownerId);
  return { memory, aids, owned, other, w };
}
/** The cases: each read on a class of its teacher, on a class of ANOTHER teacher, on an unknown assignment, and with a failing listing. */
function cases(x) {
  const ok = { sub: x.owned.ownerId, classId: x.owned.classId, aid: x.aids[x.owned.classId] };
  return [
    ["own class", ok, {}],
    ["another teacher's class", { ...ok, classId: x.other.classId, aid: x.aids[x.other.classId] }, {}],
    ["unknown assignment / class", { ...ok, classId: "cls-nope", aid: "a-nope" }, {}],
    ["users listing fails", ok, { failList: "platform/users/" }],
    ["classes listing fails", ok, { failList: "platform/classes/" }]
  ];
}
async function runTraced(memory, name, ctx, mode, maintenance, opts) {
  const copy = H.copySorted(memory);
  const t = traced(copy.container, opts);
  let answer;
  try { answer = await H.runRead(name, t.container, ctx, mode, { maintenance }); } catch (e) { answer = { threw: String(e && (e.code || e.name)) }; }
  // a read that fails part-way may leave a parallel listing running (Promise.all): let it finish before the trace is compared
  for (let quiet = 0, n = -1; quiet < 5; ) { await new Promise(r => setImmediate(r)); if (t.trace.length === n) quiet++; else { quiet = 0; n = t.trace.length; } }
  return { answer, trace: t.trace };
}

describe("H1-4 — reads OFF: the same storage calls and answers for every value of the setting other than exactly \"shadow\" / \"on\"", () => {
  it("every read, success and error paths, maintenance on and off: identical traces; the reads module is never entered", async () => {
    const x = await world();
    const classSpy = vi.spyOn(R, "classUserDocs"), teacherSpy = vi.spyOn(R, "tenantClassDocs");
    const VALUES = ["", "off", "OFF", "On", "ON", " on", "on ", "Shadow", "SHADOW", "shadow ", "true", "1", "yes", "enforce", "authoritative"];
    let compared = 0;
    for (const maintenance of ["on", "off"]) {
      for (const name of Object.keys(H.READS)) {
        for (const [label, ctx, opts] of cases(x)) {
          const base = await runTraced(x.memory, name, ctx, undefined, maintenance, opts);
          // (with maintenance on, a read that also WRITES — the archive — maintains the index as H1-3 does; with it off, nothing touches it)
          if (maintenance === "off") expect(base.trace.some(s => s.includes(MI.MEMBER_INDEX_PREFIX)), name + " / " + label).toBe(false);
          for (const v of VALUES) {
            const got = await runTraced(x.memory, name, ctx, v, maintenance, opts);
            expect({ read: name, label, maintenance, value: v, ...got }).toEqual({ read: name, label, maintenance, value: v, ...base });
            compared++;
          }
        }
      }
    }
    expect(compared).toBe(2 * Object.keys(H.READS).length * 5 * VALUES.length);
    expect(classSpy).not.toHaveBeenCalled();
    expect(teacherSpy).not.toHaveBeenCalled();
  }, 240000);

  it("the teacher-wide student listing (no classId) is NEVER switched: the same trace and answer in off, shadow and on", async () => {
    const x = await world();
    const run = async (mode, sub) => {
      const copy = H.copySorted(x.memory);
      const t = traced(copy.container);
      const r = await H.withEnv({ MEMBER_INDEX_MAINTENANCE: "on", MEMBER_INDEX_READS: mode }, () => students.handler({ method: "GET", url: "https://x/api/manage-students", headers: { get: () => "" } }, H.depsOf(t.container, sub)));
      return { status: r.status, body: JSON.parse(JSON.stringify(r.jsonBody)), trace: t.trace };
    };
    for (const sub of [x.owned.ownerId, x.w.teacherIds.find(t => !/^t_[a-f0-9]{16}$/.test(t))]) {
      const off = await run(undefined, sub);
      expect(off.status).toBe(200);
      expect(off.body.students.length).toBeGreaterThan(0);
      for (const mode of ["shadow", "on"]) {
        const got = await run(mode, sub);
        expect({ mode, ...got }).toEqual({ mode, ...off });
        expect(got.trace.some(s => s.includes(MI.MEMBER_INDEX_PREFIX))).toBe(false);
      }
    }
  }, 120000);
});

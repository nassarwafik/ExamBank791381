import { describe, it, expect } from "vitest";
import { handler as manage } from "../src/functions/manage-assignments.js";
import { classEventPrefix, dedupeHash } from "../src/lib/notification-events.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// «واجب جديد» after a create that stopped half-way. An assignment created as published notifies its class once. The notification is
// written after the assignment's create-only write, so a process that stopped between the two (or a notification write that failed)
// left the assignment without its notification for good: a retry with the same request key answered «duplicate» and wrote nothing.
// The create now records the owed notification in an outbox record BEFORE the assignment is written, and the record is delivered
// (claimed, checked again, written, removed) by the request itself, by a retry with the same key, or by the teacher's next list.
// Fail-first: the first three cases run against 57f7303e (no outbox: the notification is never sent).
//
// A "process stop" is simulated by the storage itself: once the chosen write has committed, every later storage call of that
// request fails (a dead process writes nothing more), so no clean-up of the stopped request can run.
const AP = "platform/assignments/";
const OUT = "platform/assignment-notification-outbox/";
const EXAM = { title: "امتحان", sections: [{ id: "s1", gradingPolicy: "all", questions: [{ marks: 10 }] }] };
const KEY = "lq2x9a-k3j8f0zt";
const LEASE_PASSED = 31 * 1000;

function world() {
  return createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "الصف الأول", status: "active", active: true, ownerId: "teacher-a" },
    "platform/classes/shared.json": { classId: "shared", name: "صف مشترك", status: "active", active: true }   // pre-tenancy: no owner
  });
}

/** A request's view of storage that dies right after the first operation `when` accepts has committed. */
function mortal(ctx, when) {
  const base = ctx.container;
  const state = { dead: false };
  const die = () => { const e = new Error("process stopped"); e.code = "ProcessStopped"; throw e; };
  const after = (op, result) => { if (!state.dead && when(op)) state.dead = true; return result; };
  state.container = {
    getBlobClient(name) {
      const blob = base.getBlobClient(name);
      return {
        async download() { if (state.dead) die(); return blob.download(); },
        async deleteIfExists(options) { if (state.dead) die(); return after({ op: "delete", name }, await blob.deleteIfExists(options)); },
        getBlobLeaseClient(...args) { if (state.dead) die(); return blob.getBlobLeaseClient(...args); }
      };
    },
    getBlockBlobClient(name) {
      const blob = base.getBlockBlobClient(name);
      return {
        async upload(body, length, options = {}) {
          if (state.dead) die();
          const result = await blob.upload(body, length, options);
          const conditions = options.conditions || {};
          return after({ op: "upload", name, body: JSON.parse(String(body)), createOnly: conditions.ifNoneMatch === "*", ifMatch: conditions.ifMatch || null }, result);
        }
      };
    },
    listBlobsFlat(options) { if (state.dead) die(); return base.listBlobsFlat(options); }
  };
  return state;
}

const auth = sub => () => ({ ok: true, user: { sub, am: "multi-user" } });
const depsFor = (container, sub = "teacher-a", extra = {}) => ({ requireBuilderAuth: auth(sub), getContainer: () => container, container, recordAuditEvent: async () => {}, ...extra });
const BODY = { action: "create", classId: "c1", title: "واجب الأسبوع", examSnapshot: EXAM, publish: true, requestKey: KEY };
const createWith = (deps, body = {}) => manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ ...BODY, ...body }) }, deps);
const create = (ctx, body = {}, sub = "teacher-a", extra = {}) => createWith(depsFor(ctx.container, sub, extra), body);
const list = (ctx, sub = "teacher-a", extra = {}) => manage({ method: "GET", url: "https://x/api/assignments" }, depsFor(ctx.container, sub, extra));
const assignments = (ctx, classId = "c1") => ctx.names(AP).filter(n => n.endsWith(".json")).map(n => ctx.getJson(n)).filter(a => a && a.classId === classId);
const events = (ctx, classId = "c1") => ctx.names(classEventPrefix(classId)).filter(n => n.endsWith(".json")).map(n => ctx.getJson(n));
const outbox = ctx => ctx.names(OUT).filter(n => n.endsWith(".json"));
const later = ms => ({ now: () => Date.now() + ms });

/** Creates with a request that dies right after `when`; returns the stopped request's state. */
async function createThatStops(ctx, when, body = {}, sub = "teacher-a") {
  const m = mortal(ctx, when);
  await createWith(depsFor(m.container, sub), body).catch(() => null);   // the response is lost with the process
  expect(m.dead).toBe(true);
  return m;
}
const atAssignmentWrite = ({ op, name }) => op === "upload" && name.startsWith(AP);

describe("assignment create — the class notification survives a stop after the assignment was saved", () => {
  it("the process stops right after the assignment's create-only write: the retry with the same key notifies the class once", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    expect(assignments(ctx)).toHaveLength(1);
    expect(events(ctx)).toHaveLength(0);
    const again = await create(ctx);
    expect(again.status).toBe(200);
    expect(again.jsonBody.duplicate).toBe(true);
    expect(events(ctx)).toHaveLength(1);
    expect(events(ctx)[0]).toMatchObject({ type: "assignment_published", assignmentId: assignments(ctx)[0].assignmentId, assignmentTitle: "واجب الأسبوع" });
    const third = await create(ctx);
    expect(third.jsonBody.duplicate).toBe(true);
    expect(events(ctx)).toHaveLength(1);
  });

  it("the notification write fails after a successful create: the create still answers 200 and the retry notifies once", async () => {
    const ctx = world();
    let fail = true;
    const flaky = { recordNotificationEvent: async (...args) => { if (fail) { fail = false; throw Object.assign(new Error("storage unavailable"), { statusCode: 503 }); } const { recordEvent } = await import("../src/lib/notification-events.js"); return recordEvent(...args); } };
    const first = await create(ctx, {}, "teacher-a", flaky);
    expect(first.status).toBe(200);
    expect(first.jsonBody.duplicate).toBeUndefined();
    expect(events(ctx)).toHaveLength(0);
    const again = await create(ctx);
    expect(again.status).toBe(200);
    expect(again.jsonBody.duplicate).toBe(true);
    expect(events(ctx)).toHaveLength(1);
  });

  it("without any retry, the teacher's next list of assignments delivers the notification once", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    const r = await list(ctx);
    expect(r.status).toBe(200);
    expect(r.jsonBody.assignments).toHaveLength(1);
    expect(events(ctx)).toHaveLength(1);
    await list(ctx);
    expect(events(ctx)).toHaveLength(1);
  });
});

describe("assignment notification outbox — a stop at each step", () => {
  it("a create that completes leaves no outbox record and exactly one notification (the normal path)", async () => {
    const ctx = world();
    const r = await create(ctx);
    expect(r.status).toBe(200);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a stop after the published-index pointer and before the outbox record leaves no record and no assignment; the retry creates and notifies once", async () => {
    const ctx = world();
    await createThatStops(ctx, ({ op, name }) => op === "upload" && name.startsWith("platform/assignment-index/classes/"));
    expect(assignments(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
    const again = await create(ctx);
    expect(again.status).toBe(200);
    expect(assignments(ctx)).toHaveLength(1);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the outbox record is written before the assignment: a stop between them leaves a record and no assignment, and the retry creates and notifies once", async () => {
    const ctx = world();
    await createThatStops(ctx, ({ op, name }) => op === "upload" && name.startsWith(OUT));
    expect(assignments(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toHaveLength(1);
    expect(ctx.getJson(outbox(ctx)[0])).toMatchObject({ kind: "assignment_published", classId: "c1", state: "pending" });
    const again = await create(ctx);
    expect(again.status).toBe(200);
    expect(again.jsonBody.duplicate).toBeUndefined();
    expect(assignments(ctx)).toHaveLength(1);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a record whose assignment never appeared sends nothing; it is kept while its request may still be running and removed after that", async () => {
    const ctx = world();
    await createThatStops(ctx, ({ op, name }) => op === "upload" && name.startsWith(OUT));
    await list(ctx);
    expect(outbox(ctx)).toHaveLength(1);
    expect(ctx.getJson(outbox(ctx)[0]).state).toBe("pending");
    await list(ctx, "teacher-a", later(11 * 60 * 1000));
    expect(outbox(ctx)).toEqual([]);
    expect(events(ctx)).toHaveLength(0);
    expect(assignments(ctx)).toHaveLength(0);
  });

  it("a stop after the record was claimed and before the notification was written: a retry while the claim is fresh waits; after it expires the retry notifies once", async () => {
    const ctx = world();
    await createThatStops(ctx, ({ op, name, body }) => op === "upload" && name.startsWith(OUT) && body.state === "delivering");
    expect(assignments(ctx)).toHaveLength(1);
    expect(events(ctx)).toHaveLength(0);
    const soon = await create(ctx);
    expect(soon.status).toBe(200);
    expect(soon.jsonBody.duplicate).toBe(true);
    expect(events(ctx)).toHaveLength(0);
    const after = await create(ctx, {}, "teacher-a", later(LEASE_PASSED));
    expect(after.jsonBody.duplicate).toBe(true);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a stop after the notification was written and before the record was removed: the repair finds the notification and sends no second one", async () => {
    const ctx = world();
    await createThatStops(ctx, ({ op, name }) => op === "upload" && name.startsWith(classEventPrefix("c1")));
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toHaveLength(1);
    expect(ctx.getJson(outbox(ctx)[0]).state).toBe("delivering");
    await create(ctx, {}, "teacher-a", later(LEASE_PASSED));
    await list(ctx, "teacher-a", later(LEASE_PASSED));
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the same repair finds the notification among many newer class events (not only the newest twenty)", async () => {
    const ctx = world();
    await createThatStops(ctx, ({ op, name }) => op === "upload" && name.startsWith(classEventPrefix("c1")));
    // 30 other class notifications published after it (other assignments created normally in the same class)
    for (let i = 0; i < 30; i++) expect((await create(ctx, { requestKey: "other-key-" + String(i).padStart(4, "0"), title: "واجب " + i })).status).toBe(200);
    expect(events(ctx)).toHaveLength(31);
    await create(ctx, {}, "teacher-a", later(LEASE_PASSED));
    expect(events(ctx)).toHaveLength(31);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a notification whose write reported a failure but committed (a lost storage response) is found by the retry, never written twice", async () => {
    const ctx = world();
    const { recordEvent } = await import("../src/lib/notification-events.js");
    const lostResponse = { recordNotificationEvent: async (...args) => { await recordEvent(...args); throw Object.assign(new Error("connection reset"), { code: "ECONNRESET" }); } };
    const first = await create(ctx, {}, "teacher-a", lostResponse);
    expect(first.status).toBe(200);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toHaveLength(1);
    await create(ctx);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the record's removal fails after the notification was written: the next repair removes it without a second notification", async () => {
    const ctx = world();
    const { deleteBlobConditional } = await import("../src/lib/platform-storage.js");
    let fail = true;
    const flakyDelete = { deleteBlobConditional: async (c, name, etag) => { if (fail && name.startsWith(OUT)) { fail = false; throw Object.assign(new Error("timeout"), { statusCode: 500 }); } return deleteBlobConditional(c, name, etag); } };
    const first = await create(ctx, {}, "teacher-a", flakyDelete);
    expect(first.status).toBe(200);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toHaveLength(1);
    await list(ctx, "teacher-a", later(LEASE_PASSED));
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });
});

describe("assignment notification outbox — the repair checks again at delivery time", () => {
  it("the class was archived before the repair: nothing is sent and the record is removed", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    ctx.setJson("platform/classes/c1.json", { ...ctx.getJson("platform/classes/c1.json"), status: "archived", active: false });
    await list(ctx);
    expect(events(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the assignment was unpublished before the repair: nothing is sent; publishing it again notifies once through its own path and the repair adds nothing", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    const id = assignments(ctx)[0].assignmentId;
    const toDraft = await manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "setstatus", assignmentId: id, status: "draft" }) }, depsFor(ctx.container));
    expect(toDraft.status).toBe(200);
    const back = await manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "setstatus", assignmentId: id, status: "published" }) }, depsFor(ctx.container));
    expect(back.status).toBe(200);
    expect(events(ctx)).toHaveLength(1);
    await list(ctx);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the assignment is a draft at repair time: nothing is sent and the record is removed", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    const name = AP + assignments(ctx)[0].assignmentId + ".json";
    ctx.setJson(name, { ...ctx.getJson(name), status: "draft" });
    await list(ctx);
    expect(events(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the assignment was archived before the repair: nothing is sent", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    const id = assignments(ctx)[0].assignmentId;
    const r = await manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "archive", assignmentId: id }) }, depsFor(ctx.container));
    expect(r.status).toBe(200);
    await list(ctx);
    expect(events(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the assignment was deleted before the repair: nothing is sent, and the record is removed once its request can no longer be running", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    ctx.store.delete(AP + assignments(ctx)[0].assignmentId + ".json");
    await list(ctx);
    expect(events(ctx)).toHaveLength(0);
    await list(ctx, "teacher-a", later(11 * 60 * 1000));
    expect(events(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
  });

  it("the class moved to another teacher: neither teacher's list sends the notification", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    ctx.setJson("platform/classes/c1.json", { ...ctx.getJson("platform/classes/c1.json"), ownerId: "teacher-c" });
    await list(ctx, "teacher-a");
    await list(ctx, "teacher-c");
    expect(events(ctx)).toHaveLength(0);
  });

  it("in a shared class, only the teacher who created the assignment repairs it from the list (another teacher's list sends nothing)", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite, { classId: "shared" });
    await list(ctx, "teacher-b");
    expect(events(ctx, "shared")).toHaveLength(0);
    await list(ctx, "teacher-a");
    expect(events(ctx, "shared")).toHaveLength(1);
  });

  it("a pending notification older than the delivery limit is not sent late; its record is removed", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    await list(ctx, "teacher-a", later(8 * 24 * 60 * 60 * 1000));
    expect(events(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
  });
});

describe("assignment notification outbox — concurrency and compatibility", () => {
  it("two concurrent retries after a stop notify the class once", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    const [a, b] = await Promise.all([create(ctx), create(ctx)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a retry and a list at the same time notify the class once", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    await Promise.all([create(ctx), list(ctx), list(ctx)]);
    expect(events(ctx)).toHaveLength(1);
  });

  it("two concurrent first requests (a double click) still notify once and leave no record", async () => {
    const ctx = world();
    const [a, b] = await Promise.all([create(ctx), create(ctx)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(assignments(ctx)).toHaveLength(1);
    expect(events(ctx)).toHaveLength(1);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a delivered or repaired notification keeps the dedupe key the create always gave it (the assignment id and its stored creation time)", async () => {
    const ctx = world();
    await create(ctx, { requestKey: "first-key-0001" });
    await createThatStops(ctx, atAssignmentWrite, { requestKey: "second-key-0002", title: "واجب ثان" });
    await create(ctx, { requestKey: "second-key-0002", title: "واجب ثان" });
    const stored = assignments(ctx);
    expect(stored).toHaveLength(2);
    expect(events(ctx).map(e => e.dedupeKey).sort()).toEqual(stored.map(a => dedupeHash("published:create:" + a.assignmentId + ":" + a.createdAt)).sort());
  });

  it("a draft create writes no outbox record and no notification (pin)", async () => {
    const ctx = world();
    const r = await create(ctx, { publish: false });
    expect(r.status).toBe(200);
    expect(outbox(ctx)).toEqual([]);
    expect(events(ctx)).toHaveLength(0);
  });

  it("a create without a key (an older client) uses the same outbox: a stop after the write is repaired by the next list", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite, { requestKey: undefined });
    expect(assignments(ctx)).toHaveLength(1);
    await list(ctx);
    expect(events(ctx)).toHaveLength(1);
  });

  it("a published assignment stored before the outbox existed (no record) is never notified again by a list (pin)", async () => {
    const ctx = world();
    ctx.setJson(AP + "11111111-2222-3333-4444-555555555555.json", { assignmentId: "11111111-2222-3333-4444-555555555555", classId: "c1", title: "قديم", status: "published", createdBy: "teacher-a", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), examSnapshot: EXAM });
    const r = await list(ctx);
    expect(r.status).toBe(200);
    expect(events(ctx)).toHaveLength(0);
  });

  it("the list answers normally when the outbox cannot be read (the repair is secondary)", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite);
    const base = ctx.container;
    const broken = { ...base, listBlobsFlat(options) { if (String(options && options.prefix || "").startsWith(OUT)) throw Object.assign(new Error("unavailable"), { statusCode: 503 }); return base.listBlobsFlat(options); } };
    const r = await manage({ method: "GET", url: "https://x/api/assignments" }, depsFor(broken));
    expect(r.status).toBe(200);
    expect(r.jsonBody.assignments).toHaveLength(1);
    expect(events(ctx)).toHaveLength(0);
  });
});

// Review Fix 1 — rules the first campaign did not pin.
describe("assignment notification outbox — Review Fix 1", () => {
  it("the outbox record cannot be written (a storage error): the create is refused (500, the Arabic retry message) and nothing is created; the retry creates and notifies once", async () => {
    const ctx = world();
    const { uploadJsonConditional } = await import("../src/lib/platform-storage.js");
    let fail = true;
    const flaky = { uploadJsonConditional: async (c, name, value, etag) => { if (fail && name.startsWith(OUT)) { fail = false; throw Object.assign(new Error("server busy"), { statusCode: 503 }); } return uploadJsonConditional(c, name, value, etag); } };
    const r = await create(ctx, {}, "teacher-a", flaky);
    expect(r.status).toBe(500);
    expect(r.jsonBody).toEqual({ ok: false, error: "تعذر تنفيذ إجراء الواجب حاليًا." });
    expect(assignments(ctx)).toHaveLength(0);
    expect(events(ctx)).toHaveLength(0);
    expect(outbox(ctx)).toEqual([]);
    const again = await create(ctx);
    expect(again.status).toBe(200);
    expect(again.jsonBody.duplicate).toBeUndefined();
    expect(assignments(ctx)).toHaveLength(1);
    expect(events(ctx)).toHaveLength(1);
  });

  it("the outbox record stays contended: the create is refused (503, the Arabic conflict message) and no assignment is written", async () => {
    const ctx = world();
    const { uploadJsonConditional } = await import("../src/lib/platform-storage.js");
    // Every write of the record meets another writer (create-only and compare-and-set alike), and the record it reads is old.
    const contended = {
      uploadJsonConditional: async (c, name, value, etag) => { if (name.startsWith(OUT)) throw Object.assign(new Error("exists"), { statusCode: 409, code: "BlobAlreadyExists" }); return uploadJsonConditional(c, name, value, etag); },
      downloadJsonWithEtagOrNull: async () => ({ value: { recordedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString() }, etag: "etag-other" })
    };
    const r = await create(ctx, {}, "teacher-a", contended);
    expect(r.status).toBe(503);
    expect(r.jsonBody).toEqual({ ok: false, error: "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى." });
    expect(assignments(ctx)).toHaveLength(0);
    expect(events(ctx)).toHaveLength(0);
  });

  it("a shared class later given to another teacher by the server's legacy owner setting is out of the creator's space: neither list sends", async () => {
    const ctx = world();
    await createThatStops(ctx, atAssignmentWrite, { classId: "shared" }, "teacher-b");
    expect(assignments(ctx, "shared")).toHaveLength(1);
    const previous = process.env.LEGACY_DATA_OWNER;
    process.env.LEGACY_DATA_OWNER = "teacher-a";
    try {
      await list(ctx, "teacher-b");
      await list(ctx, "teacher-a");
    } finally {
      if (previous === undefined) delete process.env.LEGACY_DATA_OWNER; else process.env.LEGACY_DATA_OWNER = previous;
    }
    expect(events(ctx, "shared")).toHaveLength(0);
    expect(outbox(ctx)).toHaveLength(1);
  });

  it("one list delivers at most three owed notifications; the next list continues, each exactly once", async () => {
    const ctx = world();
    for (let i = 0; i < 5; i++) await createThatStops(ctx, atAssignmentWrite, { requestKey: "bounded-key-" + i, title: "واجب " + i });
    expect(assignments(ctx)).toHaveLength(5);
    await list(ctx);
    expect(events(ctx)).toHaveLength(3);
    await list(ctx);
    expect(events(ctx)).toHaveLength(5);
    expect(new Set(events(ctx).map(e => e.assignmentId)).size).toBe(5);
    expect(outbox(ctx)).toEqual([]);
  });

  it("a push service that never answers holds the teacher's list for the list's push budget, not per delivery; the events are stored first", async () => {
    const { LIST_PUSH_BUDGET_MS } = await import("../src/lib/assignment-notification-outbox.js");
    const ctx = world();
    for (let i = 0; i < 3; i++) await createThatStops(ctx, atAssignmentWrite, { requestKey: "hanging-push-" + i, title: "واجب " + i });
    const pushes = [];
    const bound = 3500;                                    // the list's push budget (2 s, below) plus 1.5 s for everything else
    let timer;
    const late = new Promise(resolve => { timer = setTimeout(() => resolve("late"), bound); });
    const r = await Promise.race([list(ctx, "teacher-a", { pushForEvent: event => { pushes.push(event); return new Promise(() => {}); } }), late]);
    clearTimeout(timer);
    expect(r, "the list did not answer within " + bound + " ms (before: up to 8 s per delivery, 24 s for these three)").not.toBe("late");
    expect(r.status).toBe(200);
    expect(pushes).toHaveLength(3);                        // every push was started
    expect(events(ctx)).toHaveLength(3);
    expect(outbox(ctx)).toEqual([]);
    expect(LIST_PUSH_BUDGET_MS).toBeLessThanOrEqual(2000);
  }, 20000);
});

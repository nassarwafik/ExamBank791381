import { describe, it, expect, vi } from "vitest";
import { handler as manage } from "../src/functions/manage-assignments.js";
import { classEventPrefix } from "../src/lib/notification-events.js";
import { readLibraryCatalog } from "../src/lib/exam-library-store.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Creating an assignment twice from one submission (a retry after a lost response, a double click) made two assignments in the
// same class. A create request now carries the wizard's `requestKey`, the same pattern as class creation (D3) and tutoring lessons:
// the assignment id is derived from (teacher, class, key) and stored with a create-only write, so a repeat — sequential or
// concurrent — answers with the SAME assignment, writes nothing and notifies nothing. The same key reused with different values is
// refused (409 REQUEST_KEY_CONFLICT), never answered with an assignment the teacher did not ask for. Without a key (older clients)
// every request creates its own assignment, as before.
// Fail-first: run against a37fd35b (the key is ignored: every request creates a new assignment).
const AP = "platform/assignments/";
const EXAM = { title: "امتحان", sections: [{ id: "s1", gradingPolicy: "all", questions: [{ marks: 10 }] }] };
const KEY = "lq2x9a-k3j8f0zt";
function world() {
  return createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "الصف الأول", status: "active", active: true, ownerId: "teacher-a" },
    "platform/classes/c2.json": { classId: "c2", name: "الصف الثاني", status: "active", active: true, ownerId: "teacher-a" },
    "platform/classes/cb.json": { classId: "cb", name: "صف المعلم ب", status: "active", active: true, ownerId: "teacher-b" },
    "platform/classes/shared.json": { classId: "shared", name: "صف مشترك", status: "active", active: true }   // pre-tenancy: no owner
  });
}
const deps = (ctx, sub) => ({ requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }), getContainer: () => ctx.container, container: ctx.container, recordAuditEvent: async () => {} });
const create = (ctx, body = {}, sub = "teacher-a") => manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "create", classId: "c1", title: "واجب الأسبوع", examSnapshot: EXAM, publish: true, ...body }) }, deps(ctx, sub));
const assignments = (ctx, classId) => ctx.names(AP).map(n => ctx.getJson(n)).filter(a => !classId || a.classId === classId);
const published = (ctx, classId = "c1") => ctx.names(classEventPrefix(classId)).filter(n => n.endsWith(".json")).length;

describe("assignment create — one submission creates one assignment per class", () => {
  it("a retry with the same key (the first response was lost) returns the same assignment and creates, writes and notifies nothing more", async () => {
    const ctx = world();
    const first = await create(ctx, { requestKey: KEY });
    expect(first.status).toBe(200);
    const id = first.jsonBody.assignment.assignmentId;
    const stored = JSON.stringify(ctx.getJson(AP + id + ".json"));
    const again = await create(ctx, { requestKey: KEY });
    expect(again.status).toBe(200);
    expect(again.jsonBody.assignment.assignmentId).toBe(id);
    expect(again.jsonBody.duplicate).toBe(true);
    expect(again.jsonBody.assignment).toEqual(first.jsonBody.assignment);
    expect(assignments(ctx, "c1")).toHaveLength(1);
    expect(JSON.stringify(ctx.getJson(AP + id + ".json"))).toBe(stored);
    expect(published(ctx)).toBe(1);
  });

  it("two concurrent requests with the same key (a double click) create one assignment", async () => {
    const ctx = world();
    const [a, b] = await Promise.all([create(ctx, { requestKey: KEY }), create(ctx, { requestKey: KEY })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.jsonBody.assignment.assignmentId).toBe(b.jsonBody.assignment.assignmentId);
    expect(assignments(ctx, "c1")).toHaveLength(1);
    expect(published(ctx)).toBe(1);
  });

  it("two concurrent requests that both find no assignment before either writes it still create one (the create-only write decides)", async () => {
    const ctx = world();
    // Both requests' first read of the assignment is held until the other has made it too: neither sees the other's write, so only
    // the create-only write can keep the second one from replacing the first.
    const base = ctx.container, held = [];
    let reads = 0;
    const container = { ...base, getBlobClient(name) {
      const blob = base.getBlobClient(name);
      if (!name.startsWith(AP) || ++reads > 2) return blob;
      return { ...blob, async download() { await new Promise(release => { held.push(release); if (held.length === 2) held.forEach(r => r()); }); return blob.download(); } };
    } };
    const racing = { ...deps(ctx, "teacher-a"), getContainer: () => container, container };
    const send = () => manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "create", classId: "c1", title: "واجب الأسبوع", examSnapshot: EXAM, publish: true, requestKey: KEY }) }, racing);
    const [a, b] = await Promise.all([send(), send()]);
    expect(reads).toBeGreaterThanOrEqual(2);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.jsonBody.assignment.assignmentId).toBe(b.jsonBody.assignment.assignmentId);
    expect([a.jsonBody.duplicate, b.jsonBody.duplicate].filter(Boolean)).toEqual([true]);   // exactly one of them created it
    expect(assignments(ctx, "c1")).toHaveLength(1);
    expect(published(ctx)).toBe(1);
  });

  it("a race whose two requests carry different creation times still notifies the class once (the notification follows the winning write)", async () => {
    const ctx = world();
    // The class notification's dedupe key holds the creation time, so two requests created in the same millisecond would merge two
    // notifications into one by accident. Here the second request starts only once the first is held at its read of the assignment
    // (its creation time already taken), with the clock one second later: a notification sent by a request that did not create the
    // assignment would be a second one.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2027-01-05T08:00:00.000Z"));
      const base = ctx.container, held = [];
      let reads = 0, firstHeld;
      const firstArrived = new Promise(r => { firstHeld = r; });
      const container = { ...base, getBlobClient(name) {
        const blob = base.getBlobClient(name);
        if (!name.startsWith(AP) || ++reads > 2) return blob;
        return { ...blob, async download() { await new Promise(release => { held.push(release); if (held.length === 1) firstHeld(); if (held.length === 2) held.forEach(r => r()); }); return blob.download(); } };
      } };
      const racing = { ...deps(ctx, "teacher-a"), getContainer: () => container, container };
      const send = () => manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "create", classId: "c1", title: "واجب الأسبوع", examSnapshot: EXAM, publish: true, requestKey: KEY }) }, racing);
      const a = send();
      await firstArrived;
      vi.setSystemTime(new Date("2027-01-05T08:00:01.000Z"));
      const [ra, rb] = await Promise.all([a, send()]);
      expect([ra.status, rb.status]).toEqual([200, 200]);
      expect([ra.jsonBody.duplicate, rb.jsonBody.duplicate].filter(Boolean)).toEqual([true]);
      expect(assignments(ctx, "c1")).toHaveLength(1);
      expect(published(ctx)).toBe(1);
    } finally { vi.useRealTimers(); }
  });

  it("the same key for another class (one wizard submission, one copy per class) is another assignment", async () => {
    const ctx = world();
    const a = await create(ctx, { requestKey: KEY });
    const b = await create(ctx, { requestKey: KEY, classId: "c2" });
    expect(b.status).toBe(200);
    expect(b.jsonBody.duplicate).toBeUndefined();
    expect(b.jsonBody.assignment.classId).toBe("c2");
    expect(b.jsonBody.assignment.assignmentId).not.toBe(a.jsonBody.assignment.assignmentId);
    expect(assignments(ctx, "c1")).toHaveLength(1);
    expect(assignments(ctx, "c2")).toHaveLength(1);
  });

  it("another teacher's identical key in a shared class is another assignment (never the first teacher's)", async () => {
    const ctx = world();
    const a = await create(ctx, { requestKey: KEY, classId: "shared" }, "teacher-a");
    const b = await create(ctx, { requestKey: KEY, classId: "shared" }, "teacher-b");
    expect(b.status).toBe(200);
    expect(b.jsonBody.duplicate).toBeUndefined();
    expect(b.jsonBody.assignment.assignmentId).not.toBe(a.jsonBody.assignment.assignmentId);
    expect(ctx.getJson(AP + b.jsonBody.assignment.assignmentId + ".json").createdBy).toBe("teacher-b");
    expect(assignments(ctx, "shared")).toHaveLength(2);
  });

  // Every value the request digest covers (manage-assignments.js create): one change each. The class and the library item are covered
  // by the scope and library cases. A 409 never carries the existing assignment (nothing of it leaves the server).
  const FIRST = { requestKey: KEY, dueAt: "2027-01-10T10:00:00.000Z" };
  const CHANGES = [
    ["title", { title: "عنوان آخر" }],
    ["instructions", { instructions: "اقرأ الأسئلة جيدًا" }],
    ["openAt", { openAt: "2027-01-01T10:00:00.000Z" }],
    ["dueAt", { dueAt: "2027-01-11T10:00:00.000Z" }],
    ["maxAttempts", { maxAttempts: 3 }],
    ["durationMinutes", { durationMinutes: 30 }],
    ["attemptPolicy", { attemptPolicy: "strict" }],
    ["resultsRelease", { resultsRelease: "manual" }],
    ["latePolicy", { latePolicy: { windowHours: 24, deductionPercent: 10 } }],
    ["assignmentType", { assignmentType: "quiz" }],
    ["publish", { publish: false }],
    ["examSnapshot", { examSnapshot: { ...EXAM, sections: [{ id: "s1", gradingPolicy: "all", questions: [{ marks: 5 }] }] } }]
  ];
  it.each(CHANGES)("the same key with another %s is refused (409 REQUEST_KEY_CONFLICT): nothing is created, changed or disclosed", async (_field, change) => {
    const ctx = world();
    const first = await create(ctx, FIRST);
    expect(first.status).toBe(200);
    const id = first.jsonBody.assignment.assignmentId;
    const stored = JSON.stringify(ctx.getJson(AP + id + ".json"));
    const r = await create(ctx, { ...FIRST, ...change });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(409);
    expect(r.jsonBody).toEqual({ ok: false, code: "REQUEST_KEY_CONFLICT", error: expect.any(String) });
    expect(JSON.stringify(r.jsonBody)).not.toContain(id);
    expect(assignments(ctx)).toHaveLength(1);
    expect(JSON.stringify(ctx.getJson(AP + id + ".json"))).toBe(stored);
    expect(published(ctx)).toBe(1);
  });

  it("a repeat whose exam snapshot arrives with its keys in another order is the same request (pin)", async () => {
    const ctx = world();
    const first = await create(ctx, FIRST);
    const reordered = { sections: [{ questions: [{ marks: 10 }], gradingPolicy: "all", id: "s1" }], title: "امتحان" };
    const again = await create(ctx, { ...FIRST, examSnapshot: reordered });
    expect(again.status).toBe(200);
    expect(again.jsonBody.duplicate).toBe(true);
    expect(again.jsonBody.assignment.assignmentId).toBe(first.jsonBody.assignment.assignmentId);
  });

  it("a library assignment (by reference) is the same request only for the same library item", async () => {
    const ctx = world();
    const [item, other] = readLibraryCatalog().map(e => e.libraryItemId);
    const single = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher" } }), getContainer: () => ctx.container, container: ctx.container, recordAuditEvent: async () => {} };
    const lib = itemId => manage({ method: "POST", url: "https://x/api/assignments", json: async () => ({ action: "create", classId: "shared", title: "واجب", publish: true, libraryRef: { itemId }, requestKey: KEY }) }, single);
    const first = await lib(item);
    expect(first.status).toBe(200);
    const again = await lib(item);
    expect(again.jsonBody.duplicate).toBe(true);
    expect(again.jsonBody.assignment.assignmentId).toBe(first.jsonBody.assignment.assignmentId);
    const changed = await lib(other);
    expect(changed.status).toBe(409);
    expect(changed.jsonBody.code).toBe("REQUEST_KEY_CONFLICT");
    expect(assignments(ctx, "shared")).toHaveLength(1);
  });

  it("a true replay after the class was archived is refused like any create (400), and nothing of the assignment is returned", async () => {
    const ctx = world();
    const first = await create(ctx, { requestKey: KEY });
    expect(first.status).toBe(200);
    ctx.setJson("platform/classes/c1.json", { ...ctx.getJson("platform/classes/c1.json"), status: "archived", active: false });
    const r = await create(ctx, { requestKey: KEY });
    expect(r.status).toBe(400);
    expect(r.jsonBody.ok).toBe(false);
    expect(r.jsonBody.assignment).toBeUndefined();
    expect(r.jsonBody.duplicate).toBeUndefined();
    expect(JSON.stringify(r.jsonBody)).not.toContain(first.jsonBody.assignment.assignmentId);
    expect(assignments(ctx, "c1")).toHaveLength(1);
  });

  it("a true replay after the class moved to another teacher is refused like any create (400), and nothing of the assignment is returned", async () => {
    const ctx = world();
    const first = await create(ctx, { requestKey: KEY });
    expect(first.status).toBe(200);
    ctx.setJson("platform/classes/c1.json", { ...ctx.getJson("platform/classes/c1.json"), ownerId: "teacher-c" });
    const r = await create(ctx, { requestKey: KEY });
    expect(r.status).toBe(400);
    expect(r.jsonBody.assignment).toBeUndefined();
    expect(r.jsonBody.duplicate).toBeUndefined();
    expect(JSON.stringify(r.jsonBody)).not.toContain(first.jsonBody.assignment.assignmentId);
    expect(assignments(ctx, "c1")).toHaveLength(1);
  });

  it("the same key sent by another teacher for a class that is not theirs is refused «not found» like any create (pin)", async () => {
    const ctx = world();
    await create(ctx, { requestKey: KEY, classId: "cb" }, "teacher-b");
    const r = await create(ctx, { requestKey: KEY, classId: "cb" }, "teacher-a");
    expect(r.status).toBe(400);
    expect(r.jsonBody.assignment).toBeUndefined();
    expect(assignments(ctx, "cb")).toHaveLength(1);
  });

  it("a malformed key is refused (400) and nothing is stored", async () => {
    const ctx = world();
    for (const requestKey of ["short", "../../users/x1", "a b c d e f g h", 12345678, { k: 1 }, ""]) {
      const r = await create(ctx, { requestKey });
      expect(r.status, JSON.stringify(requestKey)).toBe(400);
      expect(r.jsonBody.code).toBe("REQUEST_KEY_INVALID");
    }
    expect(assignments(ctx)).toEqual([]);
    expect(published(ctx)).toBe(0);
  });

  it("without a key (an older client) each request still creates its own assignment (pin)", async () => {
    const ctx = world();
    const a = await create(ctx, {});
    const b = await create(ctx, { requestKey: null });
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.jsonBody.assignment.assignmentId).not.toBe(b.jsonBody.assignment.assignmentId);
    expect(assignments(ctx, "c1")).toHaveLength(2);
  });
});

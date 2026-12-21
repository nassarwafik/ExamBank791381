import { describe, it, expect } from "vitest";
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

  it("the same key with different values is refused (409 REQUEST_KEY_CONFLICT): nothing is created or changed", async () => {
    const ctx = world();
    const first = await create(ctx, { requestKey: KEY });
    const id = first.jsonBody.assignment.assignmentId;
    const stored = JSON.stringify(ctx.getJson(AP + id + ".json"));
    for (const change of [{ title: "عنوان آخر" }, { publish: false }, { maxAttempts: 3 }, { dueAt: "2027-01-10T10:00:00.000Z" }, { examSnapshot: { ...EXAM, sections: [{ id: "s1", gradingPolicy: "all", questions: [{ marks: 5 }] }] } }]) {
      const r = await create(ctx, { requestKey: KEY, ...change });
      expect(r.status, JSON.stringify(change)).toBe(409);
      expect(r.jsonBody.code).toBe("REQUEST_KEY_CONFLICT");
      expect(r.jsonBody.ok).toBe(false);
    }
    expect(assignments(ctx)).toHaveLength(1);
    expect(JSON.stringify(ctx.getJson(AP + id + ".json"))).toBe(stored);
    expect(published(ctx)).toBe(1);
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

  it("a replay is refused like any request where the teacher may not act: another teacher's class stays «not found» (pin)", async () => {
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

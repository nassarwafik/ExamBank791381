import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

// The outbox's delivery rules one at a time (lib/assignment-notification-outbox.js), and the list's repair for a managed teacher whose
// access changed. New behaviour (not fail-first: the module did not exist before); the fail-first proof is
// assignment-notification-outbox.test.js.
const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "outbox-test-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
delete process.env.BUILDER_SESSION_SECRET;
delete process.env.BUILDER_USERS;
delete process.env.BUILDER_USER_CODE;
delete process.env.BUILDER_SESSION_VERSION;
delete process.env.LEGACY_DATA_OWNER;

const outboxLib = await import("../src/lib/assignment-notification-outbox.js");
const { recordAssignmentNotificationOwed, deliverAssignmentPublished, outboxName, CLAIM_TTL_MS, SCAN_LIMIT } = outboxLib;
const { recordEvent, classEventPrefix } = await import("../src/lib/notification-events.js");
const { handler: manage } = await import("../src/functions/manage-assignments.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../src/lib/identity/teacher-token.js");
const { buildRevision, revisionName } = await import("../src/lib/access/revisions.js");
const { ACCESS_CONTROL_DOC } = await import("../src/lib/access/access-mode.js");
const { resetRevisionCache } = cjs("../src/lib/access/revisions.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");

const AID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const NAME = outboxName("c1", AID);
const events = (ctx, classId = "c1") => ctx.names(classEventPrefix(classId)).filter(n => n.endsWith(".json")).map(n => ctx.getJson(n));
function world({ assignment = {}, classroom = {} } = {}) {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "الصف الأول", status: "active", active: true, ownerId: "teacher-a", ...classroom },
    ["platform/assignments/" + AID + ".json"]: { assignmentId: AID, classId: "c1", title: "واجب", status: "published", createdBy: "teacher-a", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...assignment }
  });
  return ctx;
}
const owe = ctx => recordAssignmentNotificationOwed(ctx.container, { classId: "c1", assignmentId: AID, classOwnerId: "teacher-a" });
const deliver = (ctx, options = { repair: true }, deps = {}) => deliverAssignmentPublished(ctx.container, { classId: "c1", assignmentId: AID }, options, deps);

describe("assignment notification outbox — delivery rules", () => {
  it("the record holds identifiers only (no title, no content) and starts pending", async () => {
    const ctx = world();
    await owe(ctx);
    const record = ctx.getJson(NAME);
    expect(Object.keys(record).sort()).toEqual(["assignmentId", "attempts", "classId", "classOwnerId", "kind", "recordedAt", "schemaVersion", "state"]);
    expect(record).toMatchObject({ kind: "assignment_published", classId: "c1", assignmentId: AID, classOwnerId: "teacher-a", state: "pending", attempts: 0 });
  });

  it("delivers once, removes the record, and a second delivery finds nothing to do", async () => {
    const ctx = world();
    await owe(ctx);
    expect((await deliver(ctx)).status).toBe("delivered");
    expect(ctx.has(NAME)).toBe(false);
    expect((await deliver(ctx)).status).toBe("none");
    expect(events(ctx)).toHaveLength(1);
    expect(events(ctx)[0]).toMatchObject({ type: "assignment_published", assignmentId: AID, scope: "class" });
  });

  it("the class's owner changed since the create: cancelled, nothing sent", async () => {
    const ctx = world({ classroom: { ownerId: "teacher-c" } });
    await owe(ctx);
    expect(await deliver(ctx)).toEqual({ status: "cancelled", reason: "class_owner_changed" });
    expect(events(ctx)).toHaveLength(0);
    expect(ctx.has(NAME)).toBe(false);
  });

  it("the class was archived (status or the older active flag): cancelled, nothing sent", async () => {
    for (const classroom of [{ status: "archived" }, { active: false }]) {
      const ctx = world({ classroom });
      await owe(ctx);
      expect(await deliver(ctx)).toEqual({ status: "cancelled", reason: "class_archived" });
      expect(events(ctx)).toHaveLength(0);
    }
  });

  it("the class no longer exists: cancelled, nothing sent", async () => {
    const ctx = world();
    ctx.store.delete("platform/classes/c1.json");
    await owe(ctx);
    expect(await deliver(ctx)).toEqual({ status: "cancelled", reason: "class_missing" });
    expect(events(ctx)).toHaveLength(0);
  });

  it("the assignment is now in another class than its record: cancelled, nothing sent anywhere", async () => {
    const ctx = world({ assignment: { classId: "c2" } });
    await owe(ctx);
    expect(await deliver(ctx)).toEqual({ status: "cancelled", reason: "class_mismatch" });
    expect(events(ctx)).toHaveLength(0);
    expect(ctx.names("platform/notifications/")).toEqual([]);
  });

  it("the repairing teacher is not allowed: nothing sent and the record stays owed (pending) for someone who is", async () => {
    const ctx = world();
    await owe(ctx);
    expect((await deliver(ctx, { repair: true, allow: async () => false })).status).toBe("not_allowed");
    expect(events(ctx)).toHaveLength(0);
    expect(ctx.getJson(NAME).state).toBe("pending");
    expect((await deliver(ctx, { repair: true, allow: async () => true })).status).toBe("delivered");
    expect(events(ctx)).toHaveLength(1);
  });

  it("a fresh claim of another deliverer is respected; an expired one is taken over", async () => {
    const ctx = world();
    await owe(ctx);
    ctx.setJson(NAME, { ...ctx.getJson(NAME), state: "delivering", claimedAt: new Date().toISOString() });
    expect((await deliver(ctx)).status).toBe("in_progress");
    expect(events(ctx)).toHaveLength(0);
    expect((await deliver(ctx, { repair: false }, { now: () => Date.now() + CLAIM_TTL_MS + 1000 })).status).toBe("delivered");
    expect(events(ctx)).toHaveLength(1);
  });

  it("a record that is not an assignment notification record, or names other ids, is left alone and sends nothing", async () => {
    const ctx = world();
    ctx.setJson(NAME, { schemaVersion: 1, kind: "something_else", classId: "c1", assignmentId: AID, state: "pending" });
    expect((await deliver(ctx)).status).toBe("invalid");
    ctx.setJson(NAME, { schemaVersion: 1, kind: "assignment_published", classId: "c9", assignmentId: AID, state: "pending" });
    expect((await deliver(ctx)).status).toBe("invalid");
    expect(events(ctx)).toHaveLength(0);
    expect(ctx.has(NAME)).toBe(true);
  });

  it("when more class notifications than the search limit came after the assignment, the repair cannot prove it was never sent and sends nothing", async () => {
    const ctx = world();
    await owe(ctx);
    for (let i = 0; i <= SCAN_LIMIT; i++) await recordEvent(ctx.container, { scope: "class", classId: "c1", type: "learning_module_published", dedupeKey: "m" + i, data: { courseId: "course1", moduleId: "m" + i } });
    expect(await deliver(ctx)).toEqual({ status: "cancelled", reason: "history_too_long" });
    expect(events(ctx).filter(e => e.type === "assignment_published")).toHaveLength(0);
  });

  it("the create's own first delivery (not a repair) does not search the stream, and a storage failure leaves the record owed", async () => {
    const ctx = world();
    await owe(ctx);
    const failing = { recordNotificationEvent: async () => { throw Object.assign(new Error("unavailable"), { statusCode: 503 }); } };
    expect((await deliver(ctx, { repair: false }, failing)).status).toBe("failed");
    expect(ctx.getJson(NAME).state).toBe("pending");
    expect(events(ctx)).toHaveLength(0);
  });

  it("an existing record is kept (never reset) when the same create records it again", async () => {
    const ctx = world();
    await owe(ctx);
    ctx.setJson(NAME, { ...ctx.getJson(NAME), state: "delivering", claimedAt: new Date().toISOString(), attempts: 1 });
    expect(await owe(ctx)).toEqual({ created: false });
    expect(ctx.getJson(NAME)).toMatchObject({ state: "delivering", attempts: 1 });
  });
});

// The list's repair for a MANAGED teacher (the owner's accounts) is evaluated like the create itself: a teacher who may no longer
// create assignments repairs nothing, even their own (fail closed), while enforcing.
const SARA = "t_00112233445566aa";
function managed({ denies = [] } = {}) {
  resetRevisionCache(); resetOperatorGateCache();
  const mem = world({ assignment: { createdBy: SARA }, classroom: { ownerId: SARA } });
  const { revision } = buildRevision({ accountId: SARA, presetId: "full-teaching", presetVersion: 1, denies, createdBy: "owner:x" });
  mem.setJson(revisionName(revision.revisionId), revision);
  mem.setJson(teacherAccountName(SARA), { schemaVersion: 1, accountId: SARA, role: "teacher", username: "t.sara", displayName: "سارة", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [], accessRevisionId: revision.revisionId, accessPreset: { id: "full-teaching", version: 1 } });
  mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
  const token = recordedManagedToken(mem, { accountId: SARA, sid: newTeacherSessionId(), authVersion: 1 }, { nowMs: Date.now() }).token;
  const headers = { "x-builder-token": token };
  const list = () => manage({ method: "GET", url: "https://x/api/assignments", params: {}, headers: { get: k => headers[String(k).toLowerCase()] ?? null } }, { getContainer: () => mem.container, recordAuditEvent: async () => {} });
  return { mem, list };
}

describe("assignment notification outbox — the list of a managed teacher", () => {
  it("a managed teacher who may create assignments repairs their own owed notification from the list", async () => {
    const { mem, list } = managed();
    await recordAssignmentNotificationOwed(mem.container, { classId: "c1", assignmentId: AID, classOwnerId: SARA });
    const r = await list();
    expect(r.status).toBe(200);
    expect(events(mem)).toHaveLength(1);
  });

  it("a managed teacher who lost the right to create assignments sees the list but repairs nothing (the record stays owed)", async () => {
    const { mem, list } = managed({ denies: ["assignments.assignment.create", "assignments.ready.assign"] });
    await recordAssignmentNotificationOwed(mem.container, { classId: "c1", assignmentId: AID, classOwnerId: SARA });
    const r = await list();
    expect(r.status).toBe(200);
    expect(events(mem)).toHaveLength(0);
    expect(mem.getJson(NAME).state).toBe("pending");
  });
});

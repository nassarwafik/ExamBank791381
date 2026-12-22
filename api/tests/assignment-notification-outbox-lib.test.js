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
const { recordAssignmentNotificationOwed, deliverAssignmentPublished, repairOwedAssignmentNotifications, outboxName, publishedCreateKey, CLAIM_TTL_MS, ORPHAN_AFTER_MS, SCAN_LIMIT, MAX_EXAMINED_PER_LIST } = outboxLib;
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
function managed({ denies = [], mode = "enforce" } = {}) {
  resetRevisionCache(); resetOperatorGateCache();
  const mem = world({ assignment: { createdBy: SARA }, classroom: { ownerId: SARA } });
  const { revision } = buildRevision({ accountId: SARA, presetId: "full-teaching", presetVersion: 1, denies, createdBy: "owner:x" });
  mem.setJson(revisionName(revision.revisionId), revision);
  mem.setJson(teacherAccountName(SARA), { schemaVersion: 1, accountId: SARA, role: "teacher", username: "t.sara", displayName: "سارة", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [], accessRevisionId: revision.revisionId, accessPreset: { id: "full-teaching", version: 1 } });
  mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode });
  const token = recordedManagedToken(mem, { accountId: SARA, sid: newTeacherSessionId(), authVersion: 1 }, { nowMs: Date.now() }).token;
  const headers = { "x-builder-token": token };
  const warnings = [];
  const obs = { logWarn: (name, data) => warnings.push({ name, data }), logInfo() {}, logError() {} };
  const list = () => manage({ method: "GET", url: "https://x/api/assignments", params: {}, headers: { get: k => headers[String(k).toLowerCase()] ?? null } }, { getContainer: () => mem.container, recordAuditEvent: async () => {} }, obs);
  return { mem, list, warnings, revisionId: revision.revisionId };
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

// Review Fix 1 — the list's capability question fails closed in OBSERVE mode too: there «would deny» and «could not decide» still
// answer allowed:true (the request itself is never refused while observing), so only the decision tells them apart.
describe("assignment notification outbox — the list of a managed teacher while the access mode only observes", () => {
  it("«would deny» (the create capabilities withdrawn, observe mode): the list answers 200, sends nothing, and the record stays owed", async () => {
    const { mem, list } = managed({ mode: "observe", denies: ["assignments.assignment.create", "assignments.ready.assign"] });
    await recordAssignmentNotificationOwed(mem.container, { classId: "c1", assignmentId: AID, classOwnerId: SARA });
    const r = await list();
    expect(r.status).toBe(200);
    expect(events(mem)).toHaveLength(0);
    expect(mem.getJson(NAME).state).toBe("pending");
  });

  it("«could not decide» (the teacher's access revision cannot be read, observe mode): sends nothing, the record stays owed", async () => {
    const { mem, list, revisionId } = managed({ mode: "observe" });
    mem.store.delete(revisionName(revisionId));
    resetRevisionCache();
    await recordAssignmentNotificationOwed(mem.container, { classId: "c1", assignmentId: AID, classOwnerId: SARA });
    const r = await list();
    expect(r.status).toBe(200);
    expect(events(mem)).toHaveLength(0);
    expect(mem.getJson(NAME).state).toBe("pending");
  });

  it("allowed in observe mode: the list repairs", async () => {
    const { mem, list } = managed({ mode: "observe" });
    await recordAssignmentNotificationOwed(mem.container, { classId: "c1", assignmentId: AID, classOwnerId: SARA });
    expect((await list()).status).toBe(200);
    expect(events(mem)).toHaveLength(1);
  });

  it("the repair's capability question writes no access warning for a list that was not refused", async () => {
    const { mem, list, warnings } = managed({ mode: "observe", denies: ["assignments.assignment.create", "assignments.ready.assign"] });
    await recordAssignmentNotificationOwed(mem.container, { classId: "c1", assignmentId: AID, classOwnerId: SARA });
    await list();
    const before = warnings.filter(w => w.name.startsWith("access."));
    // The GET's own capability (assignments.assignment.view) is granted: any access warning would come from the repair's question.
    expect(before).toEqual([]);
  });
});

describe("assignment notification outbox — Review Fix 1 boundaries", () => {
  it("exactly SCAN_LIMIT newer class notifications: the whole stream was searched, so the owed notification is sent once", async () => {
    const ctx = world();
    await owe(ctx);
    for (let i = 0; i < SCAN_LIMIT; i++) await recordEvent(ctx.container, { scope: "class", classId: "c1", type: "learning_module_published", dedupeKey: "x" + i, data: { courseId: "course1", moduleId: "m" + i } });
    expect((await deliver(ctx)).status).toBe("delivered");
    expect(events(ctx).filter(e => e.type === "assignment_published")).toHaveLength(1);
  });

  it("a record older than half the orphan window is renewed when its create is sent again; a younger one is left as it is", async () => {
    const ctx = world();
    await owe(ctx);
    const old = new Date(Date.now() - (ORPHAN_AFTER_MS / 2 + 60 * 1000)).toISOString();
    ctx.setJson(NAME, { ...ctx.getJson(NAME), recordedAt: old });
    expect(await owe(ctx)).toEqual({ created: false });
    expect(Date.parse(ctx.getJson(NAME).recordedAt)).toBeGreaterThan(Date.parse(old));
    const young = new Date(Date.now() - 60 * 1000).toISOString();
    ctx.setJson(NAME, { ...ctx.getJson(NAME), recordedAt: young });
    expect(await owe(ctx)).toEqual({ created: false });
    expect(ctx.getJson(NAME).recordedAt).toBe(young);
  });

  it("the device push follows only a newly written event: a delivery that finds its event already written pushes nothing", async () => {
    const pushes = [];
    const deps = { pushForEvent: async (_c, event) => { pushes.push(event); return { status: "sent" }; } };
    const ctx = world();
    await owe(ctx);
    const assignment = ctx.getJson("platform/assignments/" + AID + ".json");
    await recordEvent(ctx.container, { scope: "class", classId: "c1", type: "assignment_published", dedupeKey: publishedCreateKey(assignment), data: { assignmentId: AID, assignmentTitle: "واجب" } });
    expect((await deliver(ctx, { repair: false }, deps)).status).toBe("already_delivered");
    expect(pushes).toEqual([]);
    expect(events(ctx)).toHaveLength(1);
    const fresh = world();
    await owe(fresh);
    expect((await deliver(fresh, { repair: false }, deps)).status).toBe("delivered");
    expect(pushes).toHaveLength(1);
  });

  it("a list reads at most MAX_EXAMINED_PER_LIST records it may not repair (another teacher's in a shared class), on every list", async () => {
    const ctx = createMemoryContainer({ "platform/classes/shared.json": { classId: "shared", name: "صف مشترك", status: "active", active: true } });
    for (let i = 0; i < 50; i++) {
      const id = "aaaaaaaa-0000-4000-8000-" + String(i).padStart(12, "0");
      ctx.setJson("platform/assignments/" + id + ".json", { assignmentId: id, classId: "shared", title: "و", status: "published", createdBy: "teacher-b", createdAt: new Date().toISOString() });
      await recordAssignmentNotificationOwed(ctx.container, { classId: "shared", assignmentId: id, classOwnerId: "" });
    }
    let reads = 0;
    const { downloadJsonOrNull } = await import("../src/lib/platform-storage.js");
    const deps = { downloadJsonOrNull: async (c, name) => { if (name.startsWith("platform/assignments/")) reads += 1; return downloadJsonOrNull(c, name); } };
    const r = await repairOwedAssignmentNotifications(ctx.container, { classAllowed: () => true, allow: async a => a.createdBy === "teacher-a" }, deps);
    expect(r.attempted).toBe(0);
    expect(reads).toBe(MAX_EXAMINED_PER_LIST);
    expect(events(ctx, "shared")).toHaveLength(0);
  });

  it("the place a list starts at moves, so the teacher's own record behind many others is reached by a later list", async () => {
    const ctx = createMemoryContainer({ "platform/classes/shared.json": { classId: "shared", name: "صف مشترك", status: "active", active: true } });
    const seed = (id, createdBy) => {
      ctx.setJson("platform/assignments/" + id + ".json", { assignmentId: id, classId: "shared", title: "و", status: "published", createdBy, createdAt: new Date().toISOString() });
      return recordAssignmentNotificationOwed(ctx.container, { classId: "shared", assignmentId: id, classOwnerId: "" });
    };
    for (let i = 0; i < 30; i++) await seed("aaaaaaaa-0000-4000-8000-" + String(i).padStart(12, "0"), "teacher-b");
    await seed("ffffffff-0000-4000-8000-000000000000", "teacher-a");
    const repairAs = random => repairOwedAssignmentNotifications(ctx.container, { classAllowed: () => true, allow: async a => a.createdBy === "teacher-a" }, { random: () => random });
    await repairAs(0);                                   // starts at the first record: ten of teacher-b's, none of teacher-a's
    expect(events(ctx, "shared")).toHaveLength(0);
    await repairAs(0.99);                                // starts at the last record: teacher-a's
    expect(events(ctx, "shared")).toHaveLength(1);
    expect(events(ctx, "shared")[0].assignmentId).toBe("ffffffff-0000-4000-8000-000000000000");
  });
});

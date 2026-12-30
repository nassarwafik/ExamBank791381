// Phase H1-3 (docs/enterprise-h1-3-membership-index.md §4) — the REAL production writers with index maintenance ON: after each write the
// index is checked against the full scan (verifyMemberIndex: the index population and every read population, listing proved complete).
// And with maintenance OFF (the default, the production state when this phase merges) the same writes leave no member-index document.
// Synthetic data only.
import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "h13-member-index-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER", "MEMBER_INDEX_MAINTENANCE"]) delete process.env[k];

const MI = cjs("../src/lib/member-index.js");
const { handler: students } = await import("../src/functions/manage-students.js");
const { handler: classrooms } = await import("../src/functions/manage-classrooms.js");
const { handler: ownerClasses } = await import("../src/functions/owner-classes.js");
const { enrollStudents, unenrollStudent } = cjs("../src/lib/shared-enrollment.js");
const { transferStudent, transferClass } = cjs("../src/lib/teacher-transfer.js");
const legacy = cjs("../src/lib/migrations/legacy-ownership.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");

const SARA = "t_00112233445566aa", OMAR = "t_00112233445566bb", OWNER_ID = "own_0011223344556677";
const AUTH = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), recordAuditEvent: async () => {} };
const post = (url, body) => ({ method: "POST", url, json: async () => body });
const on = () => { process.env.MEMBER_INDEX_MAINTENANCE = "on"; };
afterEach(() => { delete process.env.MEMBER_INDEX_MAINTENANCE; });

function world() {
  const mem = createMemoryContainer();
  mem.setJson("platform/classes/c1.json", { classId: "c1", name: "صف 1", grade: "10", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], ownerId: SARA });
  mem.setJson("platform/classes/c2.json", { classId: "c2", name: "صف 2", grade: "10", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], ownerId: SARA });
  mem.setJson("platform/classes/c3.json", { classId: "c3", name: "صف 3", grade: "10", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], ownerId: OMAR });
  mem.setJson("platform/classes/old.json", { classId: "old", name: "صف قديم", grade: "10", schoolYear: "2025", active: true, studentIds: [] });   // unowned
  return mem;
}
const teacherCall = (mem, body) => students(post("https://x/api/students", body), { ...AUTH, container: mem.container, getContainer: () => mem.container });
const classCall = (mem, body) => classrooms(post("https://x/api/classrooms", body), { ...AUTH, container: mem.container, getContainer: () => mem.container });
async function expectExact(mem, label) {
  const v = await MI.verifyMemberIndex(mem.container);
  expect({ label, ok: v.ok, verdict: v.index.verdict, fn: v.index.counts.falseNegatives, issues: v.index.truthIssues.slice(0, 2) }).toEqual({ label, ok: true, verdict: "EQUIVALENT", fn: 0, issues: [] });
}
const create = async (mem, classId, n) => {
  const r = await teacherCall(mem, { action: "create", classId, firstName: "طالب", familyName: "رقم" + n, identityNumber: String(300000000 + n), password: "secret12" });
  expect(r.status).toBe(200);
  return r.jsonBody.student.userId;
};

describe("H1-3 — the real writers keep the index EQUIVALENT with maintenance ON", () => {
  it("manage-students: create, bulk move, the edit form's move, archive, delete; manage-classrooms: create", async () => {
    on();
    const mem = world();
    await MI.repairMemberIndex(mem.container, { apply: true });
    await expectExact(mem, "rebuilt");
    const a = await create(mem, "c1", 1), b = await create(mem, "c1", 2);
    await expectExact(mem, "created");
    expect(mem.getJson(MI.classEntryName("c1")).memberIds).toEqual([a, b].sort());
    expect((await teacherCall(mem, { action: "bulkAction", operation: "move", userIds: [a], targetClassId: "c2" })).status).toBe(200);
    await expectExact(mem, "bulk move");
    const rev = mem.getJson("platform/users/" + b + ".json").profileRevision;
    expect((await teacherCall(mem, { action: "update", userId: b, firstName: "طالب", familyName: "رقم2", identityNumber: "300000002", classId: "c2", password: "", expectedProfileRevision: rev })).status).toBe(200);
    await expectExact(mem, "edit-form move");
    expect(mem.getJson(MI.classEntryName("c1")).memberIds).toEqual([]);
    expect((await teacherCall(mem, { action: "archive", userId: a })).status).toBe(200);
    await expectExact(mem, "archive");
    expect(mem.getJson(MI.classEntryName("c2")).memberIds).toContain(a);          // archived: still in its home class's entry
    expect((await teacherCall(mem, { action: "delete", userId: b })).status).toBe(200);
    await expectExact(mem, "delete");
    expect(mem.getJson(MI.classEntryName("c2")).memberIds).toEqual([a]);
    const r = await classCall(mem, { action: "create", name: "صف جديد", grade: "11", schoolYear: "2026-2027" });
    expect(r.status).toBe(200);
    await expectExact(mem, "class create");
    expect(mem.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toContain(r.jsonBody.classroom.classId);
  });

  it("shared-enrollment: enrol, unenrol (the class stays referenced by sharedHistory), and the put-back when work appeared", async () => {
    on();
    const mem = world();
    await MI.repairMemberIndex(mem.container, { apply: true });
    const s = await create(mem, "c1", 3);
    const r = await enrollStudents(mem.container, mem.getJson("platform/classes/c3.json"), [s], { actor: "owner:x" });
    expect(r.enrolled.length).toBe(1);
    await expectExact(mem, "enrol");
    expect(mem.getJson(MI.classEntryName("c3")).memberIds).toEqual([s]);
    await unenrollStudent(mem.container, "c3", s, { actor: "owner:x" });
    await expectExact(mem, "unenrol");
    expect(mem.getJson(MI.classEntryName("c3")).memberIds).toEqual([s]);           // moved out: sharedHistory keeps the reference
    let calls = 0;
    const reader = () => ({ count: async () => (++calls === 2 ? 1 : 0) });            // work appears between the check and the write
    await enrollStudents(mem.container, mem.getJson("platform/classes/c2.json"), [s], { actor: "owner:x" });
    await expect(unenrollStudent(mem.container, "c2", s, { actor: "owner:x" }, { createPendingGradingReader: reader })).rejects.toMatchObject({ code: "PENDING_GRADING" });
    await expectExact(mem, "put back");
  });

  it("teacher-transfer: a student transferred to another teacher's class, and a class transferred to another teacher", async () => {
    on();
    const mem = world();
    await MI.repairMemberIndex(mem.container, { apply: true });
    const s = await create(mem, "c1", 4);
    await transferStudent(mem.container, { userId: s, fromClassId: "c1", toClassId: "c3", from: SARA, to: OMAR, actor: "owner:x" });
    await expectExact(mem, "student transfer");
    expect(mem.getJson(MI.classEntryName("c1")).memberIds).toEqual([s]);           // transferHistory keeps the class it left
    expect(mem.getJson(MI.classEntryName("c3")).memberIds).toEqual([s]);
    await transferClass(mem.container, { classId: "c2", from: SARA, to: OMAR, actor: "owner:x" });
    await expectExact(mem, "class transfer");
    expect(mem.getJson(MI.teacherEntryName(OMAR)).classIds).toEqual(["c2", "c3"]);
    expect(mem.getJson(MI.teacherEntryName(SARA)).classIds).toEqual(["c1"]);
  });

  it("legacy-ownership: the owner's assign of an unowned class, and its undo", async () => {
    on();
    const mem = world();
    await MI.repairMemberIndex(mem.container, { apply: true });
    expect(mem.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toEqual(["old"]);
    const body = { classId: "old", decision: "assign", to: OMAR };
    const p = await legacy.plan(mem.container, body);
    const done = await legacy.apply(mem.container, { ...body, reason: "قرار المالك الموثّق", previewDigest: p.digest, requestKey: "req-h13-assign-01", actor: "owner:x" });
    await expectExact(mem, "assign");
    expect(mem.getJson(MI.teacherEntryName(OMAR)).classIds).toEqual(["c3", "old"]);
    expect(mem.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toEqual([]);
    await legacy.undo(mem.container, { migrationId: done.ledger.migrationId, reason: "تراجع المالك الموثّق", actor: "owner:x" });
    await expectExact(mem, "undo");
    expect(mem.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toEqual(["old"]);
  });

  it("the legacy owner is never resolved at write time: an unowned class stays under @unowned whatever LEGACY_DATA_OWNER says", async () => {
    on();
    process.env.LEGACY_DATA_OWNER = SARA;
    try {
      const mem = world();
      await MI.repairMemberIndex(mem.container, { apply: true });
      expect(mem.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toEqual(["old"]);
      expect(mem.getJson(MI.teacherEntryName(SARA)).classIds).toEqual(["c1", "c2"]);
      const r = await classCall(mem, { action: "create", name: "صف بلا مالك", grade: "11", schoolYear: "2026-2027" });   // a pre-tenancy session
      expect(mem.getJson(MI.teacherEntryName(MI.UNOWNED_KEY)).classIds).toContain(r.jsonBody.classroom.classId);
      await expectExact(mem, "legacy owner");
    } finally { delete process.env.LEGACY_DATA_OWNER; }
  });

  it("owner-classes: the owner creates a class for a teacher", async () => {
    on();
    resetOperatorGateCache();
    const mem = world();
    const now = Date.now();
    for (const [id, username] of [[SARA, "t.sara"], [OMAR, "t.omar"]]) mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username, displayName: username, status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [] });
    mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
    mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
    const sid = "c".repeat(32);
    mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now });
    const h = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
    await MI.repairMemberIndex(mem.container, { apply: true });
    const r = await ownerClasses({ method: "POST", url: "https://x/api/owner-classes/create", params: { action: "create" }, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => ({ accountId: SARA, name: "الحادي عشر أ", grade: "11", schoolYear: "2026-2027" }) }, { getContainer: () => mem.container, container: mem.container });
    expect(r.status).toBe(201);
    await expectExact(mem, "owner class create");
    expect(mem.getJson(MI.teacherEntryName(SARA)).classIds).toContain(r.jsonBody.classroom.classId);
  });

  it("a create-only class write that meets an existing class (bagrut-build's repeat) keeps the index exact either way", async () => {
    on();
    const mem = world();
    await MI.repairMemberIndex(mem.container, { apply: true });
    const storage = cjs("../src/lib/platform-storage.js");
    const createOnly = async (doc) => { try { return (await storage.uploadJsonConditional(mem.container, "platform/classes/hr1.json", doc, null)) || true; } catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; return false; } };
    const first = { classId: "hr1", name: "تربوي", ownerId: SARA };
    expect(await MI.createClass(mem.container, "hr1", first, () => createOnly(first), { created: x => x !== false })).toBeTruthy();
    const other = { classId: "hr1", name: "تربوي", ownerId: OMAR };                 // a repeat naming another teacher: refused by the store
    expect(await MI.createClass(mem.container, "hr1", other, () => createOnly(other), { created: x => x !== false })).toBe(false);
    await expectExact(mem, "create-only repeat");
    expect(mem.getJson(MI.teacherEntryName(OMAR)).classIds).toEqual(["c3"]);        // the refused repeat left no extra pointer
    const etag = mem.store.get("platform/classes/hr1.json").etag;
    await MI.deleteClass(mem.container, "hr1", () => storage.deleteBlobConditional(mem.container, "platform/classes/hr1.json", etag));
    await expectExact(mem, "rollback delete");
    expect(mem.getJson(MI.teacherEntryName(SARA)).classIds).toEqual(["c1", "c2"]);
  });
});

describe("H1-3 — maintenance OFF (the default): the same writes leave no member-index document", () => {
  it("no setting: create, move, edit, delete, enrol, transfer, class create, assign write nothing under platform/member-index/", async () => {
    expect(process.env.MEMBER_INDEX_MAINTENANCE).toBeUndefined();
    const mem = world();
    const a = await create(mem, "c1", 5), b = await create(mem, "c1", 6);
    expect((await teacherCall(mem, { action: "bulkAction", operation: "move", userIds: [a], targetClassId: "c2" })).status).toBe(200);
    expect((await teacherCall(mem, { action: "delete", userId: b })).status).toBe(200);
    await enrollStudents(mem.container, mem.getJson("platform/classes/c3.json"), [a], { actor: "owner:x" });
    await transferStudent(mem.container, { userId: a, fromClassId: "c2", toClassId: "c3", from: SARA, to: OMAR, actor: "owner:x" });
    await transferClass(mem.container, { classId: "c1", from: SARA, to: OMAR, actor: "owner:x" });
    expect((await classCall(mem, { action: "create", name: "صف جديد", grade: "11", schoolYear: "2026-2027" })).status).toBe(200);
    const p = await legacy.plan(mem.container, { classId: "old", decision: "assign", to: OMAR });
    await legacy.apply(mem.container, { classId: "old", decision: "assign", to: OMAR, reason: "قرار المالك الموثّق", previewDigest: p.digest, requestKey: "req-h13-off-0001", actor: "owner:x" });
    expect(mem.names(MI.MEMBER_INDEX_PREFIX)).toEqual([]);
  });

  it("a setting other than exactly \"on\" is OFF", async () => {
    process.env.MEMBER_INDEX_MAINTENANCE = "true";
    const mem = world();
    await create(mem, "c1", 7);
    expect(mem.names(MI.MEMBER_INDEX_PREFIX)).toEqual([]);
    await expect(MI.repairMemberIndex(mem.container, { apply: true })).rejects.toMatchObject({ code: "MAINTENANCE_OFF" });
  });
});

// ------------------------------------------------------------------------------------------------- the owner's verify / repair route
const { handler: ownerMemberIndex, CONFIRM } = await import("../src/functions/owner-member-index.js");
function ownerWorld({ stepUpAgoMs = 0, failAudit = false } = {}) {
  resetOperatorGateCache();
  const mem = world();
  const now = Date.now();
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const sid = (stepUpAgoMs ? "d" : "c").repeat(32);
  mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now - stepUpAgoMs });
  const headers = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
  const audit = [];
  const call = (method, action, body = {}, h = headers) => ownerMemberIndex({ method, url: "https://x/api/owner-member-index/" + action, params: { action }, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body }, { getContainer: () => mem.container, container: mem.container, recordOwnerAuditEvent: async (_c, ev) => { if (failAudit) throw Object.assign(new Error("audit store down"), { statusCode: 503 }); audit.push(ev); } });
  return { mem, call, audit };
}
const indexNames = mem => mem.names(MI.MEMBER_INDEX_PREFIX);

describe("H1-3 — the owner's route: owner only, step-up, dry run by default, apply only when maintenance is on", () => {
  it("no owner session → 401; a REAL teacher session token or student token, in any header → 401; nothing written", async () => {
    const { mem, call } = ownerWorld();
    mem.setJson(teacherAccountName(SARA), { schemaVersion: 1, accountId: SARA, role: "teacher", username: "t.sara", displayName: "t.sara", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [] });
    const teacher = recordedManagedToken(mem, { accountId: SARA, sid: "a".repeat(32), authVersion: 1 }).token;
    const issued = createStudentToken({ userId: "u1", classId: "c1", authVersion: 1 });
    const student = typeof issued === "string" ? issued : issued.token;
    expect(typeof teacher).toBe("string");
    expect(typeof student).toBe("string");
    for (const h of [{}, { "x-owner-token": teacher }, { "x-builder-token": teacher }, { authorization: "Bearer " + teacher }, { "x-owner-token": student }, { "x-student-token": student }, { authorization: "Bearer " + student }]) {
      expect((await call("GET", "", {}, h)).status).toBe(401);
      expect((await call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "إصلاح موثّق" }, h)).status).toBe(401);
    }
    expect(indexNames(mem)).toEqual([]);
  });

  it("a POST without a recent step-up is refused (403) and writes nothing; GET answers the setting (OFF) read only", async () => {
    const stale = ownerWorld({ stepUpAgoMs: 11 * 60 * 1000 });
    expect((await stale.call("POST", "verify")).status).toBe(403);
    expect((await stale.call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "إصلاح موثّق" })).status).toBe(403);
    const status = await stale.call("GET", "");
    expect(status.status).toBe(200);
    expect(status.jsonBody).toMatchObject({ ok: true, maintenance: false, setting: "MEMBER_INDEX_MAINTENANCE", lastRepair: null, settled: false, recheckNotBefore: null, quarantined: [] });
    expect(indexNames(stale.mem)).toEqual([]);
  });

  it("repair is a dry run by default (and without the confirmation), and applying is refused while maintenance is off", async () => {
    const { mem, call, audit } = ownerWorld();
    const dry = await call("POST", "repair", {});
    expect(dry.status).toBe(200);
    expect(dry.jsonBody.report.mode).toBe("dryRun");
    expect(dry.jsonBody.report.indexes.teacherClasses.missingIds).toBe(4);
    expect((await call("POST", "repair", { apply: true, reason: "إصلاح موثّق" })).jsonBody.code).toBe("CONFIRM_REQUIRED");
    expect((await call("POST", "repair", { apply: true, confirm: CONFIRM })).jsonBody.code).toBe("REASON_REQUIRED");
    expect((await call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "إصلاح موثّق" })).status).toBe(409);
    expect(indexNames(mem)).toEqual([]);
    expect(audit).toEqual([]);
  });

  it("with maintenance on: apply builds the index, records the owner audit; verify then answers EQUIVALENT", async () => {
    on();
    const { mem, call, audit } = ownerWorld();
    expect((await call("POST", "verify")).jsonBody.report.ok).toBe(false);              // nothing built yet: a detected violation
    const r = await call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "بناء الفهرس الأول" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.report.mode).toBe("apply");
    expect(audit.map(a => a.action)).toEqual(["owner.memberIndex.repaired"]);
    expect(audit[0].details.reason).toBe("بناء الفهرس الأول");
    const v = await call("POST", "verify");
    expect(v.jsonBody.report).toMatchObject({ ok: true, index: { verdict: "EQUIVALENT" } });
    const status = (await call("GET", "")).jsonBody;
    expect(status).toMatchObject({ maintenance: true, lastRepair: expect.objectContaining({ complete: true }), settled: false });   // the build added ids: a re-check is owed
    expect(Date.parse(status.recheckNotBefore)).toBe(status.lastRepair.at + MI.QUARANTINE_MS);
    expect(indexNames(mem).length).toBeGreaterThan(0);
  });

  it("P10-L: the applied repair is RECORDED BEFORE it runs — a failed audit write refuses (503) and writes nothing under platform/member-index/", async () => {
    on();
    const { mem, call, audit } = ownerWorld({ failAudit: true });
    const r = await call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "بناء الفهرس الأول" });
    expect(r.status).toBe(503);
    expect(r.jsonBody.code).toBe("AUDIT_UNAVAILABLE");
    expect(indexNames(mem)).toEqual([]);
    expect(audit).toEqual([]);
  });

  it("P10-L: an applied repair that fails after its record is marked «not applied» with the same operation id", async () => {
    on();
    const { mem, call, audit } = ownerWorld();
    const list = mem.container.listBlobsFlat;
    mem.container.listBlobsFlat = o => { if (String(o && o.prefix || "").startsWith("platform/users/")) throw Object.assign(new Error("ServerBusy"), { statusCode: 503 }); return list.call(mem.container, o); };
    expect((await call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "إصلاح موثّق" })).status).toBe(503);
    expect(audit.map(a => a.action)).toEqual(["owner.memberIndex.repaired", "owner.memberIndex.repaired.not-applied"]);
    expect(audit[1].opId).toBe(audit[0].opId);
    expect(indexNames(mem)).toEqual([]);
  });

  it("an unknown action → 404; a storage failure during the repair → 503, never a partial «ok»", async () => {
    on();
    const { mem, call } = ownerWorld();
    expect((await call("POST", "delete")).status).toBe(404);
    const list = mem.container.listBlobsFlat;
    mem.container.listBlobsFlat = o => { if (String(o && o.prefix || "").startsWith("platform/users/")) throw Object.assign(new Error("ServerBusy"), { statusCode: 503 }); return list.call(mem.container, o); };
    const r = await call("POST", "repair", { apply: true, confirm: CONFIRM, reason: "إصلاح موثّق" });
    expect(r.status).toBe(503);
    expect(indexNames(mem)).toEqual([]);
  });
});

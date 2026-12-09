import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";

import { recordedManagedToken } from "./fixtures/managed-session.js";
// Tadris+ OS1 — owner request (2026-12-09): «في صفحة المالك اضف امكانية تعديل للطالب بحيث بالامكان ان يقوم المالك بتغيير تفاصيل او الرقم
// السري للطالب». TEST data only (synthetic 9-digit identities, synthetic passwords). POST /api/owner-classes/update-student edits ONE
// student on the roster the owner sees for that class, with the teacher route's own edit (updateStudentProfile): same validation,
// identity uniqueness, credential lock, login rename, QA-7 stale guard. Owner session + step-up; the request is recorded strictly
// before the first write; the password is never in any audit and never in the answer; the student never changes class from here.

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "os1-owner-student-edit-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: ownerClasses } = await import("../src/functions/owner-classes.js");
const { handler: students } = await import("../src/functions/manage-students.js");
const { handler: login } = await import("../src/functions/platform-login.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../src/lib/identity/teacher-token.js");
const { OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { studentCodeHash } = await import("../src/lib/student-auth.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");
const { ACCESS_CONTROL_DOC } = await import("../src/lib/access/access-mode.js");
const { buildRevision } = cjs("../src/lib/access/revisions.js");
const { preset, presetProblems, isCurrentPreset } = cjs("../src/lib/access/presets.js");

const OWNER_ID = "own_0011223344556677";
const SARA = "t_00112233445566aa", OMAR = "t_00112233445566bb";
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, grade: "11", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], ...(ownerId ? { ownerId } : {}), ...over });

function setup() {
  resetOperatorGateCache();
  const mem = createMemoryContainer({ "platform/classes/cA.json": cls("cA", SARA), "platform/classes/cA2.json": cls("cA2", SARA), "platform/classes/cB.json": cls("cB", OMAR), "platform/classes/legacy.json": cls("legacy", null) });
  const now = Date.now();
  for (const [id, username] of [[SARA, "t.sara"], [OMAR, "t.omar"]]) mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username, displayName: username, status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [] });
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const heads = {};
  for (const [name, ago] of [["owner", 0], ["ownerStale", 11 * 60 * 1000]]) {
    const sid = (ago ? "d" : "c").repeat(32);
    mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now - ago });
    heads[name] = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
  }
  const platformAudit = [];
  const deps = { getContainer: () => mem.container, container: mem.container, recordAuditEvent: async (_c, ev) => { platformAudit.push(ev); } };
  const tok = id => ({ "x-builder-token": recordedManagedToken(mem, { accountId: id, sid: newTeacherSessionId(), authVersion: 1 }).token });
  return { mem, deps, platformAudit, ...heads, sara: tok(SARA), omar: tok(OMAR) };
}
const hdr = h => ({ get: k => h[String(k).toLowerCase()] ?? null });
const owner = (ctx, action, body, headers = ctx.owner) => ownerClasses({ method: "POST", url: "https://x/api/owner-classes/" + action, params: { action }, headers: hdr(headers), json: async () => body }, ctx.deps);
const ownerGet = (ctx, action, q) => ownerClasses({ method: "GET", url: "https://x/api/owner-classes/" + action + "?" + new URLSearchParams(q), params: { action }, headers: hdr(ctx.owner), query: new URLSearchParams(q) }, ctx.deps);
const ownerAudits = ctx => ctx.mem.names(OWNER_AUDIT_PREFIX).map(n => ctx.mem.getJson(n));
const userDoc = (ctx, id) => ctx.mem.getJson("platform/users/" + id + ".json");
const signIn = (ctx, userCode, password) => login({ headers: { get: () => null }, json: async () => ({ userCode, password }) }, { getContainer: () => ctx.mem.container, reserveLoginAttempt: async () => ({ allowed: true }), clearLoginThrottle: async () => {}, clientIdFromRequest: () => "10.9.9.9" });
const authName = identity => "platform/auth/" + studentCodeHash(identity) + ".json";

async function addStudent(ctx, classId, row) {
  const r = await owner(ctx, "add-student", { classId, ...row });
  expect(r.status, JSON.stringify(r.jsonBody)).toBe(201);
  return r.jsonBody;
}

describe("OS1 «تعديل الطالب» from the owner's page", () => {
  let ctx, lian, temp;
  beforeEach(async () => {
    ctx = setup();
    ({ student: lian, temporaryPassword: temp } = await addStudent(ctx, "cA", { firstName: "ليان", familyName: "سعيد", identityNumber: "300000001" }));
    ctx.platformAudit.length = 0;
  });

  it("the owner changes the names and the identity number: the student signs in with the new identity, never the old one", async () => {
    const before = ownerAudits(ctx).length;
    const r = await owner(ctx, "update-student", { classId: "cA", userId: lian.userId, firstName: "ليان", familyName: "سعيدي", identityNumber: "300000009", expectedProfileRevision: 0 });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(r.jsonBody).toMatchObject({ ok: true, passwordChanged: false, student: { firstName: "ليان", familyName: "سعيدي", identityNumber: "300000009", classId: "cA" } });
    expect(userDoc(ctx, lian.userId)).toMatchObject({ displayName: "ليان سعيدي", identityNumber: "300000009", classId: "cA", ownerId: SARA, profileRevision: 1 });
    expect(ctx.mem.getJson(authName("300000009"))).toBeTruthy();
    expect(ctx.mem.getJson(authName("300000001"))).toBeFalsy();
    expect((await signIn(ctx, "300000009", temp)).status).toBe(200);
    expect((await signIn(ctx, "300000001", temp)).status).toBe(401);
    // recorded strictly before the first write, then the result in the owner audit AND the teacher's log — never the identity number
    const added = ownerAudits(ctx).slice(before);
    expect(added.map(a => [a.actor, a.action, a.targetId, a.details.accountId])).toEqual([
      ["owner:" + OWNER_ID, "owner.student.update.requested", lian.userId, SARA], ["owner:" + OWNER_ID, "owner.student.update", lian.userId, SARA]
    ]);
    expect(added[0].details).toMatchObject({ classId: "cA", passwordChanged: false });
    expect(ctx.platformAudit.map(a => [a.actor, a.action, a.details.fields])).toEqual([["owner:" + OWNER_ID, "student.update", ["familyName", "identityNumber"]]]);
    expect(JSON.stringify([...added, ...ctx.platformAudit])).not.toContain("300000009");
  });

  it("the owner sets a new password: the student signs in with it, the old one stops working; the password is in no audit and not in the answer", async () => {
    const r = await owner(ctx, "update-student", { classId: "cA", userId: lian.userId, firstName: "ليان", familyName: "سعيد", identityNumber: "300000001", password: "new-pass-77" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(r.jsonBody.passwordChanged).toBe(true);
    expect(JSON.stringify(r.jsonBody)).not.toContain("new-pass-77");
    expect((await signIn(ctx, "300000001", "new-pass-77")).status).toBe(200);
    expect((await signIn(ctx, "300000001", temp)).status).toBe(401);
    expect(userDoc(ctx, lian.userId).authVersion).toBe(ctx.mem.getJson(authName("300000001")).authVersion);
    const audits = [...ownerAudits(ctx), ...ctx.platformAudit];
    expect(JSON.stringify(audits)).not.toContain("new-pass-77");
    expect(ownerAudits(ctx).find(a => a.action === "owner.student.update.requested").details.passwordChanged).toBe(true);
    expect(ctx.platformAudit.map(a => [a.actor, a.action])).toEqual([["owner:" + OWNER_ID, "student.resetPassword"]]);
  });

  it("needs a recent step-up and an owner session: nothing changes otherwise", async () => {
    const body = { classId: "cA", userId: lian.userId, firstName: "ليان", familyName: "سعيدي", identityNumber: "300000001", password: "new-pass-77" };
    const stale = await owner(ctx, "update-student", body, ctx.ownerStale);
    expect(stale.status).toBe(403);
    expect(stale.jsonBody.code).toBe("STEP_UP_REQUIRED");
    expect((await owner(ctx, "update-student", body, ctx.sara)).status).toBe(401);
    expect(userDoc(ctx, lian.userId).familyName).toBe("سعيد");
    expect(userDoc(ctx, lian.userId).profileRevision ?? 0).toBe(0);
    expect((await signIn(ctx, "300000001", temp)).status).toBe(200);
  });

  it("only a student on THAT class's roster, of a class owned by a teacher account; never a class move from here", async () => {
    const { student: adam } = await addStudent(ctx, "cB", { firstName: "آدم", familyName: "ناصر", identityNumber: "300000002" });
    const edit = (classId, userId, over = {}) => owner(ctx, "update-student", { classId, userId, firstName: "س", familyName: "ص", identityNumber: "300000001", ...over });
    expect((await edit("cA", adam.userId, { identityNumber: "300000002" })).jsonBody.code).toBe("STUDENT_NOT_FOUND");   // Omar's student, not on cA
    expect((await edit("cA2", lian.userId)).jsonBody.code).toBe("STUDENT_NOT_FOUND");                                   // Sara's other class
    // a student whose class is cA but whose own owner stamp is another teacher's is not on the roster the owner sees for cA
    ctx.mem.setJson("platform/users/" + adam.userId + ".json", { ...userDoc(ctx, adam.userId), classId: "cA" });
    expect((await edit("cA", adam.userId, { identityNumber: "300000002" })).jsonBody.code).toBe("STUDENT_NOT_FOUND");
    expect((await ownerGet(ctx, "students", { classId: "cA" })).jsonBody.students.map(s => s.userId)).toEqual([lian.userId]);
    expect((await edit("legacy", lian.userId)).jsonBody.code).toBe("CLASS_NOT_FOUND");
    expect((await edit("nope", lian.userId)).jsonBody.code).toBe("CLASS_NOT_FOUND");
    expect((await edit("cA", "../x")).jsonBody.code).toBe("STUDENT_NOT_FOUND");
    expect(userDoc(ctx, adam.userId).familyName).toBe("ناصر");
    expect(userDoc(ctx, lian.userId).familyName).toBe("سعيد");
    // a classId in the body is not a move: the student stays in their class
    const r = await edit("cA", lian.userId, { familyName: "سعيدي", newClassId: "cA2", toClassId: "cA2" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(userDoc(ctx, lian.userId).classId).toBe("cA");
  });

  it("refuses what the teacher's edit refuses, with nothing changed: a taken identity, a short password, a missing name, a stale form", async () => {
    await addStudent(ctx, "cB", { firstName: "آدم", familyName: "ناصر", identityNumber: "300000002" });
    const edit = over => owner(ctx, "update-student", { classId: "cA", userId: lian.userId, firstName: "ليان", familyName: "سعيد", identityNumber: "300000001", ...over });
    expect((await edit({ identityNumber: "300000002" })).status).toBe(409);
    expect((await edit({ identityNumber: "30000000123" })).status).toBe(400);
    expect((await edit({ password: "12345" })).status).toBe(400);
    expect((await edit({ familyName: "" })).status).toBe(400);
    const staleForm = await edit({ familyName: "سعيدي", expectedProfileRevision: 5 });
    expect(staleForm.status).toBe(409);
    expect(staleForm.jsonBody.code).toBe("STUDENT_STALE");
    expect(userDoc(ctx, lian.userId)).toMatchObject({ familyName: "سعيد", identityNumber: "300000001" });
    expect(userDoc(ctx, lian.userId).profileRevision ?? 0).toBe(0);
    expect((await signIn(ctx, "300000001", temp)).status).toBe(200);
  });

  it("a student ADDED to the class from another teacher's class (P11-A) is on its roster: the owner may edit that account too", async () => {
    const { student: adam } = await addStudent(ctx, "cB", { firstName: "آدم", familyName: "ناصر", identityNumber: "300000002" });
    expect((await owner(ctx, "enroll-students", { classId: "cA", userIds: [adam.userId] })).status).toBe(200);
    const r = await owner(ctx, "update-student", { classId: "cA", userId: adam.userId, firstName: "آدم", familyName: "النّاصر", identityNumber: "300000002" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(userDoc(ctx, adam.userId)).toMatchObject({ familyName: "النّاصر", classId: "cB", ownerId: OMAR });
  });

  it("the owner's roster carries what the form opens with, and the teacher then sees the owner's edit", async () => {
    const before = (await ownerGet(ctx, "students", { classId: "cA" })).jsonBody.students;
    expect(before).toEqual([expect.objectContaining({ userId: lian.userId, firstName: "ليان", familyName: "سعيد", profileRevision: 0 })]);
    await owner(ctx, "update-student", { classId: "cA", userId: lian.userId, firstName: "ليانا", familyName: "سعيد", identityNumber: "300000001", expectedProfileRevision: 0 });
    expect((await ownerGet(ctx, "students", { classId: "cA" })).jsonBody.students[0]).toMatchObject({ firstName: "ليانا", profileRevision: 1 });
    const seen = (await students({ method: "GET", url: "https://x/api/students?classId=cA", headers: hdr(ctx.sara) }, ctx.deps)).jsonBody.students;
    expect(seen.map(s => s.firstName)).toEqual(["ليانا"]);
  });
});

// OS1 — owner request (2026-12-09): «في صفحة المربي اضف امكانية للمربي كالامكانيا المتوفرة للمعلم العادي مثل تعديل ارشفة وما الى ذلك».
// A published preset version never changes: the homeroom teachers' presets gain the care of their class's students as a NEW version.
describe("OS1 the homeroom teacher's presets: a new version with the care of the class's students", () => {
  const CARE = ["students.student.view", "students.student.create", "students.student.import", "students.student.edit", "students.student.archive", "students.student.restore", "students.credential.reset"];
  const studentCaps = p => p.capabilities.filter(c => c.startsWith("students.")).sort();

  it("bagrut-homeroom-teacher@3 and volunteer-homeroom@2 = the previous version plus the student care; nothing else, no deletion (D18)", () => {
    expect(presetProblems()).toEqual([]);
    for (const [id, from, to] of [["bagrut-homeroom-teacher", 2, 3], ["volunteer-homeroom", 1, 2]]) {
      const prev = preset(id, from), next = preset(id, to);
      expect([id, isCurrentPreset(prev)]).toEqual([id, false]);   // (OS2 superseded the OS1 version in turn: see below)
      expect(studentCaps(prev)).toEqual(["students.student.view"]);   // the published version is unchanged
      expect(studentCaps(next)).toEqual([...CARE].sort());
      expect(next.capabilities.filter(c => !prev.capabilities.includes(c)).sort()).toEqual(CARE.filter(c => c !== "students.student.view").sort());
      expect(prev.capabilities.filter(c => !next.capabilities.includes(c))).toEqual([]);
      expect(next.capabilities).not.toContain("students.student.delete");
      expect(next.capabilities).not.toContain("students.student.move");
      expect(next.capabilities.filter(c => /\.ai\.|examBuilder|assignments|messages|learning/.test(c))).toEqual([]);
    }
  });

  it("in the enforce mode a homeroom teacher on the earlier version is refused the student tools; on the new version they work", async () => {
    const ctx = setup();
    ctx.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const { student } = await addStudent(ctx, "cA", { firstName: "ليان", familyName: "سعيد", identityNumber: "300000001" });
    const give = (presetId, version) => {
      const { revision } = buildRevision({ accountId: SARA, presetId, presetVersion: version, createdBy: "owner:" + OWNER_ID });
      ctx.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      ctx.mem.setJson(teacherAccountName(SARA), { ...ctx.mem.getJson(teacherAccountName(SARA)), accessRevisionId: revision.revisionId, accessPreset: { id: presetId, version } });
    };
    const act = body => students({ method: "POST", url: "https://x/api/students", headers: hdr(ctx.sara), json: async () => body }, ctx.deps);
    const edit = { action: "update", userId: student.userId, firstName: "ليان", familyName: "سعيدي", identityNumber: "300000001" };
    for (const [id, version] of [["bagrut-homeroom-teacher", 2], ["volunteer-homeroom", 1]]) {
      give(id, version);
      for (const body of [edit, { action: "toggleactive", userId: student.userId, active: false }, { action: "archive", userId: student.userId }, { action: "create", classId: "cA", firstName: "آدم", familyName: "ناصر", identityNumber: "300000002" }]) {
        const r = await act(body);
        expect([id, body.action, r.status, r.jsonBody.code]).toEqual([id, body.action, 403, "CAPABILITY_DENIED"]);
      }
      expect(userDoc(ctx, student.userId)).toMatchObject({ familyName: "سعيد", active: true });
    }
    for (const [id, version] of [["bagrut-homeroom-teacher", 3], ["volunteer-homeroom", 2]]) {
      give(id, version);
      expect([id, (await act(edit)).status]).toEqual([id, 200]);
      expect([id, (await act({ ...edit, familyName: "سعيد", password: "new-pass-77" })).status]).toEqual([id, 200]);
      expect([id, (await act({ action: "toggleactive", userId: student.userId, active: false })).status]).toEqual([id, 200]);
      expect([id, (await act({ action: "toggleactive", userId: student.userId, active: true })).status]).toEqual([id, 200]);
      expect([id, (await act({ action: "archive", userId: student.userId })).status]).toEqual([id, 200]);
      expect([id, (await act({ action: "unarchive", userId: student.userId })).status]).toEqual([id, 200]);
      const del = await act({ action: "delete", userId: student.userId });   // D18: the permanent deletion stays the owner's grant
      expect([id, del.status, del.jsonBody.code]).toEqual([id, 403, "CAPABILITY_DENIED"]);
    }
    expect((await act({ action: "create", classId: "cA", firstName: "آدم", familyName: "ناصر", identityNumber: "300000002" })).status).toBe(200);
  });
});

// OS2 — owner decision (2026-12-09): «أضف الحذف النهائي لصلاحيات المربّي أيضًا». The OS1 versions are published and stay as they are:
// the permanent deletion comes as a NEW version of each homeroom preset. The teaching presets keep D18.
describe("OS2 the homeroom teacher's presets: a new version with the permanent deletion", () => {
  const give = (ctx, presetId, version) => {
    const { revision } = buildRevision({ accountId: SARA, presetId, presetVersion: version, createdBy: "owner:" + OWNER_ID });
    ctx.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
    ctx.mem.setJson(teacherAccountName(SARA), { ...ctx.mem.getJson(teacherAccountName(SARA)), accessRevisionId: revision.revisionId, accessPreset: { id: presetId, version } });
  };
  const act = (ctx, body) => students({ method: "POST", url: "https://x/api/students", headers: hdr(ctx.sara), json: async () => body }, ctx.deps);

  it("bagrut-homeroom-teacher@4 and volunteer-homeroom@3 = the OS1 version plus students.student.delete, nothing else; they are current", () => {
    expect(presetProblems()).toEqual([]);
    for (const [id, from, to] of [["bagrut-homeroom-teacher", 3, 4], ["volunteer-homeroom", 2, 3]]) {
      const prev = preset(id, from), next = preset(id, to);
      expect([id, isCurrentPreset(prev), isCurrentPreset(next)]).toEqual([id, false, true]);
      expect(prev.capabilities).not.toContain("students.student.delete");   // the published OS1 version is unchanged
      expect(next.capabilities.filter(c => !prev.capabilities.includes(c))).toEqual(["students.student.delete"]);
      expect(prev.capabilities.filter(c => !next.capabilities.includes(c))).toEqual([]);
      expect(next.capabilities).not.toContain("students.student.move");
    }
    // D18 is unchanged for the teaching presets
    for (const [id, version] of [["full-teaching", 1], ["full-teaching", 2], ["learning-ready-assignments", 1], ["learning-only", 1]]) expect([id, version, preset(id, version).capabilities.includes("students.student.delete")]).toEqual([id, version, false]);
  });

  it("in the enforce mode the homeroom teacher on the new version deletes a student of their class; on the OS1 version it is refused", async () => {
    for (const [id, before, after] of [["bagrut-homeroom-teacher", 3, 4], ["volunteer-homeroom", 2, 3]]) {
      const ctx = setup();
      ctx.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
      const { student } = await addStudent(ctx, "cA", { firstName: "ليان", familyName: "سعيد", identityNumber: "300000001" });
      const { student: other } = await addStudent(ctx, "cB", { firstName: "آدم", familyName: "ناصر", identityNumber: "300000002" });
      give(ctx, id, before);
      const refused = await act(ctx, { action: "delete", userId: student.userId });
      expect([id, before, refused.status, refused.jsonBody.code]).toEqual([id, before, 403, "CAPABILITY_DENIED"]);
      expect(userDoc(ctx, student.userId)).toBeTruthy();
      give(ctx, id, after);
      // the capability opens nothing by itself: another teacher's student stays out of reach
      expect([id, (await act(ctx, { action: "delete", userId: other.userId })).status]).toEqual([id, 404]);
      expect(userDoc(ctx, other.userId)).toBeTruthy();
      const r = await act(ctx, { action: "delete", userId: student.userId });
      expect([id, r.status, r.jsonBody.deleted]).toEqual([id, 200, true]);
      expect(userDoc(ctx, student.userId)).toBeFalsy();
      expect(ctx.mem.getJson(authName("300000001"))).toBeFalsy();
      expect((await signIn(ctx, "300000001", "anything-1")).status).toBe(401);
    }
  });
});

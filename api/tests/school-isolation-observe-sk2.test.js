import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

// Tadris+ SK2 — school isolation in OBSERVE mode (H8-3; docs/enterprise-school-isolation-observe-sk2.md). TEST data only: synthetic
// names and identity numbers, and TWO synthetic schools with the SAME NAME (H8 §4, the E9 pattern: a name is never authority).
//   NEW: the owner's mode switch (owner session + recent step-up, recorded before it happens, "off" | "observe" only); the owner's
//        read-only list; in observe mode each cross-teacher operation (shared enrolment, class transfer, student transfer) records
//        «would be refused» (two different school ids) or «unknown» (a side without a known school) — never «allowed» for unknown.
//   PIN: every operation and every answer is exactly what it was; the default mode records nothing; a recording failure, an
//        unreadable mode and an unreadable side never block; nothing is refused because of schools.

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "sk2-school-isolation-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: ownerClasses } = await import("../src/functions/owner-classes.js");
const { handler: ownerSchools } = await import("../src/functions/owner-schools.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../src/lib/identity/teacher-token.js");
const { createStudentToken } = await import("../src/lib/student-auth.js");
const { OWNER_AUDIT_PREFIX, AUDIT_PREFIX, recordOwnerAuditEventStrict } = await import("../src/lib/audit-log.js");
// The documented locations (literal, so the fail-first run on the baseline, which has no such module, fails on behaviour, not on import).
const SCHOOL_ISOLATION_DOC = "platform/system/school-isolation.json", OBSERVATION_PREFIX = "platform/school-isolation/observations/";
let iso = {};
try { iso = cjs("../src/lib/school-isolation.js"); } catch { /* the baseline has no school-isolation module */ }
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");

const OWNER_ID = "own_0011223344556677";
const SARA = "t_00112233445566aa", OMAR = "t_00112233445566bb", HIND = "t_00112233445566cc", NOUR = "t_00112233445566dd";
const SCHOOL_A = "sch_aaaaaaaaaaaaaaaa", SCHOOL_B = "sch_bbbbbbbbbbbbbbbb";
const SAME_NAME = "مدرسة النور التجريبية";                       // both schools carry it: only the ids tell them apart
const schoolDoc = schoolId => ({ schemaVersion: 1, schoolId, name: SAME_NAME, profilePhoto: null, createdAt: "2026-12-01T00:00:00.000Z", createdBy: "owner:" + OWNER_ID, updatedAt: "2026-12-01T00:00:00.000Z" });
const STUDENT_NAMES = ["طالبة تجريبية أولى", "طالب تجريبي ثان", "طالب قديم تجريبي", "طالبة تجريبية رابعة"];
const IDS = ["300000101", "300000102", "300000103", "300000104"];
const hdr = h => ({ get: k => h[String(k).toLowerCase()] ?? null });

/**
 * SARA and HIND → school A; OMAR → school B (the same name); NOUR → no school.
 * Classes: cA (SARA, stamped A), cA2 (HIND, stamped A), cB (OMAR, stamped B), cOld (NOUR, no stamp: created before SK1).
 * Students: sA (cA, stamped A), sA2 (cA, stamped A), sOld (cOld, no stamp), sB (cB, stamped B).
 */
function setup({ stepUp = true } = {}) {
  resetOperatorGateCache();
  const mem = createMemoryContainer();
  const now = Date.now();
  for (const [id, username, schoolId] of [[SARA, "t.sara", SCHOOL_A], [OMAR, "t.omar", SCHOOL_B], [HIND, "t.hind", SCHOOL_A], [NOUR, "t.nour", null]]) {
    mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username, displayName: "معلم " + username, status: "active", credential: { algo: "scrypt" }, authVersion: 1, ...(schoolId ? { schoolId } : {}) });
  }
  mem.setJson("platform/schools/" + SCHOOL_A + ".json", schoolDoc(SCHOOL_A));
  mem.setJson("platform/schools/" + SCHOOL_B + ".json", schoolDoc(SCHOOL_B));
  const cls = (classId, ownerId, schoolId) => mem.setJson("platform/classes/" + classId + ".json", { schemaVersion: 1, classId, ownerId, name: "صف " + classId, grade: "10", schoolYear: "2026", active: true, ...(schoolId ? { schoolId } : {}) });
  cls("cA", SARA, SCHOOL_A); cls("cA2", HIND, SCHOOL_A); cls("cB", OMAR, SCHOOL_B); cls("cOld", NOUR, null);
  const stu = (i, userId, classId, ownerId, schoolId) => mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, classId, ownerId, displayName: STUDENT_NAMES[i], code: IDS[i], identityNumber: IDS[i], active: true, archived: false, authVersion: 1, ...(schoolId ? { schoolId } : {}) });
  stu(0, "sA", "cA", SARA, SCHOOL_A); stu(1, "sA2", "cA", SARA, SCHOOL_A); stu(2, "sOld", "cOld", NOUR, null); stu(3, "sB", "cB", OMAR, SCHOOL_B);
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const sid = "c".repeat(32);
  mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, ...(stepUp ? { stepUpAtMs: now } : {}) });
  const owner = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
  const deps = { getContainer: () => mem.container, container: mem.container };
  const teacherToken = id => recordedManagedToken(mem, { accountId: id, sid: newTeacherSessionId(), authVersion: 1 }).token;
  return { mem, deps, owner, teacherToken };
}

const ownerPost = (ctx, action, body, deps = ctx.deps) => ownerClasses({ method: "POST", url: "https://x/api/owner-classes/" + action, params: { action }, headers: hdr(ctx.owner), json: async () => body }, deps);
const isolationGet = (ctx, headers = ctx.owner, deps = ctx.deps) => ownerSchools({ method: "GET", url: "https://x/api/owner-schools/isolation", params: { action: "isolation" }, headers: hdr(headers) }, deps);
const isolationSet = (ctx, mode, headers = ctx.owner, deps = ctx.deps) => ownerSchools({ method: "POST", url: "https://x/api/owner-schools/isolation-mode", params: { action: "isolation-mode" }, headers: hdr(headers), json: async () => ({ mode }) }, deps);
const observe = ctx => ctx.mem.setJson(SCHOOL_ISOLATION_DOC, { schemaVersion: 1, mode: "observe", updatedAt: "2026-12-24T00:00:00.000Z", updatedBy: "owner:" + OWNER_ID });
const aggregates = ctx => ctx.mem.names(OBSERVATION_PREFIX).map(n => ctx.mem.getJson(n)).sort((a, b) => (a.operation + a.outcome + a.fromTeacher + a.toTeacher).localeCompare(b.operation + b.outcome + b.fromTeacher + b.toTeacher));
const observedEvents = ctx => ctx.mem.names(OWNER_AUDIT_PREFIX).map(n => ctx.mem.getJson(n)).filter(e => e.action === "school.isolation.observed");
const userDoc = (ctx, id) => ctx.mem.getJson("platform/users/" + id + ".json");
const classDoc = (ctx, id) => ctx.mem.getJson("platform/classes/" + id + ".json");
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const AGG_KEYS = ["operation", "outcome", "fromTeacher", "toTeacher", "fromSchool", "toSchool", "count", "lastClassId"];
/** A transfer answer without what is new on every run (its random id and its time). */
const stable = body => JSON.parse(JSON.stringify(body, (k, v) => (k === "transferId" || k === "at" ? undefined : v)));
/** A container whose writes under `prefixes` fail (a storage fault); everything else is the memory container. */
function failingWrites(ctx, prefixes) {
  const base = ctx.mem.container;
  const container = new Proxy(base, {
    get(target, prop) {
      if (prop !== "getBlockBlobClient") return Reflect.get(target, prop);
      return name => {
        const real = base.getBlockBlobClient(name);
        if (!prefixes.some(p => String(name).startsWith(p))) return real;
        return new Proxy(real, { get(t, k) { if (k === "upload") return async () => { const e = new Error("storage busy"); e.statusCode = 503; e.code = "ServerBusy"; throw e; }; const v = t[k]; return typeof v === "function" ? v.bind(t) : v; } });
      };
    }
  });
  return { ...ctx.deps, getContainer: () => container, container };
}
/** A container whose reads of `names` fail (a storage fault, not a 404). */
function failingReads(ctx, test) {
  const base = ctx.mem.container;
  const container = new Proxy(base, {
    get(target, prop) {
      if (prop !== "getBlobClient") return Reflect.get(target, prop);
      return name => (test(String(name)) ? { async download() { const e = new Error("storage busy"); e.statusCode = 503; e.code = "ServerBusy"; throw e; } } : base.getBlobClient(name));
    }
  });
  return { ...ctx.deps, getContainer: () => container, container };
}

describe("SK2 the owner's school-isolation switch", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  it("the library uses the documented locations", () => {
    expect([iso.SCHOOL_ISOLATION_DOC, iso.OBSERVATION_PREFIX, iso.MODES]).toEqual([SCHOOL_ISOLATION_DOC, OBSERVATION_PREFIX, ["off", "observe"]]);
  });

  it("the default is «off»: nothing stored, nothing listed", async () => {
    const r = await isolationGet(ctx);
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(r.jsonBody).toMatchObject({ ok: true, mode: "off", state: "absent", observations: [] });
    expect(ctx.mem.has(SCHOOL_ISOLATION_DOC)).toBe(false);
  });

  it("the owner turns observe on and off; each switch is recorded in the owner audit BEFORE the mode is written", async () => {
    const seen = [];
    const write = async (c, ev) => { seen.push({ action: ev.action, details: ev.details, modeAtRecord: ctx.mem.getJson(SCHOOL_ISOLATION_DOC) }); return recordOwnerAuditEventStrict(c, ev); };
    const on = await isolationSet(ctx, "observe", ctx.owner, { ...ctx.deps, recordOwnerAuditEvent: write });
    expect(on.status, JSON.stringify(on.jsonBody)).toBe(200);
    expect(on.jsonBody).toMatchObject({ ok: true, mode: "observe" });
    expect(ctx.mem.getJson(SCHOOL_ISOLATION_DOC)).toMatchObject({ schemaVersion: 1, mode: "observe", updatedBy: "owner:" + OWNER_ID });
    expect(seen).toEqual([{ action: "owner.school-isolation.mode", details: { from: "off", to: "observe" }, modeAtRecord: null }]);
    expect((await isolationGet(ctx)).jsonBody).toMatchObject({ mode: "observe", state: "ok" });
    const off = await isolationSet(ctx, "off", ctx.owner, { ...ctx.deps, recordOwnerAuditEvent: write });
    expect(off.jsonBody).toMatchObject({ ok: true, mode: "off" });
    expect(seen[1]).toMatchObject({ action: "owner.school-isolation.mode", details: { from: "observe", to: "off" }, modeAtRecord: { mode: "observe" } });
    const stored = ctx.mem.names(OWNER_AUDIT_PREFIX).map(n => ctx.mem.getJson(n)).filter(e => e.action === "owner.school-isolation.mode");
    expect(stored.map(e => [e.actor, e.targetType, e.targetId, e.details.to]).sort()).toEqual([["owner:" + OWNER_ID, "platform", "school-isolation", "observe"], ["owner:" + OWNER_ID, "platform", "school-isolation", "off"]].sort());
  });

  it("no audit record → 503 AUDIT_UNAVAILABLE and the mode is not changed", async () => {
    const r = await isolationSet(ctx, "observe", ctx.owner, { ...ctx.deps, recordOwnerAuditEvent: async () => { throw new Error("audit down"); } });
    expect([r.status, r.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    expect(ctx.mem.has(SCHOOL_ISOLATION_DOC)).toBe(false);
  });

  it("an owner session without a recent step-up cannot switch, and nothing is recorded", async () => {
    ctx = setup({ stepUp: false });
    const r = await isolationSet(ctx, "observe");
    expect([r.status, r.jsonBody.code]).toEqual([403, "STEP_UP_REQUIRED"]);
    expect(ctx.mem.has(SCHOOL_ISOLATION_DOC)).toBe(false);
    expect(ctx.mem.names(OWNER_AUDIT_PREFIX).map(n => ctx.mem.getJson(n).action)).not.toContain("owner.school-isolation.mode");
    expect((await isolationGet(ctx)).status).toBe(200);   // reading needs no step-up
  });

  it("only «off» and «observe» are settable: enforce (a later phase) and anything else are refused, unrecorded and unwritten", async () => {
    for (const mode of ["enforce", "legacy", "OBSERVE", "", "on"]) {
      const r = await isolationSet(ctx, mode);
      expect([mode, r.status, r.jsonBody.code]).toEqual([mode, 409, "SCHOOL_ISOLATION_MODE_NOT_SETTABLE"]);
    }
    expect(ctx.mem.has(SCHOOL_ISOLATION_DOC)).toBe(false);
    expect(ctx.mem.names(OWNER_AUDIT_PREFIX)).toEqual([]);
    await expect(iso.writeSchoolIsolationMode(ctx.mem.container, "enforce", "owner:x")).rejects.toMatchObject({ code: "SCHOOL_ISOLATION_MODE_NOT_SETTABLE" });
    expect(ctx.mem.has(SCHOOL_ISOLATION_DOC)).toBe(false);
  });

  it("PIN (security) a teacher or a student token, or none, never reaches the switch or the list", async () => {
    const teacher = ctx.teacherToken(SARA);
    const student = createStudentToken({ userId: "sA", authVersion: 1 });
    const tries = [{}, { "x-builder-token": teacher }, { "x-owner-token": teacher }, { authorization: "Bearer " + teacher }, { "x-student-token": student }, { "x-owner-token": student }, { authorization: "Bearer " + student }];
    for (const h of tries) {
      expect([JSON.stringify(Object.keys(h)), (await isolationGet(ctx, h)).status]).toEqual([JSON.stringify(Object.keys(h)), 401]);
      expect([JSON.stringify(Object.keys(h)), (await isolationSet(ctx, "observe", h)).status]).toEqual([JSON.stringify(Object.keys(h)), 401]);
    }
    expect(ctx.mem.has(SCHOOL_ISOLATION_DOC)).toBe(false);
    expect(ctx.mem.names(OWNER_AUDIT_PREFIX)).toEqual([]);
  });

  it("an unreadable or corrupt mode reads as «off» with a technical warning — never observe, never enforce; the owner sees it", async () => {
    const warnings = [];
    const obs = { logWarn: (name, info) => warnings.push([name, info]) };
    for (const bad of [{ schemaVersion: 1, mode: "enforce" }, { schemaVersion: 2, mode: "observe" }, { schemaVersion: 1, mode: "observe ", }, "observe", 7]) {
      ctx.mem.setJson(SCHOOL_ISOLATION_DOC, bad);
      warnings.length = 0;
      expect(await iso.readSchoolIsolationMode(ctx.mem.container, {}, obs)).toEqual({ mode: "off", state: "invalid", updatedAt: "", updatedBy: "" });
      expect(warnings.map(w => w[0])).toEqual(["school.isolation_mode_invalid"]);
      expect((await isolationGet(ctx)).jsonBody).toMatchObject({ mode: "off", state: "invalid" });
      // the hook reads it as off: a cross-school enrolment records nothing
      const out = await iso.observeSchoolCrossing(ctx.mem.container, "shared-enrollment", async () => [{ fromTeacher: SARA, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: SCHOOL_B, classId: "cB" }], { obs });
      expect(out).toEqual({ mode: "off", recorded: [] });
    }
    const unreadable = failingReads(ctx, n => n === SCHOOL_ISOLATION_DOC);
    warnings.length = 0;
    expect(await iso.readSchoolIsolationMode(unreadable.container, {}, obs)).toMatchObject({ mode: "off", state: "unavailable" });
    expect(warnings).toEqual([["school.isolation_mode_unavailable", { reason: "ServerBusy" }]]);
    expect((await isolationGet(ctx, ctx.owner, unreadable)).jsonBody).toMatchObject({ mode: "off", state: "unavailable" });
    expect(aggregates(ctx)).toEqual([]);
    // the owner chooses again: the corrupt document is replaced (recorded from "off")
    ctx.mem.setJson(SCHOOL_ISOLATION_DOC, { schemaVersion: 1, mode: "enforce" });
    expect((await isolationSet(ctx, "observe")).jsonBody).toMatchObject({ ok: true, mode: "observe" });
    expect(ctx.mem.names(OWNER_AUDIT_PREFIX).map(n => ctx.mem.getJson(n)).find(e => e.action === "owner.school-isolation.mode").details).toEqual({ from: "off", to: "observe" });
  });
});

describe("SK2 observe: what each cross-teacher operation records", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); observe(ctx); });

  it("a shared enrolment into a class of ANOTHER school (the same name) → «would be refused», by ids only", async () => {
    const r = await ownerPost(ctx, "enroll-students", { classId: "cB", userIds: ["sA"] });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(r.jsonBody.enrolled).toBe(1);
    expect(userDoc(ctx, "sA").sharedClasses.map(x => x.classId)).toEqual(["cB"]);   // the operation itself happened
    expect(aggregates(ctx).map(a => pick(a, AGG_KEYS))).toEqual([{ operation: "shared-enrollment", outcome: "would-refuse", fromTeacher: SARA, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: SCHOOL_B, count: 1, lastClassId: "cB" }]);
    const events = observedEvents(ctx);
    expect(events.map(e => e.details)).toEqual([{ operation: "shared-enrollment", outcome: "would-refuse", fromTeacher: SARA, toTeacher: OMAR, classId: "cB", fromSchool: SCHOOL_A, toSchool: SCHOOL_B, count: 1 }]);
    expect(events[0]).toMatchObject({ actor: "system", targetType: "class", targetId: "cB" });
  });

  it("PIN the same school → nothing recorded (nothing would be refused)", async () => {
    expect((await ownerPost(ctx, "enroll-students", { classId: "cA2", userIds: ["sA"] })).status).toBe(200);
    expect((await ownerPost(ctx, "transfer", { classId: "cA", toAccountId: HIND, expectedFromAccountId: SARA })).status).toBe(200);
    expect(aggregates(ctx)).toEqual([]);
    expect(observedEvents(ctx)).toEqual([]);
  });

  it("a side without a known school → «unknown», never allowed: an unstamped student, an unstamped class, a teacher without a school", async () => {
    // a legacy student (no stamp) into a stamped class
    expect((await ownerPost(ctx, "enroll-students", { classId: "cA", userIds: ["sOld"] })).status).toBe(200);
    // a stamped student into a legacy class (no stamp)
    expect((await ownerPost(ctx, "enroll-students", { classId: "cOld", userIds: ["sB"] })).status).toBe(200);
    // a stamped class to a teacher with no school
    expect((await ownerPost(ctx, "transfer", { classId: "cA2", toAccountId: NOUR, expectedFromAccountId: HIND })).status).toBe(200);
    // a legacy class to a teacher of school A
    expect((await ownerPost(ctx, "transfer", { classId: "cOld", toAccountId: SARA, expectedFromAccountId: NOUR })).status).toBe(200);
    expect(aggregates(ctx).map(a => pick(a, AGG_KEYS))).toEqual([
      { operation: "class-transfer", outcome: "unknown", fromTeacher: HIND, toTeacher: NOUR, fromSchool: SCHOOL_A, toSchool: "unknown", count: 1, lastClassId: "cA2" },
      { operation: "class-transfer", outcome: "unknown", fromTeacher: NOUR, toTeacher: SARA, fromSchool: "unknown", toSchool: SCHOOL_A, count: 1, lastClassId: "cOld" },
      { operation: "shared-enrollment", outcome: "unknown", fromTeacher: OMAR, toTeacher: NOUR, fromSchool: SCHOOL_B, toSchool: "unknown", count: 1, lastClassId: "cOld" },
      { operation: "shared-enrollment", outcome: "unknown", fromTeacher: NOUR, toTeacher: SARA, fromSchool: "unknown", toSchool: SCHOOL_A, count: 1, lastClassId: "cA" }
    ]);
    expect(observedEvents(ctx).map(e => e.details.outcome)).toEqual(["unknown", "unknown", "unknown", "unknown"]);
  });

  it("a student without its own owner stamp counts its home class's teacher", async () => {
    ctx.mem.setJson("platform/users/sOld.json", { ...userDoc(ctx, "sOld"), ownerId: undefined });
    expect(userDoc(ctx, "sOld").ownerId).toBeUndefined();
    expect((await ownerPost(ctx, "enroll-students", { classId: "cB", userIds: ["sOld"] })).status).toBe(200);
    expect(aggregates(ctx).map(a => pick(a, ["fromTeacher", "toTeacher", "outcome"]))).toEqual([{ fromTeacher: NOUR, toTeacher: OMAR, outcome: "unknown" }]);
  });

  it("a class transfer to a teacher of another school → «would be refused» (the class's stamp against the new teacher's school)", async () => {
    const r = await ownerPost(ctx, "transfer", { classId: "cA", toAccountId: OMAR, expectedFromAccountId: SARA, reason: "معلم بديل" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(classDoc(ctx, "cA")).toMatchObject({ ownerId: OMAR, schoolId: SCHOOL_A });   // moved, stamp kept (H8-ق4)
    expect(aggregates(ctx).map(a => pick(a, AGG_KEYS))).toEqual([{ operation: "class-transfer", outcome: "would-refuse", fromTeacher: SARA, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: SCHOOL_B, count: 1, lastClassId: "cA" }]);
    expect(observedEvents(ctx)[0].details).toEqual({ operation: "class-transfer", outcome: "would-refuse", fromTeacher: SARA, toTeacher: OMAR, classId: "cA", fromSchool: SCHOOL_A, toSchool: SCHOOL_B, count: 1, resumed: false });
  });

  it("the class's own stamp decides, not its teacher's current school: SARA moved to school B, her class stamped A still crosses to OMAR", async () => {
    ctx.mem.setJson(teacherAccountName(SARA), { ...ctx.mem.getJson(teacherAccountName(SARA)), schoolId: SCHOOL_B });
    expect((await ownerPost(ctx, "transfer", { classId: "cA", toAccountId: OMAR, expectedFromAccountId: SARA })).status).toBe(200);
    expect(aggregates(ctx).map(a => pick(a, ["outcome", "fromSchool", "toSchool"]))).toEqual([{ outcome: "would-refuse", fromSchool: SCHOOL_A, toSchool: SCHOOL_B }]);
  });

  it("a student transfer into another school's class → «would be refused» (the student's stamp against the class's)", async () => {
    const r = await ownerPost(ctx, "student-transfer", { userId: "sA", fromClassId: "cA", toClassId: "cB" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(userDoc(ctx, "sA")).toMatchObject({ classId: "cB", ownerId: OMAR, schoolId: SCHOOL_A });
    expect(aggregates(ctx).map(a => pick(a, AGG_KEYS))).toEqual([{ operation: "student-transfer", outcome: "would-refuse", fromTeacher: SARA, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: SCHOOL_B, count: 1, lastClassId: "cB" }]);
    // into a class of the same school: nothing
    expect((await ownerPost(ctx, "student-transfer", { userId: "sA2", fromClassId: "cA", toClassId: "cA2" })).status).toBe(200);
    expect(aggregates(ctx)).toHaveLength(1);
  });

  it("copying a class's students counts each crossing once, grouped; repeated operations add to the count and move the last time", async () => {
    const r = await ownerPost(ctx, "copy-students", { fromClassId: "cA", classId: "cB" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(r.jsonBody.enrolled).toBe(2);
    expect(aggregates(ctx).map(a => pick(a, ["operation", "outcome", "count"]))).toEqual([{ operation: "shared-enrollment", outcome: "would-refuse", count: 2 }]);
    expect(observedEvents(ctx).map(e => e.details.count)).toEqual([2]);
    const first = aggregates(ctx)[0];
    await new Promise(res => setTimeout(res, 5));
    ctx.mem.setJson("platform/classes/cB2.json", { ...classDoc(ctx, "cB"), classId: "cB2" });   // another class of OMAR, school B
    expect((await ownerPost(ctx, "enroll-students", { classId: "cB2", userIds: ["sA"] })).status).toBe(200);
    const after = aggregates(ctx);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ count: 3, firstAt: first.firstAt, lastClassId: "cB2" });
    expect(after[0].lastAt > first.lastAt).toBe(true);
  });

  it("the owner's list joins display names to the stored ids; the records themselves hold no name and no identity number", async () => {
    await ownerPost(ctx, "enroll-students", { classId: "cB", userIds: ["sA", "sA2"] });
    await ownerPost(ctx, "transfer", { classId: "cOld", toAccountId: OMAR, expectedFromAccountId: NOUR });
    const r = await isolationGet(ctx);
    expect(r.status).toBe(200);
    expect(r.jsonBody.observations.map(o => [o.operation, o.outcome, o.count, o.fromTeacherName, o.toTeacherName, o.fromSchoolName, o.toSchoolName, o.fromSchool, o.toSchool]).sort()).toEqual([
      ["class-transfer", "unknown", 1, "معلم t.nour", "معلم t.omar", "", SAME_NAME, "unknown", SCHOOL_B],
      ["shared-enrollment", "would-refuse", 2, "معلم t.sara", "معلم t.omar", SAME_NAME, SAME_NAME, SCHOOL_A, SCHOOL_B]
    ]);
    const stored = JSON.stringify([...aggregates(ctx), ...observedEvents(ctx)]);
    for (const secret of [...STUDENT_NAMES, ...IDS, SAME_NAME, "sA", "sA2", "معلم", "t.sara"]) expect([secret, stored.includes(secret)]).toEqual([secret, false]);
    for (const doc of aggregates(ctx)) expect(Object.keys(doc).sort()).toEqual(["count", "firstAt", "fromSchool", "fromTeacher", "lastAt", "lastClassId", "operation", "outcome", "schemaVersion", "toSchool", "toTeacher"]);
    for (const e of observedEvents(ctx)) expect(Object.keys(e.details).sort()).toEqual(expect.arrayContaining(["classId", "count", "fromSchool", "fromTeacher", "operation", "outcome", "toSchool", "toTeacher"]));
  });

  it("an id that is not an opaque teacher id is never written: a legacy owner name reads as «unknown»", async () => {
    ctx.mem.setJson("platform/classes/cNamed.json", { schemaVersion: 1, classId: "cNamed", ownerId: "ahmad.teacher", name: "صف", active: true });
    const out = await iso.observeSchoolCrossing(ctx.mem.container, "class-transfer", async () => [{ fromTeacher: "ahmad.teacher", toTeacher: OMAR, classId: "c/../x", fromSchool: "مدرسة", toSchool: SCHOOL_B }]);
    expect(out.recorded).toEqual([{ outcome: "unknown", count: 1 }]);
    expect(aggregates(ctx).map(a => pick(a, AGG_KEYS))).toEqual([{ operation: "class-transfer", outcome: "unknown", fromTeacher: "unknown", toTeacher: OMAR, fromSchool: "unknown", toSchool: SCHOOL_B, count: 1, lastClassId: "unknown" }]);
    expect(JSON.stringify(observedEvents(ctx))).not.toContain("ahmad");
  });

  it("an unknown operation kind and the same teacher on both sides are not crossings", async () => {
    expect((await iso.observeSchoolCrossing(ctx.mem.container, "volunteer", async () => [{ fromTeacher: SARA, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: SCHOOL_B }])).recorded).toEqual([]);
    expect((await iso.observeSchoolCrossing(ctx.mem.container, "shared-enrollment", async () => [{ fromTeacher: SARA, toTeacher: SARA, fromSchool: SCHOOL_A, toSchool: SCHOOL_B }])).recorded).toEqual([]);
    expect(aggregates(ctx)).toEqual([]);
  });

  it("the decision itself: ids only; anything that is not a valid school id is «unknown»", () => {
    expect(iso.decideSchools(SCHOOL_A, SCHOOL_A)).toBe("same");
    expect(iso.decideSchools(SCHOOL_A, SCHOOL_B)).toBe("would-refuse");
    for (const [a, b] of [[SCHOOL_A, undefined], [undefined, SCHOOL_B], [null, null], ["", ""], [SAME_NAME, SAME_NAME], [SCHOOL_A, "sch_AAAAAAAAAAAAAAAA"], ["unknown", "unknown"]]) {
      expect([a, b, iso.decideSchools(a, b)]).toEqual([a, b, "unknown"]);
    }
  });
});

describe("SK2 PIN nothing changes for the operation, whatever the mode or a failure", () => {
  it("PIN the default mode records nothing and adds nothing to any record", async () => {
    const ctx = setup();
    expect((await ownerPost(ctx, "enroll-students", { classId: "cB", userIds: ["sA"] })).status).toBe(200);
    expect((await ownerPost(ctx, "transfer", { classId: "cA2", toAccountId: OMAR, expectedFromAccountId: HIND })).status).toBe(200);
    expect((await ownerPost(ctx, "student-transfer", { userId: "sA2", fromClassId: "cA", toClassId: "cB" })).status).toBe(200);
    expect(ctx.mem.names(OBSERVATION_PREFIX)).toEqual([]);
    expect(observedEvents(ctx)).toEqual([]);
    const audits = JSON.stringify([...ctx.mem.names(AUDIT_PREFIX), ...ctx.mem.names(OWNER_AUDIT_PREFIX)].map(n => ctx.mem.getJson(n)));
    expect(audits).not.toContain("school.isolation");
    expect(audits).not.toContain(SCHOOL_A);
  });

  it("PIN+NEW every answer, and every student and class document, is the same in observe (which did record) as in off", async () => {
    const run = async mode => {
      const ctx = setup();
      if (mode === "observe") observe(ctx);
      const answers = [
        await ownerPost(ctx, "enroll-students", { classId: "cB", userIds: ["sA", "sOld"] }),
        await ownerPost(ctx, "copy-students", { fromClassId: "cA", classId: "cOld" }),
        await ownerPost(ctx, "student-transfer", { userId: "sA2", fromClassId: "cA", toClassId: "cB" }),
        await ownerPost(ctx, "transfer", { classId: "cA2", toAccountId: OMAR, expectedFromAccountId: HIND })
      ].map(r => ({ status: r.status, body: stable(r.jsonBody) }));
      const docs = ["sA", "sA2", "sOld", "sB"].map(id => { const { updatedAt: _u, sharedClasses, sharedHistory, transferHistory, directSince: _d, ...rest } = userDoc(ctx, id); return { ...rest, sharedClasses: (sharedClasses || []).map(x => x.classId), sharedHistory: (sharedHistory || []).map(x => x.classId + x.action), transferHistory: (transferHistory || []).map(x => x.toClassId) }; });
      const classes = ["cA", "cA2", "cB", "cOld"].map(id => { const { updatedAt: _u, ownerHistory, ...rest } = classDoc(ctx, id); return { ...rest, ownerHistory: (ownerHistory || []).map(h => h.from + ">" + h.to) }; });
      return { answers, docs, classes, observed: ctx.mem.names(OBSERVATION_PREFIX).length };
    };
    const off = await run("off"), on = await run("observe");
    expect(off.observed).toBe(0);
    expect(on.observed).toBeGreaterThan(0);
    expect(on.answers).toEqual(off.answers);
    expect(on.docs).toEqual(off.docs);
    expect(on.classes).toEqual(off.classes);
    expect(off.answers.map(a => a.status)).toEqual([200, 200, 200, 200]);
  });

  it("PIN a recording that fails never blocks and never changes the answer (aggregate and audit writes failing)", async () => {
    const ok = setup(); observe(ok);
    const okAnswer = await ownerPost(ok, "enroll-students", { classId: "cB", userIds: ["sA"] });
    const ctx = setup(); observe(ctx);
    const broken = failingWrites(ctx, [OBSERVATION_PREFIX]);
    const r = await ownerPost(ctx, "enroll-students", { classId: "cB", userIds: ["sA"] }, broken);
    expect([r.status, stable(r.jsonBody)]).toEqual([okAnswer.status, stable(okAnswer.jsonBody)]);
    expect(userDoc(ctx, "sA").sharedClasses.map(x => x.classId)).toEqual(["cB"]);
    expect(ctx.mem.names(OBSERVATION_PREFIX)).toEqual([]);
    const t = await ownerPost(ctx, "transfer", { classId: "cA", toAccountId: OMAR, expectedFromAccountId: SARA }, broken);
    expect(t.status).toBe(200);
    expect(classDoc(ctx, "cA").ownerId).toBe(OMAR);
    const s = await ownerPost(ctx, "student-transfer", { userId: "sB", fromClassId: "cB", toClassId: "cA2" }, broken);
    expect(s.status).toBe(200);
    expect(userDoc(ctx, "sB").classId).toBe("cA2");
    expect(ctx.mem.names(OBSERVATION_PREFIX)).toEqual([]);
  });

  it("PIN+NEW a mode, a side or a school that cannot be read never blocks: the operation answers as always (and an unreadable side is «unknown»)", async () => {
    const ctx = setup(); observe(ctx);
    const warnings = [];
    const obs = { logWarn: (name) => warnings.push(name), logError: () => {}, logInfo: () => {} };
    const modeDown = failingReads(ctx, n => n === SCHOOL_ISOLATION_DOC);
    expect((await ownerClasses({ method: "POST", params: { action: "enroll-students" }, headers: hdr(ctx.owner), json: async () => ({ classId: "cB", userIds: ["sA"] }) }, modeDown, obs)).status).toBe(200);
    expect(warnings).toContain("school.isolation_mode_unavailable");
    expect(ctx.mem.names(OBSERVATION_PREFIX)).toEqual([]);
    // the new teacher's account / school cannot be read: the class moves, the crossing is «unknown»
    const accountsDown = failingReads(ctx, n => n.startsWith("platform/schools/"));
    expect((await ownerPost(ctx, "transfer", { classId: "cA2", toAccountId: OMAR, expectedFromAccountId: HIND }, accountsDown)).status).toBe(200);
    expect(aggregates(ctx).map(a => pick(a, AGG_KEYS))).toEqual([{ operation: "class-transfer", outcome: "unknown", fromTeacher: HIND, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: "unknown", count: 1, lastClassId: "cA2" }]);
    // the new class cannot be read for a student transfer: the student moves, the crossing is «unknown» on that side
    const classDown = failingReads(ctx, n => n === "platform/classes/cB.json");
    expect((await ownerPost(ctx, "student-transfer", { userId: "sA", fromClassId: "cA", toClassId: "cB" }, classDown)).status).not.toBe(200);   // the route itself reads the class first
    const direct = await cjs("../src/lib/teacher-transfer.js").transferStudent(classDown.container, { userId: "sA", fromClassId: "cA", toClassId: "cB", from: SARA, to: OMAR, actor: "owner:" + OWNER_ID });
    expect(direct.ledger).toMatchObject({ kind: "student", toClassId: "cB", complete: true });
    expect(aggregates(ctx).find(a => a.operation === "student-transfer")).toMatchObject({ outcome: "unknown", fromSchool: SCHOOL_A, toSchool: "unknown", fromTeacher: SARA, toTeacher: OMAR });
    // the resolver itself throws: one «unknown» crossing, never an exception
    const out = await iso.observeSchoolCrossing(ctx.mem.container, "student-transfer", async () => { throw new Error("boom"); });
    expect(out.recorded).toEqual([{ outcome: "unknown", count: 1 }]);
  });

  it("PIN a refused operation records nothing and is refused exactly as before (nothing crossed)", async () => {
    const ctx = setup(); observe(ctx);
    const r = await ownerPost(ctx, "transfer", { classId: "cA", toAccountId: OMAR, expectedFromAccountId: HIND });
    expect([r.status, r.jsonBody.code]).toEqual([409, "TRANSFER_STALE"]);
    const again = await ownerPost(ctx, "enroll-students", { classId: "cA", userIds: ["sA"] });   // already in its home class
    expect([again.status, again.jsonBody.enrolled, again.jsonBody.already]).toEqual([200, 0, 1]);
    expect(ctx.mem.names(OBSERVATION_PREFIX)).toEqual([]);
  });
});

// RF1 (review finding F1): the owner list's read path. The write path never stores these documents (it writes only opaque ids and a
// positive count), so these pin a defence on a corrupt or very long store — behaviour that was already correct, hence PIN, not fail-first.
describe("SK2 PIN the owner's list read path: newest first, bounded, corrupt documents left out, ids sanitised", () => {
  const T0 = Date.parse("2026-01-01T00:00:00.000Z");
  const at = minutes => new Date(T0 + minutes * 60e3).toISOString();
  const agg = (i, over = {}) => ({ schemaVersion: 1, operation: "shared-enrollment", outcome: "would-refuse", fromTeacher: SARA, toTeacher: OMAR, fromSchool: SCHOOL_A, toSchool: SCHOOL_B, count: 1, firstAt: at(i), lastAt: at(i), lastClassId: "c" + i, ...over });
  /** 501 valid aggregates in a shuffled order, a valid one carrying a legacy owner name (the newest), and corrupt ones newer still. */
  function plant(ctx) {
    const order = Array.from({ length: 501 }, (_, i) => i).sort((a, b) => ((a * 7919) % 501) - ((b * 7919) % 501));
    for (const i of order) ctx.mem.setJson(OBSERVATION_PREFIX + "v" + i + ".json", agg(i));
    ctx.mem.setJson(OBSERVATION_PREFIX + "legacy.json", agg(900, { fromTeacher: "t.sara", toTeacher: "Omar Teacher", lastClassId: "cLegacy" }));
    ctx.mem.setJson(OBSERVATION_PREFIX + "zero.json", agg(1000, { count: 0, lastClassId: "cZero" }));
    ctx.mem.setJson(OBSERVATION_PREFIX + "negative.json", agg(1001, { count: -3, lastClassId: "cNegative" }));
    ctx.mem.setJson(OBSERVATION_PREFIX + "nan.json", agg(1002, { count: "many", lastClassId: "cNaN" }));
    ctx.mem.setJson(OBSERVATION_PREFIX + "schema.json", agg(1003, { schemaVersion: 2, lastClassId: "cSchema" }));
    ctx.mem.setJson(OBSERVATION_PREFIX + "operation.json", agg(1004, { operation: "volunteer-add-class", lastClassId: "cOperation" }));
  }
  const check = rows => {
    expect(rows.length).toBe(iso.MAX_LISTED);                                           // 502 valid documents, 500 listed
    expect(iso.MAX_LISTED).toBe(500);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].lastAt >= rows[i].lastAt).toBe(true);   // newest first
    expect(rows[0].lastClassId).toBe("cLegacy");                                         // the newest valid one
    expect([rows[0].fromTeacher, rows[0].toTeacher]).toEqual(["unknown", "unknown"]);   // a stored legacy name is never returned
    expect(rows[1].lastClassId).toBe("c500");
    expect(rows.at(-1).lastClassId).toBe("c2");                                          // c0 and c1, the oldest, fall past the bound
    expect(rows.filter(r => !(r.count > 0))).toEqual([]);
    for (const corrupt of ["cZero", "cNegative", "cNaN", "cSchema", "cOperation", "c0", "c1"]) expect(rows.some(r => r.lastClassId === corrupt)).toBe(false);
    expect(rows.every(r => r.fromTeacher === SARA || r.fromTeacher === "unknown")).toBe(true);
  };
  it("PIN the library: 500 rows, newest first, no zero / negative / malformed count, no non-opaque teacher id", async () => {
    const ctx = setup(); plant(ctx);
    check(await iso.listSchoolIsolationObservations(ctx.mem.container));
  });
  it("PIN the owner's GET answers the same rows (and joins no name to a sanitised id)", async () => {
    const ctx = setup(); plant(ctx);
    const r = await isolationGet(ctx);
    expect(r.status).toBe(200);
    check(r.jsonBody.observations);
    expect([r.jsonBody.observations[0].fromTeacherName, r.jsonBody.observations[1].fromTeacherName]).toEqual(["", "معلم t.sara"]);
  });
});

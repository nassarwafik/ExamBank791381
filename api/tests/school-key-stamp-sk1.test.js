import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

// Tadris+ SK1 — the school key stamped at creation (H8-1; docs/enterprise-school-key-stamp-sk1.md). TEST data only (synthetic names,
// synthetic identity numbers). Real handlers on an in-memory container.
//   NEW: a new class carries `schoolId` = its owning teacher's school (the stored account, never the request), when that school exists;
//        a new student carries the school stamped on the class it is created in.
//   PIN: no school → no field at all; a missing or invalid school → no field; a read failure never blocks creation and guesses nothing;
//        no response to a teacher changes; the teacher changing school, a class transfer, a student transfer and a shared enrolment
//        never rewrite a stamp; documents that existed before are never stamped.

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "sk1-school-key-stamp-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: ownerClasses } = await import("../src/functions/owner-classes.js");
const { handler: ownerSchools } = await import("../src/functions/owner-schools.js");
const { handler: classrooms } = await import("../src/functions/manage-classrooms.js");
const { handler: students } = await import("../src/functions/manage-students.js");
const { handler: platformLogin } = await import("../src/functions/platform-login.js");
const { handler: studentProfile } = await import("../src/functions/student-profile.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../src/lib/identity/teacher-token.js");
const { AUDIT_PREFIX, OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");

const OWNER_ID = "own_0011223344556677";
const SARA = "t_00112233445566aa", OMAR = "t_00112233445566bb", NOUR = "t_00112233445566cc", RAMI = "t_00112233445566dd", LINA = "t_00112233445566ee";
const SCHOOL_A = "sch_aaaaaaaaaaaaaaaa", SCHOOL_B = "sch_bbbbbbbbbbbbbbbb", SCHOOL_GONE = "sch_dddddddddddddddd", SCHOOL_BAD = "sch_eeeeeeeeeeeeeeee";
const schoolDoc = (schoolId, name) => ({ schemaVersion: 1, schoolId, name, profilePhoto: null, createdAt: "2026-12-01T00:00:00.000Z", createdBy: "owner:" + OWNER_ID, updatedAt: "2026-12-01T00:00:00.000Z" });
const CLASS = { name: "العاشر أ", grade: "10", schoolYear: "2026-2027" };
let idSeq = 0;
const nextIdentity = () => String(400000000 + (++idSeq));

const hdr = h => ({ get: k => h[String(k).toLowerCase()] ?? null });
function setup({ owner = true } = {}) {
  resetOperatorGateCache();
  const mem = createMemoryContainer();
  const now = Date.now();
  // SARA → school A; OMAR → school B; NOUR → no school; RAMI → a school that does not exist; LINA → a school document that does not validate
  for (const [id, username, schoolId] of [[SARA, "t.sara", SCHOOL_A], [OMAR, "t.omar", SCHOOL_B], [NOUR, "t.nour", null], [RAMI, "t.rami", SCHOOL_GONE], [LINA, "t.lina", SCHOOL_BAD]]) {
    mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username, displayName: username, status: "active", credential: { algo: "scrypt" }, authVersion: 1, ...(schoolId === null ? {} : { schoolId }) });
  }
  mem.setJson("platform/schools/" + SCHOOL_A + ".json", schoolDoc(SCHOOL_A, "مدرسة تجريبية أ"));
  mem.setJson("platform/schools/" + SCHOOL_B + ".json", schoolDoc(SCHOOL_B, "مدرسة تجريبية ب"));
  mem.setJson("platform/schools/" + SCHOOL_BAD + ".json", { ...schoolDoc(SCHOOL_BAD, ""), schemaVersion: 2 });
  const headers = {};
  if (owner) {
    mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
    mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
    const sid = "c".repeat(32);
    mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now });
    headers.owner = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
  }
  // documents that exist BEFORE SK1: an unowned class with its student, and SARA's old class with its student (no stamp on either)
  mem.setJson("platform/classes/legacy.json", { classId: "legacy", name: "صف قديم", grade: "9", schoolYear: "2025", active: true, studentIds: ["sLegacy"] });
  mem.setJson("platform/users/sLegacy.json", { schemaVersion: 3, role: "student", userId: "sLegacy", classId: "legacy", displayName: "طالب قديم", code: "300000009", identityNumber: "300000009", active: true, archived: false, authVersion: 1 });
  mem.setJson("platform/classes/saraOld.json", { schemaVersion: 1, classId: "saraOld", ownerId: SARA, name: "صف سارة القديم", grade: "11", schoolYear: "2025", active: true, studentIds: ["sOld"] });
  mem.setJson("platform/users/sOld.json", { schemaVersion: 3, role: "student", userId: "sOld", classId: "saraOld", ownerId: SARA, displayName: "طالب سارة القديم", code: "300000008", identityNumber: "300000008", active: true, archived: false, authVersion: 1 });
  const deps = { getContainer: () => mem.container, container: mem.container };
  const teacher = id => ({ "x-builder-token": recordedManagedToken(mem, { accountId: id, sid: newTeacherSessionId(), authVersion: 1 }).token });
  return { mem, deps, teacher, ...headers };
}
/** A container whose school documents cannot be read (a storage fault, not a 404); everything else is the memory container. */
function schoolsUnreadable(ctx) {
  const base = ctx.mem.container;
  const container = new Proxy(base, {
    get(target, prop) {
      if (prop !== "getBlobClient") return Reflect.get(target, prop);
      return name => (String(name).startsWith("platform/schools/")
        ? { async download() { const e = new Error("storage busy"); e.statusCode = 503; e.code = "ServerBusy"; throw e; } }
        : base.getBlobClient(name));
    }
  });
  return { ...ctx.deps, getContainer: () => container, container };
}
const warnings = () => { const list = []; return { list, obs: { logWarn: (name, data) => list.push({ name, data }), logError: () => {} } }; };

const createClass = (ctx, who, body = {}, deps = ctx.deps, obs = null) => classrooms({ method: "POST", url: "https://x/api/classrooms", headers: hdr(ctx.teacher(who)), json: async () => ({ action: "create", ...CLASS, ...body }) }, deps, obs);
const teacherClassList = (ctx, who) => classrooms({ method: "GET", url: "https://x/api/classrooms", headers: hdr(ctx.teacher(who)) }, ctx.deps);
const ownerPost = (ctx, action, body, deps = ctx.deps, obs = null) => ownerClasses({ method: "POST", url: "https://x/api/owner-classes/" + action, params: { action }, headers: hdr(ctx.owner), json: async () => body }, deps, obs);
const studentPost = (ctx, who, body, deps = ctx.deps, obs = null) => students({ method: "POST", url: "https://x/api/students", headers: hdr(ctx.teacher(who)), json: async () => body }, deps, obs);
const teacherStudentList = (ctx, who) => students({ method: "GET", url: "https://x/api/students?includeArchived=1", headers: hdr(ctx.teacher(who)) }, ctx.deps);
const link = (ctx, accountId, schoolId) => ownerSchools({ method: "POST", params: { action: "link" }, headers: hdr(ctx.owner), json: async () => ({ accountId, schoolId }) }, ctx.deps);
const classDoc = (ctx, id) => ctx.mem.getJson("platform/classes/" + id + ".json");
const userDoc = (ctx, id) => ctx.mem.getJson("platform/users/" + id + ".json");
const hasSchool = doc => Object.prototype.hasOwnProperty.call(doc, "schoolId");
const newStudent = (classId, extra = {}) => ({ action: "create", classId, firstName: "طالب", familyName: "تجريبي", identityNumber: nextIdentity(), ...extra });
const row = () => ({ firstName: "طالب", familyName: "مستورد", identityNumber: nextIdentity() });
const allAudits = ctx => [...ctx.mem.names(AUDIT_PREFIX), ...ctx.mem.names(OWNER_AUDIT_PREFIX)].map(n => ctx.mem.getJson(n));

describe("SK1 a NEW class carries its owning teacher's school", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  it("the teacher's own «إنشاء الصف»: stamped with the account's school; the answer, the list and the audit are unchanged", async () => {
    const r = await createClass(ctx, SARA);
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const { classId } = r.jsonBody.classroom;
    expect(classDoc(ctx, classId)).toMatchObject({ classId, ownerId: SARA, schoolId: SCHOOL_A });
    // the teacher's answer and list keep their exact pre-SK1 keys (the stamp is a stored record only)
    expect(Object.keys(r.jsonBody.classroom).sort()).toEqual(["active", "classId", "classType", "createdAt", "grade", "name", "programCode", "programCodes", "schoolYear", "studentCount"]);
    const row0 = (await teacherClassList(ctx, SARA)).jsonBody.classes.find(c => c.classId === classId);
    expect(row0).toBeTruthy();
    expect(hasSchool(row0)).toBe(false);
    expect(JSON.stringify((await teacherClassList(ctx, SARA)).jsonBody)).not.toContain(SCHOOL_A);
    expect(JSON.stringify(allAudits(ctx))).not.toContain(SCHOOL_A);
  });

  it("the same with a request key (create-only write); a repeat answers the same class and writes nothing", async () => {
    const a = await createClass(ctx, SARA, { requestKey: "sk1-request-0001" });
    const b = await createClass(ctx, SARA, { requestKey: "sk1-request-0001" });
    expect([a.status, b.status, b.jsonBody.duplicate]).toEqual([200, 200, true]);
    expect(classDoc(ctx, a.jsonBody.classroom.classId).schoolId).toBe(SCHOOL_A);
    expect(hasSchool(b.jsonBody.classroom)).toBe(false);
  });

  it("the owner's «إنشاء صف» for a teacher: stamped with THAT teacher's school; the owner's answer and audit are unchanged", async () => {
    const r = await ownerPost(ctx, "create", { accountId: OMAR, ...CLASS });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(201);
    const { classId } = r.jsonBody.classroom;
    expect(classDoc(ctx, classId)).toMatchObject({ ownerId: OMAR, schoolId: SCHOOL_B });
    expect(hasSchool(r.jsonBody.classroom)).toBe(false);
    expect(allAudits(ctx).find(e => e.action === "owner.class.created").details).toEqual({ accountId: OMAR, grade: "10", schoolYear: "2026-2027" });
  });

  it("PIN never from the request: a schoolId in the body is ignored on both routes", async () => {
    const a = await createClass(ctx, SARA, { schoolId: SCHOOL_B });
    expect(classDoc(ctx, a.jsonBody.classroom.classId).schoolId).toBe(SCHOOL_A);
    const b = await createClass(ctx, NOUR, { schoolId: SCHOOL_A });
    expect(hasSchool(classDoc(ctx, b.jsonBody.classroom.classId))).toBe(false);
    const c = await ownerPost(ctx, "create", { accountId: NOUR, ...CLASS, schoolId: SCHOOL_A });
    expect(hasSchool(classDoc(ctx, c.jsonBody.classroom.classId))).toBe(false);
    const d = await ownerPost(ctx, "create", { accountId: SARA, ...CLASS, schoolId: SCHOOL_B });
    expect(classDoc(ctx, d.jsonBody.classroom.classId).schoolId).toBe(SCHOOL_A);
  });

  it("PIN a teacher without a school, linked to a school that does not exist, or to one that does not validate: no field at all", async () => {
    for (const who of [NOUR, RAMI, LINA]) {
      const t = await createClass(ctx, who);
      expect([who, t.status]).toEqual([who, 200]);
      expect([who, hasSchool(classDoc(ctx, t.jsonBody.classroom.classId))]).toEqual([who, false]);
      const o = await ownerPost(ctx, "create", { accountId: who, ...CLASS });
      expect([who, o.status]).toEqual([who, 201]);
      expect([who, hasSchool(classDoc(ctx, o.jsonBody.classroom.classId))]).toEqual([who, false]);
    }
    // a link that is not a school id at all
    ctx.mem.setJson(teacherAccountName(NOUR), { ...ctx.mem.getJson(teacherAccountName(NOUR)), schoolId: "../platform/schools/" + SCHOOL_A });
    const odd = await createClass(ctx, NOUR);
    expect(hasSchool(classDoc(ctx, odd.jsonBody.classroom.classId))).toBe(false);
  });

  it("PIN a school that cannot be read never blocks the creation and is never guessed: no field, a technical warning", async () => {
    const faulty = schoolsUnreadable(ctx);
    const w1 = warnings();
    const t = await createClass(ctx, SARA, {}, faulty, w1.obs);
    expect(t.status, JSON.stringify(t.jsonBody)).toBe(200);
    expect(hasSchool(classDoc(ctx, t.jsonBody.classroom.classId))).toBe(false);
    expect(w1.list).toEqual([{ name: "school.stamp_unavailable", data: { where: "teacher", reason: "ServerBusy" } }]);
    const w2 = warnings();
    const o = await ownerPost(ctx, "create", { accountId: SARA, ...CLASS }, faulty, w2.obs);
    expect(o.status, JSON.stringify(o.jsonBody)).toBe(201);
    expect(hasSchool(classDoc(ctx, o.jsonBody.classroom.classId))).toBe(false);
    expect(w2.list).toEqual([{ name: "school.stamp_unavailable", data: { where: "account", reason: "ServerBusy" } }]);
  });

  it("PIN a BUILDER_USERS session is never stamped, even if its claims named a school", async () => {
    const deps = { ...ctx.deps, requireBuilderAuth: () => ({ ok: true, user: { ver: 2, am: "multi-user", role: "teacher", sub: SARA, schoolId: SCHOOL_A } }) };
    const r = await classrooms({ method: "POST", url: "https://x/api/classrooms", headers: hdr({}), json: async () => ({ action: "create", ...CLASS }) }, deps);
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const doc = classDoc(ctx, r.jsonBody.classroom.classId);
    expect(doc.ownerId).toBe(SARA);
    expect(hasSchool(doc)).toBe(false);
  });

  it("PIN a shared-password session (no tenant) is never stamped", async () => {
    const solo = setup({ owner: false });
    const deps = { ...solo.deps, requireBuilderAuth: () => ({ ok: true, user: { ver: 2, am: "legacy", role: "teacher", sub: "teacher", schoolId: SCHOOL_A } }) };
    const r = await classrooms({ method: "POST", url: "https://x/api/classrooms", headers: hdr({}), json: async () => ({ action: "create", ...CLASS }) }, deps);
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const doc = classDoc(solo, r.jsonBody.classroom.classId);
    expect(hasSchool(doc)).toBe(false);
    expect(doc.ownerId).toBeUndefined();
  });
});

describe("SK1 a NEW student carries the school of the class it is created in", () => {
  let ctx, stamped, plain;
  beforeEach(async () => {
    ctx = setup();
    stamped = (await createClass(ctx, SARA)).jsonBody.classroom.classId;     // school A
    plain = (await createClass(ctx, NOUR)).jsonBody.classroom.classId;       // no school
  });

  it("the teacher adds one student: stamped like its ownerId; the answer and the roster are unchanged", async () => {
    const r = await studentPost(ctx, SARA, newStudent(stamped));
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const id = r.jsonBody.student.userId;
    expect(userDoc(ctx, id)).toMatchObject({ classId: stamped, ownerId: SARA, schoolId: SCHOOL_A });
    expect(hasSchool(r.jsonBody.student)).toBe(false);
    expect(JSON.stringify(r.jsonBody)).not.toContain(SCHOOL_A);
    const listed = (await teacherStudentList(ctx, SARA)).jsonBody;
    expect(listed.students.map(s => s.userId)).toContain(id);
    expect(JSON.stringify(listed)).not.toContain(SCHOOL_A);
  });

  it("the teacher's bulk import: every new row is stamped", async () => {
    const r = await studentPost(ctx, SARA, { action: "bulkimport", classId: stamped, students: [row(), row(), row()] });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const ids = r.jsonBody.credentials.map(c => c.userId);
    expect(ids).toHaveLength(3);
    for (const id of ids) expect(userDoc(ctx, id).schoolId).toBe(SCHOOL_A);
    expect(JSON.stringify(r.jsonBody)).not.toContain(SCHOOL_A);
  });

  it("the owner adds one student or imports a list: stamped from the class", async () => {
    const one = await ownerPost(ctx, "add-student", { classId: stamped, firstName: "طالب", familyName: "من المالك", identityNumber: nextIdentity() });
    expect(one.status, JSON.stringify(one.jsonBody)).toBe(201);
    expect(userDoc(ctx, one.jsonBody.student.userId).schoolId).toBe(SCHOOL_A);
    const list = await ownerPost(ctx, "import-students", { classId: stamped, students: [row(), row()] });
    expect(list.status, JSON.stringify(list.jsonBody)).toBe(200);
    for (const c of list.jsonBody.credentials) expect(userDoc(ctx, c.userId).schoolId).toBe(SCHOOL_A);
  });

  it("PIN a class without a stamp (no school, or created before SK1) gives its students none, on every path", async () => {
    const a = await studentPost(ctx, NOUR, newStudent(plain));
    const b = await studentPost(ctx, SARA, newStudent("saraOld"));
    const c = await studentPost(ctx, NOUR, { action: "bulkimport", classId: plain, students: [row()] });
    const d = await ownerPost(ctx, "import-students", { classId: "saraOld", students: [row()] });
    for (const id of [a.jsonBody.student.userId, b.jsonBody.student.userId, c.jsonBody.credentials[0].userId, d.jsonBody.credentials[0].userId]) expect(hasSchool(userDoc(ctx, id))).toBe(false);
  });

  it("PIN never from the request: a schoolId in the body is ignored", async () => {
    const a = await studentPost(ctx, NOUR, newStudent(plain, { schoolId: SCHOOL_A }));
    expect(hasSchool(userDoc(ctx, a.jsonBody.student.userId))).toBe(false);
    const b = await studentPost(ctx, SARA, newStudent(stamped, { schoolId: SCHOOL_B }));
    expect(userDoc(ctx, b.jsonBody.student.userId).schoolId).toBe(SCHOOL_A);
    const c = await studentPost(ctx, NOUR, { action: "bulkimport", classId: plain, students: [{ ...row(), schoolId: SCHOOL_A }] });
    expect(hasSchool(userDoc(ctx, c.jsonBody.credentials[0].userId))).toBe(false);
  });

  it("PIN a class stamped with a school that no longer validates gives its students none", async () => {
    for (const bad of [SCHOOL_GONE, SCHOOL_BAD]) {
      ctx.mem.setJson("platform/classes/" + stamped + ".json", { ...classDoc(ctx, stamped), schoolId: bad });
      const r = await studentPost(ctx, SARA, newStudent(stamped));
      expect([bad, r.status]).toEqual([bad, 200]);
      expect([bad, hasSchool(userDoc(ctx, r.jsonBody.student.userId))]).toEqual([bad, false]);
      const l = await studentPost(ctx, SARA, { action: "bulkimport", classId: stamped, students: [row()] });
      expect([bad, hasSchool(userDoc(ctx, l.jsonBody.credentials[0].userId))]).toEqual([bad, false]);
    }
  });

  it("PIN a school that cannot be read never blocks the creation and is never guessed: no field, a technical warning", async () => {
    const faulty = schoolsUnreadable(ctx);
    const w = warnings();
    const one = await studentPost(ctx, SARA, newStudent(stamped), faulty, w.obs);
    expect(one.status, JSON.stringify(one.jsonBody)).toBe(200);
    expect(hasSchool(userDoc(ctx, one.jsonBody.student.userId))).toBe(false);
    const many = await studentPost(ctx, SARA, { action: "bulkimport", classId: stamped, students: [row(), row()] }, faulty, w.obs);
    expect(many.status, JSON.stringify(many.jsonBody)).toBe(200);
    expect(many.jsonBody.credentials).toHaveLength(2);
    for (const c of many.jsonBody.credentials) expect(hasSchool(userDoc(ctx, c.userId))).toBe(false);
    expect(w.list).toEqual([{ name: "school.stamp_unavailable", data: { where: "class", reason: "ServerBusy" } }, { name: "school.stamp_unavailable", data: { where: "class", reason: "ServerBusy" } }]);
  });
});

describe("SK1 a stamp is written once and never rewritten (owner decision H8-ق4)", () => {
  let ctx, classA, studentA;
  beforeEach(async () => {
    ctx = setup();
    classA = (await createClass(ctx, SARA)).jsonBody.classroom.classId;
    studentA = (await studentPost(ctx, SARA, newStudent(classA))).jsonBody.student.userId;
  });

  it("PIN the teacher changing school changes nothing they already have; only their NEXT class takes the new school", async () => {
    expect((await link(ctx, SARA, SCHOOL_B)).status).toBe(200);
    expect(classDoc(ctx, classA).schoolId).toBe(SCHOOL_A);
    expect(userDoc(ctx, studentA).schoolId).toBe(SCHOOL_A);
    // a new student of the old class follows the CLASS (its school stays), never the teacher's new school
    const later = await studentPost(ctx, SARA, newStudent(classA));
    expect(userDoc(ctx, later.jsonBody.student.userId).schoolId).toBe(SCHOOL_A);
    const next = await createClass(ctx, SARA);
    expect(classDoc(ctx, next.jsonBody.classroom.classId).schoolId).toBe(SCHOOL_B);
    // unlinked: existing stamps stay; the next class has none
    expect((await link(ctx, SARA, null)).status).toBe(200);
    expect(classDoc(ctx, classA).schoolId).toBe(SCHOOL_A);
    expect(classDoc(ctx, next.jsonBody.classroom.classId).schoolId).toBe(SCHOOL_B);
    expect(hasSchool(classDoc(ctx, (await createClass(ctx, SARA)).jsonBody.classroom.classId))).toBe(false);
  });

  it("PIN a class transfer to a teacher of another school keeps the class's and its students' stamps", async () => {
    const r = await ownerPost(ctx, "transfer", { classId: classA, toAccountId: OMAR, expectedFromAccountId: SARA, reason: "معلم بديل" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(classDoc(ctx, classA)).toMatchObject({ ownerId: OMAR, schoolId: SCHOOL_A });
    expect(userDoc(ctx, studentA)).toMatchObject({ ownerId: OMAR, schoolId: SCHOOL_A });
  });

  it("PIN a student transfer into another school's class keeps the student's stamp", async () => {
    const classB = (await createClass(ctx, OMAR)).jsonBody.classroom.classId;
    const r = await ownerPost(ctx, "student-transfer", { userId: studentA, fromClassId: classA, toClassId: classB });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(userDoc(ctx, studentA)).toMatchObject({ classId: classB, ownerId: OMAR, schoolId: SCHOOL_A });
    expect(classDoc(ctx, classB).schoolId).toBe(SCHOOL_B);
  });

  it("PIN a shared enrolment into another school's class rewrites neither the student nor the class", async () => {
    const classB = (await createClass(ctx, OMAR)).jsonBody.classroom.classId;
    const r = await ownerPost(ctx, "enroll-students", { classId: classB, userIds: [studentA] });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    const st = userDoc(ctx, studentA);
    expect(st.sharedClasses.map(x => x.classId)).toEqual([classB]);
    expect([st.classId, st.schoolId]).toEqual([classA, SCHOOL_A]);
    expect(classDoc(ctx, classB).schoolId).toBe(SCHOOL_B);
  });

  it("PIN editing, archiving and restoring the class keep its stamp", async () => {
    expect((await ownerPost(ctx, "update", { classId: classA, name: "العاشر ب", grade: "10", schoolYear: "2026-2027" })).status).toBe(200);
    expect(classDoc(ctx, classA)).toMatchObject({ name: "العاشر ب", schoolId: SCHOOL_A });
    await studentPost(ctx, SARA, { action: "archive", userId: studentA });
    expect((await ownerPost(ctx, "archive", { classId: classA })).status).toBe(200);
    expect(classDoc(ctx, classA).schoolId).toBe(SCHOOL_A);
    expect((await ownerPost(ctx, "unarchive", { classId: classA })).status).toBe(200);
    expect(classDoc(ctx, classA).schoolId).toBe(SCHOOL_A);
  });

  it("PIN documents that existed before are never stamped (no backfill), whatever is created next to them", async () => {
    const before = ["platform/classes/legacy.json", "platform/users/sLegacy.json", "platform/classes/saraOld.json", "platform/users/sOld.json"].map(n => JSON.stringify(ctx.mem.getJson(n)));
    await createClass(ctx, SARA);
    await ownerPost(ctx, "create", { accountId: SARA, ...CLASS });
    await studentPost(ctx, SARA, newStudent(classA));
    expect(["platform/classes/legacy.json", "platform/users/sLegacy.json", "platform/classes/saraOld.json", "platform/users/sOld.json"].map(n => JSON.stringify(ctx.mem.getJson(n)))).toEqual(before);
  });
});

describe("SK1 lib/school-stamp.js: `{ schoolId }` or exactly `{}`", () => {
  const { schoolStampForTeacher, schoolStampForAccount, schoolStampOfClass } = cjs("../src/lib/school-stamp.js");
  it("names an existing school only; every other case is an empty object (no key, never null or \"\")", async () => {
    const ctx = setup();
    const c = ctx.mem.container;
    const managed = (sub, schoolId) => ({ am: "managed", sub, schoolId });
    expect(await schoolStampForTeacher(c, managed(SARA, SCHOOL_A))).toEqual({ schoolId: SCHOOL_A });
    expect(await schoolStampForAccount(c, { accountId: OMAR, schoolId: SCHOOL_B })).toEqual({ schoolId: SCHOOL_B });
    expect(await schoolStampOfClass(c, { classId: "x", schoolId: SCHOOL_A })).toEqual({ schoolId: SCHOOL_A });
    const empties = [
      await schoolStampForTeacher(c, managed(NOUR, null)), await schoolStampForTeacher(c, managed(RAMI, SCHOOL_GONE)), await schoolStampForTeacher(c, managed(LINA, SCHOOL_BAD)),
      await schoolStampForTeacher(c, { am: "multi-user", sub: SARA, schoolId: SCHOOL_A }), await schoolStampForTeacher(c, null),
      await schoolStampForAccount(c, { accountId: NOUR }), await schoolStampForAccount(c, { accountId: RAMI, schoolId: SCHOOL_GONE }), await schoolStampForAccount(c, null),
      await schoolStampOfClass(c, { classId: "x" }), await schoolStampOfClass(c, { classId: "x", schoolId: SCHOOL_GONE }), await schoolStampOfClass(c, { classId: "x", schoolId: "" }), await schoolStampOfClass(c, null)
    ];
    for (const e of empties) expect(Object.keys(e)).toEqual([]);
  });
});

// RF1 (independent review F1) — every read-modify-write writer of a stamped class or student keeps the stamp. All PIN: the code keeps it
// today (it changes the stored document in place or spreads it); these tests make a later rewrite that rebuilds the document fail.
describe("SK1 RF1 PIN read-modify-write writers keep an existing stamp", () => {
  let ctx, classA, classA2, studentA;
  const PASSWORD = "sk1-student-pass-1";
  const loginDeps = () => ({ ...ctx.deps, reserveLoginAttempt: async () => ({ allowed: true }), clearLoginThrottle: async () => {}, clientIdFromRequest: () => "10.0.0.9" });
  beforeEach(async () => {
    ctx = setup();
    classA = (await createClass(ctx, SARA)).jsonBody.classroom.classId;
    classA2 = (await createClass(ctx, SARA, { name: "العاشر ج" })).jsonBody.classroom.classId;
    studentA = (await studentPost(ctx, SARA, newStudent(classA, { password: PASSWORD }))).jsonBody.student.userId;
    expect([classDoc(ctx, classA).schoolId, classDoc(ctx, classA2).schoolId, userDoc(ctx, studentA).schoolId]).toEqual([SCHOOL_A, SCHOOL_A, SCHOOL_A]);
  });

  it("student sign-in (rewrites the student document every time) and the student's own profile writes keep it", async () => {
    const identity = userDoc(ctx, studentA).identityNumber;
    const r = await platformLogin({ method: "POST", headers: hdr({}), json: async () => ({ userCode: identity, password: PASSWORD }) }, loginDeps());
    expect([r.status, r.jsonBody.role], JSON.stringify(r.jsonBody)).toEqual([200, "student"]);
    const after = userDoc(ctx, studentA);
    expect(after.lastLoginAt).toBeTruthy();
    expect(after.schoolId).toBe(SCHOOL_A);
    const again = await platformLogin({ method: "POST", headers: hdr({}), json: async () => ({ userCode: identity, password: PASSWORD }) }, loginDeps());
    expect(again.status).toBe(200);
    expect(userDoc(ctx, studentA).schoolId).toBe(SCHOOL_A);
    const avatar = await studentProfile({ method: "POST", headers: hdr({ "x-student-token": r.jsonBody.token }), json: async () => ({ action: "setAvatar", avatarId: "a3" }) }, ctx.deps);
    expect(avatar.status, JSON.stringify(avatar.jsonBody)).toBe(200);
    expect(userDoc(ctx, studentA)).toMatchObject({ avatarId: "a3", schoolId: SCHOOL_A });
  });

  it("the teacher moving a student to another class (bulk move) keeps the student's stamp", async () => {
    const r = await studentPost(ctx, SARA, { action: "bulkAction", operation: "move", userIds: [studentA], targetClassId: classA2 });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(userDoc(ctx, studentA)).toMatchObject({ classId: classA2, schoolId: SCHOOL_A });
  });

  it("the teacher's profile edit (names, identity, password, and a move through the form) keeps the student's stamp", async () => {
    const edit = await studentPost(ctx, SARA, { action: "update", userId: studentA, firstName: "اسم", familyName: "جديد", identityNumber: userDoc(ctx, studentA).identityNumber, password: "another-pass-2" });
    expect(edit.status, JSON.stringify(edit.jsonBody)).toBe(200);
    expect(userDoc(ctx, studentA)).toMatchObject({ firstName: "اسم", schoolId: SCHOOL_A });
    const moved = await studentPost(ctx, SARA, { action: "update", userId: studentA, classId: classA2 });
    expect(moved.status, JSON.stringify(moved.jsonBody)).toBe(200);
    expect(userDoc(ctx, studentA)).toMatchObject({ classId: classA2, schoolId: SCHOOL_A });
  });

  it("the teacher's student status writes (disable / enable, archive / restore, password reset) keep the student's stamp", async () => {
    for (const action of ["toggleActive", "toggleActive", "archive", "unarchive", "resetPassword"]) {
      const r = await studentPost(ctx, SARA, { action, userId: studentA });
      expect([action, r.status], JSON.stringify(r.jsonBody)).toEqual([action, 200]);
      expect([action, userDoc(ctx, studentA).schoolId]).toEqual([action, SCHOOL_A]);
    }
  });

  it("the owner's shared enrolment then removal keeps the student's stamp", async () => {
    const classB = (await createClass(ctx, OMAR)).jsonBody.classroom.classId;
    expect((await ownerPost(ctx, "enroll-students", { classId: classB, userIds: [studentA] })).status).toBe(200);
    const r = await ownerPost(ctx, "unenroll-student", { classId: classB, userId: studentA });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(userDoc(ctx, studentA)).toMatchObject({ sharedClasses: [], schoolId: SCHOOL_A });
  });

  it("class settings (class type, lab mode, projects, a course book added and removed) keep the class's stamp", async () => {
    const steps = [
      { action: "setClassType", classId: classA, classType: "tutoring" },
      { action: "setClassType", classId: classA, classType: "regular" },
      { action: "setLabMode", classId: classA, labMode: true },
      { action: "setLabMode", classId: classA, labMode: false },
      { action: "setPrograms", classId: classA, programCodes: ["899373"] },
      { action: "setLearningCourseModules", classId: classA, courseId: "791381", moduleIds: ["791381-m01"] },
      { action: "removeLearningCourse", classId: classA, courseId: "791381" }
    ];
    for (const body of steps) {
      const r = await classrooms({ method: "POST", url: "https://x/api/classrooms", headers: hdr(ctx.teacher(SARA)), json: async () => body }, ctx.deps);
      expect([body.action, r.status], JSON.stringify(r.jsonBody)).toEqual([body.action, 200]);
      expect([body.action, classDoc(ctx, classA).schoolId]).toEqual([body.action, SCHOOL_A]);
    }
    expect(classDoc(ctx, classA).programCodes).toEqual(["899373"]);
  });
});

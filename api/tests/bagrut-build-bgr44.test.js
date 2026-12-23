// BGR44 — «بجروتي+»: the layer coordinator builds the layer (docs/enterprise-bagrut-bgr-plan.md §58). The owner opens it per layer; the
// coordinator then creates homeroom teachers and classes, adds students (new, or an existing account by its identity number) and sets
// subject teachers — in HIS layer only, each change with a fresh second factor and recorded in the owner audit first. Real handlers,
// an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, BASIL, CARMEL, DANA, platform, req, own, cohortWithCoordinator, stepUp, snapshot, activateSeedRules } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: build } = await import("../src/functions/bagrut-build.js");
const { handler: scopeRoute } = await import("../src/functions/bagrut-scope.js");
const { AUDIT_PREFIX, OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { studentCodeHash } = await import("../src/lib/student-auth.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { cohortDocName, homeroomPointerName } = cjs("../src/lib/bagrut/cohorts.js");
const { SENSITIVE_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");
const { ACCESS_CONTROL_DOC } = cjs("../src/lib/access/access-mode.js");
const { preset, isCurrentPreset } = cjs("../src/lib/access/presets.js");

const AUDITS = [AUDIT_PREFIX, OWNER_AUDIT_PREFIX, "platform/audit", "platform/owner-audit"];
const EXISTING = "000000999", NEW1 = "000000501", NEW2 = "000000502", KEY = "bgr44-key-0001-0001";
let p, cohortId, secret;
const post = (action, body = {}, who = CARMEL, deps = {}) => build(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), { ...p.deps, ...deps });
const get = (action = "", query = {}, who = CARMEL) => build(req({ action, query: { cohortId, ...query }, token: p.token[who] }), p.deps);
const turn = on => own(p, "coordinator-build", { cohortId, on });
const cohort = () => p.mem.getJson(cohortDocName(cohortId));
const ownerEvents = () => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => /^bagrut\.build\./.test(e.action));
const state = () => snapshot(p.mem, AUDITS);
const out = r => [r.status, r.jsonBody.code];
const newClass = (extra = {}) => post("create-class", { accountId: BASIL, name: "يب 09 تجريبي", grade: "12", schoolYear: "2026", requestKey: KEY, ...extra });
/** One valid request of every action. */
const EVERY = () => [["create-teacher", { username: "new.teacher", displayName: "معلّم جديد" }], ["create-class", { accountId: BASIL, name: "صف", requestKey: KEY }], ["update-class", { classId: "cA", name: "اسم آخر" }],
  ["add-student", { classId: "cA", firstName: "طالب", familyName: "جديد", identityNumber: NEW1 }], ["preview-import", { classId: "cA", students: [{ firstName: "أ", familyName: "ب", identityNumber: EXISTING }] }],
  ["import-students", { classId: "cA", students: [{ firstName: "أ", familyName: "ب", identityNumber: NEW1 }] }], ["enroll-students", { classId: "cA", identityNumbers: [EXISTING] }],
  ["unenroll-student", { classId: "cA", userId: "s900" }], ["set-subject-teacher", { accountId: ALIA, subjectIds: ["ict"] }], ["remove-subject-teacher", { accountId: DANA }]];

beforeEach(async () => {
  p = platform();
  // a class outside the layer, with a student who has an account (DANA's)
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف سرّي خارج الطبقة", ownerId: DANA, studentIds: ["s999"] });
  p.mem.setJson("platform/users/s999.json", { schemaVersion: 3, role: "student", userId: "s999", displayName: "طالب موجود", classId: "cOut", ownerId: DANA, identityNumber: EXISTING, code: EXISTING, authVersion: 1 });
  p.mem.setJson("platform/auth/" + studentCodeHash(EXISTING) + ".json", { userId: "s999", authVersion: 1 });
  ({ cohortId, secret } = await cohortWithCoordinator(p));
});

describe("BGR44 the owner opens the layer for its coordinator", () => {
  it("off by default: every request is refused and writes nothing; on, off, repeated, archived; each change recorded", async () => {
    const before = state();
    expect(out(await get())).toEqual([403, "BAGRUT_BUILD_OFF"]);
    for (const [action, body] of EVERY()) expect([action, ...out(await post(action, body))]).toEqual([action, 403, "BAGRUT_BUILD_OFF"]);
    expect(state()).toBe(before);
    const layer = async () => (await scopeRoute(req({ token: p.token[CARMEL] }), p.deps)).jsonBody.cohorts[0].layer;
    expect(await layer()).toEqual({ steppedUp: true });
    for (const on of ["yes", 1, null]) expect(out(await turn(on))).toEqual([400, "BAGRUT_BUILD_INVALID"]);
    expect((await turn(true)).jsonBody).toMatchObject({ coordinatorBuild: true, changed: true });
    expect((await turn(true)).jsonBody.changed).toBe(false);
    expect(await layer()).toEqual({ steppedUp: true, build: true });
    expect((await own(p, "", {})).jsonBody.cohorts[0].coordinatorBuild).toBe(true);
    expect((await get()).status).toBe(200);
    expect((await turn(false)).status).toBe(200);
    expect(out(await newClass())).toEqual([403, "BAGRUT_BUILD_OFF"]);
    await turn(true);
    await own(p, "archive", { cohortId });
    expect(out(await newClass())).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(await layer()).toEqual({ steppedUp: true });
    await turn(false);
    expect(out(await turn(true))).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).filter(a => /coordinator-build/.test(a)).sort()).toEqual(["off", "off", "on", "on"].map(x => "owner.bagrut.coordinator-build-" + x));
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), status: "active", coordinatorBuild: "yes" });   // not understood: never read as on or off
    expect((await get()).status).toBe(404);
  });

  it("only this layer's coordinator, in a session with a fresh second factor; the layer of another is a 404", async () => {
    await turn(true);
    const before = state();
    for (const who of [ALIA, DANA]) {
      expect((await get("", {}, who)).status).toBe(404);
      for (const [action, body] of EVERY()) expect([action, (await post(action, body, who)).status]).toEqual([action, 404]);
    }
    expect((await build(req({ method: "POST", action: "create-class", body: { cohortId }, owner: p.owner }), p.deps)).status).toBe(401);
    expect((await post("create-coordinator", {})).status).toBe(404);
    p.clock.t += SENSITIVE_WINDOW_MS + 1000;
    for (const [action, body] of EVERY()) expect([action, ...out(await post(action, body))]).toEqual([action, 403, "BAGRUT_STEP_UP_REQUIRED"]);
    expect((await get()).status).toBe(200);   // reading keeps the module's own window
    await stepUp(p, secret);
    expect((await newClass()).status).toBe(201);
    expect(before).not.toBe(state());
  });

  it("nothing changes when the owner audit cannot be written", async () => {
    await turn(true);
    await activateSeedRules(p, cohortId);
    p.mem.setJson("platform/users/s900.json", { schemaVersion: 3, role: "student", userId: "s900", displayName: "مشترك", classId: "cOut", ownerId: DANA, sharedClasses: [{ classId: "cA", addedAt: "x", addedBy: "y" }] });
    await post("set-subject-teacher", { accountId: DANA, subjectIds: ["ict"] });
    const before = state();
    for (const [action, body] of EVERY()) expect([action, ...out(await post(action, body, CARMEL, { recordOwnerAuditEvent: async () => { throw new Error("audit down"); } }))]).toEqual([action, 503, "AUDIT_UNAVAILABLE"]);
    expect(state()).toBe(before);
  });
});

describe("BGR44 teachers and classes", () => {
  beforeEach(() => turn(true));

  it("a new teacher gets the fixed homeroom access whatever the request asks; the invitation is answered once and never logged", async () => {
    const r = await post("create-teacher", { username: "New.Teacher", displayName: "  معلّم   جديد ", presetId: "full-teaching", presetVersion: 2, grants: ["exams.library.view"], status: "active", role: "owner" });
    expect([r.status, r.jsonBody.teacher.username, r.jsonBody.teacher.displayName]).toEqual([201, "new.teacher", "معلّم جديد"]);
    const account = p.mem.getJson(teacherAccountName(r.jsonBody.teacher.accountId));
    expect(account).toMatchObject({ role: "teacher", status: "invited", credential: null, createdBy: CARMEL, accessPreset: { id: "bagrut-homeroom-teacher", version: 4 }, accessGrants: 0 });
    expect(isCurrentPreset(preset("bagrut-homeroom-teacher", 4))).toBe(true);   // a newer version: decide here which one a coordinator gives
    const token = r.jsonBody.invitation.invitationPath.replace("#/invite/", "");
    expect([...p.mem.store.values()].some(e => e.content.toString("utf8").includes(token))).toBe(false);
    expect(ownerEvents().map(e => [e.action, e.actor])).toEqual([["bagrut.build.teacher-created", CARMEL]]);
    expect(out(await post("create-teacher", { username: "new.teacher", displayName: "آخر" }))).toEqual([409, "USERNAME_TAKEN"]);
    expect(out(await post("create-teacher", { username: "x", displayName: "آخر" }))).toEqual([400, "USERNAME_INVALID"]);
    expect(out(await post("create-teacher", { username: "good.name", displayName: " " }))).toEqual([400, "DISPLAY_NAME_INVALID"]);
    expect((await newClass({ accountId: r.jsonBody.teacher.accountId })).status).toBe(201);   // the invited teacher can already get a class
  });

  it("a new class belongs to its teacher and is a homeroom of this layer; repeated, it is the same class; an interrupted one is finished", async () => {
    const first = await newClass(), classId = first.jsonBody.classId;
    expect(first.status).toBe(201);
    expect(p.mem.getJson("platform/classes/" + classId + ".json")).toMatchObject({ ownerId: BASIL, name: "يب 09 تجريبي", studentIds: [] });
    expect(p.mem.getJson(homeroomPointerName(classId)).cohortId).toBe(cohortId);
    expect(cohort().homerooms.filter(h => h.classId === classId)).toEqual([expect.objectContaining({ addedBy: CARMEL })]);
    expect([(await newClass()).status, cohort().homerooms.length]).toEqual([200, 3]);
    // interrupted before it joined the layer: the class still says it is being built (BGR45)
    p.mem.setJson("platform/classes/" + classId + ".json", { ...p.mem.getJson("platform/classes/" + classId + ".json"), bagrutBuild: { cohortId } });
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), homerooms: cohort().homerooms.filter(h => h.classId !== classId) });   // stopped before the last step
    expect([(await newClass()).jsonBody.classId, cohort().homerooms.length]).toEqual([classId, 3]);
    const view = (await get()).jsonBody;
    expect(view.homerooms.map(h => h.classId)).toEqual(["cA", "cB", classId]);
    expect(view.homerooms[2]).toMatchObject({ teacherId: BASIL, students: 0, grade: "12" });
    expect(Object.keys(view.teachers[0]).sort()).toEqual(["accountId", "displayName"]);
    expect(JSON.stringify(view)).not.toMatch(/cOut|سرّي|u\.a1/);
    p.mem.setJson(homeroomPointerName(classId), { schemaVersion: 1, classId, cohortId: "bc_00000000000000ff" });
    expect(out(await newClass())).toEqual([409, "BAGRUT_CLASS_IN_ANOTHER_COHORT"]);
  });

  it("refuses a missing, suspended or ended teacher, a bad name or key, and a full layer", async () => {
    for (const accountId of ["t_00000000000000ff", "t_legacy", "../x", ""]) expect(out(await newClass({ accountId }))).toEqual([404, "TEACHER_NOT_FOUND"]);
    const doc = p.mem.getJson(teacherAccountName(BASIL));
    p.mem.setJson(teacherAccountName(BASIL), { ...doc, status: "suspended" });
    expect(out(await newClass())).toEqual([404, "TEACHER_NOT_FOUND"]);
    expect((await get()).jsonBody.teachers.map(t => t.accountId)).not.toContain(BASIL);
    p.mem.setJson(teacherAccountName(BASIL), doc);
    expect(out(await newClass({ name: " " }))).toEqual([400, "CLASS_FIELDS_INVALID"]);
    for (const requestKey of [undefined, "", "x"]) expect(out(await newClass({ requestKey }))).toEqual([400, "REQUEST_KEY_INVALID"]);
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), homerooms: Array.from({ length: 40 }, (_, i) => ({ classId: "full" + i })) });
    expect(out(await newClass())).toEqual([409, "BAGRUT_TOO_MANY_HOMEROOMS"]);
    expect(p.mem.names("platform/classes/").length).toBe(3);
  });

  it("the switch, turned off while a class is being created, stops it entering the layer", async () => {
    const real = p.deps.getContainer();
    let off = false;
    const recordOwnerAuditEvent = async () => { if (!off) { off = true; p.mem.setJson(cohortDocName(cohortId), { ...cohort(), coordinatorBuild: false }); } };
    expect(real).toBeTruthy();
    expect(out(await post("create-class", { accountId: BASIL, name: "صف", requestKey: KEY }, CARMEL, { recordOwnerAuditEvent }))).toEqual([403, "BAGRUT_BUILD_OFF"]);
    expect(cohort().homerooms.length).toBe(2);
  });
});

describe("BGR44 students", () => {
  beforeEach(() => turn(true));
  const user = id => p.mem.getJson("platform/users/" + id + ".json");

  it("a class outside the layer is never reached", async () => {
    const before = state();
    expect(out(await get("students", { classId: "cOut" }))).toEqual([404, "CLASS_NOT_FOUND"]);
    for (const [action, body] of EVERY().filter(([, b]) => b.classId)) expect([action, ...out(await post(action, { ...body, classId: "cOut" }))]).toEqual([action, 404, "CLASS_NOT_FOUND"]);
    expect(state()).toBe(before);
  });

  it("adds one new student to the homeroom teacher's class; an identity number in use names nobody", async () => {
    const r = await post("add-student", { classId: "cA", firstName: "طالب", familyName: "جديد", identityNumber: NEW1 });
    expect([r.status, r.jsonBody.temporaryPassword.length > 5]).toEqual([201, true]);
    expect(user(r.jsonBody.student.userId)).toMatchObject({ classId: "cA", ownerId: ALIA, identityNumber: NEW1 });
    const taken = await post("add-student", { classId: "cA", firstName: "طالب", familyName: "آخر", identityNumber: EXISTING });
    expect(taken.status).toBe(409);
    expect(JSON.stringify(taken.jsonBody)).not.toMatch(/طالب موجود|سرّي/);
    const logs = JSON.stringify([...p.mem.names(OWNER_AUDIT_PREFIX), ...p.mem.names(AUDIT_PREFIX)].map(n => p.mem.getJson(n)));
    expect(logs).not.toContain(NEW1);
    expect(logs).not.toContain(r.jsonBody.temporaryPassword);
    const list = (await get("students", { classId: "cA" })).jsonBody.students;
    expect(list.map(s => [s.displayName, s.shared])).toContainEqual(["طالب جديد", false]);
    expect(JSON.stringify(list)).not.toMatch(/0000005|identity/);
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), status: "archived" });
    expect(out(await post("add-student", { classId: "cA", firstName: "أ", familyName: "ب", identityNumber: NEW2 }))).toEqual([400, "CLASS_ARCHIVED"]);
  });

  it("previews a list, creates the new ones, and adds an existing account by its number — his account, home class and password unchanged", async () => {
    const rows = [{ firstName: "جديد", familyName: "أول", identityNumber: NEW1 }, { firstName: "اسم", familyName: "مختلف", identityNumber: EXISTING }, { firstName: "بلا", familyName: "", identityNumber: NEW2 }];
    const pre = (await post("preview-import", { classId: "cA", students: rows })).jsonBody;
    expect(pre.preview.map(r => r.status)).toEqual(["valid", "existing", "invalid"]);
    expect(pre.preview[1].message).toContain("طالب موجود");
    expect(JSON.stringify(pre)).not.toMatch(/سرّي|cOut|s999|t_/);   // never his class, teacher or internal id
    expect(ownerEvents().map(e => [e.action, e.details.existing])).toEqual([["bagrut.build.students-looked-up", 1]]);

    const imported = (await post("import-students", { classId: "cA", students: rows.slice(0, 2), importId: "bgr44-import-0001" })).jsonBody;
    expect([imported.imported, imported.failed]).toEqual([1, 1]);
    expect(JSON.stringify(imported.errors)).not.toMatch(/طالب موجود|سرّي/);

    const authBefore = JSON.stringify(p.mem.getJson("platform/auth/" + studentCodeHash(EXISTING) + ".json")), before = user("s999");
    const r = (await post("enroll-students", { classId: "cA", identityNumbers: [EXISTING, NEW2], userIds: ["s201"] })).jsonBody;
    expect([r.enrolled, r.errors]).toEqual([1, [{ identityNumber: NEW2, error: "لا حساب لهذا الرقم." }]]);
    expect(user("s999")).toEqual({ ...before, sharedClasses: [expect.objectContaining({ classId: "cA", addedBy: CARMEL })], sharedHistory: expect.any(Array), updatedAt: expect.any(String) });
    expect(JSON.stringify(p.mem.getJson("platform/auth/" + studentCodeHash(EXISTING) + ".json"))).toBe(authBefore);
    expect(user("s201").sharedClasses).toBeUndefined();   // an internal id in the request is never read
    expect((await get("students", { classId: "cA" })).jsonBody.students.find(s => s.userId === "s999").shared).toBe(true);
    expect((await post("enroll-students", { classId: "cA", identityNumbers: [EXISTING] })).jsonBody).toMatchObject({ enrolled: 0, errors: [{ error: "الطالب موجود في هذا الصف مسبقًا." }] });

    expect((await post("unenroll-student", { classId: "cA", userId: "s101" })).status).toBe(404);   // a home student is never removed
    expect((await post("unenroll-student", { classId: "cA", userId: "s999" })).status).toBe(200);
    expect([user("s999").sharedClasses, user("s999").classId]).toEqual([[], "cOut"]);
    const logs = JSON.stringify([...p.mem.names(OWNER_AUDIT_PREFIX), ...p.mem.names(AUDIT_PREFIX)].map(n => p.mem.getJson(n)));
    for (const secretText of [EXISTING, NEW1, NEW2, "طالب موجود", imported.credentials[0].password]) expect(logs).not.toContain(secretText);
  });

  it("the class's own data is changed, and nothing else of it", async () => {
    const before = p.mem.getJson("platform/classes/cA.json");
    expect((await post("update-class", { classId: "cA", name: "يب 01 معدّل", grade: "12", schoolYear: "2026", ownerId: CARMEL, studentIds: [] })).status).toBe(200);
    expect(p.mem.getJson("platform/classes/cA.json")).toEqual({ ...before, name: "يب 01 معدّل", grade: "12", schoolYear: "2026", updatedAt: expect.any(String) });
    expect(ownerEvents().map(e => e.action)).toEqual(["bagrut.build.class-updated"]);
  });
});

describe("BGR44 subject teachers", () => {
  beforeEach(() => turn(true));
  it("needs the layer's subjects; set, changed and removed; the code is answered once", async () => {
    expect(out(await post("set-subject-teacher", { accountId: DANA, subjectIds: ["ict"] }))).toEqual([409, "BAGRUT_NO_RULESET"]);
    await activateSeedRules(p, cohortId);
    const subjects = (await get()).jsonBody.subjects.map(s => s.subjectId), other = subjects.find(s => s !== "ict");
    expect(out(await post("set-subject-teacher", { accountId: DANA, subjectIds: ["nope"] }))).toEqual([400, "BAGRUT_SUBJECT_UNKNOWN"]);
    expect(out(await post("set-subject-teacher", { accountId: DANA, subjectIds: [] }))).toEqual([400, "BAGRUT_SUBJECTS_INVALID"]);
    const r = await post("set-subject-teacher", { accountId: DANA, subjectIds: ["ict"] });
    expect(r.jsonBody.enrolmentCode).toMatch(/\S{8,}/);
    expect([...p.mem.store.values()].some(e => e.content.toString("utf8").includes(r.jsonBody.enrolmentCode))).toBe(false);
    await post("set-subject-teacher", { accountId: DANA, subjectIds: [other] });
    expect(cohort().subjectTeachers).toEqual([expect.objectContaining({ accountId: DANA, subjectIds: [other], addedBy: CARMEL, changedBy: CARMEL })]);
    expect(cohort().coordinators.map(c => c.accountId)).toEqual([CARMEL]);
    expect((await post("remove-subject-teacher", { accountId: DANA })).status).toBe(200);
    expect(cohort().subjectTeachers).toEqual([]);
  });
});

describe("BGR44 the capability is asked too", () => {
  it("with enforcement on, a teacher without «bagrut.rules.manage» is refused before the scope", async () => {
    await turn(true);
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    expect([(await get()).status, (await newClass()).status]).toEqual([403, 403]);
    expect(cohort().homerooms.length).toBe(2);
  });
});

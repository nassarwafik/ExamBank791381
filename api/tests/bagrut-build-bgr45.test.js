// BGR45 — «بجروتي+»: what completes the coordinator's building of the layer (docs/enterprise-bagrut-bgr-plan.md §59): a new invitation
// link, a request for an existing class that only the owner approves, taking back an empty class, moving a student between the layer's
// classes, correcting a name. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, BASIL, CARMEL, DANA, platform, req, own, cohortWithCoordinator, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: build } = await import("../src/functions/bagrut-build.js");
const { handler: classrooms } = await import("../src/functions/manage-classrooms.js");
const { handler: ownerTeachers } = await import("../src/functions/owner-teachers.js");
const { handler: ownerAccess } = await import("../src/functions/owner-access.js");
const { AUDIT_PREFIX, OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { studentCodeHash } = await import("../src/lib/student-auth.js");
const { teacherAccountName, resolveInvitation } = await import("../src/lib/identity/teacher-accounts.js");
const { cohortDocName, homeroomPointerName } = cjs("../src/lib/bagrut/cohorts.js");

let p, cohortId;
const call = (action, body = {}, who = CARMEL, deps = {}) => build(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), { ...p.deps, ...deps });
const get = (action = "", query = {}, who = CARMEL) => build(req({ action, query: { cohortId, ...query }, token: p.token[who] }), p.deps);
const RECORDS = [AUDIT_PREFIX, OWNER_AUDIT_PREFIX, "platform/audit-index/"];
const cohort = () => p.mem.getJson(cohortDocName(cohortId));
const klass = id => p.mem.getJson("platform/classes/" + id + ".json");
const user = id => p.mem.getJson("platform/users/" + id + ".json");
const events = () => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action);
const state = () => snapshot(p.mem, RECORDS);
const out = r => [r.status, r.jsonBody.code];
const newClass = async (accountId = BASIL, key = "bgr45-key-0001-0001") => (await call("create-class", { accountId, name: "يب 09 تجريبي", grade: "12", schoolYear: "2026", requestKey: key })).jsonBody.classId;
const view = async () => (await get()).jsonBody;
const ownerCard = async () => (await own(p, "", {})).jsonBody.cohorts[0];

beforeEach(async () => {
  p = platform();
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف قائم", ownerId: DANA, studentIds: ["s999"] });
  p.mem.setJson("platform/users/s999.json", { schemaVersion: 3, role: "student", userId: "s999", displayName: "طالب خارج الطبقة", classId: "cOut", ownerId: DANA, identityNumber: "000000999", code: "000000999", authVersion: 1 });
  for (const id of ["101", "102", "201", "999"]) p.mem.setJson("platform/auth/" + studentCodeHash("000000" + id) + ".json", { schemaVersion: 3, userId: "s" + id, authVersion: 1, salt: "x", passwordHash: "y" });
  ({ cohortId } = await cohortWithCoordinator(p));
  await own(p, "coordinator-build", { cohortId, on: true });
});

describe("BGR45 the same door for every action", () => {
  const every = () => [["reinvite-teacher", { accountId: BASIL }], ["cancel-class", { classId: "cA" }], ["request-class", { accountId: DANA, className: "صف قائم" }], ["cancel-class-request", { requestId: "cr_0000000000000000" }],
    ["move-student", { classId: "cA", toClassId: "cB", userId: "s101" }], ["rename-student", { classId: "cA", userId: "s101", firstName: "أ", familyName: "ب", expectedProfileRevision: 0 }]];
  it("refused and nothing written: the switch off, another teacher, a second factor no longer fresh, no audit record", async () => {
    const before = state();
    for (const [action, body] of every()) {
      expect([action, (await call(action, body, ALIA)).status]).toEqual([action, 404]);
      const lost = await call(action, body, CARMEL, { recordOwnerAuditEvent: async () => { throw new Error("audit down"); } });
      expect([action, lost.status >= 400]).toEqual([action, true]);
    }
    expect(state()).toBe(before);
    p.clock.t += 11 * 60e3;
    for (const [action, body] of every()) expect([action, ...out(await call(action, body))]).toEqual([action, 403, "BAGRUT_STEP_UP_REQUIRED"]);
    await own(p, "coordinator-build", { cohortId, on: false });
    const off = state();
    for (const [action, body] of every()) expect((await call(action, body)).status).toBe(403);
    expect(state()).toBe(off);
  });
});

describe("BGR45 a new invitation link", () => {
  it("for a teacher made from this layer who has no password yet: the former link stops working", async () => {
    const made = (await call("create-teacher", { username: "new.teacher", displayName: "معلّم جديد" })).jsonBody;
    const id = made.teacher.accountId, token = r => r.jsonBody.invitation.invitationPath.replace("#/invite/", "");
    expect((await view()).teachers.filter(t => t.reinvite).map(t => t.accountId)).toEqual([id]);
    const again = await call("reinvite-teacher", { accountId: id });
    expect(again.status).toBe(200);
    expect(token(again)).not.toBe(made.invitation.invitationPath.replace("#/invite/", ""));
    const works = async t => Boolean((await resolveInvitation(p.mem.container, t, p.clock.t))?.account);
    expect(await works(token(again))).toBe(true);
    expect(await works(made.invitation.invitationPath.replace("#/invite/", ""))).toBe(false);
    expect(events()).toContain("bagrut.build.teacher-reinvited");
    expect(JSON.stringify(p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n)))).not.toContain(token(again));

    // a password set, another layer's teacher, or a teacher the owner invited: never from here
    const account = p.mem.getJson(teacherAccountName(id));
    for (const change of [{ status: "active", credential: { algo: "scrypt" } }, { createdForCohort: "bc_ffffffffffffffff" }, { createdForCohort: undefined, createdBy: "owner:x" }, { status: "suspended" }]) {
      p.mem.setJson(teacherAccountName(id), { ...account, ...change });
      expect(out(await call("reinvite-teacher", { accountId: id }))).toEqual([409, "REINVITE_REFUSED"]);
    }
    expect(out(await call("reinvite-teacher", { accountId: ALIA }))).toEqual([409, "REINVITE_REFUSED"]);
  });
});

describe("BGR45 a request for an existing class", () => {
  it("tells nothing of the class, joins only on the owner's approval, and only a class of the teacher it names", async () => {
    expect((await call("request-class", { accountId: DANA, className: "صف قائم" })).status).toBe(201);
    expect((await call("request-class", { accountId: DANA, className: " صف  قائم " })).status).toBe(200);   // repeated: one request
    expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB"]);
    const [mine] = (await view()).classRequests;
    expect(mine).toEqual({ requestId: expect.stringMatching(/^cr_[a-f0-9]{16}$/), teacherName: expect.any(String), className: "صف قائم", declined: false });
    const [asked] = (await ownerCard()).classRequests;
    expect(asked).toMatchObject({ requestId: mine.requestId, accountId: DANA, classes: [{ classId: "cOut", name: "صف قائم" }] });

    p.mem.setJson("platform/classes/cOther.json", { schemaVersion: 1, classId: "cOther", name: "صف آخر", ownerId: ALIA, studentIds: [] });
    expect(out(await own(p, "add-homeroom", { cohortId, classId: "cOther", requestId: mine.requestId }))).toEqual([409, "BAGRUT_REQUEST_STALE"]);
    expect((await own(p, "add-homeroom", { cohortId, classId: "cOut", requestId: mine.requestId })).status).toBe(200);
    expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB", "cOut"]);
    expect(cohort().classRequests).toEqual([]);
    expect(out(await own(p, "add-homeroom", { cohortId, classId: "cOut", requestId: mine.requestId }))).toEqual([409, "BAGRUT_REQUEST_STALE"]);
  });
  it("declined by the owner, it stays for the coordinator to dismiss; the count is bounded; an unreadable list closes the layer", async () => {
    await call("request-class", { accountId: DANA, className: "صف قائم" });
    const { requestId } = (await view()).classRequests[0];
    expect((await own(p, "decline-class-request", { cohortId, requestId })).status).toBe(200);
    expect((await ownerCard()).classRequests).toEqual([]);
    expect((await view()).classRequests[0].declined).toBe(true);
    expect(out(await own(p, "add-homeroom", { cohortId, classId: "cOut", requestId }))).toEqual([409, "BAGRUT_REQUEST_STALE"]);
    expect(out(await own(p, "decline-class-request", { cohortId, requestId }))).toEqual([409, "BAGRUT_REQUEST_STALE"]);
    expect((await call("cancel-class-request", { requestId })).status).toBe(200);
    expect((await view()).classRequests).toEqual([]);
    for (let i = 0; i < 20; i++) expect((await call("request-class", { accountId: DANA, className: "صف " + i })).status).toBe(201);
    expect(out(await call("request-class", { accountId: DANA, className: "صف 20" }))).toEqual([409, "BAGRUT_TOO_MANY_REQUESTS"]);
    expect(out(await call("request-class", { accountId: "t_ffffffffffffffff", className: "صف" }))).toEqual([404, "TEACHER_NOT_FOUND"]);
    expect(out(await call("request-class", { accountId: DANA, className: "  " }))).toEqual([400, "CLASS_FIELDS_INVALID"]);
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), classRequests: [{ requestId: "x" }] });
    expect((await get()).status).toBe(404);
  });
});

describe("BGR45 taking back a class made by mistake", () => {
  it("empty and his own: archived, out of the layer, free for another; never one with a student or one the owner added", async () => {
    const classId = await newClass();
    expect((await view()).homerooms.filter(h => h.mine).map(h => h.classId)).toEqual([classId]);
    expect(out(await call("cancel-class", { classId: "cA" }))).toEqual([403, "CLASS_NOT_YOURS"]);
    p.mem.setJson("platform/users/s700.json", { schemaVersion: 3, role: "student", userId: "s700", displayName: "مؤرشف", classId, ownerId: BASIL, archived: true });
    expect(out(await call("cancel-class", { classId }))).toEqual([409, "CLASS_NOT_EMPTY"]);
    p.mem.setJson("platform/users/s700.json", { ...user("s700"), classId: "cB", archived: false, sharedClasses: [{ classId, addedAt: "2026-12-01T00:00:00.000Z" }] });
    expect(out(await call("cancel-class", { classId }))).toEqual([409, "CLASS_NOT_EMPTY"]);
    expect(klass(classId).archivedBy).toBeUndefined();
    expect(events().filter(e => e.startsWith("bagrut.build.class-cancelled"))).toEqual([]);   // refused before anything is recorded or written
    p.mem.setJson("platform/users/s700.json", { ...user("s700"), sharedClasses: [] });
    expect((await call("cancel-class", { classId })).status).toBe(200);
    expect(klass(classId).status).toBe("archived");
    expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB"]);
    expect(p.mem.names(homeroomPointerName(classId))).toEqual([]);
    expect(events()).toContain("bagrut.build.class-cancelled");
    expect(out(await call("cancel-class", { classId }))).toEqual([404, "CLASS_NOT_FOUND"]);
  });
  it("a student who arrives while it is being archived brings it back; an interrupted one is finished", async () => {
    const classId = await newClass();
    const audit = async (c, ev) => { if (ev.action === "bagrut.build.class-cancelled") p.mem.setJson("platform/users/s701.json", { schemaVersion: 3, role: "student", userId: "s701", displayName: "وصل الآن", classId, ownerId: BASIL }); };
    expect(out(await call("cancel-class", { classId }, CARMEL, { recordOwnerAuditEvent: audit }))).toEqual([409, "CLASS_NOT_EMPTY"]);
    expect(klass(classId).status).toBe("active");
    expect(cohort().homerooms.map(h => h.classId)).toContain(classId);
    p.mem.setJson("platform/users/s701.json", { ...user("s701"), classId: "cB" });
    p.mem.setJson("platform/classes/" + classId + ".json", { ...klass(classId), status: "archived", active: false, archivedBy: CARMEL });
    expect((await call("cancel-class", { classId })).status).toBe(200);
    expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB"]);
  });
});

describe("BGR45 moving a student between the layer's classes", () => {
  const move = (extra = {}) => call("move-student", { classId: "cA", toClassId: "cB", userId: "s101", ...extra });
  it("to another teacher's class: his account and password stay, the move is in his history; nobody from outside the layer or to outside it", async () => {
    const before = user("s101"), auth = p.mem.getJson("platform/auth/" + studentCodeHash("000000101") + ".json");
    expect((await get("move-preview", { classId: "cA", toClassId: "cB", userId: "s101" })).jsonBody).toEqual({ ok: true, displayName: "طالب تجريبي 101", pendingGrading: 0 });
    expect((await move()).status).toBe(200);
    expect(user("s101")).toMatchObject({ classId: "cB", ownerId: BASIL, identityNumber: before.identityNumber, passwordHash: before.passwordHash, transferHistory: [{ fromClassId: "cA", toClassId: "cB", by: CARMEL }] });
    expect(p.mem.getJson("platform/auth/" + studentCodeHash("000000101") + ".json")).toEqual(auth);
    expect((await get("students", { classId: "cB" })).jsonBody.students.map(s => s.userId)).toContain("s101");
    expect((await get("students", { classId: "cA" })).jsonBody.students.map(s => s.userId)).not.toContain("s101");
    expect(events()).toContain("bagrut.build.student-moved");
    const after = state();
    expect(out(await move())).toEqual([404, "STUDENT_NOT_FOUND"]);   // repeated: he is no longer there
    expect(out(await move({ userId: "s102", toClassId: "cOut" }))).toEqual([404, "CLASS_NOT_FOUND"]);
    expect(out(await move({ classId: "cOut", userId: "s999" }))).toEqual([404, "CLASS_NOT_FOUND"]);
    expect(out(await move({ userId: "s102", toClassId: "cA" }))).toEqual([400, "SAME_CLASS"]);
    expect(state()).toBe(after);
  });
  it("between two classes of one teacher; never one who only joined the class, nor into an archived class", async () => {
    const classId = await newClass(ALIA);
    expect((await move({ toClassId: classId })).status).toBe(200);
    expect(user("s101")).toMatchObject({ classId, ownerId: ALIA, displayName: "طالب تجريبي 101", identityNumber: "000000101" });
    await call("enroll-students", { classId: "cA", identityNumbers: ["000000999"] });
    expect((await get("students", { classId: "cA" })).jsonBody.students.find(s => s.userId === "s999")).toEqual({ userId: "s999", displayName: "طالب خارج الطبقة", shared: true });
    expect(out(await move({ userId: "s999" }))).toEqual([404, "STUDENT_NOT_FOUND"]);
    p.mem.setJson("platform/classes/cB.json", { ...klass("cB"), status: "archived", active: false });
    expect(out(await move({ userId: "s102" }))).toEqual([400, "CLASS_ARCHIVED"]);
  });
});

describe("BGR45 correcting a student's name", () => {
  it("the names only, of a home student, on the version that was read", async () => {
    const before = user("s101");
    const rename = (extra = {}) => call("rename-student", { classId: "cA", userId: "s101", firstName: "اسم", familyName: "مصحّح", expectedProfileRevision: 0, identityNumber: "000000777", password: "changed-1", ...extra });
    expect((await rename()).status).toBe(200);
    expect(user("s101")).toMatchObject({ displayName: "اسم مصحّح", identityNumber: before.identityNumber, code: before.code, passwordHash: before.passwordHash, classId: "cA", ownerId: ALIA, profileRevision: 1 });
    expect(p.mem.getJson("platform/auth/" + studentCodeHash("000000777") + ".json")).toBeFalsy();
    expect(user("s101").authVersion || 1).toBe(before.authVersion || 1);
    expect(out(await rename())).toEqual([409, "STUDENT_STALE"]);
    expect(out(await rename({ expectedProfileRevision: undefined }))).toEqual([409, "STUDENT_STALE"]);
    expect((await rename({ expectedProfileRevision: 1, familyName: "" })).status).toBe(400);
    expect(out(await rename({ userId: "s201" }))).toEqual([404, "STUDENT_NOT_FOUND"]);
    await call("enroll-students", { classId: "cA", identityNumbers: ["000000999"] });
    expect(out(await rename({ userId: "s999" }))).toEqual([404, "STUDENT_NOT_FOUND"]);
    expect(events()).toContain("bagrut.build.student-renamed");
  });
});

// The independent review of BGR44 (2026-12-23): each of these failed on the published version.
describe("BGR45 review of BGR44", () => {
  const close = () => p.mem.setJson(cohortDocName(cohortId), { ...cohort(), coordinatorBuild: false });
  const rows = [1, 2, 3].map(n => ({ firstName: "طالب", familyName: "رقم " + n, identityNumber: "00000050" + n }));
  const made = () => rows.filter(r => p.mem.getJson("platform/auth/" + studentCodeHash(r.identityNumber) + ".json")).length;

  it("an existing class never enters the layer by its key, nor one the owner took out", async () => {
    const key = "own-class-key-0001";
    const own1 = await classrooms(req({ method: "POST", body: { action: "create", name: "صفي القديم", requestKey: key }, token: p.token[CARMEL] }), p.deps);
    expect([200, 201]).toContain(own1.status);
    const before = own1.jsonBody.classroom?.classId || own1.jsonBody.classId;
    const r = await call("create-class", { accountId: CARMEL, name: "صف جديد", requestKey: key });
    expect(r.status).toBe(201);
    expect(r.jsonBody.classId).not.toBe(before);
    const classId = await newClass();
    await own(p, "remove-homeroom", { cohortId, classId });
    expect(out(await call("create-class", { accountId: BASIL, name: "يب 09 تجريبي", grade: "12", schoolYear: "2026", requestKey: "bgr45-key-0001-0001" }))).toEqual([409, "CLASS_REQUEST_USED"]);
    expect(cohort().homerooms.map(h => h.classId)).not.toContain(classId);
  });
  it("the switch turned off — or the coordinator removed — between the record and the write stops every change", async () => {
    const body = { "create-teacher": ["bagrut.build.teacher-created", { username: "late.teacher", displayName: "متأخر" }], "add-student": ["bagrut.build.student-added", { classId: "cA", ...rows[0] }], "import-students": ["bagrut.build.students-imported", { classId: "cA", students: rows }],
      "enroll-students": ["bagrut.build.students-enrolled", { classId: "cA", identityNumbers: ["000000999"] }], "update-class": ["bagrut.build.class-updated", { classId: "cA", name: "اسم آخر" }], "move-student": ["bagrut.build.student-moved", { classId: "cA", toClassId: "cB", userId: "s101" }],
      "rename-student": ["bagrut.build.student-renamed", { classId: "cA", userId: "s101", firstName: "أ", familyName: "ب", expectedProfileRevision: 0 }] };
    for (const [action, spec] of Object.entries(body)) {
      for (const stop of [close, () => p.mem.setJson(cohortDocName(cohortId), { ...cohort(), coordinators: [{ accountId: DANA, addedAt: "2026-12-01T00:00:00.000Z", addedBy: "owner:x" }] })]) {
        const layer = cohort(), before = snapshot(p.mem, [...RECORDS, cohortDocName(cohortId)]);
        const seen = [];
        const r = await call(action, spec[1], CARMEL, { recordOwnerAuditEvent: async (c, ev) => { seen.push(ev.action); if (ev.action === spec[0]) stop(); } });
        expect([action, seen.includes(spec[0]), ...out(r)]).toEqual([action, true, 403, "BAGRUT_BUILD_OFF"]);
        expect(snapshot(p.mem, [...RECORDS, cohortDocName(cohortId)])).toBe(before);
        p.mem.setJson(cohortDocName(cohortId), layer);
      }
    }
  });
  it("an import stopped midway creates no later student and says so for each", async () => {
    const first = "platform/auth/" + studentCodeHash(rows[0].identityNumber) + ".json";
    const real = p.mem.container.getBlockBlobClient.bind(p.mem.container);
    p.mem.container.getBlockBlobClient = name => { const b = real(name); if (name !== first) return b; const up = b.upload.bind(b); return Object.assign(Object.create(b), { upload: async (...a) => { const r = await up(...a); close(); return r; } }); };
    const r = await call("import-students", { classId: "cA", students: rows, importId: "bgr45-import-1" });
    expect([r.status, r.jsonBody.imported, r.jsonBody.failed, made()]).toEqual([200, 1, 2, 1]);
    expect(r.jsonBody.errors.map(e => e.error)).toEqual(["توقف الاستيراد قبل هذا الطالب.", "توقف الاستيراد قبل هذا الطالب."]);
  });
  it("a class refused at its last step leaves neither a class nor a claim; a teacher whose link cannot be written has no account", async () => {
    const classes = p.mem.names("platform/classes/"), pointers = p.mem.names("platform/bagrut/");
    let reads = 0;
    const real = p.mem.container.getBlockBlobClient.bind(p.mem.container);
    p.mem.container.getBlockBlobClient = name => { const b = real(name); if (!name.startsWith("platform/classes/cls-")) return b; const up = b.upload.bind(b); return Object.assign(Object.create(b), { upload: async (...a) => { const r = await up(...a); if (!reads++) close(); return r; } }); };
    expect((await call("create-class", { accountId: BASIL, name: "صف", requestKey: "bgr45-key-0002-0002" })).status).toBe(403);
    expect(p.mem.names("platform/classes/")).toEqual(classes);
    expect(p.mem.names("platform/bagrut/")).toEqual(pointers);
    expect(events()).toContain("bagrut.build.class-created.not-applied");
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), coordinatorBuild: true });
    p.mem.container.getBlockBlobClient = name => { const b = real(name); return name.includes("invitation") ? Object.assign(Object.create(b), { upload: async () => { throw new Error("storage down"); } }) : b; };
    expect((await call("create-teacher", { username: "no.link", displayName: "بلا رابط" })).status).toBeGreaterThanOrEqual(500);
    p.mem.container.getBlockBlobClient = real;
    expect((await call("create-teacher", { username: "no.link", displayName: "بلا رابط" })).status).toBe(201);
  });
  it("the answer names the class that exists, whatever the repeated form says", async () => {
    await newClass();
    const again = await call("create-class", { accountId: BASIL, name: "اسم آخر", requestKey: "bgr45-key-0001-0001" });
    expect([again.status, again.jsonBody.name]).toEqual([200, "يب 09 تجريبي"]);
  });
  it("a student of the layer is not added to a second class of it; every number found is recorded, and an archived account tells no more", async () => {
    const row = n => ({ firstName: "أ", familyName: "ب", identityNumber: n });
    const seen = (await call("preview-import", { classId: "cA", students: [row("000000201"), row("000000101")] })).jsonBody.preview;
    expect(seen.map(r => r.status)).toEqual(["duplicate", "duplicate"]);
    expect(seen[0].error).toContain("في صف آخر من الطبقة");
    expect((await call("enroll-students", { classId: "cA", identityNumbers: ["000000201"] })).jsonBody).toMatchObject({ enrolled: 0, errors: [{ identityNumber: "000000201", error: expect.stringContaining("في صف آخر من الطبقة") }] });
    expect(user("s201").sharedClasses || []).toEqual([]);
    p.mem.setJson("platform/users/s999.json", { ...user("s999"), archived: true });
    const looked = () => events().filter(a => a === "bagrut.build.students-looked-up").length, n = looked();
    const [archived] = (await call("preview-import", { classId: "cA", students: [row("000000999")] })).jsonBody.preview;
    expect(archived.error).toBe("لا يُضاف هذا الحساب من هنا. راجع مالك المنصة.");
    expect((await call("add-student", { classId: "cA", ...row("000000999") })).status).toBe(409);
    expect((await call("import-students", { classId: "cA", students: [row("000000999")], importId: "bgr45-import-2" })).jsonBody.failed).toBe(1);
    expect(looked()).toBe(n + 3);
    for (const [action, body] of [["preview-import", { students: [row("000000999")] }], ["add-student", row("000000999")], ["import-students", { students: [row("000000999")] }]])
      expect([action, (await call(action, { classId: "cA", ...body }, CARMEL, { recordOwnerAuditEvent: async () => { throw new Error("audit down"); } })).status]).toEqual([action, 503]);
  });
  it("nobody is taken out of an archived class from here", async () => {
    await call("enroll-students", { classId: "cA", identityNumbers: ["000000999"] });
    p.mem.setJson("platform/classes/cA.json", { ...klass("cA"), status: "archived", active: false });
    expect(out(await call("unenroll-student", { classId: "cA", userId: "s999" }))).toEqual([400, "CLASS_ARCHIVED"]);
  });
});

// The independent review of BGR45 itself (pull request 988): each of these failed on b1e74b47.
describe("BGR45 review of BGR45", () => {
  const off = () => p.mem.setJson(cohortDocName(cohortId), { ...cohort(), coordinatorBuild: false });
  const rows = [1, 2, 3].map(n => ({ firstName: "طالب", familyName: "رقم " + n, identityNumber: "00000060" + n }));
  const authOf = n => "platform/auth/" + studentCodeHash(n) + ".json";
  /** Runs `after` once a write of a blob whose name matches has succeeded; `before` may throw instead of it. */
  const onWrite = (match, { before = () => {}, after = () => {} }) => {
    const real = p.mem.container.getBlockBlobClient.bind(p.mem.container);
    p.mem.container.getBlockBlobClient = name => { const b = real(name); if (!match(name)) return b; return Object.assign(Object.create(b), { upload: async (...a) => { before(name); const r = await b.upload(...a); after(name); return r; } }); };
    return () => { p.mem.container.getBlockBlobClient = real; };
  };
  const readFails = match => {
    const real = p.mem.container.getBlobClient.bind(p.mem.container);
    p.mem.container.getBlobClient = name => { const b = real(name); return match(name) ? Object.assign(Object.create(b), { download: async () => { throw new Error("storage down"); } }) : b; };
    return () => { p.mem.container.getBlobClient = real; };
  };

  it("no link for an account the owner touched: more access, his own link, a reset, a layer to lead", async () => {
    const id = (await call("create-teacher", { username: "touched", displayName: "معلّم" })).jsonBody.teacher.accountId;
    const fresh = p.mem.getJson(teacherAccountName(id));
    const teachers = (action, body = {}) => ownerTeachers(req({ method: "POST", action, body: { accountId: id, ...body }, owner: p.owner }), p.deps);
    const access = () => ownerAccess(req({ method: "POST", action: "assign", body: { accountId: id, expectedRevisionId: p.mem.getJson(teacherAccountName(id)).accessRevisionId, presetId: "legacy-full", presetVersion: 1, grants: [], denies: [], reason: "اختبار" }, owner: p.owner }), p.deps);
    const steps = {
      access: async () => expect((await access()).status).toBe(200),
      ownerLink: async () => expect((await teachers("reinvite")).status).toBe(200),
      reset: async () => { p.mem.setJson(teacherAccountName(id), { ...fresh, status: "active", credential: { algo: "scrypt" } }); for (const a of ["reset", "suspend", "reactivate"]) expect([a, (await teachers(a)).status]).toEqual([a, 200]); },
      coordinator: async () => expect((await own(p, "add-coordinator", { cohortId, accountId: id })).status).toBe(200)
    };
    for (const [name, step] of Object.entries(steps)) {
      p.mem.setJson(teacherAccountName(id), fresh);
      expect([name, (await call("reinvite-teacher", { accountId: id })).status]).toEqual([name, 200]);
      await step();
      const account = JSON.stringify(p.mem.getJson(teacherAccountName(id)));
      expect([name, ...out(await call("reinvite-teacher", { accountId: id }))]).toEqual([name, 409, "REINVITE_REFUSED"]);
      expect(JSON.stringify(p.mem.getJson(teacherAccountName(id)))).toBe(account);
    }
  });
  it("an import whose check cannot be read midway hands over the passwords of those it created", async () => {
    let undo = () => {};
    onWrite(n => n === authOf(rows[0].identityNumber), { after: () => { undo = readFails(n => n === cohortDocName(cohortId)); } });
    const r = await call("import-students", { classId: "cA", students: rows, importId: "bgr45-import-9" });
    undo();
    expect([r.status, r.jsonBody.imported, r.jsonBody.failed]).toEqual([200, 1, 2]);
    expect(JSON.stringify(r.jsonBody)).toContain(rows[0].identityNumber);
    expect((await get("students", { classId: "cA" })).jsonBody.students.map(s => s.displayName)).toContain("طالب رقم 1");
  });
  it("students created beside a number in use are handed over even when the look-up cannot be recorded; the number stays untold", async () => {
    const deps = { recordOwnerAuditEvent: async (c, ev) => { if (ev.action === "bagrut.build.students-looked-up") throw new Error("audit down"); } };
    const r = await call("import-students", { classId: "cA", students: [rows[0], { firstName: "أ", familyName: "ب", identityNumber: "000000999" }], importId: "bgr45-import-8" }, CARMEL, deps);
    expect([r.status, r.jsonBody.imported, r.jsonBody.duplicates]).toEqual([200, 1, 0]);
    expect(r.jsonBody.errors.map(e => [e.duplicate, e.error])).toEqual([[false, "تعذّر إنشاء هذا الطالب. أعد المحاولة."]]);
  });
  it("a cancel stopped after the archive leaves the class open in the layer", async () => {
    const classId = await newClass();
    const undo = onWrite(n => n === "platform/classes/" + classId + ".json", { after: () => { if (klass(classId).status === "archived") off(); } });
    expect(out(await call("cancel-class", { classId }))).toEqual([403, "BAGRUT_BUILD_OFF"]);
    undo();
    expect(klass(classId).status).toBe("active");
    expect(cohort().homerooms.map(h => h.classId)).toContain(classId);
  });
  it("adding by number: every account found is recorded, and a full or archived one is told alike", async () => {
    const looked = () => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => e.action === "bagrut.build.students-looked-up").map(e => e.details);
    p.mem.setJson("platform/users/s999.json", { ...user("s999"), sharedClasses: Array.from({ length: 8 }, (_, i) => ({ classId: "cx" + i, addedAt: "2026-12-01T00:00:00.000Z" })) });
    const r = await call("enroll-students", { classId: "cA", identityNumbers: ["000000999"] });
    expect(r.jsonBody.errors.map(e => e.error)).toEqual(["لا يُضاف هذا الحساب من هنا. راجع مالك المنصة."]);
    expect(looked()).toHaveLength(1);
    expect(looked()[0]).toMatchObject({ existing: 1 });
  });
  it("a move between two classes of one teacher changes the class alone", async () => {
    const classId = await newClass(ALIA);
    p.mem.setJson("platform/users/s102.json", { ...user("s102"), displayName: "مفرد" });
    expect((await call("move-student", { classId: "cA", toClassId: classId, userId: "s102" })).status).toBe(200);
    expect(user("s102")).toMatchObject({ classId, displayName: "مفرد" });
    const renamed = async (c, ev) => { if (ev.action === "bagrut.build.student-moved") p.mem.setJson("platform/users/s101.json", { ...user("s101"), firstName: "اسم", familyName: "مصحّح", displayName: "اسم مصحّح" }); };
    expect((await call("move-student", { classId: "cA", toClassId: classId, userId: "s101" }, CARMEL, { recordOwnerAuditEvent: renamed })).status).toBe(200);
    expect(user("s101")).toMatchObject({ classId, displayName: "اسم مصحّح" });
  });
  it("a move whose own record fails is still told as done; one that did not happen is not", async () => {
    const undo = onWrite(n => /\/tr-[^/]+\.json$/.test(n), { before: () => { throw new Error("storage down"); } });
    expect((await call("move-student", { classId: "cA", toClassId: "cB", userId: "s101" })).status).toBe(200);
    expect(user("s101").classId).toBe("cB");
    undo();
    onWrite(n => n === "platform/users/s102.json", { before: () => { throw new Error("storage down"); } });
    expect((await call("move-student", { classId: "cA", toClassId: "cB", userId: "s102" })).status).toBe(503);
    expect(user("s102").classId).toBe("cA");
  });
  it("a class whose last step failed does not come back once the owner took it out", async () => {
    let writes = 0;
    const undo = onWrite(n => n.startsWith("platform/classes/cls-"), { before: () => { if (++writes > 1) throw new Error("storage down"); } });
    expect((await call("create-class", { accountId: BASIL, name: "صف", requestKey: "bgr45-key-0009-0009" })).status).toBe(503);
    undo();
    const { classId } = cohort().homerooms.at(-1);
    expect(klass(classId).bagrutBuild).toBeTruthy();
    expect((await own(p, "remove-homeroom", { cohortId, classId })).status).toBe(200);
    expect(out(await call("create-class", { accountId: BASIL, name: "صف", requestKey: "bgr45-key-0009-0009" }))).toEqual([409, "CLASS_REQUEST_USED"]);
  });
  it("a refused creation removes nothing its repeat has finished meanwhile", async () => {
    const body = { accountId: BASIL, name: "صف", requestKey: "bgr45-key-0010-0010" };
    let repeat = null, once = false;
    const undo = onWrite(n => n.startsWith("platform/bagrut/") && n.includes("cls-"), { after: () => { once = true; } });
    // the first request stops right after its claim is written: its repeat completes, then the switch goes off
    const realBlob = p.mem.container.getBlobClient.bind(p.mem.container);
    p.mem.container.getBlobClient = name => { const b = realBlob(name); if (!once || repeat || name !== cohortDocName(cohortId)) return b; return Object.assign(Object.create(b), { download: async () => { if (!repeat) { repeat = "running"; repeat = await call("create-class", body); off(); } return b.download(); } }); };
    const first = await call("create-class", body);
    undo();
    expect([200, 201]).toContain(repeat.status);
    expect(first.status).toBe(403);
    const { classId } = repeat.jsonBody;
    expect(cohort().homerooms.map(h => h.classId)).toContain(classId);
    expect(klass(classId)).toBeTruthy();
    expect(p.mem.names(homeroomPointerName(classId))).toHaveLength(1);
  });
  it("a request cancelled between the owner's look and the write brings nothing in", async () => {
    await call("request-class", { accountId: DANA, className: "صف قائم" });
    const { requestId } = (await view()).classRequests[0];
    onWrite(n => n === homeroomPointerName("cOut"), { after: () => p.mem.setJson(cohortDocName(cohortId), { ...cohort(), classRequests: [] }) });
    expect(out(await own(p, "add-homeroom", { cohortId, classId: "cOut", requestId }))).toEqual([409, "BAGRUT_REQUEST_STALE"]);
    expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB"]);
    expect(p.mem.names(homeroomPointerName("cOut"))).toEqual([]);
  });
});

// The independent review of pull request 989: each of these failed on 576f4a04, except where a comment says it pins what already held.
describe("BGR45 second review", () => {
  const wrap = (kind, match, method, f) => {
    const real = p.mem.container[kind].bind(p.mem.container);
    p.mem.container[kind] = name => { const b = real(name); return match(name) ? Object.assign(Object.create(b), { [method]: (...a) => f(() => b[method](...a), name) }) : b; };
    return () => { p.mem.container[kind] = real; };
  };
  const onWrite = (match, f) => wrap("getBlockBlobClient", match, "upload", f);
  const down = () => { throw new Error("storage down"); };
  const teacher = async () => (await call("create-teacher", { username: "second.review", displayName: "معلّم" })).jsonBody.teacher.accountId;
  const other = extra => { const id = "bc_00000000000000ff"; p.mem.setJson(cohortDocName(id), { ...cohort(), cohortId: id, label: "طبقة أخرى", homerooms: [], coordinators: [], classRequests: [], ...extra }); };
  const outside = ownerId => p.mem.setJson("platform/classes/cOut.json", { ...klass("cOut"), ownerId });

  it("no link once the account opens a class or a subject of another place; this layer's own are the normal case", async () => {
    const id = await teacher();
    const again = (deps = {}) => call("reinvite-teacher", { accountId: id }, CARMEL, deps);
    await newClass(id);
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), subjectTeachers: [{ accountId: id, subjectIds: ["ict"], addedAt: "2026-12-01T00:00:00.000Z", addedBy: CARMEL }] });
    expect((await again()).status).toBe(200);
    const mistake = await newClass(id, "bgr45-key-0002-0003");
    expect((await call("cancel-class", { classId: mistake })).status).toBe(200);
    expect((await again()).status).toBe(200);   // a class taken back from here is nobody's reason to refuse
    outside(id);
    const said = events().length;
    expect(out(await again())).toEqual([409, "REINVITE_REFUSED"]);
    expect(events()).toHaveLength(said);   // refused before anything is recorded
    outside(DANA);
    other({ subjectTeachers: [{ accountId: id, subjectIds: ["ict"], addedAt: "2026-12-01T00:00:00.000Z", addedBy: "owner:x" }] });
    expect(out(await again())).toEqual([409, "REINVITE_REFUSED"]);
    other({ subjectTeachers: [] });
    const account = JSON.stringify(p.mem.getJson(teacherAccountName(id)));
    expect(out(await again({ recordOwnerAuditEvent: async (c, ev) => { if (ev.action === "bagrut.build.teacher-reinvited") outside(id); } }))).toEqual([409, "REINVITE_REFUSED"]);
    expect(JSON.stringify(p.mem.getJson(teacherAccountName(id)))).toBe(account);
  });
  it("a teacher made in another layer, or an account used once, gets none (pins)", async () => {
    const id = await teacher(), a = p.mem.getJson(teacherAccountName(id)), far = "bc_00000000000000ff";
    for (const change of [{ createdForCohort: { ...a.createdForCohort, cohortId: far } }, { invitation: { ...a.invitation, issuedForCohort: far } }, { authVersion: 2 }]) {
      p.mem.setJson(teacherAccountName(id), { ...a, ...change });
      expect(out(await call("reinvite-teacher", { accountId: id }))).toEqual([409, "REINVITE_REFUSED"]);
    }
  });
  it("a move that could not be checked again is withdrawn and told as not done", async () => {
    const before = user("s101").classId;
    let written = false;
    onWrite(n => n === "platform/users/s101.json", async real => { const r = await real(); written = true; return r; });
    const list = p.mem.container.listBlobsFlat.bind(p.mem.container);
    p.mem.container.listBlobsFlat = (...a) => (written ? down() : list(...a));
    const r = await call("move-student", { classId: "cA", toClassId: "cB", userId: "s101" });
    p.mem.container.listBlobsFlat = list;
    expect([written, r.status, user("s101").classId, user("s101").ownerId]).toEqual([true, 503, before, ALIA]);
    expect(user("s101").transferHistory || []).toEqual([]);
  });
  it("a move between one teacher's classes that stops after the write is finished: his class, both lists, the answer", async () => {
    const classId = await newClass(ALIA);
    let written = false;
    onWrite(n => n === "platform/users/s101.json", async real => { const r = await real(); written = true; return r; });
    onWrite(n => n.startsWith("platform/auth/"), async real => { if (written) { written = false; down(); } return real(); });
    const r = await call("move-student", { classId: "cA", toClassId: classId, userId: "s101" });
    expect([r.status, user("s101").classId]).toEqual([200, classId]);
    expect(klass(classId).studentIds).toContain("s101");
    expect(klass("cA").studentIds).not.toContain("s101");
  });
  it("a cancel whose second look fails leaves the class open; one that finishes leaves nothing an old request can use", async () => {
    const classId = await newClass();
    let archived = false;
    const undo = onWrite(n => n === "platform/classes/" + classId + ".json", async real => { const r = await real(); archived = klass(classId).status === "archived"; return r; });
    const list = p.mem.container.listBlobsFlat.bind(p.mem.container);
    p.mem.container.listBlobsFlat = (...a) => (archived ? down() : list(...a));
    expect((await call("cancel-class", { classId })).status).toBe(503);
    p.mem.container.listBlobsFlat = list; undo();
    expect(klass(classId).status).toBe("active");
    p.mem.setJson("platform/classes/" + classId + ".json", { ...klass(classId), bagrutBuild: { cohortId } });
    expect((await call("cancel-class", { classId })).status).toBe(200);
    expect(out(await call("create-class", { accountId: BASIL, name: "يب 09 تجريبي", grade: "12", schoolYear: "2026", requestKey: "bgr45-key-0001-0001" }))).toEqual([409, "CLASS_REQUEST_USED"]);
  });
  it("a creation refused while the layer cannot be read deletes nothing and names the refusal", async () => {
    let stage = 0;
    onWrite(n => n.startsWith("platform/bagrut/") && n.includes("cls-"), async real => { const r = await real(); p.mem.setJson(cohortDocName(cohortId), { ...cohort(), coordinatorBuild: false }); stage = 1; return r; });
    const undo = wrap("getBlobClient", n => n === cohortDocName(cohortId), "download", async real => { if (stage === 2) down(); if (stage === 1) stage = 2; return real(); });
    const r = await call("create-class", { accountId: BASIL, name: "صف", requestKey: "bgr45-key-0011-0011" });
    undo();
    expect([stage, ...out(r)]).toEqual([2, 403, "BAGRUT_BUILD_OFF"]);
    expect(p.mem.names("platform/classes/cls-")).toHaveLength(1);
  });
  it("a cancelled approval leaves the claim another request wrote", async () => {
    await call("request-class", { accountId: DANA, className: "صف قائم" });
    const { requestId } = (await view()).classRequests[0];
    p.mem.setJson(homeroomPointerName("cOut"), { schemaVersion: 1, classId: "cOut", cohortId });
    onWrite(n => n === homeroomPointerName("cOut"), async real => { p.mem.setJson(cohortDocName(cohortId), { ...cohort(), classRequests: [] }); return real(); });
    expect(out(await own(p, "add-homeroom", { cohortId, classId: "cOut", requestId }))).toEqual([409, "BAGRUT_REQUEST_STALE"]);
    expect(p.mem.names(homeroomPointerName("cOut"))).toHaveLength(1);
  });
  it("a move stops when the class he leaves is out of the layer by then (pin); a number found is recorded as looked up, not as refused", async () => {
    const r = await call("move-student", { classId: "cA", toClassId: "cB", userId: "s101" }, CARMEL, { recordOwnerAuditEvent: async (c, ev) => { if (ev.action === "bagrut.build.student-moved") p.mem.setJson(cohortDocName(cohortId), { ...cohort(), homerooms: cohort().homerooms.filter(h => h.classId !== "cA") }); } });
    expect([r.status, user("s101").classId]).toEqual([403, "cA"]);
    p.mem.setJson(cohortDocName(cohortId), { ...cohort(), homerooms: [{ classId: "cA", addedAt: "2026-12-01T00:00:00.000Z", addedBy: "owner:x" }, ...cohort().homerooms] });
    expect((await call("add-student", { classId: "cA", firstName: "أ", familyName: "ب", identityNumber: "000000999" })).status).toBe(409);
    expect(events().filter(e => e.startsWith("bagrut.build.students-looked-up"))).toEqual(["bagrut.build.students-looked-up"]);
  });
});

// Tadris+ SK1 — the school key stamped at creation (H8-1; docs/enterprise-school-key-stamp-sk1.md) on the «بجروتي+» layer build path
// (BGR44): a class the coordinator creates for a homeroom teacher carries THAT teacher's school, and the students added to it carry the
// class's school. No rule of the module changes. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { BASIL, platform, req, own, cohortWithCoordinator } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: build } = await import("../src/functions/bagrut-build.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");

const SCHOOL_A = "sch_aaaaaaaaaaaaaaaa", SCHOOL_B = "sch_bbbbbbbbbbbbbbbb", SCHOOL_GONE = "sch_dddddddddddddddd";
const schoolDoc = (schoolId, name) => ({ schemaVersion: 1, schoolId, name, profilePhoto: null, createdAt: "2026-12-01T00:00:00.000Z", createdBy: "owner:x", updatedAt: "2026-12-01T00:00:00.000Z" });
let p, cohortId;
const get = (action, query = {}) => build(req({ action, query: { cohortId, ...query }, token: p.token["t_00000000000000c1"] }), p.deps);
const post = (action, body = {}) => build(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token["t_00000000000000c1"] }), p.deps);
const linkBasil = schoolId => p.mem.setJson(teacherAccountName(BASIL), { ...p.mem.getJson(teacherAccountName(BASIL)), ...(schoolId ? { schoolId } : {}) });
const newClass = (key, extra = {}) => post("create-class", { accountId: BASIL, name: "يب 09 تجريبي", grade: "12", schoolYear: "2026", requestKey: key, ...extra });
const classDoc = id => p.mem.getJson("platform/classes/" + id + ".json");
const userDoc = id => p.mem.getJson("platform/users/" + id + ".json");
const hasSchool = doc => Object.prototype.hasOwnProperty.call(doc, "schoolId");

beforeEach(async () => {
  p = platform();
  p.mem.setJson("platform/schools/" + SCHOOL_A + ".json", schoolDoc(SCHOOL_A, "مدرسة تجريبية أ"));
  p.mem.setJson("platform/schools/" + SCHOOL_B + ".json", schoolDoc(SCHOOL_B, "مدرسة تجريبية ب"));
  ({ cohortId } = await cohortWithCoordinator(p));
  await own(p, "coordinator-build", { cohortId, on: true });
});

describe("SK1 «بجروتي+» layer build: a new class carries its teacher's school", () => {
  it("stamped with the homeroom teacher's school; the cohort's own school field and the answer are untouched", async () => {
    linkBasil(SCHOOL_A);
    const cohortBefore = p.mem.getJson(cohortDocName(cohortId));
    const r = await newClass("sk1-bagrut-key-0001");
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(201);
    expect(classDoc(r.jsonBody.classId)).toMatchObject({ ownerId: BASIL, schoolId: SCHOOL_A });
    expect(Object.keys(r.jsonBody).sort()).toEqual(["classId", "name", "ok"]);
    expect(p.mem.getJson(cohortDocName(cohortId)).schoolId).toBe(cohortBefore.schoolId);
  });

  it("PIN no school, a school that does not exist, or a schoolId in the request: never stamped from anything but the account", async () => {
    const a = await newClass("sk1-bagrut-key-0002", { schoolId: SCHOOL_B });
    expect(a.status).toBe(201);
    expect(hasSchool(classDoc(a.jsonBody.classId))).toBe(false);
    linkBasil(SCHOOL_GONE);
    const b = await newClass("sk1-bagrut-key-0003");
    expect(hasSchool(classDoc(b.jsonBody.classId))).toBe(false);
    linkBasil(SCHOOL_A);
    const c = await newClass("sk1-bagrut-key-0004", { schoolId: SCHOOL_B });
    expect(classDoc(c.jsonBody.classId).schoolId).toBe(SCHOOL_A);
  });

  it("a student the coordinator adds or imports into that class carries the class's school; one added to an old class does not", async () => {
    linkBasil(SCHOOL_A);
    const classId = (await newClass("sk1-bagrut-key-0005")).jsonBody.classId;
    const one = await post("add-student", { classId, firstName: "طالب", familyName: "جديد", identityNumber: "000000601" });
    expect(one.status, JSON.stringify(one.jsonBody)).toBe(201);
    expect(userDoc(one.jsonBody.student.userId).schoolId).toBe(SCHOOL_A);
    const list = await post("import-students", { classId, students: [{ firstName: "أ", familyName: "ب", identityNumber: "000000602" }] });
    expect(list.status, JSON.stringify(list.jsonBody)).toBe(200);
    expect(userDoc(list.jsonBody.credentials[0].userId).schoolId).toBe(SCHOOL_A);
    const old = await post("add-student", { classId: "cB", firstName: "طالب", familyName: "قديم", identityNumber: "000000603" });
    expect(old.status, JSON.stringify(old.jsonBody)).toBe(201);
    expect(hasSchool(userDoc(old.jsonBody.student.userId))).toBe(false);
    expect(hasSchool(classDoc("cB"))).toBe(false);
  });

  it("RF1 PIN the coordinator's reads (the layer view and a class's student list) never expose a stamp", async () => {
    linkBasil(SCHOOL_A);
    const classId = (await newClass("sk1-bagrut-key-0006")).jsonBody.classId;
    expect((await post("add-student", { classId, firstName: "طالب", familyName: "مختوم", identityNumber: "000000604" })).status).toBe(201);
    const list = await get("students", { classId });
    expect(list.status, JSON.stringify(list.jsonBody)).toBe(200);
    expect(list.jsonBody.students.map(s => s.displayName)).toContain("طالب مختوم");
    expect(JSON.stringify(list.jsonBody)).not.toMatch(/sch_|schoolId/);
    const view = await get("");
    expect(view.status).toBe(200);
    expect(view.jsonBody.homerooms.map(h => h.classId)).toContain(classId);
    expect(JSON.stringify(view.jsonBody)).not.toMatch(/sch_|schoolId/);
  });
});

// Tadris+ SK2 — school isolation in observe mode and the two modules that already know schools (H8-3 row of
// docs/enterprise-h8-multi-school-architecture.md §7: «جولة سلوكية بمدرستين تشمل «تطوعي+» (مشرف مدرسة أخرى يبقى مرفوضًا) ودفعات «بجروتي+»»).
// Real handlers, an in-memory container, synthetic data only.
//   PIN «تطوعي+»: the supervisor's school-eligibility rule stays a REFUSAL, exactly as before, in observe mode; nothing is recorded.
//   «بجروتي+»: the layer coordinator's «enroll-students» is a shared enrolment (lib/shared-enrollment.js): in observe mode it is
//   recorded like the owner's (NEW), and its answer and the student's document are exactly what they are in off mode (PIN).
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import * as vol from "./fixtures/volunteer-platform.js";
import * as bag from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: projectsRoute } = await import("../src/functions/volunteer-projects.js");
const { handler: build } = await import("../src/functions/bagrut-build.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
const { studentCodeHash } = cjs("../src/lib/student-auth.js");
// The documented locations (literal, so the fail-first run on the baseline, which has no such module, fails on behaviour, not on import).
const SCHOOL_ISOLATION_DOC = "platform/system/school-isolation.json", OBSERVATION_PREFIX = "platform/school-isolation/observations/";
let iso = {};
try { iso = cjs("../src/lib/school-isolation.js"); } catch { /* the baseline has no school-isolation module */ }

const OBSERVE = { schemaVersion: 1, mode: "observe", updatedAt: "2026-12-24T00:00:00.000Z", updatedBy: "owner:own_0011223344556677" };

describe("SK2 «تطوعي+» — the supervisor's school rule is unchanged by observe mode", () => {
  for (const mode of ["off", "observe"]) {
    it("PIN (" + mode + ") a teacher of another school is neither listed nor accepted as a supervisor; nothing is recorded", async () => {
      const p = vol.platform();
      const { centerId } = await vol.centerWithOfficer(p);
      if (mode === "observe") p.mem.setJson(SCHOOL_ISOLATION_DOC, OBSERVE);
      p.mem.setJson(teacherAccountName(vol.DANA), { ...p.mem.getJson(teacherAccountName(vol.DANA)), schoolId: vol.OTHER_SCHOOL });
      const listed = (await vol.call(projectsRoute, p, vol.OFFI, { query: { centerId, scope: "center" } })).jsonBody.supervisors.map(x => x.accountId);
      expect(listed).toContain(vol.EMAD);
      expect(listed).not.toContain(vol.DANA);
      const refused = await vol.call(projectsRoute, p, vol.OFFI, { action: "create", body: { centerId, title: "مشروع تجريبي", supervisorId: vol.DANA } });
      expect([refused.status, refused.jsonBody.code]).toEqual([400, "VOLUNTEER_SUPERVISOR_INVALID"]);
      const accepted = await vol.call(projectsRoute, p, vol.OFFI, { action: "create", body: { centerId, title: "مشروع تجريبي", supervisorId: vol.EMAD } });
      expect(accepted.status).toBe(201);
      expect(p.mem.names(OBSERVATION_PREFIX)).toEqual([]);
    });
  }
});

describe("SK2 «بجروتي+» — the coordinator's shared enrolment", () => {
  const EXISTING = "000000999";
  async function layer(mode) {
    const p = bag.platform();
    // a student of DANA's class (school B) with an account; the layer's homeroom cA belongs to ALIA (school A)
    const A = "sch_aaaaaaaaaaaaaaaa", B = "sch_bbbbbbbbbbbbbbbb";
    for (const [id, s] of [[bag.ALIA, A], [bag.DANA, B]]) p.mem.setJson(teacherAccountName(id), { ...p.mem.getJson(teacherAccountName(id)), schoolId: s });
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), schoolId: A });
    p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: bag.DANA, studentIds: ["s999"], schoolId: B });
    p.mem.setJson("platform/users/s999.json", { schemaVersion: 3, role: "student", userId: "s999", displayName: "طالب موجود", classId: "cOut", ownerId: bag.DANA, identityNumber: EXISTING, code: EXISTING, authVersion: 1, schoolId: B });
    p.mem.setJson("platform/auth/" + studentCodeHash(EXISTING) + ".json", { userId: "s999", authVersion: 1 });
    const { cohortId } = await bag.cohortWithCoordinator(p);
    await bag.own(p, "coordinator-build", { cohortId, on: true });
    if (mode === "observe") p.mem.setJson(SCHOOL_ISOLATION_DOC, OBSERVE);
    const r = await build(bag.req({ method: "POST", action: "enroll-students", body: { cohortId, classId: "cA", identityNumbers: [EXISTING] }, token: p.token[bag.CARMEL] }), p.deps);
    const { updatedAt: _u, sharedClasses, sharedHistory, ...student } = p.mem.getJson("platform/users/s999.json");
    return { p, r, student: { ...student, shared: sharedClasses.map(x => x.classId + "|" + x.addedBy), history: sharedHistory.map(x => x.classId + "|" + x.action) } };
  }

  it("PIN the answer and the student's document are the same in observe as in off; off records nothing", async () => {
    const off = await layer("off"), on = await layer("observe");
    expect(off.r.status).toBe(200);
    expect([on.r.status, on.r.jsonBody]).toEqual([off.r.status, off.r.jsonBody]);
    expect(on.student).toEqual(off.student);
    expect(off.p.mem.names(OBSERVATION_PREFIX)).toEqual([]);
  });

  it("observe records the crossing like the owner's: DANA's student (school B) into ALIA's homeroom (school A) → «would be refused»", async () => {
    const { p } = await layer("observe");
    const docs = p.mem.names(OBSERVATION_PREFIX).map(n => p.mem.getJson(n));
    expect(docs.map(d => [d.operation, d.outcome, d.fromTeacher, d.toTeacher, d.fromSchool, d.toSchool, d.count, d.lastClassId])).toEqual([
      ["shared-enrollment", "would-refuse", bag.DANA, bag.ALIA, "sch_bbbbbbbbbbbbbbbb", "sch_aaaaaaaaaaaaaaaa", 1, "cA"]
    ]);
    expect(docs[0].lastAt).toBe(new Date(bag.T0).toISOString());   // the request's clock
    expect(JSON.stringify(docs)).not.toMatch(/طالب|000000999|s999/);
  });
});

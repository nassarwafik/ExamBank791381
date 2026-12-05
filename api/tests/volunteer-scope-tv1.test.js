// TV1 — «تطوعي+»: the center BESIDE teacher tenancy, the owner's set-up route, the officer's second factor and the module's ONE scope
// decision (docs/enterprise-volunteer-tv-plan.md §5.1–§5.3, §6). Real handlers, an in-memory container, TEST data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { OFFI, ALIA, BASIL, EMAD, DANA, SCHOOL, OTHER_SCHOOL, YEAR, platform, own, mfa, call, centerWithOfficer, stepUp, snapshot, asStudent } from "./fixtures/volunteer-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: scopeRoute } = await import("../src/functions/volunteer-scope.js");
const { handler: placesRoute } = await import("../src/functions/volunteer-places.js");
const { OWNER_AUDIT_PREFIX } = cjs("../src/lib/audit-log.js");
const { centerDocName, schoolPointerName, classPointerName, VOLUNTEER_PREFIX } = cjs("../src/lib/volunteer/centers.js");
const { mfaDocName } = cjs("../src/lib/identity/teacher-mfa.js");
const { volunteerAccountOf, resolveStudentVolunteer } = cjs("../src/lib/volunteer/scope.js");
const { preset, PRESETS } = cjs("../src/lib/access/presets.js");
const { TEACHER_CAPABILITIES } = cjs("../src/lib/access/capabilities.js");
const { capabilityFor } = cjs("../src/lib/access/route-capabilities.js");

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const scopeOf = (p, who, query) => call(scopeRoute, p, who, { query });
const ownerEvents = p => [...p.mem.store.keys()].filter(n => n.startsWith(OWNER_AUDIT_PREFIX)).map(n => p.mem.getJson(n));

let p;
beforeEach(() => { p = platform(); });

describe("TV1 — the owner sets up the module (owner-volunteer)", () => {
  it("creates ONE center per school: the school pointer is create-only", async () => {
    const first = await own(p, "create", { schoolId: SCHOOL, label: "مركز أ", year: YEAR });
    expect(first.status).toBe(201);
    const centerId = first.jsonBody.center.centerId;
    expect(p.mem.getJson(schoolPointerName(SCHOOL))).toEqual({ schemaVersion: 1, schoolId: SCHOOL, centerId });
    expect(p.mem.getJson(centerDocName(centerId))).toMatchObject({ centerId, schoolId: SCHOOL, status: "active", officers: [], classes: [], year: YEAR });
    const second = await own(p, "create", { schoolId: SCHOOL, label: "مركز ب", year: YEAR });
    expect([second.status, second.jsonBody.code]).toEqual([409, "VOLUNTEER_SCHOOL_HAS_CENTER"]);
    expect((await own(p, "create", { schoolId: "sch_ffffffffffffffff", label: "x", year: YEAR })).jsonBody.code).toBe("VOLUNTEER_SCHOOL_INVALID");
    expect((await own(p, "create", { schoolId: OTHER_SCHOOL, label: "x", year: { ...YEAR, endsOn: "2026-01-01" } })).jsonBody.code).toBe("VOLUNTEER_YEAR_INVALID");
  });

  it("needs an owner session with a RECENT step-up; a teacher or student token never reaches it; nothing is written when refused", async () => {
    const before = snapshot(p.mem);
    expect((await own(p, "create", { schoolId: SCHOOL, label: "مركز", year: YEAR }, "stale")).status).toBe(403);
    const teacher = await (await import("../src/functions/owner-volunteer.js")).handler({ method: "POST", url: "https://x.invalid/api/owner-volunteer/create", params: { action: "create" }, query: new URLSearchParams(), headers: { get: k => (String(k).toLowerCase() === "x-builder-token" ? p.token[OFFI] : null) }, json: async () => ({ schoolId: SCHOOL, label: "x", year: YEAR }) }, p.deps);
    expect(teacher.status).toBe(401);
    expect(snapshot(p.mem)).toBe(before);
  });

  it("every change is recorded in the owner audit log BEFORE it happens; a code is never recorded", async () => {
    const { centerId } = await centerWithOfficer(p);
    const actions = ownerEvents(p).map(e => e.action);
    expect(actions).toEqual(expect.arrayContaining(["owner.volunteer.center-created", "owner.volunteer.classes-added", "owner.volunteer.officer-added"]));
    const raw = JSON.stringify(ownerEvents(p));
    const added = ownerEvents(p).find(e => e.action === "owner.volunteer.officer-added");
    expect(added.targetId).toBe(centerId);
    expect(raw).not.toMatch(/enrolmentCode|"code"\s*:/);
  });

  it("a center's class must carry a console teacher as its owner, and a class is in ONE center", async () => {
    const { centerId } = await centerWithOfficer(p);
    expect((await own(p, "add-classes", { centerId, classes: [{ classId: "cOld", gradeLevel: 10 }] })).jsonBody.code).toBe("VOLUNTEER_CLASS_HAS_NO_TEACHER");
    expect((await own(p, "add-classes", { centerId, classes: [{ classId: "cNone", gradeLevel: 10 }] })).status).toBe(404);
    expect((await own(p, "add-classes", { centerId, classes: [{ classId: "cA", gradeLevel: 9 }] })).jsonBody.code).toBe("VOLUNTEER_GRADE_INVALID");
    const other = (await own(p, "create", { schoolId: OTHER_SCHOOL, label: "مركز آخر", year: YEAR })).jsonBody.center.centerId;
    const r = await own(p, "add-classes", { centerId: other, classes: [{ classId: "cA", gradeLevel: 10 }, { classId: "cX", gradeLevel: 12 }] });
    expect(r.jsonBody.added).toEqual(["cX"]);
    expect(r.jsonBody.refused).toEqual([{ classId: "cA", code: "VOLUNTEER_CLASS_IN_ANOTHER_CENTER" }]);
    expect(p.mem.getJson(classPointerName("cA")).centerId).toBe(centerId);
    // Removing a class frees its pointer; the other center may then take it.
    expect((await own(p, "remove-class", { centerId, classId: "cA" })).status).toBe(200);
    expect(p.mem.getJson(classPointerName("cA"))).toBeNull();
    expect((await own(p, "add-classes", { centerId: other, classes: [{ classId: "cA", gradeLevel: 10 }] })).jsonBody.added).toEqual(["cA"]);
  });

  it("school-classes suggests the classes of the school's teachers; it grants nothing until the owner adds them", async () => {
    const centerId = (await own(p, "create", { schoolId: SCHOOL, label: "مركز", year: YEAR })).jsonBody.center.centerId;
    const { handler } = await import("../src/functions/owner-volunteer.js");
    const { req } = await import("./fixtures/volunteer-platform.js");
    const r = await handler(req({ action: "school-classes", query: { centerId }, owner: p.owner.fresh }), p.deps);
    expect(r.status).toBe(200);
    // The school's teachers own cA, cB and cX (cOld has no owner): suggested, none of them in the center yet.
    expect(r.jsonBody.classes.map(c => [c.classId, c.inCenter]).sort()).toEqual([["cA", false], ["cB", false], ["cX", false]]);
    expect(p.mem.getJson(classPointerName("cA"))).toBeNull();
    expect((await scopeOf(p, ALIA, { centerId, scope: "class", classId: "cA" })).status).toBe(404);
  });
});

describe("TV1 — the officer's second factor (volunteer-mfa)", () => {
  it("an officer must enrol and step up before the center scope opens; the step-up window is the session's", async () => {
    const created = (await own(p, "create", { schoolId: SCHOOL, label: "مركز", year: YEAR })).jsonBody.center.centerId;
    await own(p, "add-classes", { centerId: created, classes: [{ classId: "cA", gradeLevel: 10 }] });
    const enrolmentCode = (await own(p, "add-officer", { centerId: created, accountId: OFFI })).jsonBody.enrolmentCode;
    expect(enrolmentCode).toMatch(/\S{6,}/);
    expect((await scopeOf(p, OFFI, { centerId: created, scope: "center" })).jsonBody.code).toBe("VOLUNTEER_STEP_UP_REQUIRED");
    const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
    const secret = base32Decode((await mfa(p, OFFI, "enrol-start", { enrolmentCode })).jsonBody.secret);
    expect((await mfa(p, OFFI, "enrol-confirm", { code: totpAt(secret, p.clock.t) })).status).toBe(200);
    expect((await scopeOf(p, OFFI, { centerId: created, scope: "center" })).status).toBe(200);
    // A second session of the same account has NOT stepped up.
    p.signIn(OFFI);
    expect((await scopeOf(p, OFFI, { centerId: created, scope: "center" })).jsonBody.code).toBe("VOLUNTEER_STEP_UP_REQUIRED");
    p.clock.t += 60e3;
    expect((await mfa(p, OFFI, "stepup", { code: totpAt(secret, p.clock.t) })).status).toBe(200);
    expect((await scopeOf(p, OFFI, { centerId: created, scope: "center" })).status).toBe(200);
    // Past the 4-hour window the scope closes again.
    p.clock.t += 4 * 3600e3 + 1;
    expect((await scopeOf(p, OFFI, { centerId: created, scope: "center" })).jsonBody.code).toBe("VOLUNTEER_STEP_UP_REQUIRED");
    expect(p.mem.getJson(mfaDocName(OFFI))).not.toBeNull();
  });

  it("the module's account is a MANAGED console account only", () => {
    expect(volunteerAccountOf({ am: "managed", sub: OFFI })).toBe(OFFI);
    for (const u of [{ am: "legacy", sub: OFFI }, { am: "managed", sub: "t_legacy" }, { sub: OFFI }, null]) expect(volunteerAccountOf(u)).toBeNull();
  });
});

describe("TV1 — the scope decides who reads which students", () => {
  it("the officer reads every class of the center; the homeroom teacher their own class only; others the same 404", async () => {
    const { centerId } = await centerWithOfficer(p);
    const center = await scopeOf(p, OFFI, { centerId, scope: "center" });
    expect(center.status).toBe(200);
    expect(center.jsonBody.classes.map(c => [c.classId, c.gradeLevel, c.students.map(s => s.userId).sort()])).toEqual([["cA", 10, ["s101", "s102"]], ["cB", 11, ["s201"]]]);
    const home = await scopeOf(p, ALIA, { centerId, scope: "class", classId: "cA" });
    expect(home.jsonBody.classes.map(c => c.classId)).toEqual(["cA"]);
    const refusals = [];
    for (const [who, q] of [[ALIA, { centerId, scope: "class", classId: "cB" }], [ALIA, { centerId, scope: "center" }], [DANA, { centerId, scope: "center" }], [EMAD, { centerId, scope: "class", classId: "cX" }],
      [BASIL, { centerId: "vc_ffffffffffffffff", scope: "class", classId: "cB" }], [BASIL, { centerId, scope: "everything" }], [EMAD, { centerId, scope: "project", projectId: "vg_0000000000000000" }]]) {
      const r = await scopeOf(p, who, q);
      refusals.push([r.status, r.jsonBody.code]);
    }
    expect(refusals).toEqual(Array(7).fill([404, "VOLUNTEER_NOT_FOUND"]));
  });

  it("a student belongs through the HOME class only: shared-in or mis-indexed students are never in a class's list", async () => {
    const { centerId } = await centerWithOfficer(p);
    const home = await scopeOf(p, ALIA, { centerId, scope: "class", classId: "cA" });
    const ids = home.jsonBody.classes[0].students.map(s => s.userId).sort();
    expect(ids).toEqual(["s101", "s102"]);                    // not s201 (home cB), not s301 (shared into cA)
    expect(JSON.stringify(home.jsonBody)).not.toMatch(/identityNumber|HASH-CANARY|passwordHash|"code"/);
    expect(await resolveStudentVolunteer(p.mem.getJson("platform/users/s301.json"), { container: p.mem.container })).toBeNull();
    expect((await resolveStudentVolunteer(p.mem.getJson("platform/users/s101.json"), { container: p.mem.container })).gradeLevel).toBe(10);
  });

  it("a class removed by the owner leaves the homeroom teacher's scope at once; the officer's list loses it", async () => {
    const { centerId } = await centerWithOfficer(p);
    await own(p, "remove-class", { centerId, classId: "cB" });
    expect((await scopeOf(p, BASIL, { centerId, scope: "class", classId: "cB" })).status).toBe(404);
    expect((await scopeOf(p, OFFI, { centerId, scope: "center" })).jsonBody.classes.map(c => c.classId)).toEqual(["cA"]);
  });

  it("an officer removed by the owner loses the center at once", async () => {
    const { centerId } = await centerWithOfficer(p);
    await own(p, "remove-officer", { centerId, accountId: OFFI });
    expect((await scopeOf(p, OFFI, { centerId, scope: "center" })).status).toBe(404);
  });

  it("a storage error is a 503, never «not found» and never data", async () => {
    const { centerId } = await centerWithOfficer(p);
    const down = { ...p.deps, downloadJsonOrNull: async () => { throw new Error("storage down"); } };
    const r = await scopeRoute({ method: "GET", url: "https://x.invalid/api/volunteer-scope?centerId=" + centerId + "&scope=class&classId=cA", params: {}, query: new URLSearchParams({ centerId, scope: "class", classId: "cA" }), headers: { get: k => (String(k).toLowerCase() === "x-builder-token" ? p.token[ALIA] : null) }, json: async () => ({}) }, down);
    expect(r.status).toBe(503);
  });

  it("the list of the account's own scopes names only what it may open", async () => {
    const { centerId } = await centerWithOfficer(p);
    const mine = async who => (await scopeOf(p, who, null)).jsonBody.centers;
    expect((await mine(OFFI)).map(c => [c.centerId, Boolean(c.officer)])).toEqual([[centerId, true]]);
    expect((await mine(ALIA)).map(c => [c.centerId, c.officer, c.classes.map(x => x.classId)])).toEqual([[centerId, null, ["cA"]]]);
    expect(await mine(DANA)).toEqual([]);
  });

  it("a student of no center sees no tab: { center: null }; another school's student nothing of this center", async () => {
    await centerWithOfficer(p);
    const none = await asStudent(p, "s301");
    expect([none.status, none.jsonBody.center]).toEqual([200, null]);
    const mine = await asStudent(p, "s101");
    expect(mine.jsonBody.center).toMatchObject({ label: "مركز التطوع التجريبي", year: YEAR });
    expect(mine.jsonBody.gradeLevel).toBe(10);
  });
});

describe("TV1 — capabilities, presets and the existing code", () => {
  it("volunteer.* is in no teaching preset and in the two module presets by name", () => {
    const V = TEACHER_CAPABILITIES.filter(c => c.startsWith("volunteer."));
    expect(V.length).toBe(9);
    for (const def of PRESETS.filter(x => !x.id.startsWith("volunteer-") && x.id !== "legacy-full")) expect({ id: def.id, v: def.capabilities.filter(c => c.startsWith("volunteer.")) }).toEqual({ id: def.id, v: [] });
    expect(preset("volunteer-officer", 1).capabilities).toEqual(expect.arrayContaining(["volunteer.sessions.verify", "volunteer.reports.ministry"]));
    expect(preset("volunteer-officer", 1).capabilities).not.toContain("volunteer.sessions.attest");
    expect(preset("volunteer-homeroom", 1).capabilities).not.toContain("volunteer.sessions.verify");
    expect(preset("volunteer-homeroom", 1).capabilities).not.toContain("volunteer.reports.ministry");
    expect(capabilityFor("volunteer-reports.js", "ministry")).toBe("volunteer.reports.ministry");
    expect(capabilityFor("volunteer-sessions.js", "attest")).toBe("volunteer.sessions.attest");
    expect(capabilityFor("volunteer-sessions.js", "bulk-verify")).toBe("volunteer.sessions.verify");
  });

  it("no route outside the module calls its scope or reads its documents; the module edits no tenancy file", () => {
    const fns = readdirSync(join(SRC, "functions")).filter(f => f.endsWith(".js"));
    const users = fns.filter(f => /lib\/volunteer\//.test(readFileSync(join(SRC, "functions", f), "utf8")));
    expect(users.sort()).toEqual(["owner-volunteer.js", "student-volunteer.js", ...fns.filter(f => f.startsWith("volunteer-"))].sort());
    for (const f of ["teacher-tenancy.js", "class-membership.js", "student-class-access.js"]) expect(readFileSync(join(SRC, "lib", f), "utf8")).not.toMatch(/volunteer/);
    expect(VOLUNTEER_PREFIX).toBe("platform/volunteer/");
  });

  it("places: a homeroom teacher reads the approved places of the center but changes none", async () => {
    const { centerId } = await centerWithOfficer(p);
    expect((await call(placesRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA" } })).status).toBe(200);
    expect((await call(placesRoute, p, ALIA, { action: "save-org", body: { centerId, name: "x" } })).status).toBe(404);
    // A stepped-up officer whose window ran out must step up again before a change.
    p.clock.t += 4 * 3600e3 + 1;
    expect((await call(placesRoute, p, OFFI, { action: "save-org", body: { centerId, name: "x" } })).jsonBody.code).toBe("VOLUNTEER_STEP_UP_REQUIRED");
  });
});

export { stepUp };

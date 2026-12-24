// BGR61 — «بجروتي+»: a role in a layer does not give the account its permissions, and both the owner and the coordinator are told so
// (design record docs/enterprise-bagrut-bgr-plan.md §68). The REAL handlers on the in-memory platform; synthetic names only.
import { createRequire } from "node:module";
import { describe, it, expect, beforeEach } from "vitest";
import { platform, own, mfa, activateSeedRules, cohortWithCoordinator, req, ALIA, BASIL, CARMEL, DANA, OWNER_ID } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { ACCESS_CONTROL_DOC } = cjs("../src/lib/access/access-mode.js");
const { buildRevision } = cjs("../src/lib/access/revisions.js");
const { PRESETS } = cjs("../src/lib/access/presets.js");
const { TEACHER_CAPABILITIES, capability } = cjs("../src/lib/access/capabilities.js");
const { ROUTE_CAPABILITIES } = cjs("../src/lib/access/route-capabilities.js");
const { ROLE_NEEDS, ownMissing } = cjs("../src/lib/bagrut/staff-access.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
const { totpAt, base32Decode } = cjs("../src/lib/identity/totp.js");
const { downloadJsonOrNull } = cjs("../src/lib/platform-storage.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { handler: scopeRoute } = await import("../src/functions/bagrut-scope.js");
const { handler: recordsRoute } = await import("../src/functions/bagrut-records.js");
const { handler: historyRoute } = await import("../src/functions/bagrut-history.js");
const { handler: reportsRoute } = await import("../src/functions/bagrut-reports.js");
const { handler: rulesRoute } = await import("../src/functions/bagrut-rules.js");
const { handler: reviewsRoute } = await import("../src/functions/bagrut-reviews.js");
const { handler: tasksRoute } = await import("../src/functions/bagrut-tasks.js");
const { handler: importRoute } = await import("../src/functions/bagrut-import.js");
const { handler: buildRoute } = await import("../src/functions/bagrut-build.js");

let p, cohortId;
const mode = m => p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: m });
const give = (accountId, presetId, version, extra = {}) => {
  const { revision } = buildRevision({ accountId, presetId, presetVersion: version, createdBy: "owner:" + OWNER_ID, ...extra });
  p.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
  p.mem.setJson(teacherAccountName(accountId), { ...p.mem.getJson(teacherAccountName(accountId)), accessRevisionId: revision.revisionId, accessPreset: { id: presetId, version } });
};
const listed = async () => { const r = await own(p, "", {}); expect(r.status).toBe(200); return { mode: r.jsonBody.accessMode, cohort: r.jsonBody.cohorts.find(c => c.cohortId === cohortId) }; };
const ids = missing => (missing ? missing.map(m => m.id) : missing);
const mine = async () => (await scopeRoute(req({ token: p.token[CARMEL] }), p.deps)).jsonBody.cohorts[0].layer;

beforeEach(async () => { p = platform(); ({ cohortId } = await cohortWithCoordinator(p)); });

describe("BGR61 what each role needs", () => {
  it("the coordinator needs every tool of the module; every need is one a route of the module asks for", () => {
    expect([...ROLE_NEEDS.coordinator].sort()).toEqual(TEACHER_CAPABILITIES.filter(c => c.startsWith("bagrut.")).sort());
    const asked = new Set(Object.entries(ROUTE_CAPABILITIES).filter(([f]) => f.startsWith("bagrut-")).flatMap(([, a]) => Object.values(a)));
    for (const role of Object.keys(ROLE_NEEDS)) for (const c of ROLE_NEEDS[role]) expect([role, c, asked.has(c)]).toEqual([role, c, true]);
  });
  it("an account with exactly its role's needs is refused nothing its screens read; with one less, something is", async () => {
    await activateSeedRules(p, cohortId);   // before enforcement: CARMEL has no access revision yet
    await own(p, "add-principal", { cohortId, accountId: DANA });
    const enrolled = await mfa(p, DANA, "enrol-start", { enrolmentCode: (await own(p, "reset-mfa", { accountId: DANA })).jsonBody.enrolmentCode });
    await mfa(p, DANA, "enrol-confirm", { code: totpAt(base32Decode(enrolled.jsonBody.secret), p.clock.t) });
    mode("enforce");
    const exactly = (who, needs) => give(who, "bagrut-layer-coordinator", 3, { denies: TEACHER_CAPABILITIES.filter(c => c.startsWith("bagrut.") && !needs.includes(c)) });
    const reads = {
      principal: [DANA, [[scopeRoute, {}], [reportsRoute, { cohortId, scope: "principal" }]]],
      homeroom: [ALIA, [scopeRoute, recordsRoute, historyRoute, reportsRoute, rulesRoute, reviewsRoute, tasksRoute].map(h => [h, { cohortId, scope: "homeroom", classId: "cA" }])],
      coordinator: [CARMEL, [scopeRoute, recordsRoute, historyRoute, reportsRoute, rulesRoute, reviewsRoute, tasksRoute, importRoute, buildRoute].map(h => [h, { cohortId, scope: "layer" }])]
    };
    const refused = async (who, list) => { let n = 0; for (const [h, query] of list) if ((await h(req({ token: p.token[who], query }), p.deps)).jsonBody.code === "CAPABILITY_DENIED") n++; return n; };
    for (const [role, [who, list]] of Object.entries(reads)) {
      exactly(who, ROLE_NEEDS[role]);
      expect([role, await refused(who, list)]).toEqual([role, 0]);
    }
    exactly(DANA, ["bagrut.grades.view"]);
    expect(await refused(DANA, reads.principal[1])).toBe(1);
  });
  it("the newest «بجروتي+» presets carry everything their role needs", () => {
    const newest = id => PRESETS.filter(x => x.id === id).sort((a, b) => b.version - a.version)[0].capabilities;
    expect(ROLE_NEEDS.coordinator.filter(c => !newest("bagrut-layer-coordinator").includes(c))).toEqual([]);
    expect(ROLE_NEEDS.homeroom.filter(c => !newest("bagrut-homeroom-teacher").includes(c))).toEqual([]);
  });
});

describe("BGR61 the owner is told beside each name", () => {
  it("a coordinator on the homeroom preset: exactly what is missing, with its label; the coordinator preset: nothing", async () => {
    mode("enforce");
    give(CARMEL, "bagrut-homeroom-teacher", 4);
    const { mode: m, cohort } = await listed();
    expect(m).toBe("enforce");
    const missing = cohort.coordinators[0].missingAccess;
    expect(ids(missing).sort()).toEqual(["bagrut.grades.delete", "bagrut.history.revert", "bagrut.import.use", "bagrut.rules.manage"]);
    for (const x of missing) expect(x.label).toBe(capability(x.id).label);
    give(CARMEL, "bagrut-layer-coordinator", 3);
    expect("missingAccess" in (await listed()).cohort.coordinators[0]).toBe(false);
  });
  it("the homeroom teacher, the principal and the subject teacher are asked for their own role only", async () => {
    mode("observe");
    give(ALIA, "bagrut-homeroom-teacher", 1);   // no reports in that version
    give(DANA, "bagrut-layer-coordinator", 1);
    await own(p, "add-principal", { cohortId, accountId: DANA });
    const doc = p.mem.getJson(cohortDocName(cohortId));
    p.mem.setJson(cohortDocName(cohortId), { ...doc, subjectTeachers: [{ accountId: BASIL, subjectIds: ["arabic5"], addedAt: doc.createdAt, addedBy: doc.createdBy }] });
    const { mode: m, cohort } = await listed();
    expect(m).toBe("observe");
    expect(cohort.homerooms.map(h => [h.classId, ids(h.missingAccess)])).toEqual([["cA", ["bagrut.reports.view"]], ["cB", [...ROLE_NEEDS.homeroom]]]);
    expect(ids(cohort.principals[0].missingAccess)).toEqual(["bagrut.reports.view"]);   // v1 of that preset has no reports: his page is one
    expect(ids(cohort.subjectTeachers[0].missingAccess)).toEqual(["bagrut.grades.view", "bagrut.grades.edit"]);
  });
  it("an access that cannot be trusted is «cannot be read», never «nothing is missing»; the list still opens", async () => {
    mode("enforce");
    p.mem.setJson(teacherAccountName(CARMEL), { ...p.mem.getJson(teacherAccountName(CARMEL)), accessRevisionId: "ar_" + "0".repeat(24) });
    expect((await listed()).cohort.coordinators[0].missingAccess).toBeNull();
  });
  it("a mode or an access that cannot be read never closes the owner's list, and is never «nothing is missing»", async () => {
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "odd" });
    let r = await listed();
    expect([r.mode, r.cohort.coordinators[0].missingAccess, r.cohort.homerooms[0].missingAccess]).toEqual([null, null, null]);
    for (const [doc, m] of [[ACCESS_CONTROL_DOC, null], ["platform/access/revisions/", "enforce"]]) {
      let broken = false;
      p = platform();
      p.deps.downloadJsonOrNull = async (container, name) => { if (broken && name.startsWith(doc)) throw Object.assign(new Error("down"), { statusCode: 500 }); return downloadJsonOrNull(container, name); };
      ({ cohortId } = await cohortWithCoordinator(p));
      mode("enforce"); give(CARMEL, "bagrut-layer-coordinator", 3);
      cjs("../src/lib/access/revisions.js").resetRevisionCache();
      broken = true;
      r = await listed();
      expect([doc, r.mode, r.cohort.coordinators[0].missingAccess]).toEqual([doc, m, null]);
    }
  });
  it("while permissions decide nothing (legacy) nothing is told; a deleted account is not «missing» anything", async () => {
    expect([(await listed()).mode, "missingAccess" in (await listed()).cohort.coordinators[0]]).toEqual(["legacy", false]);
    mode("enforce");
    const doc = p.mem.getJson(cohortDocName(cohortId));
    p.mem.setJson(cohortDocName(cohortId), { ...doc, coordinators: [{ ...doc.coordinators[0], accountId: "t_00000000000000ff" }] });
    expect("missingAccess" in (await listed()).cohort.coordinators[0]).toBe(false);
  });
});

describe("BGR61 the coordinator is told on his own screen", () => {
  it("with enforcement on: what his account lacks; the tool itself is still refused by its route", async () => {
    await own(p, "coordinator-build", { cohortId, on: true });
    give(CARMEL, "bagrut-homeroom-teacher", 4);
    expect(await mine()).toEqual({ steppedUp: true, build: true });   // legacy: nothing is refused, nothing is said
    mode("observe");
    expect(await mine()).toEqual({ steppedUp: true, build: true });
    mode("enforce");
    const layer = await mine();
    expect(ids(layer.missing).sort()).toEqual(["bagrut.grades.delete", "bagrut.history.revert", "bagrut.import.use", "bagrut.rules.manage"]);
    expect((await buildRoute(req({ token: p.token[CARMEL], query: { cohortId } }), p.deps)).status).toBe(403);
    give(CARMEL, "bagrut-layer-coordinator", 3);
    expect(await mine()).toEqual({ steppedUp: true, build: true });
    expect((await buildRoute(req({ token: p.token[CARMEL], query: { cohortId } }), p.deps)).status).toBe(200);
  });
  it("a homeroom teacher's first screen says nothing of it, and a failure to tell never closes the screen", async () => {
    mode("enforce");
    give(ALIA, "bagrut-homeroom-teacher", 1);
    const entry = (await scopeRoute(req({ token: p.token[ALIA] }), p.deps)).jsonBody.cohorts[0];
    expect([entry.layer, JSON.stringify(entry).includes("missing")]).toEqual([null, false]);
    expect(await ownMissing({ am: "managed", sub: CARMEL, accessRevisionId: "ar_" + "0".repeat(24) }, "coordinator", p.mem.container, p.deps)).toEqual([]);
  });
});

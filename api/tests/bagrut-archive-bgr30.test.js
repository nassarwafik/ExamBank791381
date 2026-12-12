// BGR30 — «بجروتي+»: an ARCHIVED layer (docs/enterprise-bagrut-bgr-plan.md §44). The owner archives a layer that graduated: it is read as
// before and changed by no teacher — every write of every route is refused (409 BAGRUT_COHORT_ARCHIVED) and not a byte is written —
// nothing is deleted, and it can be restored. A teacher outside the layer still gets the 404 (archiving discloses nothing). Real handlers,
// an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { ALIA, CARMEL, DANA, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: importer } = await import("../src/functions/bagrut-import.js");
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { handler: scopeRoute } = await import("../src/functions/bagrut-scope.js");
const { OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");

let p, cohortId, ruleSetId;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const post = (handler, who, action, body) => handler(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), p.deps);
const get = (handler, who, query) => handler(req({ token: p.token[who], query: { cohortId, ...query } }), p.deps);
const save = (who = ALIA) => post(records, who, "save", { ...HOMEROOM, students: [{ studentId: "s101", expectedRev: 0, ops: [{ kind: "grade.set", questionnaire: "history.ext1", status: "graded", exam: 70 }] }] });
const archive = () => own(p, "archive", { cohortId });

/** Every teacher write the module has, as its route would receive it. */
const WRITES = () => [
  ["records save", () => save()],
  ["records delete-grade", () => post(records, CARMEL, "delete-grade", { studentId: "s101", expectedRev: 1, questionnaire: "history.ext1", attemptId: "at_000000000000" })],
  ["history revert", () => post(history, CARMEL, "revert", { changeKey: "0000000000000-ch_0000000000000000" })],
  ["rules draft-create", () => post(rules, CARMEL, "draft-create", {})],
  ["rules draft-save", () => post(rules, CARMEL, "draft-save", { ruleSetId, expectedRev: 1, rules: {} })],
  ["rules publish", () => post(rules, CARMEL, "publish", { ruleSetId, expectedRev: 1 })],
  ["rules activate", () => post(rules, CARMEL, "activate", { ruleSetId, expectedRev: 1 })],
  ["rules sessions-save", () => post(rules, CARMEL, "sessions-save", { expectedRev: 1, sessions: [] })],
  ["import preview", () => post(importer, CARMEL, "preview", { grid: { sheets: [] }, sheetClasses: {} })],
  ["import apply", () => post(importer, CARMEL, "apply", { batchId: "ib_0000000000000000" })]
];

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  ruleSetId = await activateSeedRules(p, cohortId);
});

describe("BGR30 the owner archives and restores a layer", () => {
  it("archive is recorded once; repeating it changes nothing; restore is recorded too", async () => {
    const a = await archive();
    expect([a.status, a.jsonBody.status, a.jsonBody.changed]).toEqual([200, "archived", true]);
    expect((await archive()).jsonBody.changed).toBe(false);
    const listed = (await own(p, "", {})).jsonBody.cohorts.find(c => c.cohortId === cohortId);
    expect([listed.status, typeof listed.archivedAt]).toEqual(["archived", "string"]);
    const u = await own(p, "unarchive", { cohortId });
    expect([u.status, u.jsonBody.status]).toEqual([200, "active"]);
    const actions = p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).filter(x => /archived/.test(x));
    expect(actions.sort()).toEqual(["owner.bagrut.cohort-archived", "owner.bagrut.cohort-unarchived"]);
  });

  it("an archived layer takes no new homeroom and no new coordinator; removing one stays possible", async () => {
    await archive();
    expect((await own(p, "add-coordinator", { cohortId, accountId: DANA })).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");
    expect((await own(p, "add-homeroom", { cohortId, classId: "cZ" })).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");
    expect((await own(p, "remove-homeroom", { cohortId, classId: "cB" })).status).toBe(200);
  });
});

describe("BGR30 an archived layer is read, never written", () => {
  it("EVERY teacher write is refused with 409 and not a byte is written", async () => {
    expect((await save()).jsonBody.results[0].ok).toBe(true);          // writable before
    await archive();
    const before = snapshot(p.mem);
    for (const [what, write] of WRITES()) {
      const r = await write();
      expect([what, r.status, r.jsonBody.code]).toEqual([what, 409, "BAGRUT_COHORT_ARCHIVED"]);
    }
    expect(snapshot(p.mem)).toBe(before);
  });

  it("everything is still read: the class, the layer, the change log, the rules, the report, an activation preview; the entry says archived", async () => {
    await save();
    await archive();
    expect((await get(records, ALIA, HOMEROOM)).status).toBe(200);
    expect((await get(records, CARMEL, { scope: "layer" })).status).toBe(200);
    expect((await get(history, CARMEL, { scope: "layer" })).jsonBody.changes.length).toBe(1);
    expect((await get(rules, CARMEL, { scope: "layer" })).status).toBe(200);
    expect((await get(reports, CARMEL, { scope: "layer" })).status).toBe(200);
    expect((await post(rules, CARMEL, "impact", { ruleSetId })).status).toBe(200);           // a preview writes nothing
    const entry = (await scopeRoute(req({ token: p.token[ALIA] }), p.deps)).jsonBody.cohorts.find(c => c.cohortId === cohortId);
    expect(entry.archived).toBe(true);
  });

  it("restored, the layer is written again", async () => {
    await archive();
    expect((await save()).status).toBe(409);
    await own(p, "unarchive", { cohortId });
    expect((await save()).jsonBody.results[0].ok).toBe(true);
  });

  it("archiving discloses nothing: a teacher outside the layer still gets the 404", async () => {
    await archive();
    const r = await post(records, DANA, "save", { scope: "layer", students: [] });
    expect([r.status, r.jsonBody.code]).toEqual([404, "BAGRUT_NOT_FOUND"]);
    const s = await post(records, DANA, "save", { ...HOMEROOM, students: [] });
    expect([s.status, s.jsonBody.code]).toEqual([404, "BAGRUT_NOT_FOUND"]);
  });

  it("a cohort whose status the code does not know is no cohort at all (fail closed): read and write are the 404", async () => {
    p.mem.setJson("platform/bagrut/cohorts/" + cohortId + ".json", { ...p.mem.getJson("platform/bagrut/cohorts/" + cohortId + ".json"), status: "frozen" });
    expect((await get(records, ALIA, HOMEROOM)).status).toBe(404);
    expect((await save()).status).toBe(404);
  });
});

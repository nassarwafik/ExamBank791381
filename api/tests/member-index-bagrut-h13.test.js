// Phase H1-3 Review Fix 1 (independent review L3) — the layer coordinator's homeroom create (functions/bagrut-build.js) with index
// maintenance ON, through the REAL handler: the new class is in its teacher's entry of the per-teacher class index after the write, and
// a class the handler creates and then takes back (the layer filled up meanwhile) leaves no entry behind. Checked against the full scan
// (verifyMemberIndex). With maintenance OFF the same request writes no member-index document. Synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { BASIL, CARMEL, platform, req, own, cohortWithCoordinator } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: build } = await import("../src/functions/bagrut-build.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const MI = cjs("../src/lib/member-index.js");

const KEY = "h13-bagrut-key-0001";
const ON = { memberIndex: { enabled: true } }, OFF = { memberIndex: { enabled: false } };
let p, cohortId;
const newClass = (deps, extra = {}) => build(req({ method: "POST", action: "create-class", body: { cohortId, accountId: BASIL, name: "يب 09 تجريبي", grade: "12", schoolYear: "2026", requestKey: KEY, ...extra }, token: p.token[CARMEL] }), { ...p.deps, ...deps });
const teacherEntry = id => p.mem.getJson(MI.teacherEntryName(id));

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  expect((await own(p, "coordinator-build", { cohortId, on: true })).status).toBe(200);
});

describe("H1-3 — bagrut-build's homeroom create keeps the per-teacher class index (maintenance ON)", () => {
  it("the new homeroom is listed under its teacher at once, and the index stays equivalent to the full scan", async () => {
    await MI.repairMemberIndex(p.mem.container, { apply: true, deps: ON });
    expect(teacherEntry(BASIL).classIds).toEqual(["cB"]);
    const r = await newClass(ON);
    expect(r.status).toBe(201);
    const classId = r.jsonBody.classId;
    expect(p.mem.getJson("platform/classes/" + classId + ".json")).toMatchObject({ ownerId: BASIL });
    expect(teacherEntry(BASIL).classIds).toEqual(["cB", classId].sort());
    expect(teacherEntry(BASIL).pending).toEqual([]);                     // the writer's token is cleared
    const v = await MI.verifyMemberIndex(p.mem.container);
    expect(v.ok).toBe(true);
    expect(v.index.counts.falseNegatives).toBe(0);
    expect(v.index.exact).toBe(true);
    // repeated with the same request key: the same class, nothing added twice
    expect((await newClass(ON)).status).toBe(200);
    expect(teacherEntry(BASIL).classIds).toEqual(["cB", classId].sort());
  });

  it("a class created and then taken back (the layer filled up meanwhile) leaves its teacher's entry as it was", async () => {
    await MI.repairMemberIndex(p.mem.container, { apply: true, deps: ON });
    // the layer fills up after the request's own check and before the class joins it: the handler creates the class, is refused
    // when it adds it to the layer, and takes back what it created (bagrut-build's maintained deleteClass)
    let filled = false;
    const recordOwnerAuditEvent = async () => {
      if (filled) return;
      filled = true;
      p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), homerooms: Array.from({ length: 40 }, (_, i) => ({ classId: "full" + i })) });
    };
    const r = await newClass({ ...ON, recordOwnerAuditEvent });
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_TOO_MANY_HOMEROOMS"]);
    expect(filled).toBe(true);
    expect(p.mem.names("platform/classes/").length).toBe(2);               // the class this request created is gone again
    expect(teacherEntry(BASIL).classIds).toEqual(["cB"]);                  // and so is its id in its teacher's entry
    expect(teacherEntry(BASIL).pending).toEqual([]);
    expect((await MI.verifyMemberIndex(p.mem.container)).ok).toBe(true);
  });

  it("OFF (the default): the same create writes no member-index document", async () => {
    const r = await newClass(OFF);
    expect(r.status).toBe(201);
    expect(p.mem.names(MI.MEMBER_INDEX_PREFIX)).toEqual([]);
  });
});

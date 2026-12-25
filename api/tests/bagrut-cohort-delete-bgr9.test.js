// BGR9 — «بجروتي+»: the OWNER deletes an EMPTY layer (docs/enterprise-bagrut-bgr-plan.md §23; owner-bagrut «delete-cohort»).
// Real handlers, an in-memory container, TEST data only (synthetic names).
//   · refused while a homeroom class or a coordinator remains, with a name that is not the layer's, without a recent step-up, or when
//     the owner audit cannot be written — and then NOTHING changes
//   · deleted: the cohort, its student records, rule sets, settings, import batches and any homeroom pointer naming it — and nothing else
//   · KEPT: the layer's change log and «void» marks (audit, D17), the owner audit, the classes, the students and the teacher accounts
//   · a deletion that stops half-way hides the layer from every reader, is listed to the owner as unfinished, and the same request
//     finishes it; a layer still in use is never erased
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, OWNER_ID, T0, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: scope } = await import("../src/functions/bagrut-scope.js");
const { ownerSessionName } = cjs("../src/lib/identity/owner-store.js");
const { recordName, voidName } = cjs("../src/lib/bagrut/records.js");
const { cohortDocName, homeroomPointerName } = cjs("../src/lib/bagrut/cohorts.js");
const { dataPrefix, settingsName } = cjs("../src/lib/bagrut/rulesets.js");
const { batchName } = cjs("../src/lib/bagrut/import.js");
const { markDeleting, eraseCohort } = cjs("../src/lib/bagrut/cohort-delete.js");

const LABEL = "طبقة خريجي 2027 (تجريبية)";
const OWNER_AUDIT = "platform/owner-audit/";
const KEPT = ["platform/users/", "platform/classes/", "platform/accounts/"];

let p, cohortId, hooks;
beforeEach(async () => {
  hooks = {};
  p = platform(hooks);
  ({ cohortId } = await cohortWithCoordinator(p));
});

const del = (body, deps = p.deps) => own({ ...p, deps }, "delete-cohort", { cohortId, confirmLabel: LABEL, ...body });
const emptyIt = async () => {
  for (const classId of ["cA", "cB"]) expect((await own(p, "remove-homeroom", { cohortId, classId })).status).toBe(200);
  expect((await own(p, "remove-coordinator", { cohortId, accountId: CARMEL })).status).toBe(200);
};
const ownerEvents = () => p.mem.names(OWNER_AUDIT).map(n => p.mem.getJson(n)).filter(e => e && e.targetId === cohortId).map(e => e.action);
/** A layer that was used: rules, two students graded (records + change log), an import batch, a «void» mark. */
async function usedLayer() {
  await activateSeedRules(p, cohortId);
  for (const [studentId, who, sc] of [["s101", ALIA, { scope: "homeroom", classId: "cA" }], ["s201", CARMEL, { scope: "layer" }]]) {
    const r = await records(req({ method: "POST", action: "save", body: { cohortId, ...sc, students: [{ studentId, expectedRev: 0, ops: [{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 87 }] }] }, token: p.token[who] }), p.deps);
    expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
  }
  p.mem.setJson(batchName(cohortId, "ib_00000000000000e1"), { schemaVersion: 1, batchId: "ib_00000000000000e1", cohortId, status: "previewed" });
  p.mem.setJson(voidName(cohortId, "ch_00000000000000f1"), { schemaVersion: 1, changeId: "ch_00000000000000f1", reason: "lost-race" });
}

describe("BGR9 — the owner deletes only an EMPTY layer, named again, with a recent step-up", () => {
  it("refused while a homeroom or a coordinator remains, with another name, without a step-up or an audit — nothing changes", async () => {
    await usedLayer();
    const before = snapshot(p.mem);
    expect([(await del({})).status, (await del({})).jsonBody.code]).toEqual([409, "BAGRUT_COHORT_NOT_EMPTY"]);
    for (const classId of ["cA", "cB"]) await own(p, "remove-homeroom", { cohortId, classId });
    expect((await del({})).jsonBody.code).toBe("BAGRUT_COHORT_NOT_EMPTY");                       // the coordinator remains
    await own(p, "add-homeroom", { cohortId, classId: "cA" });
    await own(p, "remove-coordinator", { cohortId, accountId: CARMEL });
    expect((await del({})).jsonBody.code).toBe("BAGRUT_COHORT_NOT_EMPTY");                       // a homeroom remains
    await own(p, "remove-homeroom", { cohortId, classId: "cA" });
    const empty = snapshot(p.mem);
    for (const confirmLabel of [undefined, "", "طبقة أخرى", LABEL + " 2", cohortId]) expect([confirmLabel, (await del({ confirmLabel })).jsonBody.code]).toEqual([confirmLabel, "BAGRUT_CONFIRM_MISMATCH"]);
    expect([(await del({ cohortId: "bc_x" })).status, (await del({ cohortId: "bc_00000000000000ff" })).status]).toEqual([400, 404]);
    const audited = await del({}, { ...p.deps, recordOwnerAuditEvent: async () => { throw new Error("audit down"); } });
    expect([audited.status, audited.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    const sid = "c".repeat(32);
    p.mem.setJson(ownerSessionName(sid), { ...p.mem.getJson(ownerSessionName(sid)), stepUpAtMs: T0 - 11 * 60 * 1000 });
    const stale = snapshot(p.mem);
    expect([(await del({})).status, (await del({})).jsonBody.code]).toEqual([403, "STEP_UP_REQUIRED"]);
    expect(snapshot(p.mem)).toBe(stale);
    expect(empty === before).toBe(false);                                                              // the removals themselves did change it
    expect(p.mem.getJson(cohortDocName(cohortId)).status).toBe("active");
    expect(ownerEvents().filter(a => a.startsWith("owner.bagrut.cohort-deleted"))).toEqual([]);
  });

  it("deletes the layer's working documents and nothing else; the change log, the owner audit, classes, students and accounts stay", async () => {
    await usedLayer();
    await emptyIt();
    p.mem.setJson(homeroomPointerName("cZ"), { schemaVersion: 1, classId: "cZ", cohortId });               // a pointer left behind
    p.mem.setJson(homeroomPointerName("cY"), { schemaVersion: 1, classId: "cY", cohortId: "bc_00000000000000aa" });
    const changes = p.mem.names(dataPrefix(cohortId) + "changes/");
    expect(changes.length).toBe(2);
    const keptBefore = KEPT.map(k => [k, JSON.stringify(p.mem.names(k).map(n => [n, p.mem.getJson(n)]))]);
    const namesBefore = new Set(p.mem.names(""));
    const r = await del({ confirmLabel: "  " + LABEL + " " });                                           // the name, as typed
    expect([r.status, r.jsonBody.erased]).toEqual([200, { students: 2, ruleSets: 1, imports: 1, snapshots: 0, reviews: 0, materials: 0, settings: 1, pointers: 1 }]);
    const gone = [...namesBefore].filter(n => !p.mem.has(n)).sort();
    const allowed = n => n === cohortDocName(cohortId) || n === settingsName(cohortId) || n === homeroomPointerName("cZ")
      || ["students/", "rulesets/", "imports/"].some(f => n.startsWith(dataPrefix(cohortId) + f));
    expect(gone.filter(n => !allowed(n))).toEqual([]);
    expect(gone).toEqual(expect.arrayContaining([cohortDocName(cohortId), settingsName(cohortId), recordName(cohortId, "s101"), recordName(cohortId, "s201"), batchName(cohortId, "ib_00000000000000e1")]));
    expect(p.mem.names(dataPrefix(cohortId)).sort()).toEqual([...changes, voidName(cohortId, "ch_00000000000000f1")].sort());   // the change log stays
    expect(p.mem.has(homeroomPointerName("cY"))).toBe(true);
    expect(KEPT.map(k => [k, JSON.stringify(p.mem.names(k).map(n => [n, p.mem.getJson(n)]))])).toEqual(keptBefore);
    expect(ownerEvents()).toContain("owner.bagrut.cohort-deleted");
    const event = p.mem.names(OWNER_AUDIT).map(n => p.mem.getJson(n)).find(e => e.action === "owner.bagrut.cohort-deleted");
    expect([event.actor, event.targetLabel, event.details]).toEqual(["owner:" + OWNER_ID, LABEL, { graduationYear: 2027, resumed: false }]);
    const list = await own(p, "", {});
    expect([list.jsonBody.cohorts.map(c => c.cohortId), list.jsonBody.unfinished]).toEqual([[], []]);
    expect((await del({})).status).toBe(404);                                                            // already gone
    expect((await own(p, "rename", { cohortId, label: "x" })).status).toBe(404);
  });

  it("the classes can join another layer afterwards: no pointer keeps them", async () => {
    await emptyIt();
    expect((await del({})).status).toBe(200);
    const next = (await own(p, "create", { label: "طبقة تجريبية أخرى", graduationYear: 2028 })).jsonBody.cohort.cohortId;
    expect((await own(p, "add-homeroom", { cohortId: next, classId: "cA" })).status).toBe(200);
  });
});

describe("BGR9 — a deletion that stops half-way", () => {
  it("hides the layer from every reader, is listed as unfinished, and the same request finishes it", async () => {
    await usedLayer();
    await emptyIt();
    const original = p.mem.container.getBlobClient.bind(p.mem.container);
    let deletes = 0, failing = true;
    p.mem.container.getBlobClient = name => {
      const client = original(name);
      return { ...client, deleteIfExists: async o => { if (failing && ++deletes === 2) throw new Error("storage down"); return client.deleteIfExists(o); } };
    };
    const first = await del({});
    expect([first.status, first.jsonBody.code]).toEqual([503, "OWNER_BAGRUT_UNAVAILABLE"]);
    failing = false;
    expect(p.mem.getJson(cohortDocName(cohortId)).status).toBe("deleting");
    const list = await own(p, "", {});
    expect([list.jsonBody.cohorts, list.jsonBody.unfinished]).toEqual([[], [{ cohortId, label: LABEL, graduationYear: 2027 }]]);
    for (const action of ["rename", "add-homeroom", "add-coordinator"]) expect([action, (await own(p, action, { cohortId, label: "x", classId: "cA", accountId: CARMEL })).status]).toEqual([action, 404]);
    expect((await own(p, "", {})).jsonBody.cohorts).toEqual([]);
    const coordinator = await scope(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps);
    expect(coordinator.status).toBe(404);
    expect((await del({ confirmLabel: "خطأ" })).jsonBody.code).toBe("BAGRUT_CONFIRM_MISMATCH");     // finishing asks for the name too
    const done = await del({});
    expect([done.status, done.jsonBody.erased.students + done.jsonBody.erased.ruleSets + done.jsonBody.erased.imports]).toEqual([200, 3]);
    expect([p.mem.has(cohortDocName(cohortId)), p.mem.names(dataPrefix(cohortId) + "changes/").length]).toEqual([false, 2]);
    expect((await own(p, "", {})).jsonBody.unfinished).toEqual([]);
    const ev = p.mem.names(OWNER_AUDIT).map(n => p.mem.getJson(n)).filter(e => e.targetId === cohortId && e.action.startsWith("owner.bagrut.cohort-deleted")).map(e => [e.action, e.details && e.details.resumed]);
    expect(ev).toEqual(expect.arrayContaining([["owner.bagrut.cohort-deleted", false], ["owner.bagrut.cohort-deleted.not-applied", undefined], ["owner.bagrut.cohort-deleted", true]]));
  });

  it("a layer still in use is never erased, and is not marked while a homeroom or a coordinator is listed", async () => {
    await usedLayer();
    const before = snapshot(p.mem);
    await expect(eraseCohort(p.mem.container, cohortId)).rejects.toMatchObject({ code: "COHORT_NOT_MARKED" });
    await expect(markDeleting(p.mem.container, cohortId, { iso: "2026-12-02T09:00:00.000Z", actor: "owner:x" })).rejects.toMatchObject({ code: "BAGRUT_COHORT_NOT_EMPTY" });
    expect(snapshot(p.mem)).toBe(before);
    await expect(eraseCohort(p.mem.container, "bc_00000000000000ff")).rejects.toMatchObject({ code: "COHORT_NOT_FOUND" });
    await expect(markDeleting(p.mem.container, "bc_00000000000000ff", { iso: "x", actor: "y" })).rejects.toMatchObject({ code: "COHORT_NOT_FOUND" });
  });

  it("a homeroom added between the owner's check and the mark refuses the deletion, and nothing is erased", async () => {
    await usedLayer();
    await emptyIt();
    let raced = false;
    hooks.beforeConditionalUpload = (name, api) => {
      if (raced || name !== cohortDocName(cohortId)) return;
      raced = true;                                                                  // the owner adds a homeroom in another tab
      const c = api.getJson(name);
      api.setJson(name, { ...c, homerooms: [{ classId: "cB", addedAt: "2026-12-02T09:00:00.000Z", addedBy: "owner:" + OWNER_ID }] });
    };
    const before = JSON.stringify(p.mem.names(dataPrefix(cohortId)).sort());
    const r = await del({});
    expect([raced, r.status, r.jsonBody.code]).toEqual([true, 409, "BAGRUT_COHORT_NOT_EMPTY"]);
    expect(p.mem.getJson(cohortDocName(cohortId)).status).toBe("active");
    expect(JSON.stringify(p.mem.names(dataPrefix(cohortId)).sort())).toBe(before);
  });
});

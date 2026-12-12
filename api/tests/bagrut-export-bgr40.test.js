// BGR40 — «بجروتي+»: the OWNER downloads a copy of a layer before deleting it (docs/enterprise-bagrut-bgr-plan.md §54; owner-bagrut
// «GET export»). Real handlers, an in-memory container, TEST data only (synthetic names).
//   · the copy: the layer, its settings, rule sets and snapshots, and each student's record with his display name — never an identity
//     number, a sign-in code, a password, the staff note, the interventions or an import batch
//   · served only with a recent step-up and only once the owner audit holds «cohort-exported»; refused otherwise, and nothing is served
//   · read only: no document but the owner audit changes; an active, an archived and an EMPTY layer can be exported, a deleted one not
//   · a record this code cannot read is listed under `unreadable`, never silently dropped
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, OWNER_ID, T0, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: ownerBagrut } = await import("../src/functions/owner-bagrut.js");
const { ownerSessionName } = cjs("../src/lib/identity/owner-store.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { batchName } = cjs("../src/lib/bagrut/import.js");
const { EXPORT_SCHEMA } = cjs("../src/lib/bagrut/export.js");

const LABEL = "طبقة خريجي 2027 (تجريبية)";
const OWNER_AUDIT = "platform/owner-audit/";
const NOTE = "ملاحظة-طاقم-تجريبية-سرية";

let p, cohortId;
beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
});

const exportOf = (id = cohortId, { deps = p.deps, owner = p.owner, method = "GET" } = {}) =>
  ownerBagrut(req({ method, action: "export", owner, query: { cohortId: id }, body: { cohortId: id } }), deps);
const ownerEvents = () => p.mem.names(OWNER_AUDIT).map(n => p.mem.getJson(n)).filter(e => e && e.targetId === cohortId);
const exported = () => ownerEvents().filter(e => e.action.startsWith("owner.bagrut.cohort-exported"));
const save = async (who, sc, studentId, expectedRev, ops) => {
  const r = await records(req({ method: "POST", action: "save", body: { cohortId, ...sc, students: [{ studentId, expectedRev, ops }] }, token: p.token[who] }), p.deps);
  expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
};
/** A layer that was used: rules, two students graded, a staff note, an intervention, an import batch. */
async function usedLayer() {
  await activateSeedRules(p, cohortId);
  await save(ALIA, { scope: "homeroom", classId: "cA" }, "s101", 0, [{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 87 }]);
  await save(ALIA, { scope: "homeroom", classId: "cA" }, "s101", 1, [{ kind: "note.set", staffNote: NOTE }, { kind: "intervention.add", type: "meeting", date: "2026-12-01", followUp: "2026-12-08" }]);
  await save(CARMEL, { scope: "layer" }, "s201", 0, [{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 64 }]);
  p.mem.setJson(batchName(cohortId, "ib_00000000000000e1"), { schemaVersion: 1, batchId: "ib_00000000000000e1", cohortId, status: "previewed", rows: [{ identityNumber: "000000999" }] });
}

describe("BGR40 — the owner's copy of a layer", () => {
  it("holds the layer, its rules and each student's record with his name — and nothing that identifies or annotates him", async () => {
    await usedLayer();
    const r = await exportOf();
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toMatch(/no-store/);
    const x = r.jsonBody.export;
    expect([x.schema, x.exportedAt, x.cohort]).toEqual([EXPORT_SCHEMA, new Date(T0).toISOString(), { cohortId, label: LABEL, graduationYear: 2027, schoolId: null, status: "active", archivedAt: null }]);
    expect(x.students.map(s => [s.studentId, s.displayName, s.rev, s.grades["ict.ext"].map(a => a.exam)])).toEqual([["s101", "طالب تجريبي 101", 2, [87]], ["s201", "طالب تجريبي 201", 1, [64]]]);
    expect(Object.keys(x.students[0]).sort()).toEqual(["displayName", "estimate", "grades", "plan", "rev", "studentId", "updatedAt"]);
    expect([x.ruleSets.length >= 1, x.settings.ruleSetId === x.ruleSets[0].ruleSetId, x.ruleSets.every(rs => /^rs_[a-f0-9]{16}$/.test(rs.ruleSetId) && rs.state === "published"), x.unreadable]).toEqual([true, true, true, []]);
    const text = JSON.stringify(r.jsonBody);
    for (const secret of ["000000101", "000000201", "000000999", "HASH-CANARY", NOTE, "staffNote", "interventions", "meeting", "ib_00000000000000e1", "changeKeys"]) expect([secret, text.includes(secret)]).toEqual([secret, false]);
  });

  it("is recorded in the owner audit BEFORE it is served, and changes no other document", async () => {
    await usedLayer();
    const before = snapshot(p.mem, [OWNER_AUDIT]);
    let servedAfter = null;
    const write = async (container, event) => { if (event.action === "owner.bagrut.cohort-exported") servedAfter = snapshot(p.mem, [OWNER_AUDIT]); p.mem.setJson(OWNER_AUDIT + event.opId + "-" + event.action + ".json", { ...event }); };
    const r = await exportOf(cohortId, { deps: { ...p.deps, recordOwnerAuditEvent: write } });
    expect(r.status).toBe(200);
    expect(servedAfter).toBe(before);
    expect(snapshot(p.mem, [OWNER_AUDIT])).toBe(before);
    const events = ownerEvents().filter(e => e.action.startsWith("owner.bagrut.cohort-exported"));
    expect(events.map(e => [e.action, e.actor, e.targetLabel, e.details])).toEqual([["owner.bagrut.cohort-exported", "owner:" + OWNER_ID, LABEL, { students: 2, ruleSets: r.jsonBody.export.ruleSets.length, unreadable: 0 }]]);
  });

  it("refused without a recent step-up, when the audit is down, for another id, a teacher's token or a POST — and nothing is served", async () => {
    await usedLayer();
    const down = await exportOf(cohortId, { deps: { ...p.deps, recordOwnerAuditEvent: async () => { throw new Error("audit down"); } } });
    expect([down.status, down.jsonBody.code, down.jsonBody.export]).toEqual([503, "AUDIT_UNAVAILABLE", undefined]);
    expect([(await exportOf("bc_x")).status, (await exportOf("bc_00000000000000ff")).status]).toEqual([400, 404]);
    const teacher = await ownerBagrut(req({ action: "export", token: p.token[CARMEL], query: { cohortId } }), p.deps);
    expect([teacher.status, teacher.jsonBody.export]).toEqual([401, undefined]);
    const post = await exportOf(cohortId, { method: "POST" });
    expect([post.status, post.jsonBody.export]).toEqual([404, undefined]);
    const sid = "c".repeat(32);
    p.mem.setJson(ownerSessionName(sid), { ...p.mem.getJson(ownerSessionName(sid)), stepUpAtMs: T0 - 11 * 60 * 1000 });
    const stale = await exportOf();
    expect([stale.status, stale.jsonBody.code, stale.jsonBody.export]).toEqual([403, "STEP_UP_REQUIRED", undefined]);
    expect(exported()).toEqual([]);                                                                       // nothing served, nothing recorded
  });

  it("an archived and an EMPTY layer are exported whole; a deleted one is not; an unreadable record is listed, never dropped", async () => {
    await usedLayer();
    expect((await own(p, "archive", { cohortId })).status).toBe(200);
    const archived = (await exportOf()).jsonBody.export;
    expect([archived.cohort.status, typeof archived.cohort.archivedAt, archived.students.length]).toEqual(["archived", "string", 2]);
    for (const classId of ["cA", "cB"]) expect((await own(p, "remove-homeroom", { cohortId, classId })).status).toBe(200);
    expect((await own(p, "remove-coordinator", { cohortId, accountId: CARMEL })).status).toBe(200);
    // a whole, well-formed record — of ANOTHER layer: never taken as this layer's
    p.mem.setJson(recordName(cohortId, "s102"), { ...p.mem.getJson(recordName(cohortId, "s101")), studentId: "s102", cohortId: "bc_00000000000000ff" });
    const empty = (await exportOf()).jsonBody.export;
    expect([empty.students.map(s => s.studentId), empty.unreadable]).toEqual([["s101", "s201"], ["students/s102"]]);
    expect(exported().at(-1).details).toEqual({ students: 2, ruleSets: empty.ruleSets.length, unreadable: 1 });
    expect((await own(p, "delete-cohort", { cohortId, confirmLabel: LABEL })).status).toBe(200);
    expect((await exportOf()).status).toBe(404);
  });
});

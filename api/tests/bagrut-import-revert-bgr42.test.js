// BGR42 — «بجروتي+»: reverting a whole import batch (docs/enterprise-bagrut-bgr-plan.md §56). Real handlers, an in-memory container,
// synthetic data only (the BGR4 workbook).
//   · every value the batch wrote that is still the student's is put back as it was before — a NEW change («revert:import:<batchId>»);
//     the change log keeps everything (nothing is deleted)
//   · a value changed since (by hand) is KEPT and counted, never overwritten
//   · sliced and resumable like the application; asked again, it changes nothing; a reverted batch never applies again
//   · refused for a batch not applied, without a fresh second factor, when the audit is down — and nothing changes
//   · on a two-person layer: a request, approved by ANOTHER coordinator; withdrawn or declined
//   · a batch applied before BGR42 (no change keys in its ledger) is reverted the same
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, req, own, mfa, snapshot } from "./fixtures/bagrut-platform.js";
import { importSchool, grid, SHEETS } from "./fixtures/bagrut-import-school.js";

const cjs = createRequire(import.meta.url);
const { handler: imports } = await import("../src/functions/bagrut-import.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { totpAt } = await import("../src/lib/identity/totp.js");
const { BAGRUT_CHANGES, recordName } = cjs("../src/lib/bagrut/records.js");
const { batchName } = cjs("../src/lib/bagrut/import.js");
const { SENSITIVE_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");

const IGNORE = ["platform/audit", "platform/identity", "platform/teacher-sessions", "platform/owner-audit"];
let p, cohortId, secrets;
const call = (who, action, body = null, query = null, deps = {}) => imports(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] }), { ...p.deps, ...deps });
const stepUp = async who => expect((await mfa(p, who, "stepup", { code: totpAt(secrets[who], p.clock.t) })).status).toBe(200);
const batchOf = id => p.mem.getJson(batchName(cohortId, id));
const changeDocs = () => p.mem.names(BAGRUT_CHANGES(cohortId)).map(n => p.mem.getJson(n));
const events = re => p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => re.test(e.action));
const record = id => p.mem.getJson(recordName(cohortId, id));
const revert = (id, who = CARMEL, deps = {}) => call(who, "revert", { cohortId, batchId: id }, null, deps);
/** Every answer of the browser's loop (ask again while students remain and the last slice made progress). */
async function revertAll(id, who = CARMEL, deps = {}) {
  const answers = [await revert(id, who, deps)];
  for (let i = 0; i < 50; i++) {
    const last = answers[answers.length - 1].jsonBody;
    if (last.status === "reverted" || !(last.remaining > 0) || !(last.progressed > 0)) break;
    answers.push(await revert(id, who, deps));
  }
  return answers;
}
/** Preview and apply the workbook (the line of another class accepted). → the batch id */
async function imported() {
  const pre = await call(CARMEL, "preview", { cohortId, grid, sheetClasses: SHEETS });
  const moved = pre.jsonBody.report.rows.find(r => r.state === "otherClass").key;
  let r = { status: "" };
  for (let i = 0; i < 5 && r.status !== "applied"; i++) r = (await call(CARMEL, "apply", { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest, acceptOtherClass: [moved] })).jsonBody;
  expect(r.status).toBe("applied");
  return pre.jsonBody.batchId;
}
/** Each changed student's grades and estimate, as values (no stamps). */
const values = id => {
  const out = {};
  for (const userId of Object.keys(batchOf(id).applied).sort()) {
    const r = record(userId);
    out[userId] = { estimate: r.estimate ?? null, grades: Object.fromEntries(Object.entries(r.grades).map(([q, list]) => [q, list.map(a => [a.attemptId, a.status, a.exam ?? null])]).filter(([, list]) => list.length)) };
  }
  return out;
};

beforeEach(async () => { ({ p, cohortId, secrets } = await importSchool()); });

describe("BGR42 reverting an applied batch", () => {
  it("puts back every value it wrote — new changes, nothing deleted; asked again it changes nothing; the batch never applies again", async () => {
    const id = await imported();
    const importChanges = changeDocs().filter(d => d.source === "import:" + id);
    expect(importChanges.length).toBeGreaterThan(30);
    // the ledger names each student's changes: the revert reads exactly those (a batch applied before BGR42 has none — below)
    for (const [userId, e] of Object.entries(batchOf(id).applied)) if (e.changed) {
      expect([userId, e.keys.length]).toEqual([userId, e.changed]);
      for (const k of e.keys) expect(p.mem.getJson(BAGRUT_CHANGES(cohortId) + k + ".json")).toMatchObject({ key: k, studentId: userId, source: "import:" + id });
    }
    expect(Object.values(batchOf(id).applied).reduce((n, e) => n + (e.keys ? e.keys.length : 0), 0)).toBe(importChanges.length);
    const answers = await revertAll(id);
    const last = answers[answers.length - 1];
    expect([last.status, last.jsonBody.status, last.jsonBody.counts.reverted, last.jsonBody.counts.kept, last.jsonBody.counts.already]).toEqual([200, "reverted", importChanges.length, 0, 0]);
    // nothing of a student existed before the import: every changed student is back to no value at all
    for (const [userId, v] of Object.entries(values(id))) expect([userId, v]).toEqual([userId, { estimate: null, grades: {} }]);
    const reverts = changeDocs().filter(d => d.source === "revert:import:" + id);
    expect(reverts.length).toBe(importChanges.length);
    expect(changeDocs().filter(d => d.source === "import:" + id).length).toBe(importChanges.length);   // the import's changes stay
    expect(events(/^bagrut\.import\.revert/).map(e => [e.action, e.actor, e.details.batchId])).toEqual([["bagrut.import.revert", CARMEL, id]]);
    const done = snapshot(p.mem, IGNORE);
    const again = await revert(id);
    expect([again.status, again.jsonBody.status, again.jsonBody.counts.reverted, snapshot(p.mem, IGNORE) === done]).toEqual([200, "reverted", importChanges.length, true]);
    const b = batchOf(id);
    const re = await call(CARMEL, "apply", { cohortId, batchId: id, reportDigest: b.reportDigest });
    expect([re.status, re.jsonBody.code]).toEqual([409, "BAGRUT_IMPORT_REVERTED"]);
    const fresh = await call(CARMEL, "preview", { cohortId, grid, sheetClasses: SHEETS });
    expect(fresh.jsonBody.alreadyApplied).toEqual([]);                                               // a reverted batch is not «applied before»
    expect((await call(CARMEL, "", null, { cohortId })).jsonBody.batches.find(x => x.batchId === id).revert).toMatchObject({ status: "reverted", reverted: importChanges.length, kept: 0 });
  });

  it("a value changed by hand since the import is KEPT; the others are put back", async () => {
    const id = await imported();
    const userId = Object.keys(batchOf(id).applied).sort().find(u => Object.values(record(u).grades).some(list => list.some(a => a.attemptId === "wb")));
    const [questionnaire] = Object.entries(record(userId).grades).find(([, list]) => list.some(a => a.attemptId === "wb"));
    const save = await records(req({ method: "POST", action: "save", body: { cohortId, scope: "layer", students: [{ studentId: userId, expectedRev: record(userId).rev, ops: [{ kind: "grade.set", questionnaire, attemptId: "wb", status: "graded", exam: 41 }] }] }, token: p.token[CARMEL] }), p.deps);
    expect(save.jsonBody.results[0].ok).toBe(true);
    const last = (await revertAll(id)).at(-1).jsonBody;
    expect([last.status, last.counts.kept]).toEqual(["reverted", 1]);
    expect(record(userId).grades[questionnaire].find(a => a.attemptId === "wb").exam).toBe(41);    // never overwritten
    expect(batchOf(id).revert.students[userId].kept).toBe(1);
  });

  it("a student who left the layer since is not touched: counted, the values stay", async () => {
    const id = await imported();
    const userId = Object.keys(batchOf(id).applied).sort().find(u => batchOf(id).applied[u].changed > 0);
    const before = JSON.stringify(record(userId));
    p.mem.setJson("platform/users/" + userId + ".json", { ...p.mem.getJson("platform/users/" + userId + ".json"), classId: "cOut" });
    const last = (await revertAll(id)).at(-1).jsonBody;
    expect([last.status, last.counts.gone]).toEqual(["reverted", 1]);
    expect(JSON.stringify(record(userId))).toBe(before);
    expect(batchOf(id).revert.students[userId]).toMatchObject({ gone: true, reverted: 0 });
    expect(changeDocs().filter(d => d.source === "revert:import:" + id && d.studentId === userId)).toEqual([]);
  });

  it("one bounded slice per request; the slices together write what one revert writes", async () => {
    const id = await imported();
    const first = await revert(id, CARMEL, { importSlice: { maxStudents: 7 } });
    expect([first.jsonBody.status, first.jsonBody.progressed, first.jsonBody.remaining > 0]).toEqual(["reverting", 7, true]);
    const rest = await revertAll(id, CARMEL, { importSlice: { maxStudents: 7 } });
    expect(rest.at(-1).jsonBody.status).toBe("reverted");
    for (const v of Object.values(values(id))) expect(v).toEqual({ estimate: null, grades: {} });
    expect(events(/^bagrut\.import\.revert$/).length).toBe(1);                                     // recorded once, when it started
  });

  it("refused for a batch not applied, without a fresh second factor, for a homeroom teacher, when the audit is down — nothing changes", async () => {
    const pre = await call(CARMEL, "preview", { cohortId, grid, sheetClasses: SHEETS });
    expect((await revert(pre.jsonBody.batchId)).jsonBody.code).toBe("BAGRUT_IMPORT_NOT_APPLIED");
    const id = await imported();
    const applied = snapshot(p.mem, IGNORE);
    const down = await revert(id, CARMEL, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect([down.status, down.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    expect((await revert(id, ALIA)).status).not.toBe(200);
    p.clock.t += SENSITIVE_WINDOW_MS;
    const stale = await revert(id);
    expect([stale.status, stale.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
    expect(snapshot(p.mem, IGNORE)).toBe(applied);
    expect(batchOf(id).revert).toBeUndefined();
    // a stored revert not understood is a batch not understood: refused, never resumed or taken as done
    await stepUp(CARMEL);
    const IMPORTS = [...IGNORE, "platform/bagrut/data/" + cohortId + "/imports/"], students = snapshot(p.mem, IMPORTS);
    p.mem.setJson(batchName(cohortId, id), { ...batchOf(id), revert: { status: "done", by: CARMEL } });
    const odd = await revert(id);
    expect([odd.status, odd.jsonBody.code]).toEqual([404, "BAGRUT_IMPORT_NOT_FOUND"]);
    expect(snapshot(p.mem, IMPORTS)).toBe(students);
  });

  it("a batch applied before BGR42 (no change keys in its ledger) is found by its changes after its preview, and reverted the same", async () => {
    const id = await imported();
    const b = batchOf(id);
    p.mem.setJson(batchName(cohortId, id), { ...b, applied: Object.fromEntries(Object.entries(b.applied).map(([u, e]) => [u, { rev: e.rev, changed: e.changed, ...(e.gone ? { gone: true } : {}) }])) });
    const imports_ = changeDocs().filter(d => d.source === "import:" + id).length;
    // a teacher's estimate set by hand AFTER the import lies in the same window: only the batch's own changes are read, so it stays
    const userId = Object.keys(b.applied).sort().find(u => record(u).estimate);
    const own = record(userId).estimate, mine = ["eligible", "chance", "slim"].find(e => e !== own);
    const save = await records(req({ method: "POST", action: "save", body: { cohortId, scope: "layer", students: [{ studentId: userId, expectedRev: record(userId).rev, ops: [{ kind: "estimate.set", estimate: mine }] }] }, token: p.token[CARMEL] }), p.deps);
    expect(save.jsonBody.results[0].ok).toBe(true);
    const last = (await revertAll(id)).at(-1).jsonBody;
    expect([last.status, last.counts.reverted, last.counts.kept]).toEqual(["reverted", imports_ - 1, 1]);
    expect(record(userId).estimate).toBe(mine);                                                    // the teacher's, never overwritten
    for (const [u, v] of Object.entries(values(id))) if (u !== userId) expect(v).toEqual({ estimate: null, grades: {} });
  });
});

describe("BGR42 on a two-person layer", () => {
  it("a request; its author cannot approve it; another coordinator approves and the revert runs; a request can be declined", async () => {
    const id = await imported();
    expect((await own(p, "two-person-import", { cohortId, on: true })).status).toBe(200);
    const applied = snapshot(p.mem, [...IGNORE, "platform/bagrut/data/" + cohortId + "/imports/"]);
    const asked = await revert(id);
    expect([asked.status, asked.jsonBody.requested, asked.jsonBody.batch.revertApproval.mine]).toEqual([202, true, true]);
    expect(snapshot(p.mem, [...IGNORE, "platform/bagrut/data/" + cohortId + "/imports/"])).toBe(applied);   // nothing of a student
    expect((await revert(id)).jsonBody.code).toBe("BAGRUT_REVERT_AWAITING_APPROVAL");
    expect((await call(CARMEL, "revert-approve", { cohortId, batchId: id })).jsonBody.code).toBe("BAGRUT_SELF_APPROVAL");
    expect((await call(DANA, "", null, { cohortId })).jsonBody.batches.find(x => x.batchId === id).revertApproval).toMatchObject({ mine: false, expired: false });
    // declined, then asked again and approved
    expect((await call(DANA, "revert-cancel", { cohortId, batchId: id })).status).toBe(200);
    expect([batchOf(id).revertApproval, (await call(DANA, "revert-approve", { cohortId, batchId: id })).jsonBody.code]).toEqual([undefined, "BAGRUT_NO_PENDING"]);
    expect((await revert(id)).status).toBe(202);
    const approved = await call(DANA, "revert-approve", { cohortId, batchId: id });
    expect([approved.status, approved.jsonBody.status]).toEqual([200, "reverted"]);
    expect([batchOf(id).revert.by, batchOf(id).revert.approvedBy, batchOf(id).revertApproval]).toEqual([CARMEL, DANA, undefined]);
    for (const v of Object.values(values(id))) expect(v).toEqual({ estimate: null, grades: {} });
    expect(events(/^bagrut\.import\.revert/).map(e => e.action).sort()).toEqual(["bagrut.import.revert-approve", "bagrut.import.revert-cancel", "bagrut.import.revert-request", "bagrut.import.revert-request"]);
  });

  it("an expired request approves nothing; a fresh second factor is needed to approve", async () => {
    const id = await imported();
    await own(p, "two-person-import", { cohortId, on: true });
    await revert(id);
    p.clock.t += SENSITIVE_WINDOW_MS;
    expect((await call(DANA, "revert-approve", { cohortId, batchId: id })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    const b = batchOf(id);
    p.mem.setJson(batchName(cohortId, id), { ...b, revertApproval: { ...b.revertApproval, requestedAt: new Date(p.clock.t - 73 * 3600e3).toISOString(), expiresAt: new Date(p.clock.t - 1000).toISOString() } });
    await stepUp(DANA);
    expect((await call(DANA, "revert-approve", { cohortId, batchId: id })).jsonBody.code).toBe("BAGRUT_PENDING_EXPIRED");
    expect(batchOf(id).revert).toBeUndefined();
    expect(changeDocs().filter(d => d.source === "revert:import:" + id)).toEqual([]);
  });
});

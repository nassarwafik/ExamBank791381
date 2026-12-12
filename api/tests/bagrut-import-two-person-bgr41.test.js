// BGR41 — «بجروتي+»: TWO-PERSON import (docs/enterprise-bagrut-bgr-plan.md §55), the pattern of BGR37 for the one bulk write of the
// module: OFF unless the owner turns it on for a layer (only with two coordinators at least); then «apply» on a previewed batch only
// stores a request (nothing of a student is written); ANOTHER coordinator approves it with a fresh second factor before it expires
// (72 h), and the batch applies with the REQUEST's acceptances; the one who asked never approves; any coordinator may withdraw or
// decline it; a stored request this code cannot read refuses the batch. Real handlers, an in-memory container, synthetic data only
// (the BGR4 workbook).
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIA, BASIL, CARMEL, DANA, platform, req, own, mfa, cohortWithCoordinator, snapshot, activateSeedRules } from "./fixtures/bagrut-platform.js";
import { readXlsxWorkbook } from "../../src/reports/xlsxRead.ts";

const cjs = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const { handler: imports } = await import("../src/functions/bagrut-import.js");
const { AUDIT_PREFIX, OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { studentCodeHash } = await import("../src/lib/student-auth.js");
const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
const { BAGRUT_CHANGES } = cjs("../src/lib/bagrut/records.js");
const { batchName, APPROVAL_MS } = cjs("../src/lib/bagrut/import.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { SENSITIVE_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");

const expected = JSON.parse(readFileSync(join(HERE, "fixtures", "bagrut", "expected.json"), "utf8"));
const grid = await readXlsxWorkbook(readFileSync(join(HERE, "fixtures", "bagrut", "sample-class-workbook.xlsx")));
const SHEETS = { "יב 01": "cA", "יב 02": "cB", "יב 03": "cC" };
const NOBODY = "000000136", OUTSIDE = "000000135", MOVED = "000000113";
const userIdOf = identity => "u" + identity.slice(-3);
const IGNORE = ["platform/audit", "platform/identity", "platform/teacher-sessions", "platform/owner-audit"];

/** The BGR4 school (three homerooms, an account for every identity number but three), and DANA as a SECOND coordinator. */
async function school({ second = true } = {}) {
  const p = platform();
  p.mem.setJson("platform/classes/cC.json", { schemaVersion: 1, classId: "cC", name: "يب 03 تجريبي", ownerId: BASIL, studentIds: [] });
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: ALIA, studentIds: [] });
  const byClass = { cA: [], cB: [], cC: [], cOut: [] };
  const seen = new Set();
  for (const s of expected.students) {
    if (seen.has(s.identity) || s.identity === NOBODY) continue;
    seen.add(s.identity);
    const classId = s.identity === OUTSIDE ? "cOut" : s.identity === MOVED ? "cA" : SHEETS[s.sheet];
    const userId = userIdOf(s.identity), ownerId = classId === "cA" || classId === "cOut" ? ALIA : BASIL;
    p.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "حساب " + userId, classId, ownerId, identityNumber: s.identity, code: s.identity });
    p.mem.setJson("platform/auth/" + studentCodeHash(s.identity) + ".json", { userId });
    byClass[classId].push(userId);
  }
  for (const [classId, ids] of Object.entries(byClass)) p.mem.setJson("platform/classes/" + classId + ".json", { ...p.mem.getJson("platform/classes/" + classId + ".json"), studentIds: ids });
  const { cohortId, secret } = await cohortWithCoordinator(p);
  const secrets = { [CARMEL]: secret };
  await own(p, "add-homeroom", { cohortId, classId: "cC" });
  await activateSeedRules(p, cohortId);
  if (second) {
    const added = await own(p, "add-coordinator", { cohortId, accountId: DANA });
    const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: added.jsonBody.enrolmentCode });
    secrets[DANA] = base32Decode(start.jsonBody.secret);
    expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(secrets[DANA], p.clock.t) })).status).toBe(200);
  }
  return { p, cohortId, secrets };
}

let p, cohortId, secrets;
/** A fresh second-factor check of `who`'s session at the clock's time. */
const stepUp = async who => expect((await mfa(p, who, "stepup", { code: totpAt(secrets[who], p.clock.t) })).status).toBe(200);
const call = (who, action, body = null, query = null, deps = {}) => imports(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] }), { ...p.deps, ...deps });
const home = who => call(who, "", null, { cohortId });
const preview = () => call(CARMEL, "preview", { cohortId, grid, sheetClasses: SHEETS });
const batchOf = pre => p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId));
const changes = () => p.mem.names(BAGRUT_CHANGES(cohortId)).length;
const events = re => p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => re.test(e.action));
const ownerActions = re => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).filter(a => re.test(a)).sort();
const movedKey = pre => pre.jsonBody.report.rows.find(r => r.state === "otherClass").key;
const ask = (pre, who = CARMEL, extra = {}) => call(who, "apply", { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest, acceptOtherClass: [movedKey(pre)], ...extra });
const approve = (pre, who = DANA, extra = {}, deps = {}) => call(who, "approve", { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest, ...extra }, null, deps);
const cancel = (pre, who) => call(who, "cancel", { cohortId, batchId: pre.jsonBody.batchId });
const turnOn = async () => expect((await own(p, "two-person-import", { cohortId, on: true })).jsonBody.twoPersonImport).toBe(true);

beforeEach(async () => { ({ p, cohortId, secrets } = await school()); });

describe("BGR41 the owner turns two-person import on and off", () => {
  it("off by default; on needs two coordinators and an active layer; repeated changes nothing; off always; each change recorded", async () => {
    expect((await home(CARMEL)).jsonBody.twoPersonImport).toBe(false);
    expect((await own(p, "", {})).jsonBody.cohorts.find(c => c.cohortId === cohortId).twoPersonImport).toBe(false);
    for (const on of ["yes", 1, null, undefined]) expect((await own(p, "two-person-import", { cohortId, on })).jsonBody.code).toBe("BAGRUT_TWO_PERSON_INVALID");
    const lone = await school({ second: false });
    const alone = await own(lone.p, "two-person-import", { cohortId: lone.cohortId, on: true });
    expect([alone.status, alone.jsonBody.code]).toEqual([409, "BAGRUT_TWO_PERSON_NEEDS_TWO"]);
    expect(p.mem.getJson(cohortDocName(cohortId)).twoPersonImport).toBeUndefined();
    await turnOn();
    expect((await own(p, "two-person-import", { cohortId, on: true })).jsonBody.changed).toBe(false);
    expect([(await home(CARMEL)).jsonBody.twoPersonImport, (await home(DANA)).jsonBody.twoPersonImport]).toEqual([true, true]);
    expect(p.mem.getJson(cohortDocName(cohortId)).twoPersonActivation).toBeUndefined();   // the activation's setting is its own
    expect((await own(p, "two-person-import", { cohortId, on: false })).jsonBody).toMatchObject({ twoPersonImport: false, changed: true });
    await own(p, "archive", { cohortId });
    expect((await own(p, "two-person-import", { cohortId, on: true })).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");
    expect(ownerActions(/two-person-import/)).toEqual(["owner.bagrut.two-person-import-off", "owner.bagrut.two-person-import-on"]);
    // a stored setting this code cannot read makes the layer unreadable — never «off»
    p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), status: "active", twoPersonImport: "yes" });
    expect((await home(CARMEL)).status).toBe(404);
  });
});

describe("BGR41 a request, then another coordinator's approval", () => {
  it("«apply» only stores the request — nothing of a student is written; asking again or approving his own is refused", async () => {
    await turnOn();
    const pre = await preview();
    const down = await call(CARMEL, "apply", { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest }, null, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect([down.status, down.jsonBody.code, batchOf(pre).approval]).toEqual([503, "AUDIT_UNAVAILABLE", undefined]);   // not recorded → not stored
    const before = snapshot(p.mem, [...IGNORE, "platform/bagrut/data/" + cohortId + "/imports/"]);
    const asked = await ask(pre);
    expect([asked.status, asked.jsonBody.requested, asked.jsonBody.status, asked.jsonBody.approval]).toEqual([202, true, "previewed",
      { requestedAt: new Date(p.clock.t).toISOString(), expiresAt: new Date(p.clock.t + APPROVAL_MS).toISOString(), mine: true, expired: false, reportDigest: pre.jsonBody.reportDigest, students: 35, otherClass: 1, conflicts: 0 }]);
    expect([changes(), snapshot(p.mem, [...IGNORE, "platform/bagrut/data/" + cohortId + "/imports/"]) === before]).toEqual([0, true]);
    expect(events(/^bagrut\.import\./).map(e => [e.action, e.actor, e.details.students])).toEqual([["bagrut.import.request", CARMEL, 35]]);
    const again = await ask(pre, CARMEL, { acceptOtherClass: [] });
    expect([again.status, again.jsonBody.code]).toEqual([409, "BAGRUT_IMPORT_AWAITING_APPROVAL"]);
    expect(events(/^bagrut\.import\.request/).length).toBe(1);                                    // refused before it is recorded
    const self = await approve(pre, CARMEL);
    expect([self.status, self.jsonBody.code, changes()]).toEqual([403, "BAGRUT_SELF_APPROVAL", 0]);
    const seen = (await home(DANA)).jsonBody.batches.find(b => b.batchId === pre.jsonBody.batchId).approval;
    expect([seen.mine, seen.students, (await home(CARMEL)).jsonBody.batches[0].approval.mine]).toEqual([false, 35, true]);
    expect(JSON.stringify((await home(DANA)).jsonBody)).not.toMatch(/\b0000001[0-3]\d\b|"rows":\[/);   // counts only: no identity number, no row
  });

  it("another coordinator approves: the batch applies with the REQUEST's acceptances, and any coordinator resumes its slices", async () => {
    await turnOn();
    const pre = await preview();
    await ask(pre);
    const first = await approve(pre, DANA, { acceptOtherClass: [] }, { importSlice: { maxStudents: 10 } });   // its acceptances are not the approver's
    expect([first.status, first.jsonBody.status, first.jsonBody.progressed]).toEqual([200, "applying", 10]);
    const b = batchOf(pre);
    expect([b.approval, b.accepted, b.appliedBy, b.approvedBy]).toEqual([undefined, { otherClass: [movedKey(pre)], conflicts: [] }, CARMEL, DANA]);
    let last = first.jsonBody;
    for (let i = 0; i < 10 && last.status !== "applied"; i++) last = (await ask(pre)).jsonBody;   // CARMEL resumes: no new request
    expect([last.status, last.requested, batchOf(pre).applied[userIdOf(MOVED)].changed > 0]).toEqual(["applied", undefined, true]);
    expect(events(/^bagrut\.import\./).map(e => e.action).sort()).toEqual(["bagrut.import.approve", "bagrut.import.request"]);
    // the same changes as one coordinator applying the same report alone
    const alone = await school({ second: false });
    const preAlone = await imports(req({ method: "POST", action: "preview", body: { cohortId: alone.cohortId, grid, sheetClasses: SHEETS }, token: alone.p.token[CARMEL] }), alone.p.deps);
    let r = { status: "" };
    for (let i = 0; i < 5 && r.status !== "applied"; i++) r = (await imports(req({ method: "POST", action: "apply", body: { cohortId: alone.cohortId, batchId: preAlone.jsonBody.batchId, reportDigest: preAlone.jsonBody.reportDigest, acceptOtherClass: [movedKey(preAlone)] }, token: alone.p.token[CARMEL] }), alone.p.deps)).jsonBody;
    expect(changes()).toBe(alone.p.mem.names(BAGRUT_CHANGES(alone.cohortId)).length);
  });
});

describe("BGR41 refusals: nothing applies", () => {
  it("expired, without a fresh second factor, another report, the audit down, withdrawn or declined — nothing is written", async () => {
    await turnOn();
    const pre = await preview();
    await ask(pre);
    const asked = snapshot(p.mem, IGNORE);
    expect((await approve(pre, DANA, { reportDigest: "0".repeat(64) })).jsonBody.code).toBe("BAGRUT_IMPORT_REPORT_CHANGED");
    const down = await approve(pre, DANA, {}, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect([down.status, down.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    p.clock.t += SENSITIVE_WINDOW_MS;
    const stale = await approve(pre, DANA);
    expect([stale.status, stale.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
    expect([snapshot(p.mem, IGNORE) === asked, changes()]).toEqual([true, 0]);
    // expired: approves nothing (even with a fresh second factor); the author may ask again, which replaces it
    // (the request's own clock moved back past its 72 hours: a teacher session does not last 72 hours)
    const b = batchOf(pre);
    p.mem.setJson(batchName(cohortId, pre.jsonBody.batchId), { ...b, approval: { ...b.approval, requestedAt: new Date(p.clock.t - APPROVAL_MS - 1000).toISOString(), expiresAt: new Date(p.clock.t - 1000).toISOString() } });
    await stepUp(DANA);
    expect((await home(DANA)).jsonBody.batches[0].approval.expired).toBe(true);
    const late = await approve(pre);
    expect([late.status, late.jsonBody.code, changes()]).toEqual([409, "BAGRUT_PENDING_EXPIRED", 0]);
    await stepUp(CARMEL);
    const replaced = await ask(pre);
    expect([replaced.status, replaced.jsonBody.approval.expired, replaced.jsonBody.approval.requestedAt]).toEqual([202, false, new Date(p.clock.t).toISOString()]);
    expect((await approve(pre)).jsonBody.status).toBe("applied");
  });

  it("a request is withdrawn by its author or declined by another; a stored request this code cannot read refuses the batch", async () => {
    await turnOn();
    const pre = await preview();
    await ask(pre);
    const declined = await cancel(pre, DANA);
    expect([declined.status, declined.jsonBody.batch.approval, batchOf(pre).approval, batchOf(pre).status]).toEqual([200, null, undefined, "previewed"]);
    expect((await cancel(pre, DANA)).jsonBody.code).toBe("BAGRUT_NO_PENDING");
    expect((await approve(pre)).jsonBody.code).toBe("BAGRUT_NO_PENDING");
    expect((await ask(pre)).status).toBe(202);
    expect((await cancel(pre, CARMEL)).status).toBe(200);
    expect(events(/^bagrut\.import\.cancel/).map(e => e.details.mine).sort()).toEqual([false, true]);
    expect(changes()).toBe(0);
    await ask(pre);
    p.mem.setJson(batchName(cohortId, pre.jsonBody.batchId), { ...batchOf(pre), approval: { ...batchOf(pre).approval, expiresAt: "soon" } });
    expect([(await approve(pre)).jsonBody.code, (await ask(pre)).jsonBody.code]).toEqual(["BAGRUT_IMPORT_NOT_FOUND", "BAGRUT_IMPORT_NOT_FOUND"]);
    expect(changes()).toBe(0);
  });

  it("turned off while a request is open: the author's «apply» applies directly, and the batch keeps no request", async () => {
    await turnOn();
    const pre = await preview();
    await ask(pre);
    await own(p, "two-person-import", { cohortId, on: false });
    let last = (await ask(pre)).jsonBody;
    for (let i = 0; i < 5 && last.status !== "applied"; i++) last = (await ask(pre)).jsonBody;
    expect([last.status, batchOf(pre).approval, batchOf(pre).appliedBy, changes() > 0]).toEqual(["applied", undefined, CARMEL, true]);
    expect(events(/^bagrut\.import\./).map(e => e.action).sort()).toEqual(["bagrut.import.apply", "bagrut.import.request"]);
  });
});

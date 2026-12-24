// BGR34 — «بجروتي+»: the student's interventions (docs/enterprise-bagrut-bgr-plan.md §48), with the owner's defaults of §46.4 until the owner
// decides: a FIXED type, a day and an optional follow-up day — no free text; the homeroom teacher for her class and the coordinator for the
// layer; never the student, never a report or an export. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { handler: studentBagrut } = await import("../src/functions/student-bagrut.js");
const { handler: ownerBagrut } = await import("../src/functions/owner-bagrut.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");

let p, cohortId;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const save = (who, scope, studentId, expectedRev, ops) => records(req({ method: "POST", action: "save", body: { cohortId, ...scope, students: [{ studentId, expectedRev, ops }] }, token: p.token[who] }), p.deps);
const add = (extra = {}) => ({ kind: "intervention.add", type: "meeting", date: "2026-12-01", followUp: "2026-12-08", ...extra });
const stored = studentId => p.mem.getJson(recordName(cohortId, studentId));
const studentReq = token => { const url = new URL("https://x.invalid/api/student-bagrut"); return { method: "GET", url: url.href, params: { action: "" }, query: url.searchParams, headers: { get: k => (String(k).toLowerCase() === "x-student-token" ? token : null) }, json: async () => ({}) }; };
const asStudent = studentId => { const u = p.mem.getJson("platform/users/" + studentId + ".json"); return studentBagrut(studentReq(createStudentToken({ userId: studentId, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId })), p.deps); };

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
});

describe("BGR34 recording an intervention", () => {
  it("the homeroom teacher adds one and marks it done; it stays; each is in the change log; marking it again changes nothing", async () => {
    const r = (await save(ALIA, HOMEROOM, "s101", 0, [add()])).jsonBody.results[0];
    expect([r.ok, r.changed]).toEqual([true, 1]);
    const [iv] = stored("s101").interventions;
    expect(iv).toMatchObject({ type: "meeting", date: "2026-12-01", followUp: "2026-12-08", status: "open", createdBy: ALIA });
    expect(iv.interventionId).toMatch(/^iv_[a-f0-9]{12}$/);
    const closed = (await save(ALIA, HOMEROOM, "s101", 1, [{ kind: "intervention.close", interventionId: iv.interventionId }])).jsonBody.results[0];
    expect([closed.ok, closed.changed]).toEqual([true, 1]);
    expect(stored("s101").interventions).toHaveLength(1);
    expect(stored("s101").interventions[0]).toMatchObject({ status: "done", closedBy: ALIA });
    expect((await save(ALIA, HOMEROOM, "s101", 2, [{ kind: "intervention.close", interventionId: iv.interventionId }])).jsonBody.results[0].changed).toBe(0);
    const feed = (await history(req({ token: p.token[ALIA], query: { cohortId, ...HOMEROOM } }), p.deps)).jsonBody.changes;
    expect(feed.map(c => c.kind).sort()).toEqual(["intervention.add", "intervention.close"]);
    const shown = (await records(req({ token: p.token[ALIA], query: { cohortId, ...HOMEROOM } }), p.deps)).jsonBody.homerooms[0].students.find(s => s.userId === "s101");
    expect(shown.record.interventions.map(x => x.status)).toEqual(["done"]);
  });

  it("only a known type, real days, a follow-up not before the day — and no free text is ever kept", async () => {
    const before = snapshot(p.mem);
    for (const bad of [add({ type: "other" }), add({ date: "2026-02-30" }), add({ date: "1.12.2026" }), add({ followUp: "2026-11-30" }), add({ followUp: "soon" })]) {
      const r = await save(ALIA, HOMEROOM, "s101", 0, [bad]);
      expect([JSON.stringify(bad), r.jsonBody.results?.[0]?.code ?? r.jsonBody.code]).toEqual([JSON.stringify(bad), "BAGRUT_INTERVENTION_INVALID"]);
    }
    expect(snapshot(p.mem)).toBe(before);
    await save(ALIA, HOMEROOM, "s101", 0, [add({ note: "نص حرّ-CANARY", followUp: null, details: { x: 1 } })]);
    expect(JSON.stringify(stored("s101"))).not.toContain("CANARY");
    expect(Object.keys(stored("s101").interventions[0]).sort()).toEqual(["assignee", "createdAt", "createdBy", "date", "followUp", "interventionId", "priority", "status", "type"]);   // BGR52: who holds it, how urgent
  });

  it("a record keeps at most 50; closing one that does not exist is refused", async () => {
    for (let i = 0; i < 50; i++) expect((await save(ALIA, HOMEROOM, "s101", i, [add()])).jsonBody.results[0].ok).toBe(true);
    expect((await save(ALIA, HOMEROOM, "s101", 50, [add()])).jsonBody.results[0].code).toBe("BAGRUT_TOO_MANY_INTERVENTIONS");
    expect((await save(ALIA, HOMEROOM, "s101", 50, [{ kind: "intervention.close", interventionId: "iv_000000000000" }])).jsonBody.results[0].code).toBe("BAGRUT_INTERVENTION_NOT_FOUND");
  });

  it("the coordinator records one for the layer; another class's teacher or a stranger gets the 404; an archived layer is read only", async () => {
    expect((await save(CARMEL, { scope: "layer" }, "s201", 0, [add()])).jsonBody.results[0].ok).toBe(true);
    expect((await save(ALIA, { scope: "homeroom", classId: "cB" }, "s201", 1, [add()])).status).toBe(404);
    expect((await save(DANA, HOMEROOM, "s101", 0, [add()])).status).toBe(404);
    await own(p, "archive", { cohortId });
    const r = await save(ALIA, HOMEROOM, "s101", 0, [add()]);
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
  });

  it("an intervention is not reverted from the log (it is closed, never undone)", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [add()]);
    const [change] = (await history(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps)).jsonBody.changes;
    const r = await history(req({ method: "POST", action: "revert", body: { cohortId, changeKey: change.key }, token: p.token[CARMEL] }), p.deps);
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_CHANGE_NOT_REVERTIBLE"]);
  });

  it("a record whose interventions are not a list is unreadable (503), never «none»", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [add()]);
    p.mem.setJson(recordName(cohortId, "s101"), { ...stored("s101"), interventions: { broken: true } });
    const r = await save(ALIA, HOMEROOM, "s101", 1, [add()]);
    expect(r.status === 503 || r.jsonBody.results?.[0]?.code === "BAGRUT_RECORD_UNREADABLE").toBe(true);
  });
});

describe("BGR34 interventions stay with the staff", () => {
  it("never in the student's own answer, the class or layer report, the export, or the owner's report", async () => {
    await save(ALIA, HOMEROOM, "s101", 0, [add({ type: "counselor" })]);
    const id = stored("s101").interventions[0].interventionId;
    const answers = [
      await asStudent("s101"),
      await reports(req({ token: p.token[ALIA], query: { cohortId, ...HOMEROOM, cards: "1" } }), p.deps),
      await reports(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps),
      await reports(req({ method: "POST", action: "export", body: { cohortId }, token: p.token[CARMEL] }), p.deps),
      await ownerBagrut({ ...req({ owner: p.owner, query: { cohortId } }), params: { action: "report" } }, p.deps)
    ];
    for (const a of answers) {
      expect(a.status).toBe(200);
      const text = JSON.stringify(a.jsonBody);
      expect(text).not.toContain(id);
      expect(text).not.toContain("intervention");
      expect(text).not.toContain("counselor");
    }
  });
});

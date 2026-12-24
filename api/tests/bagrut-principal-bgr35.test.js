// BGR35 — «بجروتي+»: the layer's PRINCIPAL (docs/enterprise-bagrut-bgr-plan.md §49), with the conservative answers to §46.1 until the
// owner decides: the owner assigns him to ONE layer (recorded, a recent second-factor check); he passes his own second factor; he reads the
// layer's COUNTS only — no student id, no name, no grade, no card, no export — and every other route of the module answers him the 404 of a
// stranger, with not a byte written. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, platform, req, own, mfa, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: importer } = await import("../src/functions/bagrut-import.js");
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { handler: scopeRoute } = await import("../src/functions/bagrut-scope.js");
const { OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");

let p, cohortId;
const PRINCIPAL = { scope: "principal" };
const get = (handler, who, query) => handler(req({ token: p.token[who], query: { cohortId, ...query } }), p.deps);
const post = (handler, who, action, body) => handler(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), p.deps);
const auditActions = () => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).filter(a => /principal/.test(a)).sort();

/** DANA becomes the layer's principal and enrols her second factor (this session is then stepped up). → her TOTP secret. */
async function danaPrincipal() {
  const added = await own(p, "add-principal", { cohortId, accountId: DANA });
  expect(added.status).toBe(200);
  const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: added.jsonBody.enrolmentCode });
  const secret = base32Decode(start.jsonBody.secret);
  expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(secret, p.clock.t) })).status).toBe(200);
  return secret;
}

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
  const saved = await post(records, ALIA, "save", { scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: 0, ops: [{ kind: "grade.set", questionnaire: "history.ext1", status: "graded", exam: 70 }] }] });
  expect(saved.status).toBe(200);
});

describe("BGR35 the owner assigns a principal", () => {
  it("add and remove are recorded; the list shows him; a repeated removal changes nothing", async () => {
    const added = await own(p, "add-principal", { cohortId, accountId: DANA });
    expect([added.status, typeof added.jsonBody.enrolmentCode]).toEqual([200, "string"]);
    const listed = (await own(p, "", {})).jsonBody.cohorts.find(c => c.cohortId === cohortId);
    expect(listed.principals).toEqual([{ accountId: DANA, username: "u.d1", displayName: "معلّمة بلا نطاق", enrolled: false }]);
    expect(p.mem.getJson(cohortDocName(cohortId)).principals.map(x => x.accountId)).toEqual([DANA]);
    expect((await own(p, "remove-principal", { cohortId, accountId: DANA })).status).toBe(200);
    expect((await own(p, "remove-principal", { cohortId, accountId: DANA })).status).toBe(200);
    expect(p.mem.getJson(cohortDocName(cohortId)).principals).toEqual([]);
    expect(auditActions()).toEqual(["owner.bagrut.principal-added", "owner.bagrut.principal-removed", "owner.bagrut.principal-removed", "owner.bagrut.principal-removed.not-applied"]);
  });

  it("a bad or unknown account, an archived layer and a sixth principal are refused; a layer with a principal is not deleted", async () => {
    expect((await own(p, "add-principal", { cohortId, accountId: "s101" })).status).toBe(400);
    expect((await own(p, "add-principal", { cohortId, accountId: "t_00000000000000e1" })).status).toBe(404);
    const ids = ["t_00000000000000f1", "t_00000000000000f2", "t_00000000000000f3", "t_00000000000000f4", "t_00000000000000f5", "t_00000000000000f6"];
    for (const id of ids) p.mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u." + id.slice(-2), displayName: "حساب " + id.slice(-2), status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
    for (const id of ids.slice(0, 5)) expect((await own(p, "add-principal", { cohortId, accountId: id })).status).toBe(200);
    const sixth = await own(p, "add-principal", { cohortId, accountId: ids[5] });
    expect([sixth.status, sixth.jsonBody.code]).toEqual([409, "BAGRUT_TOO_MANY_PRINCIPALS"]);
    await own(p, "archive", { cohortId });
    expect((await own(p, "add-principal", { cohortId, accountId: DANA })).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");

    const other = (await own(p, "create", { label: "طبقة فارغة (تجريبية)", graduationYear: 2028 })).jsonBody.cohort.cohortId;
    await own(p, "add-principal", { cohortId: other, accountId: DANA });
    const refused = await own(p, "delete-cohort", { cohortId: other, confirmLabel: "طبقة فارغة (تجريبية)" });
    expect([refused.status, refused.jsonBody.code]).toEqual([409, "BAGRUT_COHORT_NOT_EMPTY"]);
    expect(p.mem.getJson(cohortDocName(other))).not.toBeNull();
  });

  it("a cohort whose principals are not understood is unreadable for everyone — never «no principal», never «any»", async () => {
    await danaPrincipal();
    for (const broken of ["DANA", [{ accountId: DANA }, { accountId: DANA }], [{ accountId: "s101" }]]) {
      p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), principals: broken });
      expect((await get(reports, DANA, PRINCIPAL)).status).toBe(404);
      expect((await get(reports, CARMEL, { scope: "layer" })).status).toBe(404);
    }
  });
});

describe("BGR35 what the principal reads", () => {
  it("his entry, then the layer's counts only: no student id, no name, no grade, no identity number", async () => {
    await danaPrincipal();
    const entries = (await scopeRoute(req({ token: p.token[DANA] }), p.deps)).jsonBody.cohorts;
    expect(entries).toEqual([{ cohortId, label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027, layer: null, principal: { steppedUp: true }, homerooms: [] }]);
    const r = await get(reports, DANA, PRINCIPAL);
    expect([r.status, r.jsonBody.via]).toEqual([200, "principal"]);
    expect(r.jsonBody.report).toBeUndefined();
    const s = r.jsonBody.summary;
    expect(Object.keys(s).sort()).toEqual(["classes", "exams", "holds", "minGroup", "moreHolds", "passMark", "subjects", "today", "totals"]);
    expect(s.totals.students).toBe(3);
    expect([s.holds, s.moreHolds, s.exams, r.jsonBody.previous]).toEqual([[], false, [], null]);   // BGR53: of three students, not even that there are reasons
    // BGR39: this layer has 3 students in classes of 2 and 1 — every breakdown is hidden (small-count suppression, design record §53)
    expect(s.totals.byStatus).toBeNull();
    expect(s.classes.map(c => [c.classId, c.students, c.byStatus, Object.keys(c).sort()])).toEqual([["cA", 2, null, ["byStatus", "classId", "name", "students", "suppressed"]], ["cB", 1, null, ["byStatus", "classId", "name", "students", "suppressed"]]]);
    for (const x of s.subjects) expect(Object.keys(x).filter(k => k !== "suppressed").sort()).toEqual(["byStanding", "labels", "subjectId", "taking", "units"]);
    const text = JSON.stringify(r.jsonBody);
    // Exact probes: the random cohort and rule-set ids are hex, so a bare «70» or «000000» can appear inside them (CI run 49001255419).
    for (const leak of ["s101", "s102", "s201", "طالب تجريبي", "000000101", "000000102", "000000201", "identityNumber", "studentId", "\"grades\""]) expect(text).not.toContain(leak);
    expect(text).not.toMatch(/[:[,]70[,\]}]/);   // the grade 70 as a JSON number, anywhere
    const trend = await get(reports, DANA, { ...PRINCIPAL, view: "trend" });
    expect([trend.status, trend.jsonBody.via]).toEqual([200, "principal"]);
  });

  it("without a second factor in this session: the entry says so and the counts are refused (403)", async () => {
    await danaPrincipal();
    p.signIn(DANA);
    expect((await scopeRoute(req({ token: p.token[DANA] }), p.deps)).jsonBody.cohorts[0].principal).toEqual({ steppedUp: false });
    const r = await get(reports, DANA, PRINCIPAL);
    expect([r.status, r.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
  });

  it("anywhere else he is a stranger (404) and nothing is written; a coordinator or a homeroom teacher naming «principal» gets the 404 too", async () => {
    await danaPrincipal();
    const before = snapshot(p.mem, ["platform/audit", "platform/identity", "platform/teacher-sessions"]);
    const tries = [
      ["counts of one class", () => get(reports, DANA, { ...PRINCIPAL, onlyClass: "cA" })],
      ["the students' cards", () => get(reports, DANA, { ...PRINCIPAL, cards: "1" })],
      ["the export", () => post(reports, DANA, "export", {})],
      ["a snapshot", () => post(reports, DANA, "snapshot", {})],
      ["the layer report", () => get(reports, DANA, { scope: "layer" })],
      ["the roster as principal", () => get(scopeRoute, DANA, PRINCIPAL)],
      ["the records as principal", () => get(records, DANA, PRINCIPAL)],
      ["a card as principal", () => get(records, DANA, { ...PRINCIPAL, studentId: "s101" })],
      ["a save as principal", () => post(records, DANA, "save", { ...PRINCIPAL, students: [{ studentId: "s101", expectedRev: 1, ops: [{ kind: "staffNote.set", value: "x" }] }] })],
      ["the change log as principal", () => get(history, DANA, PRINCIPAL)],
      ["the rules as principal", () => get(rules, DANA, PRINCIPAL)],
      ["the import", () => get(importer, DANA, PRINCIPAL)]
    ];
    for (const [what, call] of tries) expect([what, (await call()).status]).toEqual([what, 404]);
    expect((await get(reports, CARMEL, PRINCIPAL)).status).toBe(404);
    expect((await get(reports, ALIA, PRINCIPAL)).status).toBe(404);
    expect(snapshot(p.mem, ["platform/audit", "platform/identity", "platform/teacher-sessions"])).toBe(before);
  });

  it("removed by the owner, he is a stranger on his next request", async () => {
    await danaPrincipal();
    expect((await get(reports, DANA, PRINCIPAL)).status).toBe(200);
    await own(p, "remove-principal", { cohortId, accountId: DANA });
    expect((await get(reports, DANA, PRINCIPAL)).status).toBe(404);
    expect((await scopeRoute(req({ token: p.token[DANA] }), p.deps)).jsonBody.cohorts).toEqual([]);
  });
});

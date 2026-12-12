// BGR36 — «بجروتي+»: a SUBJECT TEACHER of a layer (docs/enterprise-bagrut-bgr-plan.md §50), with the conservative answers to §46.2 until the
// owner decides: the OWNER assigns him and his subjects (recorded, a recent second-factor check); he passes his own second factor; he reads,
// for every student of the layer, the grades of HIS subjects' questionnaires only (a subject's own and those of the subjects it is made
// of) — no plan, estimate, note, intervention, result or card — and writes `grade.set` of those questionnaires only. Every other route
// answers him the 404 of a stranger. Real handlers, an in-memory container, synthetic data only.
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
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");

let p, cohortId;
const SUBJECT = { scope: "subject" };
const ARABIC = ["arabic.grammar", "arabic.literature", "arabic.alt", "arabic.20271", "arabic.20273"];   // arabic5 = arabic3's three + two
const get = (handler, who, query) => handler(req({ token: p.token[who], query: { cohortId, ...query } }), p.deps);
const post = (handler, who, action, body) => handler(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), p.deps);
const grade = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, sessionId: null, ...extra });
const save = (who, scope, studentId, expectedRev, ops) => post(records, who, "save", { ...scope, students: [{ studentId, expectedRev, ops }] });
const stored = studentId => p.mem.getJson(recordName(cohortId, studentId));
const auditActions = () => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).filter(a => /subject-teacher/.test(a)).sort();
const IGNORE = ["platform/audit", "platform/identity", "platform/teacher-sessions"];

/** DANA teaches `subjectIds` in the layer and enrols her second factor (this session is then stepped up). */
async function danaTeaches(subjectIds = ["arabic5"]) {
  const added = await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds });
  expect(added.status).toBe(200);
  const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: added.jsonBody.enrolmentCode });
  const secret = base32Decode(start.jsonBody.secret);
  expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(secret, p.clock.t) })).status).toBe(200);
}

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
  expect((await save(ALIA, { scope: "homeroom", classId: "cA" }, "s101", 0, [grade("history.ext1", 70), grade("arabic.grammar", 81), { kind: "note.set", value: "ملاحظة تجريبية للطاقم" }])).jsonBody.results[0].ok).toBe(true);
});

describe("BGR36 the owner assigns a subject teacher", () => {
  it("added with subjects of the active rules, recorded; asked again, the subjects are replaced; removed, recorded", async () => {
    const added = await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["arabic5"] });
    expect([added.status, typeof added.jsonBody.enrolmentCode, added.jsonBody.subjectIds]).toEqual([200, "string", ["arabic5"]]);
    expect((await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["history", "civics"] })).status).toBe(200);
    const listed = (await own(p, "", {})).jsonBody.cohorts.find(c => c.cohortId === cohortId);
    expect(listed.subjectTeachers).toEqual([{ accountId: DANA, username: "u.d1", displayName: "معلّمة بلا نطاق", enrolled: false, subjectIds: ["history", "civics"] }]);
    expect(listed.subjects.find(s => s.subjectId === "arabic5")).toBeTruthy();
    expect((await own(p, "remove-subject-teacher", { cohortId, accountId: DANA })).status).toBe(200);
    expect(p.mem.getJson(cohortDocName(cohortId)).subjectTeachers).toEqual([]);
    expect(auditActions()).toEqual(["owner.bagrut.subject-teacher-added", "owner.bagrut.subject-teacher-added", "owner.bagrut.subject-teacher-removed"]);
  });

  it("no subject, too many, an unknown one, a layer without rules, an archived layer — refused; a layer with one is not deleted", async () => {
    for (const subjectIds of [[], ["history", "history"], "history", Array.from({ length: 11 }, (_, i) => "s" + i)]) expect((await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds })).jsonBody.code).toBe("BAGRUT_SUBJECTS_INVALID");
    expect((await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["nope"] })).jsonBody.code).toBe("BAGRUT_SUBJECT_UNKNOWN");
    const other = (await own(p, "create", { label: "طبقة بلا قواعد (تجريبية)", graduationYear: 2028 })).jsonBody.cohort.cohortId;
    expect((await own(p, "add-subject-teacher", { cohortId: other, accountId: DANA, subjectIds: ["history"] })).jsonBody.code).toBe("BAGRUT_NO_RULESET");
    await own(p, "archive", { cohortId });
    expect((await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["history"] })).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");
    await own(p, "unarchive", { cohortId });
    await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["history"] });
    expect(p.mem.getJson(cohortDocName(cohortId)).subjectTeachers.length).toBe(1);
    // the layer is not empty: its homerooms and coordinator too; removing all but him still refuses the deletion
    for (const classId of ["cA", "cB"]) await own(p, "remove-homeroom", { cohortId, classId });
    await own(p, "remove-coordinator", { cohortId, accountId: CARMEL });
    const refused = await own(p, "delete-cohort", { cohortId, confirmLabel: "طبقة خريجي 2027 (تجريبية)" });
    expect([refused.status, refused.jsonBody.code]).toEqual([409, "BAGRUT_COHORT_NOT_EMPTY"]);
  });

  it("a subject-teachers list that is not understood makes the cohort unreadable for everyone", async () => {
    await danaTeaches();
    for (const broken of ["x", [{ accountId: DANA, subjectIds: [] }], [{ accountId: DANA, subjectIds: ["a", "a"] }], [{ accountId: "s101", subjectIds: ["history"] }]]) {
      p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), subjectTeachers: broken });
      expect((await get(records, DANA, SUBJECT)).status).toBe(404);
      expect((await get(records, CARMEL, { scope: "layer" })).status).toBe(404);
    }
  });
});

describe("BGR36 what the subject teacher reads", () => {
  it("his entry; every student of the layer with his subjects' grades only — no plan, note, estimate, result or other grade", async () => {
    await danaTeaches();
    const entry = (await scopeRoute(req({ token: p.token[DANA] }), p.deps)).jsonBody.cohorts[0];
    expect([entry.subjects, entry.layer, entry.homerooms]).toEqual([{ subjectIds: ["arabic5"], steppedUp: true }, null, []]);
    const r = await get(records, DANA, SUBJECT);
    expect([r.status, r.jsonBody.via]).toEqual([200, "subject"]);
    expect(r.jsonBody.subjects.map(s => s.subjectId)).toEqual(["arabic5"]);
    expect(r.jsonBody.questionnaires.map(q => q.key).sort()).toEqual([...ARABIC].sort());
    const students = r.jsonBody.homerooms.flatMap(h => h.students);
    expect(students.map(s => s.userId).sort()).toEqual(["s101", "s102", "s201"]);
    const s101 = students.find(s => s.userId === "s101");
    expect(Object.keys(s101).sort()).toEqual(["classId", "displayName", "record", "userId"]);
    expect(Object.keys(s101.record).sort()).toEqual(["grades", "rev"]);
    expect(Object.keys(s101.record.grades)).toEqual(["arabic.grammar"]);
    const text = JSON.stringify(r.jsonBody);
    for (const leak of ["history.ext1", "ملاحظة تجريبية", "staffNote", "estimate", "results", "identityNumber", "000000101", "000000201"]) expect(text).not.toContain(leak);
  });

  it("an attempt the coordinator deleted is not on his sheet", async () => {
    await danaTeaches();
    const attemptId = stored("s101").grades["arabic.grammar"][0].attemptId;
    expect((await post(records, CARMEL, "delete-grade", { studentId: "s101", expectedRev: 1, questionnaire: "arabic.grammar", attemptId })).status).toBe(200);
    const s101 = (await get(records, DANA, SUBJECT)).jsonBody.homerooms.flatMap(h => h.students).find(s => s.userId === "s101");
    expect(s101.record).toEqual({ rev: 2, grades: {} });
  });

  it("without a second factor in this session: the entry says so and the sheet is refused (403)", async () => {
    await danaTeaches();
    p.signIn(DANA);
    expect((await scopeRoute(req({ token: p.token[DANA] }), p.deps)).jsonBody.cohorts[0].subjects.steppedUp).toBe(false);
    expect((await get(records, DANA, SUBJECT)).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
  });
});

describe("BGR36 what the subject teacher writes", () => {
  it("a grade of his questionnaire is saved and logged as his; anything else refuses the whole student, and nothing is written", async () => {
    await danaTeaches();
    const ok = (await save(DANA, SUBJECT, "s201", 0, [grade("arabic.20271", 90)])).jsonBody.results[0];
    expect([ok.ok, ok.changed]).toEqual([true, 1]);
    expect(stored("s201").grades["arabic.20271"][0]).toMatchObject({ status: "graded", exam: 90, enteredBy: DANA });
    const before = snapshot(p.mem, IGNORE);
    const refusals = [
      [grade("history.ext1", 50)],                                 // another subject's questionnaire
      [grade("arabic.grammar", 60), grade("history.ext1", 50)],    // one of them is not his: the whole student
      [{ kind: "note.set", value: "x" }],
      [{ kind: "note.set", value: "x", questionnaire: "arabic.grammar" }],   // naming his questionnaire makes no other op his
      [{ kind: "plan.set", trackId: null, subjects: [], schoolItemsDone: [] }],
      [{ kind: "estimate.set", value: "eligible" }],
      [{ kind: "intervention.add", type: "meeting", date: "2026-12-01", followUp: null }]
    ];
    for (const ops of refusals) expect((await save(DANA, SUBJECT, "s101", 1, ops)).jsonBody.results[0]).toEqual({ studentId: "s101", ok: false, code: "BAGRUT_NOT_YOUR_SUBJECT" });
    expect(snapshot(p.mem, IGNORE)).toBe(before);
  });

  it("anywhere else he is a stranger (404), with nothing written; another teacher naming «subject» gets the 404; an archived layer refuses his save", async () => {
    await danaTeaches();
    const before = snapshot(p.mem, IGNORE);
    const tries = [
      ["a card", () => get(records, DANA, { ...SUBJECT, studentId: "s101" })],
      ["delete a grade", () => post(records, DANA, "delete-grade", { studentId: "s101", expectedRev: 1, questionnaire: "arabic.grammar", attemptId: "at_000000000000" })],
      ["the layer", () => get(records, DANA, { scope: "layer" })],
      ["the roster as subject", () => get(scopeRoute, DANA, SUBJECT)],
      ["the report as subject", () => get(reports, DANA, SUBJECT)],
      ["the change log as subject", () => get(history, DANA, SUBJECT)],
      ["the rules as subject", () => get(rules, DANA, SUBJECT)],
      ["the import", () => get(importer, DANA, SUBJECT)]
    ];
    for (const [what, call] of tries) expect([what, (await call()).status]).toEqual([what, 404]);
    expect((await get(records, CARMEL, SUBJECT)).status).toBe(404);
    expect((await get(records, ALIA, SUBJECT)).status).toBe(404);
    expect(snapshot(p.mem, IGNORE)).toBe(before);
    await own(p, "archive", { cohortId });
    expect((await save(DANA, SUBJECT, "s201", 0, [grade("arabic.20271", 90)])).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");
    expect((await get(records, DANA, SUBJECT)).status).toBe(200);   // still read
  });

  it("removed by the owner, he is a stranger on his next request", async () => {
    await danaTeaches();
    expect((await get(records, DANA, SUBJECT)).status).toBe(200);
    await own(p, "remove-subject-teacher", { cohortId, accountId: DANA });
    expect((await get(records, DANA, SUBJECT)).status).toBe(404);
    expect((await save(DANA, SUBJECT, "s201", 0, [grade("arabic.20271", 90)])).status).toBe(404);
  });
});

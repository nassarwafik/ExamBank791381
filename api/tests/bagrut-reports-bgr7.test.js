// BGR7 — «بجروتي+»: the reports of a layer and of a homeroom class, the coordinator's export, and the owner's reading
// (docs/enterprise-bagrut-bgr-plan.md §7, §8, §21). Real handlers, an in-memory container, TEST data only (synthetic names and numbers).
//   · a report is the students' own cards, counted: a row, a printed card and the student's screen cannot differ
//   · the scope decides who reads which class — in every access mode; the capability only says the tool is on
//   · the identity numbers leave only by the coordinator's export: a fresh second factor, recorded before anything is read
//   · the owner reads a layer through an owner route, with a recent step-up; a teacher's or a student's token never reaches it
//   · a storage error is a 503, never an empty report; reading writes nothing
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { recordedManagedToken } from "./fixtures/managed-session.js";
import { ALIA, BASIL, CARMEL, DANA, NAMES, OWNER_ID, T0, platform, req, own, cohortWithCoordinator, stepUp, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: studentBagrut } = await import("../src/functions/student-bagrut.js");
const { handler: ownerBagrut } = await import("../src/functions/owner-bagrut.js");
const { AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { ACCESS_CONTROL_DOC } = await import("../src/lib/access/access-mode.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { newTeacherSessionId } = await import("../src/lib/identity/teacher-token.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const storage = cjs("../src/lib/platform-storage.js");
const { buildRevision } = cjs("../src/lib/access/revisions.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { settingsName, ruleSetName, resetRulesCache } = cjs("../src/lib/bagrut/rulesets.js");
const { SENSITIVE_WINDOW_MS, STEP_UP_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const NOTE = "ملاحظة-الطاقم-CANARY-9914";
const READS = [AUDIT_PREFIX, "platform/audit-index/"];
const userName = id => "platform/users/" + id + ".json";

const call = (handler, p, who, { action = "", body = null, query = null, method = null } = {}) => handler(req({ method: method || (body ? "POST" : "GET"), action, body: body || {}, query, token: p.token[who] || who }), p.deps);
const LAYER = cohortId => ({ cohortId, scope: "layer" });
const HOME = (cohortId, classId = "cA") => ({ cohortId, scope: "homeroom", classId });
const grade = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, ...extra });
const status = (questionnaire, value, extra = {}) => ({ kind: "grade.set", questionnaire, status: value, exam: null, ...extra });
async function enter(p, cohortId, studentId, ops, who = studentId === "s201" ? BASIL : ALIA) {
  const stored = p.mem.getJson(recordName(cohortId, studentId));
  const scope = who === CARMEL ? { scope: "layer" } : { scope: "homeroom", classId: who === BASIL ? "cB" : "cA" };
  const r = await call(records, p, who, { action: "save", body: { cohortId, ...scope, students: [{ studentId, expectedRev: stored ? stored.rev : 0, ops }] } });
  expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
}
const reportOf = async (p, who, query) => { const r = await call(reports, p, who, { query }); expect(r.status).toBe(200); return r.jsonBody.report; };
const tokenOf = (p, studentId) => { const u = p.mem.getJson(userName(studentId)); return createStudentToken({ userId: studentId, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId }); };
const studentCard = async (p, studentId) => {
  const h = { "x-student-token": tokenOf(p, studentId) };
  const r = await studentBagrut({ method: "GET", url: "https://x.invalid/api/student-bagrut", params: {}, query: new URLSearchParams(), headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => ({}) }, p.deps);
  expect(r.status).toBe(200);
  return r.jsonBody.card;
};
const ownerReq = (p, { query = null, action = "report", token = p.owner, header = "x-owner-token" } = {}) => {
  const h = { [header]: token };
  const url = new URL("https://x.invalid/api/owner-bagrut/" + action + (query ? "?" + new URLSearchParams(query) : ""));
  return ownerBagrut({ method: "GET", url: url.href, params: { action }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => ({}) }, p.deps);
};
function keysOf(value, out = new Set()) {
  if (Array.isArray(value)) value.forEach(v => keysOf(v, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { out.add(k); keysOf(v, out); }
  return out;
}

const withMagen = seed => ({
  ...seed,
  questionnaires: seed.questionnaires.map(q => (q.key === "history.ext1" ? { ...q, magen: {} } : q)),
  tracks: [{ trackId: "ict", labels: { he: "מערכות תקשוב", ar: "أنظمة الاتصالات" }, slots: [
    { slotId: "major", labels: { he: "מגמה", ar: "التخصّص" }, anyOf: ["ict"] }, { slotId: "history", labels: { he: "היסטוריה" }, anyOf: ["history"] }] }],
  eligibility: { ...seed.eligibility, minUnits: 6, schoolItems: [{ itemId: "community", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" } }] }
});
const SESSIONS = [
  { sessionId: "summer-2026", label: "صيف 2026", exams: [{ questionnaire: "history.ext2", date: "2026-06-10" }] },
  { sessionId: "winter-2027", label: "شتاء 2027", exams: [
    { questionnaire: "history.ext2", date: "2027-01-22" }, { questionnaire: "history.ext1", date: "2027-01-20" }, { questionnaire: "ict.ext", date: "2027-01-25" }] },
  { sessionId: "today", label: "اليوم", exams: [{ questionnaire: "ict.alt", date: "2026-12-02" }, { questionnaire: "history.alt", date: "2026-12-01" }] }
];

let p, cohortId, secret;
/** Three students in three states: s101 with a plan and gaps, s102 complete in the major, s201 with a grade and no plan. */
async function ready() {
  await activateSeedRules(p, cohortId, withMagen);
  const settings = (await call(rules, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.settings;
  expect((await call(rules, p, CARMEL, { action: "sessions-save", body: { cohortId, expectedRev: settings.rev, sessions: SESSIONS } })).status).toBe(200);
  await enter(p, cohortId, "s101", [
    { kind: "plan.set", trackId: "ict", subjects: ["ict", "history"], schoolItemsDone: [] },
    grade("ict.ext", 80, { sessionId: "summer-2026" }), status("history.ext1", "not_taken", { magen: 70 }), grade("history.alt", 90), grade("math.35381", 85),
    { kind: "estimate.set", estimate: "slim" }, { kind: "note.set", staffNote: NOTE }
  ]);
  await enter(p, cohortId, "s102", [{ kind: "plan.set", trackId: "ict", subjects: ["ict", "history"], schoolItemsDone: ["community"] },
    grade("ict.ext", 97), grade("ict.alt", 99), grade("history.ext1", 90), grade("history.ext2", 88), grade("history.alt", 95)]);
  await enter(p, cohortId, "s201", [grade("ict.ext", 41), grade("ict.ext", 30)]);
}
beforeEach(async () => { p = platform(); ({ cohortId, secret } = await cohortWithCoordinator(p)); });

describe("BGR7 — the report is the students' own cards, counted", () => {
  it("each row is that student's card: status, reasons, units, standings, finals and required grades — and the coordinator's card agrees", async () => {
    await ready();
    const report = await reportOf(p, CARMEL, LAYER(cohortId));
    expect(report.students.map(s => [s.studentId, s.displayName, s.classId])).toEqual([["s101", "طالب تجريبي 101", "cA"], ["s102", "طالب تجريبي 102", "cA"], ["s201", "طالب تجريبي 201", "cB"]]);
    for (const row of report.students) {
      const card = await studentCard(p, row.studentId);
      expect([row.studentId, row.status, row.reasons, row.units, row.fiveUnitSubjects, row.track]).toEqual([row.studentId, card.certificate.status, card.certificate.reasons, card.certificate.units, card.certificate.fiveUnitSubjects, card.track]);
      expect(row.subjects).toEqual(card.subjects.map(s => ({ subjectId: s.subjectId, standing: s.standing, final: s.final, required: s.required })));
      const staff = (await call(records, p, CARMEL, { query: { ...LAYER(cohortId), studentId: row.studentId } })).jsonBody;
      expect([row.status, row.estimate, row.estimateDisagrees]).toEqual([staff.results.certificate.status, staff.record.estimate, staff.results.estimateDisagrees]);
      for (const s of row.subjects) expect([s.subjectId, s.standing, s.final]).toEqual([s.subjectId, staff.results.subjects[s.subjectId].standing, staff.results.subjects[s.subjectId].final]);
    }
    // Three students, three states — and the numbers a reader can check by eye.
    const [a, b, c] = report.students;
    expect([a.status, b.status, c.status]).toEqual(["missing", "eligible", "missing"]);
    expect([a.estimate, a.estimateDisagrees, b.estimate, b.estimateDisagrees]).toEqual(["slim", true, null, false]);
    expect(b.subjects).toEqual([{ subjectId: "history", standing: "passed", final: 91, required: { kind: "complete", final: 91, reached: true } }, { subjectId: "ict", standing: "passed", final: 98, required: { kind: "complete", final: 98, reached: true } }]);
    expect(c.subjects).toEqual([]);
    expect(a.schoolItemsOpen).toEqual(["community"]);
    expect(b.schoolItemsOpen).toEqual([]);
  });

  it("the grade that counts in each questionnaire: a number only when it counts — a missing one is a state, never a zero", async () => {
    await ready();
    const report = await reportOf(p, CARMEL, LAYER(cohortId));
    const [a, b, c] = report.students;
    expect(a.grades).toEqual({
      "ict.ext": { state: "counted", gradeMilli: 80000, missingReason: null }, "ict.alt": { state: "missing", gradeMilli: null, missingReason: "not_taken" },
      "history.ext1": { state: "missing", gradeMilli: null, missingReason: "not_taken" }, "history.ext2": { state: "missing", gradeMilli: null, missingReason: "not_taken" },
      "history.alt": { state: "counted", gradeMilli: 90000, missingReason: null }, "math.35381": { state: "counted", gradeMilli: 85000, missingReason: null }
    });
    expect(Object.values(b.grades).every(g => g.state === "counted" && Number.isInteger(g.gradeMilli))).toBe(true);
    // s201 has no plan: the recorded grade is still listed (the higher attempt counts), under no subject.
    expect(c.grades).toEqual({ "ict.ext": { state: "counted", gradeMilli: 41000, missingReason: null } });
    expect(new Set(report.questionnaires.map(q => q.key))).toEqual(new Set(["ict.ext", "ict.alt", "history.ext1", "history.ext2", "history.alt", "math.35381"]));
    expect(JSON.stringify(report)).not.toMatch(/"gradeMilli":0[,}]/);
  });

  it("the counts are counts of those rows: by status for the layer and per class, and per subject by standing", async () => {
    await ready();
    const report = await reportOf(p, CARMEL, LAYER(cohortId));
    expect(report.totals).toEqual({ students: 3, byStatus: { eligible: 1, missing: 2, at_risk: 0, impossible: 0, needs_decision: 0, other: 0 } });
    expect(report.classes).toEqual([
      { classId: "cA", name: "يب 01 تجريبي", students: 2, byStatus: { eligible: 1, missing: 1, at_risk: 0, impossible: 0, needs_decision: 0, other: 0 } },
      { classId: "cB", name: "يب 02 تجريبي", students: 1, byStatus: { eligible: 0, missing: 1, at_risk: 0, impossible: 0, needs_decision: 0, other: 0 } }
    ]);
    expect(report.subjects.map(s => [s.subjectId, s.units, s.taking, s.byStanding])).toEqual([
      ["history", 2, 2, { passed: 1, failed: 0, open: 1, unreachable: 0, needsDecision: 0, invalid: 0, other: 0 }],
      ["ict", 5, 2, { passed: 1, failed: 0, open: 1, unreachable: 0, needsDecision: 0, invalid: 0, other: 0 }]
    ]);
    // Counted from the rows themselves, whatever the data.
    for (const key of Object.keys(report.totals.byStatus)) expect([key, report.totals.byStatus[key]]).toEqual([key, report.students.filter(s => s.status === key).length]);
    for (const subject of report.subjects) {
      const taking = report.students.flatMap(s => s.subjects).filter(s => s.subjectId === subject.subjectId);
      expect([subject.subjectId, subject.taking]).toEqual([subject.subjectId, taking.length]);
      for (const standing of Object.keys(subject.byStanding)) expect([standing, subject.byStanding[standing]]).toEqual([standing, taking.filter(s => s.standing === standing).length]);
    }
    expect([report.passMark, report.today, report.schoolItems]).toEqual([55, "2026-12-02", [{ itemId: "community", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" } }]]);
  });

  it("the exams ahead: who still has no countable grade in each, dated today or later, with what their subject asks — the student's own list", async () => {
    await ready();
    const report = await reportOf(p, CARMEL, LAYER(cohortId));
    expect(report.exams.map(e => [e.date, e.session, e.questionnaire, e.students.map(s => s.studentId)])).toEqual([
      ["2026-12-02", "اليوم", "ict.alt", ["s101"]], ["2027-01-20", "شتاء 2027", "history.ext1", ["s101"]], ["2027-01-22", "شتاء 2027", "history.ext2", ["s101"]]
    ]);
    const card = await studentCard(p, "s101");
    expect(report.exams.map(e => ({ date: e.date, session: e.session, questionnaire: e.questionnaire, labels: e.labels, codes: e.codes, magen: e.students[0].magen, subjects: e.students[0].subjects })))
      .toEqual(card.exams.map(e => ({ ...e, subjects: e.subjects.map(s => ({ subjectId: s.subjectId, required: s.required })) })));
    expect(report.exams[1].students[0]).toEqual({ studentId: "s101", magen: 70, subjects: [{ subjectId: "history", required: card.subjects.find(s => s.subjectId === "history").required }] });
    // A grade entered for the questionnaire takes the student off that exam; an exam of yesterday is never listed.
    await enter(p, cohortId, "s101", [grade("ict.alt", 75)]);
    const after = await reportOf(p, CARMEL, LAYER(cohortId));
    expect(after.exams.map(e => e.questionnaire)).toEqual(["history.ext1", "history.ext2"]);
    // «today» is the server's day: hours later it is still today's list, and the exam of yesterday (12-01) is never in it.
    p.clock.t += 3 * 3600e3;
    expect([(await reportOf(p, CARMEL, LAYER(cohortId))).today, after.exams.some(e => e.date < "2026-12-02")]).toEqual(["2026-12-02", false]);
    // The next day (a new session, a new second factor): the ict.alt grade is deleted again, yet the exam of 12-02 has passed —
    // it is not «ahead» any more. «today» is the server's clock, never a fixed day.
    p.clock.t = T0 + 24 * 3600e3;
    p.session[CARMEL] = newTeacherSessionId();
    p.token[CARMEL] = recordedManagedToken(p.mem, { accountId: CARMEL, sid: p.session[CARMEL], authVersion: 1 }, { nowMs: p.clock.t }).token;
    expect((await stepUp(p, secret)).status).toBe(200);
    const stored = p.mem.getJson(recordName(cohortId, "s101"));
    const attempt = stored.grades["ict.alt"].find(x => !x.deleted);
    expect((await call(records, p, CARMEL, { action: "delete-grade", body: { cohortId, studentId: "s101", expectedRev: stored.rev, questionnaire: "ict.alt", attemptId: attempt.attemptId } })).status).toBe(200);
    const tomorrow = await reportOf(p, CARMEL, LAYER(cohortId));
    expect([tomorrow.today, tomorrow.exams.map(e => e.date + " " + e.questionnaire)]).toEqual(["2026-12-03", ["2027-01-20 history.ext1", "2027-01-22 history.ext2"]]);
  });

  it("with `cards`, each student's card is exactly what the student's own screen is given — nothing more", async () => {
    await ready();
    const plain = await reportOf(p, ALIA, HOME(cohortId));
    expect(plain.students.every(s => !("card" in s))).toBe(true);
    const report = await reportOf(p, ALIA, { ...HOME(cohortId), cards: "1" });
    for (const row of report.students) {
      const own = await studentCard(p, row.studentId);
      const { cohort, className, ...card } = own;
      expect([row.studentId, row.card]).toEqual([row.studentId, card]);
      expect([cohort.label, className]).toEqual(["طبقة خريجي 2027 (تجريبية)", "يب 01 تجريبي"]);
    }
    expect(JSON.stringify(report.students.map(s => s.card))).not.toContain("estimate");
    for (const flag of ["0", "true", "yes", ""]) expect((await reportOf(p, ALIA, { ...HOME(cohortId), cards: flag })).students.every(s => !("card" in s))).toBe(true);
  });

  it("a report never carries the staff note, who entered a grade, a deleted attempt, an identity number or anything of the account", async () => {
    await ready();
    const stored = p.mem.getJson(recordName(cohortId, "s201"));
    const attempt = stored.grades["ict.ext"].find(a => a.exam === 30);
    expect((await call(records, p, CARMEL, { action: "delete-grade", body: { cohortId, studentId: "s201", expectedRev: stored.rev, questionnaire: "ict.ext", attemptId: attempt.attemptId } })).status).toBe(200);
    const record = p.mem.getJson(recordName(cohortId, "s101"));
    p.mem.setJson(recordName(cohortId, "s101"), { ...record, futureField: "FUTURE-CANARY", grades: { ...record.grades, "ict.ext": record.grades["ict.ext"].map(a => ({ ...a, futureAttemptField: "FUTURE-CANARY" })) } });
    for (const query of [LAYER(cohortId), { ...LAYER(cohortId), cards: "1" }, { ...LAYER(cohortId), identity: "1", identityNumber: "1" }]) {
      const r = await call(reports, p, CARMEL, { query });
      const text = JSON.stringify(r.jsonBody);
      for (const canary of [NOTE, "CANARY", "staffNote", "enteredBy", "enteredAt", "deletedBy", "attemptId", "changeKeys", "identityNumber", "000000101", "000000201", "passwordHash", "ownerId", ALIA, BASIL, CARMEL, NAMES[ALIA], "\"rev\"", "\"source\"", "\"exam\":30"]) expect([JSON.stringify(query), canary, text.includes(canary)]).toEqual([JSON.stringify(query), canary, false]);
    }
    const report = await reportOf(p, CARMEL, LAYER(cohortId));
    expect(Object.keys(report).sort()).toEqual(["classes", "exams", "passMark", "questionnaires", "schoolItems", "students", "subjects", "today", "totals"]);
    for (const row of report.students) expect(Object.keys(row).sort()).toEqual(["classId", "displayName", "estimate", "estimateDisagrees", "fiveUnitSubjects", "grades", "reasons", "schoolItemsOpen", "status", "studentId", "subjects", "track", "units"]);
    expect([...keysOf(report)].filter(k => /note|enteredBy|identity|attemptId|rev$|source|deleted/i.test(k))).toEqual([]);
    // The library that builds it spreads nothing stored, and computes no grade.
    const source = readFileSync(join(SRC, "lib", "bagrut", "report.js"), "utf8").replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(source.match(/\.\.\.[A-Za-z_.]+\(?/g)).toEqual(["...zeros(", "...zeros(", "...zeros(", "...examIndex.values(", "...bySubject.get("]);
    expect(source.match(/identityNumber/g)).toHaveLength(2);   // the one line: `if (options.identity === true) row.identityNumber = String(s.identityNumber …)`
    expect(/if \(options\.identity === true\) row\.identityNumber = String\(s\.identityNumber/.test(source)).toBe(true);
    expect(/staffNote|enteredBy|Math\.|[^*/]\/ ?\d|\* ?\d/.test(source)).toBe(false);
  });
});

describe("BGR7 — who reads which class", () => {
  it("a coordinator reads the layer, a homeroom teacher her class only; another class, a teacher without a scope and a session without the factor are refused", async () => {
    await ready();
    const before = snapshot(p.mem);
    const layer = await call(reports, p, CARMEL, { query: LAYER(cohortId) });
    expect([layer.status, layer.headers["Cache-Control"], layer.jsonBody.via, layer.jsonBody.cohort, layer.jsonBody.report.classes.map(c => c.classId)]).toEqual([200, "no-store", "layer", { cohortId, label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027 }, ["cA", "cB"]]);
    const hers = await call(reports, p, ALIA, { query: HOME(cohortId) });
    expect([hers.status, hers.jsonBody.via, hers.jsonBody.report.students.map(s => s.studentId), hers.jsonBody.report.totals.students]).toEqual([200, "homeroom", ["s101", "s102"], 2]);
    expect(JSON.stringify(hers.jsonBody)).not.toMatch(/s201|cB|يب 02/);
    expect((await call(reports, p, BASIL, { query: HOME(cohortId, "cB") })).jsonBody.report.students.map(s => s.studentId)).toEqual(["s201"]);
    for (const [who, query] of [[ALIA, HOME(cohortId, "cB")], [BASIL, HOME(cohortId, "cA")], [ALIA, LAYER(cohortId)], [DANA, LAYER(cohortId)], [DANA, HOME(cohortId)], [CARMEL, HOME(cohortId)],
      [CARMEL, { cohortId, scope: "" }], [CARMEL, { cohortId: "bc_00000000000000ff", scope: "layer" }], [CARMEL, { scope: "layer" }], [ALIA, { ...HOME(cohortId), classId: "../cA" }]]) {
      const r = await call(reports, p, who, { query });
      expect([who, JSON.stringify(query), r.status, r.jsonBody.code, r.jsonBody.report]).toEqual([who, JSON.stringify(query), 404, "BAGRUT_NOT_FOUND", undefined]);
    }
    expect(snapshot(p.mem)).toBe(before);   // refusals and reports alike wrote nothing
    // A new session of the coordinator has not passed the second factor: no layer report.
    p.signIn(CARMEL);
    const fresh = await call(reports, p, CARMEL, { query: LAYER(cohortId) });
    expect([fresh.status, fresh.jsonBody.code, fresh.jsonBody.report]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED", undefined]);
  });

  it("`onlyClass` narrows a layer to one of its own classes — never to a class outside the scope", async () => {
    await ready();
    const narrowed = await reportOf(p, CARMEL, { ...LAYER(cohortId), onlyClass: "cB" });
    expect([narrowed.classes.map(c => c.classId), narrowed.students.map(s => s.studentId), narrowed.totals.students]).toEqual([["cB"], ["s201"], 1]);
    expect(JSON.stringify(narrowed)).not.toMatch(/s101|s102/);
    expect((await reportOf(p, ALIA, { ...HOME(cohortId), onlyClass: "cA" })).students).toHaveLength(2);
    p.mem.setJson("platform/classes/cZ.json", { schemaVersion: 1, classId: "cZ", name: "صف خارج الطبقة", ownerId: ALIA, studentIds: ["s901"] });
    p.mem.setJson(userName("s901"), { schemaVersion: 3, role: "student", userId: "s901", displayName: "طالب تجريبي 901", classId: "cZ", ownerId: ALIA });
    for (const [who, query] of [[ALIA, { ...HOME(cohortId), onlyClass: "cB" }], [CARMEL, { ...LAYER(cohortId), onlyClass: "cZ" }], [ALIA, { ...HOME(cohortId), onlyClass: "cZ" }], [CARMEL, { ...LAYER(cohortId), onlyClass: "../cA" }]]) {
      const r = await call(reports, p, who, { query });
      expect([who, query.onlyClass, r.status, r.jsonBody.code, JSON.stringify(r.jsonBody).includes("901")]).toEqual([who, query.onlyClass, 404, "BAGRUT_NOT_FOUND", false]);
    }
  });

  it("without a session, with a student's or the owner's token: 401 — and nothing else than a report is served here", async () => {
    await ready();
    const bare = (headers, extra = {}) => reports({ method: "GET", url: "https://x.invalid/api/bagrut-reports?" + new URLSearchParams(LAYER(cohortId)), params: { action: "" }, query: new URLSearchParams(LAYER(cohortId)), headers: { get: k => headers[String(k).toLowerCase()] ?? null }, json: async () => ({}), ...extra }, p.deps);
    for (const headers of [{}, { "x-builder-token": "not-a-token" }, { "x-builder-token": tokenOf(p, "s101") }, { "x-student-token": tokenOf(p, "s101") }, { authorization: "Bearer " + tokenOf(p, "s101") }, { "x-builder-token": p.owner }, { "x-owner-token": p.owner }]) {
      const r = await bare(headers);
      expect([JSON.stringify(Object.keys(headers)), r.status, JSON.stringify(r.jsonBody).includes("s101")]).toEqual([JSON.stringify(Object.keys(headers)), 401, false]);
    }
    for (const [method, action] of [["GET", "export"], ["GET", "x"], ["POST", ""], ["POST", "save"], ["POST", "report"], ["PUT", ""], ["DELETE", "export"]]) {
      const r = await call(reports, p, CARMEL, { method, action, body: method === "GET" ? null : { cohortId }, query: LAYER(cohortId) });
      expect([method, action, r.status, r.jsonBody.report]).toEqual([method, action, 404, undefined]);
    }
  });

  it("in the enforce mode the reports ask their own capability: the earlier presets do not carry it, the new versions do", async () => {
    await ready();
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const give = (accountId, presetId, version) => {
      const { revision } = buildRevision({ accountId, presetId, presetVersion: version, createdBy: "owner:" + OWNER_ID });
      p.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      p.mem.setJson(teacherAccountName(accountId), { ...p.mem.getJson(teacherAccountName(accountId)), accessRevisionId: revision.revisionId, accessPreset: { id: presetId, version } });
    };
    for (const version of [1, 2]) {
      give(CARMEL, "bagrut-layer-coordinator", version);
      const r = await call(reports, p, CARMEL, { query: LAYER(cohortId) });
      expect([version, r.status, r.jsonBody.code, r.jsonBody.report]).toEqual([version, 403, "CAPABILITY_DENIED", undefined]);
      expect((await call(reports, p, CARMEL, { action: "export", body: { cohortId } })).jsonBody.code).toBe("CAPABILITY_DENIED");
      expect((await call(records, p, CARMEL, { query: LAYER(cohortId) })).status).toBe(200);   // what the account had, it keeps
    }
    give(CARMEL, "bagrut-layer-coordinator", 3);
    expect((await call(reports, p, CARMEL, { query: LAYER(cohortId) })).status).toBe(200);
    give(ALIA, "bagrut-homeroom-teacher", 1);
    expect((await call(reports, p, ALIA, { query: HOME(cohortId) })).jsonBody.code).toBe("CAPABILITY_DENIED");
    give(ALIA, "bagrut-homeroom-teacher", 2);
    expect((await call(reports, p, ALIA, { query: HOME(cohortId) })).status).toBe(200);
    // The capability opens nothing by itself: with it, the scope still decides.
    expect((await call(reports, p, ALIA, { query: HOME(cohortId, "cB") })).status).toBe(404);
    expect((await call(reports, p, ALIA, { query: LAYER(cohortId) })).status).toBe(404);
    expect((await call(reports, p, ALIA, { action: "export", body: { cohortId } })).status).toBe(404);
  });
});

describe("BGR7 — the coordinator's export: the only way an identity number leaves in a list", () => {
  const events = () => p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => e.action === "bagrut.report.exported");
  it("the layer coordinator, with a second factor of the last 10 minutes; recorded before anything is read, with no value in the record", async () => {
    await ready();
    const before = snapshot(p.mem, READS);
    const r = await call(reports, p, CARMEL, { action: "export", body: { cohortId } });
    expect([r.status, r.headers["Cache-Control"], r.jsonBody.via]).toEqual([200, "no-store", "layer"]);
    expect(r.jsonBody.report.students.map(s => [s.studentId, s.identityNumber])).toEqual([["s101", "000000101"], ["s102", "000000102"], ["s201", "000000201"]]);
    const plain = await reportOf(p, CARMEL, LAYER(cohortId));
    expect(r.jsonBody.report.students.map(({ identityNumber: _n, ...row }) => row)).toEqual(plain.students);
    expect(snapshot(p.mem, READS)).toBe(before);   // nothing but the audit record was written
    expect(events().map(e => [e.actor, e.targetType, e.targetId, e.details])).toEqual([[CARMEL, "bagrut-cohort", cohortId, { classes: 2, identity: true }]]);
    expect(JSON.stringify(events())).not.toMatch(/0000001\d\d|0000002\d\d|s1\d\d|s2\d\d|طالب تجريبي/);
    // The export is the staff's report with the numbers: never the cards, never the note; `onlyClass` and `cards` are not its parameters.
    const asked = await call(reports, p, CARMEL, { action: "export", body: { cohortId, cards: "1", onlyClass: "cB", scope: "homeroom", classId: "cA" }, query: { cards: "1", onlyClass: "cB" } });
    expect([asked.jsonBody.report.students.length, asked.jsonBody.report.students.some(s => "card" in s), JSON.stringify(asked.jsonBody).includes(NOTE)]).toEqual([3, false, false]);
    // After the 10 minutes the 4-hour factor still reads the report, but does not export.
    p.clock.t += SENSITIVE_WINDOW_MS;
    const late = await call(reports, p, CARMEL, { action: "export", body: { cohortId } });
    expect([late.status, late.jsonBody.code, late.jsonBody.report, events().length]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED", undefined, 2]);
    expect((await call(reports, p, CARMEL, { query: LAYER(cohortId) })).status).toBe(200);
    await stepUp(p, secret);
    expect((await call(reports, p, CARMEL, { action: "export", body: { cohortId } })).status).toBe(200);
    expect(events().length).toBe(3);
    expect(STEP_UP_WINDOW_MS).toBeGreaterThan(SENSITIVE_WINDOW_MS);
  });

  it("a homeroom teacher, a teacher without a scope and another cohort's id are answered «does not exist»: no number, no record of an export", async () => {
    await ready();
    for (const [who, body] of [[ALIA, { cohortId }], [ALIA, { cohortId, scope: "homeroom", classId: "cA" }], [BASIL, { cohortId }], [DANA, { cohortId }], [CARMEL, { cohortId: "bc_00000000000000ff" }], [CARMEL, {}]]) {
      const r = await call(reports, p, who, { action: "export", body });
      expect([who, r.status, r.jsonBody.code, JSON.stringify(r.jsonBody).includes("000000")]).toEqual([who, 404, "BAGRUT_NOT_FOUND", false]);
    }
    expect(events()).toEqual([]);
  });

  it("an export that cannot be recorded does not happen: 503, no student read, no number", async () => {
    await ready();
    const read = [];
    const deps = { ...p.deps, recordAuditEventStrict: async () => { throw new Error("audit down"); }, downloadJsonOrNull: async (container, name) => { read.push(name); return storage.downloadJsonOrNull(container, name); } };
    const r = await reports(req({ method: "POST", action: "export", body: { cohortId }, token: p.token[CARMEL] }), deps);
    expect([r.status, r.jsonBody.code, r.headers["Retry-After"], r.jsonBody.report, JSON.stringify(r.jsonBody).includes("000000")]).toEqual([503, "AUDIT_UNAVAILABLE", "5", undefined, false]);
    expect(read.filter(n => n.startsWith("platform/users/s"))).toEqual([]);
    expect(events()).toEqual([]);
  });
});

describe("BGR7 — the owner reads a layer through an owner route", () => {
  it("the owner's report is the coordinator's report; it needs a recent step-up, and a teacher's or a student's token never reaches it", async () => {
    await ready();
    const before = snapshot(p.mem);
    const r = await ownerReq(p, { query: { cohortId } });
    expect([r.status, r.headers["Cache-Control"], r.jsonBody.cohort]).toEqual([200, "no-store", { cohortId, label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027 }]);
    expect(r.jsonBody.report).toEqual(await reportOf(p, CARMEL, LAYER(cohortId)));
    const text = JSON.stringify(r.jsonBody);
    for (const canary of [NOTE, "identityNumber", "000000101", "enteredBy", "staffNote", "\"card\""]) expect([canary, text.includes(canary)]).toEqual([canary, false]);
    expect(snapshot(p.mem)).toBe(before);
    for (const [token, header] of [[p.token[CARMEL], "x-owner-token"], [p.token[CARMEL], "x-builder-token"], [tokenOf(p, "s101"), "x-owner-token"], [tokenOf(p, "s101"), "x-student-token"], ["", "x-owner-token"], ["not-a-token", "x-owner-token"]]) {
      const refused = await ownerReq(p, { query: { cohortId }, token, header });
      expect([header, refused.status, refused.jsonBody.report]).toEqual([header, 401, undefined]);
    }
    expect([(await ownerReq(p, { query: { cohortId: "bc_00000000000000ff" } })).status, (await ownerReq(p, { query: { cohortId: "../x" } })).status, (await ownerReq(p, { query: {} })).status, (await ownerReq(p, { query: { cohortId }, action: "reports" })).status]).toEqual([404, 400, 400, 404]);
    // The step-up window passed: the owner is asked again before a grade is shown.
    const sid = "c".repeat(32);
    p.mem.setJson(ownerSessionName(sid), { ...p.mem.getJson(ownerSessionName(sid)), stepUpAtMs: p.clock.t - 3600e3 });
    const asked = await ownerReq(p, { query: { cohortId } });
    expect([asked.status, asked.jsonBody.code, asked.jsonBody.report]).toEqual([403, "STEP_UP_REQUIRED", undefined]);
  });

  it("a layer without active rules answers `report: null`; a homeroom removed by the owner leaves the report at the next request", async () => {
    const empty = await ownerReq(p, { query: { cohortId } });
    expect([empty.status, empty.jsonBody.report, empty.jsonBody.ruleSetId]).toEqual([200, null, null]);
    expect((await call(reports, p, CARMEL, { query: LAYER(cohortId) })).jsonBody).toMatchObject({ ok: true, report: null, ruleSetId: null });
    expect((await call(reports, p, CARMEL, { action: "export", body: { cohortId } })).jsonBody).toMatchObject({ ok: true, report: null });
    expect(p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n).action)).not.toContain("bagrut.report.exported");   // nothing was taken out
    await ready();
    expect((await ownerReq(p, { query: { cohortId } })).jsonBody.report.classes.map(c => c.classId)).toEqual(["cA", "cB"]);
    // A homeroom the cohort still lists but whose pointer no longer names it is not a homeroom of the layer: for the owner as for the coordinator.
    const pointer = "platform/bagrut/homerooms/cB.json";
    const kept = p.mem.getJson(pointer);
    p.mem.setJson(pointer, { ...kept, cohortId: "bc_00000000000000ff" });
    expect((await ownerReq(p, { query: { cohortId } })).jsonBody.report.classes.map(c => c.classId)).toEqual(["cA"]);
    expect((await reportOf(p, CARMEL, LAYER(cohortId))).classes.map(c => c.classId)).toEqual(["cA"]);
    p.mem.setJson(pointer, kept);
    expect((await ownerReq(p, { query: { cohortId } })).jsonBody.report.classes.map(c => c.classId)).toEqual(["cA", "cB"]);
    expect((await own(p, "remove-homeroom", { cohortId, classId: "cB" })).status).toBe(200);
    expect((await ownerReq(p, { query: { cohortId } })).jsonBody.report.students.map(s => s.studentId)).toEqual(["s101", "s102"]);
    expect((await reportOf(p, CARMEL, LAYER(cohortId))).students.map(s => s.studentId)).toEqual(["s101", "s102"]);
    expect((await call(reports, p, BASIL, { query: HOME(cohortId, "cB") })).status).toBe(404);
  });
});

describe("BGR7 — failing closed, and reading a layer with bounded parallel reads", () => {
  it("a storage error or an unreadable document is a 503 — never an empty report, never a student without grades", async () => {
    await ready();
    const failing = prefix => ({ ...p.deps, downloadJsonOrNull: async (container, name) => { if (name.startsWith(prefix)) throw new Error("storage down"); return storage.downloadJsonOrNull(container, name); } });
    for (const prefix of ["platform/bagrut/cohorts/", "platform/classes/", "platform/users/s", settingsName(cohortId), "platform/bagrut/data/" + cohortId + "/rulesets/"]) {
      resetRulesCache();
      for (const run of [() => reports(req({ token: p.token[CARMEL], query: LAYER(cohortId) }), failing(prefix)), () => ownerBagrut({ ...req({ owner: p.owner, query: { cohortId } }), params: { action: "report" } }, failing(prefix))]) {
        const r = await run();
        expect([prefix, r.status, r.jsonBody.report, r.headers["Retry-After"]]).toEqual([prefix, 503, undefined, "5"]);
      }
    }
    resetRulesCache();
    const record = p.mem.getJson(recordName(cohortId, "s102"));
    for (const broken of [{ ...record, grades: "unreadable" }, { ...record, studentId: "s101" }, { ...record, rev: "3" }]) {
      p.mem.setJson(recordName(cohortId, "s102"), broken);
      for (const r of [await call(reports, p, CARMEL, { query: LAYER(cohortId) }), await call(reports, p, ALIA, { query: HOME(cohortId) }), await ownerReq(p, { query: { cohortId } }), await call(records, p, CARMEL, { query: LAYER(cohortId) })]) expect([r.status, r.jsonBody.report, r.jsonBody.homerooms]).toEqual([503, undefined, undefined]);
    }
    p.mem.setJson(recordName(cohortId, "s102"), record);
    expect((await call(reports, p, BASIL, { query: HOME(cohortId, "cB") })).status).toBe(200);
    const ruleSetId = p.mem.getJson(settingsName(cohortId)).ruleSetId;
    p.mem.setJson(ruleSetName(cohortId, ruleSetId), { schemaVersion: 1, ruleSetId, rules: "unreadable" });
    resetRulesCache();
    expect((await call(reports, p, CARMEL, { query: LAYER(cohortId) })).status).toBe(503);
  });

  it("a layer's records are read a bounded number at a time, each once — and the class table's answer is what it was", async () => {
    await ready();
    // A layer of 40 more students in cB, each with a record.
    const ids = Array.from({ length: 40 }, (_, i) => "s3" + String(i).padStart(2, "0"));
    for (const id of ids) p.mem.setJson(userName(id), { schemaVersion: 3, role: "student", userId: id, displayName: "طالب تجريبي " + id.slice(1), classId: "cB", ownerId: BASIL, identityNumber: "0000" + id.slice(1) });
    p.mem.setJson("platform/classes/cB.json", { ...p.mem.getJson("platform/classes/cB.json"), studentIds: ["s201", ...ids] });
    for (const id of ids.slice(0, 5)) await enter(p, cohortId, id, [grade("ict.ext", 60)], BASIL);
    let inFlight = 0, peak = 0;
    const seen = [];
    const inner = p.mem.container;
    const slow = { ...inner, getBlobClient: name => { const client = inner.getBlobClient(name); return { ...client, download: async (...a) => { inFlight += 1; peak = Math.max(peak, inFlight); seen.push(name); await new Promise(r => setTimeout(r, 2)); try { return await client.download(...a); } finally { inFlight -= 1; } } }; } };
    const deps = { ...p.deps, getContainer: () => slow };
    const limit = storage.getReadConcurrency();
    const r = await reports(req({ token: p.token[CARMEL], query: LAYER(cohortId) }), deps);
    expect([r.status, r.jsonBody.report.totals.students, r.jsonBody.report.classes.map(c => c.students)]).toEqual([200, 43, [2, 41]]);
    const recordReads = seen.filter(n => n.includes("/students/"));
    expect([recordReads.length, new Set(recordReads).size]).toEqual([43, 43]);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(limit);
    // One after another (a limit of 1) gives the very same report.
    try {
      storage.setReadConcurrency(1);
      inFlight = 0; peak = 0;
      const serial = await reports(req({ token: p.token[CARMEL], query: LAYER(cohortId) }), deps);
      expect(peak).toBe(1);
      expect(serial.jsonBody).toEqual(r.jsonBody);
    } finally { storage.setReadConcurrency(limit); }
    // The class table (BGR3) reads the same way now, and answers what it answered: every student with the stored record and the engine's results.
    const table = await call(records, p, CARMEL, { query: LAYER(cohortId) });
    expect([table.status, table.jsonBody.homerooms.map(h => h.students.length)]).toEqual([200, [2, 41]]);
    for (const room of table.jsonBody.homerooms) for (const s of room.students) {
      const stored = p.mem.getJson(recordName(cohortId, s.userId));
      expect([s.userId, s.record.rev, Object.keys(s.record.grades).sort(), s.results.certificate.status]).toEqual([s.userId, stored ? stored.rev : 0, stored ? Object.keys(stored.grades).sort() : [], r.jsonBody.report.students.find(x => x.studentId === s.userId).status]);
      expect(Object.keys(s).sort()).toEqual(["classId", "displayName", "record", "results", "userId"]);
    }
  });

  it("reading a report writes nothing; the routes that read can write nothing but the export's audit record", async () => {
    await ready();
    const before = snapshot(p.mem);
    for (const [who, query] of [[CARMEL, LAYER(cohortId)], [CARMEL, { ...LAYER(cohortId), cards: "1", onlyClass: "cA" }], [ALIA, HOME(cohortId)], [BASIL, HOME(cohortId, "cB")], [DANA, LAYER(cohortId)]]) await call(reports, p, who, { query });
    await ownerReq(p, { query: { cohortId } });
    expect(snapshot(p.mem)).toBe(before);
    const strip = name => readFileSync(join(SRC, ...name), "utf8").replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const route = strip(["functions", "bagrut-reports.js"]);
    expect(/upload|deleteBlob|mutateJson|saveStudent|setJson/.test(route)).toBe(false);
    expect(route.match(/recordAuditEventStrict\)\(container/g)).toHaveLength(1);
    expect(/upload|deleteBlob|mutateJson|saveStudent|audit/i.test(strip(["lib", "bagrut", "report.js"]))).toBe(false);
    for (const file of [["functions", "bagrut-reports.js"], ["lib", "bagrut", "report.js"]]) expect([file.join("/"), /anthropic|openai|ai-client|teacher-analytics-ai|\/ai\//i.test(strip(file))]).toEqual([file.join("/"), false]);
  });
});

describe("BGR23 — «today» is the school's calendar day (Asia/Jerusalem), never the UTC day", () => {
  it("at 00:30 at the school (22:30 UTC the evening before) yesterday's exam is behind — in the class report, the owner's report and the student's card", async () => {
    await ready();
    // 11:00 at the school on 12-02: the exam of 12-02 (ict.alt) is still ahead for s101.
    expect((await reportOf(p, ALIA, HOME(cohortId))).exams.map(e => e.date + " " + e.questionnaire)).toContain("2026-12-02 ict.alt");
    expect((await studentCard(p, "s101")).exams.map(e => e.questionnaire)).toContain("ict.alt");
    // 2026-12-02 22:30 UTC is 2026-12-03 00:30 in Asia/Jerusalem (UTC+2 in winter): the UTC date is still 12-02.
    p.clock.t = Date.UTC(2026, 11, 2, 22, 30);
    p.session[ALIA] = newTeacherSessionId();                       // a session of that evening (the morning's has expired)
    p.token[ALIA] = recordedManagedToken(p.mem, { accountId: ALIA, sid: p.session[ALIA], authVersion: 1 }, { nowMs: p.clock.t }).token;
    const report = await reportOf(p, ALIA, HOME(cohortId));
    expect([report.today, report.exams.map(e => e.date + " " + e.questionnaire)]).toEqual(["2026-12-03", ["2027-01-20 history.ext1", "2027-01-22 history.ext2"]]);
    expect((await studentCard(p, "s101")).exams.map(e => e.date)).toEqual(["2027-01-20", "2027-01-22"]);
    // The owner's reading, with a session and a step-up of that instant.
    const sid = "d".repeat(32);
    p.mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: p.clock.t, expiresAtMs: p.clock.t + 7200e3, stepUpAtMs: p.clock.t });
    const ownerToken = createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: p.clock.t }).token;
    const owned = await ownerReq(p, { query: { cohortId }, token: ownerToken });
    expect([owned.status, owned.jsonBody.report.today, owned.jsonBody.report.exams.some(e => e.date < "2026-12-03")]).toEqual([200, "2026-12-03", false]);
  });

  it("in summer (UTC+3) the school's day starts at 21:00 UTC; a minute before, it is still the UTC day", async () => {
    const { schoolToday } = cjs("../src/lib/bagrut/clock.js");
    expect([schoolToday(Date.UTC(2026, 5, 9, 20, 59)), schoolToday(Date.UTC(2026, 5, 9, 21, 0)), schoolToday(Date.UTC(2026, 11, 2, 21, 59)), schoolToday(Date.UTC(2026, 11, 2, 22, 0))])
      .toEqual(["2026-06-09", "2026-06-10", "2026-12-02", "2026-12-03"]);
  });
});

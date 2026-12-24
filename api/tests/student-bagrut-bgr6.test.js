// BGR6 — «بجروتي+»: «بطاقتي في البجروت», the student's own card (docs/enterprise-bagrut-bgr-plan.md §7, §8, §20; requirements R8, R9).
// Real handlers, an in-memory container, TEST data only (synthetic names and numbers).
//   R8  a student names nothing: every parameter is ignored; a teacher's or an owner's token is not a student's, and the reverse
//   R9  the answer never carries the manual estimate, the staff note or who entered a grade — by canaries and by an exact key list
//   and every result is the ENGINE's: the same finals and required grades as the coordinator's card, state after state
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIA, BASIL, CARMEL, NAMES, OWNER_ID, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: studentBagrut } = await import("../src/functions/student-bagrut.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: scopeRoute } = await import("../src/functions/bagrut-scope.js");
const { handler: imports } = await import("../src/functions/bagrut-import.js");
const { handler: mfaRoute } = await import("../src/functions/bagrut-mfa.js");
const { handler: ownerBagrut } = await import("../src/functions/owner-bagrut.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const { downloadJsonOrNull } = cjs("../src/lib/platform-storage.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { settingsName, ruleSetName, resetRulesCache } = cjs("../src/lib/bagrut/rulesets.js");
const { cohortDocName, homeroomPointerName } = cjs("../src/lib/bagrut/cohorts.js");
const { resolveStudentBagrut } = cjs("../src/lib/bagrut/scope.js");

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const NOTE = "ملاحظة-الطاقم-CANARY-7731";
const userName = id => "platform/users/" + id + ".json";

const call = (handler, p, who, { action = "", body = null, query = null } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] || who }), p.deps);
const LAYER = cohortId => ({ cohortId, scope: "layer" });
const HOME = (cohortId, classId = "cA") => ({ cohortId, scope: "homeroom", classId });
const grade = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, ...extra });
const status = (questionnaire, value, extra = {}) => ({ kind: "grade.set", questionnaire, status: value, exam: null, ...extra });
/** A homeroom teacher's (or the coordinator's) save of one student, at the record's current revision. */
async function enter(p, cohortId, studentId, ops, who = studentId === "s201" ? BASIL : ALIA) {
  const stored = p.mem.getJson(recordName(cohortId, studentId));
  const scope = who === CARMEL ? { scope: "layer" } : { scope: "homeroom", classId: who === BASIL ? "cB" : "cA" };
  const r = await call(records, p, who, { action: "save", body: { cohortId, ...scope, students: [{ studentId, expectedRev: stored ? stored.rev : 0, ops }] } });
  expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
}
const staffCard = async (p, cohortId, studentId) => (await call(records, p, CARMEL, { query: { ...LAYER(cohortId), studentId } })).jsonBody;

/** A request as a browser would send it: any headers, any query, any body, any route parameter. */
function studentReq({ headers = {}, query = null, method = "GET", body = {}, action = "" } = {}) {
  const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const url = new URL("https://x.invalid/api/student-bagrut" + (query ? "?" + new URLSearchParams(query) : ""));
  return { method, url: url.href, params: { action }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body };
}
const tokenOf = (p, studentId) => { const u = p.mem.getJson(userName(studentId)); return createStudentToken({ userId: studentId, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId }); };
const asStudent = (p, studentId, extra = {}, deps = {}) => studentBagrut(studentReq({ headers: { "x-student-token": tokenOf(p, studentId) }, ...extra }), { ...p.deps, ...deps });
const cardOf = async (p, studentId) => { const r = await asStudent(p, studentId); expect(r.status).toBe(200); return r.jsonBody.card; };

/** Every property name of a value, at any depth. */
function keysOf(value, out = new Set()) {
  if (Array.isArray(value)) value.forEach(v => keysOf(v, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { out.add(k); keysOf(v, out); }
  return out;
}

// The seed rules with: a magen on history.ext1 (the default 30%), and a track that asks for the major, history and Arabic.
const withMagen = seed => ({
  ...seed,
  questionnaires: seed.questionnaires.map(q => (q.key === "history.ext1" ? { ...q, magen: {} } : q)),
  tracks: [{ trackId: "ict", labels: { he: "מערכות תקשוב", ar: "أنظمة الاتصالات" }, slots: [
    { slotId: "major", labels: { he: "מגמה", ar: "التخصّص" }, anyOf: ["ict"] }, { slotId: "history", labels: { he: "היסטוריה" }, anyOf: ["history"] },
    { slotId: "arabic", labels: { he: "ערבית" }, anyOf: ["arabic3", "arabic5"] }] }],
  eligibility: { ...seed.eligibility, minUnits: 8, schoolItems: [{ itemId: "community", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" } }, { itemId: "sport", labels: { he: "חינוך גופני" } }] }
});
const SESSIONS = [
  { sessionId: "summer-2026", label: "صيف 2026", exams: [{ questionnaire: "history.ext2", date: "2026-06-10" }, { questionnaire: "ict.ext", date: "2026-06-20" }] },
  { sessionId: "winter-2027", label: "شتاء 2027", exams: [
    { questionnaire: "history.ext2", date: "2027-01-22" }, { questionnaire: "history.ext1", date: "2027-01-20" }, { questionnaire: "ict.ext", date: "2027-01-25" },
    { questionnaire: "arabic.literature", date: "2027-02-03" }, { questionnaire: "math.35381", date: "2027-02-10" }] },
  { sessionId: "today", label: "اليوم", exams: [{ questionnaire: "arabic.20271", date: "2026-12-02" }, { questionnaire: "arabic.20273", date: "2026-12-01" }] }
];

let p, cohortId;
/** The cohort with active rules and sessions, and s101's record: a plan, grades in several states, an estimate and a staff note. */
async function ready() {
  await activateSeedRules(p, cohortId, withMagen);
  const settings = (await call(rules, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.settings;
  expect((await call(rules, p, CARMEL, { action: "sessions-save", body: { cohortId, expectedRev: settings.rev, sessions: SESSIONS } })).status).toBe(200);
  await enter(p, cohortId, "s101", [
    { kind: "plan.set", trackId: "ict", subjects: ["arabic5", "ict", "history"], schoolItemsDone: ["community"] },
    grade("ict.ext", 80, { sessionId: "summer-2026" }),
    status("history.ext1", "not_taken", { magen: 70 }),
    grade("history.alt", 90),
    grade("arabic.grammar", 60),
    grade("math.35381", 85),
    { kind: "estimate.set", estimate: "slim" },
    { kind: "note.set", staffNote: NOTE }
  ]);
  await enter(p, cohortId, "s102", [{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }, grade("ict.ext", 97), grade("ict.alt", 99)]);
  await enter(p, cohortId, "s201", [grade("ict.ext", 41)]);
}
beforeEach(async () => { p = platform(); ({ cohortId } = await cohortWithCoordinator(p)); });

describe("BGR6 — R8: a student names nothing", () => {
  it("the card is the session's own student; every parameter, body and route parameter is ignored", async () => {
    await ready();
    const mine = await asStudent(p, "s101");
    expect([mine.status, mine.headers["Cache-Control"], mine.jsonBody.ok, mine.jsonBody.card.className]).toEqual([200, "no-store", true, "يب 01 تجريبي"]);
    const text = JSON.stringify(mine.jsonBody);
    for (const query of [{ studentId: "s102" }, { userId: "s102", student: "s102", sub: "s102" }, { cohortId, scope: "layer", studentId: "s201", classId: "cB" }, { studentId: "../s102" }]) {
      const r = await asStudent(p, "s101", { query });
      expect([JSON.stringify(query), r.status, JSON.stringify(r.jsonBody) === text]).toEqual([JSON.stringify(query), 200, true]);
    }
    const withBody = await asStudent(p, "s101", { body: { studentId: "s102", cohortId }, action: "s102" });
    expect(JSON.stringify(withBody.jsonBody)).toBe(text);
    const forwarded = await studentBagrut(studentReq({ headers: { "x-student-token": tokenOf(p, "s101"), "x-student-id": "s102", "x-ms-client-principal-id": "s102" } }), p.deps);
    expect(JSON.stringify(forwarded.jsonBody)).toBe(text);
    // Another student's grades are nowhere in it; and each student gets their own.
    // BGR11: compared as NUMBERS in the card, not as text — a questionnaire number such as 20341 contains «41» and is not a grade.
    const numbers = new Set();
    (function walk(v) { if (typeof v === "number") numbers.add(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); })(JSON.parse(text));
    expect([97, 99, 41, 97000, 99000, 41000].filter(n => numbers.has(n))).toEqual([]);
    const other = await cardOf(p, "s102"), third = await cardOf(p, "s201");
    expect(other.subjects.map(s => [s.subjectId, s.final])).toEqual([["ict", 98]]);
    expect([third.className, third.subjects, third.others.map(o => [o.key, o.gradeMilli])]).toEqual(["يب 02 تجريبي", [], [["ict.ext", 41000]]]);
  });

  it("a teacher's, a coordinator's or the owner's token is not a student's: 401 under every header, and no token is 401", async () => {
    await ready();
    const before = snapshot(p.mem);
    for (const [who, token] of [["homeroom teacher", p.token[ALIA]], ["coordinator", p.token[CARMEL]], ["owner", p.owner], ["forged", "a.b.c"], ["empty", ""]]) {
      for (const header of ["x-student-token", "x-platform-token", "authorization", "x-builder-token", "x-owner-token"]) {
        const r = await studentBagrut(studentReq({ headers: { [header]: header === "authorization" ? "Bearer " + token : token }, query: { studentId: "s101" } }), p.deps);
        expect([who, header, r.status, r.jsonBody.card, r.headers["Cache-Control"]]).toEqual([who, header, 401, undefined, "no-store"]);
      }
    }
    expect((await studentBagrut(studentReq(), p.deps)).status).toBe(401);
    expect(snapshot(p.mem)).toBe(before);
  });

  it("a student's token opens no teacher or owner route of the module, and writes nothing", async () => {
    await ready();
    const token = tokenOf(p, "s101");
    const before = snapshot(p.mem);
    const attempts = [
      ["bagrut-scope", scopeRoute, "GET", "", { cohortId, scope: "homeroom", classId: "cA" }],
      ["bagrut-records", records, "GET", "", { ...HOME(cohortId), studentId: "s101" }],
      ["bagrut-records save", records, "POST", "save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.alt", 100)] }] }],
      ["bagrut-records delete", records, "POST", "delete-grade", { cohortId, studentId: "s101", expectedRev: 1, questionnaire: "ict.ext", attemptId: "x" }],
      ["bagrut-history", history, "GET", "", LAYER(cohortId)],
      ["bagrut-rules", rules, "GET", "", HOME(cohortId)],
      ["bagrut-rules save", rules, "POST", "sessions-save", { cohortId, expectedRev: 1, sessions: [] }],
      ["bagrut-import", imports, "POST", "inspect", { cohortId }],
      ["bagrut-mfa", mfaRoute, "GET", "", null],
      ["owner-bagrut", ownerBagrut, "GET", "", null],
      ["owner-bagrut create", ownerBagrut, "POST", "create", { label: "x", graduationYear: 2027 }]
    ];
    for (const [name, handler, method, action, payload] of attempts) {
      for (const header of ["x-builder-token", "authorization", "x-owner-token", "x-student-token"]) {
        const h = { [header]: header === "authorization" ? "Bearer " + token : token };
        const url = new URL("https://x.invalid/api/x" + (method === "GET" && payload ? "?" + new URLSearchParams(payload) : ""));
        const r = await handler({ method, url: url.href, params: { action }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => payload || {} }, p.deps);
        expect([name, header, r.status]).toEqual([name, header, 401]);
      }
    }
    expect(snapshot(p.mem)).toBe(before);
  });

  it("the session is the hardened one: an archived or disabled account, or a revoked session, is 401; only GET is served", async () => {
    await ready();
    const token = tokenOf(p, "s101");
    const get = () => studentBagrut(studentReq({ headers: { "x-student-token": token } }), p.deps);
    expect((await get()).status).toBe(200);
    const doc = p.mem.getJson(userName("s101"));
    for (const patch of [{ archived: true }, { active: false }, { authVersion: 2 }]) {
      p.mem.setJson(userName("s101"), { ...doc, ...patch });
      const r = await get();
      expect([JSON.stringify(patch), r.status, r.jsonBody.card]).toEqual([JSON.stringify(patch), 401, undefined]);
    }
    p.mem.store.delete(userName("s101"));
    expect((await get()).status).toBe(401);
    p.mem.setJson(userName("s101"), doc);
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const r = await asStudent(p, "s101", { method, body: { studentId: "s102" } });
      expect([method, r.status, r.jsonBody.code]).toEqual([method, 405, "METHOD_NOT_ALLOWED"]);
      expect((await studentBagrut(studentReq({ method }), p.deps)).status).toBe(401);
    }
  });

  it("the route reads nothing of the request but its session, and can write nothing", () => {
    const code = name => readFileSync(join(SRC, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/[^\n]*$/gm, "");
    const route = code("functions/student-bagrut.js");
    expect(/request\.(query|url|json|params|body|text|formData)|searchParams|headers\.get/.test(route)).toBe(false);
    expect(route.match(/request\b[^,)\s]*/g).filter(m => m !== "request").sort()).toEqual(["request.method"]);
    expect(route).toMatch(/const studentId = String\(session\.user\.sub \|\| ""\);/);
    expect(route).toMatch(/app\.http\("studentBagrut", \{ methods: \["GET"\], authLevel: "anonymous", route: "student-bagrut"/);
    for (const name of ["functions/student-bagrut.js", "lib/bagrut/student-card.js"]) {
      expect([name, /saveStudent|mutate|upload|setJson|deleteBlob|deleteIfExists|recordAuditEvent|revertChange/.test(code(name))]).toEqual([name, false]);
      expect([name, /openai|ai-client|fetch\(|https?:\/\//.test(code(name))]).toEqual([name, false]);
    }
  });
});

describe("BGR6 — R9: what never reaches a student", () => {
  it("no manual estimate, no staff note, no one who entered a grade — nowhere in the answer", async () => {
    await ready();
    // A deleted attempt, a replaced value and a revert-able history exist too.
    await enter(p, cohortId, "s101", [grade("ict.alt", 13)]);
    const attemptId = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.alt"][0].attemptId;
    const stored = p.mem.getJson(recordName(cohortId, "s101"));
    const removed = await call(records, p, CARMEL, { action: "delete-grade", body: { cohortId, studentId: "s101", expectedRev: stored.rev, questionnaire: "ict.alt", attemptId } });
    expect(removed.status).toBe(200);
    // The staff's card DOES carry all of it (so the canaries below are real).
    const staff = await staffCard(p, cohortId, "s101");
    expect([staff.record.estimate, staff.record.staffNote, staff.results.estimateDisagrees, staff.history.length > 0, staff.student.identityNumber]).toEqual(["slim", NOTE, true, true, "000000101"]);
    const record = p.mem.getJson(recordName(cohortId, "s101"));
    expect([record.grades["ict.ext"][0].enteredBy, record.grades["ict.alt"][0].deleted, record.grades["ict.alt"][0].deletedBy]).toEqual([ALIA, true, CARMEL]);

    const r = await asStudent(p, "s101");
    const text = JSON.stringify(r.jsonBody);
    const canaries = [NOTE, "CANARY", "slim", "estimate", "staffNote", "enteredBy", "enteredAt", "deletedBy", "deletedAt", "actor", "\"source\":", "\"history\":", "changeKeys", "attemptId", "at_", "\"wb\"",
      ALIA, BASIL, CARMEL, OWNER_ID, ...Object.values(NAMES), "000000101", "identityNumber", "HASH-CANARY", "passwordHash", "ownerId", "\"rev\"", "updatedAt", "bc_", "rs_", cohortId, "\"exam\":13"];
    expect(canaries.filter(c => text.toLowerCase().includes(String(c).toLowerCase()))).toEqual([]);
    // The deleted attempt is gone from the card, and its questionnaire is simply still missing.
    const ict = r.jsonBody.card.subjects.find(s => s.subjectId === "ict");
    expect(ict.components.map(c => [c.key, c.state, c.gradeMilli, c.attempts.length])).toEqual([["ict.ext", "counted", 80000, 1], ["ict.alt", "missing", null, 0]]);
  });

  it("the answer is an exact list of fields: a field added to a record cannot reach a student by itself", async () => {
    await ready();
    const name = recordName(cohortId, "s101");
    const doc = p.mem.getJson(name);
    p.mem.setJson(name, {
      ...doc, secretField: "LEAK-1", plan: { ...doc.plan, counsellorNote: "LEAK-2" },
      grades: Object.fromEntries(Object.entries(doc.grades).map(([k, list]) => [k, list.map(a => ({ ...a, graderComment: "LEAK-3", enteredByName: "LEAK-4" }))]))
    });
    const settings = p.mem.getJson(settingsName(cohortId));
    p.mem.setJson(settingsName(cohortId), { ...settings, internalMemo: "LEAK-5", sessions: settings.sessions.map(s => ({ ...s, proctor: "LEAK-6", exams: s.exams.map(e => ({ ...e, room: "LEAK-7" })) })) });
    const cohort = p.mem.getJson(cohortDocName(cohortId));
    p.mem.setJson(cohortDocName(cohortId), { ...cohort, ownerMemo: "LEAK-8" });
    const r = await asStudent(p, "s101");
    expect([r.status, JSON.stringify(r.jsonBody).includes("LEAK")]).toEqual([200, false]);
    expect([...keysOf(r.jsonBody)].sort()).toEqual([
      "ar", "attempts", "card", "certificate", "className", "codes", "cohort", "components", "counted", "coveredWeightPermille", "date", "done", "earned", "exam", "exams",
      "final", "fiveUnitSubjects", "flags", "grade", "gradeMilli", "grades", "graduationYear", "he", "item", "itemId", "key", "kind", "label", "labels", "magen", "materials", "min", "missingReason", "ok", "others",
      "passMark", "passed", "pendingMagen", "questionnaire", "reachable", "reasons", "remaining", "required", "schoolItems", "session", "slot", "standing", "state", "status",
      "subject", "subjectId", "subjects", "timeline", "track", "trackId", "units", "weightPermille"
    ]);
    expect(Object.keys(r.jsonBody.card).sort()).toEqual(["certificate", "className", "cohort", "exams", "others", "passMark", "schoolItems", "subjects", "timeline", "track"]);
    expect(Object.keys(r.jsonBody.card.certificate).sort()).toEqual(["fiveUnitSubjects", "reasons", "status", "units"]);
    expect(Object.keys(r.jsonBody.card.subjects[0].components[0].attempts[0]).sort()).toEqual(["counted", "exam", "magen", "session", "status"]);
    // The projection is written field by field: it never spreads a stored object.
    const projection = readFileSync(join(SRC, "lib/bagrut/student-card.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/[^\n]*$/gm, "");
    expect(projection.match(/\.\.\.[A-Za-z_.]+/g).sort()).toEqual(["...certificate.subjects", "...groups.values", "...read.flags"]);
    expect(/estimate|staffNote|enteredBy|history|identityNumber|displayName/.test(projection)).toBe(false);
  });
});

describe("BGR6 — the card: what is done, what is missing, the lowest grade still needed, and the dates", () => {
  it("each planned subject with its components and the student's own attempts; a missing component is never a zero", async () => {
    await ready();
    const card = await cardOf(p, "s101");
    expect([card.cohort, card.className, card.passMark, card.track]).toEqual([{ label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027 }, "يب 01 تجريبي", 55, { trackId: "ict", labels: { he: "מערכות תקשוב", ar: "أنظمة الاتصالات" } }]);
    // In the rule set's order, whatever the order of the plan.
    expect(card.subjects.map(s => [s.subjectId, s.labels.he, s.units, s.state, s.standing, s.final, s.passed, s.coveredWeightPermille])).toEqual([
      ["history", "היסטוריה", 2, "incomplete", "open", null, null, 300],
      ["arabic5", "ערבית 5 יח\"ל", 5, "incomplete", "open", null, null, 0],
      ["ict", "מערכות תקשוב", 5, "incomplete", "open", null, null, 700]
    ]);
    const [historySubject, arabic, ict] = card.subjects;
    expect(historySubject.components).toEqual([
      { kind: "questionnaire", key: "history.ext1", labels: { he: "היסטוריה (הערכה חיצונית) 1" }, codes: [], weightPermille: 350, state: "missing", gradeMilli: null, flags: [], missingReason: "not_taken", pendingMagen: 70,
        attempts: [{ status: "not_taken", exam: null, magen: 70, session: "", counted: false }] },
      { kind: "questionnaire", key: "history.ext2", labels: { he: "היסטוריה (הערכה חיצונית) 2" }, codes: [], weightPermille: 350, state: "missing", gradeMilli: null, flags: [], missingReason: "not_taken", pendingMagen: null, attempts: [] },
      { kind: "questionnaire", key: "history.alt", labels: { he: "היסטוריה (הערכה חלופית)" }, codes: ["23283", "23282"], weightPermille: 300, state: "counted", gradeMilli: 90000, flags: [], missingReason: null, pendingMagen: null,
        attempts: [{ status: "graded", exam: 90, magen: null, session: "", counted: true }] }
    ]);
    expect(ict.components[0].attempts).toEqual([{ status: "graded", exam: 80, magen: null, session: "صيف 2026", counted: true }]);
    // A subject built on another subject's final carries that subject's own components (Arabic 5 units on Arabic 3 units).
    expect(arabic.components.map(c => [c.kind, c.kind === "subject" ? c.subjectId : c.key, c.weightPermille, c.state, c.missingReason])).toEqual([
      ["subject", "arabic3", 600, "missing", "source_incomplete"], ["questionnaire", "arabic.20271", 200, "missing", "not_taken"], ["questionnaire", "arabic.20273", 200, "missing", "not_taken"]]);
    expect([arabic.components[0].labels.he, arabic.components[0].final, arabic.components[0].components.map(c => [c.key, c.state, c.gradeMilli])]).toEqual(
      ["ערבית 3 יח\"ל", null, [["arabic.grammar", "counted", 60000], ["arabic.literature", "missing", null], ["arabic.alt", "missing", null]]]);
    // A grade of a questionnaire no planned subject counts is still the student's: listed, unweighed.
    expect(card.others).toEqual([{ kind: "questionnaire", key: "math.35381", labels: { he: "מתמטיקה 3 יח\"ל (הערכה חיצונית)" }, codes: ["35381", "35371"], weightPermille: null, state: "counted", gradeMilli: 85000, flags: [], missingReason: null,
      pendingMagen: null, attempts: [{ status: "graded", exam: 85, magen: null, session: "", counted: true }] }]);
    expect(card.schoolItems).toEqual([{ itemId: "community", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" }, done: true }, { itemId: "sport", labels: { he: "חינוך גופני" }, done: false }]);
    // Nothing missing was turned into a number.
    const missing = card.subjects.flatMap(s => s.components.flatMap(c => (c.kind === "subject" ? [c, ...c.components] : [c]))).filter(c => c.state === "missing");
    expect([missing.length, missing.every(c => (c.kind === "subject" ? c.final === null : c.gradeMilli === null))]).toEqual([8, true]);
  });

  it("the certificate: its status, and every reason with the rule set's own names", async () => {
    await ready();
    const { certificate } = await cardOf(p, "s101");
    expect([certificate.status, certificate.units, certificate.fiveUnitSubjects]).toEqual(["missing", { earned: 0, reachable: 12, min: 8 }, { earned: 0, reachable: 2, min: 1 }]);
    expect(certificate.reasons).toEqual([
      { kind: "slotOpen", subject: { he: "מערכות תקשוב" }, slot: { he: "מגמה", ar: "التخصّص" } },
      { kind: "slotOpen", subject: { he: "היסטוריה" }, slot: { he: "היסטוריה" } },
      { kind: "slotOpen", subject: { he: "ערבית 5 יח\"ל" }, slot: { he: "ערבית" } },
      { kind: "unitsShort", earned: 0, reachable: 12, min: 8 },
      { kind: "fiveUnitShort", earned: 0, reachable: 2, min: 1 },
      { kind: "schoolItemMissing", item: { he: "חינוך גופני" } }
    ]);
    // A student nothing was entered for: an honest empty card, not an error and not a zero.
    await enter(p, cohortId, "s102", [{ kind: "plan.set", trackId: null, subjects: [], schoolItemsDone: [] }]);
    const empty = await cardOf(p, "s102");
    expect([empty.track, empty.subjects, empty.exams, empty.certificate.status, empty.certificate.reasons.map(r => r.kind)]).toEqual([null, [], [], "missing", ["trackNotChosen", "unitsShort", "fiveUnitShort", "schoolItemMissing", "schoolItemMissing"]]);
    expect(empty.others.map(o => o.key)).toEqual(["ict.ext", "ict.alt"]);
  });

  it("the exams still ahead: dated today or later, of a questionnaire with no countable grade, with what each subject asks", async () => {
    await ready();
    const card = await cardOf(p, "s101");
    const staff = await staffCard(p, cohortId, "s101");
    expect(card.exams.map(e => [e.date, e.session, e.questionnaire, e.magen, e.subjects.map(s => s.subjectId)])).toEqual([
      ["2026-12-02", "اليوم", "arabic.20271", null, ["arabic5"]],             // today is still ahead; yesterday's (arabic.20273) is not listed
      ["2027-01-20", "شتاء 2027", "history.ext1", 70, ["history"]],           // sorted by date, whatever the order of the session
      ["2027-01-22", "شتاء 2027", "history.ext2", null, ["history"]],         // the past date of the same questionnaire is not listed
      ["2027-02-03", "شتاء 2027", "arabic.literature", null, ["arabic5"]]     // a questionnaire of the subject Arabic 5 units is built on
    ]);                                                                         // ict.ext is graded, math.35381 is in no planned subject: neither is listed
    const first = card.exams[1];
    expect([first.labels, first.codes, first.subjects[0].labels]).toEqual([{ he: "היסטוריה (הערכה חיצונית) 1" }, [], { he: "היסטוריה" }]);
    // What an exam asks is the SUBJECT's required grade — the coordinator's very number.
    for (const exam of card.exams) for (const s of exam.subjects) {
      const theirs = staff.results.subjects[s.subjectId].required;
      expect([exam.questionnaire, s.required.kind, s.required.grade]).toEqual([exam.questionnaire, theirs.kind, theirs.grade]);
    }
    // 90 × 30% is recorded; the magen 70 is 30% of the first exam: 27 + 35% × (0.7x + 21) + 35% × x reaches 54.5 at x = 34.
    expect(card.exams[1].subjects[0].required).toEqual({ kind: "required", grade: 34, remaining: 2 });
    // The clock decides «ahead»: a day later, today's exam is behind.
    p.clock.t += 24 * 3600e3;
    expect((await cardOf(p, "s101")).exams.map(e => e.questionnaire)).toEqual(["history.ext1", "history.ext2", "arabic.literature"]);
  });

  it("the required grades, finals and standings equal the coordinator's card — state after state", async () => {
    await ready();
    const steps = [
      [],                                                                                   // incomplete: a required grade
      [grade("history.ext1", 100), grade("history.ext2", 100)],                             // history final
      [grade("ict.alt", 20)],                                                               // ict final, passed or failed by the engine
      [grade("arabic.literature", 10), grade("arabic.alt", 10)],                            // arabic3 final low → arabic5 required high or impossible
      [grade("arabic.20271", 0)],                                                           // further down
      [status("arabic.20273", "blocked")],                                                  // a flagged component
      [status("arabic.20273", "exempt")],                                                   // the engine will not decide
      [grade("arabic.20273", 100)]                                                          // a countable attempt beside the exemption
    ];
    const kinds = new Set(), standings = new Set(), statuses = new Set();
    for (const ops of steps) {
      if (ops.length) await enter(p, cohortId, "s101", ops, CARMEL);
      const card = await cardOf(p, "s101"), staff = await staffCard(p, cohortId, "s101");
      expect(card.subjects.map(s => s.subjectId).sort()).toEqual(Object.keys(staff.results.subjects).sort());
      for (const mine of card.subjects) {
        const theirs = staff.results.subjects[mine.subjectId];
        expect([mine.subjectId, mine.standing, mine.state, mine.final, mine.passed, mine.required.kind, mine.required.grade, mine.required.bestFinal])
          .toEqual([mine.subjectId, theirs.standing, theirs.state, theirs.final, theirs.passed, theirs.required.kind, theirs.required.grade, theirs.required.bestFinal]);
        if (theirs.required.kind === "complete") expect([mine.required.final, mine.required.reached]).toEqual([theirs.required.final, theirs.required.reached]);
        if (theirs.required.unknowns) expect(mine.required.remaining).toBe(theirs.required.unknowns.length);
        kinds.add(mine.required.kind); standings.add(mine.standing);
      }
      expect([card.certificate.status, card.certificate.units, card.certificate.fiveUnitSubjects, card.certificate.reasons.map(r => r.kind)])
        .toEqual([staff.results.certificate.status, staff.results.certificate.units, staff.results.certificate.fiveUnitSubjects, staff.results.certificate.reasons.map(r => r.kind)]);
      statuses.add(card.certificate.status);
    }
    // The walk really passed through the states that matter (a comparison of nothing proves nothing).
    expect([...kinds].sort()).toEqual(["complete", "guaranteed", "impossible", "needsDecision", "required"]);
    expect([...standings].sort()).toEqual(["failed", "needsDecision", "open", "passed", "unreachable"]);
    expect(statuses.size).toBeGreaterThanOrEqual(3);
  });
});

describe("BGR6 — who has a card, and failing closed", () => {
  it("a student of no cohort, of a cohort without active rules, or of a removed homeroom has no card — from the next request", async () => {
    // No active rule set yet: nothing to show.
    expect((await asStudent(p, "s101")).jsonBody).toEqual({ ok: true, card: null });
    await ready();
    expect((await cardOf(p, "s101")).className).toBe("يب 01 تجريبي");
    // A student whose class is no homeroom.
    p.mem.setJson("platform/classes/cZ.json", { schemaVersion: 1, classId: "cZ", name: "صف آخر تجريبي", ownerId: ALIA, studentIds: ["s901"] });
    p.mem.setJson(userName("s901"), { schemaVersion: 3, role: "student", userId: "s901", displayName: "طالب تجريبي 901", classId: "cZ", ownerId: ALIA, code: "000000901" });
    expect((await asStudent(p, "s901")).jsonBody).toEqual({ ok: true, card: null });
    // Added to a homeroom as a shared class: a member of it, as in the teachers' roster.
    p.mem.setJson(userName("s901"), { ...p.mem.getJson(userName("s901")), sharedClasses: [{ classId: "cB", addedAt: "2026-12-01T00:00:00.000Z", addedBy: OWNER_ID }] });
    expect((await cardOf(p, "s901")).className).toBe("يب 02 تجريبي");
    // A pointer alone grants nothing: the cohort must list the class.
    p.mem.setJson(homeroomPointerName("cZ"), { schemaVersion: 1, classId: "cZ", cohortId });
    p.mem.setJson(userName("s901"), { ...p.mem.getJson(userName("s901")), sharedClasses: [] });
    expect((await asStudent(p, "s901")).jsonBody).toEqual({ ok: true, card: null });
    for (const pointer of [{ schemaVersion: 2, classId: "cA", cohortId }, { schemaVersion: 1, classId: "cB", cohortId }, { schemaVersion: 1, classId: "cA", cohortId: "bc_00000000000000ff" }, { schemaVersion: 1, classId: "cA", cohortId: "../x" }]) {
      const good = p.mem.getJson(homeroomPointerName("cA"));
      p.mem.setJson(homeroomPointerName("cA"), pointer);
      expect([JSON.stringify(pointer), (await asStudent(p, "s101")).jsonBody]).toEqual([JSON.stringify(pointer), { ok: true, card: null }]);
      p.mem.setJson(homeroomPointerName("cA"), good);
    }
    // A session whose document is not that student's own.
    const doc = p.mem.getJson(userName("s101"));
    p.mem.setJson(userName("s101"), { ...doc, userId: "s102" });
    expect((await asStudent(p, "s101")).jsonBody).toEqual({ ok: true, card: null });
    p.mem.setJson(userName("s101"), { ...doc, role: "teacher" });
    expect((await asStudent(p, "s101")).jsonBody).toEqual({ ok: true, card: null });
    p.mem.setJson(userName("s101"), doc);
    // The class document is gone: nothing, as in the teachers' roster.
    const classroom = p.mem.getJson("platform/classes/cA.json");
    p.mem.store.delete("platform/classes/cA.json");
    expect((await asStudent(p, "s101")).jsonBody).toEqual({ ok: true, card: null });
    p.mem.setJson("platform/classes/cA.json", classroom);
    expect((await cardOf(p, "s101")).className).toBe("يب 01 تجريبي");
    // The owner removes the homeroom: the very next request has no card (and the record is still stored).
    expect((await own(p, "remove-homeroom", { cohortId, classId: "cA" })).status).toBe(200);
    expect((await asStudent(p, "s101")).jsonBody).toEqual({ ok: true, card: null });
    expect(p.mem.getJson(recordName(cohortId, "s101")).rev).toBeGreaterThan(0);
    expect((await cardOf(p, "s201")).className).toBe("يب 02 تجريبي");
  });

  it("the scope authority itself: the roster's membership predicate, safe identifiers only, a bounded walk", async () => {
    await ready();
    const doc = p.mem.getJson(userName("s101"));
    const place = student => resolveStudentBagrut(student, { container: p.mem.container, deps: p.deps });
    expect(await place(doc)).toMatchObject({ classId: "cA", className: "يب 01 تجريبي", cohort: { cohortId } });
    // Archived out of the home class: not a member of it for the teachers' roster — nor here (whatever session reaches this code).
    expect(await place({ ...doc, archived: true })).toBeNull();
    // …but a class the student was ADDED to stays theirs, as in the roster.
    expect(await place({ ...doc, archived: true, sharedClasses: [{ classId: "cB" }] })).toMatchObject({ classId: "cB" });
    // The home class first, then the shared ones.
    expect(await place({ ...doc, sharedClasses: [{ classId: "cB" }] })).toMatchObject({ classId: "cA" });
    for (const bad of [null, undefined, "s101", {}, { ...doc, role: "teacher" }, { ...doc, userId: "../s101" }, { ...doc, userId: "" }, { ...doc, classId: "" }, { ...doc, classId: "cZ" }]) expect(await place(bad)).toBeNull();
    // A class id that is not a safe identifier is skipped — never an error, never a path.
    expect(await place({ ...doc, classId: "../cA" })).toBeNull();
    expect((await asStudent(p, "s101")).status).toBe(200);
    p.mem.setJson(userName("s101"), { ...doc, classId: "../cA" });
    expect((await asStudent(p, "s101")).jsonBody).toEqual({ ok: true, card: null });
    p.mem.setJson(userName("s101"), doc);
    // The walk is bounded: a document listing more classes than a student can have is not followed to its end.
    const many = Array.from({ length: 12 }, (_, i) => ({ classId: "x" + i }));
    expect(await place({ ...doc, classId: "cZ", sharedClasses: [...many.slice(0, 10), { classId: "cA" }] })).toMatchObject({ classId: "cA" });   // the 12th class
    expect(await place({ ...doc, classId: "cZ", sharedClasses: [...many.slice(0, 11), { classId: "cA" }] })).toBeNull();                       // the 13th
  });

  it("a storage error or an unreadable document is a 503 — never «no card», never an empty card", async () => {
    await ready();
    const failing = prefix => ({ downloadJsonOrNull: async (container, name) => { if (name.startsWith(prefix)) throw new Error("storage down"); return downloadJsonOrNull(container, name); } });
    for (const prefix of ["platform/users/", "platform/bagrut/homerooms/", "platform/bagrut/cohorts/", "platform/classes/", settingsName(cohortId), "platform/bagrut/data/" + cohortId + "/rulesets/"]) {
      resetRulesCache();
      const r = await asStudent(p, "s101", {}, failing(prefix));
      expect([prefix, r.status, r.jsonBody.code, r.jsonBody.card, r.headers["Cache-Control"], r.headers["Retry-After"]]).toEqual([prefix, 503, "BAGRUT_UNAVAILABLE", undefined, "no-store", "5"]);
    }
    // The record itself cannot be read.
    const broken = { ...p.mem.container, getBlobClient: name => { if (name === recordName(cohortId, "s101")) throw new Error("storage down"); return p.mem.container.getBlobClient(name); },
      getBlockBlobClient: name => { if (name === recordName(cohortId, "s101")) throw new Error("storage down"); return p.mem.container.getBlockBlobClient(name); } };
    const down = await asStudent(p, "s101", {}, { getContainer: () => broken });
    expect([down.status, down.jsonBody.code, down.jsonBody.card]).toEqual([503, "BAGRUT_UNAVAILABLE", undefined]);
    // A stored document this code cannot read is an error too.
    const record = p.mem.getJson(recordName(cohortId, "s101"));
    for (const bad of [{ ...record, schemaVersion: 2 }, { ...record, studentId: "s102" }, { ...record, grades: [] }, { ...record, plan: null }]) {
      p.mem.setJson(recordName(cohortId, "s101"), bad);
      const r = await asStudent(p, "s101");
      expect([r.status, r.jsonBody.card]).toEqual([503, undefined]);
    }
    p.mem.setJson(recordName(cohortId, "s101"), record);
    const settings = p.mem.getJson(settingsName(cohortId));
    p.mem.setJson(settingsName(cohortId), { ...settings, sessions: "none" });
    expect((await asStudent(p, "s101")).status).toBe(503);
    p.mem.setJson(settingsName(cohortId), settings);
    // The active rule set is gone or no longer published: nothing is computed from it.
    resetRulesCache();
    const ruleSet = p.mem.getJson(ruleSetName(cohortId, settings.ruleSetId));
    p.mem.setJson(ruleSetName(cohortId, settings.ruleSetId), { ...ruleSet, state: "draft" });
    expect((await asStudent(p, "s101")).status).toBe(503);
    p.mem.setJson(ruleSetName(cohortId, settings.ruleSetId), ruleSet);
    resetRulesCache();
    expect((await asStudent(p, "s101")).status).toBe(200);
  });

  it("reading the card writes nothing and records nothing", async () => {
    await ready();
    const before = snapshot(p.mem);
    for (const id of ["s101", "s102", "s201"]) expect((await asStudent(p, id, { query: { studentId: "s101" } })).status).toBe(200);
    expect(snapshot(p.mem)).toBe(before);
  });
});

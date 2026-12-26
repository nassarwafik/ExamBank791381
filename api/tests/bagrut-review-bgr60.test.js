// BGR60 — «بجروتي+»: what the final review changed on the server (docs/enterprise-bagrut-bgr-plan.md §71). Real handlers, the in-memory
// storage, synthetic data only.
//   · a LIST of students (the layer, a class, a subject teacher's sheet) carries the grades, never who entered them, when or from where;
//     the student's own card still does;
//   · a class is saved a few students at a time: every answer in its place, each student still one atomic, recorded save;
//   · a layer of 300 students is read once per document, a bounded number at a time, and its answer stays small.
import { beforeEach, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, activateSeedRules, cohortWithCoordinator, mfa, own, platform, req } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { recordName, BAGRUT_CHANGES } = cjs("../src/lib/bagrut/records.js");
const { AUDIT_PREFIX } = cjs("../src/lib/audit-log.js");
const { totpAt, base32Decode } = cjs("../src/lib/identity/totp.js");
const { instrumentReadCost } = cjs("./helpers/read-cost.js");

let p, cohortId;
beforeEach(async () => { p = platform(); ({ cohortId } = await cohortWithCoordinator(p)); await activateSeedRules(p, cohortId); });

const get = (who, query, deps = p.deps) => records(req({ token: p.token[who], query: { cohortId, ...query } }), deps);
const save = (who, scope, students, deps = p.deps) => records(req({ method: "POST", action: "save", token: p.token[who], body: { cohortId, ...scope, students } }), deps);
const grade = (questionnaire, exam) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, sessionId: null });
const HOME = { scope: "homeroom", classId: "cA" }, LAYER = { scope: "layer" };
const WHO = /"(enteredBy|enteredAt|source)"/;
/** `count` more students in cA. */
function grow(count) {
  const ids = Array.from({ length: count }, (_, i) => "s4" + String(i).padStart(3, "0"));
  for (const id of ids) p.mem.setJson("platform/users/" + id + ".json", { ...p.mem.getJson("platform/users/s101.json"), userId: id, displayName: "طالب تجريبي " + id });
  const room = "platform/classes/cA.json", doc = p.mem.getJson(room);
  p.mem.setJson(room, { ...doc, studentIds: [...doc.studentIds, ...ids] });
  return ids;
}

describe("BGR60 a list of students says the grades, not who entered them", () => {
  it("the layer and the class: exactly five fields of an attempt; the student's own card keeps who and when", async () => {
    await save(ALIA, HOME, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 71)] }]);
    for (const [who, scope] of [[CARMEL, LAYER], [ALIA, HOME]]) {
      const r = await get(who, scope), s = r.jsonBody.homerooms.flatMap(h => h.students).find(x => x.userId === "s101");
      expect(Object.keys(s.record.grades["ict.ext"][0]).sort()).toEqual(["attemptId", "exam", "magen", "sessionId", "status"]);
      expect([s.record.grades["ict.ext"][0].exam, WHO.test(JSON.stringify(r.jsonBody))]).toEqual([71, false]);
    }
    const card = (await get(ALIA, { ...HOME, studentId: "s101" })).jsonBody;
    expect(card.record.grades["ict.ext"][0]).toMatchObject({ exam: 71, enteredBy: ALIA, source: "manual" });
    expect(p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0]).toMatchObject({ enteredBy: ALIA, source: "manual" });   // stored as before
  });

  it("a subject teacher does not read who entered a grade either", async () => {
    await save(ALIA, HOME, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 71)] }]);
    const { enrolmentCode } = (await own(p, "add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["ict"] })).jsonBody;
    const start = await mfa(p, DANA, "enrol-start", { enrolmentCode });
    await mfa(p, DANA, "enrol-confirm", { code: totpAt(base32Decode(start.jsonBody.secret), p.clock.t) });
    const r = await get(DANA, { scope: "subject" });
    expect([r.status, r.jsonBody.homerooms[0].students[0].record.grades["ict.ext"][0].exam, WHO.test(JSON.stringify(r.jsonBody))]).toEqual([200, 71, false]);
  });
});

describe("BGR60 a class is saved a few students at a time", () => {
  /** Storage that takes a moment, and counts the records being written at once. */
  function slow() {
    const inner = p.mem.container, seen = { now: 0, peak: 0 };
    const container = { ...inner, getBlockBlobClient: name => { const c = inner.getBlockBlobClient(name); return { ...c, upload: async (...a) => {
      const record = name.includes("/students/");
      if (record) { seen.now += 1; seen.peak = Math.max(seen.peak, seen.now); }
      await new Promise(r => setTimeout(r, 2));
      try { return await c.upload(...a); } finally { if (record) seen.now -= 1; }
    } }; } };
    return { deps: { ...p.deps, getContainer: () => container }, seen };
  }

  it("together but bounded; every answer in its place, a refused student among them; each save recorded", async () => {
    const ids = grow(20), { deps, seen } = slow();
    const events = () => p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => e.action === "bagrut.record.changed").length;
    const before = events();
    const items = ids.map((studentId, i) => ({ studentId: i === 3 ? "s201" : studentId, expectedRev: i === 7 ? 5 : 0, ops: [grade("ict.ext", i === 11 ? 150 : 60 + i)] }));
    const r = await save(ALIA, HOME, items, deps);
    expect(r.jsonBody.results.map(x => [x.studentId, x.ok, x.code || x.rev])).toEqual(items.map((x, i) => [x.studentId, ![3, 7, 11].includes(i), i === 3 ? "BAGRUT_NOT_FOUND" : i === 7 ? "BAGRUT_STALE" : i === 11 ? "BAGRUT_GRADE_INVALID" : 1]));
    ids.forEach((id, i) => expect(p.mem.getJson(recordName(cohortId, id))?.grades["ict.ext"][0].exam).toBe([3, 7, 11].includes(i) ? undefined : 60 + i));
    expect([seen.peak > 1, seen.peak <= 4, events() - before, p.mem.names(BAGRUT_CHANGES(cohortId)).length]).toEqual([true, true, 17, 17]);
  });

  it("two saves of ONE student in a request keep their order: the second follows what the first left", async () => {
    const { deps } = slow();
    const r = await save(ALIA, HOME, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }, { studentId: "s101", expectedRev: 1, ops: [grade("ict.alt", 80)] }, { studentId: "s101", expectedRev: 1, ops: [grade("ict.alt", 99)] }], deps);
    expect(r.jsonBody.results.map(x => [x.ok, x.rev])).toEqual([[true, 1], [true, 2], [false, 2]]);
    expect(p.mem.getJson(recordName(cohortId, "s101")).grades["ict.alt"].map(a => a.exam)).toEqual([80]);
  });

  it("the audit log goes down in the middle: 503, and no student changed without a record of it", async () => {
    const ids = grow(12), { deps } = slow();
    let n = 0;
    const { recordAuditEventStrict } = cjs("../src/lib/audit-log.js");
    const r = await save(ALIA, HOME, ids.map(studentId => ({ studentId, expectedRev: 0, ops: [grade("ict.ext", 60)] })), { ...deps, recordAuditEventStrict: async (...a) => { n += 1; if (n > 5) throw new Error("audit down"); return recordAuditEventStrict(...a); } });
    expect([r.status, r.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    const recorded = new Set(p.mem.names(AUDIT_PREFIX).map(x => p.mem.getJson(x)).filter(e => e.action === "bagrut.record.changed").map(e => e.targetId));
    const changed = ids.filter(id => p.mem.getJson(recordName(cohortId, id)));
    expect([changed.length, changed.every(id => recorded.has(id))]).toEqual([5, true]);
  });
});

describe("BGR60 a layer of 300 students", () => {
  it("each document is read once, and the answer stays under 1.4 MB with twenty grades a student", async () => {
    const ids = grow(297), keys = Object.keys(((await get(ALIA, { ...HOME, studentId: "s101" })).jsonBody.results || { questionnaires: {} }).questionnaires || {});
    const rules = p.mem.names("platform/bagrut/data/" + cohortId + "/rulesets/").map(x => p.mem.getJson(x)).find(d => d.state === "published").rules;
    const papers = (keys.length ? keys : rules.questionnaires.map(q => q.key)).slice(0, 20);
    const subjects = rules.subjects.slice(0, 8).map(s => s.subjectId), at = new Date(p.clock.t).toISOString();
    for (const id of ids) p.mem.setJson(recordName(cohortId, id), { schemaVersion: 1, cohortId, studentId: id, rev: 1, plan: { trackId: "ict", subjects, schoolItemsDone: [] }, estimate: null, staffNote: "", changeKeys: [],
      grades: Object.fromEntries(papers.map((k, i) => [k, [{ attemptId: "at_" + i, status: "graded", exam: 70, magen: null, sessionId: null, source: "manual", enteredAt: at, enteredBy: ALIA }]])) });
    const cost = instrumentReadCost(p.mem.container);
    const r = await get(CARMEL, LAYER);
    expect([r.status, r.jsonBody.homerooms.reduce((n, h) => n + h.students.length, 0), papers.length]).toEqual([200, 300, 20]);
    expect([cost.downloadsOf("platform/users/"), cost.downloadsOf("platform/bagrut/data/" + cohortId + "/students/"), cost.snapshot().downloads < 640, cost.snapshot().lists]).toEqual([300, 300, true, 0]);
    expect(Buffer.byteLength(JSON.stringify(r.jsonBody))).toBeLessThan(1_400_000);
  });
});

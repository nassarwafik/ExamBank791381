// BGR50 — «بجروتي+»: the student's «ماذا لو؟» and the order of their sittings (docs/enterprise-bagrut-bgr-plan.md §63). Real handlers, an
// in-memory container, TEST data only.
//   · the answer for an assumption IS the student's card after the staff enter that very grade (the engine's own answer, state after state)
//   · a student names nothing but questionnaires and grades; nothing is written; nothing withheld from the card appears
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { ALIA, BASIL, CARMEL, NAMES, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: whatIf } = await import("../src/functions/student-bagrut-what-if.js");
const { handler: studentBagrut } = await import("../src/functions/student-bagrut.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { studentCardView } = cjs("../src/lib/bagrut/student-card.js");
const NOTE = "ملاحظة-الطاقم-CANARY-5050";

const grade = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, ...extra });
const status = (questionnaire, value, extra = {}) => ({ kind: "grade.set", questionnaire, status: value, exam: null, ...extra });
const withRules = policy => seed => ({
  ...seed, retakePolicy: policy,
  questionnaires: seed.questionnaires.map(q => (["history.ext1", "history.ext2"].includes(q.key) ? { ...q, magen: {} } : q)),
  tracks: [{ trackId: "ict", labels: { he: "מערכות תקשוב" }, slots: [{ slotId: "major", labels: { he: "מגמה" }, anyOf: ["ict"] }, { slotId: "history", labels: { he: "היסטוריה" }, anyOf: ["history"] }] }],
  eligibility: { ...seed.eligibility, minUnits: 7, schoolItems: [] }
});
const SESSIONS = [
  { sessionId: "winter-2027", label: "شتاء 2027", exams: [{ questionnaire: "history.ext1", date: "2027-01-20" }] },
  { sessionId: "unknown", label: "موعد بلا تاريخ", exams: [] },
  { sessionId: "summer-2026", label: "صيف 2026", exams: [{ questionnaire: "ict.ext", date: "2026-06-20" }, { questionnaire: "history.alt", date: "2026-06-10" }] },
  { sessionId: "winter-2026", label: "شتاء 2026", exams: [{ questionnaire: "ict.ext", date: "2026-01-25" }] }
];

let p, cohortId;
const call = (handler, who, { action = "", body = null, query = null } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] }), p.deps);
async function enter(studentId, ops) {
  const stored = p.mem.getJson(recordName(cohortId, studentId));
  const r = await call(records, studentId === "s201" ? BASIL : ALIA, { action: "save", body: { cohortId, scope: "homeroom", classId: studentId === "s201" ? "cB" : "cA", students: [{ studentId, expectedRev: stored ? stored.rev : 0, ops }] } });
  expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
}
async function ready(policy = "highest") {
  await activateSeedRules(p, cohortId, withRules(policy));
  const settings = (await call(rules, CARMEL, { query: { cohortId, scope: "layer" } })).jsonBody.settings;
  expect((await call(rules, CARMEL, { action: "sessions-save", body: { cohortId, expectedRev: settings.rev, sessions: SESSIONS } })).status).toBe(200);
  await enter("s101", [
    { kind: "plan.set", trackId: "ict", subjects: ["ict", "history"], schoolItemsDone: [] },
    grade("ict.ext", 60, { sessionId: "winter-2026" }), status("history.ext1", "not_taken", { magen: 70 }), grade("history.alt", 90, { sessionId: "summer-2026" }), grade("math.35381", 85),
    { kind: "estimate.set", estimate: "slim" }, { kind: "note.set", staffNote: NOTE }
  ]);
  await enter("s102", [{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }, grade("ict.ext", 97)]);
}
const tokenOf = id => { const u = p.mem.getJson("platform/users/" + id + ".json"); return createStudentToken({ userId: id, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId }); };
function studentReq({ token = "", method = "POST", body = {}, query = null, headers = {} } = {}) {
  const h = { ...headers, ...(token ? { "x-student-token": token } : {}) }, url = new URL("https://x.invalid/api/student-bagrut-what-if" + (query ? "?" + new URLSearchParams(query) : ""));
  return { method, url: url.href, params: {}, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => { if (body === undefined) throw new Error("no body"); return body; } };
}
const ask = (id, assume, extra = {}) => whatIf(studentReq({ token: tokenOf(id), body: { assume }, ...extra }), p.deps);
const cardOf = async id => (await studentBagrut(studentReq({ token: tokenOf(id), method: "GET" }), p.deps)).jsonBody.card;
const standing = card => ({ certificate: card.certificate, subjects: card.subjects.map(s => ({ subjectId: s.subjectId, labels: s.labels, final: s.final, standing: s.standing, required: s.required })) });
beforeEach(async () => { p = platform(); ({ cohortId } = await cohortWithCoordinator(p)); });

describe("BGR50 — the answer is the card the student would have", () => {
  for (const policy of ["highest", "latest"]) it("before = the card now; after = the card once the staff enter the same grades (" + policy + ")", async () => {
    await ready(policy);
    const before = await cardOf("s101");
    // A paper without a grade, one whose magen is on record, and a retake that is LOWER than the recorded grade.
    const r = await ask("s101", [{ questionnaire: "ict.alt", grade: 88 }, { questionnaire: "history.ext1", grade: 64 }, { questionnaire: "ict.ext", grade: 50 }]);
    expect([r.status, r.headers["Cache-Control"], r.jsonBody.ok, r.jsonBody.refused]).toEqual([200, "no-store", true, []]);
    expect(r.jsonBody.before).toEqual(standing(before));
    const attempt = p.mem.getJson(recordName(cohortId, "s101")).grades["history.ext1"][0].attemptId;
    await enter("s101", [grade("ict.alt", 88), { ...grade("history.ext1", 64, { magen: 70 }), attemptId: attempt }, { ...grade("ict.ext", 50) }]);
    const after = await cardOf("s101");
    expect(after.subjects.find(s => s.subjectId === "ict").components[0].attempts.map(a => a.exam)).toEqual([60, 50]);   // the retake really is a second attempt
    expect(r.jsonBody.after).toEqual(standing(after));
    expect(r.jsonBody.after.subjects.find(s => s.subjectId === "ict").final).toBe(policy === "highest" ? 68 : 61);   // 0.7×60+0.3×88 = 68.4 · 0.7×50+0.3×88 = 61.4
  });

  it("the grade «still needed» of the card, assumed in every missing paper, passes the subject; one less does not — with a magen on record and without", async () => {
    await ready();
    const history = (await cardOf("s101")).subjects.find(s => s.subjectId === "history");
    expect(history.required.kind).toBe("required");
    const finalWith = async g => (await ask("s101", [{ questionnaire: "history.ext1", grade: g }, { questionnaire: "history.ext2", grade: g }])).jsonBody.after.subjects.find(s => s.subjectId === "history");
    const enough = await finalWith(history.required.grade), short = await finalWith(history.required.grade - 1);
    expect([enough.standing, enough.final >= 55, short.standing, short.final < 55]).toEqual(["passed", true, "failed", true]);
  });

  it("nothing is written, and nothing the card withholds is in the answer", async () => {
    await ready();
    const before = snapshot(p.mem);
    const r = await ask("s101", [{ questionnaire: "ict.alt", grade: 88 }]);
    expect(r.status).toBe(200);
    expect(snapshot(p.mem)).toBe(before);
    const text = JSON.stringify(r.jsonBody);
    expect([NOTE, "slim", "estimate", "staffNote", "enteredBy", "attemptId", "what-if-", "identityNumber", "000000101", cohortId, ...Object.values(NAMES)].filter(c => text.includes(c))).toEqual([]);
    expect([Object.keys(r.jsonBody).sort(), Object.keys(r.jsonBody.after).sort(), Object.keys(r.jsonBody.after.subjects[0]).sort()])
      .toEqual([["after", "before", "ok", "refused"], ["certificate", "subjects"], ["final", "labels", "required", "standing", "subjectId"]]);
    for (const name of ["functions/student-bagrut-what-if.js", "lib/bagrut/student-what-if.js"]) {
      const code = readFileSync(new URL("../src/" + name, import.meta.url), "utf8").replace(/^\s*\/\/[^\n]*$/gm, "");
      expect([name, /saveStudent|mutate|upload|setJson|deleteBlob|deleteIfExists|recordAuditEvent|openai|ai-client|fetch\(|https?:\/\//.test(code)]).toEqual([name, false]);
    }
  });
});

describe("BGR50 — who, what, and what is refused", () => {
  it("only the session's own student, whatever the request says of another", async () => {
    await ready();
    const assume = [{ questionnaire: "ict.alt", grade: 88 }], mine = JSON.stringify((await ask("s101", assume)).jsonBody);
    const other = await ask("s101", assume, { body: { assume, studentId: "s102", userId: "s102", cohortId: "x", grades: { "ict.ext": [] }, today: "2030-01-01" }, query: { studentId: "s102" } });
    expect([other.status, JSON.stringify(other.jsonBody) === mine]).toEqual([200, true]);
    expect(JSON.stringify((await ask("s102", assume)).jsonBody) === mine).toBe(false);
  });

  it("no student session, a teacher's or the owner's token: 401; another method: 405; no cohort or no active rules: no card", async () => {
    await ready();
    const body = { assume: [{ questionnaire: "ict.alt", grade: 88 }] };
    for (const token of ["", p.token[ALIA], p.owner, "x.y"]) expect((await whatIf(studentReq({ token, body, headers: { "x-builder-token": p.token[ALIA], authorization: "Bearer " + p.token[ALIA] } }), p.deps)).status).toBe(401);
    for (const method of ["GET", "PUT", "DELETE"]) expect((await ask("s101", [], { method })).status).toBe(405);
    expect((await own(p, "remove-homeroom", { cohortId, classId: "cA" })).status).toBe(200);
    const gone = await ask("s101", body.assume);
    expect([gone.status, gone.jsonBody.code]).toEqual([404, "BAGRUT_NO_CARD"]);
    const early = await ask("s201", body.assume);   // cB is still in the layer
    expect(early.status).toBe(200);
  });

  it("a list the server cannot read is refused whole: never guessed, never cut", async () => {
    await ready();
    const one = { questionnaire: "ict.alt", grade: 88 };
    const thirteen = Array.from({ length: 13 }, (_, i) => ({ questionnaire: "q" + i, grade: 50 }));
    for (const assume of [undefined, null, {}, "x", [], thirteen, [one, one], [{ questionnaire: "ict.alt" }], [{ grade: 5 }], [null], ...[101, -1, 80.5, "80", null, NaN].map(g => [{ questionnaire: "ict.alt", grade: g }]), [{ questionnaire: "x".repeat(65), grade: 5 }]]) {
      const r = await ask("s101", assume);
      expect([JSON.stringify(assume), r.status, r.jsonBody.code]).toEqual([JSON.stringify(assume), 400, "BAGRUT_WHAT_IF_INVALID"]);
    }
    for (const body of [null, [], "x", undefined]) expect((await whatIf(studentReq({ token: tokenOf("s101"), body }), p.deps)).status).toBe(400);
    expect((await ask("s101", thirteen.slice(0, 12))).jsonBody.refused).toHaveLength(12);
  });

  it("only the student's own papers: another subject's, an unknown one and an exempt one change nothing and are named", async () => {
    await ready();
    await enter("s101", [status("history.ext2", "exempt")]);
    const r = await ask("s101", [{ questionnaire: "math.35381", grade: 100 }, { questionnaire: "__proto__", grade: 100 }, { questionnaire: "history.ext2", grade: 100 }]);
    expect([r.status, r.jsonBody.refused]).toEqual([200, ["math.35381", "__proto__", "history.ext2"]]);
    expect(r.jsonBody.after).toEqual(r.jsonBody.before);
  });

  it("a storage error is a 503, never an answer", async () => {
    await ready();
    const real = p.mem.container.getBlobClient.bind(p.mem.container), record = recordName(cohortId, "s101");
    p.mem.container.getBlobClient = name => (name === record ? { download: async () => { throw Object.assign(new Error("storage"), { statusCode: 500 }); } } : real(name));
    const r = await ask("s101", [{ questionnaire: "ict.alt", grade: 88 }]);
    expect([r.status, r.jsonBody.code]).toEqual([503, "BAGRUT_UNAVAILABLE"]);
  });
});

describe("BGR50 — the sittings, oldest first", () => {
  it("each exam grade under its sitting; the school's dates give the order; an undated sitting comes last and says no date", async () => {
    await ready();
    await enter("s101", [{ ...grade("ict.ext", 74, { sessionId: "summer-2026" }) }, grade("ict.alt", 81, { sessionId: "unknown" })]);
    const { timeline } = await cardOf("s101");
    expect(timeline.map(t => [t.session, t.date, t.grades.map(g => g.key + " " + g.exam + (g.counted ? "*" : ""))])).toEqual([
      ["شتاء 2026", "2026-01-25", ["ict.ext 60"]],
      ["صيف 2026", "2026-06-10", ["history.alt 90*"]],                        // each grade under its OWN paper's day
      ["صيف 2026", "2026-06-20", ["ict.ext 74*"]],
      ["موعد بلا تاريخ", null, ["ict.alt 81*"]],
      ["", null, ["math.35381 85*"]]                                        // «علامات أخرى» are the student's too
    ]);                                                                    // history.ext1 holds a magen alone: no exam grade, no line
  });

  // Fail-first on 11814085 (independent review, finding 1): a sitting was dated by any paper of any session of its name.
  const sat = (sessions, attempts) => {
    const c = cjs("../src/lib/shared-finalization/bagrut/engine/index.js").compileRuleSet(cjs("../src/lib/shared-finalization/bagrut/seedRuleSet.js").SEED_RULE_SET);
    const card = studentCardView({ compiled: c, settings: { sessions }, today: "2027-06-01", record: { plan: { trackId: null, subjects: ["ict"], schoolItemsDone: [] }, grades: { "ict.ext": attempts.map(([exam, sessionId], i) => ({ attemptId: "a" + i, status: "graded", exam, sessionId })) } } });
    return card.timeline.map(t => [t.session, t.date, t.grades.map(g => g.exam)]);
  };
  const ext = date => ({ questionnaire: "ict.ext", date });
  it("two sessions of one name are two sittings: a fall is never put in the order of a rise", () => {
    expect(sat([{ sessionId: "w26", label: "شتاء", exams: [ext("2026-01-20")] }, { sessionId: "s26", label: "صيف", exams: [ext("2026-06-20")] }, { sessionId: "w27", label: "شتاء", exams: [ext("2027-01-20")] }], [[60, "s26"], [50, "w27"]]))
      .toEqual([["صيف", "2026-06-20", [60]], ["شتاء", "2027-01-20", [50]]]);
  });
  it("overlapping sessions: the day of the paper itself decides, never another paper's day", () => {
    expect(sat([{ sessionId: "summer", label: "صيف", exams: [{ questionnaire: "ict.alt", date: "2026-05-01" }, ext("2026-07-20")] }, { sessionId: "special", label: "خاص", exams: [ext("2026-06-01")] }], [[60, "summer"], [80, "special"]]))
      .toEqual([["خاص", "2026-06-01", [80]], ["صيف", "2026-07-20", [60]]]);
  });
  it("a session that holds the paper on two days, or not at all, gives it no day", () => {
    expect(sat([{ sessionId: "two", label: "أ", exams: [ext("2026-06-01"), ext("2026-06-09")] }, { sessionId: "none", label: "ب", exams: [{ questionnaire: "ict.alt", date: "2026-01-01" }] }], [[60, "two"], [70, "none"]]))
      .toEqual([["أ", null, [60]], ["ب", null, [70]]]);
  });

  it("a paper two subjects count is listed once", () => {
    const seed = cjs("../src/lib/shared-finalization/bagrut/seedRuleSet.js").SEED_RULE_SET, ict = seed.subjects.find(x => x.subjectId === "ict");
    const c = cjs("../src/lib/shared-finalization/bagrut/engine/index.js").compileRuleSet({ ...seed, tracks: [], subjects: [...seed.subjects, { ...ict, subjectId: "ict.copy" }] });
    const s = c.rules.subjects.filter(x => x.components.some(k => k.questionnaire === "ict.ext")).map(x => x.subjectId);
    expect(s).toEqual(["ict", "ict.copy"]);
    const card = studentCardView({ compiled: c, settings: { sessions: [] }, today: "2026-12-02", record: { plan: { trackId: null, subjects: s, schoolItemsDone: [] }, grades: { "ict.ext": [{ attemptId: "a", status: "graded", exam: 70 }] } } });
    expect(card.timeline).toHaveLength(1);
    expect(card.timeline[0].grades.map(g => g.key)).toEqual(["ict.ext"]);
  });
});

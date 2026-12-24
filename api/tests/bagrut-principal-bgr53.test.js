// BGR53 — «بجروتي+»: what the principal reads beyond the counts (docs/enterprise-bagrut-bgr-plan.md §67): what holds the certificate back and
// the exams ahead, never naming a group of fewer than five students; the layer beside its latest snapshot at least a week old; and the
// week's snapshot, kept when the coordinator opens the reports. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, platform, req, own, mfa, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
const { suppressSummary } = cjs("../src/lib/bagrut/small-counts.js");
const { snapshotName, weekDue, weekBefore } = cjs("../src/lib/bagrut/snapshots.js");
const { scopeReport, summaryOf } = cjs("../src/lib/bagrut/report.js");
const engine = cjs("../src/lib/shared-finalization/bagrut/engine/index.js");
const { SEED_RULE_SET } = cjs("../src/lib/shared-finalization/bagrut/seedRuleSet.js");
const { schoolToday } = cjs("../src/lib/bagrut/clock.js");

let p, cohortId, today;
const get = (who, query) => reports(req({ token: p.token[who], query: { cohortId, ...query } }), p.deps);
const post = (handler, who, action, body) => handler(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), p.deps);
const summary = async () => (await get(DANA, { scope: "principal" })).jsonBody;
const day = n => new Date(Date.parse(today + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const keep = (d, students, eligible) => p.mem.setJson(snapshotName(cohortId, d), {
  schemaVersion: 1, cohortId, day: d, takenAt: d + "T08:00:00.000Z", takenBy: CARMEL, ruleSetId: null,
  totals: { students, byStatus: { eligible, missing: students - eligible, at_risk: 0, impossible: 0, needs_decision: 0, other: 0 } }, classes: []
});
const kept = () => p.mem.names("platform/bagrut/data/" + cohortId + "/snapshots/");
const plan = async (studentId, subjects, trackId = null) => expect((await post(records, ALIA, "save", { scope: "homeroom", classId: "cA", students: [{ studentId, expectedRev: 0, ops: [{ kind: "plan.set", trackId, subjects, schoolItemsDone: [] }] }] })).status).toBe(200);

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
  today = schoolToday(p.clock.t);
  // cA: s101 … s107, seven students
  const room = p.mem.getJson("platform/classes/cA.json"), like = p.mem.getJson("platform/users/s101.json");
  for (const id of ["s103", "s104", "s105", "s106", "s107"]) {
    p.mem.setJson("platform/users/" + id + ".json", { ...like, userId: id, displayName: "طالب تجريبي " + id.slice(1), identityNumber: "000000" + id.slice(1) });
    room.studentIds.push(id);
  }
  p.mem.setJson("platform/classes/cA.json", room);
  const code = (await own(p, "add-principal", { cohortId, accountId: DANA })).jsonBody.enrolmentCode;
  const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: code });
  expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(base32Decode(start.jsonBody.secret), p.clock.t) })).status).toBe(200);
});

describe("BGR53 what holds the certificate back, and the exams ahead", () => {
  it("each reason with how many it holds, the most first; a reason of fewer than five is never named", async () => {
    for (const id of ["s106", "s107"]) await plan(id, ["history", "civics"], "ict");                  // the last two have a track
    const { summary: s } = await summary();
    const at = kind => s.holds.findIndex(h => h.kind === kind);
    expect([s.holds[at("trackNotChosen")].students, s.holds[at("schoolItemMissing")].students]).toEqual([6, 8]);
    expect(at("schoolItemMissing")).toBeLessThan(at("trackNotChosen"));                                // met after it, in the first student
    expect(s.holds.map(h => h.students)).toEqual(s.holds.map(h => h.students).sort((a, b) => b - a));
    expect(s.holds.every(h => h.students >= 5 && Object.keys(h).sort().join() === "kind,labels,students,waiting")).toBe(true);
    const some = { passMark: 55, today, totals: { students: 9, byStatus: {} }, classes: [], subjects: [], holds: [{ kind: "a", students: 5 }, { kind: "b", students: 4 }], exams: [] };
    expect([suppressSummary(some).holds.map(h => h.kind), suppressSummary(some).moreHolds, suppressSummary({ ...some, holds: some.holds.slice(0, 1) }).moreHolds]).toEqual([["a"], true, false]);
  });

  it("an exam ahead: how many lack a grade in it; «fewer than five» is null, and an exam of a subject of fewer than five is not listed", async () => {
    for (const id of ["s101", "s102", "s103", "s104", "s105"]) await plan(id, id === "s105" ? ["history", "civics"] : ["history"]);
    const settings = (await rules(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps)).jsonBody.settings;
    const saved = await post(rules, CARMEL, "sessions-save", { expectedRev: settings.rev, sessions: [{ sessionId: "summer", label: "صيف", exams: [{ questionnaire: "history.ext1", date: day(20) }, { questionnaire: "civics.ext1", date: day(21) }] }] });
    expect(saved.status).toBe(200);
    expect((await summary()).summary.exams.map(e => [e.questionnaire, e.date, e.students])).toEqual([["history.ext1", day(20), 5]]);
    expect((await post(records, ALIA, "save", { scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: 1, ops: [{ kind: "grade.set", questionnaire: "history.ext1", status: "graded", exam: 70 }] }] })).status).toBe(200);
    const answer = await summary();
    expect(answer.summary.exams.map(e => [e.questionnaire, e.students])).toEqual([["history.ext1", null]]);
    expect(Object.keys(answer.summary.exams[0]).sort()).toEqual(["codes", "date", "labels", "questionnaire", "session", "students"]);
    const text = JSON.stringify(answer);
    for (const leak of ["s101", "طالب تجريبي", "studentId", "magen"]) expect(text).not.toContain(leak);
  });

  it("a small layer: no reason, and not even whether there is one", () => {
    const layer = holds => suppressSummary({ passMark: 55, today, totals: { students: 2, byStatus: {} }, classes: [], subjects: [], holds, exams: [{ students: 2 }] });
    expect(layer([])).toEqual(layer([{ kind: "trackNotChosen", labels: null, waiting: false, students: 2, apart: 0 }]));
  });

  // The counts of a requirement and of an exam join subjects: less the large one's, shown, they would tell of the small one's.
  const joined = (small, held) => {
    const student = (n, subjectId) => ({ studentId: "x" + n, subjects: [{ subjectId }] });
    const students = [...Array(10).keys()].map(n => student(n, "math3")).concat([...Array(small).keys()].map(n => student(20 + n, "math5")));
    const labels = { he: "מתמטיקה", ar: "الرياضيات" };
    return suppressSummary(summaryOf({
      passMark: 55, today, totals: { students: students.length, byStatus: {} }, classes: [], students, subjects: [{ subjectId: "math3", labels, units: 3, taking: 10, byStanding: {} }, { subjectId: "math5", labels, units: 5, taking: small, byStanding: {} }],
      slots: [{ name: "الرياضيات", anyOf: ["math3"] }, { name: "الرياضيات", anyOf: ["math5"] }, { name: "أخرى", anyOf: ["math5"] }],
      holds: ["slotUnreachable", "slotOpen", "slotNotChosen"].map(kind => ({ kind, labels, waiting: kind === "slotOpen", students: new Set(students.slice(0, held).map(s => s.studentId)) })),
      exams: [{ date: today, session: "", questionnaire: "shared", labels, codes: [], students: students.slice(4).concat(students[4]).map(s => ({ studentId: s.studentId, subjects: s.subjects })) }]
    }));
  };
  it("a requirement or an exam that joins a subject of a few to a large one never tells of the few", () => {
    const three = joined(3, 8);
    expect([three.holds.map(h => [h.kind, h.students]), three.moreHolds, three.exams.map(e => e.students)]).toEqual([[["slotNotChosen", 8]], true, [6]]);
    const five = joined(5, 8);
    expect([five.holds.map(h => h.kind), five.moreHolds, five.exams.map(e => e.students)]).toEqual([["slotUnreachable", "slotOpen", "slotNotChosen"], false, [11]]);
    expect(five.holds[1]).toEqual({ kind: "slotOpen", labels: { he: "מתמטיקה", ar: "الرياضيات" }, waiting: true, students: 8 });
  });

  it("the server counts what the coordinator's dashboard counts: the same reasons, each student once", async () => {
    const rules = engine.compileRuleSet(SEED_RULE_SET);
    const records = [...Array(7).keys()].map(n => ({ plan: { trackId: n % 3 ? "main" : null, subjects: n % 2 ? ["history", "civics"] : ["history"], schoolItemsDone: [] }, grades: {}, estimate: null }));
    const rooms = ["cA", "cB"].map(classId => ({ classId, name: classId, students: records.map((record, n) => ({ userId: "u" + n, displayName: "x", record })) }));
    const report = scopeReport({ compiled: rules, settings: { sessions: [] }, homerooms: rooms, today }, { holds: true });
    const mine = new Map();
    records.forEach(r => {
      const c = engine.certificateStatus(rules, r.plan, r.grades);
      for (const h of engine.holdReasons(rules, { plan: r.plan, reasons: c.reasons, standings: new Map(c.subjects.map(x => [x.subjectId, x.standing])) })) mine.set(engine.holdKey(h), (mine.get(engine.holdKey(h)) || 0) + 1);
    });
    expect(Object.fromEntries(report.holds.map(h => [engine.holdKey(h), h.students.size]))).toEqual(Object.fromEntries(mine));
    expect(Math.max(...mine.values())).toBe(7);
    // Three students in both classes are six rows and still three people: nothing of theirs is shown.
    const three = suppressSummary(summaryOf(scopeReport({ compiled: rules, settings: { sessions: [] }, homerooms: rooms.map(r => ({ ...r, students: r.students.slice(0, 3) })), today }, { holds: true })));
    expect([three.totals, three.subjects.map(x => [x.taking, x.byStanding]), three.holds, three.moreHolds]).toEqual([{ students: 6, byStatus: null, suppressed: true }, three.subjects.map(x => [x.taking, null]), [], false]);
    expect(three.subjects.map(x => x.taking)).toContain(6);
    const all = suppressSummary(summaryOf(report));
    expect([all.totals.students, all.totals.byStatus !== null, JSON.stringify(all).includes("people")]).toEqual([14, true, false]);
  });

  it("the coordinator's report is as it was: no reason counts in it", async () => {
    expect((await get(CARMEL, { scope: "layer" })).jsonBody.report.holds).toBeUndefined();
  });
});

describe("BGR53 the layer beside an earlier snapshot", () => {
  it("the latest one at least a week old: not yesterday's, not an unreadable one; hidden when that day's layer was small", async () => {
    expect((await summary()).previous).toBeNull();
    keep(day(-1), 8, 1); keep(day(-6), 8, 1);
    expect((await summary()).previous).toBeNull();
    keep(day(-30), 8, 2); keep(day(-7), 8, 3);
    expect((await summary()).previous).toEqual({ day: day(-7), totals: { students: 8, byStatus: expect.objectContaining({ eligible: 3 }) } });
    p.mem.setJson(snapshotName(cohortId, day(-7)), { schemaVersion: 9 });
    expect((await summary()).previous.day).toBe(day(-30));
    keep(day(-7), 4, 1);
    expect((await summary()).previous).toBeNull();
  });
});

describe("BGR53 the snapshots are an addition: a report never waits for them", () => {
  const broken = () => ({ ...p.deps, getContainer: () => new Proxy(p.mem.container, { get: (t, k) => (k === "listBlobsFlat" ? (o => { if (String(o && o.prefix).includes("/snapshots/")) throw new Error("down"); return t.listBlobsFlat(o); }) : typeof t[k] === "function" ? t[k].bind(t) : t[k]) }) });
  it("when they cannot be listed, both reports are answered without them, and the week's is refused, not guessed", async () => {
    const ask = (who, scope) => reports(req({ token: p.token[who], query: { cohortId, scope } }), broken());
    const mine = await ask(CARMEL, "layer"), his = await ask(DANA, "principal");
    expect([mine.status, mine.jsonBody.snapshotDue, Boolean(mine.jsonBody.report)]).toEqual([200, undefined, true]);
    expect([his.status, his.jsonBody.previous, Boolean(his.jsonBody.summary)]).toEqual([200, null, true]);
    expect((await reports(req({ method: "POST", action: "snapshot", body: { cohortId, weekly: true }, token: p.token[CARMEL] }), broken())).status).toBe(503);
    expect(kept()).toEqual([]);
  });

  it("a day that has not come is no snapshot", async () => {
    keep("9999-99-99", 8, 1);
    expect(await weekDue(p.mem.container, cohortId, today)).toBe(true);
  });

  it("an empty layer keeps none by itself", async () => {
    for (const c of ["cA", "cB"]) await own(p, "remove-homeroom", { cohortId, classId: c });
    const r = await get(CARMEL, { scope: "layer" });
    expect([r.status, r.jsonBody.report.totals.students, r.jsonBody.snapshotDue]).toEqual([200, 0, undefined]);
    expect((await post(reports, CARMEL, "snapshot", { weekly: true })).jsonBody).toEqual({ ok: true, snapshot: null });
    expect(kept()).toEqual([]);
  });
});

describe("BGR53 the week's snapshot", () => {
  it("due when none was kept in the last seven days; kept once; the button keeps its own whenever it is pressed", async () => {
    expect((await get(CARMEL, { scope: "layer" })).jsonBody.snapshotDue).toBe(true);
    expect(kept()).toEqual([]);                                                                        // reading keeps nothing
    expect((await post(reports, CARMEL, "snapshot", { weekly: true })).jsonBody.snapshot.day).toBe(today);
    const before = snapshot(p.mem, []);
    expect((await get(CARMEL, { scope: "layer" })).jsonBody.snapshotDue).toBeUndefined();
    expect((await post(reports, CARMEL, "snapshot", { weekly: true })).jsonBody).toEqual({ ok: true, snapshot: null });
    expect(snapshot(p.mem, [])).toBe(before);
    expect((await post(reports, CARMEL, "snapshot", {})).jsonBody.snapshot.day).toBe(today);
  });

  it("the seventh day is due, the sixth is not", async () => {
    keep(day(-6), 8, 1);
    expect(await weekDue(p.mem.container, cohortId, today)).toBe(false);
    expect(await weekDue(p.mem.container, cohortId, day(1))).toBe(true);
    expect((await weekBefore(p.mem.container, cohortId, day(1))).day).toBe(day(-6));
  });

  it("never offered to a homeroom teacher, the principal, one class, the cards or an archived layer; and the archived layer keeps none", async () => {
    for (const [who, query] of [[ALIA, { scope: "homeroom", classId: "cA" }], [DANA, { scope: "principal" }], [CARMEL, { scope: "layer", onlyClass: "cA" }], [CARMEL, { scope: "layer", cards: "1" }]])
      expect([query, (await get(who, query)).jsonBody.snapshotDue]).toEqual([query, undefined]);
    for (const who of [ALIA, DANA]) expect((await post(reports, who, "snapshot", { weekly: true })).status).toBe(404);
    await own(p, "archive", { cohortId });
    expect((await get(CARMEL, { scope: "layer" })).jsonBody.snapshotDue).toBeUndefined();
    expect((await post(reports, CARMEL, "snapshot", { weekly: true })).status).toBe(409);
    expect(kept()).toEqual([]);
  });
});

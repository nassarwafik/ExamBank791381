// BGR39 — «بجروتي+»: small-count suppression in what the layer's PRINCIPAL reads (docs/enterprise-bagrut-bgr-plan.md §53). A class of 1–4
// students shows its size, not its statuses; classes are hidden with it until the totals cannot give them back (two classes or more, five
// students or more together); the totals and a subject the same way; the trend is totals only. The coordinator's reading is unchanged.
// Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, platform, req, own, mfa, cohortWithCoordinator, activateSeedRules } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
const { hiddenGroups, suppressSummary, suppressTrendDays, MIN_GROUP } = cjs("../src/lib/bagrut/small-counts.js");

let p, cohortId;
const PRINCIPAL = { scope: "principal" };
const get = (who, query) => reports(req({ token: p.token[who], query: { cohortId, ...query } }), p.deps);
const sizes = (...n) => n.map(students => ({ students }));
const hidden = (...n) => [...hiddenGroups(sizes(...n))].sort((a, b) => a - b);

async function danaPrincipal() {
  const code = (await own(p, "add-principal", { cohortId, accountId: DANA })).jsonBody.enrolmentCode;
  const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: code });
  expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(base32Decode(start.jsonBody.secret), p.clock.t) })).status).toBe(200);
}
/** More synthetic students: `count` new ones in an existing class (cA, ALIA's) or a new homeroom class cC of ALIA's. */
function addStudents(classId, count, first) {
  const name = "platform/classes/" + classId + ".json";
  const room = p.mem.getJson(name) || { schemaVersion: 1, classId, name: "يب 03 تجريبي", ownerId: ALIA, studentIds: [] };
  for (let i = 0; i < count; i++) {
    const userId = "s" + (first + i);
    p.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "طالب تجريبي " + (first + i), classId, ownerId: room.ownerId, identityNumber: "000000" + userId.slice(-3), code: "000000" + userId.slice(-3), passwordHash: "HASH-CANARY" });
    room.studentIds.push(userId);
  }
  p.mem.setJson(name, room);
}

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
});

describe("BGR39 which groups are hidden", () => {
  it("1–4 students hidden; hidden with the next smallest until two classes and five students together; empty groups never", () => {
    expect(MIN_GROUP).toBe(5);
    expect(hidden(10, 10)).toEqual([]);
    expect(hidden(20, 2)).toEqual([0, 1]);             // the 2 alone would come back as totals − 20
    expect(hidden(20, 30, 2, 3)).toEqual([2, 3]);      // 2 + 3 = 5 students in two classes: enough
    expect(hidden(20, 30, 1, 1)).toEqual([0, 2, 3]);    // 1 + 1 is not enough: the 20 joins them (the 30 stays)
    expect(hidden(4)).toEqual([0]);
    expect(hidden(0, 30)).toEqual([]);                 // an empty class says nothing
    expect(hidden(0, 2, 30)).toEqual([1, 2]);
    expect(hidden(5, 5, 5)).toEqual([]);
  });

  it("whatever is shown, the totals minus the shown classes never isolate fewer than five students", () => {
    for (const n of [[20, 2], [9, 4, 3], [1, 1, 1, 50], [6, 1, 5], [3, 3], [4, 40, 7, 2, 2]]) {
      const set = hiddenGroups(sizes(...n));
      const rest = [...set].reduce((s, i) => s + n[i], 0);
      expect(set.size === 0 || (set.size >= 2 && rest >= 5) || set.size === n.filter(x => x > 0).length).toBe(true);
    }
    const s = suppressSummary({ passMark: 55, today: "2026-12-02", totals: { students: 3, byStatus: { eligible: 3 } }, classes: [], subjects: [{ subjectId: "a", taking: 0, byStanding: { passed: 0 } }, { subjectId: "b", taking: 4, byStanding: { passed: 4 } }] });
    expect([s.totals.byStatus, s.subjects[0].byStanding, s.subjects[1].byStanding]).toEqual([null, { passed: 0 }, null]);
    expect(suppressTrendDays([{ day: "d", takenAt: "t", totals: { students: 4, byStatus: { eligible: 4 } }, classes: [{ classId: "x" }] }])).toEqual([{ day: "d", takenAt: "t", totals: { students: 4, byStatus: null, suppressed: true }, classes: [] }]);
  });
});

describe("BGR39 what the principal reads", () => {
  it("the fixture layer (classes of 2 and 1): sizes only, no status count anywhere", async () => {
    await danaPrincipal();
    const s = (await get(DANA, PRINCIPAL)).jsonBody.summary;
    expect([s.minGroup, s.totals.students, s.totals.byStatus, s.totals.suppressed]).toEqual([5, 3, null, true]);
    expect(s.classes.map(c => [c.classId, c.students, c.byStatus, c.suppressed])).toEqual([["cA", 2, null, true], ["cB", 1, null, true]]);
  });

  it("a larger layer: the big class is shown, the small one and its complement hidden, the totals shown; the coordinator sees all", async () => {
    addStudents("cA", 4, 103);                 // cA: 6
    addStudents("cC", 5, 301);                 // cC: 5 (a new homeroom of ALIA's)
    expect((await own(p, "add-homeroom", { cohortId, classId: "cC" })).status).toBe(200);
    await danaPrincipal();
    const s = (await get(DANA, PRINCIPAL)).jsonBody.summary;
    const byClass = Object.fromEntries(s.classes.map(c => [c.classId, c]));
    expect([byClass.cA.students, byClass.cB.students, byClass.cC.students]).toEqual([6, 1, 5]);
    expect([byClass.cA.byStatus === null, byClass.cB.byStatus === null, byClass.cC.byStatus === null]).toEqual([false, true, true]);
    expect(s.totals.students).toBe(12);
    expect(Object.values(s.totals.byStatus).reduce((a, b) => a + b, 0)).toBe(12);
    for (const x of s.subjects) expect(x.byStanding === null).toBe(x.taking > 0 && x.taking < 5);
    const layer = (await get(CARMEL, { scope: "layer" })).jsonBody.report;
    expect(layer.classes.every(c => c.byStatus && typeof c.byStatus === "object")).toBe(true);   // the coordinator's reading is unchanged
    expect(JSON.stringify(layer)).not.toContain("suppressed");
  });

  it("the trend: totals only, no class row; hidden for a small layer, shown for a larger one; the coordinator's days keep their classes", async () => {
    await danaPrincipal();
    expect((await reports(req({ method: "POST", action: "snapshot", body: { cohortId }, token: p.token[CARMEL] }), p.deps)).status).toBe(200);
    let days = (await get(DANA, { ...PRINCIPAL, view: "trend" })).jsonBody.days;
    expect(days.map(d => [d.totals.students, d.totals.byStatus, d.classes])).toEqual([[3, null, []]]);
    expect((await get(CARMEL, { scope: "layer", view: "trend" })).jsonBody.days[0].classes.length).toBe(2);
    addStudents("cA", 4, 103);
    // today's snapshot again (the same day is replaced): 7 students now
    expect((await reports(req({ method: "POST", action: "snapshot", body: { cohortId }, token: p.token[CARMEL] }), p.deps)).status).toBe(200);
    days = (await get(DANA, { ...PRINCIPAL, view: "trend" })).jsonBody.days;
    expect(days.map(d => [d.totals.students, d.totals.byStatus === null, d.classes])).toEqual([[7, false, []]]);
  });
});

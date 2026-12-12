// BGR31 — «بجروتي+»: the layer's state on a school day, kept, and read as a trend (docs/enterprise-bagrut-bgr-plan.md §45). Real handlers,
// an in-memory container, synthetic data only. Proven: the layer coordinator takes a snapshot of COUNTS only (no student, no name, no
// grade); one per school day (again the same day replaces it); a homeroom teacher takes none and reads her class only — never another
// class's numbers, not even in a total; a stranger gets the 404; an archived layer takes none (409) and still reads its trend; a layer
// with no active rules takes none; a document that is not understood is counted, never shown; deleting the layer erases them.
import { describe, it, expect, beforeEach } from "vitest";
import { ALIA, CARMEL, DANA, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");

let p, cohortId;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const take = (who = CARMEL, id = cohortId) => reports(req({ method: "POST", action: "snapshot", body: { cohortId: id }, token: p.token[who] }), p.deps);
const trend = (who, query) => reports(req({ token: p.token[who], query: { cohortId, view: "trend", ...query } }), p.deps);
const grade = (who, scope, studentId, exam, expectedRev = 0) => records(req({ method: "POST", action: "save", body: { cohortId, ...scope, students: [{ studentId, expectedRev, ops: [{ kind: "grade.set", questionnaire: "history.ext1", status: "graded", exam }] }] }, token: p.token[who] }), p.deps);
const stored = () => p.mem.names("platform/bagrut/data/" + cohortId + "/snapshots/");
// A snapshot kept on an EARLIER school day (sessions here last hours, not days): today's, moved to the day before.
const keptYesterday = () => {
  const [name] = stored();
  const doc = p.mem.getJson(name);
  const day = new Date(Date.parse(doc.day + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  p.mem.setJson(name.replace(doc.day + ".json", day + ".json"), { ...doc, day });
  return day;
};

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
});

describe("BGR31 taking a snapshot", () => {
  it("the coordinator takes the layer's counts on the school day — and nothing else", async () => {
    const r = await take();
    expect([r.status, r.jsonBody.ok]).toEqual([200, true]);
    const names = stored();
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/\/snapshots\/\d{4}-\d{2}-\d{2}\.json$/);
    const doc = p.mem.getJson(names[0]);
    expect(Object.keys(doc).sort()).toEqual(["classes", "cohortId", "day", "ruleSetId", "schemaVersion", "takenAt", "takenBy", "totals"]);
    expect(doc.totals.students).toBeGreaterThan(0);
    expect(doc.classes.map(k => Object.keys(k).sort())).toEqual(doc.classes.map(() => ["byStatus", "classId", "students"]));
    const text = JSON.stringify(doc);
    for (const s of ["s101", "s102", "طالب", "يب 01"]) expect(text).not.toContain(s);      // no student, no name, no class name
    expect(r.jsonBody.snapshot.day).toBe(doc.day);
  });

  it("one per school day: again the same day replaces it; the next day adds one; the trend is oldest first", async () => {
    await take();
    const first = p.mem.getJson(stored()[0]);
    p.clock.t += 60_000;
    await grade(ALIA, HOMEROOM, "s101", 90);
    await take();
    expect(stored()).toHaveLength(1);                                                       // replaced, not added
    expect(p.mem.getJson(stored()[0]).takenAt).not.toBe(first.takenAt);
    const yesterday = keptYesterday();
    await take();
    const t = await trend(CARMEL, { scope: "layer" });
    expect(t.status).toBe(200);
    expect(t.jsonBody.days.map(d => d.day)).toEqual([yesterday, first.day]);                // oldest first
    expect(t.jsonBody.unreadable).toBe(0);
  });

  it("a homeroom teacher takes none; a stranger gets the 404; nothing is written", async () => {
    const before = snapshot(p.mem);
    const h = await take(ALIA);
    expect([h.status, h.jsonBody.code]).toEqual([404, "BAGRUT_NOT_FOUND"]);
    const s = await take(DANA);
    expect([s.status, s.jsonBody.code]).toEqual([404, "BAGRUT_NOT_FOUND"]);
    expect(snapshot(p.mem)).toBe(before);
  });

  it("an archived layer takes none (409) and still reads its trend", async () => {
    await take();
    await own(p, "archive", { cohortId });
    const before = snapshot(p.mem);
    const r = await take();
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(snapshot(p.mem)).toBe(before);
    expect((await trend(CARMEL, { scope: "layer" })).jsonBody.days).toHaveLength(1);
  });
});

describe("BGR31 reading the trend", () => {
  it("a homeroom teacher reads her class only — never another class's numbers, not even in a total", async () => {
    await take();
    const layer = (await trend(CARMEL, { scope: "layer" })).jsonBody.days[0];
    expect(layer.classes.length).toBeGreaterThan(1);
    const mine = (await trend(ALIA, HOMEROOM)).jsonBody.days[0];
    expect(mine.classes.map(k => k.classId)).toEqual(["cA"]);
    const cA = layer.classes.find(k => k.classId === "cA");
    expect(mine.totals).toEqual({ students: cA.students, byStatus: cA.byStatus });
    expect((await trend(ALIA, { scope: "homeroom", classId: "cB" })).status).toBe(404);
    expect((await trend(ALIA, { scope: "layer" })).status).toBe(404);
    expect((await trend(DANA, { scope: "layer" })).status).toBe(404);
  });

  it("a document that is not understood is counted, never shown; a name outside the folder's pattern is ignored", async () => {
    await take();
    const today = p.mem.getJson(stored()[0]);                                                // a valid snapshot, to copy
    const prefix = "platform/bagrut/data/" + cohortId + "/snapshots/";
    p.mem.setJson(prefix + "2026-01-01.json", { ...today, day: "2026-01-01", totals: { students: -1, byStatus: today.totals.byStatus } });   // not a count
    p.mem.setJson(prefix + "2026-01-02.json", { ...today, day: "2026-01-03" });                                                         // its day is not its name
    p.mem.setJson(prefix + "notes.json", { anything: true });
    const t = (await trend(CARMEL, { scope: "layer" })).jsonBody;
    expect(t.days).toHaveLength(1);
    expect(t.unreadable).toBe(2);
  });

  it("a layer with no active rules takes none and reads an empty trend", async () => {
    p = platform();
    ({ cohortId } = await cohortWithCoordinator(p));
    const before = snapshot(p.mem);
    const r = await take();
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_NO_RULESET"]);
    expect(snapshot(p.mem)).toBe(before);
    expect((await trend(CARMEL, { scope: "layer" })).jsonBody).toMatchObject({ ok: true, days: [], unreadable: 0 });
  });

  it("deleting the layer erases its snapshots", async () => {
    await take();
    keptYesterday();
    for (const classId of ["cA", "cB"]) await own(p, "remove-homeroom", { cohortId, classId });
    await own(p, "remove-coordinator", { cohortId, accountId: CARMEL });
    const d = await own(p, "delete-cohort", { cohortId, confirmLabel: "طبقة خريجي 2027 (تجريبية)" });
    expect([d.status, d.jsonBody.erased.snapshots]).toEqual([200, 2]);
    expect(stored()).toEqual([]);
  });
});

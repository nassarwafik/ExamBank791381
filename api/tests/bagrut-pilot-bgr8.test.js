// BGR8 — «بجروتي+»: the production MEASURE of a report (docs/operations-bagrut-pilot.md §7, docs/enterprise-bagrut-bgr-plan.md §22).
// Real handlers, the real request context of lib/observability.js with its sink captured, an in-memory container, TEST data only.
//   · every report served — the coordinator's, the homeroom teacher's, the export, the owner's — leaves ONE `bagrut.report.measured` line:
//     who asked (layer / homeroom / owner), whether it was the export or carried cards, and the counts and the duration
//   · that line carries counts and a duration only: no cohort, class or student id, no name, no identity number, no grade
//   · a refusal, a 503 or a cohort without rules leaves no measure; a logger that fails never changes the answer
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, platform, req, cohortWithCoordinator, activateSeedRules } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: reports } = await import("../src/functions/bagrut-reports.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: ownerBagrut } = await import("../src/functions/owner-bagrut.js");
const observability = cjs("../src/lib/observability.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { logReportMeasure } = cjs("../src/lib/bagrut/report.js");

const FIELDS = ["cards", "classes", "durationMs", "event", "exams", "export", "level", "method", "requestId", "route", "students", "timestamp", "via"];
const LAYER = cohortId => ({ cohortId, scope: "layer" });
const HOME = (cohortId, classId = "cA") => ({ cohortId, scope: "homeroom", classId });

let p, cohortId, lines;
beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  lines = [];
  observability.setSink(record => lines.push(JSON.parse(JSON.stringify(record))));
});
afterEach(() => observability.resetSink());

const measures = () => lines.filter(l => l.event === "bagrut.report.measured");
const observed = (request, route) => observability.createRequestContext(request, { route });
async function teacher(who, { action = "", body = null, query = null } = {}) {
  const request = req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] || who });
  return reports(request, p.deps, observed(request, "bagrut-reports"));
}
async function owner(query) {
  const h = { "x-owner-token": p.owner };
  const url = new URL("https://x.invalid/api/owner-bagrut/report?" + new URLSearchParams(query));
  const request = { method: "GET", url: url.href, params: { action: "report" }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => ({}) };
  return ownerBagrut(request, p.deps, observed(request, "owner-bagrut"));
}
async function withGrades() {
  await activateSeedRules(p, cohortId);
  for (const [studentId, who, scope] of [["s101", ALIA, { scope: "homeroom", classId: "cA" }], ["s201", CARMEL, { scope: "layer" }]]) {
    const stored = p.mem.getJson(recordName(cohortId, studentId));
    const r = await records(req({ method: "POST", action: "save", body: { cohortId, ...scope, students: [{ studentId, expectedRev: stored ? stored.rev : 0, ops: [{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 87 }] }] }, token: p.token[who] }), p.deps);
    expect([r.status, r.jsonBody.results[0].ok]).toEqual([200, true]);
  }
  lines.length = 0;
}

describe("BGR8 — every report served leaves one measure: counts and a duration", () => {
  it("the coordinator's layer, one of its classes, the cards, the export, the homeroom teacher's class and the owner's reading", async () => {
    await withGrades();
    const asked = [
      [() => teacher(CARMEL, { query: LAYER(cohortId) }), { via: "layer", export: false, cards: false, classes: 2, students: 3 }],
      [() => teacher(CARMEL, { query: { ...LAYER(cohortId), onlyClass: "cB" } }), { via: "layer", export: false, cards: false, classes: 1, students: 1 }],
      [() => teacher(CARMEL, { query: { ...LAYER(cohortId), onlyClass: "cA", cards: "1" } }), { via: "layer", export: false, cards: true, classes: 1, students: 2 }],
      [() => teacher(CARMEL, { action: "export", body: { cohortId } }), { via: "layer", export: true, cards: false, classes: 2, students: 3 }],
      [() => teacher(ALIA, { query: HOME(cohortId) }), { via: "homeroom", export: false, cards: false, classes: 1, students: 2 }],
      [() => owner({ cohortId }), { via: "owner", export: false, cards: false, classes: 2, students: 3 }]
    ];
    for (const [ask, expected] of asked) {
      lines.length = 0;
      const r = await ask();
      expect(r.status).toBe(200);
      const [m, ...more] = measures();
      expect(more).toEqual([]);
      expect({ via: m.via, export: m.export, cards: m.cards, classes: m.classes, students: m.students }).toEqual(expected);
      expect([m.level, m.exams, Object.keys(m).sort()]).toEqual(["info", r.jsonBody.report.exams.length, FIELDS]);
      expect(Number.isFinite(m.durationMs) && m.durationMs >= 0).toBe(true);
      expect(m.students).toBe(r.jsonBody.report.totals.students);
    }
  });

  it("the line names no cohort, class or student, and carries no name, identity number or grade", async () => {
    await withGrades();
    await teacher(CARMEL, { action: "export", body: { cohortId } });
    await teacher(CARMEL, { query: { ...LAYER(cohortId), onlyClass: "cA", cards: "1" } });
    await owner({ cohortId });
    expect(measures().length).toBe(3);
    // Every value is a count, a flag, a duration or the route's own label: a grade has no field to sit in (FIELDS above).
    for (const m of measures()) expect([typeof m.classes, typeof m.students, typeof m.exams, typeof m.export, typeof m.cards, ["layer", "homeroom", "owner"].includes(m.via)]).toEqual(["number", "number", "number", "boolean", "boolean", true]);
    const text = JSON.stringify(measures());
    for (const canary of [cohortId, "\"cA\"", "\"cB\"", "s101", "s102", "s201", "000000", "طالب تجريبي", "ict", "eligible", "missing"]) expect([canary, text.includes(canary)]).toEqual([canary, false]);
  });
});

describe("BGR8 — no measure without a report; a logger never changes the answer", () => {
  it("a refusal, a missing factor, a cohort without rules and a storage error leave no measure", async () => {
    expect((await teacher(CARMEL, { query: LAYER(cohortId) })).jsonBody.report).toBe(null);          // no active rules yet
    expect((await owner({ cohortId })).jsonBody.report).toBe(null);
    expect((await teacher(CARMEL, { action: "export", body: { cohortId } })).jsonBody.report).toBe(null);
    expect(measures()).toEqual([]);
    await withGrades();
    expect((await teacher(ALIA, { query: LAYER(cohortId) })).status).toBe(404);
    expect((await teacher(DANA, { query: HOME(cohortId) })).status).toBe(404);
    expect((await teacher(CARMEL, { query: { ...LAYER(cohortId), onlyClass: "cZ" } })).status).toBe(404);
    expect((await teacher(ALIA, { action: "export", body: { cohortId } })).status).toBe(404);
    const storage = cjs("../src/lib/platform-storage.js");
    const failing = { ...p.deps, downloadJsonOrNull: async (container, name) => { if (String(name).startsWith("platform/users/s")) throw new Error("storage down"); return storage.downloadJsonOrNull(container, name); } };
    const request = req({ method: "GET", query: LAYER(cohortId), token: p.token[CARMEL] });
    expect((await reports(request, failing, observed(request, "bagrut-reports"))).status).toBe(503);
    expect(measures()).toEqual([]);
  });

  it("a logger that throws, or none at all, leaves the report exactly as it is", async () => {
    await withGrades();
    const plain = await reports(req({ method: "GET", query: LAYER(cohortId), token: p.token[CARMEL] }), p.deps);
    const broken = { logInfo: () => { throw new Error("log down"); }, logError: () => { throw new Error("log down"); }, durationMs: () => { throw new Error("clock down"); } };
    const withBroken = await reports(req({ method: "GET", query: LAYER(cohortId), token: p.token[CARMEL] }), p.deps, broken);
    expect([withBroken.status, withBroken.jsonBody]).toEqual([200, plain.jsonBody]);
    for (const obs of [null, undefined, {}, { logInfo: "no" }]) expect(() => logReportMeasure(obs, { via: "layer", classes: 1, report: plain.jsonBody.report })).not.toThrow();
    expect(() => logReportMeasure({ logInfo: () => {} }, { via: "layer", classes: 1, report: null })).not.toThrow();
  });
});

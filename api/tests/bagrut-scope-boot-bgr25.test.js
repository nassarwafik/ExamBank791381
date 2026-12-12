// BGR25 — «بجروتي+»: the module's first screen on a large platform (docs/enterprise-bagrut-bgr-plan.md §39).
//   · every homeroom of every cohort is asked «is it yours?» a bounded number at a time, never one after another
//   · the class document decides; the pointer is read only for a class the teacher owns
//   · the answer is the same, in the same order; a storage error is still a 503, never a shorter list
//   · the measure carries counts only
// Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, BASIL, CARMEL, platform, req, cohortWithCoordinator } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: scopeRoute } = await import("../src/functions/bagrut-scope.js");
const { cohortDocName, homeroomPointerName } = cjs("../src/lib/bagrut/cohorts.js");
const storage = cjs("../src/lib/platform-storage.js");

let p, cohortId;
const OTHER = "t_00000000000000e1";
/** `n` more cohorts, each with `rooms` homerooms owned by another teacher; ALIA owns the class at `aliaAt` of cohort `aliaIn`. */
function plantCohorts(n, rooms, { aliaIn = -1, aliaAt = 0 } = {}) {
  const ids = [];
  for (let c = 0; c < n; c++) {
    const id = "bc_" + (0xa000 + c).toString(16).padStart(16, "0");
    const homerooms = [];
    for (let r = 0; r < rooms; r++) {
      const classId = "pc" + c + "x" + r;
      const owner = c === aliaIn && r === aliaAt ? ALIA : OTHER;
      p.mem.setJson("platform/classes/" + classId + ".json", { schemaVersion: 1, classId, name: "صف تجريبي " + c + "-" + r, ownerId: owner, studentIds: [] });
      p.mem.setJson(homeroomPointerName(classId), { schemaVersion: 1, classId, cohortId: id });
      homerooms.push({ classId, addedAt: "2026-09-01T00:00:00.000Z", addedBy: "owner" });
    }
    p.mem.setJson(cohortDocName(id), { schemaVersion: 1, cohortId: id, label: "طبقة تجريبية " + c, graduationYear: 2030, schoolId: "", ruleSetId: null, homerooms, coordinators: [], status: "active", createdAt: "2026-09-01T00:00:00.000Z", createdBy: "owner", updatedAt: "2026-09-01T00:00:00.000Z" });
    ids.push(id);
  }
  return ids;
}
/** Every class and pointer read, and the most reads in flight at once. */
function watching(fail = null) {
  const seen = { classes: 0, pointers: 0, inFlight: 0, peak: 0 };
  const deps = {
    ...p.deps,
    downloadJsonOrNull: async (container, name) => {
      seen.inFlight++; seen.peak = Math.max(seen.peak, seen.inFlight);
      if (name.startsWith("platform/classes/")) seen.classes++;
      if (name.startsWith("platform/bagrut/homerooms/")) seen.pointers++;
      try {
        await new Promise(r => setTimeout(r, 1));
        if (fail && fail(name)) throw Object.assign(new Error("storage down"), { statusCode: 500 });
        return await storage.downloadJsonOrNull(container, name);
      } finally { seen.inFlight--; }
    }
  };
  return { seen, deps };
}
const boot = (who, deps = p.deps, obs = null) => scopeRoute(req({ token: p.token[who] }), deps, obs);

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
});

describe("BGR25 — the first screen on a platform of many cohorts", () => {
  it("asks a bounded number of classes at a time, never one after another, and gives the same answer in the same order", async () => {
    const planted = plantCohorts(30, 10, { aliaIn: 17, aliaAt: 4 });
    const { seen, deps } = watching();
    const r = await boot(ALIA, deps);
    expect(r.status).toBe(200);
    // Her real homeroom (cA in the fixture's cohort) and the planted one, each under its cohort, in the cohorts' order.
    const mine = r.jsonBody.cohorts.map(c => [c.cohortId, c.layer, c.homerooms.map(h => h.classId)]);
    expect(mine).toEqual([[cohortId, null, ["cA"]], [planted[17], null, ["pc17x4"]]]);   // by graduation year (2027, then 2030)
    expect(seen.peak).toBeGreaterThan(1);
    expect(seen.peak).toBeLessThanOrEqual(storage.getReadConcurrency());
    expect(seen.classes).toBe(300 + 2);                                                 // every homeroom's class once: the class decides
    expect(seen.pointers).toBe(2);                                                      // the pointer only for the classes she owns
  });

  it("the coordinator's entry is there with the state of the second factor; a teacher with nothing gets an empty list", async () => {
    plantCohorts(5, 4);
    const coordinator = await boot(CARMEL);
    expect(coordinator.jsonBody.cohorts.map(c => [c.cohortId, c.layer, c.homerooms])).toEqual([[cohortId, { steppedUp: true }, []]]);
    const basil = await boot(BASIL);
    expect(basil.jsonBody.cohorts.map(c => [c.cohortId, c.homerooms.map(h => h.classId)])).toEqual([[cohortId, ["cB"]]]);
  });

  it("a storage error on ANY class is a 503 — never a shorter list", async () => {
    plantCohorts(10, 6);
    const { deps } = watching(name => name === "platform/classes/pc7x3.json");
    const r = await boot(ALIA, deps);
    expect([r.status, r.jsonBody.code, r.jsonBody.cohorts]).toEqual([503, "BAGRUT_UNAVAILABLE", undefined]);
  });

  it("the measure says how much the platform has, and nothing else", async () => {
    plantCohorts(4, 3);
    const lines = [];
    const obs = { logInfo: (event, data) => lines.push([event, data]), logError: () => {}, durationMs: () => 12 };
    expect((await boot(ALIA, p.deps, obs)).status).toBe(200);
    expect(lines).toEqual([["bagrut.scope.measured", { cohorts: 5, homerooms: 14, entries: 1, durationMs: 12 }]]);
  });
});

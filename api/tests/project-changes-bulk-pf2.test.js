import { describe, it, expect } from "vitest";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { getProjectDefinition, getStorageNamespace } from "../src/lib/project-tracker/registry.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Phase PF2 — `changes.bulk`: the student profile's «حفظ التغييرات» in ONE request. Each pair carries its own score (as
// score.bulk: stale-guarded by `expected`, null clears) and/or its own workflow status (as progress.bulk), applied in ONE
// CAS round per student: the score first, then the status — and never the status of a stage whose score was refused
// (`skipped`), the rule the profile applied with two requests (score.bulk THEN progress.bulk without the failed stages).
// The stored document is the one those two requests produced; every change is audited once, `via: "changes.bulk"`.
// Fail-first: run against 15d65794fadc6e2edce159dc45a6f7275f9d4585 (the action did not exist: 400 «إجراء غير معروف»).

const NOW = "2026-10-01T10:00:00.000Z";

// The same proofs for every project that has a project tracker: the save path is shared, the stage counts differ.
describe.each(["794589", "883589", "899373"])("project %s", CODE => {
  const NS = getStorageNamespace(CODE);
  const STAGES = getProjectDefinition(CODE).stages.filter(s => s.active === true).map(s => s.stageId);
  const N = STAGES.length;   // every active stage of the project (794589: 20, 883589: 18, 899373: 11)
  const user = (id, cid) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id });
  const room = (id, extra = {}) => ({ classId: id, name: "صف " + id, grade: "11", schoolYear: "2026", active: true, status: "active", studentIds: [], programCodes: [CODE], createdAt: NOW, updatedAt: NOW, ...extra });

  function setup(seed = {}) {
    const ctx = createMemoryContainer({
      "platform/classes/c1.json": room("c1"),
      "platform/users/s1.json": user("s1", "c1"), "platform/users/s2.json": user("s2", "c1"), "platform/users/x1.json": user("x1", "c2"),
      ...seed
    });
    const writes = new Map();
    const c = ctx.container;
    const container = { ...c, getBlockBlobClient: n => { const b = c.getBlockBlobClient(n); return { ...b, upload: (...a) => { writes.set(n, (writes.get(n) || 0) + 1); return b.upload(...a); } }; } };
    const audits = [], milestones = [];
    const deps = {
      requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }),
      container, getContainer: () => container,
      recordAuditEvent: async (_c, ev) => { audits.push(ev); },
      recordProjectMilestones: async (_c, ev) => { milestones.push(ev); }
    };
    const call = async body => (await tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: CODE, classId: "c1", ...body }) }, deps));
    const save = items => call({ action: "changes.bulk", items });
    const progress = sid => ctx.getJson(NS.progressName("c1", sid));
    const progressWrites = sid => writes.get(NS.progressName("c1", sid)) || 0;
    const reset = () => { writes.clear(); audits.length = 0; milestones.length = 0; };
    return { ctx, call, save, progress, progressWrites, reset, audits, milestones };
  }
  // The stored document without what differs between two requests and one (times, random event ids).
  const shape = doc => ({
    stages: Object.fromEntries(Object.entries(doc.stages).map(([id, st]) => { const { updatedAt: _u, approvedAt: _a, ...rest } = st; return [id, rest]; })),
    history: doc.history.map(({ eventId: _e, createdAt: _c, ...rest }) => rest)
  });

  describe("PF2 changes.bulk — scores and approvals in one request", () => {
    it("saves a score and approves every active stage with ONE write, the score event before the status event of each stage", async () => {
      const t = setup();
      await t.call({ action: "program.activate" });
      t.reset();
      const stages = STAGES;   // every active stage
      const r = await t.save(stages.map((stageId, i) => ({ studentId: "s1", stageId, score: 60 + i, expected: null, status: "approved" })));
      expect(r.status).toBe(200);
      expect(r.jsonBody.totals).toEqual({ requested: N, failed: 0, scores: { requested: N, changed: N, unchanged: 0, failed: 0 }, statuses: { requested: N, changed: N, unchanged: 0, failed: 0 } });
      expect(r.jsonBody.readyChanged).toBe(true);
      expect(r.jsonBody.results[0]).toEqual({ studentId: "s1", stageId: stages[0], ok: true, parts: { score: { ok: true, changed: true, status: "not_started", score: 60 }, status: { ok: true, changed: true, status: "approved", score: 60 } } });
      expect(t.progressWrites("s1")).toBe(1);
      const doc = t.progress("s1");
      stages.forEach((s, i) => expect(doc.stages[s]).toMatchObject({ status: "approved", score: 60 + i, approvedBy: "teacher-1" }));
      expect(doc.history.map(h => [h.stageId, h.type])).toEqual(stages.flatMap(s => [[s, "score"], [s, "status"]]));
      expect(t.audits.map(a => [a.action, a.targetId.split("/").pop(), a.details.via])).toEqual(stages.flatMap(s => [["project.stage.score", s, "changes.bulk"], ["project.stage.approve", s, "changes.bulk"]]));
      expect(t.milestones).toHaveLength(2 * N);   // one per score and one per status change
      for (let i = 1; i < 2 * N; i++) expect(t.milestones[i].before).toEqual(t.milestones[i - 1].after);
    });

    it("stores the same document as score.bulk followed by progress.bulk", async () => {
      const one = setup(), two = setup();
      const stages = STAGES.slice(0, 5);
      await one.save(stages.map((stageId, i) => ({ studentId: "s1", stageId, score: 50 + i, status: i % 2 ? "approved" : undefined })));
      await two.call({ action: "score.bulk", items: stages.map((stageId, i) => ({ studentId: "s1", stageId, score: 50 + i })) });
      await two.call({ action: "progress.bulk", status: "approved", items: stages.filter((_, i) => i % 2).map(stageId => ({ studentId: "s1", stageId })) });
      // Two requests append the scores of every stage, then the approvals; one request keeps each stage's pair together.
      const byStage = doc => { const h = shape(doc).history; return stages.map(s => h.filter(e => e.stageId === s)); };
      expect(shape(one.progress("s1")).stages).toEqual(shape(two.progress("s1")).stages);
      expect(byStage(one.progress("s1"))).toEqual(byStage(two.progress("s1")));
    });

    it("never approves a stage whose score was refused as stale; the other stages are written", async () => {
      const t = setup();
      await t.save([{ studentId: "s1", stageId: STAGES[0], score: 50 }]);
      t.reset();
      const r = await t.save([
        { studentId: "s1", stageId: STAGES[0], score: 55, expected: 40, status: "approved" },
        { studentId: "s1", stageId: STAGES[1], score: 70, expected: null, status: "approved" }
      ]);
      expect(r.jsonBody.results[0]).toEqual({ studentId: "s1", stageId: STAGES[0], ok: false, parts: { score: { ok: false, error: "stale", score: 50 }, status: { ok: false, error: "skipped" } } });
      expect(r.jsonBody.results[1].ok).toBe(true);
      expect(r.jsonBody.totals).toEqual({ requested: 2, failed: 1, scores: { requested: 2, changed: 1, unchanged: 0, failed: 1 }, statuses: { requested: 2, changed: 1, unchanged: 0, failed: 1 } });
      const doc = t.progress("s1");
      expect(doc.stages[STAGES[0]]).toMatchObject({ status: "not_started", score: 50 });
      expect(doc.stages[STAGES[1]]).toMatchObject({ status: "approved", score: 70 });
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.audits.map(a => [a.action, a.targetId.split("/").pop()])).toEqual([["project.stage.score", STAGES[1]], ["project.stage.approve", STAGES[1]]]);
    });

    it("approves a stage whose score is unchanged; a stage already approved is reported unchanged", async () => {
      const t = setup();
      await t.save([{ studentId: "s1", stageId: STAGES[0], score: 50 }, { studentId: "s1", stageId: STAGES[1], status: "approved" }]);
      t.reset();
      const r = await t.save([
        { studentId: "s1", stageId: STAGES[0], score: 50, expected: 50, status: "approved" },
        { studentId: "s1", stageId: STAGES[1], status: "approved" }
      ]);
      expect(r.jsonBody.results.map(x => x.parts)).toEqual([
        { score: { ok: true, changed: false, score: 50 }, status: { ok: true, changed: true, status: "approved", score: 50 } },
        { status: { ok: true, changed: false } }
      ]);
      expect(t.audits.map(a => a.action)).toEqual(["project.stage.approve"]);
      expect(t.progressWrites("s1")).toBe(1);
    });

    it("writes a status alone, a score alone and a cleared score; reopening an approved stage keeps its score", async () => {
      const t = setup();
      await t.save([{ studentId: "s1", stageId: STAGES[0], score: 80, status: "approved" }, { studentId: "s1", stageId: STAGES[1], score: 30 }]);
      t.reset();
      const r = await t.save([
        { studentId: "s1", stageId: STAGES[0], status: "in_progress" },
        { studentId: "s1", stageId: STAGES[1], score: null, expected: 30 },
        { studentId: "s1", stageId: STAGES[2], score: 90 }
      ]);
      expect(r.jsonBody.totals.failed).toBe(0);
      expect(r.jsonBody.readyChanged).toBe(true);
      const doc = t.progress("s1");
      expect(doc.stages[STAGES[0]]).toMatchObject({ status: "in_progress", score: 80 });
      expect(doc.stages[STAGES[0]].approvedAt).toBeUndefined();
      expect(doc.stages[STAGES[1]].score).toBeUndefined();
      expect(doc.stages[STAGES[2]]).toMatchObject({ status: "not_started", score: 90 });
      expect(t.audits.map(a => a.action)).toEqual(["project.stage.status_change", "project.stage.score", "project.stage.score"]);
    });

    it("refuses both parts of a pair for a foreign student or an inactive stage; the rest is written", async () => {
      const t = setup();
      await t.call({ action: "program.activate" });
      const cfg = t.ctx.getJson(NS.configName("c1"));
      t.ctx.setJson(NS.configName("c1"), { ...cfg, stages: cfg.stages.map(s => (s.stageId === STAGES[1] ? { ...s, active: false } : s)) });
      const r = await t.save([
        { studentId: "x1", stageId: STAGES[0], score: 50, status: "approved" },
        { studentId: "s1", stageId: STAGES[1], score: 50, status: "approved" },
        { studentId: "s1", stageId: STAGES[0], score: 60, status: "approved" }
      ]);
      expect(r.jsonBody.results.map(x => [x.ok, x.parts.score.error || "", x.parts.status.error || ""])).toEqual([[false, "not_member", "not_member"], [false, "stage_inactive", "stage_inactive"], [true, "", ""]]);
      expect(t.ctx.has(NS.progressName("c1", "x1"))).toBe(false);
      expect(t.progress("s1").stages[STAGES[1]]).toBeUndefined();
    });

    it("one write per student when the request carries several students", async () => {
      const t = setup();
      await t.save([
        { studentId: "s1", stageId: STAGES[0], score: 61, status: "approved" }, { studentId: "s2", stageId: STAGES[0], score: 62, status: "approved" },
        { studentId: "s1", stageId: STAGES[1], score: 63 }, { studentId: "s2", stageId: STAGES[1], status: "approved" }
      ]);
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.progressWrites("s2")).toBe(1);
      expect(t.progress("s2").stages[STAGES[1]]).toMatchObject({ status: "approved" });
    });

    it("validation failures write nothing at all", async () => {
      const t = setup();
      const bad = [
        undefined, [],
        [{ studentId: "s1", stageId: STAGES[0] }],                                                     // neither a score nor a status
        [{ studentId: "s1", stageId: STAGES[0], score: 101 }],
        [{ studentId: "s1", stageId: STAGES[0], score: "abc" }],
        [{ studentId: "s1", stageId: STAGES[0], status: "finished" }],
        [{ studentId: "s1", stageId: STAGES[0], expected: 10, status: "approved" }],                  // a stale guard without a score
        [{ studentId: "s1", stageId: STAGES[0], status: "approved", note: "x" }],
        [{ studentId: "s1", stageId: STAGES[0], score: 1 }, { studentId: "s1", stageId: STAGES[0], status: "approved" }],
        [{ studentId: "", stageId: STAGES[0], score: 1 }],
        Array.from({ length: 301 }, (_, i) => ({ studentId: "s" + i, stageId: STAGES[0], score: 1 }))
      ];
      for (const items of bad) expect((await t.save(items)).status).toBe(400);
      expect((await t.call({ action: "changes.bulk", status: "approved", items: [{ studentId: "s1", stageId: STAGES[0], score: 1 }] })).status).toBe(400);
      expect(t.ctx.names(NS.progressPrefix("c1"))).toEqual([]);
      expect(t.audits).toHaveLength(0);
    });

    it("an archived class refuses the save", async () => {
      const t = setup({ "platform/classes/c1.json": room("c1", { status: "archived", active: false }) });
      expect((await t.save([{ studentId: "s1", stageId: STAGES[0], score: 50, status: "approved" }])).status).toBe(403);
      expect(t.ctx.names(NS.progressPrefix("c1"))).toEqual([]);
    });

    it("another teacher's tenant cannot save into this class", async () => {
      const t = setup({ "platform/classes/c1.json": room("c1", { ownerId: "teacher-9" }) });
      const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1", am: "multi-user" } }), container: t.ctx.container, getContainer: () => t.ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
      const r = await tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: CODE, classId: "c1", action: "changes.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 50, status: "approved" }] }) }, deps);
      expect(r.status).toBe(404);
      expect(t.ctx.names(NS.progressPrefix("c1"))).toEqual([]);
    });
  });
});

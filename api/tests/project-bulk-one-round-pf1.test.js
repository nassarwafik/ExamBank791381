import { describe, it, expect } from "vitest";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { getProjectDefinition, getStorageNamespace } from "../src/lib/project-tracker/registry.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Phase PF1 — the speed of «حفظ التغييرات» in a student's profile. `score.bulk` and `progress.bulk` wrote every
// (student, stage) pair in its OWN read-modify-write round: for one student with 20 stages that is 20 reads of the
// student's account, 20 of the class snapshot, 20 of the progress document and 20 writes of the same document, one after
// another (~120 storage round trips per request, ~20 s in production for a single save). Now the pairs of ONE student are
// applied in order, in memory, inside ONE compare-and-set round of that student's document: the same per-pair results,
// history events, stale guard, milestones and audit records, with one read of each document and one write.
// Fail-first: run against 17aa04ebe148a12b46417980fa056bb51266ac8f (one write per pair).

const NOW = "2026-10-01T10:00:00.000Z";

// The same proofs for every project that has a project tracker: the save path is shared, the stage counts differ.
describe.each(["794589", "883589", "899373"])("project %s", CODE => {
  const NS = getStorageNamespace(CODE);
  const STAGES = getProjectDefinition(CODE).stages.filter(s => s.active === true).map(s => s.stageId);
  const N = STAGES.length;   // every active stage of the project (794589: 20, 883589: 18, 899373: 11)
  const user = (id, cid) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id });
  const room = id => ({ classId: id, name: "صف " + id, grade: "11", schoolYear: "2026", active: true, status: "active", studentIds: [], programCodes: [CODE], createdAt: NOW, updatedAt: NOW });

  function setup({ hooks = {}, recDelay = 0 } = {}) {
    const ctx = createMemoryContainer({
      "platform/classes/c1.json": room("c1"),
      "platform/users/s1.json": user("s1", "c1"), "platform/users/s2.json": user("s2", "c1"), "platform/users/x1.json": user("x1", "c2")
    }, hooks);
    const reads = new Map(), writes = new Map();
    const bump = (m, n) => m.set(n, (m.get(n) || 0) + 1);
    const c = ctx.container;
    const container = {
      ...c,
      getBlobClient: n => { const b = c.getBlobClient(n); return { ...b, download: (...a) => { bump(reads, n); return b.download(...a); } }; },
      getBlockBlobClient: n => { const b = c.getBlockBlobClient(n); return { ...b, upload: (...a) => { bump(writes, n); return b.upload(...a); } }; }
    };
    const audits = [], milestones = [];
    let inFlight = 0, maxInFlight = 0;
    const deps = {
      requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }),
      container, getContainer: () => container,
      recordAuditEvent: async (_c, ev) => {
        audits.push(ev); inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
        try { if (recDelay) await new Promise(r => setTimeout(r, recDelay)); } finally { inFlight--; }
      },
      recordProjectMilestones: async (_c, ev) => { milestones.push(ev); }
    };
    const call = async body => (await tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: CODE, classId: "c1", ...body }) }, deps));
    const progress = sid => ctx.getJson(NS.progressName("c1", sid));
    const reset = () => { reads.clear(); writes.clear(); audits.length = 0; milestones.length = 0; maxInFlight = 0; };
    const progressWrites = sid => writes.get(NS.progressName("c1", sid)) || 0;
    const userReads = sid => reads.get("platform/users/" + sid + ".json") || 0;
    const configReads = () => reads.get(NS.configName("c1")) || 0;
    return { ctx, call, progress, reset, progressWrites, userReads, configReads, audits, milestones, maxInFlight: () => maxInFlight };
  }

  describe("PF1 score.bulk — one student's pairs in one write", () => {
    it("writes the student's document once for every active stage, reading the account and the snapshot once", async () => {
      const t = setup();
      await t.call({ action: "program.activate" });
      t.reset();
      const items = STAGES.map((stageId, i) => ({ studentId: "s1", stageId, score: 60 + i, expected: null }));
      const r = await t.call({ action: "score.bulk", items });
      expect(r.status).toBe(200);
      expect(r.jsonBody.totals).toEqual({ requested: N, changed: N, unchanged: 0, failed: 0 });
      expect(r.jsonBody.results.map(x => [x.stageId, x.ok, x.score])).toEqual(items.map(x => [x.stageId, true, x.score]));
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.userReads("s1")).toBe(1);
      expect(t.configReads()).toBe(1);
      // Same document as twenty separate writes: every score, one score event per pair in the request's order.
      const doc = t.progress("s1");
      for (const x of items) expect(doc.stages[x.stageId].score).toBe(x.score);
      expect(doc.history.filter(h => h.type === "score").map(h => [h.stageId, h.fromScore, h.toScore])).toEqual(items.map(x => [x.stageId, null, x.score]));
      expect(t.audits).toHaveLength(N);
      expect(t.audits.map(a => a.details.stageId)).toEqual(items.map(x => x.stageId));
      expect(t.audits.every(a => a.action === "project.stage.score" && a.details.via === "score.bulk")).toBe(true);
    });

    it("chains the milestone comparison pair by pair (each pair's before is the previous pair's after)", async () => {
      const t = setup();
      const items = STAGES.slice(0, 4).map(stageId => ({ studentId: "s1", stageId, score: 90 }));
      await t.call({ action: "score.bulk", items });
      expect(t.milestones).toHaveLength(4);
      expect(t.milestones[0].before).toBe(null);
      for (let i = 1; i < 4; i++) expect(t.milestones[i].before).toEqual(t.milestones[i - 1].after);
      expect(t.milestones[3].after).toEqual(t.progress("s1"));
      expect(t.milestones.map(m => Object.keys(m.after.stages).length)).toEqual([1, 2, 3, 4]);
    });

    it("refuses a stale pair and an unchanged pair in the same round while writing the others once", async () => {
      const t = setup();
      await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 50 }, { studentId: "s1", stageId: STAGES[1], score: 70 }] });
      t.reset();
      const r = await t.call({ action: "score.bulk", items: [
        { studentId: "s1", stageId: STAGES[0], score: 55, expected: 40 },   // the grid showed 40, 50 is stored → stale
        { studentId: "s1", stageId: STAGES[1], score: 70, expected: 70 },   // unchanged
        { studentId: "s1", stageId: STAGES[2], score: 80, expected: null }
      ] });
      expect(r.jsonBody.results).toEqual([
        { studentId: "s1", stageId: STAGES[0], ok: false, error: "stale", score: 50 },
        { studentId: "s1", stageId: STAGES[1], ok: true, changed: false, score: 70 },
        { studentId: "s1", stageId: STAGES[2], ok: true, changed: true, status: "not_started", score: 80 }
      ]);
      expect(r.jsonBody.totals).toEqual({ requested: 3, changed: 1, unchanged: 1, failed: 1 });
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.progress("s1").stages[STAGES[0]].score).toBe(50);
      expect(t.audits.map(a => a.details.stageId)).toEqual([STAGES[2]]);
    });

    it("writes nothing when no pair changes", async () => {
      const t = setup();
      await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 50 }] });
      t.reset();
      const r = await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 50 }, { studentId: "s1", stageId: STAGES[1], score: null }] });
      expect(r.jsonBody.totals).toEqual({ requested: 2, changed: 0, unchanged: 2, failed: 0 });
      expect(t.progressWrites("s1")).toBe(0);
      expect(t.audits).toHaveLength(0);
      expect(t.milestones).toHaveLength(0);
    });

    it("re-applies every pair on the fresh document after a concurrent write (the stale guard of the retried round)", async () => {
      let fired = false;
      const t = setup({ hooks: { beforeConditionalUpload: (name, api) => {
        if (fired || name !== NS.progressName("c1", "s1")) return;
        fired = true;
        const doc = api.getJson(name); doc.stages[STAGES[1]] = { ...(doc.stages[STAGES[1]] || {}), status: "not_started", score: 33 }; api.setJson(name, doc);
      } } });
      await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 10 }] });   // the document exists
      t.reset();
      const r = await t.call({ action: "score.bulk", items: [
        { studentId: "s1", stageId: STAGES[0], score: 20, expected: 10 },
        { studentId: "s1", stageId: STAGES[1], score: 40, expected: null }    // another writer stored 33 in between → stale
      ] });
      expect(fired).toBe(true);
      expect(r.jsonBody.results.map(x => [x.ok, x.error || "", x.score])).toEqual([[true, "", 20], [false, "stale", 33]]);
      const doc = t.progress("s1");
      expect(doc.stages[STAGES[0]].score).toBe(20);
      expect(doc.stages[STAGES[1]].score).toBe(33);
      expect(t.audits.map(a => a.details.stageId)).toEqual([STAGES[0]]);
      expect(t.milestones).toHaveLength(1);
    });

    it("keeps the students apart: one write per student, a foreign student refused", async () => {
      const t = setup();
      const r = await t.call({ action: "score.bulk", items: [
        { studentId: "s1", stageId: STAGES[0], score: 61 }, { studentId: "s2", stageId: STAGES[0], score: 62 },
        { studentId: "s1", stageId: STAGES[1], score: 63 }, { studentId: "x1", stageId: STAGES[0], score: 64 }, { studentId: "s2", stageId: STAGES[1], score: 65 }
      ] });
      expect(r.jsonBody.results.map(x => [x.studentId, x.stageId, x.ok, x.error || x.score])).toEqual([
        ["s1", STAGES[0], true, 61], ["s2", STAGES[0], true, 62], ["s1", STAGES[1], true, 63], ["x1", STAGES[0], false, "not_member"], ["s2", STAGES[1], true, 65]
      ]);
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.progressWrites("s2")).toBe(1);
      expect(t.ctx.has(NS.progressName("c1", "x1"))).toBe(false);
    });

    it("refuses a stage the class turned off as stage_inactive and applies the others in the same write", async () => {
      const t = setup();
      await t.call({ action: "program.activate" });
      const cfg = t.ctx.getJson(NS.configName("c1"));
      t.ctx.setJson(NS.configName("c1"), { ...cfg, stages: cfg.stages.map(s => (s.stageId === STAGES[1] ? { ...s, active: false } : s)) });
      t.reset();
      const r = await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 41 }, { studentId: "s1", stageId: STAGES[1], score: 42 }, { studentId: "s1", stageId: STAGES[2], score: 43 }] });
      expect(r.jsonBody.results.map(x => [x.stageId, x.ok, x.error || x.score])).toEqual([[STAGES[0], true, 41], [STAGES[1], false, "stage_inactive"], [STAGES[2], true, 43]]);
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.progress("s1").stages[STAGES[1]]).toBeUndefined();
      expect(t.audits.map(a => a.details.stageId)).toEqual([STAGES[0], STAGES[2]]);
    });

    it("refuses every pair as a conflict, writing nothing, when the document belongs to newer converted stages", async () => {
      const t = setup();
      await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 10 }] });
      const name = NS.progressName("c1", "s1");
      const stored = { ...t.ctx.getJson(name), stageTemplateVersion: 999 };
      t.ctx.setJson(name, stored);
      t.reset();
      const r = await t.call({ action: "score.bulk", items: [{ studentId: "s1", stageId: STAGES[0], score: 20 }, { studentId: "s1", stageId: STAGES[1], score: 30 }] });
      expect(r.jsonBody.results.map(x => [x.ok, x.error])).toEqual([[false, "conflict"], [false, "conflict"]]);
      expect(t.progressWrites("s1")).toBe(0);
      expect(t.ctx.getJson(name)).toEqual(stored);
      expect(t.audits).toHaveLength(0);
    });

    it("writes a request's audit records concurrently (bounded), never one after another", async () => {
      const t = setup({ recDelay: 5 });
      await t.call({ action: "score.bulk", items: STAGES.map(stageId => ({ studentId: "s1", stageId, score: 75 })) });
      expect(t.audits).toHaveLength(N);
      expect(t.maxInFlight()).toBeGreaterThan(1);
      expect(t.maxInFlight()).toBeLessThanOrEqual(8);
    });
  });

  describe("PF1 progress.bulk — one student's approvals in one write", () => {
    it("approves every active stage with one write of the document, one status event and one audit record per stage", async () => {
      const t = setup();
      await t.call({ action: "program.activate" });
      t.reset();
      const stages = STAGES;   // every active stage
      const r = await t.call({ action: "progress.bulk", status: "approved", items: stages.map(stageId => ({ studentId: "s1", stageId })) });
      expect(r.jsonBody.totals).toEqual({ requested: N, changed: N, unchanged: 0, failed: 0 });
      expect(r.jsonBody.readyChanged).toBe(true);
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.userReads("s1")).toBe(1);
      expect(t.configReads()).toBe(1);
      const doc = t.progress("s1");
      for (const s of stages) expect(doc.stages[s]).toMatchObject({ status: "approved", approvedBy: "teacher-1" });
      expect(doc.history.filter(h => h.type === "status").map(h => h.stageId)).toEqual(stages);
      expect(t.audits.map(a => [a.action, a.targetId.split("/").pop()])).toEqual(stages.map(s => ["project.stage.approve", s]));
      expect(t.milestones).toHaveLength(N);
    });

    it("reports an approved stage approved again as unchanged and writes only the others", async () => {
      const t = setup();
      await t.call({ action: "progress.bulk", status: "approved", items: [{ studentId: "s1", stageId: STAGES[0] }] });
      t.reset();
      const r = await t.call({ action: "progress.bulk", status: "approved", items: [{ studentId: "s1", stageId: STAGES[0] }, { studentId: "s1", stageId: STAGES[1] }] });
      expect(r.jsonBody.results).toEqual([
        { studentId: "s1", stageId: STAGES[0], ok: true, changed: false },
        { studentId: "s1", stageId: STAGES[1], ok: true, changed: true, status: "approved", score: null }
      ]);
      expect(t.progressWrites("s1")).toBe(1);
      expect(t.audits).toHaveLength(1);
    });
  });
});

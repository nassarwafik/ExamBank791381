// LD0 — SMOKE TEST of the local load harness (docs/enterprise-ld0-local-load-harness.md). A small, fast run (30 synthetic students of
// one class, a short storm, 0–2 ms of injected latency, two repeats of the same seed) through the REAL handlers: the harness runs, the
// report is valid against its schema and says it is local, the invariants hold, the same seed reproduces the plan and the logical
// storage work, the per-request storage counts are those the Phase D / H4-3 guard pins, and a defect planted in storage is SEEN by the
// invariant checks (they are not vacuous). The full 30 / 150 / 500 runs are `npm run load:ld0`, never part of `npm test`.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { START_RETRY_MS } from "../../src/student/exam/startRetry";
import { SAVE_RETRY_MS, ACTION_SAVE_RETRY_MS, SAVE_RETRY_JITTER } from "../../src/student/exam/saveRetry";
const require = createRequire(import.meta.url);
const { runSuite } = require("./load-ld0/suite.js");
const { runOnce, CLIENT, OPS } = require("./load-ld0/harness.js");
const { buildPlan, answersFor } = require("./load-ld0/plan.js");
const { validateReport, toMarkdown, LOCAL_NOTICE } = require("./load-ld0/report.js");
const { parseArgs } = require("./load-ld0/cli.js");

const FAST = { latencyMinMs: 0, latencyMaxMs: 2, stormSeconds: 2, saveIntervalSeconds: 1, teacherIntervalSeconds: 1 };

describe("LD0 smoke — 30 students, two repeats of one seed", () => {
  let report, problems;
  beforeAll(async () => { ({ report, problems } = await runSuite({ sizes: [30], repeats: 2, config: FAST, env: {} })); }, 60000);

  it("produces a schema-valid report whose header says it is local and does not count as PASS", () => {
    expect(problems).toEqual([]);
    expect(report.header.notice).toBe("محلي — لا يُحسب نجاحًا لـ PF-11..14");
    expect(report.header.notice).toBe(LOCAL_NOTICE);
    expect(report.header.countsAsPass).toBe(false);
    expect(report.verdict).toBe("LOCAL_MODEL_ONLY");
    expect(report.header.target).toEqual({ kind: "memory" });
    expect(report.priceTable.assumption).toBe(true);
    expect(report.runs).toHaveLength(2);
    const md = toMarkdown(report);
    expect(md).toContain("محلي — لا يُحسب نجاحًا لـ PF-11..14");
    expect(md).toContain("افتراضي");
  });

  it("the invariants hold: no lost save, no duplicate or wrong attempt, no manufactured zero, the teacher's results match", () => {
    for (const r of report.runs) {
      expect(r.findings, JSON.stringify(r.findings)).toEqual([]);
      expect(r.invariants.ok).toBe(true);
      expect(r.invariants.attempts).toMatchObject({ students: 30, started: 30, submitted: 30, duplicateAttempts: 0, wrongAttemptNumber: 0, idempotencyBroken: 0, leftOpen: 0 });
      expect(r.invariants.lostSaves).toBe(0);
      expect(r.invariants.manufacturedZeros).toBe(0);
      expect(r.invariants.teacherParity.mismatches).toBe(0);
      for (const op of OPS) expect(r.operations[op].errors[500], op).toBe(0);
    }
  });

  it("the same seed gives the same plan and the same logical storage work; only timing-dependent work may differ", () => {
    const [a, b] = report.runs;
    expect(a.planFingerprint).toBe(b.planFingerprint);
    expect(report.summary[0].planFingerprintsIdentical).toBe(true);
    expect(report.summary[0].logicalCountsIdentical).toBe(true);
    for (const op of ["bell.openExam", "bell.openState", "bell.start", "bell.examBody", "bell.readDraft", "storm.save", "submit.save", "submit.submit"]) {
      expect(a.operations[op].storage.logical, op).toEqual(b.operations[op].storage.logical);
      expect(a.operations[op].actions - a.operations[op].visibleErrors, op).toBe(b.operations[op].actions - b.operations[op].visibleErrors);
    }
    expect(buildPlan({ ...FAST, seed: "other" }).fingerprint).not.toBe(a.planFingerprint);
  });

  it("per request, the logical storage counts are those the Phase D / H4-3 guard pins (exam-path-storage-counts-d.test.js)", () => {
    const o = report.runs[0].operations;
    const successes = op => o[op].actions - o[op].visibleErrors;
    // open / state / exam body / draft: user + class + assignment + submission, no listing, no write
    for (const op of ["bell.openExam", "bell.openState", "bell.examBody", "bell.readDraft"]) expect([o[op].storage.logical.download / successes(op), o[op].storage.logical.list, o[op].storage.logical.upload], op).toEqual([4, 0, 0]);
    // a successful start: 8 downloads, 2 uploads (submission + the create-only lock blob), one lease taken and released
    expect([o["bell.start"].storage.logical.download, o["bell.start"].storage.logical.upload, o["bell.start"].storage.logical.leaseAcquire, o["bell.start"].storage.logical.leaseRelease]).toEqual([8 * 30, 2 * 30, 30, 30]);
    // a save: 5 downloads, 1 properties read of the assignment (H4-3), 1 upload
    const saves = successes("storm.save");
    expect([o["storm.save"].storage.logical.download, o["storm.save"].storage.logical.properties, o["storm.save"].storage.logical.upload]).toEqual([5 * saves, saves, saves]);
    // submit: finalized (even students) 8 downloads + 2 uploads (the medal feed), held for review (odd) 6 + 1
    expect([o["submit.submit"].storage.logical.download, o["submit.submit"].storage.logical.upload]).toEqual([15 * 8 + 15 * 6, 15 * 2 + 15 * 1]);
  });

  it("the client retry schedules mirror the page's (src/student/exam/startRetry.ts, saveRetry.ts)", () => {
    expect(CLIENT.START_RETRY_MS).toEqual([...START_RETRY_MS]);
    expect(CLIENT.SAVE_RETRY_MS).toEqual([...SAVE_RETRY_MS]);
    expect(CLIENT.ACTION_SAVE_RETRY_MS).toEqual([...ACTION_SAVE_RETRY_MS]);
    expect(CLIENT.JITTER).toBe(SAVE_RETRY_JITTER);
  });

  it("the command line defaults to the local target, the three sizes and three repeats", () => {
    const o = parseArgs([]);
    expect(o.storage).toBe("memory");
    expect(o.sizes).toEqual([30, 150, 500]);
    expect(o.repeats).toBe(3);
    expect(() => parseArgs(["--target=production"])).toThrow(/unknown option/);
  });
});

describe("LD0 smoke — a defect planted in storage is reported (the invariant checks are not vacuous)", () => {
  const small = { ...FAST, users: 4, stormSeconds: 1 };
  const sub = (plan, s) => "platform/submissions/" + plan.students[s].examId + "/" + plan.students[s].sid + ".json";

  it("a save lost after it was acknowledged → LOST_SAVE", async () => {
    const r = await runOnce(small, { storage: "memory" }, { env: {}, hooks: { afterStorm: async ({ readJson, writeJson, plan }) => { const n = sub(plan, 1), d = await readJson(n); await writeJson(n, { ...d, draftAnswers: {} }); } } });
    expect(r.invariants.ok).toBe(false);
    expect(r.invariants.lostSaves).toBe(1);
    expect(r.findings.map(f => f.code)).toContain("LOST_SAVE");
  }, 30000);

  it("a duplicated attempt and a finalized zero → DUPLICATE_ATTEMPT and MANUFACTURED_ZERO", async () => {
    const r = await runOnce(small, { storage: "memory" }, { env: {}, hooks: { afterSubmit: async ({ readJson, writeJson, plan }) => {
      const n0 = sub(plan, 0), d0 = await readJson(n0); await writeJson(n0, { ...d0, attempts: [...d0.attempts, { ...d0.attempts[0], attemptNumber: 2 }] });
      const n2 = sub(plan, 2), d2 = await readJson(n2); await writeJson(n2, { ...d2, attempts: [{ ...d2.attempts[0], score: 0, percentage: 0 }] });
    } } });
    expect(r.invariants.ok).toBe(false);
    expect(r.invariants.attempts.duplicateAttempts).toBe(1);
    expect(r.invariants.attempts.wrongAttemptNumber).toBeGreaterThanOrEqual(1);
    expect(r.invariants.manufacturedZeros).toBe(1);
    expect(r.findings.map(f => f.code)).toEqual(expect.arrayContaining(["DUPLICATE_ATTEMPT", "MANUFACTURED_ZERO"]));
  }, 30000);

  it("the answers of the plan are deterministic and every save differs from the previous one", () => {
    const plan = buildPlan(small);
    expect(JSON.stringify(answersFor(plan.exam, 1, 0, 3))).not.toBe(JSON.stringify(answersFor(plan.exam, 1, 1, 3)));
    expect(answersFor(plan.exam, 1, 2, 3)).toEqual(answersFor(plan.exam, 1, 2, 3));
    expect(validateReport({})).not.toEqual([]);
  });
});

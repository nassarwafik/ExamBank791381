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
const { runOnce, CLIENT, OPS, STUDENT_OPS, LOGICAL_OPS } = require("./load-ld0/harness.js");
const { buildPlan, answersFor } = require("./load-ld0/plan.js");
const { validateReport, toMarkdown, LOCAL_NOTICE, buildReport } = require("./load-ld0/report.js");
const { parseArgs, exitVerdict } = require("./load-ld0/cli.js");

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
      expect(r.outcome).toEqual({ ok: true, invariantsOk: true, visibleFailures: 0, neverStarted: 0 });
    }
    expect(exitVerdict(report, problems)).toEqual({ code: 0, messages: [] });
  });

  it("a seeded share of students press «ابدأ» twice at once; both presses answer the same attempt (F3)", () => {
    const plan = buildPlan({ ...FAST, users: 30 });
    const doubles = plan.students.filter(s => s.doublePress).length;
    expect(doubles).toBeGreaterThan(0);
    // their starts race (which press creates the attempt is timing), so they are outside the seed-reproducible logical counts
    expect(LOGICAL_OPS).toEqual(STUDENT_OPS.filter(op => op !== "bell.startDouble"));
    for (const r of report.runs) {
      const o = r.operations["bell.startDouble"];
      expect(o.actions - o.visibleErrors).toBe(2 * doubles);   // both presses of every double-pressing student succeeded …
      expect(r.invariants.attempts.idempotencyBroken).toBe(0);  // … with the same attempt
      expect(r.invariants.attempts.duplicateAttempts).toBe(0);
    }
  });

  it("teacher pages are reported cold (a teacher's first request of the page) and warm (the later ones) apart (F8)", () => {
    for (const r of report.runs) for (const op of OPS.filter(x => x.startsWith("teacher."))) {
      const o = r.operations[op];
      expect(o.coldMs.count, op).toBe(1);   // one class, one teacher
      expect(o.coldMs.count + o.warmMs.count, op).toBe(o.requests);
    }
    expect(Object.keys(report.summary[0].teacherColdWarm)).toEqual(["teacher.today", "teacher.progress", "teacher.results", "teacher.roster"]);
    const md = toMarkdown(report);
    expect(md).toContain("بارد");
    expect(md).toContain("حجم نتيجة الجرس يتبع نموذج التأخير");
    expect(md).not.toMatch(/أضعاف|×\s*\d/);
  });

  it("the same seed gives the same plan and the same logical storage work; only timing-dependent work may differ", () => {
    const [a, b] = report.runs;
    expect(a.planFingerprint).toBe(b.planFingerprint);
    expect(report.summary[0].planFingerprintsIdentical).toBe(true);
    expect(report.summary[0].logicalCountsIdentical).toBe(true);
    for (const op of ["bell.openExam", "bell.openState", "bell.start", "bell.examBody", "bell.readDraft", "storm.save", "submit.save", "submit.submit"]) {   // not bell.startDouble: its race is timing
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
    // (the students who press once; the double presses race, bell.startDouble, and are checked by the invariants)
    const single = buildPlan({ ...FAST, users: 30 }).students.filter(s => !s.doublePress).length;
    expect([o["bell.start"].storage.logical.download, o["bell.start"].storage.logical.upload, o["bell.start"].storage.logical.leaseAcquire, o["bell.start"].storage.logical.leaseRelease]).toEqual([8 * single, 2 * single, single, single]);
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

  // Review Fix 1 (F2) — every invariant check is exercised: each test plants ONE violation and expects that check (and inv.ok) to see it.
  const planted = (hooks, over = {}) => runOnce({ ...small, ...over }, { storage: "memory" }, { env: {}, hooks });
  const codes = r => r.findings.map(f => f.code);

  it("a stored draft with the acknowledged answers but an older revision → LOST_SAVE (the revision half)", async () => {
    const r = await planted({ afterStorm: async ({ readJson, writeJson, plan }) => { const n = sub(plan, 1), d = await readJson(n); await writeJson(n, { ...d, draftRevision: d.draftRevision - 1 }); } });
    expect(r.invariants.lostSaves).toBe(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("LOST_SAVE");
  }, 30000);

  it("submitted answers that differ from what the student sent → ANSWER_MISMATCH", async () => {
    const r = await planted({ afterSubmit: async ({ readJson, writeJson, plan }) => { const n = sub(plan, 2), d = await readJson(n); const a = { ...d.attempts[0].answers }; delete a[Object.keys(a)[0]]; await writeJson(n, { ...d, attempts: [{ ...d.attempts[0], answers: a }] }); } });
    expect(r.invariants.answerMismatch).toBe(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("ANSWER_MISMATCH");
  }, 30000);

  it("an answer held for the teacher's review that is finalized → REVIEW_NOT_HELD", async () => {
    const r = await planted({ afterSubmit: async ({ readJson, writeJson, plan }) => { const n = sub(plan, 1), d = await readJson(n); await writeJson(n, { ...d, attempts: [{ ...d.attempts[0], finalized: true, score: 5 }] }); } });
    expect(r.invariants.reviewNotHeld).toBe(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("REVIEW_NOT_HELD");
  }, 30000);

  it("a correct answer finalized below full marks → FINALIZED_WRONG_SCORE", async () => {
    const r = await planted({ afterSubmit: async ({ readJson, writeJson, plan }) => { const n = sub(plan, 0), d = await readJson(n); await writeJson(n, { ...d, attempts: [{ ...d.attempts[0], score: plan.exam.totalMarks - 1 }] }); } });
    expect(r.invariants.finalizedWrongScore).toBe(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("FINALIZED_WRONG_SCORE");
  }, 30000);

  it("an attempt still open after the submit → ATTEMPT_LEFT_OPEN", async () => {
    const r = await planted({ afterSubmit: async ({ readJson, writeJson, plan }) => { const n = sub(plan, 0), d = await readJson(n); await writeJson(n, { ...d, activeAttempt: { attemptNumber: 1, startedAt: "2026-01-01T00:00:00.000Z" } }); } });
    expect(r.invariants.attempts.leftOpen).toBe(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("ATTEMPT_LEFT_OPEN");
  }, 30000);

  it("a save acknowledged with a revision that skips one → DRAFT_REVISION_JUMP", async () => {
    let done = false;
    const r = await planted({ onResponse: (op, actor, res) => {
      if (done || op !== "storm.save" || res.status !== 200 || !actor.endsWith("-s1")) return res;
      done = true;
      return { ...res, jsonBody: { ...res.jsonBody, draftRevision: res.jsonBody.draftRevision + 1 } };
    } });
    expect(done).toBe(true);
    expect(r.invariants.revisionJumps).toBeGreaterThanOrEqual(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("DRAFT_REVISION_JUMP");
  }, 30000);

  it("a submit answered 500 after it was stored → SUBMIT_FAILED and ATTEMPT_WITHOUT_SUBMIT; the run is not ok", async () => {
    const r = await planted({ onResponse: (op, actor, res) => (op === "submit.submit" && actor.endsWith("-s0") ? { status: 500, jsonBody: { error: "planted" } } : res) });
    expect(codes(r)).toEqual(expect.arrayContaining(["SUBMIT_FAILED", "ATTEMPT_WITHOUT_SUBMIT"]));
    expect(r.invariants.ok).toBe(false);
    expect(r.outcome.ok).toBe(false);
  }, 30000);

  it("a submission written for a student whose start was refused → WRITTEN_WITHOUT_START (and the run is not ok)", async () => {
    const r = await planted({ onResponse: (op, actor, res) => (op.startsWith("bell.start") && actor.endsWith("-s3") && res.status === 200 ? { status: 403, jsonBody: { error: "planted" } } : res) });
    expect(r.invariants.attempts.writtenWithoutStart).toBe(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toEqual(expect.arrayContaining(["START_REFUSED", "WRITTEN_WITHOUT_START"]));
    expect(r.outcome).toMatchObject({ ok: false, neverStarted: 1 });
  }, 30000);

  it("two presses answered with different attempts → START_NOT_IDEMPOTENT", async () => {
    const seen = new Map();
    const r = await planted({ onResponse: (op, actor, res) => {
      if (op !== "bell.startDouble" || res.status !== 200) return res;
      const n = (seen.get(actor) || 0) + 1;
      seen.set(actor, n);
      if (n !== 2) return res;
      const a = res.jsonBody.state.activeAttempt;
      return { ...res, jsonBody: { ...res.jsonBody, state: { ...res.jsonBody.state, activeAttempt: { ...a, startedAt: "2000-01-01T00:00:00.000Z" } } } };
    } }, { doublePressShare: 1 });
    expect([...seen.values()].some(n => n >= 2)).toBe(true);
    expect(r.invariants.attempts.idempotencyBroken).toBeGreaterThanOrEqual(1);
    expect(r.invariants.ok).toBe(false);
    expect(codes(r)).toContain("START_NOT_IDEMPOTENT");
  }, 30000);

  it("every student pressing twice at once still gets exactly one attempt, and the run is ok", async () => {
    const r = await planted({}, { doublePressShare: 1, users: 6 });
    expect(r.findings).toEqual([]);
    expect(r.invariants.attempts).toMatchObject({ started: 6, submitted: 6, duplicateAttempts: 0, idempotencyBroken: 0, wrongAttemptNumber: 0 });
    expect(r.outcome.ok).toBe(true);
  }, 30000);

  const onResults = mutate => ({ onResponse: (op, actor, res) => (op === "teacher.results" && res.status === 200 && res.jsonBody && res.jsonBody.stats ? { ...res, jsonBody: { ...res.jsonBody, stats: mutate({ ...res.jsonBody.stats }) } } : res) });
  it("a teacher's results page whose counts differ from storage → TEACHER_RESULTS_MISMATCH, and inv.ok is false for it alone", async () => {
    const r = await planted(onResults(s => ({ ...s, submitted: s.submitted - 1 })));
    expect(r.invariants.teacherParity.mismatches).toBe(1);
    expect(codes(r)).toEqual(["TEACHER_RESULTS_MISMATCH"]);   // nothing else is wrong …
    expect(r.invariants.ok).toBe(false);                      // … and the run's invariants are still violated
  }, 30000);

  it("a teacher's results page that shows other marks than storage holds (average, highest, lowest) → TEACHER_RESULTS_MISMATCH (F4)", async () => {
    for (const k of ["average", "highest", "lowest"]) {
      const r = await planted(onResults(s => ({ ...s, [k]: 0 })));
      expect(r.invariants.teacherParity.mismatches, k).toBe(1);
      expect(r.invariants.ok, k).toBe(false);
    }
  }, 60000);

  it("a page that failed to open is a visible failure: the invariants hold but the run is not ok and the command exits 1 (F5)", async () => {
    // (a read: nothing is written, so storage stays consistent and only the visible failure remains)
    const r = await planted({ onResponse: (op, actor, res) => (op === "bell.openExam" && actor.endsWith("-s0") ? { status: 500, jsonBody: { error: "planted" } } : res) });
    expect(codes(r)).toEqual(["OPEN_FAILED"]);
    expect(r.invariants.ok).toBe(true);
    expect(r.outcome).toMatchObject({ ok: false, invariantsOk: true, visibleFailures: 1, neverStarted: 0 });
    const rep = buildReport({ runs: [{ run: r, repeat: 1 }], priceTable: require("./load-ld0/price-table.placeholder.json"), config: r.config, target: r.target, repeats: 1, sizes: [r.users] });
    expect(validateReport(rep)).toEqual([]);
    expect(rep.summary[0].outcomeOk).toBe(false);
    expect(exitVerdict(rep, []).code).toBe(1);
    expect(toMarkdown(rep)).toContain("غير سليمة");
  }, 30000);

  it("the answers of the plan are deterministic and every save differs from the previous one", () => {
    const plan = buildPlan(small);
    expect(JSON.stringify(answersFor(plan.exam, 1, 0, 3))).not.toBe(JSON.stringify(answersFor(plan.exam, 1, 1, 3)));
    expect(answersFor(plan.exam, 1, 2, 3)).toEqual(answersFor(plan.exam, 1, 2, 3));
    expect(validateReport({})).not.toEqual([]);
  });
});

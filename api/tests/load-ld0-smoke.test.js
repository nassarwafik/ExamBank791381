// LD0 — SMOKE TEST of the local load harness (docs/enterprise-ld0-local-load-harness.md). Small, fast runs through the REAL handlers
// (0–2 ms of injected latency, a one-second storm): the harness runs, the report is valid against its schema and says it is local, the
// invariants and the run outcome hold, the same seed reproduces the plan and the logical storage work (two repeats), the per-request
// storage counts are those the Phase D / H4-3 guard pins, and every invariant check SEES a planted violation (none is vacuous).
// The full 30 / 150 / 500 runs are `npm run load:ld0`, never part of `npm test`.
//
// Cost (Review Fix 2, docs §7): the file is part of every `npm test`, so it runs SIX short runs, not eighteen: the shared two-repeat
// suite (12 students, half of them pressing «ابدأ» twice), one run carrying all the storage plants on distinct students, one carrying
// all the reply plants, one carrying only teacher-parity plants (one class per field), and one with a single visible failure. Each
// plant test asserts ITS check on ITS student or class, so a check that stopped seeing its plant still fails its own test; and the
// role of every counter in inv.ok is proven on invariantsOk() directly.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { START_RETRY_MS } from "../../src/student/exam/startRetry";
import { SAVE_RETRY_MS, ACTION_SAVE_RETRY_MS, SAVE_RETRY_JITTER } from "../../src/student/exam/saveRetry";
const require = createRequire(import.meta.url);
const { runSuite } = require("./load-ld0/suite.js");
const { runOnce, invariantsOk, CLIENT, OPS, STUDENT_OPS, LOGICAL_OPS } = require("./load-ld0/harness.js");
const { buildPlan, answersFor } = require("./load-ld0/plan.js");
const { validateReport, toMarkdown, LOCAL_NOTICE, buildReport } = require("./load-ld0/report.js");
const { parseArgs, exitVerdict } = require("./load-ld0/cli.js");

// 12 students of one class (6 finalized, 6 held for review), half of them double-pressing, a one-second storm.
const N = 12;
const FAST = { latencyMinMs: 0, latencyMaxMs: 2, stormSeconds: 1, saveIntervalSeconds: 1, teacherIntervalSeconds: 1, doublePressShare: 0.5 };

describe("LD0 smoke — " + N + " students, two repeats of one seed", () => {
  let report, problems;
  const raw = [];
  beforeAll(async () => { ({ report, problems } = await runSuite({ sizes: [N], repeats: 2, config: FAST, env: {}, onRun: run => raw.push(run) })); }, 60000);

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
      expect(r.invariants.attempts).toMatchObject({ students: N, started: N, submitted: N, duplicateAttempts: 0, wrongAttemptNumber: 0, idempotencyBroken: 0, leftOpen: 0 });
      expect(r.invariants.lostSaves).toBe(0);
      expect(r.invariants.manufacturedZeros).toBe(0);
      expect(r.invariants.teacherParity.mismatches).toBe(0);
      for (const op of OPS) expect(r.operations[op].errors[500], op).toBe(0);
      expect(r.outcome).toEqual({ ok: true, invariantsOk: true, visibleFailures: 0, neverStarted: 0 });
    }
    expect(exitVerdict(report, problems)).toEqual({ code: 0, messages: [] });
  });

  it("a seeded share of students press «ابدأ» twice at once; both presses answer the same attempt (F3)", () => {
    const plan = buildPlan({ ...FAST, users: N });
    const doubles = plan.students.filter(s => s.doublePress).length;
    expect(doubles).toBeGreaterThan(0);
    expect(doubles).toBeLessThan(N);   // both paths, single and double press, are in the run
    // their starts race (which press creates the attempt is timing), so they are outside the seed-reproducible logical counts
    expect(LOGICAL_OPS).toEqual(STUDENT_OPS.filter(op => op !== "bell.startDouble"));
    for (const r of report.runs) {
      const o = r.operations["bell.startDouble"];
      expect(o.actions - o.visibleErrors).toBe(2 * doubles);   // both presses of every double-pressing student succeeded …
      expect(r.invariants.attempts.idempotencyBroken).toBe(0);  // … with the same attempt
      expect(r.invariants.attempts.duplicateAttempts).toBe(0);
    }
  });

  it("students pressing twice at once still get exactly one attempt each, and the run is ok (both repeats)", () => {
    expect(raw).toHaveLength(2);
    for (const r of raw) {
      const doubles = r.students.filter(s => s.doublePress);
      expect(doubles.length).toBeGreaterThan(0);
      expect(doubles.every(s => s.started && s.submitted)).toBe(true);
      expect(r.invariants.attempts).toMatchObject({ duplicateAttempts: 0, idempotencyBroken: 0, wrongAttemptNumber: 0 });
      expect(r.outcome.ok).toBe(true);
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
    const single = buildPlan({ ...FAST, users: N }).students.filter(s => !s.doublePress).length;
    expect([o["bell.start"].storage.logical.download, o["bell.start"].storage.logical.upload, o["bell.start"].storage.logical.leaseAcquire, o["bell.start"].storage.logical.leaseRelease]).toEqual([8 * single, 2 * single, single, single]);
    // a save: 5 downloads, 1 properties read of the assignment (H4-3), 1 upload
    const saves = successes("storm.save");
    expect([o["storm.save"].storage.logical.download, o["storm.save"].storage.logical.properties, o["storm.save"].storage.logical.upload]).toEqual([5 * saves, saves, saves]);
    // submit: finalized (even students) 8 downloads + 2 uploads (the medal feed), held for review (odd) 6 + 1
    expect([o["submit.submit"].storage.logical.download, o["submit.submit"].storage.logical.upload]).toEqual([(N / 2) * 8 + (N / 2) * 6, (N / 2) * 2 + (N / 2) * 1]);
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

describe("LD0 smoke — every invariant check sees a planted violation (none is vacuous)", () => {
  const sub = (plan, s) => "platform/submissions/" + plan.students[s].examId + "/" + plan.students[s].sid + ".json";
  const codes = r => r.findings.map(f => f.code);
  const at = (r, code, s) => r.findings.filter(f => f.code === code && f.student === r.sids[s]).length;
  // Each run has its own name, so its school (classes, students, exams, blob names) is disjoint from the others': the four runs below
  // go at once (they mostly wait on timers), each with its own storage and hooks.
  const run = async (name, cfg, hooks) => { const r = await runOnce({ ...FAST, doublePressShare: 0, ...cfg }, { storage: "memory" }, { runName: name, env: {}, hooks }); r.sids = buildPlan({ ...FAST, doublePressShare: 0, ...cfg }, name).students.map(s => s.sid); return r; };

  // ── storage plants, one per student, in ONE run (between the phases, through the harness's storage hooks) ──
  //   s0 a duplicated attempt · s1 answers lost after the storm + an answer held for review finalized · s2 a finalized zero ·
  //   s3 submitted answers altered · s4 a correct answer finalized below full marks · s5 an attempt left open ·
  //   s6 the stored draft's revision older than the last acknowledged save (answers intact) · s7 untouched
  let storage, replies, seen, parity, openFailed;
  const storageRun = () => run("pstore", { users: 8 }, {
      afterStorm: async ({ readJson, writeJson, plan }) => {
        const n1 = sub(plan, 1), d1 = await readJson(n1); await writeJson(n1, { ...d1, draftAnswers: {} });
        const n6 = sub(plan, 6), d6 = await readJson(n6); await writeJson(n6, { ...d6, draftRevision: d6.draftRevision - 1 });
      },
      afterSubmit: async ({ readJson, writeJson, plan }) => {
        const n0 = sub(plan, 0), d0 = await readJson(n0); await writeJson(n0, { ...d0, attempts: [...d0.attempts, { ...d0.attempts[0], attemptNumber: 2 }] });
        const n1 = sub(plan, 1), d1 = await readJson(n1); await writeJson(n1, { ...d1, attempts: [{ ...d1.attempts[0], finalized: true, score: 5 }] });
        const n2 = sub(plan, 2), d2 = await readJson(n2); await writeJson(n2, { ...d2, attempts: [{ ...d2.attempts[0], score: 0, percentage: 0 }] });
        const n3 = sub(plan, 3), d3 = await readJson(n3); const a3 = { ...d3.attempts[0].answers }; delete a3[Object.keys(a3)[0]]; await writeJson(n3, { ...d3, attempts: [{ ...d3.attempts[0], answers: a3 }] });
        const n4 = sub(plan, 4), d4 = await readJson(n4); await writeJson(n4, { ...d4, attempts: [{ ...d4.attempts[0], score: plan.exam.totalMarks - 1 }] });
        const n5 = sub(plan, 5), d5 = await readJson(n5); await writeJson(n5, { ...d5, activeAttempt: { attemptNumber: 1, startedAt: "2026-01-01T00:00:00.000Z" } });
      }
    });

  it("the storage-plant run is not ok, and the untouched student s7 has no finding", () => {
    expect(storage.invariants.ok).toBe(false);
    expect(storage.findings.filter(f => f.student === storage.sids[7])).toEqual([]);
  });
  it("a save lost after it was acknowledged → LOST_SAVE", () => {
    expect(at(storage, "LOST_SAVE", 1)).toBe(1);
  });
  it("a stored draft with the acknowledged answers but an older revision → LOST_SAVE (the revision half)", () => {
    expect(at(storage, "LOST_SAVE", 6)).toBe(1);
    expect(storage.invariants.lostSaves).toBe(2);
  });
  it("a duplicated attempt and a finalized zero → DUPLICATE_ATTEMPT and MANUFACTURED_ZERO", () => {
    expect(at(storage, "DUPLICATE_ATTEMPT", 0)).toBe(1);
    expect(storage.invariants.attempts.duplicateAttempts).toBe(1);
    expect(storage.invariants.attempts.wrongAttemptNumber).toBeGreaterThanOrEqual(1);
    expect(at(storage, "MANUFACTURED_ZERO", 2)).toBe(1);
    expect(storage.invariants.manufacturedZeros).toBe(1);
  });
  it("submitted answers that differ from what the student sent → ANSWER_MISMATCH", () => {
    expect(at(storage, "ANSWER_MISMATCH", 3)).toBe(1);
    expect(storage.invariants.answerMismatch).toBe(1);
  });
  it("an answer held for the teacher's review that is finalized → REVIEW_NOT_HELD", () => {
    expect(at(storage, "REVIEW_NOT_HELD", 1)).toBe(1);
    expect(storage.invariants.reviewNotHeld).toBe(1);
  });
  it("a correct answer finalized below full marks → FINALIZED_WRONG_SCORE", () => {
    expect(at(storage, "FINALIZED_WRONG_SCORE", 4)).toBe(1);
  });
  it("an attempt still open after the submit → ATTEMPT_LEFT_OPEN", () => {
    expect(at(storage, "ATTEMPT_LEFT_OPEN", 5)).toBe(1);
    expect(storage.invariants.attempts.leftOpen).toBe(1);
  });

  // ── reply plants, one per student, in ONE run (a defective server: onResponse changes a reply before the harness reads it) ──
  //   every student presses twice · s0 a submit answered 500 after it was stored · s1 a save acknowledged with a skipped revision ·
  //   s3 both starts refused although stored · s5 the second press answered with another attempt · s7 untouched
  let jumped = false;
  const repliesRun = () => { seen = new Map(); return run("preply", { users: 8, doublePressShare: 1 }, { onResponse: (op, actor, res) => {
      if (op === "submit.submit" && actor.endsWith("-s0")) return { status: 500, jsonBody: { error: "planted" } };
      if (op === "storm.save" && actor.endsWith("-s1") && res.status === 200 && !jumped) { jumped = true; return { ...res, jsonBody: { ...res.jsonBody, draftRevision: res.jsonBody.draftRevision + 1 } }; }
      if (op.startsWith("bell.start") && actor.endsWith("-s3") && res.status === 200) return { status: 403, jsonBody: { error: "planted" } };
      if (op === "bell.startDouble" && actor.endsWith("-s5") && res.status === 200) {
        const n = (seen.get(actor) || 0) + 1;
        seen.set(actor, n);
        if (n === 2) { const a = res.jsonBody.state.activeAttempt; return { ...res, jsonBody: { ...res.jsonBody, state: { ...res.jsonBody.state, activeAttempt: { ...a, startedAt: "2000-01-01T00:00:00.000Z" } } } }; }
      }
      return res;
    } }); };

  it("the reply-plant run is not ok, and the untouched student s7 has no finding", () => {
    expect(jumped).toBe(true);
    expect(replies.invariants.ok).toBe(false);
    expect(replies.outcome.ok).toBe(false);
    expect(replies.findings.filter(f => f.student === replies.sids[7])).toEqual([]);
  });
  it("a save acknowledged with a revision that skips one → DRAFT_REVISION_JUMP", () => {
    expect(at(replies, "DRAFT_REVISION_JUMP", 1)).toBeGreaterThanOrEqual(1);
    expect(replies.invariants.revisionJumps).toBeGreaterThanOrEqual(1);
  });
  it("a submit answered 500 after it was stored → SUBMIT_FAILED and ATTEMPT_WITHOUT_SUBMIT", () => {
    expect(at(replies, "SUBMIT_FAILED", 0)).toBe(1);
    expect(at(replies, "ATTEMPT_WITHOUT_SUBMIT", 0)).toBe(1);
  });
  it("a submission written for a student whose start was refused → WRITTEN_WITHOUT_START (and the run is not ok)", () => {
    expect(at(replies, "START_REFUSED", 3)).toBeGreaterThanOrEqual(1);
    expect(at(replies, "WRITTEN_WITHOUT_START", 3)).toBe(1);
    expect(replies.invariants.attempts.writtenWithoutStart).toBe(1);
    expect(replies.outcome.neverStarted).toBe(1);
  });
  it("two presses answered with different attempts → START_NOT_IDEMPOTENT", () => {
    expect(seen.get(replies.sids[5])).toBeGreaterThanOrEqual(2);
    expect(at(replies, "START_NOT_IDEMPOTENT", 5)).toBe(1);
    expect(replies.invariants.attempts.idempotencyBroken).toBe(1);
  });

  // ── teacher-parity plants ALONE (so inv.ok is false because of parity only): one class per field, classes of two ──
  //   class 0 the submitted count · class 1 the average · class 2 the highest · class 3 the lowest (F4)
  const FIELD = ["submitted", "average", "highest", "lowest"];
  const parityPlan = buildPlan({ ...FAST, doublePressShare: 0, users: 8, classSize: 2 }, "pparity");
  const parityRun = () => { const byTeacher = new Map(parityPlan.teachers.map((t, i) => [t.teacherId, FIELD[i]])); return run("pparity", { users: 8, classSize: 2 }, { onResponse: (op, actor, res) => {
      const field = byTeacher.get(actor);
      if (op !== "teacher.results" || !field || res.status !== 200 || !res.jsonBody || !res.jsonBody.stats) return res;
      const stats = { ...res.jsonBody.stats };
      stats[field] = field === "submitted" ? stats.submitted - 1 : 0;
      return { ...res, jsonBody: { ...res.jsonBody, stats } };
    } }); };
  // ── a single visible failure (F5): a page that failed to open; a read, so nothing is written and storage stays consistent ──
  const openFailedRun = () => run("popen", { users: 2 }, { onResponse: (op, actor, res) => (op === "bell.openExam" && actor.endsWith("-s0") ? { status: 500, jsonBody: { error: "planted" } } : res) });

  beforeAll(async () => {
    [storage, replies, parity, openFailed] = await Promise.all([storageRun(), repliesRun(), parityRun(), openFailedRun()]);
    parity.classIds = parityPlan.classes.map(c => c.classId);
  }, 60000);

  it("a teacher's results page whose counts differ from storage → TEACHER_RESULTS_MISMATCH, and inv.ok is false for it alone", () => {
    expect(new Set(codes(parity))).toEqual(new Set(["TEACHER_RESULTS_MISMATCH"]));   // nothing else is wrong …
    expect(parity.invariants.ok).toBe(false);                                        // … and the run's invariants are still violated
    expect(parity.findings.filter(f => f.classId === parity.classIds[0])).toHaveLength(1);
  });
  it("a teacher's results page that shows other marks than storage holds (average, highest, lowest) → TEACHER_RESULTS_MISMATCH (F4)", () => {
    for (const [i, field] of FIELD.entries()) expect(parity.findings.filter(f => f.classId === parity.classIds[i]), field).toHaveLength(1);
    expect(parity.invariants.teacherParity.mismatches).toBe(4);
  });

  it("every invariant counter takes part in inv.ok (each set alone makes it false)", () => {
    const clean = () => ({ attempts: { duplicateAttempts: 0, wrongAttemptNumber: 0, idempotencyBroken: 0, leftOpen: 0, unexpectedDocuments: 0, writtenWithoutStart: 0 }, lostSaves: 0, revisionJumps: 0, answerMismatch: 0, manufacturedZeros: 0, reviewNotHeld: 0, finalizedWrongScore: 0, teacherParity: { mismatches: 0 } });
    expect(invariantsOk(clean())).toBe(true);
    for (const k of Object.keys(clean().attempts)) { const inv = clean(); inv.attempts[k] = 1; expect(invariantsOk(inv), k).toBe(false); }
    for (const k of ["lostSaves", "revisionJumps", "answerMismatch", "manufacturedZeros", "reviewNotHeld", "finalizedWrongScore"]) { const inv = clean(); inv[k] = 1; expect(invariantsOk(inv), k).toBe(false); }
    const inv = clean(); inv.teacherParity.mismatches = 1; expect(invariantsOk(inv), "teacherParity").toBe(false);
  });

  it("a page that failed to open is a visible failure: the invariants hold but the run is not ok and the command exits 1 (F5)", () => {
    const r = openFailed;
    expect(codes(r)).toEqual(["OPEN_FAILED"]);
    expect(r.invariants.ok).toBe(true);
    expect(r.outcome).toMatchObject({ ok: false, invariantsOk: true, visibleFailures: 1, neverStarted: 0 });
    const rep = buildReport({ runs: [{ run: r, repeat: 1 }], priceTable: require("./load-ld0/price-table.placeholder.json"), config: r.config, target: r.target, repeats: 1, sizes: [r.users] });
    expect(validateReport(rep)).toEqual([]);
    expect(rep.summary[0].outcomeOk).toBe(false);
    expect(exitVerdict(rep, []).code).toBe(1);
    expect(toMarkdown(rep)).toContain("غير سليمة");
  });

  it("the answers of the plan are deterministic and every save differs from the previous one", () => {
    const plan = buildPlan({ ...FAST, users: 4 });
    expect(JSON.stringify(answersFor(plan.exam, 1, 0, 3))).not.toBe(JSON.stringify(answersFor(plan.exam, 1, 1, 3)));
    expect(answersFor(plan.exam, 1, 2, 3)).toEqual(answersFor(plan.exam, 1, 2, 3));
    expect(validateReport({})).not.toEqual([]);
  });
});

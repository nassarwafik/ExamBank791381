"use strict";
// LD0 — the LOCAL LOAD HARNESS of the student exam path and the teacher's pages (docs/enterprise-ld0-local-load-harness.md).
//
// One run = one fresh synthetic school (plan.js), the REAL Azure Functions handlers called in-process over the counted, delayed
// storage of storage.js, in four phases separated by barriers:
//
//   bell    every student opens the exam, reads the state and presses «ابدأ» at the same moment (or spread over bellSpreadMs); the
//           page's own automatic retry of the start is modelled (START_RETRY_MS, ±20 %), and a student who READS an error presses
//           again after manualRepressMs; then the exam body and the draft are read. Each teacher opens a round of pages.
//   storm   for stormSeconds every started student autosaves on the seeded schedule, with the save's own automatic retries
//           (SAVE_RETRY_MS, ±20 %); every teacher opens a page every teacherIntervalSeconds (dashboard, progress, results, roster).
//   submit  every started student sends the pre-submit save (ACTION_SAVE_RETRY_MS) and then the submit (no automatic retry, as the
//           page); every teacher opens a round of pages meanwhile.
//   after   one more round of every teacher's pages (the results must count what was submitted).
//
// Handlers: student-assignment.js, student-submission.js (with the real per-assignment lock, compare-and-set writes, grading and
// medal sync), teacher-today.js, assignment-progress.js, assignment-results.js, manage-students.js. Stubbed ONLY: the token checks
// (requireStudentAuth / requireBuilderAuth return a synthetic session; everything after them — the stored user, the capability
// check, the tenancy filter — is real).
//
// What is checked, never only measured (`invariants`): every acknowledged save is the stored draft (no lost save) with a revision
// that advanced by exactly one per save; every student has at most one attempt, numbered 1, and a start answered twice gives the same
// attempt; every submitted attempt holds exactly the answers sent; no attempt is finalized with a zero that its answers do not earn
// (no manufactured zero) and the free-text attempts are held for the teacher; a student who never started has nothing written; the
// teacher's results count exactly what was submitted. A failure here is a FINDING, reported, never hidden.
const { performance, monitorEventLoopDelay } = require("node:perf_hooks");
const os = require("node:os");
const path = require("node:path");
const { createRequire } = require("node:module");
const { buildPlan, answersFor, prng, TEACHER_ROUTES } = require("./plan");
const { wrapContainer, runInContext, emptyTally, addRecord, addTally } = require("../fixtures/ld0-counted-storage.js");
const { resolveTargetInProcess } = require("./targets");

const apiRequire = createRequire(path.join(__dirname, "..", "..", "package.json"));
const { handler: submissionHandler } = apiRequire("./src/functions/student-submission.js");
const { handler: assignmentHandler } = apiRequire("./src/functions/student-assignment.js");
const { handler: todayHandler } = apiRequire("./src/functions/teacher-today.js");
const { handler: progressHandler } = apiRequire("./src/functions/assignment-progress.js");
const { handler: resultsHandler } = apiRequire("./src/functions/assignment-results.js");
const { handler: rosterHandler } = apiRequire("./src/functions/manage-students.js");
const { normalizeDraftAnswers } = apiRequire("./src/lib/draft-answers.js");
const { createMemoryContainer } = require("../fixtures/memory-container.js");

// The page's client retry schedules, mirrored from src/student/exam/startRetry.ts and saveRetry.ts (the smoke test fails if they
// drift): a start is retried after ~1, 2, 4, 8 s then every 15 s (eight retries), an autosave after ~2, 5, 10, 20 s, each ±20 %;
// the pre-submit save on 1, 2, 4 s without jitter; the submit itself is not retried by the page.
const CLIENT = Object.freeze({
  START_RETRY_MS: Object.freeze([1000, 2000, 4000, 8000, 15000, 15000, 15000, 15000]),
  SAVE_RETRY_MS: Object.freeze([2000, 5000, 10000, 20000]),
  ACTION_SAVE_RETRY_MS: Object.freeze([1000, 2000, 4000]),
  JITTER: 0.2
});
const jittered = (base, r) => Math.round(base * (1 - CLIENT.JITTER + 2 * CLIENT.JITTER * Math.min(1, Math.max(0, r))));
const transient = status => status === "throw" || (typeof status === "number" && status >= 500);

const OPS = Object.freeze(["bell.openExam", "bell.openState", "bell.start", "bell.startDouble", "bell.examBody", "bell.readDraft", "storm.save", "submit.save", "submit.submit", "teacher.today", "teacher.progress", "teacher.results", "teacher.roster"]);
const STUDENT_OPS = OPS.filter(o => !o.startsWith("teacher."));
// The operations whose logical storage work depends on the plan alone (the same seed must reproduce it exactly). Not the starts of a
// double-pressing student (bell.startDouble, both presses): which press creates the attempt and whether the other meets it already
// written (no lock) or inside the lock depends on timing — as do the teachers' reads (they see what storage holds at that moment).
const LOGICAL_OPS = STUDENT_OPS.filter(o => o !== "bell.startDouble");

const AP = "platform/assignments/", CP = "platform/classes/", UP = "platform/users/", SP = "platform/submissions/";
const NOW = "2026-12-01T08:00:00.000Z", DUE = "2099-06-30T20:00:00.000Z";

const sleep = ms => (ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve());
const sleepUntil = t => sleep(t - performance.now());
const stableJson = v => JSON.stringify(v);

function seedDocs(plan) {
  const seed = {};
  for (const c of plan.classes) {
    seed[CP + c.classId + ".json"] = { classId: c.classId, name: "صف اصطناعي", status: "active", active: true, ownerId: c.teacherId };
    c.students.forEach((sid, s) => { seed[UP + sid + ".json"] = { userId: sid, role: "student", active: true, archived: false, classId: c.classId, ownerId: c.teacherId, authVersion: 1, displayName: "طالب " + s, code: "LD0" + s }; });
    seed[AP + c.examId + ".json"] = { schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: c.examId, classId: c.classId, ownerId: c.teacherId, status: "published", title: "امتحان اصطناعي", createdAt: NOW, publishedAt: NOW, openAt: "", dueAt: DUE, durationMinutes: 60, maxAttempts: 1, totalMarks: plan.exam.totalMarks, questionCount: plan.exam.questions.length, examSnapshot: { ...plan.exam.snapshot, examId: c.examId } };
  }
  return seed;
}

/** A fresh, seeded storage for one run → { raw, readJson(name), names(prefix), describe }. */
async function openStorage(target, plan, runName) {
  const seed = seedDocs(plan);
  if (target.kind === "memory") {
    const mem = createMemoryContainer(seed);
    return { raw: mem.container, readJson: async n => mem.getJson(n), writeJson: async (n, v) => mem.setJson(n, v), names: async p => mem.names(p) };
  }
  // azure-blob (H1-5 only; never exercised by LD0): a NEW container per run in the owner's isolated account, create-only, never deleted
  // by the harness (the owner deletes the whole environment, decision ق4).
  const { BlobServiceClient } = apiRequire("@azure/storage-blob");
  const name = (target.describe.container + "-" + runName).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 63).replace(/-+$/, "");
  const raw = BlobServiceClient.fromConnectionString(target.connectionString).getContainerClient(name);
  await raw.create();   // throws when the container exists: a run never writes into storage it did not create
  const { uploadJson, downloadJsonOrNull } = apiRequire("./src/lib/platform-storage.js");
  const entries = Object.entries(seed);
  for (let i = 0; i < entries.length; i += 16) await Promise.all(entries.slice(i, i + 16).map(([n, v]) => uploadJson(raw, n, v)));
  return {
    raw,
    readJson: n => downloadJsonOrNull(raw, n),
    names: async p => { const out = []; for await (const b of raw.listBlobsFlat({ prefix: p })) out.push(b.name); return out; }
  };
}

function newOpStats() {
  return { requests: [], cold: [], warm: [], actions: [], statuses: {}, errors: { 503: 0, 409: 0, 500: 0, other: 0 }, retries: 0, actionsVisible503: 0, actionsVisibleError: 0, tally: emptyTally(), logical: emptyTally(), overhead: emptyTally(), logicalExcludedTries: 0 };
}

/** One run of one plan against one target. → the run's raw result (report.js summarizes it). */
// `hooks` (memory target only) lets a test plant a defect to prove the invariant checks see it: afterStorm / afterSubmit({ readJson,
// writeJson, plan }) change storage between phases; onResponse(op, actor, res) may change a handler's reply before the harness reads
// it (a defective server). Production runs pass none.
async function runOnce(planInput, targetSpec = { storage: "memory" }, { runName = "r", env = process.env, hooks = {} } = {}) {
  const target = resolveTargetInProcess(targetSpec, env);
  if (!target.ok) { const e = new Error("LD0 target refused: " + target.code + (target.detail ? " — " + target.detail : "")); e.code = target.code; throw e; }
  const plan = buildPlan(planInput, runName);
  const cfg = plan.cfg;
  if ((hooks.afterStorm || hooks.afterSubmit || hooks.onResponse) && target.kind !== "memory") throw new Error("LD0: hooks are for the memory target only");
  const store = await openStorage(target, plan, runName);
  const hookApi = { readJson: store.readJson, writeJson: store.writeJson, plan };
  const setupTally = emptyTally(), strayTally = emptyTally();
  const container = wrapContainer(store.raw, {
    latency: target.kind === "memory" ? { minMs: cfg.latencyMinMs, maxMs: cfg.latencyMaxMs } : null,
    lease: target.kind === "memory" ? cfg.lease : "real",
    onUnattributed: rec => addRecord(strayTally, rec)
  });
  const stats = Object.fromEntries(OPS.map(o => [o, newOpStats()]));
  const findings = [];
  const finding = (code, detail) => { if (findings.length < 200) findings.push({ code, ...detail }); };

  // ── one request: attribution, the request's own latency stream, timing, classification of its storage work ──
  async function request(op, actor, seqKey, fn) {
    const records = [];
    const ctx = { op, rnd: prng(cfg.seed + "|" + plan.runTag + "|" + actor + "|" + seqKey), record: r => records.push(r) };
    const t0 = performance.now();
    let res;
    try { res = await runInContext(ctx, fn); } catch (e) { res = { status: "throw", jsonBody: { error: String(e && e.message || e) } }; }
    const ms = performance.now() - t0;
    if (hooks.onResponse) res = hooks.onResponse(op, actor, res) || res;
    const st = stats[op];
    st.requests.push(ms);
    const status = res && res.status !== undefined ? res.status : "throw";
    st.statuses[status] = (st.statuses[status] || 0) + 1;
    if (status === 503) st.errors[503]++; else if (status === 409) st.errors[409]++; else if (status === 500) st.errors[500]++; else if (!(typeof status === "number" && status < 400)) st.errors.other++;
    const ok = typeof status === "number" && status >= 200 && status < 300;
    const conflicted = records.some(r => r.outcome === "412");
    for (const r of records) {
      addRecord(st.tally, r);
      // Logical work = the storage work of a SUCCESSFUL try that met no compare-and-set conflict, refused lease attempts excluded:
      // it depends only on the plan (the same seed gives the same counts). Everything else is contention overhead, which depends on
      // timing: refused leases, tries answered 5xx (START_BUSY), tries with a 412 retry.
      if (ok && !conflicted && r.outcome !== "leaseRefused") addRecord(st.logical, r); else addRecord(st.overhead, r);
    }
    if (ok && conflicted) st.logicalExcludedTries++;
    return { res: res || {}, status, ms };
  }
  function action(op, ms, outcome) {
    const st = stats[op];
    st.actions.push(ms);
    if (outcome === 503) st.actionsVisible503++;
    if (outcome !== "ok") st.actionsVisibleError++;
  }

  // ── request builders (the shapes of the existing handler tests) ──
  const studentDeps = sid => ({ requireStudentAuth: () => ({ ok: true, user: { sub: sid, sv: 1 } }), container });
  const teacherDeps = tid => ({ requireBuilderAuth: () => ({ ok: true, user: { ver: 2, role: "teacher", sub: tid, am: "multi-user" } }), container, getContainer: () => container, recordAuditEvent: async () => {} });
  const getExam = st => assignmentHandler({ method: "GET", params: { assignmentId: st.examId }, headers: { get: () => "" } }, studentDeps(st.sid));
  const getState = st => submissionHandler({ method: "GET", params: { assignmentId: st.examId } }, studentDeps(st.sid));
  const post = (st, body) => submissionHandler({ method: "POST", params: { assignmentId: st.examId }, json: async () => body }, studentDeps(st.sid));
  const teacherGet = (t, url) => ({ method: "GET", url: "http://ld0.invalid" + url, params: {}, headers: { get: () => "" }, query: new URL("http://ld0.invalid" + url).searchParams });
  const teacherCall = {
    today: t => todayHandler(teacherGet(t, "/api/teacher-today"), teacherDeps(t.teacherId)),
    progress: t => progressHandler(teacherGet(t, "/api/assignment-progress"), teacherDeps(t.teacherId)),
    results: t => resultsHandler(teacherGet(t, "/api/assignment-results?assignmentId=" + encodeURIComponent(t.examId)), teacherDeps(t.teacherId)),
    roster: t => rosterHandler(teacherGet(t, "/api/students?classId=" + encodeURIComponent(t.classId) + "&includeArchived=1"), teacherDeps(t.teacherId))
  };

  // Setup (not measured, not delayed): the roster was opened once before the exam, so its first-read reconciliation of the class's
  // roster index (Roadmap #25) is not part of the bell (as in Phase D).
  for (const t of plan.teachers) {
    const r = await runInContext({ op: "setup", record: rec => addRecord(setupTally, rec) }, () => teacherCall.roster(t));
    if (!r || r.status !== 200) throw new Error("LD0 setup: the roster of " + t.classId + " answered " + (r && r.status));
  }

  const S = plan.students.map(st => ({ ...st, started: false, secondPress: null, identity: null, startedAt: null, rev: null, acks: [], startResponses: [], visibleStartErrors: 0, timeToStartMs: null, submitted: false, submitResult: null, finalAnswers: null, saveFailed: 0, stormDraftOk: null }));
  const teacherRounds = [];
  const lag = monitorEventLoopDelay({ resolution: 10 });
  lag.enable();
  const loadStart = os.loadavg();
  const wall0 = performance.now();

  // Review Fix 1 (F8) — a teacher's FIRST request of a page in the run is "cold" (the shared document cache may lack what it lists),
  // every later one "warm"; the report gives both apart, because their mix decides where the cold reads land in the percentiles.
  const seenPages = new Set();
  async function teacherRequest(t, route, seq) {
    const key = t.teacherId + "|" + route, cold = !seenPages.has(key);
    seenPages.add(key);
    const r = await request("teacher." + route, t.teacherId, seq, () => teacherCall[route](t));
    stats["teacher." + route][cold ? "cold" : "warm"].push(r.ms);
    action("teacher." + route, r.ms, r.status === 200 ? "ok" : r.status);
    return r;
  }
  async function teacherRound(t, phase, label) {
    for (const route of TEACHER_ROUTES) {
      const { res, status } = await teacherRequest(t, route, phase + "|" + label + "|" + route);
      if (route === "results" && phase === "after") teacherRounds.push({ t, status, body: res.jsonBody });
    }
  }

  // ── phase 1: the bell ──
  const bellT0 = performance.now();
  async function startChain(st, chainNo, op = "bell.start") {
    const t0 = performance.now();
    for (let failures = 0; ; ) {
      const { res, status } = await request(op, st.sid, "c" + chainNo + "|t" + failures, () => post(st, { action: "startAttempt" }));
      if (status === 200) {
        const a = res.jsonBody && res.jsonBody.state && res.jsonBody.state.activeAttempt;
        st.startResponses.push(a ? { attemptNumber: a.attemptNumber, startedAt: a.startedAt } : null);
        action(op, performance.now() - t0, "ok");
        return { ok: true, attempt: a };
      }
      if (transient(status) && failures < CLIENT.START_RETRY_MS.length) {
        stats[op].retries++;
        await sleep(jittered(CLIENT.START_RETRY_MS[failures], st.startRetryRandom[failures]));
        failures++;
        continue;
      }
      action(op, performance.now() - t0, status);
      if (!transient(status)) finding("START_REFUSED", { student: st.sid, status, error: res.jsonBody && res.jsonBody.error });
      return { ok: false, status };
    }
  }
  async function studentBell(st) {
    await sleepUntil(bellT0 + st.pressAtMs);
    const pressed = performance.now();
    for (const [op, fn] of [["bell.openExam", getExam], ["bell.openState", getState]]) {
      const { status, ms } = await request(op, st.sid, "1", () => fn(st));
      action(op, ms, status === 200 ? "ok" : status);
      if (status !== 200) finding("OPEN_FAILED", { student: st.sid, op, status });
    }
    let out = null;
    for (let chain = 0; chain <= cfg.manualRepresses; chain++) {
      if (chain > 0) { st.visibleStartErrors++; await sleep(cfg.manualRepressMs); }
      if (chain === 0 && st.doublePress) {
        // Review Fix 1 (F3) — a seeded share of students press «ابدأ» twice at once (a double click, a second tab): two concurrent
        // starts, each with the page's own retries. Both must answer the SAME attempt (the idempotency invariant below).
        const [first, second] = await Promise.all([startChain(st, "0", "bell.startDouble"), startChain(st, "0b", "bell.startDouble")]);
        st.secondPress = second.ok;
        out = first.ok ? first : second.ok ? second : first;
      } else out = await startChain(st, chain, st.doublePress ? "bell.startDouble" : "bell.start");
      if (out.ok || !transient(out.status)) break;
    }
    if (!out || !out.ok) { if (out && transient(out.status)) st.visibleStartErrors++; return; }
    st.timeToStartMs = performance.now() - pressed;
    const a = out.attempt;
    if (!a || a.attemptNumber !== 1) finding("WRONG_ATTEMPT_NUMBER", { student: st.sid, attemptNumber: a && a.attemptNumber });
    st.started = true;
    st.identity = a ? { expectedAttemptNumber: a.attemptNumber, expectedStartedAt: a.startedAt } : {};
    const body = await request("bell.examBody", st.sid, "1", () => getExam(st));
    action("bell.examBody", body.ms, body.status === 200 ? "ok" : body.status);
    const draft = await request("bell.readDraft", st.sid, "1", () => getState(st));
    action("bell.readDraft", draft.ms, draft.status === 200 ? "ok" : draft.status);
    st.rev = draft.status === 200 ? draft.res.jsonBody.state.draftRevision : null;
  }
  await Promise.all([
    ...S.map(studentBell),
    ...plan.teachers.map(async t => { await sleepUntil(bellT0 + t.bellOffsetMs); await teacherRound(t, "bell", "0"); })
  ]);
  const bellMs = performance.now() - bellT0;

  // ── phase 2: the autosave storm, with the teachers' pages ──
  async function saveChain(st, op, answers, seq, schedule, randoms) {
    const t0 = performance.now();
    for (let failures = 0; ; ) {
      const body = { action: "saveDraft", answers, expectedDraftRevision: st.rev, ...st.identity };
      const { res, status } = await request(op, st.sid, seq + "|t" + failures, () => post(st, body));
      if (status === 200) {
        const rev = res.jsonBody.draftRevision;
        if (st.rev !== null && rev !== st.rev + 1) finding("DRAFT_REVISION_JUMP", { student: st.sid, before: st.rev, after: rev });
        st.rev = rev;
        st.acks.push({ answers, rev });
        action(op, performance.now() - t0, "ok");
        return true;
      }
      if (transient(status) && failures < schedule.length) {
        stats[op].retries++;
        await sleep(randoms ? jittered(schedule[failures], randoms[failures]) : schedule[failures]);
        failures++;
        continue;
      }
      action(op, performance.now() - t0, status);
      st.saveFailed++;
      if (status === 409) finding("SAVE_CONFLICT", { student: st.sid, op, error: res.jsonBody && (res.jsonBody.code || res.jsonBody.error) });
      return false;
    }
  }
  const stormT0 = performance.now();
  await Promise.all([
    ...S.filter(st => st.started).map(async st => {
      for (let k = 0; k < st.saveAtMs.length; k++) {
        await sleepUntil(stormT0 + st.saveAtMs[k]);   // a save due while the previous one is still retrying waits for it (one at a time)
        await saveChain(st, "storm.save", answersFor(plan.exam, st.index, k, st.saveAtMs.length), "s" + k, CLIENT.SAVE_RETRY_MS, st.saveRetryRandom);
      }
    }),
    ...plan.teachers.map(async t => {
      for (let i = 0; i < t.stormReads.length; i++) {
        const { atMs, route } = t.stormReads[i];
        await sleepUntil(stormT0 + atMs);
        await teacherRequest(t, route, "storm|" + i);
      }
    })
  ]);
  const stormMs = performance.now() - stormT0;
  if (hooks.afterStorm) await hooks.afterStorm(hookApi);
  // No lost save: the stored draft is exactly the last acknowledged save, at its revision.
  for (const st of S.filter(x => x.started)) {
    const doc = await store.readJson(SP + st.examId + "/" + st.sid + ".json");
    const last = st.acks[st.acks.length - 1];
    if (!last) { st.stormDraftOk = true; continue; }
    const expected = normalizeDraftAnswers(last.answers, plan.exam.snapshot).answers;
    st.stormDraftOk = !!doc && stableJson(doc.draftAnswers) === stableJson(expected) && doc.draftRevision === last.rev;
  }

  // ── phase 3: submit (the pre-submit save, then the submit), with a round of the teachers' pages ──
  const submitT0 = performance.now();
  await Promise.all([
    ...S.filter(st => st.started).map(async st => {
      await sleepUntil(submitT0 + st.submitAtMs);
      const answers = answersFor(plan.exam, st.index, "final", 0);
      st.finalAnswers = answers;
      if (!(await saveChain(st, "submit.save", answers, "final", CLIENT.ACTION_SAVE_RETRY_MS, null))) return;
      const body = { action: "submit", answers, submitKey: "ld0-submit-" + st.sid, expectedDraftRevision: st.rev, ...st.identity };
      const { res, status, ms } = await request("submit.submit", st.sid, "1", () => post(st, body));
      action("submit.submit", ms, status === 200 ? "ok" : status);
      if (status === 200) {
        st.submitted = true;
        st.submitResult = res.jsonBody.result || null;
        if (!st.submitResult || st.submitResult.attemptNumber !== 1) finding("WRONG_ATTEMPT_NUMBER", { student: st.sid, phase: "submit", attemptNumber: st.submitResult && st.submitResult.attemptNumber });
      } else finding("SUBMIT_FAILED", { student: st.sid, status, error: res.jsonBody && (res.jsonBody.code || res.jsonBody.error) });
    }),
    ...plan.teachers.map(t => teacherRound(t, "submit", "0"))
  ]);
  const submitMs = performance.now() - submitT0;
  if (hooks.afterSubmit) await hooks.afterSubmit(hookApi);

  // ── phase 4: the teachers' pages after the submit ──
  const afterT0 = performance.now();
  await Promise.all(plan.teachers.map(t => teacherRound(t, "after", "0")));
  const afterMs = performance.now() - afterT0;
  const wallMs = performance.now() - wall0;
  lag.disable();
  const loadEnd = os.loadavg();

  // ── invariants (read straight from storage, outside any request) ──
  const storedFinal = new Map(plan.classes.map(c => [c.classId, []]));   // the finalized percentages in storage, per class (F4)
  const inv = { attempts: { students: S.length, started: 0, submitted: 0, duplicateAttempts: 0, wrongAttemptNumber: 0, idempotencyBroken: 0, leftOpen: 0, unexpectedDocuments: 0, writtenWithoutStart: 0 }, lostSaves: 0, revisionJumps: 0, answerMismatch: 0, manufacturedZeros: 0, reviewNotHeld: 0, finalizedWrongScore: 0, teacherParity: { classes: plan.classes.length, mismatches: 0 } };
  for (const st of S) {
    const doc = await store.readJson(SP + st.examId + "/" + st.sid + ".json");
    const starts = st.startResponses.filter(Boolean);
    if (new Set(starts.map(a => a.startedAt + "#" + a.attemptNumber)).size > 1) { inv.attempts.idempotencyBroken++; finding("START_NOT_IDEMPOTENT", { student: st.sid, starts }); }
    if (starts.some(a => a.attemptNumber !== 1)) inv.attempts.wrongAttemptNumber++;
    if (!st.started) { if (doc) { inv.attempts.writtenWithoutStart++; finding("WRITTEN_WITHOUT_START", { student: st.sid }); } continue; }
    inv.attempts.started++;
    if (st.stormDraftOk === false) { inv.lostSaves++; finding("LOST_SAVE", { student: st.sid }); }
    const attempts = doc && Array.isArray(doc.attempts) ? doc.attempts : [];
    if (attempts.length > 1) { inv.attempts.duplicateAttempts++; finding("DUPLICATE_ATTEMPT", { student: st.sid, numbers: attempts.map(a => a.attemptNumber) }); }
    if (attempts.some(a => a.attemptNumber !== 1) || (doc && doc.activeAttempt && doc.activeAttempt.attemptNumber !== 1)) { inv.attempts.wrongAttemptNumber++; finding("WRONG_ATTEMPT_NUMBER", { student: st.sid, phase: "stored" }); }
    for (const a of attempts) if (a.finalized === true && Number(a.score) === 0 && Number(a.totalMarks) > 0) { inv.manufacturedZeros++; finding("MANUFACTURED_ZERO", { student: st.sid }); }
    if (st.submitted) {
      inv.attempts.submitted++;
      if (doc && doc.activeAttempt) { inv.attempts.leftOpen++; finding("ATTEMPT_LEFT_OPEN", { student: st.sid }); }
      const a = attempts[0];
      if (a && a.finalized === true) storedFinal.get(st.classId).push(Number(a.percentage || 0));
      if (!a || stableJson(a.answers) !== stableJson(st.finalAnswers)) { inv.answerMismatch++; finding("ANSWER_MISMATCH", { student: st.sid }); }
      if (a && st.index % 2 === 0 && !(a.finalized === true && Number(a.score) === plan.exam.totalMarks)) { inv.finalizedWrongScore++; finding("FINALIZED_WRONG_SCORE", { student: st.sid, finalized: a.finalized, score: a.score }); }
      if (a && st.index % 2 === 1 && a.finalized !== false) { inv.reviewNotHeld++; finding("REVIEW_NOT_HELD", { student: st.sid, finalized: a.finalized, score: a.score }); }
    } else if (attempts.length) { inv.answerMismatch++; finding("ATTEMPT_WITHOUT_SUBMIT", { student: st.sid }); }
  }
  for (const c of plan.classes) {
    const names = (await store.names(SP + c.examId + "/")).sort();
    const expected = S.filter(st => st.classId === c.classId && st.started).map(st => SP + c.examId + "/" + st.sid + ".json").sort();
    if (stableJson(names) !== stableJson(expected)) { inv.attempts.unexpectedDocuments++; finding("UNEXPECTED_SUBMISSION_DOCUMENTS", { classId: c.classId, stored: names.length, expected: expected.length }); }
  }
  inv.revisionJumps = findings.filter(f => f.code === "DRAFT_REVISION_JUMP").length;
  for (const { t, status, body } of teacherRounds) {
    const mine = S.filter(st => st.classId === t.classId);
    // Review Fix 1 (F4) — the counts AND the marks the teacher reads: average / highest / lowest over the finalized results, from the
    // percentages stored (a results page that showed 0 for a finalized 100 would be a manufactured zero on the teacher's side).
    const fin = storedFinal.get(t.classId);
    const want = { submitted: mine.filter(st => st.submitted).length, finalized: mine.filter(st => st.submitted && st.index % 2 === 0).length, pendingReview: mine.filter(st => st.submitted && st.index % 2 === 1).length,
      average: fin.length ? Number((fin.reduce((x, y) => x + y, 0) / fin.length).toFixed(1)) : null, highest: fin.length ? Math.max(...fin) : null, lowest: fin.length ? Math.min(...fin) : null };
    const got = status === 200 && body && body.stats ? { submitted: body.stats.submitted, finalized: body.stats.finalized, pendingReview: body.stats.pendingReview, average: body.stats.average ?? null, highest: body.stats.highest ?? null, lowest: body.stats.lowest ?? null } : null;
    if (!got || stableJson(got) !== stableJson(want)) { inv.teacherParity.mismatches++; finding("TEACHER_RESULTS_MISMATCH", { classId: t.classId, status, got, want }); }
  }
  inv.ok = invariantsOk(inv);

  // Review Fix 1 (F5) — the run's outcome: the invariants AND no failure the student or the teacher would have SEEN (a failed open,
  // save, submit or page after the page's own retries, a refused start, a student who never started). The command line exits non-zero
  // when it is not ok.
  const visibleFailures = OPS.reduce((n, op) => n + stats[op].actionsVisibleError, 0), neverStarted = S.filter(st => !st.started).length;
  const outcome = { ok: inv.ok && visibleFailures === 0 && neverStarted === 0, invariantsOk: inv.ok, visibleFailures, neverStarted };

  // Per-class completion of the bell: from the bell to the last student of the class started (null when one never started).
  const classStart = plan.classes.map(c => {
    const mine = S.filter(st => st.classId === c.classId);
    return { classId: c.classId, students: mine.length, timeToStartMs: mine.map(st => st.timeToStartMs), allStarted: mine.every(st => st.started) };
  });

  return {
    users: cfg.users, classes: plan.classes.length, teachers: plan.teachers.length, seed: cfg.seed, runName, planFingerprint: plan.fingerprint,
    config: cfg, target: target.describe,
    phasesMs: { bell: bellMs, storm: stormMs, submit: submitMs, after: afterMs }, wallMs,
    eventLoopLagMs: { p50: lag.percentile(50) / 1e6, p99: lag.percentile(99) / 1e6, max: lag.max / 1e6 },
    loadAverage: { start: loadStart, end: loadEnd },
    stats, classStart,
    students: S.map(st => ({ timeToStartMs: st.timeToStartMs, visibleStartErrors: st.visibleStartErrors, started: st.started, doublePress: !!st.doublePress, submitted: st.submitted, saves: st.acks.length, saveFailed: st.saveFailed })),
    setupStorage: setupTally, unattributedStorage: strayTally,
    invariants: inv, outcome, findings
  };
}

/** True when no invariant counter is violated: EVERY counter of the invariants object takes part (the smoke test sets each one alone
 *  and expects false). */
function invariantsOk(inv) {
  const a = inv.attempts;
  return a.duplicateAttempts === 0 && a.wrongAttemptNumber === 0 && a.idempotencyBroken === 0 && a.leftOpen === 0 && a.unexpectedDocuments === 0 && a.writtenWithoutStart === 0
    && inv.lostSaves === 0 && inv.revisionJumps === 0 && inv.answerMismatch === 0 && inv.manufacturedZeros === 0 && inv.reviewNotHeld === 0 && inv.finalizedWrongScore === 0 && inv.teacherParity.mismatches === 0;
}

/** Totals of a tally list (helper for report.js). */
function sumTallies(list) { return list.reduce((acc, t) => addTally(acc, t), emptyTally()); }

module.exports = { CLIENT, OPS, STUDENT_OPS, LOGICAL_OPS, runOnce, invariantsOk, sumTallies, seedDocs };

"use strict";
// LD0 — the REPORT of a local load suite: JSON (schema "ld0-local-load-report/1", validated by validateReport) and an Arabic
// markdown summary. The header of both says «محلي — لا يُحسب نجاحًا لـ PF-11..14»: the latencies are a local MODEL (in-memory
// storage with injected latency, one Node process), never a measurement of the service; the counts and the invariants are exact.
const os = require("node:os");
const { KINDS, opsByKind, emptyTally, addTally } = require("../fixtures/ld0-counted-storage.js");
const { OPS, LOGICAL_OPS } = require("./harness");

const SCHEMA = "ld0-local-load-report/1";
const LOCAL_NOTICE = "محلي — لا يُحسب نجاحًا لـ PF-11..14";
// The targets H1-5 will check on the owner's isolated environment (plan §6.2, PF-12..PF-14). Here they are only INDICATIVE.
const TARGETS = Object.freeze({ saveP95Ms: 1000, dashboardP95Ms: 2000, classStartP95Ms: 3000, visible503: 0 });

function percentile(values, p) {
  const v = values.filter(x => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1))];
}
const r1 = x => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
const dist = values => ({ count: values.length, p50: r1(percentile(values, 50)), p95: r1(percentile(values, 95)), p99: r1(percentile(values, 99)), max: r1(percentile(values, 100)) });
const median = xs => percentile(xs, 50);
const spread = xs => { const v = xs.filter(x => x !== null && x !== undefined); return v.length ? { min: r1(Math.min(...v)), median: r1(median(v)), max: r1(Math.max(...v)) } : { min: null, median: null, max: null }; };

function outcomes(tally) {
  const out = { "404": 0, "409": 0, "412": 0, leaseRefused: 0, error: 0 };
  for (const k of KINDS) for (const o of Object.keys(out)) out[o] += tally[k][o];
  return out;
}

/** Estimated cost of a run from the price table (an ASSUMPTION: the table's prices are placeholders unless the owner replaces them). */
function estimateCost(totalTally, requests, users, priceTable) {
  const ops = opsByKind(totalTally), byClass = { read: 0, write: 0, list: 0, other: 0 };
  for (const k of KINDS) byClass[priceTable.classOf[k] || "other"] += ops[k];
  const st = priceTable.storage, gib = 1024 ** 3;
  const storage = { read: byClass.read / 1e4 * st.readPer10k, write: byClass.write / 1e4 * st.writePer10k, list: byClass.list / 1e4 * st.listPer10k, other: byClass.other / 1e4 * st.otherPer10k };
  const data = totalTally.bytesRead / gib * st.dataReadPerGiB + totalTally.bytesWritten / gib * st.dataWrittenPerGiB;
  const functions = requests / 1e6 * priceTable.functions.perMillionExecutions;
  const total = storage.read + storage.write + storage.list + storage.other + data + functions;
  const round = x => Math.round(x * 1e6) / 1e6;
  return { assumption: priceTable.assumption !== false, currency: priceTable.currency, operationsByClass: byClass, executions: requests, storage: Object.fromEntries(Object.entries(storage).map(([k, v]) => [k, round(v)])), data: round(data), functions: round(functions), total: round(total), perUser: round(total / Math.max(1, users)) };
}

function summarizeRun(run, repeat, priceTable) {
  const operations = {};
  let requests = 0;
  const total = emptyTally(), logical = emptyTally(), overhead = emptyTally();
  for (const op of OPS) {
    const s = run.stats[op];
    requests += s.requests.length;
    addTally(total, s.tally); addTally(logical, s.logical); addTally(overhead, s.overhead);
    operations[op] = {
      requests: s.requests.length, actions: s.actions.length,
      latencyMs: dist(s.requests), actionLatencyMs: dist(s.actions),
      // Review Fix 1 (F8): a teacher's first request of a page in the run (cold) apart from the later ones (warm); empty for students.
      coldMs: dist(s.cold || []), warmMs: dist(s.warm || []),
      statuses: { ...s.statuses }, errors: { ...s.errors }, retries: s.retries,
      visible503: s.actionsVisible503, visibleErrors: s.actionsVisibleError,
      storage: { all: opsByKind(s.tally), logical: opsByKind(s.logical), overhead: opsByKind(s.overhead), outcomes: outcomes(s.tally), bytesRead: s.tally.bytesRead, bytesWritten: s.tally.bytesWritten, logicalExcludedTries: s.logicalExcludedTries }
    };
  }
  const times = run.students.map(s => s.timeToStartMs);
  const classes = run.classStart.map(c => ({ classId: c.classId, students: c.students, allStarted: c.allStarted, p95: r1(percentile(c.timeToStartMs, 95)), max: r1(percentile(c.timeToStartMs, 100)) }));
  const visible503 = OPS.reduce((s, op) => s + operations[op].visible503, 0);
  const classP95s = classes.map(c => (c.allStarted ? c.p95 : null));
  const worstClassP95 = classP95s.includes(null) ? null : Math.max(...classP95s);
  const indicative = {
    saveP95Ms: { value: operations["storm.save"].latencyMs.p95, limit: TARGETS.saveP95Ms },
    dashboardP95Ms: { value: operations["teacher.today"].latencyMs.p95, limit: TARGETS.dashboardP95Ms },
    classStartP95Ms: { value: worstClassP95, limit: TARGETS.classStartP95Ms, note: "the worst class: p95 of its students' time from the press of «ابدأ» to a started attempt; null when a student never started" },
    visible503: { value: visible503, limit: TARGETS.visible503 }
  };
  for (const v of Object.values(indicative)) v.metLocally = v.value !== null && (v.limit === 0 ? v.value === 0 : v.value < v.limit);
  return {
    users: run.users, repeat, classes: run.classes, teachers: run.teachers, seed: run.seed, planFingerprint: run.planFingerprint,
    wallMs: r1(run.wallMs), phasesMs: Object.fromEntries(Object.entries(run.phasesMs).map(([k, v]) => [k, r1(v)])),
    eventLoopLagMs: { p50: r1(run.eventLoopLagMs.p50), p99: r1(run.eventLoopLagMs.p99), max: r1(run.eventLoopLagMs.max) }, loadAverage: run.loadAverage,
    operations,
    startToReady: { students: run.students.length, started: run.students.filter(s => s.started).length, neverStarted: run.students.filter(s => !s.started).length, timeToStartMs: dist(times.filter(x => x !== null)), visibleStartErrors: run.students.reduce((s, x) => s + x.visibleStartErrors, 0), studentsWithVisibleStartError: run.students.filter(x => x.visibleStartErrors > 0).length, classes },
    storage: { total: opsByKind(total), logical: opsByKind(logical), overhead: opsByKind(overhead), outcomes: outcomes(total), bytesRead: total.bytesRead, bytesWritten: total.bytesWritten, setup: opsByKind(run.setupStorage), unattributed: opsByKind(run.unattributedStorage) },
    cost: estimateCost(total, requests, run.users, priceTable),
    invariants: run.invariants, outcome: run.outcome, findings: run.findings, indicativeTargets: indicative
  };
}

/** The student operations' logical storage work: the part the same seed must reproduce exactly (LOGICAL_OPS: not the racing double
 *  presses). */
function logicalSignature(run) {
  return JSON.stringify(LOGICAL_OPS.map(op => [op, run.operations[op].storage.logical, run.operations[op].storage.logicalExcludedTries]));
}

function machine() {
  const cpus = os.cpus();
  return { platform: os.platform(), release: os.release(), arch: os.arch(), cpus: cpus.length, cpuModel: cpus[0] ? cpus[0].model : "", totalMemGiB: Math.round(os.totalmem() / 1024 ** 3 * 10) / 10, node: process.version };
}

/** The per-size summary over the summarized runs: spreads over the repeats and the repeatability flags. */
function buildSummary(summarized, sizes) {
  return sizes.map(users => {
    const mine = summarized.filter(r => r.users === users);
    const latencySpread = {};
    for (const op of OPS) latencySpread[op] = { p50: spread(mine.map(r => r.operations[op].latencyMs.p50)), p95: spread(mine.map(r => r.operations[op].latencyMs.p95)), p99: spread(mine.map(r => r.operations[op].latencyMs.p99)), actionP95: spread(mine.map(r => r.operations[op].actionLatencyMs.p95)) };
    const teacherColdWarm = {};
    for (const op of OPS.filter(o => o.startsWith("teacher."))) teacherColdWarm[op] = { coldCount: mine[0] ? mine[0].operations[op].coldMs.count : 0, coldP95: spread(mine.map(r => r.operations[op].coldMs.p95)), coldMax: spread(mine.map(r => r.operations[op].coldMs.max)), warmCount: mine[0] ? mine[0].operations[op].warmMs.count : 0, warmP50: spread(mine.map(r => r.operations[op].warmMs.p50)), warmP95: spread(mine.map(r => r.operations[op].warmMs.p95)) };
    return {
      users, repeats: mine.length, classes: mine[0] ? mine[0].classes : 0,
      planFingerprintsIdentical: new Set(mine.map(r => r.planFingerprint)).size <= 1,
      logicalCountsIdentical: new Set(mine.map(logicalSignature)).size <= 1,
      latencySpread, teacherColdWarm,
      timeToStartP95: spread(mine.map(r => r.startToReady.timeToStartMs.p95)),
      worstClassStartP95: spread(mine.map(r => r.indicativeTargets.classStartP95Ms.value)),
      storageTotal: spread(mine.map(r => r.storage.total.total)), storageOverhead: spread(mine.map(r => r.storage.overhead.total)), storageLogicalTotal: spread(mine.map(r => r.storage.logical.total)),
      studentLogicalTotal: spread(mine.map(r => LOGICAL_OPS.reduce((n, op) => n + r.operations[op].storage.logical.total, 0))),
      cost: spread(mine.map(r => r.cost.total)),
      visible503: spread(mine.map(r => r.indicativeTargets.visible503.value)),
      errors: { 503: spread(mine.map(r => OPS.reduce((s, op) => s + r.operations[op].errors[503], 0))), 409: spread(mine.map(r => OPS.reduce((s, op) => s + r.operations[op].errors[409], 0))), 500: spread(mine.map(r => OPS.reduce((s, op) => s + r.operations[op].errors[500], 0))) },
      invariantsOk: mine.every(r => r.invariants.ok), outcomeOk: mine.every(r => r.outcome.ok),
      visibleFailures: spread(mine.map(r => r.outcome.visibleFailures)), neverStarted: spread(mine.map(r => r.outcome.neverStarted)), findings: mine.reduce((s, r) => s + r.findings.length, 0)
    };
  });
}

/** Builds the whole report from raw runs [{ run, repeat }]. */
function buildReport({ runs, priceTable, config, target, repeats, sizes, git = null, generatedAt = new Date().toISOString() }) {
  const summarized = runs.map(({ run, repeat }) => summarizeRun(run, repeat, priceTable));
  const summary = buildSummary(summarized, sizes);
  return {
    schema: SCHEMA,
    header: { title: "LD0 — عُدّة الحمل المحلية", notice: LOCAL_NOTICE, local: target.kind === "memory", countsAsPass: false, target, generatedAt, sizes, repeats, config, machine: machine(), git },
    targets: { ...TARGETS, note: "H1-5 checks these on the owner's isolated environment; a local value is indicative only" },
    priceTable,
    runs: summarized,
    summary,
    verdict: "LOCAL_MODEL_ONLY"
  };
}

// ── schema validation (no dependency): returns the list of problems, empty when the report is valid ──
function validateReport(rep) {
  const errs = [];
  const need = (cond, msg) => { if (!cond) errs.push(msg); };
  const num = v => typeof v === "number" && Number.isFinite(v);
  const numOrNull = v => v === null || num(v);
  need(rep && rep.schema === SCHEMA, "schema must be " + SCHEMA);
  if (!rep || typeof rep !== "object") return errs;
  const h = rep.header || {};
  need(h.notice === LOCAL_NOTICE, "header.notice must be the local notice");
  need(h.countsAsPass === false, "header.countsAsPass must be false");
  need(rep.verdict === "LOCAL_MODEL_ONLY", "verdict must be LOCAL_MODEL_ONLY");
  need(h.machine && num(h.machine.cpus) && typeof h.machine.node === "string", "header.machine must name the cpus and node");
  need(h.target && typeof h.target.kind === "string", "header.target.kind is required");
  need(Array.isArray(h.sizes) && h.sizes.every(Number.isInteger), "header.sizes must be integers");
  need(Number.isInteger(h.repeats) && h.repeats >= 1, "header.repeats must be ≥ 1");
  need(rep.priceTable && rep.priceTable.assumption === true && typeof rep.priceTable.currency === "string", "priceTable must be marked as an assumption");
  need(Array.isArray(rep.runs) && rep.runs.length === h.sizes.length * h.repeats, "runs must hold sizes × repeats entries");
  for (const [i, r] of (rep.runs || []).entries()) {
    const at = "runs[" + i + "].";
    need(Number.isInteger(r.users) && Number.isInteger(r.repeat) && /^[0-9a-f]{64}$/.test(String(r.planFingerprint)), at + "users / repeat / planFingerprint");
    for (const op of OPS) {
      const o = r.operations && r.operations[op];
      need(!!o, at + "operations." + op + " is missing");
      if (!o) continue;
      for (const k of ["p50", "p95", "p99", "max"]) need(numOrNull(o.latencyMs[k]) && numOrNull(o.actionLatencyMs[k]), at + op + ".latency " + k);
      for (const k of ["503", "409", "500", "other"]) need(Number.isInteger(o.errors[k]), at + op + ".errors." + k);
      need(Number.isInteger(o.retries) && Number.isInteger(o.visible503) && Number.isInteger(o.visibleErrors), at + op + ".retries / visible");
      for (const part of ["all", "logical", "overhead"]) for (const k of [...KINDS, "total"]) need(Number.isInteger(o.storage[part][k]), at + op + ".storage." + part + "." + k);
      need(o.storage.all.total === o.storage.logical.total + o.storage.overhead.total, at + op + ".storage all = logical + overhead");
    }
    need(r.storage && Number.isInteger(r.storage.total.total) && r.storage.total.total === OPS.reduce((s, op) => s + (r.operations[op] ? r.operations[op].storage.all.total : 0), 0), at + "storage.total = Σ operations");
    need(r.cost && r.cost.assumption === true && num(r.cost.total), at + "cost must be an assumption with a total");
    const inv = r.invariants || {};
    need(typeof inv.ok === "boolean" && inv.attempts && Number.isInteger(inv.attempts.duplicateAttempts) && Number.isInteger(inv.attempts.wrongAttemptNumber) && Number.isInteger(inv.lostSaves) && Number.isInteger(inv.manufacturedZeros), at + "invariants");
    need(r.outcome && typeof r.outcome.ok === "boolean" && Number.isInteger(r.outcome.visibleFailures) && Number.isInteger(r.outcome.neverStarted) && (!r.outcome.ok || (inv.ok === true && r.outcome.visibleFailures === 0 && r.outcome.neverStarted === 0)), at + "outcome (ok only with the invariants, no visible failure and every student started)");
    for (const op of OPS) if (r.operations && r.operations[op]) need(r.operations[op].coldMs && r.operations[op].warmMs && Number.isInteger(r.operations[op].coldMs.count) && Number.isInteger(r.operations[op].warmMs.count), at + op + ".coldMs / warmMs");
    need(Array.isArray(r.findings), at + "findings must be a list");
    for (const k of ["saveP95Ms", "dashboardP95Ms", "classStartP95Ms", "visible503"]) need(r.indicativeTargets && r.indicativeTargets[k] && typeof r.indicativeTargets[k].metLocally === "boolean", at + "indicativeTargets." + k);
  }
  need(Array.isArray(rep.summary) && rep.summary.length === h.sizes.length, "summary must hold one entry per size");
  for (const s of rep.summary || []) need(typeof s.logicalCountsIdentical === "boolean" && typeof s.planFingerprintsIdentical === "boolean" && typeof s.invariantsOk === "boolean" && typeof s.outcomeOk === "boolean", "summary[" + s.users + "] flags");
  return errs;
}

// ── the Arabic markdown summary ──
const OP_AR = Object.freeze({
  "bell.openExam": "فتح الامتحان قبل البدء", "bell.openState": "قراءة الحالة قبل البدء", "bell.start": "طلب البدء", "bell.startDouble": "طلب البدء بضغطتين معًا", "bell.examBody": "جسم الامتحان بعد البدء",
  "bell.readDraft": "قراءة المسودة", "storm.save": "الحفظ التلقائي", "submit.save": "حفظ ما قبل التسليم", "submit.submit": "التسليم",
  "teacher.today": "لوحة المعلم «اليوم»", "teacher.progress": "تقدّم الواجبات", "teacher.results": "نتائج الامتحان", "teacher.roster": "قائمة الطلاب"
});
const fmt = v => (v === null || v === undefined ? "—" : typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : String(v));
const fmtSpread = s => (s.min === null ? "—" : s.min === s.max ? fmt(s.median) : fmt(s.median) + " (" + fmt(s.min) + "–" + fmt(s.max) + ")");

function toMarkdown(rep) {
  const h = rep.header, L = [];
  L.push("# " + h.title, "", "> **" + h.notice + "**", ">", "> الأزمنة هنا نموذج محلي (تخزين في الذاكرة بتأخير محقون، وعملية واحدة)، وليست قياسًا للخدمة. الأعداد والثوابت دقيقة. الأسعار افتراضية.", "");
  L.push("- الهدف: " + (h.target.kind === "memory" ? "تخزين في الذاكرة داخل العملية" : "تخزين معزول للمالك (" + h.target.account + ")"));
  L.push("- الجهاز: " + h.machine.cpus + " أنوية، " + h.machine.totalMemGiB + " غيغابايت، " + h.machine.platform + " " + h.machine.arch + "، Node " + h.machine.node);
  L.push("- البذرة: `" + h.config.seed + "`، التكرارات: " + h.repeats + "، تأخير كل عملية تخزين: " + h.config.latencyMinMs + "–" + h.config.latencyMaxMs + " مللي ثانية، نموذج الإيجار: " + (h.config.lease === "azure" ? "يرفض الحامل الثاني فورًا" : "طابور") + "، حجم الصف: " + h.config.classSize);
  L.push("- العاصفة: " + h.config.stormSeconds + " ثانية، حفظ كل " + h.config.saveIntervalSeconds + " ثوانٍ لكل طالب، وصفحة معلم كل " + h.config.teacherIntervalSeconds + " ثوانٍ لكل معلم");
  if (h.git) L.push("- الالتزام: `" + h.git + "`");
  L.push("", "القيمة في كل خانة وسيط التكرارات، وبين قوسين أدناها وأعلاها.", "");
  L.push("> **حجم نتيجة الجرس يتبع نموذج التأخير.** زمن بدء الصف هنا ناتج عن التأخير المحقون (" + h.config.latencyMinMs + "–" + h.config.latencyMaxMs + " مللي ثانية لكل عملية تخزين) وعن نموذج الإيجار وجدول إعادة المحاولة؛ بتأخير آخر يتغير الرقم كثيرًا (انظر الجدول في `docs/enterprise-ld0-local-load-harness.md` §8). الثابت هو الآلية — قفل واحد لكل امتحان يمرّر طالبًا واحدًا في كل مرة — لا مقدار الزمن.", "");
  for (const s of rep.summary) {
    L.push("## " + s.users + " مستخدمًا (" + s.classes + " صفًا)", "");
    L.push("| العملية | المئين 50 (مللي ثانية) | المئين 95 | المئين 99 | المئين 95 للفعل كما يراه المستخدم |", "|---|---|---|---|---|");
    for (const op of OPS) { const x = s.latencySpread[op]; L.push("| " + OP_AR[op] + " | " + fmtSpread(x.p50) + " | " + fmtSpread(x.p95) + " | " + fmtSpread(x.p99) + " | " + fmtSpread(x.actionP95) + " |"); }
    L.push("");
    L.push("صفحات المعلم: أول طلب لكل معلم لكل صفحة في التشغيل (بارد) منفصلًا عن الطلبات التالية (دافئ):", "");
    L.push("| الصفحة | طلبات باردة | بارد: المئين 95 | بارد: الأقصى | طلبات دافئة | دافئ: المئين 50 | دافئ: المئين 95 |", "|---|---|---|---|---|---|---|");
    for (const [op, x] of Object.entries(s.teacherColdWarm)) L.push("| " + OP_AR[op] + " | " + x.coldCount + " | " + fmtSpread(x.coldP95) + " | " + fmtSpread(x.coldMax) + " | " + x.warmCount + " | " + fmtSpread(x.warmP50) + " | " + fmtSpread(x.warmP95) + " |");
    L.push("");
    L.push("| المقياس | القيمة |", "|---|---|");
    L.push("| زمن البدء للطالب، المئين 95 (من الضغط إلى محاولة بدأت) | " + fmtSpread(s.timeToStartP95) + " |");
    L.push("| أسوأ صف: المئين 95 لزمن البدء | " + fmtSpread(s.worstClassStartP95) + " |");
    L.push("| ردود 503 (كل الطلبات) | " + fmtSpread(s.errors[503]) + " |");
    L.push("| ردود 503 ظاهرة للمستخدم (بعد إعادة المحاولة الآلية) | " + fmtSpread(s.visible503) + " |");
    L.push("| ردود 409 | " + fmtSpread(s.errors[409]) + " |");
    L.push("| ردود 500 | " + fmtSpread(s.errors[500]) + " |");
    L.push("| عمليات التخزين، المجموع | " + fmtSpread(s.storageTotal) + " |");
    L.push("| منها العمل المنطقي، كل العمليات | " + fmtSpread(s.storageLogicalTotal) + " |");
    L.push("| منه عمل الطالب المنطقي (يتكرر بالبذرة نفسها) | " + fmtSpread(s.studentLogicalTotal) + " |");
    L.push("| منها كلفة التزاحم (إيجار مرفوض، إعادة محاولة) | " + fmtSpread(s.storageOverhead) + " |");
    L.push("| الكلفة التقديرية (" + rep.priceTable.currency + "، أسعار افتراضية) | " + fmtSpread(s.cost) + " |");
    L.push("| بصمة الخطة متطابقة في التكرارات | " + (s.planFingerprintsIdentical ? "نعم" : "لا") + " |");
    L.push("| العمل المنطقي للطالب متطابق في التكرارات | " + (s.logicalCountsIdentical ? "نعم" : "لا") + " |");
    L.push("| الثوابت (لا حفظ مفقود، لا محاولة مكررة، لا رقم محاولة خاطئ، لا صفر مصطنع، نتائج المعلم تطابق التخزين) | " + (s.invariantsOk ? "سليمة" : "**مخالفة**") + " |");
    L.push("| إخفاقات ظاهرة للمستخدم بعد إعادة المحاولة الآلية (فتح، بدء، حفظ، تسليم، صفحة معلم) | " + fmtSpread(s.visibleFailures) + " |");
    L.push("| طلاب لم يبدؤوا | " + fmtSpread(s.neverStarted) + " |");
    L.push("| نتيجة التشغيل (الثوابت + لا إخفاق ظاهر + بدأ الجميع) | " + (s.outcomeOk ? "سليمة" : "**غير سليمة**") + " |");
    L.push("| الملاحظات المسجلة | " + s.findings + " |", "");
    const first = rep.runs.find(r => r.users === s.users);
    if (first) {
      L.push("عمليات التخزين في التكرار الأول، لكل عملية (تنزيل / قراءة خصائص / رفع / سرد / إيجار):", "");
      L.push("| العملية | الطلبات | تنزيل | خصائص | رفع | سرد | إيجار (أخذ وتحرير) |", "|---|---|---|---|---|---|---|");
      for (const op of OPS) { const o = first.operations[op], a = o.storage.all; L.push("| " + OP_AR[op] + " | " + o.requests + " | " + a.download + " | " + a.properties + " | " + a.upload + " | " + a.list + " | " + (a.leaseAcquire + a.leaseRelease) + " |"); }
      L.push("");
    }
  }
  const findings = rep.runs.flatMap(r => r.findings.map(f => ({ users: r.users, repeat: r.repeat, ...f })));
  L.push("## الملاحظات", "");
  if (!findings.length) L.push("لا ملاحظة: لم يُفقد حفظ، ولم تتكرر محاولة، ولم يظهر رقم محاولة خاطئ ولا صفر مصطنع، وطابقت نتائج المعلم ما سُلِّم.", "");
  else { for (const f of findings.slice(0, 50)) L.push("- " + f.users + " مستخدمًا، التكرار " + f.repeat + ": `" + f.code + "` " + JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k]) => !["users", "repeat", "code"].includes(k))))); L.push(""); }
  L.push("## ما لا يعنيه هذا التقرير", "", "- لا يُحسب نجاحًا لأي من PF-11 إلى PF-14: القياس المعتمد هو H1-5 على بيئة المالك المعزولة بقفل التخزين الحقيقي.", "- الأهداف (حفظ أقل من ثانية، ولوحة أقل من ثانيتين، وبدء صف من 30 أقل من 3 ثوانٍ، وصفر 503 ظاهر) معروضة للإشارة فقط.", "- الكلفة محسوبة من جدول أسعار افتراضي؛ ليست كلفة فعلية.", "");
  return L.join("\n");
}

module.exports = { SCHEMA, LOCAL_NOTICE, TARGETS, OP_AR, percentile, dist, estimateCost, summarizeRun, buildSummary, buildReport, validateReport, toMarkdown, logicalSignature };

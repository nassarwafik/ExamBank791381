"use strict";
// LD0 — the SEEDED PLAN of a local load run (docs/enterprise-ld0-local-load-harness.md §2).
//
// Everything the harness decides by chance is drawn here, from one seed, before the run starts: the school's shape (classes of
// `classSize` students, one teacher per class, one published timed exam per class), when each student presses «ابدأ», when each
// autosave is sent, the jitter of every client retry, when each teacher opens which page, and the answers of every save and
// submit. The same seed therefore gives the same plan (the fingerprint below is its SHA-256), the same requests and the same
// storage work for every contention-free request (harness.js separates the work that depends on timing). Synthetic data only:
// every id starts with "ld0-", every name is generic.
const crypto = require("node:crypto");

/** 32-bit string hash (xmur3) → a seed for mulberry32. */
function hashSeed(text) {
  let h = 1779033703 ^ String(text).length;
  for (let i = 0; i < String(text).length; i++) { h = Math.imul(h ^ String(text).charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32: a small, fast, seedable PRNG → a function returning numbers in [0, 1). */
function prng(seedText) {
  let a = hashSeed(seedText);
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULTS = Object.freeze({
  users: 30,
  classSize: 30,
  seed: "ld0",
  latencyMinMs: 20,
  latencyMaxMs: 80,
  lease: "azure",                 // "azure": a held lease REFUSES at once (Blob Storage); "fifo": the in-memory fixture's queue
  bellSpreadMs: 0,                // 0 = the whole school presses «ابدأ» in the same instant (the worst case)
  stormSeconds: 30,
  saveIntervalSeconds: 10,
  teacherIntervalSeconds: 5,
  submitSpreadMs: 0,
  manualRepressMs: 3000,          // a student who READ a start error presses again after this long …
  manualRepresses: 3,             // … at most this many times
  doublePressShare: 0.1,          // the share of students who press «ابدأ» twice at once (two concurrent starts)
  questions: 20
});

const LIMITS = Object.freeze({ users: [1, 1000], classSize: [1, 200], stormSeconds: [1, 600], saveIntervalSeconds: [1, 120], teacherIntervalSeconds: [1, 120], latencyMaxMs: [0, 2000], questions: [4, 60] });

/** Validated, complete configuration. Throws a TypeError naming the field on any invalid value (never clamps silently). */
function normalizeConfig(input = {}) {
  const cfg = { ...DEFAULTS, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
  const int = (k, lo, hi) => { if (!Number.isInteger(cfg[k]) || cfg[k] < lo || cfg[k] > hi) throw new TypeError("LD0 config: " + k + " must be an integer in [" + lo + ", " + hi + "]"); };
  int("users", ...LIMITS.users); int("classSize", ...LIMITS.classSize); int("stormSeconds", ...LIMITS.stormSeconds);
  int("saveIntervalSeconds", ...LIMITS.saveIntervalSeconds); int("teacherIntervalSeconds", ...LIMITS.teacherIntervalSeconds);
  int("latencyMinMs", 0, LIMITS.latencyMaxMs[1]); int("latencyMaxMs", ...LIMITS.latencyMaxMs); int("bellSpreadMs", 0, 60000);
  int("submitSpreadMs", 0, 60000); int("manualRepressMs", 0, 60000); int("manualRepresses", 0, 10); int("questions", ...LIMITS.questions);
  if (typeof cfg.doublePressShare !== "number" || !(cfg.doublePressShare >= 0 && cfg.doublePressShare <= 1)) throw new TypeError("LD0 config: doublePressShare must be a number in [0, 1]");
  if (cfg.latencyMinMs > cfg.latencyMaxMs) throw new TypeError("LD0 config: latencyMinMs must not exceed latencyMaxMs");
  if (!["azure", "fifo"].includes(cfg.lease)) throw new TypeError("LD0 config: lease must be azure | fifo");
  if (typeof cfg.seed !== "string" || !/^[A-Za-z0-9._-]{1,64}$/.test(cfg.seed)) throw new TypeError("LD0 config: seed must be 1-64 characters of [A-Za-z0-9._-]");
  return Object.freeze(cfg);
}

// The synthetic exam: questions of three auto-graded kinds in the proportion of Phase D (half multiple choice, a quarter short
// answer, a quarter table fill). Total marks = 2 per choice + 4 per short answer / table.
function buildExam(questionCount) {
  const mc = Math.ceil(questionCount / 2), sa = Math.floor((questionCount - mc) / 2), tb = questionCount - mc - sa;
  const questions = [
    ...Array.from({ length: mc }, (_, i) => ({ examQuestionId: "mc" + i, presentationType: "multipleChoice", text: "سؤال اختيار " + i, marks: 2, options: [{ text: "أ" }, { text: "ب" }, { text: "ج" }, { text: "د" }], answer: { correctOptionIndex: i % 4, text: "x" } })),
    ...Array.from({ length: sa }, (_, i) => ({ examQuestionId: "sa" + i, presentationType: "shortAnswer", text: "سؤال قصير " + i, marks: 4, answer: { text: "ok" + i, values: ["ok" + i] } })),
    ...Array.from({ length: tb }, (_, i) => ({ examQuestionId: "tb" + i, presentationType: "tableFill", text: "| الصف | القيمة |\n|---|---|\n| R1 | |", marks: 4, fields: [{ id: "c1", label: "c1", correct: "A" + i }], answer: { text: "R1=A" + i, values: ["A" + i] } }))
  ];
  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
  return { questions, totalMarks, snapshot: { examId: "ld0-exam", title: "امتحان اصطناعي", sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions }] } };
}

/**
 * The answers a student sends. `step` < `steps`: the k-th autosave answers a growing share of the questions (every save differs from
 * the previous one); step === "final": every question — all right for an even-numbered student (auto-graded and finalized: the medal
 * path runs), free text for an odd one (held for the teacher's review).
 */
function answersFor(exam, studentIndex, step, steps) {
  const right = step === "final" && studentIndex % 2 === 0;
  const n = step === "final" ? exam.questions.length : Math.max(1, Math.ceil(exam.questions.length * (step + 1) / (steps + 1)));
  const tag = step === "final" ? "final" : "v" + step;
  const out = {};
  for (const q of exam.questions.slice(0, n)) {
    const i = Number(q.examQuestionId.slice(2));
    const wrong = (i % 4 + 1 + ((studentIndex + (step === "final" ? 0 : step)) % 3)) % 4;   // never the right option
    if (q.presentationType === "multipleChoice") out[q.examQuestionId] = { kind: "choice", index: right ? i % 4 : wrong };
    else if (q.presentationType === "shortAnswer") out[q.examQuestionId] = { kind: "text", value: right ? "ok" + i : "إجابة " + studentIndex + " " + tag };
    else out[q.examQuestionId] = { kind: "table", values: [right ? "A" + i : "Z" + studentIndex + tag] };
  }
  return out;
}

const TEACHER_ROUTES = Object.freeze(["today", "progress", "results", "roster"]);

/** The whole seeded plan of one run. `runTag` namespaces the ids (one fresh school per run). */
function buildPlan(input = {}, runTag = "r") {
  const cfg = normalizeConfig(input);
  const rnd = prng(cfg.seed + "|plan|" + cfg.users + "|" + cfg.classSize);
  const exam = buildExam(cfg.questions);
  const classCount = Math.ceil(cfg.users / cfg.classSize);
  const classes = [], students = [], teachers = [];
  const tag = String(runTag).replace(/[^a-z0-9-]/gi, "").slice(0, 24) || "r";
  for (let k = 0; k < classCount; k++) {
    const size = Math.min(cfg.classSize, cfg.users - k * cfg.classSize);
    const classId = "ld0-" + tag + "-c" + k, teacherId = "ld0-" + tag + "-t" + k, examId = "ld0-" + tag + "-exam" + k;
    const ids = [];
    for (let s = 0; s < size; s++) {
      const sid = classId + "-s" + s;
      ids.push(sid);
      // Autosaves: the first after a seeded offset inside the first interval, then every interval ± 20 %, inside the storm.
      const interval = cfg.saveIntervalSeconds * 1000, saves = [];
      let t = Math.floor(rnd() * interval);
      while (t < cfg.stormSeconds * 1000) { saves.push(t); t += Math.round(interval * (0.8 + 0.4 * rnd())); }
      students.push({
        sid, classIndex: k, index: s, classId, examId,
        pressAtMs: cfg.bellSpreadMs ? Math.floor(rnd() * cfg.bellSpreadMs) : 0,
        startRetryRandom: Array.from({ length: 8 }, () => rnd()),
        saveRetryRandom: Array.from({ length: 4 }, () => rnd()),
        saveAtMs: saves,
        submitAtMs: cfg.submitSpreadMs ? Math.floor(rnd() * cfg.submitSpreadMs) : 0,
        doublePress: rnd() < cfg.doublePressShare
      });
    }
    // Teachers: one round of their pages at the bell, every interval ± 20 % during the storm (the routes in turn, from a seeded
    // first one), one round while the class submits and one after.
    const interval = cfg.teacherIntervalSeconds * 1000, reads = [];
    let r = Math.floor(rnd() * TEACHER_ROUTES.length), t = Math.floor(rnd() * interval);
    while (t < cfg.stormSeconds * 1000) { reads.push({ atMs: t, route: TEACHER_ROUTES[r % TEACHER_ROUTES.length] }); r++; t += Math.round(interval * (0.8 + 0.4 * rnd())); }
    classes.push({ classId, teacherId, examId, students: ids });
    teachers.push({ teacherId, classId, examId, bellOffsetMs: Math.floor(rnd() * 1000), stormReads: reads });
  }
  const core = { cfg: { ...cfg }, classes, students, teachers };
  // The fingerprint ignores the run tag (the same seed in another run gives the same fingerprint).
  const fingerprint = crypto.createHash("sha256").update(JSON.stringify(core).replaceAll("ld0-" + tag + "-", "ld0-*-")).digest("hex");
  return Object.freeze({ cfg, exam, classes, students, teachers, fingerprint, runTag: tag });
}

module.exports = { DEFAULTS, LIMITS, TEACHER_ROUTES, prng, hashSeed, normalizeConfig, buildExam, answersFor, buildPlan };

#!/usr/bin/env node
// BGR7 — «بجروتي+»: how long the «في خطر» list of a whole layer takes (design record §21; certification only, never shipped).
// Builds a SYNTHETIC layer in the in-memory container the API tests use (no real name, number or grade): H homerooms of S students,
// each with a plan of nine subjects and about twenty-five grades of a seeded random draw, entered through the real records route.
// Then asks the real `bagrut-reports` handler for the layer's report, as the coordinator, with every storage read delayed by a
// latency model (LATENCIES, ms per read: an Azure Blob read in the same region is tens of milliseconds), and prints the time of
// the request, the number of reads and the peak of reads in flight — with the bounded parallel reads (READ_CONCURRENCY) and one
// read at a time. The acceptance (§12, BGR7): the layer's list in less than a minute; the derived index only if the measure needs it.
//   LAYERS=8x35,38x40 LATENCIES=0,20,50,100 RUNS=3 node scripts/measure-bgr7.mjs
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

const layers = String(process.env.LAYERS || "8x35,38x40").split(",").map(s => s.split("x").map(Number));
const latencies = String(process.env.LATENCIES || "0,20,50,100").split(",").map(Number);
const runs = Math.max(1, Number(process.env.RUNS || 3));

const fixtures = await import("../api/tests/fixtures/bagrut-platform.js");
const { ALIA, CARMEL, platform, req, own, cohortWithCoordinator, activateSeedRules } = fixtures;
const { handler: reports } = await import("../api/src/functions/bagrut-reports.js");
const { handler: records } = await import("../api/src/functions/bagrut-records.js");
const cjs = createRequire(import.meta.url);
const storage = cjs("../api/src/lib/platform-storage.js");

// A seeded draw (mulberry32): the same synthetic layer every run.
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PLAN = ["history", "civics", "heritage", "hebrew", "arabic5", "english4", "math4", "ict", "ict.project"];
const QUESTIONNAIRES = ["history.ext1", "history.ext2", "history.alt", "civics.ext1", "civics.ext2", "civics.alt", "heritage.ext", "heritage.alt",
  "hebrew.language", "hebrew.oral", "hebrew.alt", "arabic.20271", "arabic.20273", "arabic.alt", "english.oral4", "english.d", "english.e",
  "math.35481", "math.35482", "ict.ext", "ict.alt", "ict.project", "english.oral3", "math.35381", "civics.ext"];

async function buildLayer(homerooms, size) {
  const p = platform();
  const { cohortId } = await cohortWithCoordinator(p);
  const classIds = [];
  for (let h = 0; h < homerooms; h += 1) {
    const classId = "m" + String(h).padStart(2, "0");
    const studentIds = Array.from({ length: size }, (_, i) => "x" + String(h).padStart(2, "0") + String(i).padStart(2, "0"));
    p.mem.setJson("platform/classes/" + classId + ".json", { schemaVersion: 1, classId, name: "صف قياس " + h, ownerId: ALIA, studentIds });
    for (const id of studentIds) p.mem.setJson("platform/users/" + id + ".json", { schemaVersion: 3, role: "student", userId: id, displayName: "طالب قياس " + id.slice(1), classId, ownerId: ALIA, identityNumber: "000" + id.slice(1).padStart(6, "0") });
    const added = await own(p, "add-homeroom", { cohortId, classId });
    if (added.status !== 200) throw new Error("add-homeroom " + classId + ": " + added.status + " " + JSON.stringify(added.jsonBody));
    classIds.push([classId, studentIds]);
  }
  await activateSeedRules(p, cohortId);
  const draw = rng(homerooms * 1000 + size);
  for (const [, studentIds] of classIds) {
    const students = studentIds.map(studentId => ({ studentId, expectedRev: 0, ops: [
      { kind: "plan.set", trackId: "ict", subjects: PLAN, schoolItemsDone: [] },
      ...QUESTIONNAIRES.filter(() => draw() < 0.95).map(questionnaire => ({ kind: "grade.set", questionnaire, status: "graded", exam: 45 + Math.floor(draw() * 56) }))
    ] }));
    const saved = await records(req({ method: "POST", action: "save", body: { cohortId, scope: "layer", students }, token: p.token[CARMEL] }), p.deps);
    if (saved.status !== 200 || !saved.jsonBody.results.every(r => r.ok)) throw new Error("save: " + saved.status + " " + JSON.stringify(saved.jsonBody).slice(0, 300));
  }
  return { p, cohortId };
}

function delayed(p, latency, counter) {
  const inner = p.mem.container;
  const wait = () => (latency > 0 ? new Promise(r => setTimeout(r, latency)) : Promise.resolve());
  const container = { ...inner, getBlobClient: name => { const client = inner.getBlobClient(name); return { ...client, download: async (...a) => {
    counter.reads += 1; counter.inFlight += 1; counter.peak = Math.max(counter.peak, counter.inFlight);
    try { await wait(); return await client.download(...a); } finally { counter.inFlight -= 1; }
  } }; } };
  return { ...p.deps, getContainer: () => container };
}

const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const rows = [];
for (const [homerooms, size] of layers) {
  const built = performance.now();
  const { p, cohortId } = await buildLayer(homerooms, size);
  console.error(`layer ${homerooms}×${size}: built in ${Math.round(performance.now() - built)} ms`);
  const limit = storage.getReadConcurrency();
  for (const latency of latencies) for (const concurrency of [limit, 1]) {
    if (concurrency === 1 && latency === 0) continue;
    storage.setReadConcurrency(concurrency);
    const times = [];
    let last = null;
    for (let r = 0; r < runs; r += 1) {
      const counter = { reads: 0, inFlight: 0, peak: 0 };
      const t = performance.now();
      const res = await reports(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), delayed(p, latency, counter));
      times.push(performance.now() - t);
      if (res.status !== 200) throw new Error("report: " + res.status);
      last = { counter, report: res.jsonBody.report };
    }
    storage.setReadConcurrency(limit);
    const atRisk = last.report.students.filter(s => s.status !== "eligible").length;
    rows.push({ layer: `${homerooms}×${size}`, students: last.report.totals.students, latencyMs: latency, concurrency, reads: last.counter.reads, peak: last.counter.peak,
      medianMs: Math.round(median(times)), maxMs: Math.round(Math.max(...times)), notEligible: atRisk, byStatus: last.report.totals.byStatus });
    console.error(JSON.stringify(rows.at(-1)));
  }
}
console.log("| الطبقة | طلاب | زمن القراءة (مللي ث) | قراءات متزامنة | عدد القراءات | الذروة | الوسيط (مللي ث) | الأقصى (مللي ث) |");
console.log("|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.layer} | ${r.students} | ${r.latencyMs} | ${r.concurrency} | ${r.reads} | ${r.peak} | ${r.medianMs} | ${r.maxMs} |`);

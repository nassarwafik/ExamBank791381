#!/usr/bin/env node
// BGR60 — «بجروتي+»: every read of the module, and the save of a class, for a SYNTHETIC layer of 300 students in 12 classes with 6000
// recorded changes (design record docs/enterprise-bagrut-bgr-plan.md §71.2; certification only, never shipped). The real handlers on the
// in-memory storage of the API tests, each storage operation delayed by LAT ms (default 10). Each line: the median of three runs, the
// processor's time, the lists / downloads / uploads and the size of the answer.
//   LAT=10 node scripts/measure-bgr60.mjs
import { createRequire } from "node:module";
const root = new URL("../", import.meta.url).href;
const cjs = createRequire(new URL("../api/tests/x.js", import.meta.url));
const fx = await import(root + "api/tests/fixtures/bagrut-platform.js");
const { instrumentReadCost } = cjs("./helpers/read-cost.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const H = n => cjs("../src/functions/" + n + ".js").handler;
const LAT = Number(process.env.LAT || 10), ROOMS = 12, PER = 25;
const { ALIA, BASIL, CARMEL, DANA } = fx;
const p = fx.platform(); const { mem } = p;
let { cohortId, secret } = await fx.cohortWithCoordinator(p);
// 12 classes of 25
const user = (id, cls, owner, n) => ({ schemaVersion: 3, role: "student", userId: id, displayName: "طالب تجريبي " + n, classId: cls, ownerId: owner, identityNumber: String(100000000 + n), code: String(100000000 + n), authVersion: 1, status: "active", active: true });
const tmpl = mem.getJson("platform/users/s101.json"), ctmpl = mem.getJson("platform/classes/cA.json");
const ids = []; let n = 0;
for (let c = 0; c < ROOMS; c++) {
  const cls = c === 0 ? "cA" : c === 1 ? "cB" : "cx" + c, owner = c === 1 ? BASIL : ALIA, list = [];
  for (let i = 0; i < PER; i++) { n++; const id = "b" + String(n).padStart(4, "0"); list.push(id); ids.push([id, cls]); mem.setJson("platform/users/" + id + ".json", { ...tmpl, ...user(id, cls, owner, n) }); }
  mem.setJson("platform/classes/" + cls + ".json", { ...(mem.getJson("platform/classes/" + cls + ".json") || ctmpl), classId: cls, name: "يب " + (c + 1), ownerId: owner, studentIds: list });
  if (c > 1) { const r = await fx.own(p, "add-homeroom", { cohortId, classId: cls }); if (r.status !== 200) throw new Error(JSON.stringify(r)); }
}
for (const s of ["s101", "s102", "s201"]) mem.store.delete("platform/users/" + s + ".json");
await fx.activateSeedRules(p, cohortId);
const rules = (await H("bagrut-rules")(fx.req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps)).jsonBody.active;
const subjects = rules.rules.subjects.map(s => s.subjectId), qs = rules.rules.questionnaires ? rules.rules.questionnaires.map(q => q.key) : [];
const { recordName } = cjs("../src/lib/bagrut/records.js");
let k = 0;
for (const [id] of ids) {
  k++; const grades = {};
  qs.forEach((q, i) => { if ((k + i) % 3) grades[q] = [{ attemptId: "at_" + i, status: "graded", exam: 50 + (k * 7 + i * 11) % 50, magen: null, sessionId: null, source: "manual", enteredAt: new Date(fx.T0).toISOString(), enteredBy: ALIA }]; });
  mem.setJson(recordName(cohortId, id), { schemaVersion: 1, cohortId, studentId: id, rev: 3, plan: { trackId: "ict", subjects: subjects.slice(0, 8), schoolItemsDone: [] }, grades, estimate: null, staffNote: "", changeKeys: [], updatedAt: new Date(fx.T0).toISOString(),
    interventions: k % 5 ? [] : [{ interventionId: "iv_" + String(k).padStart(12, "0"), type: "meeting", date: "2026-11-20", followUp: "2026-12-01", status: "open", createdAt: new Date(fx.T0).toISOString(), createdBy: ALIA, assignee: ALIA, priority: "normal" }] });
}
const setName = "platform/bagrut/data/" + cohortId + "/settings.json"; const st = mem.getJson(setName);
mem.setJson(setName, { ...st, sessions: [{ sessionId: "w", label: "شتاء", exams: qs.slice(0, 8).map((q, i) => ({ questionnaire: q, date: "2026-12-" + String(5 + i).padStart(2, "0") })) }] });
// a year's changes
const inv = t => String(9999999999999 - t).padStart(13, "0");
for (let i = 0; i < 6000; i++) { const key = inv(fx.T0 - i * 6e4) + "-ch_" + i.toString(16).padStart(16, "0"); const [id] = ids[i % ids.length]; mem.setJson("platform/bagrut/data/" + cohortId + "/changes/" + key + ".json", { schemaVersion: 1, changeId: "ch_" + i.toString(16).padStart(16, "0"), key, cohortId, studentId: id, kind: "grade.set", questionnaire: qs[0], attemptId: "at_0", before: null, after: { attemptId: "at_0", status: "graded", exam: 70 }, baseRev: 0, actor: ALIA, actorName: "x", at: new Date(fx.T0 - i * 6e4).toISOString(), source: "manual" }); }
console.log("students", ids.length, "questionnaires", qs.length, "subjects", subjects.length);
await fx.own(p, "add-principal", { cohortId, accountId: DANA }).then(async r => { const s = await fx.mfa(p, DANA, "enrol-start", { enrolmentCode: r.jsonBody.enrolmentCode }); const { totpAt, base32Decode } = cjs("../src/lib/identity/totp.js"); await fx.mfa(p, DANA, "enrol-confirm", { code: totpAt(base32Decode(s.jsonBody.secret), p.clock.t) }); });
// latency + concurrency
const sleep = () => new Promise(r => setTimeout(r, LAT));
const cost = instrumentReadCost(mem.container);
const g = mem.container.getBlobClient; mem.container.getBlobClient = name => { const c = g(name), d = c.download; c.download = async (...a) => { await sleep(); return d(...a); }; return c; };
const b = mem.container.getBlockBlobClient; mem.container.getBlockBlobClient = name => { const c = b(name), u = c.upload; c.upload = async (...a) => { await sleep(); return u(...a); }; return c; };
const T = p.token, L = { cohortId, scope: "layer" }, C = { cohortId, scope: "homeroom", classId: "cA" };
const sid = "b0001", u = mem.getJson("platform/users/" + sid + ".json"), stok = createStudentToken({ userId: sid, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: "cA" });
const sreq = (method, body) => ({ method, url: "https://x.invalid/api/x", params: {}, query: new URLSearchParams(), headers: { get: h => ({ "x-student-token": stok, authorization: "Bearer " + stok })[h.toLowerCase()] ?? null }, json: async () => body });
const get = (r, who, query) => () => H(r)(fx.req({ token: T[who], query }), p.deps);
const post = (r, who, action, body) => () => H(r)(fx.req({ method: "POST", action, token: T[who], body }), p.deps);
const own = (action, q) => () => { const url = new URL("https://x.invalid/?" + new URLSearchParams(q)); return H("owner-bagrut")({ method: "GET", url: url.href, params: { action }, query: url.searchParams, headers: { get: h => h.toLowerCase() === "x-owner-token" ? p.owner : null }, json: async () => ({}) }, p.deps); };
const saveBody = () => ({ cohortId, scope: "homeroom", classId: "cA", students: ids.slice(0, 25).map(([id]) => ({ studentId: id, expectedRev: mem.getJson(recordName(cohortId, id)).rev, ops: [{ kind: "grade.set", questionnaire: qs[1], status: "graded", exam: 60 + Math.floor(Math.random() * 40), magen: null, sessionId: null }] })) });
const CASES = [
  ["entry points", get("bagrut-scope", CARMEL, {})], ["alerts coordinator", get("bagrut-tasks", CARMEL, {})], ["alerts homeroom", get("bagrut-tasks", ALIA, {})],
  ["records layer", get("bagrut-records", CARMEL, L)], ["records class", get("bagrut-records", ALIA, C)], ["rules", get("bagrut-rules", CARMEL, L)], ["student card", get("bagrut-records", ALIA, { ...C, studentId: sid })],
  ["history layer", get("bagrut-history", CARMEL, L)], ["history class", get("bagrut-history", ALIA, C)], ["report layer", get("bagrut-reports", CARMEL, L)], ["report class cards", get("bagrut-reports", CARMEL, { ...L, onlyClass: "cA", cards: "1" })],
  ["trend", get("bagrut-reports", CARMEL, { ...L, view: "trend" })], ["snapshot", post("bagrut-reports", CARMEL, "snapshot", { cohortId })], ["export", post("bagrut-reports", CARMEL, "export", { cohortId })], ["principal", get("bagrut-reports", DANA, { cohortId, scope: "principal" })],
  ["tasks staff", get("bagrut-tasks", CARMEL, { ...L, view: "staff" })], ["tasks exams", get("bagrut-tasks", CARMEL, { ...L, view: "exams" })], ["reviews", get("bagrut-reviews", CARMEL, L)], ["build", get("bagrut-build", CARMEL, { cohortId })],
  ["materials", get("bagrut-materials", ALIA, { ...C, studentId: sid })], ["save class (25)", () => post("bagrut-records", ALIA, "save", saveBody())()],
  ["owner list", own("", {})], ["owner report", own("report", { cohortId })], ["owner export", own("export", { cohortId })],
  ["student card (own)", () => H("student-bagrut")(sreq("GET"), p.deps)], ["student what-if", () => H("student-bagrut-what-if")(sreq("POST", { assume: [{ questionnaire: qs[0], grade: 90 }] }), p.deps)], ["student reviews", () => H("student-bagrut-review")(sreq("GET"), p.deps)]
];
for (const [name, run] of CASES) {
  const t = []; let r, s;
  for (let i = 0; i < 3; i++) { cost.reset(); const c0 = process.cpuUsage(), a = performance.now(); r = await run(); t.push([performance.now() - a, (process.cpuUsage(c0).user) / 1000]); s = cost.snapshot(); }
  t.sort((x, y) => x[0] - y[0]);
  console.log([name.padEnd(20), r.status, (r.jsonBody.code || (r.jsonBody.report === null ? "NULL" : "")).toString().padEnd(6), String(Math.round(t[1][0])).padStart(6) + "ms", "cpu " + String(Math.round(t[1][1])).padStart(5), "L" + s.lists, "D" + s.downloads, "dup" + (s.downloads - new Set(s.log.downloads).size), "U" + s.uploads, Math.round(JSON.stringify(r.jsonBody).length / 1024) + "KB"].join("  "));
}
process.exit(0);

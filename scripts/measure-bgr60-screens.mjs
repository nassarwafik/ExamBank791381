#!/usr/bin/env node
// BGR60 — «بجروتي+»: how fast its screens open and take a typed grade with 300 SYNTHETIC students in 12 classes (design record
// docs/enterprise-bagrut-bgr-plan.md §71.3; certification only, never shipped). The production build in DIST in a real Chromium, next to
// the real API in process, as scripts/check-bagrut-browser-bgr28.mjs does; «phone» is 390 px with the processor four times slower.
// Each line: ready (ms, twice), the page's elements, the longest task and the time of each key.
//   CHROMIUM_PATH=/path/to/chromium PLAYWRIGHT_CORE_DIR=/dir node scripts/measure-bgr60-screens.mjs
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { console.error("playwright-core unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }

// ── the real API, in process ────────────────────────────────────────────────────────────────────────────────────────────────
for (const k of ["BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER", "OWNER_SESSION_SECRET", "OPENAI_API_KEY", "AZURE_OPENAI_API_KEY"]) delete process.env[k];
const { setSink } = require(path.join(root, "api/src/lib/observability.js"));
setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {} });
const mem = api.mem;
const lib = p => require(path.join(root, "api/src", p));
const { createManagedTeacherToken, newTeacherSessionId } = lib("lib/identity/teacher-token.js");
const { teacherAccountName, withTeacherSession } = lib("lib/identity/teacher-accounts.js");
const { createOwnerToken } = lib("lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = lib("lib/identity/owner-store.js");
const { totpAt, base32Decode } = lib("lib/identity/totp.js");

const OWNER = "own_000000000b280000";
const ALIA = "t_00000000000b28a1", BASIL = "t_00000000000b28b1", CARMEL = "t_00000000000b28c1";
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102", S201 = "طالب تجريبي 201";

const now = Date.now();
mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER, completedAtMs: now });
mem.setJson(ownerAccountName(OWNER), { schemaVersion: 1, accountId: OWNER, role: "owner", username: "bgr28.owner", displayName: "مالك تجريبي", status: "active", authVersion: 1, mfa: {}, credential: {} });
const ownerSid = "b".repeat(32);
mem.setJson(ownerSessionName(ownerSid), { schemaVersion: 1, sid: ownerSid, accountId: OWNER, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now });
const ownerToken = createOwnerToken({ accountId: OWNER, sid: ownerSid, authVersion: 1 }, { nowMs: now }).token;
/** A session of a managed teacher, recorded in the account exactly as a sign-in records it. */
function signIn(id) {
  const sid = newTeacherSessionId(), nowMs = Date.now();
  const issued = createManagedTeacherToken({ accountId: id, sid, authVersion: 1 }, { nowMs });
  mem.setJson(teacherAccountName(id), withTeacherSession(mem.getJson(teacherAccountName(id)), { sid, expiresAtMs: issued.payload.exp * 1000, nowMs, via: "login" }));
  return issued.token;
}
for (const [id, name] of [[ALIA, "معلّمة تجريبية أ"], [BASIL, "معلّم تجريبي ب"], [CARMEL, "مركّز تجريبي"]]) {
  mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "bgr28." + id.slice(-2), displayName: name, status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
}
const token = { [ALIA]: signIn(ALIA), [BASIL]: signIn(BASIL), [CARMEL]: signIn(CARMEL) };
const student = (userId, classId, ownerId, displayName) => mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName, classId, ownerId, code: "000000" + userId.slice(-3), authVersion: 1, active: true });
mem.setJson("platform/classes/cA.json", { schemaVersion: 1, classId: "cA", name: "يب 01 تجريبي", grade: "الثاني عشر", schoolYear: "2026-2027", status: "active", active: true, ownerId: ALIA, studentIds: ["s101", "s102"] });
mem.setJson("platform/classes/cB.json", { schemaVersion: 1, classId: "cB", name: "يب 02 تجريبي", grade: "الثاني عشر", schoolYear: "2026-2027", status: "active", active: true, ownerId: BASIL, studentIds: ["s201"] });
student("s101", "cA", ALIA, S101); student("s102", "cA", ALIA, S102); student("s201", "cB", BASIL, S201);

const call = async (method, url, body, headers) => {
  const r = await api.handle(method, url, { "content-type": "application/json", ...headers }, body === undefined ? "" : JSON.stringify(body));
  return { status: r.status, json: r.body ? JSON.parse(r.body) : null };
};
const asOwner = (action, body) => call("POST", "/api/owner-bagrut/" + action, body, { "x-owner-token": ownerToken });
const asTeacher = (id, method, url, body) => call(method, url, body, { authorization: "Bearer " + token[id], "x-builder-token": token[id] });
const must = (what, r) => { if (r.status !== 200 && r.status !== 201) throw new Error("set-up " + what + ": " + r.status + " " + JSON.stringify(r.json)); return r.json; };

// The module, through its own routes: the cohort, its homerooms, the coordinator and the second factor, the seed rules active.
const cohortId = must("cohort", await asOwner("create", { label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027 })).cohort.cohortId;
for (const classId of ["cA", "cB"]) must("homeroom " + classId, await asOwner("add-homeroom", { cohortId, classId }));
const { enrolmentCode } = must("coordinator", await asOwner("add-coordinator", { cohortId, accountId: CARMEL }));
const secret = base32Decode(must("enrol-start", await asTeacher(CARMEL, "POST", "/api/bagrut-mfa/enrol-start", { enrolmentCode })).secret);
must("enrol-confirm", await asTeacher(CARMEL, "POST", "/api/bagrut-mfa/enrol-confirm", { code: totpAt(secret, Date.now()) }));
{
  const rules = (action, body) => asTeacher(CARMEL, "POST", "/api/bagrut-rules/" + action, { cohortId, ...body });
  const created = must("draft-create", await rules("draft-create", {})).ruleSet;
  const stated = { ...created.rules, subjects: created.rules.subjects.map(s => ({ ...s, units: s.units ?? (s.subjectId === "ict" ? 5 : 1) })), tracks: [{ trackId: "ict", labels: { he: "מערכות תקשוב" }, slots: [{ slotId: "major", labels: { he: "מגמה" }, anyOf: ["ict"] }] }] };
  const saved = must("draft-save", await rules("draft-save", { ruleSetId: created.ruleSetId, expectedRev: created.rev, rules: stated }));
  must("publish", await rules("publish", { ruleSetId: created.ruleSetId, expectedRev: saved.ruleSet.rev }));
  const settings = must("settings", await asTeacher(CARMEL, "GET", "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).settings;
  must("activate", await rules("activate", { ruleSetId: created.ruleSetId, expectedRev: settings.rev }));
}

// ── the build + the API on one origin ───────────────────────────────────────────────────────────────────────────────────────
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) {
    let body = ""; req.on("data", c => { body += c; });
    req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, body); res.writeHead(r.status, r.headers); res.end(r.body); });
    return;
  }
  let full = path.resolve(dist, "." + decodeURIComponent(u.pathname));
  if (!full.startsWith(dist + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) full = path.join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });

const view = must("rules", await asTeacher(CARMEL, "GET", "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer"));
const qs = view.active.rules.questionnaires.map(q => q.key), subjects = view.active.rules.subjects.map(x => x.subjectId).slice(0, 8);
const PLANQ = Number(process.env.GRADES || 20);
let n = 0; const day = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
for (let c = 0; c < 12; c++) { const cls = c === 0 ? "cA" : c === 1 ? "cB" : "cx" + c, owner = c === 1 ? BASIL : ALIA, list = [];
  for (let i = 0; i < 25; i++) { n++; const id = "b" + String(n).padStart(4, "0"); list.push(id); student(id, cls, owner, "طالب تجريبي " + n);
    const grades = {}; qs.slice(0, PLANQ).forEach((q, k) => { if ((n + k) % 3) grades[q] = [{ attemptId: "at_" + k, status: "graded", exam: 40 + (n * 7 + k * 11) % 60, magen: 60, sessionId: null, source: "manual", enteredAt: new Date(now).toISOString(), enteredBy: ALIA }]; });
    mem.setJson("platform/bagrut/data/" + cohortId + "/students/" + id + ".json", { schemaVersion: 1, cohortId, studentId: id, rev: 3, plan: { trackId: "ict", subjects, schoolItemsDone: [] }, grades, estimate: null, staffNote: "", changeKeys: [], interventions: n % 5 ? [] : [{ interventionId: "iv_" + String(n).padStart(12, "0"), type: "meeting", date: day(-9), followUp: day(-1), status: "open", createdAt: new Date(now).toISOString(), createdBy: ALIA, assignee: ALIA, priority: "normal" }] }); }
  mem.setJson("platform/classes/" + cls + ".json", { ...mem.getJson("platform/classes/cA.json"), classId: cls, name: "يب " + (c + 1), ownerId: owner, studentIds: list });
  if (c > 1) must("room", await asOwner("add-homeroom", { cohortId, classId: cls })); }
const L = "#/bagrut/" + cohortId + "/layer/", C = "#/bagrut/" + cohortId + "/class/cA/";
const rows = [];
for (const [dev, width, cpu] of [["desktop", 1440, 1], ["phone", 390, 4]]) for (const [name, who, hash, sel] of [["layer dashboard", CARMEL, L + "dashboard", ".eb-bg-tiles li"], ["layer table", CARMEL, L + "table", ".eb-bg-table tbody tr"], ["layer warnings", CARMEL, L + "warnings", ".eb-bg-warned-list li, .eb-bg-warn-names"], ["layer reports", CARMEL, L + "reports", ".eb-bg-people li"], ["layer changes", CARMEL, L + "changes", "main p"], ["class table", ALIA, C + "table", ".eb-bg-table tbody tr"], ["class dashboard", ALIA, C + "dashboard", ".eb-bg-tiles li"], ["student card", ALIA, C + "table/student/b0004", "#eb-bg-card-status"]]) {
  const t = [];
  let m;
  for (let k = 0; k < 2; k++) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: "ar", serviceWorkers: "block", isMobile: cpu > 1, hasTouch: cpu > 1 });
    await ctx.addInitScript(tk => { sessionStorage.setItem("examBankBuilderToken", tk); sessionStorage.setItem("examBankSessionRole", "teacher"); window.__long = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long = Math.max(window.__long, e.duration); }).observe({ type: "longtask", buffered: true }); }, token[who]);
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    const a = Date.now(); await page.goto(origin + "/" + hash); try { await page.locator(sel).first().waitFor({ timeout: 40000 }); } catch { console.log("no", name); await ctx.close(); continue; }
    t.push(Date.now() - a); await page.waitForTimeout(500);
    m = await page.evaluate(() => ({ nodes: document.querySelectorAll("*").length, long: Math.round(window.__long) }));
    if (name.endsWith("table")) { const inp = page.locator(".eb-bg-table input").first(); if (await inp.count()) { await inp.focus(); m.type = await page.evaluate(async () => { const i = document.activeElement, out = []; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; for (const v of ["7", "78", "7", "79", "7", "71", "7", "72", "7", "73", "7", "74"]) { const b = performance.now(); set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); out.push(Math.round(performance.now() - b)); } return out; }); } }
    if (name === "layer dashboard") { const f = page.locator('main input[type="search"], main input[type="text"]').first(); if (await f.count()) { await f.focus(); m.type = await page.evaluate(async () => { const i = document.activeElement, out = []; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; for (const v of ["2", "29", "2", ""]) { const b = performance.now(); set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); out.push(Math.round(performance.now() - b)); } return out; }); } }
    await ctx.close();
  }
  console.log(dev.padEnd(8), name.padEnd(16), "ready", t.join("/"), JSON.stringify(m));
}
await browser.close(); server.close(); process.exit(0);

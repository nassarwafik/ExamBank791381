#!/usr/bin/env node
// BGR28 — «بجروتي+» in a REAL Chromium on the production build (certification only; nothing is deployed; design record
// docs/enterprise-bagrut-bgr-plan.md §42). The build in DIST (default ./dist) is served next to the REAL API, in process
// (browser-harness/learning-l8-api.cjs: every Azure Functions handler on the in-memory storage of the API tests, real signed sessions
// with per-run random signing values). The module is set up through its own routes, as an owner and a coordinator would, with
// SYNTHETIC data only (names «طالب تجريبي NNN», internal ids — never an identity number):
//   one cohort; class cA (ALIA homeroom: s101, s102) and class cB (BASIL homeroom: s201); CARMEL its coordinator, second factor
//   enrolled; the seed rule set published and active.
//
// What the screen tests (happy-dom) cannot show, checked here in a real browser:
//   1. ALIA opens «بجروتي+» from a link (#/bagrut): her class's table, never the other class's student; the URL is rewritten to her
//      class (BGR26); at 1440 and 390 px no horizontal overflow, and axe-core (WCAG 2.1 A/AA) finds no serious or critical violation;
//   2. a typed, unsaved grade makes the browser ask before the tab closes (BGR23) — and after «حفظ العلامات» it no longer asks; the
//      server holds the saved grade;
//   3. a link to «آخر التغييرات» survives a RELOAD and lists the change with the student's name;
//   4. a student's card is a history entry: the browser's Back closes it and stays in the module (BGR26);
//   5. a link to a student outside her class is the server's refusal: an alert, nothing of that student on the page; the same
//      session asking the API directly is refused too (the UI is never the protection);
//   6. CARMEL in a NEW session: the layer opens only after the second-factor code typed in the page; then the layer dashboard;
//   7. BGR44: «بناء الطبقة» builds only once the owner opened the layer for it (before that it says so, BGR61); the coordinator creates a teacher and his class; at 1440
//      and 390 px, light and dark, no overflow and no serious or critical axe violation;
//   8. BGR48: a column of the real clipboard fills the grade table, Ctrl+Z / Ctrl+Y take it out and back, and the arrows reach a cell
//      that is in view (never under the fixed head or names);
//   9. BGR47: a reason of the dashboard shows as many students as it says, in view;
//  10. BGR49: the early warning says a low magen, an absence and the exam ahead in words, and a rule shows as many students as it says;
//  11. BGR50: a STUDENT's own card: the days left, the calendar file downloaded, «ماذا لو؟» answered by the server with nothing written,
//      and on a phone the summary as cards; no overflow and no serious or critical axe violation.
//  12. BGR52: the coordinator gives a task to the homeroom teacher; the number is on HER button, and «أُنجز» with an outcome takes it off.
//  14. BGR51: the simulator on a student's card: two scenarios side by side, another plan, the shortest route; nothing stored.
//  15. BGR53: the principal's page names nobody and fits a phone; the coordinator's reports keep the week's snapshot once.
//  17. BGR58: a learning material suggested, sent and opened (runs before 16, which leaves enforcement on).
//  18. BGR56: the module on a phone: every table is cards within the screen, no field wider than its place, a long list shows ten; the
//      desktop keeps its tables (runs before 16 too).
//  16. BGR61: with enforcement on, an account that lacks permissions: the coordinator's page and the owner's card both name them.
// Tools are measuring instruments, not project dependencies: PLAYWRIGHT_CORE_DIR and AXE_CORE_DIR each name a directory whose
// node_modules holds playwright-core / axe-core; CHROMIUM_PATH the browser. Output: HARNESS_OUT/<LABEL>/record.json (+ screenshots).
// Exit 1 when any check fails, 2 when a tool or the build is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const label = process.env.LABEL || "head";
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-bgr28"), label);
const require = createRequire(import.meta.url);
let chromium, axeSource;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { console.error("playwright-core unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); }
try { axeSource = fs.readFileSync(createRequire(path.join(process.env.AXE_CORE_DIR || root, "package.json")).resolve("axe-core/axe.min.js"), "utf8"); }
catch { console.error("axe-core unavailable (set AXE_CORE_DIR)"); process.exit(2); }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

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
const HISTORY_1 = "היסטוריה (הערכה חיצונית) 1";
const cellLabel = student => "علامة " + student + " في «" + HISTORY_1 + "»";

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
const enrolStep = Math.floor(Date.now() / 30e3);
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
const apiLog = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) {
    let body = ""; req.on("data", c => { body += c; });
    req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, body); apiLog.push({ method: req.method, path: u.pathname + u.search, status: r.status, route: r.route }); res.writeHead(r.status, r.headers); res.end(r.body); });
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

const record = { label, dist, cohortId, checks: [], failures: [] };
const check = (where, ok, what) => { record.checks.push({ where, ok: !!ok, what }); if (!ok) record.failures.push(where + ": " + what); console.log("  " + (ok ? "✓" : "✗") + " " + where + ": " + what); };
const attempt = async (where, fn) => { try { await fn(); } catch (e) { check(where, false, "threw: " + String(e && e.message).split("\n")[0]); } };

/** A tab of the deployed app holding `t`'s teacher session, at a width, opened on `hash`. */
async function open(t, { width = 1440, height = 900, hash = "#/bagrut", role = "teacher", owner = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, serviceWorkers: "block", locale: "ar", isMobile: width < 600, hasTouch: width < 600 });
  if (owner) await ctx.addInitScript(tk => sessionStorage.setItem("tadrisOwnerToken", tk), ownerToken);
  else await ctx.addInitScript(([tk, who]) => {
    if (sessionStorage.getItem("examBankBuilderToken")) return;   // a reload keeps the tab's session, as a browser does
    sessionStorage.setItem("examBankBuilderToken", tk); sessionStorage.setItem("examBankSessionRole", who); sessionStorage.setItem("examBankSessionDisplayName", "تجريبي");
  }, [t, role]);
  const page = await ctx.newPage();
  page.on("pageerror", e => check("page error", false, e.message));
  await page.goto(origin + "/" + hash);
  await page.waitForLoadState("networkidle").catch(() => {});
  return { ctx, page };
}
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const selectedTab = page => page.evaluate(() => ([...document.querySelectorAll('[role="tab"]')].find(t => t.getAttribute("aria-selected") === "true")?.textContent || "").trim());
const mainText = page => page.evaluate(() => document.querySelector("main")?.innerText || document.body.innerText);
// Against the width that was ASKED for: a phone's page that is too wide widens its own `innerWidth` with it (BGR56), and the comparison
// with that never failed.
const overflow = page => page.evaluate(width => document.documentElement.scrollWidth - width, page.viewportSize().width);
const ask = (page, t, method, url, body) => page.evaluate(async ([tk, m, u, b]) => {
  const r = await fetch(u, { method: m, headers: { "content-type": "application/json", authorization: "Bearer " + tk, "x-builder-token": tk }, body: b ? JSON.stringify(b) : undefined });
  let json = null; try { json = await r.json(); } catch { /* not JSON */ }
  return { status: r.status, code: json && json.code };
}, [t, method, url, body]);
async function axe(page, where) {
  await page.evaluate(axeSource + "\n;0");   // evaluated, not an inline <script>: the production CSP stays in force
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(" ")) }));
  });
  const blocking = result.filter(v => v.impact === "serious" || v.impact === "critical");
  check(where + " axe", blocking.length === 0, blocking.length ? blocking.map(v => v.id + " ×" + v.nodes + " (" + v.targets.join(", ") + ")").join("; ") : "no serious / critical violation" + (result.length ? " (" + result.map(v => v.id + ":" + v.impact).join(", ") + ")" : ""));
}
const savedHistory = async studentId => {
  const r = await asTeacher(CARMEL, "GET", "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer&studentId=" + studentId);
  return (((r.json && r.json.record && r.json.record.grades) || {})["history.ext1"] || []).filter(a => !a.deleted).map(a => a.exam);
};

// ── 1–5: the homeroom teacher ───────────────────────────────────────────────────────────────────────────────────────────────
console.log("1 ALIA opens «بجروتي+» from a link: her class only; the URL follows; 1440 and 390 px");
for (const width of [1440, 390]) {
  await attempt("1 at " + width, async () => {
    const { ctx, page } = await open(token[ALIA], { width, height: width < 600 ? 844 : 900 });
    await tab(page, "جدول الصف").waitFor({ timeout: 20000 });
    await page.getByText(S101).first().waitFor({ timeout: 15000 });
    const text = await mainText(page);
    check("1 class at " + width, text.includes(S101) && text.includes(S102) && !text.includes(S201), "her two students; never the other class's");
    await page.waitForFunction(c => location.hash.startsWith("#/bagrut/" + c + "/class/cA"), cohortId, { timeout: 5000 }).catch(() => {});
    check("1 URL at " + width, (await page.evaluate(() => location.hash)).startsWith("#/bagrut/" + cohortId + "/class/cA"), "rewritten to her class: " + (await page.evaluate(() => location.hash)));
    const o = await overflow(page);
    check("1 overflow at " + width, o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
    await axe(page, "1 at " + width);
    await page.screenshot({ path: path.join(out, "1-class-" + width + ".png"), fullPage: true });
    await ctx.close();
  });
}

console.log("2 a typed grade: the browser asks before closing; saved, it no longer asks");
await attempt("2", async () => {
  const { ctx, page } = await open(token[ALIA]);
  await page.getByLabel("العرض").selectOption("history", { timeout: 20000 });
  const asked = [];
  page.on("dialog", d => { asked.push(d.type()); d.dismiss().catch(() => {}); });
  await page.getByLabel(cellLabel(S101), { exact: true }).fill("88");
  const gone = page.waitForEvent("close", { timeout: 1500 }).then(() => true, () => false);
  await page.close({ runBeforeUnload: true });
  const closedWithoutAsking = await gone;
  check("2 unsaved", asked.includes("beforeunload") && !closedWithoutAsking, closedWithoutAsking ? "the tab CLOSED without asking: the typed grade is lost" : "closing the tab asked first (" + (asked.join(",") || "no dialog") + "); the tab stayed");
  if (closedWithoutAsking) { await ctx.close(); return; }
  await page.getByRole("button", { name: "حفظ العلامات (1)" }).click();
  await page.getByText("حُفظت علامات 1 طالب.").waitFor({ timeout: 15000 });
  check("2 saved on the server", JSON.stringify(await savedHistory("s101")) === "[88]", "the server holds 88 for " + S101);
  await page.waitForFunction(() => !document.querySelector("button") || ![...document.querySelectorAll("button")].some(b => /^حفظ العلامات/.test(b.textContent || "")), null, { timeout: 10000 }).catch(() => {});
  // After a dismissed «leave?» question Chromium does not close a page by script again, so the check after saving is a reload:
  // still guarded, the browser asks again and the reload is held; no longer guarded, the page reloads without a question.
  const before = asked.length;
  await page.evaluate(() => { window.__bgr28 = 1; });
  const reloaded = await page.reload({ timeout: 10000 }).then(() => true, () => false);
  const fresh = reloaded && (await page.evaluate(() => window.__bgr28 === undefined));
  check("2 after saving", asked.length === before && fresh, "the tab reloads without asking (" + (asked.slice(before).join(",") || "no dialog") + ")");
  await ctx.close();
});

console.log("3 a link to «آخر التغييرات» survives a reload and lists the change");
await attempt("3", async () => {
  const { ctx, page } = await open(token[ALIA], { hash: "#/bagrut/" + cohortId + "/class/cA/changes" });
  await page.reload(); await page.waitForLoadState("networkidle").catch(() => {});
  await tab(page, "آخر التغييرات").waitFor({ timeout: 20000 });
  check("3 tab after reload", (await selectedTab(page)) === "آخر التغييرات", "the selected tab is «" + (await selectedTab(page)) + "»");
  const feed = page.getByRole("region", { name: "آخر التغييرات" });
  await feed.getByText(S101).first().waitFor({ timeout: 15000 }).catch(() => {});
  check("3 the change", (await feed.innerText().catch(() => "")).includes(S101), "the feed lists the saved change of " + S101);
  await page.screenshot({ path: path.join(out, "3-changes.png"), fullPage: true });
  await ctx.close();
});

console.log("4 a student's card is a history entry: Back closes it and stays in the module");
await attempt("4", async () => {
  const { ctx, page } = await open(token[ALIA], { hash: "#/bagrut/" + cohortId + "/class/cA/table" });
  await page.getByRole("button", { name: S101, exact: true }).first().click({ timeout: 20000 });
  await page.waitForFunction(() => /\/student\/s101$/.test(location.hash), null, { timeout: 10000 }).catch(() => {});
  check("4 card in the URL", /\/student\/s101$/.test(await page.evaluate(() => location.hash)), await page.evaluate(() => location.hash));
  await page.screenshot({ path: path.join(out, "4-card.png"), fullPage: true });
  await page.goBack(); await page.waitForTimeout(600);
  const hash = await page.evaluate(() => location.hash);
  check("4 Back", hash === "#/bagrut/" + cohortId + "/class/cA/table" && (await tab(page, "جدول الصف").isVisible()), "Back closed the card and stayed on the table (" + hash + ")");
  await ctx.close();
});

console.log("5 a link to a student outside her class: the server refuses; nothing of that student is shown");
await attempt("5", async () => {
  const { ctx, page } = await open(token[ALIA], { hash: "#/bagrut/" + cohortId + "/class/cA/table/student/s201" });
  await page.getByRole("alert").first().waitFor({ timeout: 20000 });
  check("5 page", !(await mainText(page)).includes(S201), "an alert, and the page never shows «" + S201 + "»");
  const refused = apiLog.filter(e => e.path.startsWith("/api/bagrut-records") && e.path.includes("studentId=s201") && e.status === 404).length;
  check("5 the page's request", refused > 0, "the card was asked and refused (404) " + refused + "×");
  for (const [what, u] of [["the other class", "/api/bagrut-records?cohortId=" + cohortId + "&scope=class&classId=cB"], ["the layer", "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer"]]) {
    const r = await ask(page, token[ALIA], "GET", u);
    check("5 server: " + what, r.status === 404 || r.status === 403, "→ " + r.status + " " + (r.code || ""));
  }
  await page.screenshot({ path: path.join(out, "5-refused.png"), fullPage: true });
  await ctx.close();
});

// ── 6: the coordinator, in a new session ────────────────────────────────────────────────────────────────────────────────────
console.log("6 CARMEL in a new session: the layer opens only after the code typed in the page");
await attempt("6", async () => {
  while (Math.floor(Date.now() / 30e3) === enrolStep) await new Promise(r => setTimeout(r, 1000));   // a code is used once
  const fresh = signIn(CARMEL);
  const { ctx, page } = await open(fresh, { hash: "#/bagrut/" + cohortId + "/layer/dashboard" });
  await page.getByRole("heading", { name: "التحقق بخطوتين" }).waitFor({ timeout: 20000 });
  check("6 gate", !(await tab(page, "لوحة الطبقة").isVisible().catch(() => false)), "the layer is not shown before the code");
  const before = await ask(page, fresh, "GET", "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer");
  check("6 server before the code", before.status !== 200, "→ " + before.status + " " + (before.code || ""));
  await page.getByLabel("الرمز من تطبيق المصادقة (6 أرقام)").fill(totpAt(secret, Date.now()));
  await page.getByRole("button", { name: "تأكيد" }).click();
  await tab(page, "لوحة الطبقة").waitFor({ timeout: 20000 });
  check("6 after the code", (await selectedTab(page)) === "لوحة الطبقة", "the link's tab «لوحة الطبقة» is open");
  await page.getByText(S201).first().waitFor({ timeout: 15000 }).catch(() => {});
  const text = await mainText(page);
  check("6 the layer", text.includes(S101) && text.includes(S201), "both classes' students are on the layer");
  const o = await overflow(page);
  check("6 overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
  await axe(page, "6 layer dashboard");
  await page.screenshot({ path: path.join(out, "6-layer.png"), fullPage: true });
  await ctx.close();
});

// ── 7: the coordinator builds the layer (BGR44) ─────────────────────────────────────────────────────────────────────────────
console.log("7 CARMEL builds the layer once the owner opened it");
await attempt("7 off", async () => {
  const { ctx, page } = await open(token[CARMEL], { hash: "#/bagrut/" + cohortId + "/layer/dashboard" });
  await tab(page, "لوحة الطبقة").waitFor({ timeout: 20000 });
  await tab(page, "بناء الطبقة").click();   // BGR61: the tab says who opens the building; nothing of it is there
  check("7 off", await page.getByText("أن يشغّل البناء لهذه الطبقة", { exact: false }).isVisible() && !(await page.getByRole("form", { name: "معلم جديد" }).isVisible().catch(() => false)), "«بناء الطبقة» explains itself before the owner's switch");
  await ctx.close();
});
must("coordinator-build", await asOwner("coordinator-build", { cohortId, on: true }));
for (const [width, theme] of [[1440, "light"], [390, "dark"], [390, "light"]]) {
  const where = "7 at " + width + " " + theme, first = width === 1440;
  await attempt(where, async () => {
    const { ctx, page } = await open(token[CARMEL], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/layer/dashboard" });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    await tab(page, "بناء الطبقة").click({ timeout: 20000 });
    await page.getByRole("form", { name: "صف جديد" }).waitFor({ timeout: 15000 });
    if (first) {
      await page.getByLabel("اسم المعلم").fill("معلّم تجريبي جديد");
      await page.getByLabel("اسم المستخدم (بالإنجليزية)").fill("bgr44.new");
      await page.getByRole("form", { name: "معلم جديد" }).getByRole("button").click();
      await page.getByRole("group", { name: "رابط الدعوة" }).waitFor({ timeout: 15000 });
      await page.getByRole("form", { name: "صف جديد" }).getByLabel("اسم الصف").fill("يب 03 تجريبي");
      await page.getByRole("form", { name: "صف جديد" }).getByRole("button").click();
      await page.getByRole("region", { name: "إدارة يب 03 تجريبي" }).waitFor({ timeout: 15000 });
      check("7 created", mem.getJson("platform/bagrut/cohorts/" + cohortId + ".json").homerooms.length === 3, "a new teacher and his class are in the layer");
    } else {   // BGR45: the student's move and the layer's file beside the rest, measured with everything open
      await page.getByRole("button", { name: "إدارة الصف يب 01 تجريبي" }).click();
      await page.getByRole("button", { name: "نقل " + S101 }).click({ timeout: 15000 });
      await page.getByRole("form", { name: "نقل " + S101 }).waitFor({ timeout: 15000 });
    }
    check(where + " complete", await page.getByRole("heading", { name: "ما ينقص الطبقة" }).isVisible() && await page.getByLabel("ملف الطبقة").isVisible() && await page.getByRole("form", { name: "طلب ضمّ صف قائم" }).isVisible(), "what the layer lacks, its file and the request for a class are there");
    await page.getByRole("form", { name: "إضافة طالب" }).waitFor({ timeout: 15000 });
    const o = await overflow(page);
    check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
    await axe(page, where);
    await page.screenshot({ path: path.join(out, "7-build-" + width + "-" + theme + ".png"), fullPage: true });
    await ctx.close();
  });
}

// ── 8: the grade table used like a sheet (BGR48) ───────────────────────────────────────────────────────────────────────────────────
console.log("8 ALIA pastes a block of the clipboard, undoes it, moves with the arrows");
for (const [width, theme] of [[1440, "light"], [390, "dark"]]) {
  const where = "8 at " + width + " " + theme;
  await attempt(where, async () => {
    const { ctx, page } = await open(token[ALIA], { width, height: width < 600 ? 844 : 700, hash: "#/bagrut/" + cohortId + "/class/cA/table" });
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    await page.waitForTimeout(500);   // the colours of the theme settle
    const cell = (s, n) => page.locator('input[data-cell="' + s + "|history.ext" + n + '|exam"]').first();
    await cell("s101", 2).waitFor({ timeout: 20000 });
    await page.evaluate(() => navigator.clipboard.writeText("71\r\n61\r\n"));
    await cell("s101", 2).focus();
    await page.keyboard.press("Control+V");
    const values = async () => [await cell("s101", 2).inputValue(), await cell("s102", 2).inputValue()].join();
    check(where + " paste", (await values()) === "71,61" && await page.getByRole("region", { name: "نتيجة اللصق" }).isVisible(), "a copied column fills two students: " + (await values()));
    const o = await overflow(page);
    check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
    await axe(page, where);
    await page.screenshot({ path: path.join(out, "8-paste-" + width + "-" + theme + ".png"), fullPage: true });
    await page.keyboard.press("Control+Z");
    check(where + " undo", (await values()) === ",", "Ctrl+Z takes the paste out");
    await page.keyboard.press("Control+Y");
    check(where + " redo", (await values()) === "71,61", "Ctrl+Y brings it back");
    await cell("s101", 2).focus(); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowRight");
    const at = await page.evaluate(() => {
      const el = document.activeElement, r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { cell: el.dataset.cell, seen: top === el };
    });
    check(where + " arrows", at.cell === "s102|history.ext1|exam" && at.seen, "down, then right: " + at.cell + (at.seen ? ", in view" : ", COVERED"));
    await ctx.close();
  });
}

// ── 9: the dashboard's numbers (BGR47) ──────────────────────────────────────────────────────────────────────────────────────────────
console.log("9 CARMEL presses a reason and a count of the dashboard");
for (const [width, theme] of [[1440, "light"], [390, "dark"]]) {
  const where = "9 at " + width + " " + theme;
  await attempt(where, async () => {
    const { ctx, page } = await open(token[CARMEL], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/layer/dashboard" });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const holds = page.getByRole("region", { name: "ما يعيق الاستحقاق" });
    await holds.waitFor({ timeout: 20000 });
    await page.waitForTimeout(500);   // the colours of the theme settle
    const o = await overflow(page);
    check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
    const first = holds.getByRole("listitem").first(), said = Number(await first.locator("strong").innerText());
    await first.getByRole("button").first().click();
    await page.waitForTimeout(400);
    const tiles = page.locator(".eb-bg-status-section .eb-bg-tile"), shown = await tiles.count();
    const box = await page.getByRole("button", { name: "عرض كل الطلاب" }).evaluate(el => { const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top === el; });
    check(where + " reason", said > 0 && shown === said && box, "a reason of " + said + " shows " + shown + " students" + (box ? ", in view" : ", NOT in view"));
    await axe(page, where);
    await page.screenshot({ path: path.join(out, "9-dashboard-" + width + "-" + theme + ".png"), fullPage: true });
    await ctx.close();
  });
}

// ── 10: the early warning (BGR49) ───────────────────────────────────────────────────────────────────────────────────────────────────
console.log("10 CARMEL opens the early warning: a low magen with its exam in five days, an absence, and the rest as missing data");
{
  const roster = must("roster", await asTeacher(CARMEL, "GET", "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer"));
  const view = must("rules", await asTeacher(CARMEL, "GET", "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer"));
  const all = view.active.rules, bare = roster.homerooms.flatMap(h => h.students).filter(s => Object.keys(s.record.grades).length === 0).slice(0, 2);
  const rule = q => all.questionnaires.find(x => x.key === q), own = all.subjects.find(s => s.components.some(c => c.questionnaire && rule(c.questionnaire).magen)), key = own.components.find(c => c.questionnaire && rule(c.questionnaire).magen).questionnaire;
  must("warned grades", await asTeacher(CARMEL, "POST", "/api/bagrut-records/save", { cohortId, scope: "layer", students: bare.map((s, i) => ({ studentId: s.userId, expectedRev: s.record.rev, ops: [
    { kind: "plan.set", trackId: null, subjects: [own.subjectId], schoolItemsDone: [] },
    { kind: "grade.set", questionnaire: key, status: i ? "absent" : "not_taken", exam: null, magen: i ? null : 40, sessionId: null }] })) }));
  const date = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  must("exam day", await asTeacher(CARMEL, "POST", "/api/bagrut-rules/sessions-save", { cohortId, expectedRev: view.settings.rev, sessions: [...view.settings.sessions, { sessionId: "bgr49", label: "موعد تجريبي", exams: [{ questionnaire: key, date }] }] }));
  for (const [width, theme] of [[1440, "light"], [390, "dark"]]) {
    const where = "10 at " + width + " " + theme;
    await attempt(where, async () => {
      const { ctx, page } = await open(token[CARMEL], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/layer/warnings" });
      await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      const list = page.getByRole("list", { name: "الطلاب الذين عليهم إنذار" });
      await list.waitFor({ timeout: 20000 });
      await page.waitForTimeout(500);   // the colours of the theme settle
      check(where + " tab", (await selectedTab(page)) === "الإنذار المبكر", "opened by its address");
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      const text = await list.innerText();
      check(where + " reasons", text.includes("المجين 40") && text.includes("سُجّل غائبًا") && /عاجل: الامتحان بعد [456] أيام/.test(text), "the magen, the absence and the exam ahead are said in words");
      const chip = page.getByRole("list", { name: "الطلاب بحسب سبب الإنذار" }).getByRole("button", { name: /مجين تحت النجاح/ }), said = Number(await chip.locator("strong").innerText());
      await chip.click();
      const shown = await page.locator(".eb-bg-warned").count();
      check(where + " rule", said > 0 && shown === said, "a rule of " + said + " shows " + shown + " students");
      await page.locator(".eb-bg-fold summary").first().click();
      await axe(page, where);
      await page.screenshot({ path: path.join(out, "10-warnings-" + width + "-" + theme + ".png"), fullPage: true });
      await ctx.close();
    });
  }
}

// ── 11: the student's own card (BGR50) ──────────────────────────────────────────────────────────────────────────────────────────────
console.log("11 a student opens «بجروتي+»: the days left, the calendar file, «ماذا لو؟»");
{
  const { createStudentToken } = lib("lib/student-auth.js");
  const roster = must("roster", await asTeacher(CARMEL, "GET", "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer"));
  const view = must("rules", await asTeacher(CARMEL, "GET", "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer"));
  const s101 = roster.homerooms.flatMap(h => h.students).find(s => s.userId === "s101");
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  must("sittings", await asTeacher(CARMEL, "POST", "/api/bagrut-rules/sessions-save", { cohortId, expectedRev: view.settings.rev, sessions: [...view.settings.sessions,
    { sessionId: "bgr50a", label: "موعد أول", exams: [{ questionnaire: "ict.ext", date: day(-300) }] }, { sessionId: "bgr50b", label: "موعد ثانٍ", exams: [{ questionnaire: "ict.ext", date: day(-100) }] },
    { sessionId: "bgr50c", label: "موعد قادم", exams: [{ questionnaire: "ict.alt", date: day(5) }] }] }));
  let rev = s101.record.rev;
  for (const ops of [
    [{ kind: "plan.set", trackId: null, subjects: ["ict", "history"], schoolItemsDone: [] }, { kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 60, magen: null, sessionId: "bgr50a" }],
    [{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 74, magen: null, sessionId: "bgr50b" }]
  ]) { const saved = must("student's grades", await asTeacher(CARMEL, "POST", "/api/bagrut-records/save", { cohortId, scope: "layer", students: [{ studentId: "s101", expectedRev: rev, ops }] })); check("11 set up", saved.results[0].ok === true, "the student's grades are entered"); rev = saved.results[0].rev ?? rev + 1; }
  const u = mem.getJson("platform/users/s101.json"), studentTok = createStudentToken({ userId: "s101", authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId });
  const recordPath = "platform/bagrut/data/" + cohortId + "/students/s101.json";
  for (const [width, theme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
    const where = "11 at " + width + " " + theme;
    await attempt(where, async () => {
      const { ctx, page } = await open(studentTok, { width, height: width < 600 ? 844 : 900, hash: "#/s/bagrut", role: "student" });
      await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      const glance = page.getByRole("region", { name: "نظرة سريعة" });
      await glance.waitFor({ timeout: 20000 });
      await page.waitForTimeout(500);   // the colours of the theme settle
      check(where + " countdown", /بعد [456] أيام/.test(await glance.innerText()), "the coming exam is said in days");
      check(where + " development", /60، ثم 74/.test(await page.getByRole("list", { name: "امتحانات أعدتها" }).innerText()), "the retake is shown in order");
      const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "أضف المواعيد إلى تقويمي" }).click()]);
      const ics = fs.readFileSync(await file.path(), "utf8");
      check(where + " calendar", file.suggestedFilename() === "bagrut-exams.ics" && ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.includes("BEGIN:VEVENT"), file.suggestedFilename() + " holds the exam");
      const before = JSON.stringify(mem.getJson(recordPath));
      await page.getByRole("navigation", { name: "أقسام البطاقة" }).getByRole("link", { name: "ماذا لو؟" }).click();
      const form = page.getByRole("form", { name: "افتراض علامة" });
      await page.waitForTimeout(700);
      const seen = await page.locator("#eb-sbg-whatif h2").evaluate(el => { const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top === el; });
      check(where + " jump", seen, seen ? "the section's title is in view" : "the section's title is COVERED");
      await form.getByLabel("الاستمارة").selectOption("ict.alt");
      await form.getByLabel("علامة الامتحان المفترضة").fill("90");
      await form.getByRole("button", { name: "احسب" }).click();
      const result = page.getByRole("status", { name: "نتيجة الافتراض" });
      await result.getByText("نتيجة افتراضية غير رسمية").waitFor({ timeout: 10000 });
      check(where + " what if", (await result.innerText()).includes("مع افتراضك 79") && JSON.stringify(mem.getJson(recordPath)) === before, "the server's answer, the record as it was");
      check(where + " address", (await page.evaluate(() => location.hash)) === "#/s/bagrut", "a jump inside the card keeps the view's address");
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      const wrap = await page.locator(".eb-sbg-table-wrap").evaluate(el => el.scrollWidth - el.clientWidth);
      check(where + " summary", wrap <= 0, wrap > 0 ? "the summary scrolls sideways " + wrap + " px" : "the summary fits its width");
      await axe(page, where);
      await page.screenshot({ path: path.join(out, "11-student-" + width + "-" + theme + ".png"), fullPage: true });
      await ctx.close();
    });
  }
}

// ── 12: tasks and the number on the button (BGR52) ───────────────────────────────
console.log("12 a task given to the homeroom teacher, and the number on her button");
{
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  const views = [[1440, "light"], [390, "light"], [390, "dark"]];
  let rev = must("card", await asTeacher(CARMEL, "GET", "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer&studentId=s101")).record.rev;
  for (const _ of views) {
    const saved = must("task", await asTeacher(CARMEL, "POST", "/api/bagrut-records/save", { cohortId, scope: "layer", students: [{ studentId: "s101", expectedRev: rev, ops: [{ kind: "intervention.add", type: "meeting", date: today, followUp: today, assignee: ALIA, priority: "high" }] }] }));
    if (!saved.results[0].ok) check("12 set up", false, JSON.stringify(saved.results[0]));
    rev = saved.results[0].rev;
  }
  const due = async () => must("numbers", await asTeacher(ALIA, "GET", "/api/bagrut-tasks")).due;
  for (const [width, theme] of views) {
    const where = "12 at " + width + " " + theme;
    await attempt(where, async () => {
      const { ctx, page } = await open(token[ALIA], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/class/cA/tasks" });
      await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      const before = await due(), list = page.getByRole("list", { name: "المهام المفتوحة" });
      await list.getByRole("button", { name: new RegExp("^" + before + "\\s*مهامي$") }).waitFor({ timeout: 20000 });
      await page.waitForTimeout(500);   // the colours of the theme settle
      const badge = page.locator("button.eb-nav-link").filter({ hasText: "بجروتي+" }).locator(".eb-nav-badge").first(), shown = async () => ((await badge.count()) ? Number.parseInt(await badge.textContent(), 10) : 0);
      const first = await shown();
      if (width < 600) { const more = page.locator(".eb-bottom-badge"); check(where + " phone badge", (await more.isVisible()) && Number.parseInt(await more.textContent(), 10) === first, "the same number is in sight on «المزيد»"); }
      check(where + " badge", first >= before && before > 0, "the button says " + first + " (tasks " + before + ")");
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      await axe(page, where);
      await page.getByRole("button", { name: /^أُنجز: / }).first().click();
      await axe(page, where + " outcome");
      await page.screenshot({ path: path.join(out, "12-tasks-" + width + "-" + theme + ".png"), fullPage: true });
      await page.getByRole("button", { name: "تحسّن" }).click();
      await page.getByText("أُنجزت المهمة: تحسّن.").waitFor({ timeout: 10000 });
      await page.waitForTimeout(800);
      check(where + " done", (await due()) === before - 1 && (await shown()) === first - 1, "one task less on the server and on the button");
      await ctx.close();
    });
  }
}

// ── 13: a student asks for a grade to be checked, the homeroom teacher answers (BGR57) ──────────
console.log("13 a grade review request, from the student's card to the teacher's answer and back");
{
  const { createStudentToken } = lib("lib/student-auth.js");
  const u = mem.getJson("platform/users/s101.json"), studentTok = createStudentToken({ userId: "s101", authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId });
  const recordPath = "platform/bagrut/data/" + cohortId + "/students/s101.json";
  const views = [[1440, "light", "ict.ext"], [390, "light", "ict.alt"], [390, "dark", "history.ext1"]];
  for (const [width, theme, paper] of views) {
    const where = "13 at " + width + " " + theme, size = { width, height: width < 600 ? 844 : 900 };
    await attempt(where, async () => {
      const before = JSON.stringify(mem.getJson(recordPath));
      const s = await open(studentTok, { ...size, hash: "#/s/bagrut", role: "student" });
      await s.page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      const beside = s.page.getByRole("button", { name: /^اطلب مراجعة العلامة: / }).first();
      await beside.waitFor({ timeout: 20000 });
      await s.page.waitForTimeout(500);   // the colours of the theme settle
      await beside.click();
      const form = s.page.getByRole("form", { name: "طلب مراجعة علامة" });
      await form.waitFor({ timeout: 10000 });
      await s.page.waitForTimeout(700);
      const seen = await s.page.locator("#eb-sbg-reviews h2").evaluate(el => { const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top === el; });
      check(where + " jump", seen, seen ? "the section's title is in view" : "the section's title is COVERED");
      await form.getByLabel("الاستمارة").selectOption(paper);
      await form.getByLabel("السبب").selectOption("missing");
      await form.getByLabel(/العلامة التي تظنّها/).fill("88");
      await axe(s.page, where + " form");
      await form.getByRole("button", { name: "أرسل الطلب" }).click();
      await s.page.getByText("أُرسل طلبك إلى المدرسة.").waitFor({ timeout: 10000 });
      check(where + " asked", JSON.stringify(mem.getJson(recordPath)) === before, "the request is sent, the grades' record as it was");
      const so = await overflow(s.page);
      check(where + " student overflow", so <= 0, so > 0 ? "horizontal overflow " + so + " px" : "no horizontal overflow");
      await axe(s.page, where + " student");
      await s.page.screenshot({ path: path.join(out, "13-student-" + width + "-" + theme + ".png"), fullPage: true });
      await s.ctx.close();

      const t = await open(token[ALIA], { ...size, hash: "#/bagrut/" + cohortId + "/class/cA/tasks" });
      await t.page.evaluate(x => document.documentElement.setAttribute("data-theme", x), theme);
      const list = t.page.getByRole("list", { name: "طلبات المراجعة المفتوحة" });
      await list.waitFor({ timeout: 20000 });
      await t.page.waitForTimeout(500);
      check(where + " staff", (await list.innerText()).includes("يظنّها الطالب 88") && await list.getByRole("button", { name: "صُحّحت العلامة" }).isDisabled(), "the teacher reads the request; «corrected» waits for the correction");
      const to = await overflow(t.page);
      check(where + " staff overflow", to <= 0, to > 0 ? "horizontal overflow " + to + " px" : "no horizontal overflow");
      await axe(t.page, where + " staff");
      await t.page.screenshot({ path: path.join(out, "13-staff-" + width + "-" + theme + ".png"), fullPage: true });
      await list.getByRole("button", { name: "العلامة صحيحة كما هي" }).click();
      await t.page.getByText(/^لا طلب مفتوح/).waitFor({ timeout: 10000 });
      await t.ctx.close();
      const back = await call("GET", "/api/student-bagrut-review", undefined, { "x-student-token": studentTok, authorization: "Bearer " + studentTok });
      check(where + " answer", back.json.reviews[0].answer === "confirmed" && !JSON.stringify(back.json).includes("معلّمة"), "the student reads the answer, without a name");
    });
  }
}

console.log("14 the simulator on a student's card: two scenarios, another plan, the shortest route");
for (const [width, theme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
  const where = "14 at " + width + " " + theme;
  await attempt(where, async () => {
    const recordPath = "platform/bagrut/data/" + cohortId + "/students/s101.json", before = JSON.stringify(mem.getJson(recordPath));
    const { ctx, page } = await open(token[ALIA], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/class/cA/table/student/s101" });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const fold = page.locator("details.eb-bg-whatif");
    await fold.locator(":scope > summary").click({ timeout: 20000 });
    const form = fold.getByRole("form", { name: "افتراض علامة" });
    await form.getByLabel("الاستمارة").selectOption("history.ext2");
    await form.getByLabel("علامة افتراضية", { exact: true }).fill("75");
    await form.getByRole("button", { name: "أضف الافتراض" }).click();
    await fold.getByRole("button", { name: "سيناريو جديد للمقارنة" }).click();
    await fold.locator("details.eb-bg-trial > summary").click();
    const plan = fold.getByRole("group", { name: "خطة السيناريو" });
    const level = plan.getByLabel(/מתמטיקה/), track = plan.getByLabel("المسار");
    await track.selectOption({ index: 1 });
    await level.selectOption("math3");
    await fold.getByRole("button", { name: "أقصر طريق إلى الشهادة" }).click();
    const route = fold.getByRole("region", { name: "أقصر طريق إلى الشهادة" });
    await route.waitFor({ timeout: 10000 });
    check(where + " route", (await route.innerText()).includes("على الأقل"), "the route names its exams and the lowest grade in each");
    const table = fold.getByRole("region", { name: "مقارنة السيناريوهات" });
    check(where + " compare", (await table.locator("thead").innerText()).includes("سيناريو ب"), "the two scenarios stand beside what is on record");
    await page.waitForTimeout(500);   // the colours of the theme settle
    const o = await overflow(page);
    check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
    await axe(page, where);
    await fold.screenshot({ path: path.join(out, "14-simulator-" + width + "-" + theme + ".png") });
    check(where + " nothing stored", JSON.stringify(mem.getJson(recordPath)) === before, "the student's record is as it was");
    await ctx.close();
  });
}

console.log("15 the principal's page: shares, reasons and exams without a name; the coordinator's sheets");
{
  const DANA = "t_00000000000b28d1";
  await attempt("15 set-up", async () => {
    mem.setJson(teacherAccountName(DANA), { schemaVersion: 1, accountId: DANA, role: "teacher", username: "bgr28.d1", displayName: "مدير تجريبي", status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
    token[DANA] = signIn(DANA);
    for (const [classId, ownerId, first, count] of [["cA", ALIA, 103, 6], ["cB", BASIL, 202, 7]]) {
      const name = "platform/classes/" + classId + ".json", room = mem.getJson(name);
      for (let i = 0; i < count; i++) { const id = "s" + (first + i); student(id, classId, ownerId, "طالب تجريبي " + (first + i)); room.studentIds.push(id); }
      mem.setJson(name, room);
    }
    const added = must("principal", await asOwner("add-principal", { cohortId, accountId: DANA }));
    const own = base32Decode(must("enrol-start", await asTeacher(DANA, "POST", "/api/bagrut-mfa/enrol-start", { enrolmentCode: added.enrolmentCode })).secret);
    must("enrol-confirm", await asTeacher(DANA, "POST", "/api/bagrut-mfa/enrol-confirm", { code: totpAt(own, Date.now()) }));
  });
  for (const [width, theme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
    const where = "15 principal at " + width + " " + theme;
    await attempt(where, async () => {
      const { ctx, page } = await open(token[DANA], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/summary" });
      await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      await page.getByRole("heading", { name: "ما يؤخّر الاستحقاق" }).waitFor({ timeout: 20000 });
      check(where + " shares", await page.locator(".eb-bg-shares li").count() === 2, "each class has its share");
      const text = await page.locator(".eb-bg-summary").innerText();
      check(where + " no name", !text.includes("طالب تجريبي"), "no student is named");
      await page.waitForTimeout(500);   // the colours of the theme settle
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      await axe(page, where);
      await page.locator(".eb-bg-summary").screenshot({ path: path.join(out, "15-principal-" + width + "-" + theme + ".png") });
      await ctx.close();
    });
  }
  for (const width of [1440, 390]) {
    const where = "15 the coordinator's reports at " + width;
    await attempt(where, async () => {
      const { ctx, page } = await open(token[CARMEL], { width, height: width < 600 ? 844 : 900, hash: "#/bagrut/" + cohortId + "/layer/reports" });
      await page.getByRole("button", { name: "طباعة ورقة جلسة الصف" }).waitFor({ timeout: 20000 });
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      await axe(page, where);
      await page.screenshot({ path: path.join(out, "15-reports-" + width + ".png") });
      await ctx.close();
    });
  }
  check("15 the week's snapshot", mem.names("platform/bagrut/data/" + cohortId + "/snapshots/").length === 1, "kept once, when the reports were opened");
}

console.log("17 a learning material: suggested on the student's card, sent by the homeroom teacher, opened by the student");
{
  const { createStudentToken } = lib("lib/student-auth.js");
  await attempt("17 set-up", async () => {
    const room = mem.getJson("platform/classes/cA.json");
    mem.setJson("platform/classes/cA.json", { ...room, learningMaterials: [{ courseId: "791381", visibleModuleIds: ["791381-m01", "791381-m02"] }] });
    must("plan", await asTeacher(ALIA, "POST", "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s104", expectedRev: 0, ops: [{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }] }] }));
  });
  const u = mem.getJson("platform/users/s104.json"), studentTok = createStudentToken({ userId: "s104", authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId });
  for (const [width, theme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
    const where = "17 at " + width + " " + theme, size = { width, height: width < 600 ? 844 : 900 }, note = "ابدأ بهذا الفصل " + width + theme;
    await attempt(where, async () => {
      const room = JSON.stringify(mem.getJson("platform/classes/cA.json"));
      const t = await open(token[ALIA], { ...size, hash: "#/bagrut/" + cohortId + "/class/cA/table/student/s104" });
      await t.page.evaluate(x => document.documentElement.setAttribute("data-theme", x), theme);
      await t.page.getByRole("heading", { name: "مواد مقترحة للطالب" }).click({ timeout: 20000 });
      const fold = t.page.locator("details", { has: t.page.locator("#eb-bg-card-materials") });
      await fold.getByRole("button", { name: /^أرسل للطالب: شبكات الاتصال/ }).click({ timeout: 10000 });
      const form = fold.getByRole("form", { name: /^إرسال: شبكات الاتصال/ });
      await form.getByRole("checkbox").nth(1).check();
      await form.getByLabel("سطر للطالب (اختياري)").fill(note);
      check(where + " closed", (await fold.innerText()).includes("غير منشورة لصف الطالب") && await form.getByRole("checkbox").nth(2).isDisabled(), "what is not open to the class is shown and cannot be chosen");
      await t.page.waitForTimeout(500);   // the colours of the theme settle
      const to = await overflow(t.page);
      check(where + " staff overflow", to <= 0, to > 0 ? "horizontal overflow " + to + " px" : "no horizontal overflow");
      await axe(t.page, where + " staff");
      await fold.screenshot({ path: path.join(out, "17-staff-" + width + "-" + theme + ".png") });
      await form.getByRole("button", { name: "أرسل الفصول المختارة (1)" }).click();
      await fold.getByText(/^أُرسلت المادة: .*ووصله إشعار/).waitFor({ timeout: 10000 });
      check(where + " class untouched", JSON.stringify(mem.getJson("platform/classes/cA.json")) === room, "nothing was opened for the class");
      await t.ctx.close();

      const s = await open(studentTok, { ...size, hash: "#/s/bagrut", role: "student" });
      await s.page.evaluate(x => document.documentElement.setAttribute("data-theme", x), theme);
      const link = s.page.getByRole("button", { name: /^افتح شبكات الاتصال: / });
      await link.waitFor({ timeout: 20000 });
      await s.page.waitForTimeout(500);
      const box = await s.page.locator("#eb-sbg-exams").innerText();
      check(where + " student", box.includes(note) && !box.includes("معلّمة تجريبية"), "the line stands beside the exam, without the teacher's name");
      const so = await overflow(s.page);
      check(where + " student overflow", so <= 0, so > 0 ? "horizontal overflow " + so + " px" : "no horizontal overflow");
      await axe(s.page, where + " student");
      await s.page.locator("#eb-sbg-exams").screenshot({ path: path.join(out, "17-student-" + width + "-" + theme + ".png") });
      await link.click();
      await s.page.getByRole("heading", { name: /الأعداد والموازين/ }).first().waitFor({ timeout: 20000 });
      check(where + " opened", true, "the link opens the unit in the reader");
      await s.ctx.close();
    });
  }
}

console.log("18 a phone: the tables are cards, nothing leaves the screen; the desktop keeps its tables");
{
  const layer = "#/bagrut/" + cohortId + "/layer/", room = "#/bagrut/" + cohortId + "/class/cA/", toFinals = page => page.getByRole("button", { name: "عرض النهائيات فقط" }).click();
  const VIEWS = [["dashboard", CARMEL, layer + "dashboard"], ["reports", CARMEL, layer + "reports"], ["changes", CARMEL, layer + "changes"], ["rules", CARMEL, layer + "rules"], ["sheet", ALIA, room + "table"],
    ["finals", ALIA, room + "table", toFinals], ["one subject", ALIA, room + "table", page => page.getByLabel("العرض").selectOption("ict")], ["card", ALIA, room + "table/student/s101"]];
  for (const [width, theme] of [[1440, "light"], [390, "light"], [390, "dark"], [320, "light"]]) for (const [name, who, hash, then] of VIEWS) {
    const where = "18 " + name + " at " + width + " " + theme, phone = width < 600;
    await attempt(where, async () => {
      const { ctx, page } = await open(token[who], { width, height: phone ? 844 : 900, hash });
      await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      await page.locator(name === "card" ? "#eb-bg-card-status" : name === "rules" ? "#eb-bg-sessions" : ".eb-bg-table").first().waitFor({ timeout: 20000 });
      if (then) await then(page);
      await page.evaluate(() => document.querySelectorAll("main details:not([open])").forEach(d => { d.open = true; }));
      await page.waitForTimeout(700);   // what a fold reads when it opens, and the colours of the theme
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      const seen = await page.evaluate(isPhone => {
        const shown = e => e.getClientRects().length > 0, bad = [];
        for (const e of document.querySelectorAll(".eb-bg-page :is(select, input, textarea, button)")) { const r = e.getBoundingClientRect(); if (shown(e) && !e.closest(".eb-visually-hidden, .eb-bg-scroll") && (r.left < -1 || r.right > document.documentElement.clientWidth + 1)) bad.push("outside: " + (e.getAttribute("aria-label") || e.textContent).slice(0, 30)); }
        const tables = [...document.querySelectorAll(".eb-bg-table.is-cards")].filter(shown);
        for (const t of tables) {
          if (shown(t.tHead) === isPhone) bad.push(isPhone ? "a head on a phone" : "no head on the desktop");
          if (isPhone && t.parentElement.scrollWidth > t.parentElement.clientWidth + 1) bad.push("scrolls sideways: " + t.parentElement.getAttribute("aria-label"));
          if (isPhone) for (const c of t.querySelectorAll("td[data-label]")) if (shown(c) && !getComputedStyle(c, "::before").content.includes(c.dataset.label.replaceAll('"', '\\"'))) { bad.push("a cell without its name: " + c.dataset.label); break; }
        }
        // a finger's height for every field and for «عرض الكل»
        if (isPhone) for (const e of document.querySelectorAll('.eb-bg-page :is(input:not([type="checkbox"], [type="radio"], [type="file"]), select, .eb-bg-more)')) if (shown(e) && !e.closest(".eb-visually-hidden") && e.getBoundingClientRect().height < 43.5) { bad.push("a low field: " + (e.getAttribute("aria-label") || e.closest("label")?.textContent || e.tagName).slice(0, 30)); break; }
        // the first ten of a long list, by the page's own style sheet
        const list = document.createElement("div"); list.className = "eb-bg-first is-short"; list.innerHTML = "<ul>" + "<li>x</li>".repeat(12) + "</ul><button class='eb-button eb-bg-more'>x</button>";
        document.querySelector(".eb-bg-page").append(list);
        const names = [...list.querySelectorAll("li")].filter(shown).length, more = shown(list.querySelector("button")); list.remove();
        if (names !== (isPhone ? 10 : 12) || more !== isPhone) bad.push("first ten: " + names + " " + more);
        return { bad, tables: tables.length };
      }, phone);
      check(where + (phone ? " cards" : " tables"), seen.bad.length === 0 && (seen.tables > 0 || name === "card"), seen.bad.slice(0, 4).join("; ") || seen.tables + (phone ? " as cards" : " as tables"));
      if (name === "dashboard") {
        const names = page.locator(".eb-bg-first").filter({ has: page.locator("li:nth-child(11)") }).first(), visible = () => names.evaluate(e => [...e.querySelectorAll(":scope > ul > li")].filter(li => li.getClientRects().length > 0).length);
        const total = await names.locator(":scope > ul > li").count(), first = await visible();
        if (phone) await names.getByRole("button", { name: /^عرض الكل/ }).click();
        const after = await visible();
        check(where + " a long list", total > 10 && first === (phone ? 10 : total) && after === total, first + " then " + after + " of " + total);
      }
      if (width !== 320) await axe(page, where);
      if (phone) await page.screenshot({ path: path.join(out, "18-" + name.replace(" ", "-") + "-" + width + "-" + theme + ".png") });
      await ctx.close();
    });
  }
}

console.log("16 enforcement on, the coordinator's account on the homeroom preset: his page and the owner's card say what is missing");
await attempt("16 set-up", async () => {
  const { buildRevision } = lib("lib/access/revisions.js"), { ACCESS_CONTROL_DOC } = lib("lib/access/access-mode.js");
  const { revision } = buildRevision({ accountId: CARMEL, presetId: "bagrut-homeroom-teacher", presetVersion: 4, createdBy: "owner:" + OWNER });
  mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
  mem.setJson(teacherAccountName(CARMEL), { ...mem.getJson(teacherAccountName(CARMEL)), accessRevisionId: revision.revisionId });
  mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
});
for (const [width, theme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
  for (const who of ["coordinator", "owner"]) {
    const where = "16 " + who + " at " + width + " " + theme;
    await attempt(where, async () => {
      const { ctx, page } = await open(who === "owner" ? "" : token[CARMEL], { width, height: width < 600 ? 844 : 900, hash: who === "owner" ? "#/owner/bagrut" : "#/bagrut/" + cohortId + "/layer/build", owner: who === "owner" });
      await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
      const said = page.getByText(who === "owner" ? "تنقص الحساب صلاحيات" : "أن يضيف لحسابك صلاحية", { exact: false }).first();
      await said.waitFor({ timeout: 20000 });
      check(where + " named", (await mainText(page)).includes("«أوزان البجروت ومساراته ومواعيد امتحاناته»"), "the missing permission is named");
      await page.waitForTimeout(500);   // the colours of the theme settle
      const o = await overflow(page);
      check(where + " overflow", o <= 0, o > 0 ? "horizontal overflow " + o + " px" : "no horizontal overflow");
      await axe(page, where);
      await said.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(out, "16-" + who + "-" + width + "-" + theme + ".png") });
      await ctx.close();
    });
  }
}

await browser.close();
server.close();
fs.writeFileSync(path.join(out, "record.json"), JSON.stringify({ ...record, api: apiLog }, null, 2));
console.log(record.failures.length ? "\n" + record.failures.length + " check(s) failed" : "\nevery check passed (" + record.checks.length + ")");
process.exit(record.failures.length ? 1 : 0);

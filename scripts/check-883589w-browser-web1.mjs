#!/usr/bin/env node
// WEB1 (docs/enterprise-web1-select-pilot.md) — unit 3 «الاستعلام SELECT» of «883589W» in a REAL Chromium, as a STUDENT of a class that has
// the book, on the production build next to the REAL API in process (browser-harness/learning-l8-api.cjs). Emulated sizes, not a phone.
//
//   • every page of the unit at 320, 360, 768, 1366 and 683 px (1366 at 200% zoom), light and dark: it opens, every editor mounts, the page
//     does not scroll sideways, no table or code is cut off without a scroll of its own, no page error, axe WCAG 2.1 A/AA;
//   • at 360 (touch) and 1366: the prediction is answered and judged by the server, the silent comma is repaired after a hint,
//     the problem is solved, and the student leaves, comes back to the same page, and finds the page read;
//   • keyboard only: an option of the prediction is reached with Tab, shows its focus, and is chosen with the keyboard.
//
// CHROMIUM_PATH, PLAYWRIGHT_CORE_DIR, AXE_CORE_DIR as in the other checks; DIST and CONTENT_ROOT point at another build and its API (the
// «before» pictures); SHOT_DIR receives pictures; SHOTS_ONLY=1 takes them and runs the layout checks alone. Exit 1 on a failure.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(process.env.CONTENT_ROOT || here);
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const require = createRequire(import.meta.url);
let chromium, axeSource;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || here, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = require("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }
try { axeSource = fs.readFileSync(createRequire(path.join(process.env.AXE_CORE_DIR || here, "package.json")).resolve("axe-core/axe.min.js"), "utf8"); }
catch { console.error("axe-core unavailable (set AXE_CORE_DIR)"); process.exit(2); }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }

require(path.join(root, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(here, "browser-harness/learning-l8-api.cjs"));
const CID = "883589w", UNIT = CID + "-m03";
const LANES = 4;   // sizes measured side by side, each in its own browser context and as its own student (the last page read is kept per student)
const students = Array.from({ length: LANES }, (_, i) => ({ userId: "u" + (i + 1), role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "سارة أحمد", code: "S100" + (i + 1) }));
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {
  ...Object.fromEntries(students.map(s => ["platform/users/" + s.userId + ".json", s])),
  "platform/classes/cA.json": { classId: "cA", name: "الصف الحادي عشر", grade: "11", status: "active", active: true, studentIds: students.map(s => s.userId), learningMaterials: [{ courseId: CID, visibleModuleIds: [UNIT] }] },
} });
const pageIds = JSON.parse(fs.readFileSync(path.join(root, "api/src/data/learning-pages", CID + ".json"), "utf8")).modules[UNIT];
const firstHeading = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, "api/src/data/learning-content", CID, UNIT + ".json"), "utf8")).lessons.flatMap(l => l.pages).map(p => [p.id, p.blocks[0].text]));
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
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

const failures = [];
let passed = 0;
const check = (ok, what) => { if (ok) passed++; else { failures.push(what); console.log("  ✗ " + what); } return ok; };
const shot = async (target, name, opts = {}) => { if (process.env.SHOT_DIR) await target.screenshot({ path: path.join(process.env.SHOT_DIR, name + ".png"), ...opts }); };

async function session(width, { dark = false, touch = false, student = students[0] } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: touch ? 780 : 900 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(([t, dark]) => {
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "student"); sessionStorage.setItem("examBankSessionDisplayName", "سارة أحمد");
    if (dark) localStorage.setItem("examBankTheme", "dark");
  }, [api.studentToken(student), dark]);
  const page = await ctx.newPage();
  page.on("pageerror", e => failures.push("page error: " + e.message));
  return { ctx, page };
}
const ready = page => page.locator(".learning-reader-blocks").first().waitFor({ timeout: 20000 });
async function open(page, pageId, student = students[0]) {
  page.setDefaultTimeout(8000);
  await page.goto(origin + "/#/s/today");
  await page.waitForTimeout(700);   // the reader that was left has written its own last position by now
  await page.evaluate(([k, v]) => { for (const x of Object.keys(localStorage)) if (x.startsWith("examBankReaderPosition:")) localStorage.removeItem(x); localStorage.setItem(k, v); }, ["examBankReaderPosition:v1:" + student.userId, JSON.stringify({ courseId: CID, pageId, at: new Date().toISOString() })]);
  await page.reload();
  await page.getByRole("button", { name: "تابع القراءة" }).first().click({ timeout: 20000 });
  await ready(page);
  const shown = (await page.locator(".learning-reader-blocks").first().innerText()).replace(/\s+/g, " ");
  if (!shown.slice(0, 120).includes(firstHeading[pageId])) throw new Error(pageId + " is not the page that opened: " + shown.slice(0, 60));
  const titles = page.locator(".learning-activity.kind-simulation .learning-activity-title");
  const n = await titles.count();
  for (let i = 0; i < n; i++) { await titles.nth(i).scrollIntoViewIfNeeded(); await page.waitForTimeout(120); }
  if (n) await page.locator(".weblab").nth(n - 1).waitFor({ timeout: 20000 });
  await page.waitForTimeout(250);
  return n;
}

console.log("the pages of the unit, at every width, light and dark");
const sizes = [[320, true], [360, true], [683, false], [768, false], [1366, false]].flatMap(s => [[...s, false], [...s, true]]);
async function layout([width, touch, dark], student) {
  const where0 = width + (dark ? " dark" : " light");
  const { ctx, page } = await session(width, { dark, touch, student });
  for (const pid of pageIds) {
    const where = pid + " @" + where0;
    const n = await open(page, pid, student);
    check(await page.locator(".weblab").count() === n, where + ": every editor mounted");
    check(await page.evaluate(() => document.documentElement.getAttribute("data-theme")) === (dark ? "dark" : "light"), where + ": the theme is the chosen one");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 1, where + ": the page does not scroll sideways (" + over + "px)");
    // what is wider than its box must be reachable: some ancestor inside the page scrolls
    const cut = await page.evaluate(() => [...document.querySelectorAll(".learning-reader-blocks pre, .learning-reader-blocks table, .learning-reader-blocks textarea, .learning-reader-blocks p, .learning-reader-blocks li, .learning-reader-blocks button")].filter(el => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect(), wide = el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
      const scrolls = e => /auto|scroll/.test(getComputedStyle(e).overflowX);
      for (let e = el; e && !e.classList.contains("learning-reader-blocks"); e = e.parentElement) if (scrolls(e) || e.classList.contains("weblab-code-back")) return false;
      return wide || r.left < -1 || r.right > innerWidth + 1;
    }).map(el => el.tagName + "." + el.className + " «" + (el.textContent || "").slice(0, 30) + "»"));
    check(cut.length === 0, where + ": nothing is cut off (" + cut.slice(0, 3).join(" , ") + ")");
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== "running"), null, { timeout: 5000 }).catch(() => {});
    await page.evaluate(axeSource + "\n;0");
    const v = await page.evaluate(async () => (await window.axe.run(document.querySelector(".learning-reader-blocks"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map(v => v.id + " ×" + v.nodes.length + " " + v.nodes[0].target.join(" ")));
    check(v.length === 0, where + ": axe — " + v.join(", "));
    if (/l0[12]/.test(pid)) await shot(page.locator(".learning-reader-blocks").first(), pid.slice(8) + "-" + where0.replace(" ", "-"));
  }
  await ctx.close();
}
if (process.env.SKIP_LAYOUT) sizes.length = 0;
await Promise.all(Array.from({ length: LANES }, async (_, lane) => { for (let i = lane; i < sizes.length; i += LANES) await layout(sizes[i], students[lane]); }));

if (!process.env.SHOTS_ONLY) for (const [width, touch] of [[360, true], [1366, false]]) {
  console.log("the student works at " + width);
  const { ctx, page } = await session(width, { touch });
  const editor = title => page.locator(".learning-activity.kind-simulation").filter({ has: page.getByText(title, { exact: true }) }).first();
  const write = async (ed, sql) => { await ed.locator("textarea.weblab-code-input").fill(sql); await page.waitForTimeout(300); };
  const met = ed => ed.locator(".weblab-goal, .weblab-goals li").evaluateAll(ls => ls.map(l => l.getAttribute("data-met") ?? l.className + l.textContent));

  await open(page, UNIT + "-l01-p01");
  const broken = editor("صحّح الخطأ: أين العمود الثاني؟");
  const head = ed => ed.locator(".weblab-grid thead th").allInnerTexts().then(t => t.map(s => s.trim()).filter(s => s && s !== "#"));
  check((await head(broken)).join() === "PersonAge" && (await broken.locator(".weblab-error").count()) === 0, width + ": the forgotten comma shows ONE column named PersonAge and no message (" + (await head(broken)).join() + ")");
  check(await broken.locator(".weblab-solution-code").filter({ visible: true }).count() === 0, width + ": the solution is not shown before an attempt");
  await broken.getByRole("button", { name: "تلميح", exact: true }).click();
  check(await broken.locator(".weblab-hint").count() === 1, width + ": the first hint alone is shown, on request");
  const before = (await met(broken)).join("|");
  await write(broken, "SELECT PersonFirstName, PersonAge\nFROM Persons");
  check((await head(broken)).join() === "PersonFirstName,PersonAge" && (await met(broken)).join("|") !== before, width + ": the comma repaired — two columns, the goal is met");
  await shot(broken, "work-comma-" + width);

  const q = page.locator(".learning-reader-practice, [class*=practice]").filter({ has: page.getByRole("radiogroup") }).filter({ hasText: "توقّع قبل أن تنزل" }).first();
  await q.scrollIntoViewIfNeeded();
  await q.getByRole("radio", { name: /6 صفوف و 3 أعمدة/ }).click();
  await page.waitForTimeout(800);
  const wrong = await q.innerText();
  check(/إجابة خاطئة/.test(wrong) && /بقيت الصفوف الستة/.test(wrong), width + ": a wrong prediction is judged by the server and explained");
  await shot(q, "work-predict-wrong-" + width);
  await q.getByRole("button", { name: "أعد السؤال" }).click();
  check(!/بقيت الصفوف الستة/.test(await q.innerText()), width + ": «أعد السؤال» takes the answer and its explanation away");
  const right = q.getByRole("radio", { name: /6 صفوف وعمود واحد/ });
  if (touch) await right.click();
  else {
    await q.scrollIntoViewIfNeeded();
    await q.getByRole("radio").first().focus();
    await page.keyboard.press("Tab");
    const ring = await right.evaluate(el => document.activeElement === el && el.matches(":focus-visible") && (getComputedStyle(el).outlineStyle !== "none" || getComputedStyle(el).boxShadow !== "none"));
    check(ring, width + ": the option is reached with Tab and shows its focus");
    await page.keyboard.press("Enter");
  }
  await page.waitForTimeout(800);
  check(/✓ صحيح/.test(await q.innerText()) && /بقيت الصفوف الستة/.test(await q.innerText()), width + ": the right prediction is judged by the server and explained");
  check(!/سُجّل التمرين|نقطة قوة/.test(await q.innerText()), width + ": an added question takes no part in the unit's Strength");

  const look = editor("افحص توقّعك");
  await write(look, "SELECT bankName\nFROM Banks\nWHERE bankCode = 12");
  check(await look.locator(".weblab-grid tbody tr").count() === 1 && (await head(look)).join() === "bankName", width + ": WHERE leaves one row and the same column");

  await open(page, UNIT + "-l02-p02");
  const problem = editor("مسألة: تكريم كبار السنّ");
  const b2 = (await met(problem)).join("|");
  await write(problem, "SELECT TOP 4 PersonFirstName + N' ' + PersonLastName AS FullName, PersonAge\nFROM Persons\nORDER BY PersonAge DESC");
  check(await problem.locator(".weblab-grid tbody tr").count() === 4 && (await met(problem)).join("|") !== b2, width + ": the problem is solved — four rows, the goals are met");
  await shot(problem, "work-problem-" + width);

  // leaves, and comes back to where the reading stopped
  await page.goto(origin + "/#/s/today");
  await page.reload();
  await page.getByRole("button", { name: "تابع القراءة" }).first().click({ timeout: 20000 });
  await ready(page);
  check(await page.getByRole("heading", { name: "TOP: أول السجلّات فقط" }).count() === 1, width + ": «تابع القراءة» returns to the same page");
  const doc = api.mem.getJson("platform/learning-progress/u1.json");
  check(doc?.courses?.[CID]?.lastPageId === UNIT + "-l02-p02" && !!doc.courses[CID].pages[UNIT + "-l01-p01"], width + ": the server holds the last page and the pages read");
  await ctx.close();
}

await browser.close();
server.close();
console.log("\n" + passed + " checks passed, " + failures.length + " failed");
if (failures.length) { console.log([...new Set(failures)].map(f => "  - " + f).join("\n")); process.exit(1); }

#!/usr/bin/env node
// WL (docs/enterprise-883589-web-languages-plan.md) — the course «883589W» and its three learning editors in a REAL Chromium on the
// production build, next to the REAL API in process (browser-harness/learning-l8-api.cjs, the L.8 harness). Certification only.
//
//   • TEACHER, every page of the course at 1280 and at 390 (touch): the page opens, every editor mounts (its lazy chunk loads), no
//     activity says «غير متوفر», no page error, no horizontal scroll of the page, and the code box's coloured copy lies exactly
//     under what is typed (same font metrics, same height, and it scrolls at least as far);
//   • the SQL editor: a result is there before any click, follows the typing, and a mistake is said in Arabic with its line;
//   • the XML editor: breaking a tag is said with the line, and repairing it brings the tree back;
//   • the web editor — the SANDBOX, measured: the preview frame is sandbox="" written from text; a <script>, an inline handler, an
//     external image / style sheet / font, a meta refresh, a link click and a form submit written by the «learner» run nothing,
//     fetch nothing (the server counts the requests) and navigate nowhere; the learner's CSS is applied; a field's :invalid state
//     follows the typing (a form lesson relies on it);
//   • the book's tool bar: the three editors open as free editors, the result follows the typing, the text is kept as a draft on
//     this device and read back after a reload; the web tool draws in the same sandboxed frame;
//   • «محرّر Regex» (WL-R, §19) at 1280 and 390 (touch): its first example passes every test, a weaker pattern fails one, a template
//     loads a pattern with its tests, quick insert writes at the caret, the explanation and the C# / HTML forms are there, a
//     runaway pattern is stopped (the page stays responsive), the work is kept after a reload, and nothing scrolls sideways;
//   • a question at the end of a sub-chapter is judged by the REAL server.
//
// Tools are measuring instruments, not project dependencies: PLAYWRIGHT_CORE_DIR (or the global `playwright`), CHROMIUM_PATH.
// SHOT_DIR (optional) receives screenshots. ONLY=<part of a page id> narrows the sweep; SKIP_SWEEP=1 runs the editor checks alone.
// Exit 1 when a check fails, 2 when a tool or the build is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = require("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }

require(path.join(root, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const CID = "883589w";
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {} });
const teacherToken = api.teacherToken();
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
// every request whose path holds «canary» is a leak out of the preview frame: the server counts them
const leaks = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.includes("canary")) { leaks.push(req.method + " " + req.url); res.writeHead(200, { "content-type": "text/plain" }); res.end("leak"); return; }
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
let sandboxRefusals = 0;
const check = (ok, what) => { if (!ok) { console.log("  ✗ " + what); failures.push(what); } return ok; };
const shot = async (target, name) => { if (process.env.SHOT_DIR) await target.screenshot({ path: path.join(process.env.SHOT_DIR, name + ".png") }); };
const index = JSON.parse(fs.readFileSync(path.join(root, "api/src/data/learning-pages", CID + ".json"), "utf8"));
const pageIds = Object.values(index.modules).flat();
const only = process.env.ONLY ? pageIds.filter(p => p.includes(process.env.ONLY)) : pageIds;

async function session(viewport, touch, scale = 1) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(t => {
    if (window.top !== window) return;   // the app's page only — never a frame
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
  }, teacherToken);
  const page = await ctx.newPage();
  // The HARNESS itself injects scripts into every frame (its service-worker block, over the debugging protocol — no page can do
  // that). Inside the preview frame they are refused storage and service workers: «… is sandboxed and lacks the 'allow-same-origin'
  // flag». That refusal is the sandbox working, not a page error of the app; it is counted, and the sandbox section asks for it.
  page.on("pageerror", e => { if (/sandboxed and lacks the 'allow-same-origin' flag/.test(e.message)) sandboxRefusals++; else failures.push("page error: " + e.message); });
  return { ctx, page };
}
async function open(page, pid) {
  await page.goto(origin + "/#/learning/" + CID + "/read/" + pid);
  await page.reload();
  await page.locator(".learning-reader-page").first().waitFor({ timeout: 20000 });
  await page.locator(".learning-reader-blocks").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
}
/** Brings every editor of the page into view (activities mount when they scroll in) and waits for them. */
async function mountEditors(page) {
  const titles = page.locator(".learning-activity.kind-simulation .learning-activity-title");
  const n = await titles.count();
  for (let i = 0; i < n; i++) { await titles.nth(i).scrollIntoViewIfNeeded(); await page.waitForTimeout(150); }
  if (n) await page.locator(".weblab, .weblab-empty").nth(n - 1).waitFor({ timeout: 20000 }).catch(() => {});
  return n;
}
const setCode = async (editor, text) => { const box = editor.locator("textarea.weblab-code-input"); await box.fill(text); await editor.page().waitForTimeout(250); };

let pages = 0, editors = 0;
for (const [label, viewport, touch] of process.env.SKIP_SWEEP ? [] : [["1280", { width: 1280, height: 900 }, false], ["390", { width: 390, height: 844 }, true]]) {
  console.log("viewport " + label);
  const { ctx, page } = await session(viewport, touch);
  for (const pid of only) {
    await open(page, pid);
    pages++;
    const expected = await mountEditors(page);
    const mounted = await page.locator(".weblab").count();
    editors += mounted;
    check(mounted === expected, pid + " @" + label + ": every editor mounted (" + mounted + "/" + expected + ")");
    check(await page.getByText("غير متوفر حاليًا").count() === 0, pid + " @" + label + ": no activity is unavailable");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 1, pid + " @" + label + ": no horizontal scroll (" + overflow + "px)");
    // the coloured copy lies exactly under the typed text
    const skew = await page.evaluate(() => [...document.querySelectorAll(".weblab-code-body")].map(body => {
      const back = body.querySelector(".weblab-code-back"), input = body.querySelector(".weblab-code-input");
      const a = getComputedStyle(back), b = getComputedStyle(input);
      const same = ["fontFamily", "fontSize", "lineHeight", "paddingLeft", "paddingTop", "letterSpacing", "whiteSpace", "tabSize", "direction"].every(k => a[k] === b[k]);
      // the copy can always scroll at least as FAR as the text box it follows (it keeps spare room at its end: a <pre> and a
      // <textarea> do not count their end padding the same way); the text itself starts at the same point in both
      const wider = back.scrollWidth - input.scrollWidth;
      return same && Math.abs(back.scrollHeight - input.scrollHeight) <= 2 && wider >= 0 && wider <= 80 ? "" : "skew";
    }).filter(Boolean).length);
    check(skew === 0, pid + " @" + label + ": the coloured code lies under the typed code (" + skew + " boxes differ)");
  }
  await ctx.close();
}
console.log("pages opened: " + pages + ", editors mounted: " + editors);

const firstWith = selector => async page => {
  for (const pid of pageIds) {
    await open(page, pid);
    await mountEditors(page);
    if (await page.locator(selector).count()) return pid;
  }
  return null;
};

console.log("the SQL editor");
{
  const { ctx, page } = await session({ width: 1280, height: 900 }, false);
  const pid = await firstWith('.weblab[data-editor="sql"] textarea:not([readonly])')(page);
  const ed = page.locator('.weblab[data-editor="sql"]').filter({ has: page.locator("textarea:not([readonly])") }).first();
  await ed.scrollIntoViewIfNeeded();
  check(await ed.locator(".weblab-grid tbody tr").count() > 0, "SQL (" + pid + "): a result is shown before any click");
  check(await ed.getByRole("button", { name: /تشغيل|نفّذ/ }).count() === 0, "SQL: no run button");
  await setCode(ed, "SELECT bankName FROM Banks WHERE bankCode = 12");
  check((await ed.locator(".weblab-grid tbody tr td").nth(1).textContent()) === "بنك هبوعليم", "SQL: the result follows the typing");
  await setCode(ed, "SELECT bankName\nFROM Banks\nWHERE bankCod = 12");
  const msg = (await ed.locator(".weblab-error").textContent()) || "";
  check(/^السطر 3: العمود «bankCod» غير موجود/.test(msg), "SQL: a mistake is said in Arabic with its line — " + msg.slice(0, 80));
  check(await ed.locator('.weblab-code-gutter span[data-error="true"]').textContent() === "3", "SQL: the line is marked in the margin");
  await setCode(ed, "UPDATE Banks SET bankCity = N'عكا'");
  check(/UPDATE بلا WHERE/.test(await ed.locator(".weblab-output").textContent()), "SQL: UPDATE without WHERE is warned about, and the table after it is shown");
  await ed.locator(".weblab-schema summary").click();
  check(await ed.locator(".weblab-schema-table").count() === 5, "SQL: the five tables are listed");
  await shot(ed, "wl-sql-1280");
  await ctx.close();
}

console.log("the XML editor");
{
  const { ctx, page } = await session({ width: 1280, height: 900 }, false);
  const pid = await firstWith('.weblab[data-editor="xml"] .weblab-tree')(page);
  const ed = page.locator('.weblab[data-editor="xml"]').first();   // (the first XML editor of the course shows a tree)
  await ed.scrollIntoViewIfNeeded();
  check(await ed.locator(".weblab-node-name").count() > 1, "XML (" + pid + "): the tree is shown before any click");
  await setCode(ed, "<Banks>\n  <Bank><Name>بنك لئومي</name></Bank>\n</Banks>");
  const msg = (await ed.locator(".weblab-error").textContent()) || "";
  check(/^السطر 2: <\/name> لا يطابق <Name>/.test(msg), "XML: a mistake is said in Arabic with its line — " + msg.slice(0, 80));
  await setCode(ed, "<Banks>\n  <Bank><Name>بنك لئومي</Name></Bank>\n  <Bank><Name>بنك مساد</Name></Bank>\n</Banks>");
  check(await ed.locator(".weblab-error").count() === 0 && await ed.locator(".weblab-node-name").count() === 5, "XML: repaired → the tree is back");
  await ed.getByRole("button", { name: "جدول" }).click();
  check(await ed.locator(".weblab-grid tbody tr").count() === 2, "XML: a list of records is shown as a table");
  await shot(ed, "wl-xml-1280");
  await ctx.close();
}

console.log("the web editor — the sandbox, measured");
{
  const { ctx, page } = await session({ width: 1280, height: 900 }, false);
  const requests = [];
  // a request the policy blocks is still «asked for» inside the browser; what matters is that none is ANSWERED and none reaches the server
  page.on("response", r => { if (r.url().includes("canary")) requests.push(r.url()); });
  const pid = await firstWith('.weblab[data-editor="web"] .weblab-tab-file')(page);
  const ed = page.locator('.weblab[data-editor="web"]').filter({ has: page.locator(".weblab-tab-file") }).first();
  await ed.scrollIntoViewIfNeeded();
  const frameEl = ed.locator("iframe.weblab-frame");
  check(await frameEl.getAttribute("sandbox") === "" && await frameEl.getAttribute("src") === null && (await frameEl.getAttribute("srcdoc")).length > 50, "web (" + pid + "): the preview is an <iframe sandbox=\"\"> written from text");
  const hostile = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>اختبار</title>
<meta http-equiv="refresh" content="0;url=${origin}/canary-refresh">
<link rel="stylesheet" href="style.css">
<link rel="stylesheet" href="${origin}/canary-sheet.css">
<script>document.title = "ran"; fetch("${origin}/canary-fetch"); document.body && (document.body.id = "ran");</script>
<script src="${origin}/canary-script.js"></script>
<style>@import url("${origin}/canary-import.css"); @font-face { font-family: x; src: url("${origin}/canary-font.woff2"); } p { font-family: x; background: url("${origin}/canary-bg.png"); }</style>
</head>
<body onload="fetch('${origin}/canary-onload')">
<h1 id="t">عنوان</h1>
<p>فقرة</p>
<img src="${origin}/canary-img.png" alt="x" onerror="fetch('${origin}/canary-onerror')">
<a id="out" href="${origin}/canary-link">رابط</a>
<a id="js" href="javascript:fetch('${origin}/canary-jsurl')">رابط</a>
<form action="${origin}/canary-form"><label>اسم <input id="f" name="n" required pattern="[0-9]{3}"></label><button id="go">أرسل</button></form>
<iframe src="${origin}/canary-frame"></iframe>
<object data="${origin}/canary-object"></object>
</body>
</html>`;
  await setCode(ed, hostile);
  await ed.getByRole("button", { name: "style.css" }).click();
  await setCode(ed, "h1 { color: rgb(255, 0, 0); }\ninput:invalid { border: 3px solid rgb(255, 0, 0); }\ninput:valid { border: 3px solid rgb(0, 128, 0); }");
  await page.waitForTimeout(600);
  const frame = page.frameLocator('.weblab[data-editor="web"] iframe.weblab-frame').first();
  check((await frame.locator("#t").textContent()) === "عنوان", "web: the page is drawn");
  check(await frame.locator("#t").evaluate(el => getComputedStyle(el).color) === "rgb(255, 0, 0)", "web: the learner's style.css is applied");
  check(await frame.locator("body").getAttribute("id") === null, "web: the learner's <script> did not run");
  check(await frame.locator("script, iframe, object, base[href], meta[http-equiv=refresh]").count() === 0, "web: script / iframe / object / refresh are not in the drawn document");
  // a field's validity follows the typing (no script needed)
  const field = frame.locator("#f");
  const border = () => field.evaluate(el => getComputedStyle(el).borderTopColor);
  check(await border() === "rgb(255, 0, 0)", "web: an empty required field is :invalid");
  await field.fill("123");
  check(await border() === "rgb(0, 128, 0)", "web: a value that fits the pattern is :valid");
  // clicks: a link and a submit go nowhere
  const before = await frameEl.getAttribute("srcdoc");
  await frame.locator("#out").click();
  await frame.locator("#js").click();
  await frame.locator("#go").click();
  await page.waitForTimeout(800);
  check((await frame.locator("#t").textContent()) === "عنوان" && await frameEl.getAttribute("srcdoc") === before, "web: a link click and a form submit leave the preview where it is");
  check(page.url().includes("/#/learning/" + CID), "web: the app itself did not navigate");
  check(requests.length === 0 && leaks.length === 0, "web: NOTHING was fetched from the preview (browser got " + requests.length + " answers, server saw " + leaks.length + ": " + [...requests, ...leaks].slice(0, 3).join(" , ") + ")");
  check(sandboxRefusals > 0, "web: the preview frame has no origin of its own — storage and service workers are refused there (" + sandboxRefusals + " refusals seen)");
  const notes = await ed.locator(".weblab-notes").textContent();
  check(/<script> لا يعمل/.test(notes), "web: the learner is told the script does not run");
  await shot(ed, "wl-web-hostile-1280");
  await ctx.close();
}

console.log("the web editor at phone width");
{
  const { ctx, page } = await session({ width: 390, height: 844 }, true);
  const pid = await firstWith('.weblab[data-editor="web"] .weblab-tab-file')(page);
  const ed = page.locator('.weblab[data-editor="web"]').filter({ has: page.locator(".weblab-tab-file") }).first();
  await ed.scrollIntoViewIfNeeded();
  await ed.getByRole("button", { name: "هاتف" }).click();
  const w = await ed.locator("iframe.weblab-frame").evaluate(el => el.getBoundingClientRect().width);
  check(Math.round(w) <= 360, "web (" + pid + "): the phone preview is at most 360px wide (" + Math.round(w) + ")");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, "web: no horizontal scroll of the page at 390 (" + overflow + "px)");
  await shot(ed, "wl-web-390");
  await ctx.close();
}

console.log("the three editors in the book's tool bar");
{
  const { ctx, page } = await session({ width: 1280, height: 900 }, false);
  await open(page, pageIds[0]);
  const openTool = async name => {
    const bar = page.getByTestId("student-tools-button");
    await bar.waitFor({ timeout: 20000 });
    if (!(await page.getByRole("button", { name, exact: true }).count())) await bar.click();
    await page.getByRole("button", { name, exact: true }).first().click();
  };
  await openTool("محرّر SQL");
  const sql = page.getByTestId("tool-panel-sqlEditor");
  await sql.locator(".weblab-grid tbody tr").first().waitFor({ timeout: 20000 });
  check(await sql.locator(".weblab-grid tbody tr").count() === 10, "tool bar: «محرّر SQL» opens with a result (the ten persons)");
  await setCode(sql, "SELECT COUNT(*) AS n FROM cheque WHERE repay = 0");
  check((await sql.locator(".weblab-grid tbody tr td").nth(1).textContent()) === "21", "tool bar: the SQL result follows the typing");
  const kept = await page.evaluate(() => localStorage.getItem("eb.sqlEditor.draft.v1"));
  check(kept === JSON.stringify("SELECT COUNT(*) AS n FROM cheque WHERE repay = 0"), "tool bar: in a book the text is kept as a draft on this device");
  await shot(sql, "wl-tool-sql-1280");
  await page.keyboard.press("Escape");
  await openTool("محرّر XML");
  const xml = page.getByTestId("tool-panel-xmlEditor");
  await xml.locator(".weblab-tree").waitFor({ timeout: 20000 });
  check(await xml.locator(".weblab-node-name").count() === 7, "tool bar: «محرّر XML» opens with its tree");
  await page.keyboard.press("Escape");
  await openTool("محرّر HTML و CSS");
  const web = page.getByTestId("tool-panel-webEditor");
  const f = web.locator("iframe.weblab-frame");
  await f.waitFor({ timeout: 20000 });
  check(await f.getAttribute("sandbox") === "" && await f.getAttribute("src") === null, "tool bar: «محرّر HTML و CSS» draws in the same sandboxed frame");
  check((await web.frameLocator("iframe.weblab-frame").locator("h1").textContent()) === "مرحبًا", "tool bar: the page is drawn");
  await shot(web, "wl-tool-web-1280");
  // the draft comes back after a reload
  await page.reload();
  await page.locator(".learning-reader-blocks").first().waitFor({ timeout: 20000 });
  await openTool("محرّر SQL");
  await page.getByTestId("tool-panel-sqlEditor").locator(".weblab-grid tbody tr").first().waitFor({ timeout: 20000 });
  check(await page.getByTestId("tool-panel-sqlEditor").locator("textarea.weblab-code-input").inputValue() === "SELECT COUNT(*) AS n FROM cheque WHERE repay = 0", "tool bar: the draft is read back after a reload");
  await ctx.close();
}

console.log("code inside right-to-left text keeps its order (WL-B, §18)");
{
  const { ctx, page } = await session({ width: 1280, height: 900 }, false);
  for (const [pid, code] of [["883589w-m18-l03-p01", ".paid"], ["883589w-m16-l03-p02", "[0-9]{9}"], ["883589w-m13-l01-p01", "</h1>"]]) {
    await open(page, pid);
    // the characters of the code, in the order they are DRAWN from left to right: an isolated run reads as written
    const drawn = await page.evaluate(code => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const at = n.data.indexOf("\u2066" + code + "\u2069");
        if (at < 0 || !n.parentElement || !n.parentElement.getClientRects().length) continue;
        const chars = [];
        for (let i = 0; i < code.length; i++) { const r = document.createRange(); r.setStart(n, at + 1 + i); r.setEnd(n, at + 2 + i); chars.push([r.getBoundingClientRect().left, code[i]]); }
        return chars.sort((a, b) => a[0] - b[0]).map(c => c[1]).join("");
      }
      return null;
    }, code);
    check(drawn === code, "code in RTL text (" + pid + "): «" + code + "» is drawn as written (" + JSON.stringify(drawn) + ")");
  }
  await ctx.close();
}

console.log("ready templates in the tool bar (WL-T, §16)");
for (const [label, viewport, touch] of [["1280", { width: 1280, height: 900 }, false], ["390", { width: 390, height: 844 }, true]]) {
  const { ctx, page } = await session(viewport, touch);
  await open(page, pageIds[0]);
  const openTool = async name => {
    const bar = page.getByTestId("student-tools-button");
    await bar.waitFor({ timeout: 20000 });
    if (!(await page.getByRole("button", { name, exact: true }).count())) await bar.click();
    await page.getByRole("button", { name, exact: true }).first().click();
  };
  const templates = async panel => { const d = panel.getByTestId("weblab-templates"); if (!(await d.evaluate(e => e.open))) await d.locator("summary").click(); return d; };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await openTool("محرّر SQL");
  const sql = page.getByTestId("tool-panel-sqlEditor");
  await sql.locator(".weblab-grid tbody tr").first().waitFor({ timeout: 20000 });
  await (await templates(sql)).locator('[data-template="sql:join-three"]').click();
  await page.waitForTimeout(300);
  check(await sql.locator(".weblab-grid tbody tr").count() === 36, "templates (" + label + "): «ثلاثة جداول معًا» runs at once (36 rows)");
  check((await sql.getByRole("status").textContent()).includes("ثلاثة جداول معًا"), "templates (" + label + "): the SQL tool says which template it loaded");
  check(await overflow() <= 1, "templates (" + label + "): no horizontal scroll with the SQL templates open");
  await shot(sql, "wl-t-sql-" + label);
  await sql.getByRole("button", { name: "تراجع" }).click();
  await page.waitForTimeout(250);
  check(await sql.locator(".weblab-grid tbody tr").count() === 10, "templates (" + label + "): «تراجع» brings back the first query");
  await page.keyboard.press("Escape");
  await openTool("محرّر XML");
  const xml = page.getByTestId("tool-panel-xmlEditor");
  await xml.locator(".weblab-tree").waitFor({ timeout: 20000 });
  await (await templates(xml)).locator('[data-template="xml:school"]').click();
  await page.waitForTimeout(300);
  check((await xml.locator(".weblab-ok").first().textContent()).includes("الوثيقة سليمة"), "templates (" + label + "): an XML example is well-formed at once");
  await (await templates(xml)).locator('[data-template="xml:broken"]').click();
  await page.waitForTimeout(300);
  check((await xml.getByRole("alert").textContent()).includes("السطر 4"), "templates (" + label + "): the XML document to fix says its first mistake");
  await shot(xml, "wl-t-xml-" + label);
  await page.keyboard.press("Escape");
  await openTool("محرّر HTML و CSS");
  const web = page.getByTestId("tool-panel-webEditor");
  await web.locator("iframe.weblab-frame").waitFor({ timeout: 20000 });
  const frame = web.frameLocator("iframe.weblab-frame");
  await (await templates(web)).locator('[data-template="page:shop"]').click();
  await page.waitForTimeout(400);
  check(await frame.locator("section.product").count() === 3, "templates (" + label + "): a ready page is drawn (three products)");
  check(await frame.locator("main").evaluate(m => getComputedStyle(m).display) === "block", "templates (" + label + "): the ready page has no styling");
  await (await templates(web)).locator('[data-template="css:cards"]').click();
  await page.waitForTimeout(400);
  check(await frame.locator("main").evaluate(m => getComputedStyle(m).display) === "flex", "templates (" + label + "): the theme «بطاقات» styles the same page at once (main is flex)");
  check(await frame.locator("section.product").count() === 3, "templates (" + label + "): the theme kept the page");
  await (await templates(web)).locator('[data-template="css:dark"]').click();
  await page.waitForTimeout(400);
  check(await frame.locator("body").evaluate(b => getComputedStyle(b).backgroundColor) === "rgb(18, 24, 38)", "templates (" + label + "): «ليلي داكن» replaces it at once");
  const seen = await web.locator("iframe.weblab-frame").evaluate(f => { const body = f.closest(".stt-panel-body") || f.closest(".stt-panel"); const a = f.getBoundingClientRect(), b = body.getBoundingClientRect(); return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); });
  check(seen >= 150, "templates (" + label + "): after a press the styled page is in view in the tool's panel (" + Math.round(seen) + "px of it)");
  check(await overflow() <= 1, "templates (" + label + "): no horizontal scroll with the web templates open");
  await shot(web, "wl-t-web-" + label);
  await ctx.close();
}

console.log("«محرّر Regex» in the tool bar (WL-R, §19)");
for (const [label, viewport, touch] of [["1280", { width: 1280, height: 900 }, false], ["390", { width: 390, height: 844 }, true]]) {
  const { ctx, page } = await session(viewport, touch);
  await open(page, pageIds[0]);
  const bar = page.getByTestId("student-tools-button");
  await bar.waitFor({ timeout: 20000 });
  const openRegex = async () => { if (!(await page.getByRole("button", { name: "محرّر Regex", exact: true }).count())) await bar.click(); await page.getByRole("button", { name: "محرّر Regex", exact: true }).first().click(); };
  await openRegex();
  const rx = page.getByTestId("tool-panel-regexEditor");
  const scoreOf = () => rx.getByTestId("regex-score").textContent();
  await rx.getByTestId("regex-score").waitFor({ timeout: 20000 });
  check((await scoreOf()) === "✓ التعبير اجتاز كل الاختبارات: 5 من 5.", "regex (" + label + "): the first example passes every test");
  const input = rx.locator("input.weblab-regex-input");
  await input.fill("05\\d{7}");
  await page.waitForTimeout(200);
  check((await scoreOf()).startsWith("اجتاز التعبير 4 من 5"), "regex (" + label + "): a weaker pattern fails one test");
  const d = rx.getByTestId("weblab-templates");
  await d.locator("summary").click();
  await d.locator('[data-template="regex:date"]').click();
  await page.waitForTimeout(200);
  check((await input.inputValue()) === "^(0[1-9]|[12]\\d|3[01])/(0[1-9]|1[0-2])/\\d{4}$" && (await scoreOf()) === "✓ التعبير اجتاز كل الاختبارات: 5 من 5.", "regex (" + label + "): a template loads a pattern with its tests, all passing");
  check(await rx.locator(".stt-regex-explain-code").count() >= 4, "regex (" + label + "): the pattern is explained piece by piece");
  check((await rx.locator(".stt-regex-code pre").first().textContent()).startsWith("Regex.IsMatch(value, @\""), "regex (" + label + "): the C# form is there");
  await input.fill("^$");
  await input.evaluate(el => el.setSelectionRange(1, 1));
  await rx.getByRole("button", { name: "أدرج \\d: رقم" }).click();
  check((await input.inputValue()) === "^\\d$", "regex (" + label + "): quick insert writes at the caret");
  const t0 = Date.now();
  await input.fill("(a+)+$");
  await rx.locator("textarea.weblab-regex-values").first().fill("a".repeat(30) + "b");
  await page.waitForTimeout(300);
  check((await rx.locator(".weblab-regex-verdict").first().textContent()).includes("بلا نهاية") && Date.now() - t0 < 5000, "regex (" + label + "): a runaway pattern is stopped and the page answers (" + (Date.now() - t0) + "ms)");
  await input.fill("^\\d{7}$");
  await page.waitForTimeout(200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, "regex (" + label + "): no horizontal scroll (" + overflow + "px)");
  await shot(rx, "wl-r-regex-" + label);
  await page.reload();
  await bar.waitFor({ timeout: 20000 });
  await openRegex();
  await rx.locator("input.weblab-regex-input").waitFor({ timeout: 20000 });
  check((await rx.locator("input.weblab-regex-input").inputValue()) === "^\\d{7}$", "regex (" + label + "): the work is kept on this device after a reload");
  await ctx.close();
}

console.log("a question judged by the real server");
{
  const { ctx, page } = await session({ width: 1280, height: 900 }, false);
  const qPage = pageIds.find(p => p.startsWith(CID + "-m02-") && /-l0[4-9]-p01$/.test(p)) ?? pageIds.filter(p => p.startsWith(CID + "-m02-")).pop();
  await open(page, qPage);
  const q = page.locator("section, article, div").filter({ has: page.getByText("أي حقل يصلح مفتاحًا أساسيًّا لجدول الطلاب؟") }).filter({ has: page.getByText("رقم الهوية") }).last();
  await q.waitFor({ timeout: 10000 });
  await q.getByText("رقم الهوية", { exact: true }).click();
  const submit = q.getByRole("button", { name: /تحقّق|تحقق/ }).first();
  if (await submit.count()) await submit.click();
  await page.waitForTimeout(1200);
  const text = await q.textContent();
  check(/صحيح|أحسنت/.test(text), "the right answer is judged right — " + text.replace(/\s+/g, " ").slice(0, 120));
  await ctx.close();
}

await browser.close();
server.close();
if (failures.length) { console.log("\n" + failures.length + " failure(s):\n" + [...new Set(failures)].map(f => "  - " + f).join("\n")); process.exit(1); }
console.log("\nall checks passed");

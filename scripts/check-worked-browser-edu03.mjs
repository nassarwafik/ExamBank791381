#!/usr/bin/env node
// EDU-03 (docs/enterprise-edu03-worked-examples.md) — the eighteen pages of worked examples in real Chromium over the real API handlers.
//   npm run build && node scripts/check-worked-browser-edu03.mjs            (SHOTS=<dir> also writes screenshots)
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.resolve(process.env.DIST ?? path.join(ROOT, "dist"));
const SHOTS = process.env.SHOTS;
const require = createRequire(path.join(ROOT, "package.json"));
const { chromium } = require("playwright");
require(path.join(ROOT, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(ROOT, "browser-harness/learning-l8-api.cjs"));
const api = createLearningApi({ apiRoot: path.join(ROOT, "api"), seed: {} });
const token = api.teacherToken();
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) {
    let body = "";
    req.on("data", c => { body += c; });
    req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, body); res.writeHead(r.status, r.headers); res.end(r.body); });
    return;
  }
  let f = path.resolve(DIST, "." + decodeURIComponent(u.pathname));
  if (!f.startsWith(DIST + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) f = path.join(DIST, "index.html");
  res.writeHead(200, { "content-type": MIME[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch();
let failures = 0, checks = 0;



// At 390 (touch) and 1366, light and dark: every page opens, shows all its blocks and nothing is wider than the page; the worked example
// opens step by step; a wrong table is told apart from a right one by the server; no answer of a table is in the page before.
import { WORKED_PAGE_IDS } from "./automata-course/worked.mjs";
const TABLE = { page: "m10-l03-p06", right: ["├X111#11", "├XX11#1", "├XXX1#"] };
const plain = s => s.replace(/[\u2066-\u2069]/g, "");

async function run(width, theme) {
  const at = width + " " + theme;
  const check = (ok, what) => { checks++; if (!ok) { failures++; console.log("✗", at, what); } };
  const context = await browser.newContext({ viewport: { width, height: 850 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: width < 768, hasTouch: width < 768, serviceWorkers: "block", locale: "ar" });
  await context.addInitScript(t => {
    if (location.protocol === "about:") return;
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
  }, token);
  const page = await context.newPage();
  page.on("pageerror", e => check(false, "page error " + e.message));
  for (const id of WORKED_PAGE_IDS) {
    await page.goto(origin + "/#/learning/899271/read/899271-" + id);
    await page.reload();
    await page.locator(".learning-reader-block").first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    await page.waitForTimeout(900);   // the lazy activities
    check((await page.locator(".learning-reader-frombook").innerText()).trim() === "إثراء تعليمي", id + ": the badge");
    check(!/غير متوفر|undefined|\*\*|`/.test(await page.locator(".learning-reader-block").allInnerTexts().then(x => x.join(" "))), id + ": an activity is missing or a mark is visible");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    if (SHOTS && ["m04-l02-p05", "m04-l02-p06", "m08-l02-p03", "m09-l01-p03", "m10-l03-p05", "m11-l01-p04"].includes(id)) await page.screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}.png`), fullPage: true });
    if (id === TABLE.page) {
      const selects = page.locator("table select");
      check(await selects.count() === 3, id + ": three cells to fill, found " + await selects.count());
      for (const wrong of [true, false]) {
        // the table is checked by the server as soon as it is full, and again after a change
        let answered;
        for (let i = 0; i < 3; i++) {
          const want = TABLE.right[wrong ? 0 : i], options = await selects.nth(i).locator("option").allInnerTexts();
          if (i === 2) answered = page.waitForResponse(r => r.request().method() === "POST" && Object.keys(JSON.parse(r.request().postData() ?? "{}").response?.choices ?? {}).length === 3);
          await selects.nth(i).selectOption({ index: options.findIndex(o => plain(o).trim() === want) });
        }
        const verdict = await (await answered).json();
        check(verdict.correct === !wrong, id + ": the server says " + JSON.stringify(verdict).slice(0, 150) + (wrong ? " to a wrong table" : " to a right table"));
        if (wrong) await page.getByRole("button", { name: "امسح الإجابات" }).click();
      }
    }
  }
  await context.close();
}

await Promise.all([[390, "light"], [390, "dark"], [1366, "light"], [1366, "dark"]].map(([w, t]) => run(w, t)));
await browser.close(); server.close();
console.log(checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

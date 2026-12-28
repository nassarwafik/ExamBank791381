#!/usr/bin/env node
// EDU-02 (docs/enterprise-edu02-structure.md) — the opening and closing pages of the units, and the reading order, in real Chromium over the real API handlers.
//   npm run build && node scripts/check-structure-browser-edu02.mjs            (SHOTS=<dir> also writes screenshots)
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

// At 390 (touch) and 1366, light and dark: every page opens, shows all its blocks and nothing is wider than the page; its question is judged by
// the server, wrong and right; «التالي» walks the new order, and a page's address is the one it had.
import { FRAME, FRAME_PAGE_IDS } from "./automata-course/structure.mjs";
const plain = s => s.replace(/[\u2066-\u2069]/g, "").trim();
const NEXT = [["m01-l01-p02", "m01-l01-p01"], ["m01-l06-p02", "m01-l05-p01"], ["m01-l05-p03", "m02-l01-p03"], ["m10-l07-p02", "m10-l05-p01"], ["m11-l05-p02", "m11-l05-p01"], ["m11-l04-p03", "m11-l03-p01"]];
const SHOW = ["m03-l01-p02", "m03-l07-p03", "m08-l01-p03", "m08-l04-p03", "m07-l01-p01"];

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
  const open = async id => {
    await page.goto(origin + "/#/learning/899271/read/899271-" + id);
    await page.reload();
    await page.locator(".learning-reader-block").first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
  };
  for (const id of [...FRAME_PAGE_IDS, "m07-l01-p01"]) {
    await open(id);
    await page.waitForTimeout(300);
    const blocks = plain((await page.locator(".learning-reader-block").allInnerTexts()).join(" "));
    check(!/غير متوفر|undefined|\*\*|`/.test(blocks), id + ": an activity is missing or a mark is visible");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    if (SHOTS && SHOW.includes(id)) await page.screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}.png`), fullPage: true });
    if (id === "m07-l01-p01") { check(blocks.includes("{ab, aab, abb, abab}"), id + ": the example of the operations"); continue; }
    check((await page.locator(".learning-reader-frombook").innerText()).trim() === "إثراء تعليمي", id + ": the badge");
    const f = FRAME[Number(id.slice(1, 3))], q = blocks.includes("مثال من الحياة") ? f.ready : f.check;
    const right = q[1].findIndex(o => o.startsWith("*"));
    // an answer locks the question: right in the light theme, wrong in the dark one
    const want = theme === "light" ? right : right === 0 ? 1 : 0;
    const answered = page.waitForResponse(r => r.request().method() === "POST", { timeout: 10000 }).catch(() => null);
    await page.getByRole("radio").nth(want).click();
    const reply = await answered, verdict = reply && await reply.json();
    check(verdict?.correct === (want === right), id + ": the server says " + JSON.stringify(verdict)?.slice(0, 120) + " to option " + want);
  }
  for (const [from, to] of NEXT) {
    await open(from);
    await page.getByRole("button", { name: /التالي/ }).or(page.getByRole("link", { name: /التالي/ })).last().click();
    await page.waitForFunction(id => location.hash.includes(id), "899271-" + to, { timeout: 5000 }).then(() => check(true, ""), () => check(false, from + ": next is " + page.url() + ", not " + to));
  }
  await context.close();
}

await Promise.all([[390, "light"], [390, "dark"], [1366, "light"], [1366, "dark"]].map(([w, t]) => run(w, t)));
await browser.close(); server.close();
console.log(checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

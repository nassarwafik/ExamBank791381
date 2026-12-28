#!/usr/bin/env node
// EDU-08 (docs/enterprise-edu08-levels.md) — the pages of levels of the book 899271 in real Chromium over the real API handlers.
//   npm run build && node scripts/check-levels-browser-edu08.mjs            (SHOTS=<dir> also writes screenshots)
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import "./automata-course/index.mjs";
import { LEVEL_PAGE_IDS, LEVEL_PAGES } from "./automata-course/levels.mjs";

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

// Every page of levels, on a phone (390, touch, light) and a desktop (1366, dark): four questions; a page to go back to under each, and the
// button opens it; the deeper explanation is closed until asked; nothing is wider than the screen; on the phone every review button is large enough.
const SHOT = ["m03-l07-p04", "m08-l04-p04"], plain = s => s.replace(/[`*]/g, "");
async function run(width, theme, ids, motion = "no-preference") {
  const at = width + " " + theme;
  const check = (ok, what) => { checks++; if (!ok) { failures++; console.log("✗", at, what); } };
  const context = await browser.newContext({ viewport: { width, height: 850 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: width < 768, hasTouch: width < 768, serviceWorkers: "block", locale: "ar", reducedMotion: motion });
  await context.addInitScript(t => {
    if (location.protocol === "about:") return;
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
  }, token);
  const page = await context.newPage();
  page.on("pageerror", e => check(false, "page error " + e.message));
  for (const id of ids) {
    await page.goto(origin + "/#/learning/899271/read/899271-" + id);
    await page.reload();
    const back = page.locator(".learning-reader-practice-reviewlink");
    await back.first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const e = LEVEL_PAGES[Number(id.slice(1, 3))];
    check(await back.count() === 4, id + ": a page to go back to under each question");
    check(await page.getByRole("heading", { name: /^المستوى \d/ }).count() === 4, id + ": four levels");
    const text = async () => (await page.locator("main").innerText()).replace(/[\u2066-\u2069]/g, "");
    check(!(await text()).includes(plain(e.deep.steps[0])), id + ": the deeper explanation is closed");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    const small = await back.evaluateAll(xs => xs.map(x => Math.round(x.getBoundingClientRect().height)).filter(h => h < 43));
    check(width >= 768 || !small.length, id + ": a review button of " + small);
    if (SHOTS && SHOT.includes(id)) {
      await page.evaluate(() => document.querySelectorAll("body *").forEach(e => { if (/fixed|sticky/.test(getComputedStyle(e).position)) e.style.visibility = "hidden"; }));
      await page.screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}.png`), fullPage: true });
      await page.reload(); await back.first().waitFor({ timeout: 25000 });
    }
    const title = (await back.nth(3).innerText()).replace(/^راجع في الكتاب: /, "").replace(/[\u2066-\u2069]/g, "").trim();
    await back.nth(3).click();
    await page.waitForFunction(p => location.hash.includes(p), e.q[3][4], { timeout: 8000 }).catch(() => {});
    check(page.url().includes(e.q[3][4]), id + ": the button opens " + e.q[3][4] + " and not " + page.url());
    await page.getByRole("heading", { level: 2 }).first().waitFor();
    check((await text()).includes(title), id + ": the page «" + title + "»");
  }
  await context.close();
}

await Promise.all([run(390, "light", LEVEL_PAGE_IDS), run(1366, "dark", LEVEL_PAGE_IDS)]);
await browser.close(); server.close();
console.log(LEVEL_PAGE_IDS.length + " pages of levels; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

#!/usr/bin/env node
// EDU-09 (docs/enterprise-edu09-exam-sources.md) — where each page comes from, in real Chromium over the real API handlers.
//   npm run build && node scripts/check-sources-browser-edu09.mjs            (SHOTS=<dir> also writes screenshots)
// At 390 (touch) and 1366, light and dark: the badge and the source line of an official, a mock and a book page; the box and the map on an
// exam's first page; the note of a Bagrut question of 899271. Nothing is wider than the page.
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


const OFFICIAL = "من امتحان بجروت رسمي", MOCK = "من امتحان تجريبي — ليس بجروت رسميًّا";
// course, page, its title, the badge, a piece of the source line
const PAGES = [
  ["899271b", "m01-l03-p02", "العكس", OFFICIAL, "امتحان بجروت رسمي، نموذج 899271، صيف 2024"],
  ["899271b", "m06-l04-p04", "ماذا تفعل الآلة؟", MOCK, "امتحان تجريبي 3 من إعداد GOOL وGuyAI"],
  ["899271b", "m06-l04-p05", "جرّب بنفسك", "إثراء تعليمي", "كتاب 899271b"],
  ["899271b", "m08-l01-p01", "مبنى الامتحان", MOCK, "امتحان تجريبي 5"],
  ["899271b", "m03-l01-p01", "مبنى الامتحان", OFFICIAL, "موعد بديل صيف 2026"],
  ["899271", "m11-l01-p03", "بجروت 2020", "من الكتاب", "كتاب 899271"],
];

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
  const shot = async (name, el) => {
    if (SHOTS) { await el.evaluate(e => { e.scrollIntoView({ block: "start" }); window.scrollBy(0, -110); }); await page.screenshot({ path: path.join(SHOTS, `${name}-${width}-${theme}.png`) }); }
  };
  for (const [course, id, title, badge, source] of PAGES) {
    await page.goto(origin + "/#/learning/" + course + "/read/" + course + "-" + id);
    await page.reload();
    const head = page.locator(".learning-reader-pagehead");
    await head.getByRole("heading", { name: title }).waitFor({ timeout: 25000 });
    await page.locator(".learning-reader-frombook", { hasText: badge }).waitFor({ timeout: 10000 }).catch(() => {});
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    check((await page.locator(".learning-reader-frombook").innerText()).trim() === badge, id + ": the badge is " + (await page.locator(".learning-reader-frombook").innerText()));
    await page.locator(".learning-reader-sourceinfo summary").click();
    check((await page.locator(".learning-reader-source").innerText()).includes(source), id + ": the source line is " + (await page.locator(".learning-reader-source").innerText()));
    await shot(id + "-head", head);
    if (id.endsWith("l01-p01")) {
      const map = page.locator(".learning-reader-block", { hasText: "ماذا يطلب الامتحان، وكيف تجيب هنا؟" }).last();
      check(await map.getByRole("row").count() > 8, id + ": the map has its rows");
      check(await page.getByText("ما الذي من الامتحان، وما الذي من الكتاب؟").count() > 0, id + ": the box");
      await shot(id + "-box", page.locator(".learning-reader-block", { hasText: "ما الذي من الامتحان، وما الذي من الكتاب؟" }).last());
    }
    if (course === "899271") {
      const note = page.locator(".learning-reader-block", { hasText: "من أين هذا السؤال؟" }).last();
      check((await note.innerText()).includes("ليس سلّم تصحيح رسميًّا"), "the table of errors is not a marking scheme");
      await shot(id + "-note", note);
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
  }
  await context.close();
}

await Promise.all([[390, "light"], [390, "dark"], [1366, "light"], [1366, "dark"]].map(([w, t]) => run(w, t)));
await browser.close(); server.close();
console.log(checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

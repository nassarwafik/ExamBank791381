#!/usr/bin/env node
// EDU-10 (docs/enterprise-edu10-written-reasoning.md) — «اكتب تعليلك أولًا» in real Chromium, over the real API handlers.
//   npm run build && node scripts/check-reasoning-browser-edu10.mjs            (SHOTS=<dir> also writes screenshots)
// At 390 (touch) and 1366, light and dark: a proof question of 899271b (write, the shape, then the solution, then the review list) and an
// independent proof of 899271 (write, then the solution window). The text goes to no request and no storage; nothing is wider than the page.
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


const TITLES = { "m06-l02-p04": "نكتب البرهان: أربع خطوات", "m07-l02-p07": "كيف نبرهن بالانغلاق؟", "m07-l02-p09": "الانغلاق لا يُعكس" };
const WRITTEN = "برهاني الخاص 7731";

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
  const sent = [];
  page.on("request", r => sent.push(decodeURIComponent(r.url()) + " " + (r.postData() ?? "")));
  const open = async (course, id) => {
    await page.goto(origin + "/#/learning/" + course + "/read/" + course + "-" + id);
    await page.reload();
    await page.locator(".learning-writing").waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
  };
  const box = page.locator(".learning-writing");
  const shot = async (name, el = box) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, name + ": wider than the screen by " + over);
    if (SHOTS) { await el.evaluate(e => { e.scrollIntoView({ block: "start" }); window.scrollBy(0, -110); }); await page.screenshot({ path: path.join(SHOTS, `${name}-${width}-${theme}.png`) }); }
  };

  // ── a proof question of the exams
  await open("899271b", "m02-l03-p05");
  check(await page.evaluate(() => !!(document.querySelector(".learning-writing").compareDocumentPosition(document.querySelector(".learning-reader-practice")) & Node.DOCUMENT_POSITION_FOLLOWING)), "the box comes before the options");
  check(await box.getByRole("checkbox").count() === 0, "the review is closed at first");
  await box.getByRole("textbox").fill(WRITTEN);
  await shot("exam-write");
  await box.getByRole("button", { name: "ما شكل الإجابة؟" }).click();
  check((await box.innerText()).includes("«و» تقاطع، «أو» اتّحاد، «لا» متمّمة، «ثم» ربط"), "the shape of a closure proof, in the exams' words");
  await shot("exam-frame");
  const q = page.locator(".learning-reader-practice").first();
  await q.getByRole("radio").nth(0).check();
  await q.getByText("نسيت المتمّمة").waitFor({ timeout: 10000 });
  await shot("exam-solution", q);
  await box.getByRole("button", { name: "رأيت الحل، أراجع إجابتي" }).click();
  check(await box.getByRole("textbox").inputValue() === WRITTEN, "the text is still there beside the solution");
  const points = box.getByRole("checkbox");
  check(await points.count() === 5, "five points to review");
  for (const h of await box.locator(".learning-writing-point, .learning-automaton-btn").evaluateAll(es => es.map(e => e.getBoundingClientRect().height))) check(h >= 44, "a target of " + h + "px");
  for (let i = 0; i < 5; i++) await points.nth(i).check();
  check((await box.getByRole("status").innerText()).includes("راجعت كل البنود"), "all ticked");
  await shot("exam-review", box.locator(".learning-writing-review"));

  // ── an independent proof of the course
  await open("899271", "m06-l02-p07");
  await box.getByRole("button", { name: "ما شكل الإجابة؟" }).click();
  check((await box.innerText()).includes("نفرض أن L منتظمة"), "the shape of an irregularity proof, in the course's words");
  await box.getByRole("textbox").fill(WRITTEN);
  await shot("book-write");
  check(!(await page.locator("body").innerText()).includes("ليس أكبر من"), "the solution is not on the page before it is asked for");
  await page.getByRole("button", { name: "الحل", exact: true }).click();
  await page.getByRole("dialog").getByText("نسمّي الأقصر").waitFor({ timeout: 10000 });
  await shot("book-solution", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  check(await box.getByRole("textbox").inputValue() === WRITTEN, "the text is still there after the solution window");
  for (const id of Object.keys(TITLES)) {
    await page.goto(origin + "/#/learning/899271/read/899271-" + id);
    await page.reload();
    await page.getByRole("heading", { name: TITLES[id] }).first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}.png`), fullPage: true });
  }
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  check(!kept.includes("7731"), "the text is in no storage");
  check(!sent.some(s => s.includes("7731")), "the text is in no request");
  await context.close();
}
await Promise.all([run(390, "light"), run(390, "dark"), run(1366, "light"), run(1366, "dark")]);
await browser.close(); server.close();
console.log(checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

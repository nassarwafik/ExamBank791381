#!/usr/bin/env node
// EDU-13 (docs/enterprise-edu13-judge-words.md) — the judge's longer words in real Chromium, over the real API handlers.
//   npm run build && node scripts/check-judge-words-browser-edu13.mjs            (SHOTS=<dir> also writes screenshots)
// 899271b, practice exam 3, question 8 ب, at 390 (touch) and 1366, light and dark: the reference machine without its b arrows is built in
// the exercise and checked — «ليست بعد» on the page's own example; the missing arrows are added — the agreement says the longer words too.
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

const COURSE = "899271b", PAGE = "899271b-m06-l03-p02";
const REF = JSON.parse(fs.readFileSync(path.join(ROOT, "api/src/data/learning-check", COURSE + ".json"), "utf8")).pages[PAGE].activities["m06-l03-p02-b04"].key.reference;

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
  await page.goto(origin + "/#/learning/" + COURSE + "/read/" + PAGE);
  const md = page.locator(".learning-machine-design");
  await md.waitFor({ timeout: 25000 });
  await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
  for (let i = 1; i < REF.states.length; i++) await md.getByRole("button", { name: /إضافة حالة/ }).click();
  for (const q of REF.accept) await md.getByLabel("قبول", { exact: true }).nth(REF.states.indexOf(q)).check();
  let row = 0;
  const add = async t => {
    await md.getByRole("button", { name: "إضافة انتقال" }).click();
    const cell = name => md.getByLabel("الانتقال " + row + ": " + name, { exact: true });
    row++;
    await cell("من").selectOption(t.from); await cell("يقرأ").selectOption(t.read); await cell("القمة").fill(t.top);
    await cell("العملية").selectOption(t.op);
    if (t.op !== "none") await cell("يُكتب").fill([t.write].flat().join(""));
    await cell("إلى").selectOption(t.to);
  };
  const verdict = md.getByTestId("machine-design-verdict");
  const judge = async name => {
    await md.getByRole("button", { name: "تحقّق من الآلة" }).click();
    await verdict.waitFor();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, name + ": wider than the screen by " + over);
    if (SHOTS) { await verdict.evaluate(e => { e.scrollIntoView({ block: "start" }); window.scrollBy(0, -90); }); await page.screenshot({ path: path.join(SHOTS, `${name}-${width}-${theme}.png`) }); }
    return verdict.innerText();
  };
  for (const t of REF.transitions.filter(t => t.read !== "b")) await add(t);
  const wrong = await judge("wrong");
  check(wrong.includes("ليست بعد") && wrong.includes("الكلمة aabcccc يجب أن تُقبل، لكن آلتك ترفضها"), "without the b arrows: not yet, on the page's own example — " + wrong.slice(0, 160));
  for (const t of REF.transitions.filter(t => t.read === "b")) await add(t);
  const right = await judge("right");
  check(right.includes("حتى الطول 6 (1093 كلمة)، وعلى كلمات أطول أيضًا (عددها 5)"), "whole: agrees, the longer words said — " + right.slice(0, 160));
  check(right.includes("وليس برهانًا"), "still not called a proof");
  await context.close();
}
await Promise.all([run(390, "light"), run(390, "dark"), run(1366, "light"), run(1366, "dark")]);
await browser.close(); server.close();
console.log(checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

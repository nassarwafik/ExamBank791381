#!/usr/bin/env node
// EDU-11 (docs/enterprise-edu11-staged-help.md) — the staged help of the exam questions, in the book 899271b in real Chromium over the real API handlers.
//   npm run build && node scripts/check-staged-help-browser-edu11.mjs            (SHOTS=<dir> also writes screenshots)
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

// Every question page of the book, on a phone (390, touch, light) and a desktop (1366, dark): the help is closed at first, opens one stage at a
// press in the authored order, fits the page, and neither the page nor any answer of the server holds the worked solution before an answer.
// Two pages also give an answer: the solution then brings the notebook answer, the common mistake and the verification.
const DATA = path.join(ROOT, "api/src/data/learning-content/899271b"), HELPS = {}, plain = t => t.replace(/[\u2066-\u2069]/g, "");
const pagesOf = o => o.blocks ? [o] : Object.values(o).filter(v => v && typeof v === "object").flatMap(pagesOf);
for (const f of fs.readdirSync(DATA)) for (const p of pagesOf(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")))) {
  const b = p.blocks.find(x => x.guidedType === "staged-help");
  if (b) HELPS[p.id.slice("899271b-".length)] = [...b.steps.map(x => plain(x.text.map(t => t.text).join(""))), plain(b.config.why.text), plain(b.config.lesson.text)];
}
const ANSWER = { "m01-l02-p01": "الادّعاء غير صحيح. مثال مناقض", "m02-l04-p01": null, "m08-l04-p03": "الآلة تقارن بين العددين" };

async function run(width, theme, ids) {
  const at = width + " " + theme;
  const check = (ok, what) => { checks++; if (!ok) { failures++; console.log("✗", at, what); } };
  const context = await browser.newContext({ viewport: { width, height: 850 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: width < 768, hasTouch: width < 768, serviceWorkers: "block", locale: "ar" });
  await context.addInitScript(t => {
    if (location.protocol === "about:") return;
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
  }, token);
  const page = await context.newPage();
  page.on("pageerror", e => check(false, "page error " + e.message));
  let sent = "";
  page.on("response", async r => { if (r.url().includes("/api/")) sent += await r.text().catch(() => ""); });
  for (const id of ids) {
    const [hint, asked, plan, why, lesson] = HELPS[id];
    await page.goto(origin + "/#/learning/899271b/read/899271b-" + id);
    await page.reload();
    const help = page.locator(".learning-help");
    await help.waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const text = async () => plain(await help.innerText()).replace(/\s+/g, " "), has = async t => (await text()).includes(t.replace(/\s+/g, " "));
    check(await page.locator(".learning-help").count() === 1 && !(await has(hint)) && !(await has(plan)), id + ": closed at first");
    await help.getByRole("button", { name: "أعطني تلميحًا بسيطًا" }).click();
    check(await has(hint) && !(await has(asked)) && !(await has(plan)), id + ": the first stage alone");
    await help.getByRole("button", { name: "ماذا يطلب السؤال؟" }).click();
    check(await has(asked) && !(await has(plan)), id + ": the second stage");
    await help.getByRole("button", { name: "كيف أحلّ؟" }).click();
    check(await has(plan) && await has(why) && await has(lesson), id + ": the third stage, its reason and its lesson");
    await help.locator("summary").click();
    check(await help.getByText("ليس سلّم تصحيح رسميًّا").isVisible(), id + ": the self-assessment is called the book's");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    const cut = await help.evaluate(h => [...h.querySelectorAll("p, li, h4, button, summary")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => e.textContent.slice(0, 40)));
    check(cut.length === 0, id + ": cut " + cut.join("; "));
    if (SHOTS) await page.evaluate(() => document.querySelectorAll("body *").forEach(e => { if (/fixed|sticky/.test(getComputedStyle(e).position)) e.style.visibility = "hidden"; }));
    if (SHOTS && id in ANSWER) await help.locator("xpath=ancestor::*[contains(@class,'learning-activity')][1]").screenshot({ path: path.join(SHOTS, `${id}-help-${width}-${theme}.png`) });
    if (!ANSWER[id]) continue;
    check(!sent.includes("خطأ شائع:") && !plain(await page.locator("body").innerText()).includes(ANSWER[id]), id + ": the solution is not there before an answer");
    const q = page.locator(".learning-reader-practice").first();
    await q.getByRole("radio").nth(0).click();
    if (await q.getByRole("button", { name: /تحقّق|أرني/ }).count()) await q.getByRole("button", { name: /تحقّق|أرني/ }).first().click();
    await q.getByText("خطأ شائع:").waitFor({ timeout: 10000 });
    const solution = plain(await q.innerText());
    check(["الإجابة في دفتر الامتحان:", ANSWER[id], "كيف تتحقّق؟"].every(t => solution.includes(t)), id + ": the solution with its three parts");
    if (SHOTS) await q.screenshot({ path: path.join(SHOTS, `${id}-solution-${width}-${theme}.png`) });
  }
  await context.close();
}

const ids = Object.keys(HELPS), half = k => ids.filter((_, i) => i % 2 === k);
await Promise.all([[390, "light"], [1366, "dark"]].flatMap(([w, t]) => [0, 1].map(k => run(w, t, half(k)))));
await browser.close(); server.close();
console.log(ids.length + " pages with staged help; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

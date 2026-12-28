#!/usr/bin/env node
// EDU-07 (docs/enterprise-edu07-checks.md) — the short checks of the teaching pages in real Chromium over the real API handlers.
//   npm run build && node scripts/check-checks-browser-edu07.mjs            (SHOTS=<dir> also writes screenshots)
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

// Every check, on a phone (390, touch, light) and a desktop (1366, dark): nothing is wider than the page, and the learner's whole way works —
// a wrong answer (or an unfinished one) says so without showing the answer, the hint opens on request, a second answer is taken, and the right
// one gets its explanation. No key reaches the page before the answer.
import { CHECKS } from "./automata-course/checks.mjs";
const plain = s => s.replace(/[\u2066-\u2069]/g, "").trim();
const SHOW = ["m03-l03-p01", "m04-l02-p02", "m05-l02-p01", "m06-l02-p01", "m08-l01-p02"];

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
  for (const id of ids) {
    const q = CHECKS[id].question, why = plain(q.feedback.explanation).slice(0, 25), hint = plain(q.feedback.hints[0]).slice(0, 25);
    await page.goto(origin + "/#/learning/899271/read/899271-" + id);
    await page.reload();
    const card = page.locator(".learning-reader-practice").last();
    await card.waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const text = async () => plain(await card.innerText()), has = async s => (await text()).replace(/\s+/g, " ").includes(s.replace(/\s+/g, " "));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    check(!/undefined|\*\*|`/.test(await text()) && !(await has(hint)) && !(await has(why)), id + ": a mark, the hint or the explanation is visible before an answer");
    const send = async act => { const r = page.waitForResponse(r => r.request().method() === "POST", { timeout: 8000 }).catch(() => null); await act(); const x = await r; return x ? x.json() : null; };
    if (q.kind !== "multipleChoice" && q.kind !== "shortInput") { check((await card.getByRole("button").count()) > 0, id + ": nothing to answer with"); continue; }
    const give = async ok => q.kind === "multipleChoice" ? send(() => card.getByRole("radio").nth(q.options.findIndex(o => !!o.correct === ok)).click())
      : send(async () => { await card.getByRole("textbox").fill(ok ? q.answer : "99"); await card.getByRole("button", { name: /تحقّق/ }).click(); });
    const wrong = await give(false);
    check(wrong?.correct === false && !wrong.reveal && !wrong.feedback?.explanation, id + ": a wrong answer → " + JSON.stringify(wrong)?.slice(0, 160));
    await card.getByRole("button", { name: /تلميح/ }).click();
    check(await has(hint), id + ": the hint does not open");
    if (SHOTS && SHOW.includes(id)) await card.screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}-hint.png`) });
    const good = await give(true);
    check(good?.correct === true, id + ": the second answer → " + JSON.stringify(good)?.slice(0, 160));
    await page.waitForTimeout(50);
    check(await has(why), id + ": no explanation after the right answer");
    if (SHOTS && SHOW.includes(id)) await card.screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}-right.png`) });
  }
  await context.close();
}

const ids = Object.keys(CHECKS), half = k => ids.filter((_, i) => i % 2 === k);
await Promise.all([[390, "light"], [1366, "dark"]].flatMap(([w, t]) => [0, 1].map(k => run(w, t, half(k)))));
await browser.close(); server.close();
console.log(ids.length + " checks of the book; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

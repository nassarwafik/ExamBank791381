#!/usr/bin/env node
// EDU-05 (docs/enterprise-edu05-aa-lesson.md) — the reference lesson «الكلمات التي تحوي aa» in real Chromium, as a student does it.
//   npm run build && node scripts/check-lesson-aa-browser-edu05.mjs            (SHOTS=<dir> also writes screenshots)
// Four runs: 390 (touch) and 1366, light and dark. The built app runs over the real API handlers (browser-harness/learning-l8-api.cjs, in
// memory). Every build step is walked by keyboard or touch, one prediction wrong on purpose; the finished machine runs a word; the common
// mistake is compared. Checked at each state: no page wider than the screen, no console error of the page's own, buttons of 44px or more.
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
  const open = async (id, ready) => {
    await page.goto("about:blank");
    await page.goto(origin + "/#/learning/899271/read/" + id);
    await page.locator(ready).first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
  };
  const fits = async where => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, where + ": wider than the screen by " + over);
  };
  const shot = async (name, loc) => { if (SHOTS) await (loc ?? page).screenshot({ path: path.join(SHOTS, `${name}-${width}-${theme}.png`) }); };

  await open("899271-m03-l02-p03", ".learning-autobuild");
  const lab = page.locator(".learning-autobuild");
  const press = async loc => { if (width < 768) await loc.tap(); else { await loc.focus(); await page.keyboard.press("Enter"); } };
  const next = lab.getByRole("button", { name: "خطوة البناء التالية" });
  const states = () => lab.locator(".learning-autobuild-grid .learning-automaton-name").allTextContents();
  await fits("start");
  check((await states()).join() === "q0", "starts with q0 alone");
  await press(next); await press(next);
  check((await states()).join() === "q0,q1,q2", "three states after three steps");
  await press(next);
  check(await next.isDisabled(), "the next step waits for the prediction");
  await lab.scrollIntoViewIfNeeded(); await shot("ask", lab);
  const small = await lab.locator("button:visible, summary:visible").evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(e => e.textContent));
  check(small.length === 0, "small targets: " + small.join(" | "));
  const choice = s => lab.locator(".learning-autobuild-choices").getByRole("button", { name: s, exact: true });
  await press(choice("q0")); check((await lab.locator(".learning-automaton-verdict").first().textContent()).startsWith("✓"), "a right prediction");
  await press(next); await press(choice("q1"));
  check((await lab.locator(".learning-automaton-verdict").first().textContent()).startsWith("✗"), "a wrong prediction");
  await shot("wrong", lab); await fits("a wrong prediction");
  await press(next); await press(lab.getByRole("button", { name: "أظهر الجواب" }));
  await press(next);
  check((await lab.locator(".learning-autobuild-grid caption").textContent()).includes("لا سهم ناقص"), "complete at the end");
  await press(lab.getByRole("button", { name: "قارن مع الخطأ الشائع" }));
  check(await lab.locator("tr.is-different").count() === 3, "three words tell the mistake apart");
  await fits("the comparison"); await shot("done", lab);
  await press(lab.getByRole("button", { name: "aba", exact: true }));
  await press(lab.getByRole("button", { name: "النهاية", exact: true }));
  check((await lab.locator(".learning-autobuild-run").textContent()).includes("✗ الكلمة مرفوضة"), "aba is rejected by the machine built");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `page-${width}-${theme}.png`), fullPage: true });

  await open("899271-m03-l02-p04", ".learning-autodesign");
  await page.locator(".learning-autodesign").nth(1).waitFor({ timeout: 20000 });
  check(await page.locator(".learning-autodesign").count() === 2, "two machines to design");
  await fits("the design page");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `design-${width}-${theme}.png`), fullPage: true });
  await context.close();
}
await Promise.all([[390, "light"], [390, "dark"], [1366, "light"], [1366, "dark"]].map(([w, t]) => run(w, t).catch(e => { failures++; console.log("✗", w, t, String(e.message).split("\n")[0]); })));
await browser.close(); server.close();
console.log(checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

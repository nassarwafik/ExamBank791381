#!/usr/bin/env node
// EDU-06 (docs/enterprise-edu06-simulators.md) — the machine simulators of the books 899271 and 899271b in real Chromium over the real API handlers.
//   npm run build && node scripts/check-simulators-browser-edu06.mjs            (SHOTS=<dir> also writes screenshots)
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

// Every simulator of the two books, on a phone (390, touch, light) and a desktop (1366, dark): the run plays by itself when asked and pauses;
// its record opens a step; an NFA lists its paths; nothing widens the page and every target is large enough. Then reduced motion, once.
const PAGES = {};
const pagesOf = o => o.blocks ? [o] : Object.values(o).filter(v => v && typeof v === "object").flatMap(pagesOf);
for (const book of ["899271", "899271b"]) {
  const dir = path.join(ROOT, "api/src/data/learning-content", book);
  for (const f of fs.readdirSync(dir)) for (const p of pagesOf(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))) {
    const sims = p.blocks.filter(b => b.simulationType === "automaton-trace");
    if (sims.length) PAGES[p.id] = sims.map(b => ({ kind: b.config.automaton.kind, means: !!(b.config.meanings ?? b.config.automaton.stateLabels)?.[b.config.automaton.start] }));
  }
}
const SHOT = ["899271-m03-l02-p01", "899271-m05-l01-p01", "899271-m08-l02-p01", "899271-m10-l02-p01"];
let sims = 0;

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
    await page.goto(origin + "/#/learning/" + id.split("-")[0] + "/read/" + id);
    await page.reload();
    const all = page.locator(".learning-automaton:has(.learning-automaton-record)");
    await all.first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    for (let i = 0; i < PAGES[id].length; i++) {
      const { kind, means } = PAGES[id][i], sim = all.nth(i), name = id + " #" + (i + 1), counter = () => sim.locator(".learning-automaton-counter").innerText();
      await sim.waitFor({ timeout: 15000 });
      if (width === 390) sims++;
      const auto = sim.getByRole("button", { name: "تشغيل تلقائي" });
      if (motion === "reduce") {
        check(await auto.count() === 0, name + ": no automatic run with reduced motion");
        await sim.getByRole("button", { name: "الخطوة التالية" }).click();
        check(/\s2 \//.test(await counter()), name + ": the manual step");
        continue;
      }
      check(await sim.locator(".learning-automaton-meaning").count() === (means ? 1 : 0), name + ": the meaning of the state");
      await sim.getByRole("combobox", { name: "السرعة" }).selectOption({ label: "سريع" });
      const before = await counter();
      await auto.click();
      await page.waitForFunction(([e, b]) => e.innerText !== b, [await sim.locator(".learning-automaton-counter").elementHandle(), before], { timeout: 5000 });
      const pause = sim.getByRole("button", { name: "إيقاف مؤقت" });
      if (await pause.count()) await pause.click({ timeout: 400 }).catch(() => {});   // a run of two steps is already over
      const paused = await counter();
      if (i === 0) { await page.waitForTimeout(700); check(await counter() === paused, name + ": the pause holds"); }
      if (kind === "NFA") {
        await sim.getByText(/^المسارات الممكنة/).click();
        check(await sim.locator(".learning-automaton-paths li").first().isVisible(), name + ": the paths");
      }
      await sim.getByText(/^سجلّ التنفيذ/).click();
      await sim.getByRole("button", { name: "اذهب إلى الخطوة 1", exact: true }).click();
      check(/\s1 \//.test(await counter()), name + ": a row opens its step");
      const bad = await sim.evaluate(s => {
        const out = [];
        for (const e of s.querySelectorAll("button, select, summary")) { const r = e.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) out.push(e.textContent.slice(0, 20) + " " + Math.round(r.width) + "x" + Math.round(r.height)); }
        const box = s.getBoundingClientRect();
        for (const e of s.querySelectorAll(".learning-automaton-record, .learning-automaton-paths li, .learning-automaton-auto, .learning-automaton-meaning")) { const r = e.getBoundingClientRect(); if (r.left < box.left - 1 || r.right > box.right + 1) out.push("out of its box: " + e.className); }
        return out;
      });
      check(bad.length === 0, name + ": " + bad.slice(0, 4).join("; "));
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    if (SHOTS && SHOT.includes(id) && motion !== "reduce") {
      await page.evaluate(() => document.querySelectorAll("body *").forEach(e => { if (/fixed|sticky/.test(getComputedStyle(e).position)) e.style.visibility = "hidden"; }));
      await all.first().screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}.png`) });
    }
  }
  await context.close();
}

const ids = Object.keys(PAGES), half = k => ids.filter((_, i) => i % 2 === k);
await Promise.all([...[[390, "light"], [1366, "dark"]].flatMap(([w, t]) => [0, 1].map(k => run(w, t, half(k)))), run(390, "light", SHOT, "reduce")]);
await browser.close(); server.close();
console.log(ids.length + " pages, " + (sims - SHOT.reduce((n, id) => n + PAGES[id].length, 0)) + " simulators; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

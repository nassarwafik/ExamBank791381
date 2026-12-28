#!/usr/bin/env node
// EDU-12 (docs/enterprise-edu12-exam-figures.md) — the machine drawings of the exams, in the book 899271b in real Chromium over the real API handlers.
//   npm run build && node scripts/check-exam-figures-browser-edu12.mjs            (SHOTS=<dir> also writes screenshots)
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

// Every figure of the book, on a phone (390, touch, light) and a desktop (1366, dark): it is drawn under the exam's image, fits the page, no
// word is over a state or another word, a state lights its own arrows, and the zoom enlarges the drawing inside its own box.
const DATA = path.join(ROOT, "api/src/data/learning-content/899271b"), FIGS = {};
const pagesOf = o => o.blocks ? [o] : Object.values(o).filter(v => v && typeof v === "object").flatMap(pagesOf);
for (const f of fs.readdirSync(DATA)) for (const p of pagesOf(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")))) {
  const b = p.blocks.find(x => x.interactionType === "machine-figure");
  if (b) FIGS[p.id.slice("899271b-".length)] = b.config.figure;
}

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
    const f = FIGS[id];
    await page.goto(origin + "/#/learning/899271b/read/899271b-" + id);
    await page.reload();
    const fig = page.getByTestId("machine-figure");
    await fig.waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    await fig.scrollIntoViewIfNeeded();
    const svg = fig.locator("svg.learning-automaton-svg");
    const bad = await svg.evaluate(s => {
      const V = s.getBoundingClientRect(), out = [], k = V.width / s.viewBox.baseVal.width;
      const T = [...s.querySelectorAll("text.learning-automaton-label")].flatMap(t => [...t.children].map(e => [e.textContent, e.getBoundingClientRect()]));
      const S = [...s.querySelectorAll(".learning-automaton-state")].map(g => [g.querySelector(".learning-automaton-name").textContent, g.querySelector("circle").getBoundingClientRect()]);
      const hit = (r, q, m) => Math.min(r.right, q.right) - Math.max(r.left, q.left) > m && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 5 * k;
      T.forEach(([a, r], i) => {
        if (r.left < V.left - 1 || r.right > V.right + 1 || r.top < V.top - 1 || r.bottom > V.bottom + 1) out.push("cut: " + a);
        for (const [b, q] of T.slice(i + 1)) if (hit(r, q, 2)) out.push(a + " over " + b);
        for (const [b, q] of S) if (hit(r, q, 6 * k)) out.push(a + " over state " + b);
      });
      // a word on an arrow that is not its own (each arrow sampled along its path)
      for (const g of s.querySelectorAll(".learning-automaton-arrow")) {
        const d = g.querySelector("path"), m = d.getScreenCTM(), own = [...g.querySelectorAll("tspan")].map(e => e.textContent), n = d.getTotalLength();
        for (const [a, r] of T) {
          let on = 0;
          for (let i = 0; i <= n; i += 3) { const p = d.getPointAtLength(i).matrixTransform(m); if (p.x > r.left + 3 * k && p.x < r.right - 3 * k && p.y > r.top + 4 * k && p.y < r.bottom - 4 * k) on++; }
          if (on > 1) out.push(a + (own.includes(a) ? " on its arrow" : " on the arrow of " + own[0]));
        }
      }
      return out;
    });
    check(bad.length === 0, id + ": " + bad.slice(0, 6).join("; "));
    check(await svg.locator(".learning-automaton-state").count() === f.states.length && await svg.locator(".learning-automaton-arrow").count() === f.edges.length, id + ": the states or the arrows are not all drawn");
    if (SHOTS) await fig.locator("xpath=ancestor::*[contains(@class,'learning-activity')][1]").screenshot({ path: path.join(SHOTS, `${id}-${width}-${theme}.png`) });
    for (const q of f.states) {
      await fig.getByRole("button", { name: q, exact: true }).click();
      const mine = f.edges.filter(e => e[0] === q).length;
      check(await svg.locator(".learning-automaton-arrow.is-used").count() === mine && await fig.locator("details li").count() === mine, id + ": the arrows of " + q);
    }
    const w = await svg.evaluate(s => s.getBoundingClientRect().width);
    await fig.getByRole("button", { name: "تكبير" }).click();
    check(await svg.evaluate(s => s.getBoundingClientRect().width) > w * 1.2, id + ": the zoom");
    check(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, id + ": the zoom widened the page");
    if (SHOTS && id === "m08-l04-p01") await page.screenshot({ path: path.join(SHOTS, `${id}-page-${width}-${theme}.png`), fullPage: true });
  }
  await context.close();
}

const ids = Object.keys(FIGS), half = k => ids.filter((_, i) => i % 2 === k);
await Promise.all([[390, "light"], [1366, "dark"]].flatMap(([w, t]) => [0, 1].map(k => run(w, t, half(k)))));
await browser.close(); server.close();
console.log(ids.length + " exam figures; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

#!/usr/bin/env node
// EDU-04 (docs/enterprise-edu04-visuals.md) — the figures of the teaching pages in real Chromium over the real API handlers.
//   npm run build && node scripts/check-figures-browser-edu04.mjs            (SHOTS=<dir> also writes screenshots)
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

// Every figure of the book (this phase drew them all with one set of marks), on a phone (390, touch, light) and a desktop (1366, dark): it is drawn (not «قيد الإعداد»), named for a screen
// reader, inside the page, and its words are readable: none cut, none over another, none under 9 CSS px on the phone.
const plain = s => s.replace(/[\u2066-\u2069]/g, "").trim();
const DATA = path.join(ROOT, "api/src/data/learning-content/899271"), STAR_PAGE_ID = "m07-l02-p11", ALTS = {};
const pagesOf = o => o.blocks ? [o] : Object.values(o).filter(v => v && typeof v === "object").flatMap(pagesOf);
for (const f of fs.readdirSync(DATA)) for (const p of pagesOf(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")))) {
  const alts = p.blocks.filter(b => b.type === "visual").map(b => b.alt);
  if (alts.length) ALTS[p.id.slice("899271-".length)] = alts;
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
    await page.goto(origin + "/#/learning/899271/read/899271-" + id);
    await page.reload();
    await page.locator("svg.eb-visual").first().waitFor({ timeout: 25000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, id + ": wider than the screen by " + over);
    check(!(await page.locator("body").innerText()).includes("قيد الإعداد"), id + ": a figure is not drawn");
    const names = (await page.locator("svg.eb-visual").evaluateAll(l => l.map(e => e.getAttribute("aria-label")))).map(plain);
    for (const [k, alt] of ALTS[id].entries()) {
      const at = names.findIndex(n => n.startsWith(plain(alt)));
      check(at >= 0, id + ": figure " + (k + 1) + " is missing: " + names.join(" | ").slice(0, 120));
      if (at < 0) continue;
      const svg = page.locator("svg.eb-visual").nth(at);
      await svg.scrollIntoViewIfNeeded();
      const bad = await svg.evaluate(s => {
        const V = s.getBoundingClientRect(), T = [...s.querySelectorAll("text")].filter(e => e.textContent.trim()).map(e => [e.textContent, e.getBoundingClientRect(), parseFloat(getComputedStyle(e).fontSize) * V.width / s.viewBox.baseVal.width]), out = [];
        T.forEach(([a, r, px], i) => {
          if (r.left < V.left || r.right > V.right || r.top < V.top || r.bottom > V.bottom) out.push("cut: " + a);
          if (px < 9) out.push("small " + px.toFixed(1) + ": " + a);
          for (const [b, q] of T.slice(i + 1)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 5) out.push(a + " over " + b);
        });
        return out;
      });
      check(bad.length === 0, id + " figure " + (k + 1) + ": " + bad.slice(0, 4).join("; "));
      if (SHOTS) await svg.locator("xpath=ancestor::figure[1]").screenshot({ path: path.join(SHOTS, `${id}-v${k + 1}-${width}-${theme}.png`) });
    }
    if (SHOTS && id === STAR_PAGE_ID) await page.screenshot({ path: path.join(SHOTS, `${id}-page-${width}-${theme}.png`), fullPage: true });
  }
  await context.close();
}

const ids = Object.keys(ALTS), half = k => ids.filter((_, i) => i % 2 === k);
await Promise.all([[390, "light"], [1366, "dark"]].flatMap(([w, t]) => [0, 1].map(k => run(w, t, half(k)))));
await browser.close(); server.close();
console.log(ids.length + " pages with figures; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

#!/usr/bin/env node
// EDU-01 (docs/enterprise-edu01-accuracy.md §4) — the REAL order of the notation on every page of 899271 and 899271b, in Chromium.
//   npm run build && node scripts/check-notation-browser-edu01.mjs [widths, default 390,1366]
// Each page is opened from the built app over the real API handlers (browser-harness/learning-l8-api.cjs, in memory). For every token of
// the page's text that holds two Latin letters / digits or more, the first one must be painted to the LEFT of the last one. (A range of
// numbers «6–8» is written from right to left in an Arabic sentence, on purpose.) EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §4): a
// short run of notation (an isolated run or an inline left-to-right piece of up to 24 characters, such as «(q0, p0)») must be painted on ONE
// line (a span or a code of its own, or a run between LRI and PDI) — broken, its parenthesis was shown reversed on a phone. Exit 1 on a reversed token, a broken short run, a page that does not open,
// or a page wider than the screen.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.resolve(process.env.DIST ?? path.join(ROOT, "dist"));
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

const pages = [];
for (const c of ["899271", "899271b"]) {
  const dir = path.join(ROOT, "api/src/data/learning-content", c);
  for (const f of fs.readdirSync(dir).filter(x => /-m\d+\.json$/.test(x)).sort())
    for (const l of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).lessons) for (const p of l.pages) pages.push({ c, id: p.id });
}

/** In the page: the tokens painted in the wrong order, and how much wider than the screen the page is. */
function measure() {
  const reversed = [];
  const walker = document.createTreeWalker(document.querySelector(".learning-reader-page"), NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement.closest("svg")) continue;
    for (const m of n.data.matchAll(/[^\s\u0600-\u06ff\u00ab\u00bb():.\u2066\u2069]+/g)) {
      const at = [...m[0].matchAll(/[0-9A-Za-z]/g)].map(x => m.index + x.index);
      if (at.length < 2 || /^\w+\u2013\w+$/.test(m[0])) continue;
      const box = i => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); return r.getBoundingClientRect(); };
      const a = box(at[0]), b = box(at.at(-1));
      if (a.width && b.width && Math.abs(a.y - b.y) < 4 && a.x > b.x) reversed.push(m[0]);
    }
  }
  // EDU-17 — a short run on more than one line
  const broken = [];
  const lines = rects => new Set([...rects].filter(r => r.width > 0.5 && r.height > 0.5).map(r => Math.round(r.top))).size;
  const root = document.querySelector(".learning-reader-page");
  const runs = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = runs.nextNode(); n; n = runs.nextNode()) {
    if (n.parentElement.closest("svg")) continue;
    for (const m of n.data.matchAll(/\u2066([^\u2066\u2069]*)\u2069/g)) {
      if ([...m[1]].length > 24 || !/\s/.test(m[1].trim())) continue;
      const r = document.createRange(); r.setStart(n, m.index + 1); r.setEnd(n, m.index + 1 + m[1].length);
      if (lines(r.getClientRects()) > 1) broken.push(m[1]);
    }
  }
  for (const el of root.querySelectorAll(":is(code, span, bdi)[dir=ltr]")) {
    const t = el.textContent ?? "";
    if ([...t].length <= 24 && /\s/.test(t.trim()) && lines(el.getClientRects()) > 1) broken.push(t);
  }
  const de = document.documentElement;
  return { reversed, broken, overflow: de.scrollWidth - de.clientWidth };
}

const browser = await chromium.launch();
let failures = 0;
const widths = (process.argv[2] ?? "390,1366").split(",").map(Number);
await Promise.all(widths.map(async width => {
  const queue = [...pages];
  let bad = 0;
  await Promise.all([1, 2, 3].map(async () => {
    const context = await browser.newContext({ viewport: { width, height: 850 }, isMobile: width < 768, hasTouch: width < 1024, serviceWorkers: "block", locale: "ar" });
    await context.addInitScript(t => {
      if (location.protocol === "about:") return;
      sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
    }, token);
    const page = await context.newPage();
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        await page.goto("about:blank");
        await page.goto(origin + "/#/learning/" + p.c + "/read/" + p.id);
        await page.locator(".learning-reader-page").first().waitFor({ timeout: 20000 });
        await page.waitForFunction(() => !document.querySelector(".learning-reader-page [aria-busy=true]"), null, { timeout: 8000 }).catch(() => {});
        const r = await page.evaluate(measure);
        if (r.reversed.length || r.broken.length || r.overflow > 0) {
          bad++;
          console.log("✗", width, p.id, r.reversed.join(" "), r.broken.length ? "broken: " + r.broken.join(" | ") : "", r.overflow > 0 ? "overflow " + r.overflow : "");
        }
      } catch (e) { bad++; console.log("✗", width, p.id, String(e.message).split("\n")[0]); }
    }
    await context.close();
  }));
  failures += bad;
  console.log(width + "px: " + pages.length + " pages, " + bad + " with a fault");
}));
await browser.close();
server.close();
process.exit(failures ? 1 : 0);

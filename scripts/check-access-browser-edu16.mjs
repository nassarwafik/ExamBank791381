#!/usr/bin/env node
// EDU-16 (docs/enterprise-edu16-access.md) — every page of the books 899271 and 899271b in real Chromium over the real API handlers, at six
// widths and at a 200% zoom; then the simulators by keyboard and with reduced motion.
//   npm run build && node scripts/check-access-browser-edu16.mjs                (SHARD=0/2 a part of the pages; SHOTS=<dir> screenshots)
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

const [SHARD, SHARDS] = (process.env.SHARD ?? "0/1").split("/").map(Number);
const PAGES = [];
const pagesOf = o => o.blocks ? [o] : Object.values(o).filter(v => v && typeof v === "object").flatMap(pagesOf);
for (const book of ["899271", "899271b"]) {
  const dir = path.join(ROOT, "api/src/data/learning-content", book);
  for (const f of fs.readdirSync(dir)) for (const p of pagesOf(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))) PAGES.push({ id: p.id, title: p.title, kinds: p.blocks.filter(b => b.simulationType === "automaton-trace").map(b => b.config.automaton.kind) });
}
const MINE = PAGES.filter((_, i) => i % SHARDS === SHARD);
const check = (ok, what) => { checks++; if (!ok) { failures++; console.log("✗", what); } };

async function open({ width, theme, motion = "reduce" }) {
  const touch = width < 768;
  const context = await browser.newContext({ viewport: { width, height: 850 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: touch, hasTouch: touch, serviceWorkers: "block", locale: "ar", reducedMotion: motion });
  await context.addInitScript(t => {
    if (location.protocol === "about:") return;
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
  }, token);
  const page = await context.newPage();
  page.on("pageerror", e => check(false, "page error " + e.message));
  return { page, go: async p => {
    await page.goto(origin + "/#/learning/" + p.id.split("-")[0] + "/read/" + p.id);
    await page.reload();   // a new hash alone keeps the page that is open
    await page.waitForFunction(title => {
      const clean = s => s.replace(/[\u2066\u2069`\s]/g, ""), h = document.getElementById("learning-reader-page-title");
      return h && clean(h.textContent).includes(clean(title)) && document.querySelector(".learning-reader-block");
    }, p.title, { timeout: 25000 });
    await page.waitForFunction(() => { const n = document.querySelectorAll("main *").length, same = window.__n === n; window.__n = n; return same; }, null, { polling: 200, timeout: 10000 });
    await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
  } };
}

/** What a reader could not see: the page wider than the screen, a thing off it that no scroll reaches, or a text cut without a scroll. */
const unseen = () => {
  const out = new Set(), wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (wide > 0) out.add("the page is wider by " + wide);
  const scrolls = e => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
  for (const e of document.querySelectorAll(".learning-reader-pagebody *")) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (s.visibility === "hidden" || r.width < 2 || r.height < 2 || s.position === "fixed") continue;
    const name = "." + String(e.className.baseVal ?? e.className ?? "").split(" ")[0] || e.tagName;
    if ((r.left < -1 || r.right > innerWidth + 1) && !scrolls(e)) out.add("off the screen: " + name);
    if (!e.children.length && e.textContent.trim() && s.overflowX === "hidden" && e.scrollWidth > e.clientWidth + 1) out.add("cut: " + name);
  }
  // the word that names the top of the stack stays inside its simulator
  for (const t of document.querySelectorAll(".learning-automaton-toptag")) {
    const r = t.getBoundingClientRect(), box = t.closest(".learning-automaton").getBoundingClientRect(), draw = t.closest(".learning-automaton").querySelector(".learning-automaton-canvas").getBoundingClientRect();
    if (r.left < box.left - 1 || r.right > box.right + 1) out.add("«القمة» outside its simulator");
    if (r.left < draw.right - 1 && r.right > draw.left + 1 && r.top < draw.bottom - 1 && r.bottom > draw.top + 1) out.add("«القمة» on the drawing");
  }
  return [...out];
};

// 640 CSS px is a 1280 px window at a 200% zoom
async function widths(first, theme, list) {
  const { page, go } = await open({ width: first, theme });
  for (const p of MINE) {
    await page.setViewportSize({ width: first, height: 850 });
    await go(p);
    for (const width of list) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(50);
      const seen = await page.evaluate(unseen);
      check(!seen.length, width + " " + theme + " " + p.id + ": " + seen.join("; "));
    }
    if (SHOTS && ["899271-m08-l02-p01", "899271b-m08-l04-p03"].includes(p.id)) {
      await page.setViewportSize({ width: first, height: 850 });
      const box = page.locator(".learning-automaton-stack, .learning-choice").first();
      if (await box.count()) { await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SHOTS, p.id + "-" + first + "-" + theme + ".png") }); }
    }
  }
}

// by keyboard: one simulator of each kind; its buttons are reached in order with Tab, each shows where it is, and Enter runs the step
async function keyboard() {
  const { page, go } = await open({ width: 1366, theme: "light" });
  for (const kind of ["DFA", "NFA", "PDA", "TM"]) {
    const p = PAGES.find(x => x.kinds.includes(kind));
    check(!!p, "a simulator of the kind " + kind);
    if (!p) continue;
    await go(p);
    const sim = page.locator(".learning-automaton:has(.learning-automaton-record)").nth(p.kinds.indexOf(kind));
    await sim.locator("input").first().focus();
    const reached = [];
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const at = await sim.evaluate(root => {
        const e = document.activeElement;
        if (!root.contains(e)) return null;
        const s = getComputedStyle(e);
        return { name: (e.getAttribute("aria-label") ?? e.innerText ?? "").trim(), ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== "none", next: /الخطوة التالية/.test(e.innerText ?? "") };
      });
      if (!at) break;
      check(at.ring, kind + ": the focus is seen on «" + at.name.slice(0, 30) + "»");
      reached.push(at.name);
      if (at.next) {
        const before = await sim.locator(".learning-automaton-counter").innerText();
        await page.keyboard.press("Enter");
        check(await sim.locator(".learning-automaton-counter").innerText() !== before, kind + ": Enter moves one step");
      }
    }
    check(reached.some(n => /الخطوة التالية/.test(n)) && reached.some(n => /سجلّ التنفيذ/.test(n)), kind + ": Tab reaches the steps and the record (" + reached.join(" | ").slice(0, 200) + ")");
    check(await sim.locator("[aria-live], [role=status]").count() > 0, kind + ": the step is announced");
  }
}

await Promise.all([widths(1366, "dark", [768, 1024, 1366, 1920]), widths(390, "light", [360, 390, 640]), SHARD === 0 ? keyboard() : null]);
await browser.close(); server.close();
console.log(`${MINE.length} pages; ${checks} checks, ${failures} failed`);
process.exit(failures ? 1 : 0);

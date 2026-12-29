#!/usr/bin/env node
// CS5 — the C# books (899371, 899371b) in a REAL Chromium on the production build, next to the REAL API in process
// (browser-harness/learning-l8-api.cjs). Certification only; it needs no Docker and no .NET.
//   node scripts/check-cs-books-browser.mjs <courseId> [--axe id,id] [--shots id,id] [--sweep regex] [--reveal id]
//   --sweep  every page whose id matches, at each width: no page overflow, no error, no block that fell back to its unavailable text
//   --reveal a question page of 899371b: no program in any answer of the API before the last question is answered, then the solution (SHOT_DIR: its picture)
//   --axe    these pages at each width, light and dark: axe-core (WCAG 2.1 A/AA) and, on touch widths, 44 px targets in the page
// Tools: the global `playwright`, AXE_CORE_DIR; WIDTHS (default 360,768,1366,1920); SHOT_DIR receives screenshots.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [CID = "899371", ...rest] = process.argv.slice(2), arg = n => rest[rest.indexOf("--" + n) + 1], has = n => rest.includes("--" + n);
const WIDTHS = (process.env.WIDTHS || "360,768,1366,1920").split(",").map(Number);
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }
require(path.join(root, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {} }), token = api.teacherToken();
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) { let body = ""; req.on("data", c => { body += c; }); req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, body); res.writeHead(r.status, r.headers); res.end(r.body || ""); }); return; }
  let full = path.resolve(dist, "." + decodeURIComponent(u.pathname));
  if (!full.startsWith(dist + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) full = path.join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch();
const failures = [], fail = w => { failures.push(w); console.log("  ✗ " + w); };
const all = fs.readdirSync(path.join(root, "api/src/data/learning-content", CID)).sort().flatMap(f => JSON.parse(fs.readFileSync(path.join(root, "api/src/data/learning-content", CID, f), "utf8")).lessons.flatMap(l => l.pages.map(p => p.id)));
async function session(width, theme = "light") {
  const touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height: touch ? 900 : 1000 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(([t, th]) => {
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
    localStorage.setItem("eb.learning.readingSettings.v1", JSON.stringify({ size: 2, spacing: 1, theme: th }));
  }, [token, theme]);
  const page = await ctx.newPage();
  page.on("pageerror", e => fail("page error " + width + ": " + e.message));
  return { ctx, page };
}
const open = async (page, id) => { await page.goto(origin + "/#/learning/" + CID + "/read/" + id); await page.reload(); await page.locator(".learning-reader-page").first().waitFor({ timeout: 15000 }); await page.evaluate(() => document.fonts.ready.then(() => new Promise(r => setTimeout(r, 150)))); };
const overflowing = page => page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, bad: [...document.querySelectorAll(".learning-reader-page *")].filter(e => /غير متوفر/.test(e.textContent) && !e.children.length).map(e => e.textContent.slice(0, 80)) }));
if (has("sweep")) {
  const list = all.filter(id => new RegExp(arg("sweep")).test(id));
  const jobs = WIDTHS.flatMap(w => list.map(id => [w, id])); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    let s = null, at = 0;
    while (next < jobs.length) {
      const [w, id] = jobs[next++];
      if (at !== w) { await s?.ctx.close(); s = await session(w); at = w; }
      try { await open(s.page, id); } catch (e) { fail(id + " " + w + ": " + e.message.split("\n")[0]); continue; }
      const r = await overflowing(s.page);
      if (r.over > 0) fail(id + " " + w + "px: overflow " + r.over + "px");
      if (r.bad.length) fail(id + " " + w + "px: " + r.bad.join(" / "));
    }
    await s?.ctx.close();
  }));
  console.log(`swept ${list.length} pages at ${WIDTHS.join(", ")} px`);
}
if (has("axe")) {
  const axeSource = fs.readFileSync(createRequire(path.join(process.env.AXE_CORE_DIR || root, "package.json")).resolve("axe-core/axe.min.js"), "utf8");
  const jobs = WIDTHS.flatMap(w => ["light", "dark"].map(t => [w, t])); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) {
    const [w, theme] = jobs[next++], { ctx, page } = await session(w, theme);
    for (const id of arg("axe").split(",")) {
      await open(page, id);
      await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== "running"), null, { timeout: 5000 }).catch(() => {});
      await page.evaluate(axeSource + "\n;0");
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map(x => x.id + " ×" + x.nodes.length + " " + x.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")));
      if (v.length) fail(id + " " + w + "px " + theme + ": " + v.join("; "));
      if (w < 1000) { const small = await page.evaluate(() => [...document.querySelectorAll(".learning-reader-page button, .learning-reader-page select, .learning-reader-page input:not([type=radio]):not([type=checkbox])")].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map(b => (b.textContent.trim() || b.className) + " " + Math.round(b.getBoundingClientRect().width) + "×" + Math.round(b.getBoundingClientRect().height))); if (small.length) fail(id + " " + w + "px " + theme + ": small targets " + [...new Set(small)].slice(0, 6).join("; ")); }
    }
    await ctx.close();
  } }));
  console.log("axe done");
}
if (has("reveal")) for (const w of WIDTHS) {
  const { ctx, page } = await session(w), seen = [];
  page.on("response", async r => { if (r.url().includes("/api/")) seen.push(await r.text().catch(() => "")); });
  await open(page, arg("reveal"));
  await page.waitForTimeout(500);
  if (!seen.some(t => t.includes(arg("reveal")))) fail(w + "px: the page's body was not seen");
  if (seen.some(t => t.includes("static void Main") || t.includes("```"))) fail(w + "px: a program reached the browser before the answer");
  const last = page.locator(".learning-reader-practice").last();
  await last.getByRole("radio").first().click();
  try { await page.locator(".learning-reader-solution pre").first().waitFor({ timeout: 8000 }); } catch { fail(w + "px: no solution after the last answer"); }
  const r = await overflowing(page);
  if (r.over > 0) fail(w + "px: overflow with the solution open " + r.over + "px");
  if (process.env.SHOT_DIR) await page.locator(".learning-reader-solution").screenshot({ path: path.join(process.env.SHOT_DIR, "reveal-" + w + ".png") });
  console.log(w + "px: solution shown, " + await page.locator(".learning-reader-solution pre").count() + " program(s), " + await page.locator(".learning-reader-cases li").count() + " case(s)");
  await ctx.close();
}
if (has("shots")) for (const w of WIDTHS) {
  const { ctx, page } = await session(w);
  for (const id of arg("shots").split(",")) { await open(page, id); await page.screenshot({ path: path.join(process.env.SHOT_DIR, id + "-" + w + ".png"), fullPage: true }); }
  await ctx.close();
}
await browser.close(); server.close();
console.log(failures.length ? failures.length + " check(s) failed" : "all checks passed");
process.exit(failures.length ? 1 : 0);

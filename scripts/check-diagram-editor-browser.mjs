#!/usr/bin/env node
// DG17 (docs/enterprise-diagram-editor-design.md §30) — «محرّر المخططات» in a REAL Chromium on the production build, inside the book reader
// of 791381 next to the REAL API in process (browser-harness/learning-l8-api.cjs). Certification only. At 1280 and at 390 (touch):
//   • the book's tool bar opens the diagram editor;
//   • «نماذج جاهزة» lists a card per project, each with its picture drawn; a template opens in place of the drawing, «افحص المخطط»
//     finds nothing in it, and one «تراجع» takes it back — for every kind the editor offers;
//   • the building plan's palette offers the bed, which is added, turned and resized from the keyboard-free buttons;
//   • no page error, no horizontal scroll of the page.
//
// Tools are measuring instruments, not project dependencies: PLAYWRIGHT_CORE_DIR (or the global `playwright`), CHROMIUM_PATH.
// SHOT_DIR (optional) receives screenshots. Exit 1 when a check fails, 2 when a tool or the build is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = require("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }

require(path.join(root, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const CID = "791381";
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {} });
const teacherToken = api.teacherToken();
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) {
    let body = ""; req.on("data", c => { body += c; });
    req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, body); res.writeHead(r.status, r.headers); res.end(r.body); });
    return;
  }
  let full = path.resolve(dist, "." + decodeURIComponent(u.pathname));
  if (!full.startsWith(dist + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) full = path.join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });

const failures = [];
const check = (ok, what) => { console.log((ok ? "  ✓ " : "  ✗ ") + what); if (!ok) failures.push(what); return ok; };
const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name + ".png") }); };
const index = JSON.parse(fs.readFileSync(path.join(root, "api/src/data/learning-pages", CID + ".json"), "utf8"));
const firstPage = Object.values(index.modules)[0][0];

for (const [label, viewport, touch] of [["1280", { width: 1280, height: 900 }, false], ["390", { width: 390, height: 844 }, true]]) {
  console.log("viewport " + label);
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(t => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم"); }, teacherToken);
  const page = await ctx.newPage();
  page.on("pageerror", e => failures.push("page error: " + e.message));
  await page.goto(origin + "/#/learning/" + CID + "/read/" + firstPage);
  await page.reload();
  await page.locator(".learning-reader-page").first().waitFor({ timeout: 20000 });
  await page.getByTestId("student-tools-button").click();
  await page.getByRole("button", { name: "محرّر المخططات" }).click();
  const ed = page.getByTestId("diagram-editor");
  await ed.waitFor({ timeout: 20000 });
  const fullscreen = page.getByTestId("tool-panel-diagramEditor").getByTestId("tool-fullscreen");
  if (await fullscreen.count()) await fullscreen.click();
  const kinds = await ed.getByTestId("diagram-kind").locator("option").evaluateAll(os => os.map(o => o.value));
  check(kinds.length === 14, "fourteen kinds offered (" + kinds.length + ")");
  const nodesOnSheet = () => ed.getByTestId("diagram-canvas").locator("[data-node]").count();
  let allOpened = true, allClean = true, allUndone = true, allThumbs = true;
  for (const kind of kinds) {
    await ed.getByTestId("diagram-kind").selectOption(kind);
    const before = await nodesOnSheet();
    await ed.getByTestId("diagram-templates").click();
    const panel = ed.getByTestId("diagram-templates-panel");
    const cards = panel.locator(".dgm-tpl-card");
    const n = await cards.count();
    if (n !== 5) { check(false, kind + ": five template cards (" + n + ")"); allThumbs = false; }
    for (let i = 0; i < n; i++) if (!(await cards.nth(i).locator(".dgm-tpl-thumb [data-node]").count())) allThumbs = false;
    await cards.nth(n - 1).click();   // the last project (the hotel): the newest templates
    const opened = await nodesOnSheet();
    if (opened < 4) { allOpened = false; console.log("    " + kind + ": opened " + opened + " components"); }
    await ed.getByTestId("diagram-check").click();
    const verdict = (await ed.getByTestId("diagram-check-panel").locator(".dgm-check-sum").textContent()).trim();
    if (!verdict.startsWith("✓")) { allClean = false; console.log("    " + kind + ": " + verdict); }
    await ed.getByTestId("diagram-check").click();
    await ed.getByRole("button", { name: /تراجع/ }).first().click();
    if (await nodesOnSheet() !== before) allUndone = false;
  }
  check(allThumbs, "every kind lists five templates, each card with its picture drawn");
  check(allOpened, "a template opens in place of the drawing, in every kind");
  check(allClean, "«افحص المخطط» finds nothing in the opened templates");
  check(allUndone, "one «تراجع» takes the template back, in every kind");
  if (label === "1280") await shot(page, "dg17-templates-" + label);
  // the building plan's bed
  await ed.getByTestId("diagram-kind").selectOption("floorPlan");
  await ed.getByTestId("diagram-templates").click();
  await shot(page, "dg17-panel-" + label);
  await ed.getByTestId("diagram-templates").click();
  const beforeBed = await nodesOnSheet();
  await ed.getByTestId("diagram-add-bed").click();
  check(await nodesOnSheet() === beforeBed + 1, "the bed is added from the palette");
  await ed.getByTestId("diagram-turn-90").click();
  check(await ed.getByTestId("diagram-turn-90").getAttribute("aria-checked") === "true", "the bed turns");
  check(await ed.getByTestId("diagram-canvas").locator('[data-handle="resize"]').count() === 1, "the bed shows its resize corner");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, "no horizontal scroll (" + overflow + "px)");
  await shot(page, "dg17-bed-" + label);
  await ctx.close();
}

await browser.close();
server.close();
if (failures.length) { console.error("\n" + failures.length + " check(s) failed:\n  " + failures.join("\n  ")); process.exit(1); }
console.log("\nall checks passed");

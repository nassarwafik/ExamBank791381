#!/usr/bin/env node
// BNET3/BNET4 (docs/enterprise-bnet-excellence.md) — the networks exams (791381b) in real Chromium over the real API handlers: the staged help, the
// enlarged drawing, the drawing beside the solution, and no solution in the browser before an answer.
//   npm run build && node scripts/check-bagrut-net-browser-bnet4.mjs     (PART=1/4 a quarter; SHOTS=<dir> SHOW=<page ids> write screenshots)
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

// Every question page of the book (PART=1/4 … 4/4 runs a quarter): on a phone (390, touch, light) and a desktop (1366, dark).
const DATA = path.join(ROOT, "api/src/data/learning-content/791381b"), PAGES = [], plain = t => t.replace(/[\u2066-\u2069]/g, "").replace(/\s+/g, " ");
for (const f of fs.readdirSync(DATA).sort()) for (const l of JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).lessons) for (const p of l.pages) {
  const help = p.blocks.find(b => b.guidedType === "staged-help"), first = p.blocks.find(b => b.type === "practice");
  if (help) PAGES.push({ id: p.id, help: [...help.config.stages, help.config.why].map(x => plain(x.text)), drawing: p.blocks.find(b => b.type === "diagram" && b.zoom), kind: first.question.kind, waits: p.blocks.some(b => b.reviewAfter), sole: p.blocks.filter(b => b.type === "practice").length === 1 });
}
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const mine = PAGES.filter((_, i) => i % parts === part - 1);
const SHOW = new Set((process.env.SHOW ?? "").split(",").filter(Boolean));

async function run(width, theme) {
  const context = await browser.newContext({ viewport: { width, height: 850 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: width < 768, hasTouch: width < 768, serviceWorkers: "block", locale: "ar" });
  await context.addInitScript(([t, th]) => {
    if (location.protocol === "about:") return;
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم");
    document.addEventListener("DOMContentLoaded", () => document.documentElement.setAttribute("data-theme", th));
  }, [token, theme]);
  const page = await context.newPage();
  let id = "";
  const check = (ok, what) => { checks++; if (!ok) { failures++; console.log("✗", width, theme, id, what); } };
  page.on("pageerror", e => check(false, "page error " + e.message));
  let sent = "";
  page.on("response", async r => { if (r.url().includes("/api/learning-content")) sent += await r.text().catch(() => ""); });
  for (const p of mine) {
    id = p.id;
    await page.goto("about:blank");
    await page.goto(origin + "/#/learning/791381b/read/" + id);
    const help = page.locator(".learning-help");
    await help.waitFor({ timeout: 30000 });
    const has = async t => plain(await help.innerText()).includes(t);
    check(await help.count() === 1 && !(await has(p.help[0])), "the help is closed at first");
    for (const [k, name] of ["أعطني تلميحًا بسيطًا", "ماذا يطلب السؤال؟", "كيف أحلّ؟"].entries()) {
      await help.getByRole("button", { name }).click();
      check(await has(p.help[k]) && (k === 2 || !(await has(p.help[k + 1]))), "stage " + (k + 1) + " alone");
    }
    check(await has(p.help[3]), "the reason with the third stage");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, "wider than the screen by " + over);
    const cut = await page.locator(".learning-reader-main").evaluate(h => [...h.querySelectorAll("p, li, h4, button, summary")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && getComputedStyle(e).overflowX !== "auto").map(e => e.textContent.slice(0, 40)));
    check(cut.length === 0, "cut: " + cut.join("; "));
    if (p.drawing) {
      await page.getByRole("button", { name: "تكبير الرسم" }).first().waitFor({ timeout: 15000 });   // the plain picture stands there until the figure's code arrives
      const img = page.locator(".learning-reader-figure img").first();
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(e => e.complete || new Promise(r => { e.onload = r; }));
      check(await img.evaluate(e => e.naturalWidth) >= 480, "the drawing is loaded");
      await page.getByRole("button", { name: "تكبير الرسم" }).first().click();
      const box = page.locator(".learning-reader-zoombox"), big = await box.locator("img").boundingBox(), frame = await box.boundingBox();
      check(big.width > frame.width * 1.4, "the enlarged drawing is wider than its box");
      if (SHOTS && SHOW.has(id)) await page.screenshot({ path: path.join(SHOTS, `${id}-zoom-${width}.png`) });
      await page.keyboard.press("Escape");
      await box.waitFor({ state: "detached" });
    }
    check(!/خطأ شائع: |كيف تتحقّق؟ |"explanation"/.test(sent), "a solution was sent before an answer");
    if (SHOTS && SHOW.has(id)) await page.screenshot({ path: path.join(SHOTS, `${id}-page-${width}.png`), fullPage: true });
    if (p.waits) check(await page.locator(".learning-reader-practice-reviewlink").count() === 0, "the link to a similar question is shown before the answer");
    if (!["multipleChoice", "trueFalse"].includes(p.kind)) continue;
    const q = page.locator(".learning-reader-practice").first();
    await q.getByRole("radio").first().click();
    if (await q.getByRole("button", { name: /تحقّق|أرني/ }).count()) await q.getByRole("button", { name: /تحقّق|أرني/ }).first().click();
    await q.locator(".learning-reader-practice-feedback, [class*=feedback]").first().waitFor({ timeout: 15000 });
    if (p.waits && p.sole) check(await page.locator(".learning-reader-practice-reviewlink").waitFor({ timeout: 5000 }).then(() => true, () => false), "the link to a similar question after the answer");
    if (p.drawing) {
      const again = page.getByText("اعرض رسم السؤال هنا").first();
      await again.waitFor({ timeout: 5000 });
      await again.click();
      check(await page.locator(".learning-reader-recall[open] img").first().waitFor({ timeout: 5000 }).then(() => true, () => false), "the drawing is shown again under the answer");
    }
    if (SHOTS && SHOW.has(id)) await q.screenshot({ path: path.join(SHOTS, `${id}-solution-${width}.png`) });
  }
  await context.close();
}

await Promise.all([run(390, "light"), run(1366, "dark")]);
await browser.close(); server.close();
console.log("part " + part + "/" + parts + ": " + mine.length + " of " + PAGES.length + " question pages; " + checks + " checks, " + failures + " failed");
process.exit(failures ? 1 : 0);

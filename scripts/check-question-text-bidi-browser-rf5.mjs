#!/usr/bin/env node
// Review fix 5 (#963, RF5-963-2) — real-Chromium certification of the line direction of the teacher's read-only question text
// (browser-harness/question-text-bidi-rf5.*: the real QuestionTextBlock in the five teacher views' markup, production stylesheets,
// RTL page). For every view, at 360, 768 and 1366 px, light and dark, it reads the DRAWN position of characters (Range client rects):
//   - a command or code line ("(config)# …" in the visible paragraph; "| include up" and "|| vlan == 20)" in the continuation note)
//     reads left to right: its leading "(" / "|" lies left of its first Latin letter, and its last character right of it;
//   - an Arabic line reads right to left: its first character lies right of its last.
// Inherited RTL breaks the first rule (the leading operator is drawn right of the words); happy-dom lays nothing out, so only a browser
// shows it. Certification only; screenshots in HARNESS_OUT/shots. Exit 1 when a check fails, 2 when a tool is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-question-text-bidi-rf5"));
const shots = path.join(out, "shots");
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok: !!ok, detail }); console.log((ok ? "PASS" : "FAIL") + " " + name + (detail ? " — " + detail : "")); };
let chromium;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }

fs.rmSync(out, { recursive: true, force: true });
await build({ configFile: path.join(root, "vite.config.ts"), root, logLevel: "warn", publicDir: false, build: { outDir: out, emptyOutDir: true, rollupOptions: { input: path.join(root, "browser-harness/question-text-bidi-rf5.html") } } });
fs.mkdirSync(shots, { recursive: true });
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };
const server = http.createServer((req, res) => {
  // the production fonts (src/fonts.css → /fonts/*.woff2) come from public/, as the site serves them: the measured layout uses them
  const u = new URL(req.url, "http://localhost"), base = u.pathname.startsWith("/fonts/") ? path.join(root, "public") : out;
  const full = path.resolve(base, "." + decodeURIComponent(u.pathname));
  if (!full.startsWith(base + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(full).pipe(res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const PAGE = "http://127.0.0.1:" + server.address().port + "/browser-harness/question-text-bidi-rf5.html";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
const errors = [];
const VIEWS = ["builder", "availability", "import", "review", "analytics"];
// [the line, its kind, which paragraph: the visible one or the continuation note]
const LINES = [
  ["اكتب الأمر الذي يعرض المنافذ العاملة:", "arabic", "visible"],
  ["(config)# show ip interface brief", "code", "visible"],
  ["ثم أجب عن السؤال التالي.", "arabic", "visible"],
  ["| include up", "code", "note"],
  ["|| vlan == 20)", "code", "note"],
  ["اشرح الناتج.", "arabic", "note"],
];

try {
  for (const width of [360, 768, 1366]) for (const theme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(String(e)));
    page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(PAGE, { waitUntil: "networkidle" });
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
    await page.waitForSelector('[data-view="analytics"] p');
    await page.evaluate(() => document.fonts.ready);
    const tag = width + "px " + theme;
    check(tag + ": the page is RTL, in the production Arabic font", await page.evaluate(() => getComputedStyle(document.body).direction === "rtl" && [...document.fonts].some(f => /Plex Sans Arabic/i.test(f.family) && f.status === "loaded")));
    for (const view of VIEWS) {
      const got = await page.evaluate(({ view, lines }) => {
        const sec = document.querySelector('[data-view="' + view + '"]');
        const visible = [...sec.querySelectorAll("p")].find(p => !p.closest('[role="note"]'));
        const note = [...sec.querySelectorAll('[role="note"] p')].pop();
        const x = (node, i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); const b = r.getBoundingClientRect(); return b.left + b.width / 2; };
        return lines.map(([line, kind, where]) => {
          const p = where === "visible" ? visible : note, node = p?.firstChild;
          const at = node ? node.data.indexOf(line) : -1;
          if (at < 0) return { line, missing: true };
          const latin = line.search(/[A-Za-z]/);
          return { line, kind, first: x(node, at), last: x(node, at + line.length - 1), latin: latin < 0 ? null : x(node, at + latin), bidi: getComputedStyle(p).unicodeBidi };
        });
      }, { view, lines: LINES });
      for (const g of got) {
        if (g.missing) { check(tag + " " + view + ": line present «" + g.line + "»", false); continue; }
        const detail = "first " + g.first.toFixed(1) + ", " + (g.latin === null ? "" : "first Latin " + g.latin.toFixed(1) + ", ") + "last " + g.last.toFixed(1) + ", unicode-bidi " + g.bidi;
        if (g.kind === "code") check(tag + " " + view + ": «" + g.line + "» reads left to right", g.first < g.latin && g.latin < g.last, detail);
        else check(tag + " " + view + ": «" + g.line + "» reads right to left", g.first > g.last, detail);
      }
    }
    await page.screenshot({ path: path.join(shots, "rf5-" + width + "-" + theme + ".png"), fullPage: true });
    await ctx.close();
  }
  check("no page error or console error", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
const failed = checks.filter(c => !c.ok);
fs.writeFileSync(path.join(out, "result.json"), JSON.stringify({ passed: checks.length - failed.length, failed: failed.length, checks }, null, 2));
console.log((failed.length ? "FAILED " : "PASSED ") + (checks.length - failed.length) + "/" + checks.length);
process.exit(failed.length ? 1 : 0);

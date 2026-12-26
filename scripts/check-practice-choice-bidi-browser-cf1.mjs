#!/usr/bin/env node
// CF1 (docs/enterprise-content-fixes-cf1.md §3, CA-07) — real-Chromium certification of the direction of the reader's choice texts
// (browser-harness/practice-choice-bidi-cf1.*: the real PracticeBlockView with StructuredPracticeInput, production and reader
// stylesheets, RTL page, the books' own blocks). At 390 px (phone), 834 px (tablet) and 1440 px (desktop) it reads the DRAWN position
// of the characters of every choice text (Range client rects), in the three ways the reader mounts a block (interactive, static,
// reveal — after a wrong pick):
//   - every text the content audit lists (no Arabic letter, a leading or trailing mark: «Switch#», «-12», «int sum = 0;», «[0, 1]»,
//     «2 + 3 + 4») reads LEFT TO RIGHT: its first character lies left of the last character on its line, and its last right of the
//     first on its line. There must be exactly 41 of them (4 in 791381, 9 in 791381s, 28 in 899371);
//   - every other text with no Arabic letter, and a C-like statement with an Arabic string («Console.WriteLine("أدخل عمرك:");»), reads
//     left to right too;
//   - every Arabic choice — including the controls that BEGIN with a Latin term («PAN — شبكة شخصية», «ping و ipconfig») — reads RIGHT
//     TO LEFT: its first character lies right of its last.
// Inherited RTL breaks the first rule («12-», «#Switch»); a bare dir="auto" breaks the first rule for texts with no strong letter and
// the last rule for the controls. happy-dom lays nothing out, so only a browser shows it. Also: no horizontal overflow. Certification
// only; screenshots in HARNESS_OUT/shots. Exit 1 when a check fails, 2 when a tool is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-practice-choice-bidi-cf1"));
const shots = path.join(out, "shots");
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok: !!ok, detail }); if (!ok || process.env.VERBOSE) console.log((ok ? "PASS" : "FAIL") + " " + name + (detail ? " — " + detail : "")); };
let chromium;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }

fs.rmSync(out, { recursive: true, force: true });
await build({ configFile: path.join(root, "vite.config.ts"), root, logLevel: "warn", publicDir: false, build: { outDir: out, emptyOutDir: true, rollupOptions: { input: path.join(root, "browser-harness/practice-choice-bidi-cf1.html") } } });
fs.mkdirSync(shots, { recursive: true });
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost"), base = u.pathname.startsWith("/fonts/") ? path.join(root, "public") : out;
  const full = path.resolve(base, "." + decodeURIComponent(u.pathname));
  if (!full.startsWith(base + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(full).pipe(res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const PAGE = "http://127.0.0.1:" + server.address().port + "/browser-harness/practice-choice-bidi-cf1.html";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
const errors = [];
const record = { sizes: {} };

// In the page: every choice text of every section, where Chromium draws it. The audit's rule (CA1 bidiopts) is applied to the text.
function measure() {
  const ARABIC = /[\u0600-\u06FF]/;
  const audit = t => !/[\u2066-\u2069]/.test(t) && ((!/[A-Za-z\u0600-\u06FF]/.test(t) && /[0-9]/.test(t) && /\s[-+*/=<>]\s|[[\](){}]/.test(t))
    || (!ARABIC.test(t) && /[A-Za-z0-9]/.test(t) && (/^[[({\-+*=<>#]/.test(t) || /[-+*=<>#;]$/.test(t))));
  const expected = t => (!ARABIC.test(t) || /^[A-Za-z_][\s\S]*;\s*$/.test(t) ? "ltr" : "rtl");
  const at = (node, i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); const b = r.getClientRects()[0] || r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height }; };
  const rows = [];
  for (const sec of document.querySelectorAll("section[data-block]")) {
    const texts = JSON.parse(sec.dataset.texts || "[]");
    const walker = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
    const nodes = []; for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
    for (const t of texts) {
      let seen = 0, hidden = 0;
      const idx = [...t].map((_, i) => i).filter(i => !/\s/.test(t[i]));
      if (idx.length < 2) continue;                                  // one character has no order to read
      for (const node of nodes.filter(n => n.data === t)) {
        // a right-hand term of a matching question lives in a native <select>, drawn by the system: not measurable here
        if (node.parentElement.closest("select, option") || !node.parentElement.getClientRects().length) { hidden += 1; continue; }
        const pos = idx.map(i => ({ i, ...at(node, i) }));
        const line = p => pos.filter(q => Math.abs(q.y - p.y) < Math.max(4, p.h / 2));
        const first = pos[0], last = pos[pos.length - 1];
        const headLine = line(first), tailLine = line(last);
        const k = headLine[headLine.length - 1], j = tailLine[0];
        // A line's piece tells the text's direction only if it holds a letter of that direction: the last line of an Arabic choice
        // may hold only its closing Latin word («ping و | ipconfig»), which reads left to right inside the right-to-left text.
        const tells = (a, b) => expected(t) === "ltr" || ARABIC.test(t.slice(a, b + 1));
        const head = k.i > first.i && tells(first.i, k.i) ? (k.x > first.x ? "ltr" : "rtl") : null;
        const tail = j.i < last.i && tells(j.i, last.i) ? (last.x > j.x ? "ltr" : "rtl") : null;
        seen += 1;
        rows.push({ block: sec.dataset.block, course: sec.dataset.course, mode: sec.dataset.mode, text: t, audit: audit(t), expected: expected(t), head, tail,
          dir: node.parentElement.closest("[dir]")?.getAttribute("dir") ?? null, tag: node.parentElement.tagName.toLowerCase() });
      }
      if (!seen && !hidden && sec.dataset.mode === "interactive") rows.push({ block: sec.dataset.block, course: sec.dataset.course, mode: sec.dataset.mode, text: t, missing: true, audit: audit(t), expected: expected(t) });
    }
  }
  return { rows, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, rtl: getComputedStyle(document.body).direction === "rtl" };
}

try {
  for (const [label, width, touch] of [["phone", 390, true], ["tablet", 834, true], ["desktop", 1440, false]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(String(e)));
    page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(PAGE, { waitUntil: "networkidle" });
    await page.waitForSelector("section[data-block] .learning-reader-practice");
    await page.evaluate(() => document.fonts.ready);
    // Reveal mode: pick a WRONG option of every multiple-choice block (the harness names its index), so the verdict line shows the
    // right option. Each section carries its block's choice texts (options, items, left / right terms) in data-texts.
    for (const sec of await page.locator('section[data-mode="reveal"][data-wrong]').all()) await sec.locator('[role="radio"]').nth(Number(await sec.getAttribute("data-wrong"))).click();
    const m = await page.evaluate(measure);
    const tag = label + " " + width + "px";
    check(tag + ": the page is RTL", m.rtl);
    check(tag + ": no horizontal overflow", m.overflow <= 0, "overflow " + m.overflow + " px");
    const auditTexts = new Map();
    for (const r of m.rows) {
      if (r.audit) auditTexts.set(r.block + "\u0000" + r.text, r.course);
      if (r.missing) { check(tag + " " + r.block + " [" + r.mode + "]: «" + r.text + "» is drawn", false); continue; }
      const dirs = [r.head, r.tail].filter(Boolean);
      const ok = dirs.length > 0 && dirs.every(d => d === r.expected);
      check(tag + " " + r.block + " [" + r.mode + "] «" + r.text + "» reads " + (r.expected === "ltr" ? "left to right" : "right to left") + (r.audit ? " (audit)" : ""),
        ok, "head " + r.head + ", tail " + r.tail + ", nearest dir " + r.dir + ", in <" + r.tag + ">");
    }
    const perCourse = {}; for (const c of auditTexts.values()) perCourse[c] = (perCourse[c] || 0) + 1;
    check(tag + ": the 41 audit texts are all measured (791381 4, 791381s 9, 899371 28)", auditTexts.size === 41 && perCourse["791381"] === 4 && perCourse["791381s"] === 9 && perCourse["899371"] === 28, JSON.stringify(perCourse));
    const controls = m.rows.filter(r => !r.missing && r.expected === "rtl" && /^[A-Za-z]/.test(r.text));
    check(tag + ": Arabic choices that begin with a Latin term are measured (controls)", controls.length >= 6, controls.length + " occurrences");
    record.sizes[label] = { width, rows: m.rows.length, audit: auditTexts.size, perCourse, overflow: m.overflow, failed: m.rows.filter(r => !r.missing && ![r.head, r.tail].filter(Boolean).every(d => d === r.expected)).length };
    for (const id of ["m03-l01-p04-q2", "m15-l02-p01-q06", "m01-l04-p02-q06", "m01-l04-p02-q08", "m02-l04-p02-q10", "m01-l02-p01-q2"]) {
      const sec = page.locator('section[data-block="' + id + '"][data-mode="interactive"]');
      await sec.screenshot({ path: path.join(shots, label + "-" + id + ".png") });
    }
    await ctx.close();
  }
  check("no page error or console error", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
const failed = checks.filter(c => !c.ok);
fs.writeFileSync(path.join(out, "result.json"), JSON.stringify({ passed: checks.length - failed.length, failed: failed.length, record, checks }, null, 2));
console.log(JSON.stringify(record.sizes));
console.log((failed.length ? "FAILED " : "PASSED ") + (checks.length - failed.length) + "/" + checks.length);
process.exit(failed.length ? 1 : 0);

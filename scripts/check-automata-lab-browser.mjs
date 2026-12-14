#!/usr/bin/env node
// AUTO-A4 (docs/enterprise-automata-lab-a4.md) — «مختبر الآلات» in REAL Chromium: a production-mode build of
// browser-harness/automata-lab.html (the 899271 book's own tool bar), served same-origin. Proves, on a desktop (1280) and a phone (390):
//   • «الأدوات» → «مختبر الآلات» opens the lab (its own chunk), with no page error and nothing fetched from another origin;
//   • the DFA example: «أضف حالة مصيدة» is not needed (complete), many words run, «لغة آلتي» lists the words;
//   • the push-down example: its rows in the course's notation, the run of «aabb» step by step to «الكلمة مقبولة», the stack drawn;
//   • the Turing machine example: its tape drawn;
//   • on the phone the page never scrolls sideways (the tables scroll inside their own frame); the desktop panel fills the screen;
//   • AUTO-S1 — in full screen on the desktop the lab is a studio: the drawing beside the panel, a real divider drag, a real double-click;
//   • AUTO-S2 — a word runs step by step on the studio's drawing editor itself, and an edit of the machine ends the run;
//   • AUTO-S3/S4 — the drawing's size (a click still lands under the pointer), «لائم الرسم», a check's state chosen on the drawing;
//   • AUTO-S6 — S5's contrast and arrow order in EVERY drawing editor: the stacked layout and the book's activity, measured;
//   • AUTO-S7 — the desktop's whole journey once more in the DARK look (the app's own stored choice), so each of those measures is taken
//     in both looks; every drawing on a page measured whole (states, rings, arrows at 3:1 on their sheet; names and labels at 4.5:1 on
//     what is behind them) — the lab, the book's activity, the exam's questions (student, teacher, review); and
//     browser-harness/automata-exam-paper.html: the question on the exam's PAPER, once per presentation preset and per exam theme —
//     a light island that stays light in a dark page;
//   • AUTO-S5 — the polish, measured: the drawing's lines at 3:1, «←» at the left, names kept whole, 1366×768 / 1280×720 / 1024×768;
//   • AUTO-A7 — browser-harness/automata-design.html, a book «صمّم الآلة» exercise beside the book's tool bar: on the desktop the lab's
//     drawing editor in the activity (real double-clicks and an arrow drag; the exercise's 3-state limit holds), «فحص سريع لآلتك», and
//     «افتح في مختبر الآلات» opening the tool bar's lab with a copy; on the phone the table only, and the same hand-over;
//   • AUTO-A8 — browser-harness/automaton-question.html, the exam question «تصميم أوتومات»: the student's renderer (desktop: real
//     double-clicks within the question's 3-state limit and an arrow drag; the saved answer is the machine only) and the teacher's editor
//     (the reference built with the table is written to the private key); on the phone the table only and no sideways scroll.
//   • AUTO-B1 (§35) — on that page a book SIMULATOR too: «افتح في مختبر الآلات» under it opens the tool bar's lab with the simulator's
//     machine (a copy: an edit there leaves the simulator as it was) and its example words ready in «كلمات كثيرة»; the same for a
//     Turing machine's simulator, and for the push-down «صمّم الآلة» exercise (the learner's own machine);
//   • AUTO-B2 (§36) — on that page a task of the book with no simulator: «ابنِها في مختبر الآلات» (in the reader's own activity frame) opens
//     the lab on the task's EMPTY machine (kind and alphabet); a machine being built in the lab stays when the button is pressed again —
//     the empty one is offered, and taken only by its own press;
//   • AUTO-J1 (§34) — «ملف» in the book's lab: REAL downloads — machine.json, and machine.png, a sound PNG the browser decodes that carries
//     that same text (its chunks' CRCs checked by Node's own zlib) — the picture opened again as the machine through the real file
//     chooser, a refused file, and the studio's «ملف» menu inside the window with the tool bar still one row;
//   • the fix of §38 — «افتح من ملف…» in the studio while the browser LEAVES ITS OWN FULL SCREEN for the file window (as a browser does
//     when a page opens that window): the lab stays the studio, filling the window, and the file chosen — a JSON file, then a picture —
//     is the machine on the drawing;
//   node scripts/check-automata-lab-browser.mjs     (env: PLAYWRIGHT_CORE_DIR, CHROMIUM_PATH, optional HARNESS_OUT, SHOT_DIR)
// In CI: .github/workflows/automata-lab-browser.yml (§32). HARNESS_OUT is emptied and removed here; SHOT_DIR (an existing folder) keeps the pictures.
import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.env.HARNESS_OUT || path.join(os.tmpdir(), "harness-automata-lab"));
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core");

await build({ configFile: path.join(root, "vite.config.ts"), root, logLevel: "warn", build: { outDir: out, emptyOutDir: true, manifest: false, rollupOptions: { input: { lab: path.join(root, "browser-harness/automata-lab.html"), design: path.join(root, "browser-harness/automata-design.html"), question: path.join(root, "browser-harness/automaton-question.html"), machineQuestion: path.join(root, "browser-harness/machine-question.html"), machineTrace: path.join(root, "browser-harness/machine-trace.html"), examPaper: path.join(root, "browser-harness/automata-exam-paper.html") } } } });

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/favicon.ico") { res.writeHead(204); res.end(); return; }   // the browser's own request (as check-code-editor-browser.mjs)
  const file = path.join(out, p);
  if (!file.startsWith(out) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
let failures = 0;
const check = (ok, what) => { console.log((ok ? "  ✓ " : "  ✗ ") + what); if (!ok) failures++; };

// AUTO-J1 (§34) — a file the lab handed to the browser: a real download, read from where the browser put it.
const downloaded = async (page, press) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), press()]); return { name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) }; };
/** The symbols on the arrows, in a picture the lab saved (owner report 2026-12-11: the picture showed none). For every arrow's label of the
 *  drawing that was saved (the lab's `.lab-drawing svg`): its place in the picture, and how many of the picture's pixels there have the label's own
 *  ink (its computed fill). A label painted over by its halo has none. Returns [{ text, ink, area }], or null when the picture is not read. */
/** The background of a picture the lab saved (found 2026-12-11: it covered a part of the picture only, the rest see-through). The picture's
 *  edge, pixel by pixel: how many of its pixels are see-through, and whether the four corners have the one colour. null: not read. */
const pictureEdge = (page, pngBytes) => page.evaluate(async b64 => {
  try {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: "image/png" }));
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, at = (x, y) => (y * c.width + x) * 4;
    let clear = 0, edge = 0;
    for (let x = 0; x < c.width; x++) for (const y of [0, c.height - 1]) { edge++; if (d[at(x, y) + 3] < 255) clear++; }
    for (let y = 0; y < c.height; y++) for (const x of [0, c.width - 1]) { edge++; if (d[at(x, y) + 3] < 255) clear++; }
    const corners = [[0, 0], [c.width - 1, 0], [0, c.height - 1], [c.width - 1, c.height - 1]].map(([x, y]) => [...d.subarray(at(x, y), at(x, y) + 4)].join(","));
    return { clear, edge, oneColour: new Set(corners).size === 1, corner: corners[0] };
  } catch { return null; }
}, pngBytes.toString("base64"));
const labelInk = (lab, pngBytes) => lab.locator(".lab-drawing svg").first().evaluate(async (svg, b64) => {
  let bmp; try { bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: "image/png" })); } catch { return null; }
  const canvas = document.createElement("canvas"); canvas.width = bmp.width; canvas.height = bmp.height;
  const ctx = canvas.getContext("2d"); ctx.drawImage(bmp, 0, 0);
  const vb = svg.viewBox.baseVal, k = bmp.width / vb.width;
  return [...svg.querySelectorAll(".learning-automaton-label")].map(t => {
    const b = t.getBBox(), rgb = (getComputedStyle(t).fill.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const x = Math.max(0, Math.floor((b.x - vb.x) * k)), y = Math.max(0, Math.floor((b.y - vb.y) * k));
    const w = Math.max(1, Math.min(bmp.width - x, Math.ceil(b.width * k))), h = Math.max(1, Math.min(bmp.height - y, Math.ceil(b.height * k)));
    const d = ctx.getImageData(x, y, w, h).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 60) ink++;
    return { text: t.textContent, ink, area: w * h };
  });
}, pngBytes.toString("base64"));
/** A PNG's chunks in order — null when the signature, a length or a chunk's CRC (computed here by Node's zlib) is wrong. */
const pngChunks = b => {
  if (b.length < 20 || !b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null;
  const chunks = [];
  for (let at = 8; at < b.length;) {
    if (at + 12 > b.length) return null;
    const length = b.readUInt32BE(at);
    if (at + 12 + length > b.length || zlib.crc32(b.subarray(at + 4, at + 8 + length)) !== b.readUInt32BE(at + 8 + length)) return null;
    chunks.push({ type: b.subarray(at + 4, at + 8).toString("latin1"), data: b.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }
  return chunks;
};
/** The machine's text a lab picture carries ("" when none): the iTXt chunk named by the lab's format, uncompressed. */
const carriedText = chunks => { const c = (chunks || []).find(x => x.type === "iTXt" && x.data.subarray(0, 23).equals(Buffer.from("exambank-automaton\0\0\0\0\0", "latin1"))); return c ? c.data.subarray(23).toString("utf8") : ""; };

// AUTO-S6 (§31) — a drawing editor's look, measured: every state at rest (and every accept ring) against the sheet it is drawn on,
// and where the arrows that move a state stand. The same measure in the lab's stacked layout and in the book's activity.
const editorLook = sheet => sheet.evaluate(async el => {
  await Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {})));   // a state just left by the choice is still changing colour (160 ms): measure the colour it rests in
  const rgb = c => { const m = /rgba?\(([^)]+)\)/.exec(c); return m ? m[1].split(/[,\s/]+/).filter(Boolean).map(Number) : null; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  let bg = null;
  for (let e = el.querySelector("svg"); e && !bg; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && (c[3] === undefined || c[3] === 1)) bg = c; }
  bg = bg || [255, 255, 255];
  const lines = [...el.querySelectorAll(".learning-automaton-state:not(.is-active) .learning-automaton-circle, .learning-automaton-state:not(.is-active) .learning-automaton-ring")];
  const root = el.closest(".alab-canvas"), x = l => root.querySelector('.alab-nudge [aria-label="' + l + '"]').getBoundingClientRect().x;
  return { count: lines.length, rings: lines.filter(c => c.classList.contains("learning-automaton-ring")).length, least: Math.min(...lines.map(c => ratio(rgb(getComputedStyle(c).stroke), bg))), leftFirst: x("يسارًا") < x("يمينًا") };
});
// AUTO-S7 (§33) — EVERY automaton drawing under an element, measured whole, in whatever look the page is in. A drawing's lines (a state's
// circle, an accept state's second ring, an arrow — at rest or lit) against the sheet they are drawn on: 3:1 (WCAG 1.4.11). Its words
// against what is behind them — a state's name on its own circle's fill, a label on the sheet: 4.5:1 (WCAG 1.4.3). The colours are the
// computed ones, read once every transition of the drawing has ended. Also: the scheme each sheet is in, and how many are a dark ground.
const drawingsLook = root => root.evaluate(async el => {
  await Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {})));
  const rgb = c => { const m = /rgba?\(([^)]+)\)/.exec(c); return m ? m[1].split(/[,\s/]+/).filter(Boolean).map(Number) : null; };
  const solid = c => !!c && (c[3] === undefined || c[3] === 1);
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const out = { drawings: 0, lines: 0, rest: 0, rings: 0, words: 0, leastLine: Infinity, leastWord: Infinity, worst: "", dark: 0, schemes: [] };
  for (const svg of el.querySelectorAll("svg")) {
    if (!svg.querySelector(".learning-automaton-state")) continue;
    let sheet = null;
    for (let e = svg; e && !sheet; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (solid(c)) sheet = c; }
    sheet = sheet || [255, 255, 255];
    out.drawings++;
    if (lum(sheet) < 0.2) out.dark++;
    const scheme = getComputedStyle(svg).colorScheme; if (!out.schemes.includes(scheme)) out.schemes.push(scheme);
    const where = svg.closest("[data-paper]")?.getAttribute("data-paper") || svg.closest("[data-testid]")?.getAttribute("data-testid") || "drawing";
    for (const line of svg.querySelectorAll(".learning-automaton-circle, .learning-automaton-ring, .learning-automaton-edge")) {
      const c = rgb(getComputedStyle(line).stroke); if (!c || c[3] === 0) continue;
      const r = ratio(c, sheet), cls = line.getAttribute("class").split(" ")[0].replace("learning-automaton-", ""), lit = !!line.closest(".learning-automaton-state.is-active");
      out.lines++; if (!lit && cls === "circle") out.rest++; if (cls === "ring") out.rings++;
      if (r < out.leastLine) { out.leastLine = r; if (r < 3) out.worst = where + ": " + cls + (lit ? " (lit)" : "") + " " + r.toFixed(2); }
    }
    for (const word of svg.querySelectorAll("text.learning-automaton-name, text.learning-automaton-label, text.learning-automaton-statelabel")) {
      const c = rgb(getComputedStyle(word).fill); if (!c || c[3] === 0 || !word.textContent.trim()) continue;
      const own = word.classList.contains("learning-automaton-name") ? word.closest(".learning-automaton-state")?.querySelector(".learning-automaton-circle") : null;
      const fill = own ? rgb(getComputedStyle(own).fill) : null, behind = solid(fill) ? fill : sheet;
      const r = ratio(c, behind);
      out.words++;
      if (r < out.leastWord) { out.leastWord = r; if (r < 4.5 && !out.worst) out.worst = where + ": «" + word.textContent.trim() + "» " + r.toFixed(2); }
    }
  }
  return out;
});
const lookOk = l => l.drawings > 0 && l.lines > 0 && l.leastLine >= 3 && (l.words === 0 || l.leastWord >= 4.5);
const lookSays = l => l.drawings + " drawing(s): " + l.lines + " lines, the least " + (l.lines ? l.leastLine.toFixed(2) : "—") + "; " + l.words + " words, the least " + (l.words ? l.leastWord.toFixed(2) : "—") + (l.worst ? "; " + l.worst : "");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
// the phone is a real phone: a touch screen, a coarse pointer (so no drawing editor), not a narrow desktop window with a mouse
// AUTO-S7 (§33) — the desktop's journey runs twice: in the light look, then in the dark one. The dark look is the app's own: the stored
// choice (src/ui/themePreference.ts) is in place before the page opens, and the page applies it as the app does. Every check of the
// journey holds in both; the measures of colour (a drawing's lines and words, the divider's grip) are so taken in both.
let shots = process.env.SHOT_DIR;
for (const [name, viewport, touch, theme] of [["desktop", { width: 1280, height: 900 }, false, "light"], ["phone", { width: 390, height: 844 }, true, "light"], ["desktop", { width: 1280, height: 900 }, false, "dark"]]) {
  console.log(name + " " + viewport.width + "×" + viewport.height + (theme === "dark" ? " — the dark look" : ""));
  shots = process.env.SHOT_DIR && (theme === "dark" ? path.join(process.env.SHOT_DIR, "dark") : process.env.SHOT_DIR);
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const dark = theme === "dark";
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  if (dark) await ctx.addInitScript(() => { try { localStorage.setItem("examBankTheme", "dark"); } catch { /* the page then stays light, and the check of its look fails */ } });
  const page = await ctx.newPage();
  // the look the page is really in: the attribute the app sets, the scheme the tokens read, and the lightness of the page's own ground
  const pageLook = () => page.evaluate(() => {
    let ground = null;
    for (const e of [document.body, document.documentElement]) { const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(e).backgroundColor), c = m && m[1].split(/[,\s/]+/).filter(Boolean).map(Number); if (c && !ground && (c[3] === undefined || c[3] === 1)) ground = c; }
    return { attr: document.documentElement.getAttribute("data-theme"), scheme: getComputedStyle(document.documentElement).colorScheme, ground: ground ? ground.slice(0, 3).join(",") : "none", groundDark: !!ground && (ground[0] + ground[1] + ground[2]) / 3 < 80 };
  });
  const inLook = async where => { const l = await pageLook(); check(l.attr === theme && l.scheme === theme && l.groundDark === dark, where + ": the page is in the " + theme + " look (data-theme " + l.attr + ", colour scheme " + l.scheme + ", ground " + l.ground + ")"); };
  const whole = async (where, root, need = {}) => { const l = await drawingsLook(root);
    check(lookOk(l) && l.drawings >= (need.drawings || 1) && l.rest >= (need.rest || 0) && l.rings >= (need.rings || 0) && l.dark === (dark ? l.drawings : 0),
      where + (dark ? " (dark)" : "") + ": every drawing whole — lines 3:1 or more on the sheet, words 4.5:1 or more — " + lookSays(l) + (dark ? "; " + l.dark + " on a dark sheet" : "")); return l; };
  const errors = [], foreign = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  // (AUTO-J1: a `blob:` address of this very origin is the page's own memory — the picture being drawn, a file handed to the download — not a fetch)
  page.on("request", r => { if (!r.url().startsWith(origin) && !r.url().startsWith("blob:" + origin + "/")) foreign.push(r.url()); });
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + new URL(r.url()).pathname); });
  await page.goto(origin + "/browser-harness/automata-lab.html");
  await page.getByTestId("student-tools-button").click();
  await page.getByRole("button", { name: "مختبر الآلات" }).click();
  const lab = page.getByTestId("tool-automataLab");
  await lab.waitFor({ timeout: 20000 });
  check(true, "«مختبر الآلات» opens from the book's tool bar");
  await inLook("the book's page");
  const section = re => lab.locator("section").filter({ has: page.getByRole("heading", { name: re }) });
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  // the DFA example
  await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
  check(/✓ الأوتومات كامل/.test(await section(/الفحوص/).innerText()), "the DFA example is complete (the course's check)");
  await whole("the lab, stacked, the DFA example", lab, { rings: 1 });
  await lab.getByLabel(/^الكلمات/).fill("ε a aa ab bab");
  await lab.getByRole("button", { name: "شغّل الكل" }).click();
  const rows = await section(/كلمات كثيرة/).locator("tbody tr").allInnerTexts();
  check(rows.map(r => r.replace(/\s+/g, " ").trim()).join(" | ") === "ε ✓ تُقبل | a ✗ تُرفض | aa ✓ تُقبل | ab ✗ تُرفض | bab ✗ تُرفض", "many words at once: " + rows.length + " results");
  await lab.getByRole("button", { name: "اعرض الكلمات التي تقبلها" }).click();
  check(/تقبل الآلة 16 كلمات من 31 حتى الطول 4/.test(await section(/لغة آلتي/).innerText()), "«لغة آلتي»: 16 of the 31 words up to length 4");
  if (name === "phone") check(await sideways() <= 1, "phone: the page never scrolls sideways (" + (await sideways()) + " px)");

  // A6b: «ارسم بالفأرة» on a desktop — real mouse drags on the drawing (a phone has the table only)
  if (name === "desktop") {
    const canvas = lab.getByTestId("alab-canvas");
    // AUTO-S6 (§31) — the stacked layout: the example has a state at rest and an accept state
    // (each state chosen in turn, so each is measured at rest while another is the chosen one)
    const chooser = lab.getByRole("group", { name: "أدوات الرسم" }).getByLabel("الحالة"), chosenWas = await chooser.inputValue();
    const stacked = { count: 0, rings: 0, least: Infinity, leftFirst: true };
    for (const q of await chooser.locator("option").allInnerTexts()) {
      await chooser.selectOption(q);
      const one = await editorLook(canvas);
      stacked.count += one.count; stacked.rings += one.rings; stacked.least = Math.min(stacked.least, one.least); stacked.leftFirst = stacked.leftFirst && one.leftFirst;
    }
    await chooser.selectOption(chosenWas);
    check(stacked.count >= 2 && stacked.rings >= 1 && stacked.least >= 3, "stacked layout: every state at rest and the accept ring are drawn at 3:1 or more on the sheet (" + stacked.count + " measures, " + stacked.rings + " of a ring, the least " + stacked.least.toFixed(2) + ")");
    check(stacked.leftFirst, "stacked layout: «←» stands at the left of «→»");
    const center = async q => { await canvas.scrollIntoViewIfNeeded(); const b = await canvas.locator("g.learning-automaton-state").filter({ hasText: new RegExp("^" + q + "$") }).locator("circle").first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }; };
    const dragFrom = async (from, to, opts = {}) => {
      await page.mouse.move(from.x, from.y); await page.mouse.down();
      for (let k = 1; k <= 8; k++) await page.mouse.move(from.x + (to.x - from.x) * k / 8, from.y + (to.y - from.y) * k / 8);
      await page.mouse.up(); if (opts.shift) await page.keyboard.up("Shift");
    };
    const q0 = await center("q0"), q1 = await center("q1");
    const cellX = q1.x - q0.x;                                                        // one grid column, on screen
    await dragFrom(q1, { x: q1.x, y: q1.y + cellX * 0.8 });                           // down about one row
    const q1b = await center("q1");
    check(q1b.y > q1.y + 20 && Math.abs(q1b.x - q1.x) < 3, "drag: q1 moved down (its column kept), its arrows redrawn");
    // A16b: a FREE move — between the grid's cells, by what the mouse travelled; places are measured from q0, which does not move
    const off = async () => { const a = await center("q0"), b = await center("q1"); return { x: b.x - a.x, y: b.y - a.y, r: b.r }; };
    const o1 = await off(), g1 = await center("q1");
    await dragFrom({ x: g1.x + 6, y: g1.y - 5 }, { x: g1.x + 6 + 41, y: g1.y - 5 + 27 });   // grabbed off-centre, moved (41, 27) px
    const o2 = await off();
    check(Math.abs(o2.x - o1.x - 41) <= 3 && Math.abs(o2.y - o1.y - 27) <= 3, "free move: q1 followed the mouse by (41, 27) px — between the cells, no jump to the pointer (" + JSON.stringify({ dx: Math.round(o2.x - o1.x), dy: Math.round(o2.y - o1.y) }) + ")");
    const g2 = await center("q1"), z0 = await center("q0");
    await dragFrom(g2, { x: z0.x + z0.r * 2 + 3, y: z0.y });                         // dropped beside q0, closer than two states may be
    const o3 = await off();
    check(Math.hypot(o3.x, o3.y) >= 2 * o3.r + 8 && await lab.getByText(/تبادلت/).count() === 0, "a state never lands on another: q1 stops clear of q0 (" + Math.round(Math.hypot(o3.x, o3.y)) + " px apart, radius " + Math.round(o3.r) + "), no swap");
    const g3 = await center("q1");
    await page.mouse.click(g3.x, g3.y);                                              // a press that does not travel is not a move
    const o4 = await off();
    check(Math.abs(o4.x - o3.x) < 1 && Math.abs(o4.y - o3.y) < 1, "a click on a state does not move it");
    await dragFrom(await center("q1"), { x: q1.x, y: q1.y + cellX * 0.8 });          // back near where the first drag left it
    await page.mouse.dblclick(q1b.x + cellX, q0.y);                                  // an empty spot to the right
    await lab.getByText(/^أُضيفت الحالة q2\.$/).waitFor({ timeout: 5000 });
    check(true, "double-click on an empty spot: a new state q2 there");
    // A16a: no mode — the chosen state's link handle is dragged to another state, and the arrow's window opens on the drawing
    check(await lab.getByRole("radio", { name: "رسم الأسهم" }).count() === 0 && await canvas.locator("circle[data-handle=link]").count() === 4, "no drawing mode; the chosen state (q2) shows four link handles");
    const handle = async i => { await canvas.scrollIntoViewIfNeeded(); const b = await canvas.locator("circle[data-handle=link]").nth(i).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const win = (from, to) => lab.getByRole("group", { name: "رمز السهم من " + from + " إلى " + to });
    { const to = await center("q0"); await dragFrom(await handle(3), to); }                             // q2's left handle → q0
    await win("q2", "q0").getByRole("button", { name: "a", exact: true }).click();
    check(await lab.getByLabel("من q2 بالرمز a إلى").inputValue() === "q0" && await win("q2", "q0").count() === 0, "a link handle dragged from q2 to q0, symbol a: the table's arrow (q2, a) → q0, and the window closes");
    { const to = await center("q2"); await dragFrom(await handle(0), to); }                             // a handle dropped on its own state: a loop
    await win("q2", "q2").getByRole("button", { name: "b", exact: true }).click();
    check(await lab.getByLabel("من q2 بالرمز b إلى").inputValue() === "q2", "a handle dropped on its own state: the loop (q2, b) → q2");
    const label = await canvas.locator("g[data-edge='q2 q0'] text").boundingBox();
    await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);   // the arrow itself is pressed
    check(await win("q2", "q0").getByRole("button", { name: "a", exact: true }).getAttribute("aria-pressed") === "true", "a pressed arrow opens its window, its symbol on");
    const pop = await win("q2", "q0").boundingBox(), stage = await canvas.boundingBox();
    check(pop.x >= stage.x - 1 && pop.x + pop.width <= stage.x + stage.width + 1 && pop.y > label.y, "the window sits on the drawing, under the arrow's label (" + JSON.stringify({ pop: Math.round(pop.x), label: Math.round(label.x) }) + ")");
    if (shots) await page.screenshot({ path: path.join(shots, "automata-lab-arrow-window.png") });
    await win("q2", "q0").getByRole("button", { name: "b", exact: true }).click();    // (q2, b) leaves the loop for q0: a DFA has one arrow per symbol
    check(await lab.getByLabel("من q2 بالرمز b إلى").inputValue() === "q0" && await win("q2", "q0").count() === 1, "a second symbol put on the pressed arrow; its window stays");
    await page.keyboard.press("Escape");
    await page.keyboard.down("Shift"); await dragFrom(await center("q1"), await center("q2"), { shift: true });
    await win("q1", "q2").getByRole("button", { name: "تم" }).click();
    check(await win("q1", "q2").count() === 0, "Shift + drag from a state draws an arrow too; «تم» closes its window with nothing added");
    // A16c: an arrow DRAGGED bends (its window does not open); «تراجع» / «إعادة» take the whole drag as one step
    const dOf = k => canvas.locator("g[data-edge='" + k + "'] path.learning-automaton-edge").getAttribute("d");
    const flat = await dOf("q2 q0");
    await canvas.scrollIntoViewIfNeeded();
    const grip = await canvas.locator("g[data-edge='q2 q0'] text").boundingBox();
    await dragFrom({ x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }, { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 + 64 });
    const bentD = await dOf("q2 q0");
    check(bentD !== flat && / Q /.test(bentD) && await win("q2", "q0").count() === 0, "an arrow dragged bends (a curve now), and its window stays closed");
    await lab.getByRole("group", { name: "أدوات الرسم" }).getByRole("button", { name: "تراجع" }).click();
    check(await dOf("q2 q0") === flat, "«تراجع»: the whole drag is one step — the arrow as it was");
    await lab.getByRole("group", { name: "أدوات الرسم" }).getByRole("button", { name: "إعادة" }).click();
    check(await dOf("q2 q0") === bentD, "«إعادة»: the bend is back");
    await canvas.focus(); await page.keyboard.press("Control+z");
    check(await dOf("q2 q0") === flat && await lab.getByLabel("من q2 بالرمز a إلى").inputValue() === "q0", "Ctrl+Z on the drawing undoes the bend; the machine was never touched");
    await page.mouse.click((await center("q2")).x, (await center("q2")).y);
    // positions relative to q1, which does not move: the drawing's edge follows the start arrow, so the whole picture can shift on screen
    const before0 = await center("q0"), before2 = await center("q2"), before1 = await center("q1");
    await dragFrom(before2, before0);                                               // q2 dropped onto q0: they swap
    const after0 = await center("q0"), after2 = await center("q2"), after1 = await center("q1");
    const rel = (p, o) => ({ x: Math.round(p.x - o.x), y: Math.round(p.y - o.y) });
    const same = (a, b) => Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3;
    check(same(rel(after2, after1), rel(before0, before1)) && same(rel(after0, after1), rel(before2, before1)) && await lab.getByText("تبادلت q2 وq0 مكانيهما.").count() === 1,
      "drop onto another state: the two swap places (" + JSON.stringify({ q2: rel(after2, after1), wasQ0: rel(before0, before1) }) + ")");
    if (shots) await canvas.screenshot({ path: path.join(shots, "automata-lab-canvas.png") });
    check(sideways !== undefined && (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, "no sideways page scroll with the drawing editor");
  } else check(await lab.getByTestId("alab-canvas").count() === 0, "phone: no drawing editor (the table is the phone's way)");

  // A5: «حوّل إلى حتمي» step by step, then the result opened in the editor (the NFA kept as A)
  await lab.getByRole("radio", { name: "أوتومات منتهٍ غير حتمي" }).check();
  await lab.getByRole("button", { name: /^افتح مثالًا: تنتهي بـ ab/ }).click();
  const algos = section(/الخوارزميات خطوة خطوة/);
  await algos.getByRole("button", { name: "حوّل إلى حتمي" }).click();
  await algos.getByRole("button", { name: "أظهر كل الخطوات" }).click();
  check(/أوتومات حتمي من 3 حالات/.test(await algos.innerText()), "«حوّل إلى حتمي»: the working row by row, a DFA of 3 states");
  await algos.getByRole("button", { name: "افتح الناتج في المحرر" }).click();
  check(await lab.getByRole("radio", { name: "أوتومات منتهٍ حتمي" }).isChecked(), "the result opens in the editor as a DFA (the NFA kept in «آلاتي»)");
  await algos.getByRole("button", { name: "هل آلتاي متكافئتان؟" }).click();
  check(/الآلتان متكافئتان/.test(await algos.innerText()), "the DFA and the kept NFA are equivalent");
  if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the working table (" + (await sideways()) + " px)");

  // A6: «أدوات الكلمات» (unit 1) and «حفظ صورة» above the drawing
  const words = section(/أدوات الكلمات/);
  await words.getByLabel(/^الكلمة w/).fill("01102");
  await words.getByRole("button", { name: "حلّل الكلمة" }).click();
  check(/البادئات \(6\)/.test(await words.innerText()) && /اللواحق \(6\)/.test(await words.innerText()), "«أدوات الكلمات»: w = 01102 has 6 prefixes and 6 suffixes (ε and w included, as the book)");
  check(await section(/الرسم والتشغيل/).getByTestId("save-drawing").count() === 1, "«حفظ صورة» above the lab's drawing");

  // AUTO-J1 (§34) — «ملف» (the book's lab): the machine saved as a file and as a picture that carries it, and opened again
  {
    const files = lab.getByTestId("alab-files"), saidLine = lab.getByTestId("alab-file-said");
    const stateCount = () => section(/^[٠-٩]+\. الحالات/).locator(".learning-autodesign-statename").count();
    const json = await downloaded(page, () => files.getByRole("button", { name: "احفظ ملف JSON" }).click());
    let file = null; try { file = JSON.parse(json.bytes.toString("utf8")); } catch { /* reported below */ }
    const n = file && Array.isArray(file.automaton?.states) ? file.automaton.states.length : -1;
    check(json.name === "machine.json" && !!file && file.format === "exambank-automaton" && file.version === 1 && n >= 2 && n === await stateCount(),
      "«احفظ ملف JSON»: a real download, machine.json — the lab's format, version 1, the " + n + " states on the screen");
    const png = await downloaded(page, () => files.getByRole("button", { name: /^احفظ صورة PNG/ }).click());
    const chunks = pngChunks(png.bytes);
    check(png.name === "machine.png" && !!chunks && chunks[0].type === "IHDR" && chunks.at(-1).type === "IEND" && chunks.some(c => c.type === "IDAT"),
      "«احفظ صورة PNG»: a real download, machine.png — a sound PNG (" + (chunks ? chunks.length + " chunks, every CRC right" : "NOT sound") + ", " + png.bytes.length + " bytes)");
    check(carriedText(chunks) === json.bytes.toString("utf8") && carriedText(chunks).length > 50, "the picture carries the machine: the very text of machine.json, in one iTXt chunk before the end");
    const size = await page.evaluate(async b64 => { try { const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: "image/png" })); return [bmp.width, bmp.height]; } catch { return [0, 0]; } }, png.bytes.toString("base64"));
    check(size[0] >= 200 && size[1] >= 100, "and is still a picture: the browser decodes it (" + size.join("×") + " px)");
    const edge = await pictureEdge(page, png.bytes);
    check(!!edge && edge.clear === 0 && edge.oneColour, "its background covers ALL of it: no see-through pixel on its edge, the four corners of one colour (" + (edge ? edge.clear + " of " + edge.edge + " see-through; rgba " + edge.corner : "not read") + ")");
    const inked = await labelInk(lab, png.bytes);
    check(!!inked && inked.length >= 2 && inked.every(l => l.ink >= 12), "the symbols on the arrows are IN the picture: every one of the " + (inked?.length ?? 0) + " labels has its own ink where it stands (" + (inked ?? []).map(l => "«" + l.text + "» " + l.ink + " px").join(", ") + ")");
    check(/والآلة داخلها/.test(await saidLine.innerText()) && await saidLine.getAttribute("role") === "status", "the lab says the picture carries the machine");
    await section(/^[٠-٩]+\. الآلة/).getByRole("button", { name: "آلة جديدة" }).click();
    check(await stateCount() === 1 && await saidLine.count() === 0, "«آلة جديدة»: one state, and what «ملف» said is gone");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), files.getByRole("button", { name: "افتح من ملف…" }).click()]);
    await chooser.setFiles({ name: "machine.png", mimeType: "image/png", buffer: png.bytes });
    await saidLine.waitFor({ timeout: 15000 });
    check(/^فُتحت الآلة من الملف «machine\.png»/.test(await saidLine.innerText()) && await stateCount() === n, "«افتح من ملف…» (the real file chooser) with that picture: the machine is back, " + n + " states");
    const again = await downloaded(page, () => files.getByRole("button", { name: "احفظ ملف JSON" }).click());
    check(again.bytes.equals(json.bytes), "and it saves as the very same file: nothing was lost on the way through the picture");
    await lab.getByTestId("alab-file-input").setInputFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"kind":"DFA","states":["q0"],"alphabet":["a"],"start":"q5","accept":[],"transitions":[]}') });
    await page.waitForFunction(() => /لا تقبلها المادة/.test(document.querySelector('[data-testid="alab-file-said"]')?.textContent || ""), null, { timeout: 15000 });
    check(await saidLine.getAttribute("role") === "alert" && await stateCount() === n, "a file that is no machine of the course is refused aloud, and the machine on the screen stays");
    await lab.getByTestId("alab-file-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.concat([png.bytes.subarray(0, png.bytes.length - 12 - (12 + 23 + Buffer.byteLength(carriedText(chunks)))), png.bytes.subarray(png.bytes.length - 12)]) });
    await page.waitForFunction(() => /هذه الصورة لا تحمل آلة/.test(document.querySelector('[data-testid="alab-file-said"]')?.textContent || ""), null, { timeout: 15000 });
    check(await stateCount() === n, "the same picture without its machine chunk: «هذه الصورة لا تحمل آلة», nothing changes");
    const reach = await files.evaluate(el => { const view = el.closest(".stt-panel-body").getBoundingClientRect(); return [...el.querySelectorAll("button")].map(b => b.getBoundingClientRect()).every(r => r.width > 0 && r.left >= view.left - 1 && r.right <= view.right + 1); });
    check(reach && await files.getByRole("button").count() === 3, "the three actions of «ملف الآلة» are whole inside the panel (none is off the screen" + (name === "phone" ? ": they wrap on the phone)" : ")"));
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with «ملف الآلة» and its line (" + (await sideways()) + " px)");
    if (shots) await section(/^[٠-٩]+\. الآلة/).screenshot({ path: path.join(shots, "automata-lab-files-" + name + ".png") });
  }

  // the push-down example, step by step
  await lab.getByRole("radio", { name: "أوتومات مكدّس" }).check();
  await lab.getByRole("button", { name: /^افتح مثالًا: aⁿbⁿ/ }).click();
  check(await lab.getByRole("region", { name: "انتقالات أوتومات المكدّس" }).getByText("ادفع a,⏊/S", { exact: true }).count() === 1, "the push-down rows in the course's notation («ادفع a,⏊/S»)");
  const player = section(/الرسم والتشغيل/);
  await player.getByLabel("الكلمة", { exact: true }).fill("aabb");
  await player.getByRole("button", { name: "شغّل", exact: true }).click();
  await player.getByRole("button", { name: "الخطوة التالية" }).click();
  await player.getByRole("button", { name: "الخطوة التالية" }).click();
  const stack = await player.getByRole("region", { name: /^المكدّس من القمة/ }).count() || await player.locator(".learning-automaton-stack").count();
  check(stack === 1, "the stack is drawn beside the machine");
  await player.getByRole("button", { name: "النهاية" }).click();
  check(await player.getByText(/الكلمة مقبولة/).count() === 1, "«aabb» step by step ends «الكلمة مقبولة»");
  if (shots) await page.screenshot({ path: path.join(shots, "automata-lab-pda-" + name + ".png"), fullPage: false });
  if (name === "phone") check(await sideways() <= 1, "phone: still no sideways scroll with the rows table (" + (await sideways()) + " px)");

  // the Turing machine example: the tape
  await lab.getByRole("radio", { name: "آلة تورنغ" }).check();
  await lab.getByRole("button", { name: /^افتح مثالًا: كلمات من a طولها زوجي/ }).click();
  await player.getByLabel("الكلمة", { exact: true }).fill("aa");
  await player.getByRole("button", { name: "شغّل", exact: true }).click();
  check(await player.locator(".learning-automaton-tape").count() === 1, "the Turing machine's tape is drawn");

  if (name === "desktop") {
    await page.getByTestId("tool-fullscreen").click();
    const box = await page.getByTestId("tool-panel-automataLab").boundingBox();
    check(!!box && box.width >= 1270 && box.height >= 890, "«ملء الشاشة»: the lab fills the screen (" + (box ? Math.round(box.width) + "×" + Math.round(box.height) : "none") + ")");
    if (shots) await page.screenshot({ path: path.join(shots, "automata-lab-fullscreen.png"), fullPage: false });
    // AUTO-S1 (§27) — in full screen on a desktop the lab is a STUDIO: the panel at the right, the drawing at the left, a divider
    check(await lab.getAttribute("data-layout") === "studio", "full screen on a desktop: the studio layout");
    const paneBox = () => lab.getByTestId("alab-pane-build").boundingBox();
    const side = await paneBox(), sheet = await lab.getByTestId("alab-canvas").boundingBox();
    check(!!side && !!sheet && sheet.x + sheet.width <= side.x + 8 && sheet.height >= 380 /* S2: the word's row is above the sheet */, "studio: the drawing's sheet at the left of the panel, the pane's height (" + (sheet ? Math.round(sheet.width) + "×" + Math.round(sheet.height) : "none") + ")");
    const sp = await lab.getByTestId("alab-splitter").boundingBox();
    await page.mouse.move(sp.x + sp.width / 2, sp.y + 200);
    await page.mouse.down();
    await page.mouse.move(sp.x - 150, sp.y + 220, { steps: 6 });
    await page.mouse.up();
    const wider = await paneBox();
    check(!!wider && wider.width >= side.width + 100, "studio: a real drag of the divider widens the panel (" + Math.round(side.width) + " → " + (wider ? Math.round(wider.width) : 0) + " px)");
    // AUTO-S2 (§28) — a word runs step by step on the drawing being edited; an edit of the machine ends the run
    await lab.getByLabel("جرّب كلمة").fill("aa");
    await lab.getByRole("button", { name: /شغّل خطوة خطوة/ }).click();
    await lab.getByRole("button", { name: "الخطوة التالية" }).click();
    const sheetNow = lab.getByTestId("alab-canvas"), runNow = lab.getByTestId("alab-run-now");
    check(await sheetNow.isVisible() && await sheetNow.locator(".learning-automaton-arrow.is-used").count() >= 1 && await runNow.locator(".learning-automaton-tape").count() === 1,
      "studio: «aa» runs step by step ON the editor's drawing (the arrow used is lit there, the tape with the controls)");
    const count = async () => Number((/الحالات: (\d+)/.exec(await lab.getByTestId("alab-status").innerText()) || [])[1]);
    const before = await count(), svgBox = await lab.getByTestId("alab-canvas").locator("svg.learning-automaton-svg").boundingBox();
    await page.mouse.dblclick(svgBox.x + svgBox.width - 45, svgBox.y + svgBox.height - 45);
    check(await count() === before + 1, "studio: a real double-click on the sheet adds a state (" + before + " → " + (await count()) + "), the table beside it");
    check(await runNow.count() === 0, "studio: that edit of the machine ended the run (a result belongs to the machine it ran on)");
    check(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1), "studio: the page itself does not scroll (the panes do)");
    // AUTO-S3 + AUTO-S4 (§29) — the drawing's size is the learner's; a click lands where the pointer is at any size; a check's state is chosen on the drawing
    const svgEl = lab.getByTestId("alab-canvas").locator("svg.learning-automaton-svg");
    const w100 = (await svgEl.boundingBox()).width;
    await lab.getByRole("button", { name: "تكبير الرسم" }).click();
    await lab.getByRole("button", { name: "تكبير الرسم" }).click();
    const big = await svgEl.boundingBox();
    check(await lab.getByTestId("alab-zoom").innerText() === "150%" && Math.abs(big.width - w100 * 1.5) <= 3, "studio: «+» twice draws the sheet at 150٪ (" + Math.round(w100) + " → " + Math.round(big.width) + " px)");
    // an empty point of the sheet's margin (the last cell is always free), reached by scrolling the enlarged sheet to its end
    const n0 = await count(), aim = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="alab-canvas"]'), v = b.querySelector("svg.learning-automaton-svg");
      b.scrollTo(b.scrollWidth, b.scrollHeight);
      const [x, y, w, h] = v.getAttribute("viewBox").split(" ").map(Number), p = { x: x + w - 60, y: y + h - 60 }, q = new DOMPoint(p.x, p.y).matrixTransform(v.getScreenCTM());
      return { p, at: { x: q.x, y: q.y }, scrolled: b.scrollLeft + b.scrollTop > 0 };
    });
    await page.mouse.dblclick(aim.at.x, aim.at.y);
    const made = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="alab-canvas"]'), v = b.querySelector("svg.learning-automaton-svg"), c = b.querySelector(".learning-automaton-state.is-active circle")?.getBoundingClientRect();
      if (!c) return null;
      const q = new DOMPoint(c.x + c.width / 2, c.y + c.height / 2).matrixTransform(v.getScreenCTM().inverse());
      return { x: q.x, y: q.y };
    });
    check(aim.scrolled && await count() === n0 + 1 && !!made && Math.abs(made.x - aim.p.x) <= 40 && Math.abs(made.y - aim.p.y) <= 40,
      "studio: at 150٪, in the sheet scrolled to its end, a real double-click adds the state UNDER the pointer (" + n0 + " → " + (await count()) + ", " + (made ? Math.round(made.x - aim.p.x) + "," + Math.round(made.y - aim.p.y) : "none") + " drawing units away)");
    await lab.getByTestId("alab-fit").click();
    const fitted = await svgEl.boundingBox(), room = await lab.getByTestId("alab-canvas").boundingBox();
    check(fitted.width <= room.width + 1 && fitted.height <= room.height + 1, "studio: «لائم الرسم» — the whole sheet inside its room (" + (await lab.getByTestId("alab-zoom").innerText()) + ", " + Math.round(fitted.width) + "×" + Math.round(fitted.height) + " in " + Math.round(room.width) + "×" + Math.round(room.height) + ")");
    await lab.getByTestId("alab-zoom").click();
    await lab.getByRole("tab", { name: "الفحوص" }).click();
    const pickOne = lab.getByRole("button", { name: /^اختر q\d+ على الرسم$/ }).last(), wanted = (await pickOne.innerText()).trim();
    await pickOne.click();
    check(((await lab.getByTestId("alab-canvas").locator(".learning-automaton-state.is-active").first().textContent()) || "").trim() === wanted, "studio: a state named by a check is chosen on the drawing by a press (" + wanted + ")");
    // review fix — at the largest size, in the sheet scrolled to its start, a state chosen from a check is brought into view
    while (await lab.getByRole("button", { name: "تكبير الرسم" }).isEnabled()) await lab.getByRole("button", { name: "تكبير الرسم" }).click();
    await page.evaluate(() => document.querySelector('[data-testid="alab-canvas"]').scrollTo(0, 0));
    await pickOne.click();
    const inView = await page.waitForFunction(() => {
      const b = document.querySelector('[data-testid="alab-canvas"]'), c = b.querySelector(".learning-automaton-state.is-active circle")?.getBoundingClientRect(), o = b.getBoundingClientRect();
      return !!c && c.left >= o.left && c.right <= o.right && c.top >= o.top && c.bottom <= o.bottom;
    }, null, { timeout: 3000 }).then(() => true, () => false);
    check(inView, "studio: at " + (await lab.getByTestId("alab-zoom").innerText()) + ", the sheet scrolled to its start, a state chosen from a check (" + wanted + ") is scrolled into view");
    await lab.getByTestId("alab-zoom").click();
    await lab.getByRole("tab", { name: "البناء" }).click();
    check(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1), "studio: still no page scroll after sizing the drawing");
    // AUTO-S5 (§30) — the polish, measured: contrast of the drawing's lines, the arrows that point, names kept whole, medium screens
    const look = await page.evaluate(() => {
      const rgb = c => { const m = /rgba?\(([^)]+)\)/.exec(c); const p = m ? m[1].split(/[,\s/]+/).filter(Boolean).map(Number) : [255, 255, 255]; return p; };
      const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const sheet = document.querySelector('[data-testid="alab-canvas"]'), bg = getComputedStyle(sheet).backgroundColor;
      const rest = sheet.querySelector(".learning-automaton-state:not(.is-active) .learning-automaton-circle"), ring = sheet.querySelector(".learning-automaton-state:not(.is-active) .learning-automaton-ring");
      const x = sel => document.querySelector(sel).getBoundingClientRect().x;
      const sp = document.querySelector('[data-testid="alab-splitter"]');
      return { rest: rest ? ratio(getComputedStyle(rest).stroke, bg) : 0, ring: ring ? ratio(getComputedStyle(ring).stroke, bg) : null,
        grip: ratio(getComputedStyle(sp, "::after").backgroundColor, getComputedStyle(sp).backgroundColor),
        leftFirst: x('.alab-nudge [aria-label="يسارًا"]') < x('.alab-nudge [aria-label="يمينًا"]') };
    });
    check(look.rest >= 3 && (look.ring === null || look.ring >= 3), "studio: a state at rest (and an accept state's ring) is drawn at 3:1 or more on the sheet (" + look.rest.toFixed(2) + (look.ring ? ", ring " + look.ring.toFixed(2) : "") + ")");
    await whole("studio", lab, { rest: 1 });
    check(look.grip >= 3, "studio: the divider's grip is 3:1 or more on its line (" + look.grip.toFixed(2) + ")");
    check(look.leftFirst, "studio: «←» stands at the left of «→» (arrows that point are placed where they point, in an RTL page)");
    const splitNow = () => lab.getByTestId("alab-splitter").getAttribute("aria-valuenow");
    const moved = await splitNow();
    await lab.getByTestId("alab-splitter").dblclick();
    check(moved !== "38" && await splitNow() === "38", "studio: two presses on the divider give the panel its first width back (" + moved + " → " + (await splitNow()) + ")");
    if (shots) await page.screenshot({ path: path.join(shots, "automata-lab-studio.png"), fullPage: false });
  }
  check(errors.length === 0, "no page or console error (" + errors.slice(0, 2).join(" | ") + ")");
  check(foreign.length === 0, "nothing fetched from another origin (" + foreign.slice(0, 2).join(" | ") + ")");

  // AUTO-A7 — a book «صمّم الآلة» exercise with the lab
  console.log(name + ": «صمّم الآلة» with the lab");
  errors.length = 0;
  await page.goto(origin + "/browser-harness/automata-design.html");
  const act = page.locator(".learning-autodesign").first();   // the A7 exercise (the page also holds the A10 one)
  await act.waitFor({ timeout: 20000 });
  const cellOf = (from, symbol) => act.getByLabel("من " + from + " بالرمز " + symbol + " إلى", { exact: true });
  const quickText = () => act.getByTestId("autodesign-quick").innerText();
  if (name === "desktop") {
    const canvas = act.getByTestId("alab-canvas");
    check(await canvas.count() === 1 && await act.getByRole("region", { name: "جدول الانتقالات" }).count() === 1, "desktop: the lab's drawing editor in the activity, the table kept");
    const centre = () => canvas.evaluate(el => el.scrollIntoView({ block: "center" }));   // the whole drawing in the window: clicks land on it
    await centre();
    const center = async q => { const b = await canvas.locator("g.learning-automaton-state").filter({ hasText: new RegExp("^" + q + "$") }).locator("circle").first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }; };
    const q0 = await center("q0");
    const box = await canvas.boundingBox();
    await page.mouse.dblclick(box.x + box.width - 12, q0.y);                         // the free cell to the right
    await act.getByText(/^أُضيفت الحالة q1\.$/).waitFor({ timeout: 5000 });
    check(true, "double-click on an empty spot: q1");
    await centre();
    const q0b = await center("q0"), b1 = await canvas.boundingBox();
    await page.mouse.dblclick(q0b.x, b1.y + b1.height - 12);                          // below q0
    await act.getByText(/^أُضيفت الحالة q2\.$/).waitFor({ timeout: 5000 });
    await centre();
    const b2 = await canvas.boundingBox();
    await page.mouse.dblclick(b2.x + b2.width - 12, b2.y + b2.height - 12);
    await act.getByText(/^بلغت الحد: 3 حالة\.$/).waitFor({ timeout: 5000 });
    check(await act.locator(".learning-autodesign-staterow").count() === 3, "the exercise's limit holds in the drawing: a fourth state is refused («بلغت الحد: 3»)");
    const inBook = await editorLook(canvas);   // AUTO-S6 (§31) — the same editor in a book's «صمّم الآلة»: three states, one of them chosen
    check(inBook.count >= 2 && inBook.least >= 3, "book activity: every state at rest is drawn at 3:1 or more on the sheet (" + inBook.count + " lines, the least " + inBook.least.toFixed(2) + ")");
    check(inBook.leftFirst, "book activity: «←» stands at the left of «→»");
    await whole("book activity", act, { rest: 2 });
    await centre();
    const pick = await center("q0");
    await page.mouse.click(pick.x, pick.y);                                           // q0 chosen: its four link handles (A16a)
    const hb = await canvas.locator("circle[data-handle=link]").nth(1).boundingBox();
    const from = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 }, to = await center("q1");
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(from.x + (to.x - from.x) * k / 8, from.y + (to.y - from.y) * k / 8);
    await page.mouse.up();
    await act.getByRole("group", { name: "رمز السهم من q0 إلى q1" }).getByRole("button", { name: "1", exact: true }).click();
    check(await cellOf("q0", "1").inputValue() === "q1", "an arrow drawn from q0 to q1 with 1 is the table's (q0, 1) → q1");
    const q = await quickText();
    check(/لا يصل مسار من البداية إلى q2/.test(q) && /ينقص أسهم/.test(q) && /لا مكان لحالة أخرى: الحد 3/.test(q), "«فحص سريع لآلتك»: q2 unreachable, missing arrows, no room for a trap state");
    if (shots) await act.screenshot({ path: path.join(shots, "automata-design-desktop.png") });
  } else {
    check(await act.getByTestId("alab-canvas").count() === 0, "phone: no drawing editor in the activity (the table)");
    await act.getByRole("button", { name: /إضافة حالة/ }).click();
    await act.getByLabel("قبول").nth(1).check();
    await cellOf("q0", "1").selectOption("q1");
    check(/ينقص أسهم/.test(await quickText()), "«فحص سريع لآلتك» on the phone");
    check(await sideways() <= 1, "phone: no sideways scroll in the exercise (" + (await sideways()) + " px)");
  }
  await act.getByRole("button", { name: "افتح في مختبر الآلات" }).click();
  const panel = page.getByTestId("tool-panel-automataLab");
  await panel.getByTestId("alab-from-activity").waitFor({ timeout: 20000 });
  check(await panel.isVisible() && await panel.getByLabel("من q0 بالرمز 1 إلى", { exact: true }).inputValue() === "q1", "«افتح في مختبر الآلات»: the book's tool bar opens its lab with a copy of the machine, and says it is a copy");
  await panel.getByLabel("من q0 بالرمز 1 إلى", { exact: true }).selectOption("q0");
  check(await cellOf("q0", "1").inputValue() === "q1", "an edit in the lab does not change the exercise");
  if (shots) await page.screenshot({ path: path.join(shots, "automata-design-lab-" + name + ".png"), fullPage: false });
  check(errors.length === 0, "no page or console error (" + errors.slice(0, 2).join(" | ") + ")");
  check(foreign.length === 0, "nothing fetched from another origin (" + foreign.slice(0, 2).join(" | ") + ")");

  // AUTO-A10 — a push-down «صمّم الآلة» exercise on the same page: built with the lab's row editor, run step by step
  {
    await page.goto(origin + "/browser-harness/automata-design.html");          // afresh: no tool panel open over the page
    const md = page.getByTestId("machine-design");
    await md.scrollIntoViewIfNeeded();
    await md.getByRole("button", { name: /إضافة حالة/ }).click();
    await md.getByRole("button", { name: /إضافة حالة/ }).click();
    await md.getByLabel("قبول").first().check();
    await md.getByLabel("قبول").nth(2).check();
    await md.getByRole("button", { name: "إضافة انتقال" }).click();
    await md.getByLabel("الانتقال 1: يُكتب").fill("SA");
    await md.getByLabel("الانتقال 1: إلى").selectOption("q1");
    await md.getByRole("button", { name: "إضافة انتقال" }).click();
    await md.getByLabel("الانتقال 2: من").selectOption("q1");
    await md.getByLabel("الانتقال 2: يقرأ").selectOption("b");
    await md.getByLabel("الانتقال 2: القمة").fill("A");
    await md.getByLabel("الانتقال 2: العملية").selectOption("pop");
    await md.getByLabel("الانتقال 2: يُكتب").fill("A");
    await md.getByLabel("الانتقال 2: إلى").selectOption("q2");
    await md.getByRole("button", { name: "إضافة انتقال" }).click();
    await md.getByLabel("الانتقال 3: من").selectOption("q2");
    await md.getByLabel("الانتقال 3: يقرأ").selectOption("b");
    await md.getByLabel("الانتقال 3: القمة").fill("S");
    await md.getByLabel("الانتقال 3: العملية").selectOption("pop");
    await md.getByLabel("الانتقال 3: يُكتب").fill("S");
    await md.getByLabel("الانتقال 3: إلى").selectOption("q2");
    const run = md.locator("section").filter({ has: page.getByRole("heading", { name: /شغّل آلتك خطوة خطوة/ }) });
    await run.getByLabel("الكلمة", { exact: true }).fill("abb");
    await run.getByRole("button", { name: "شغّل", exact: true }).click();
    await run.getByRole("button", { name: "النهاية" }).click();
    check(await run.getByText(/الكلمة مقبولة/).count() === 1 && await run.locator(".learning-automaton-stack").count() + await run.getByRole("region", { name: /^المكدّس/ }).count() > 0,
      name + ": a push-down «صمّم الآلة» — built with the lab's rows, «abb» runs step by step to «الكلمة مقبولة», the stack drawn");
    check((await md.getByTestId("alab-canvas").count()) === (name === "desktop" ? 1 : 0), name + ": the drawing editor " + (name === "desktop" ? "on the desktop" : "not on the phone"));
    check(/يُفحص تصميمك عند فتح المادة من المنصة/.test(await md.innerText()), name + ": without a check seam the exercise says the check happens on the platform");
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the push-down exercise (" + (await sideways()) + " px)");
  }
  // AUTO-A10b — a Turing machine «صمّم الآلة» that computes: built with the lab's TM rows ($ typed as a tape symbol), run step by step:
  // the tape is drawn and ends with the answer between two $
  {
    const md = page.getByTestId("machine-design-tm");
    await md.scrollIntoViewIfNeeded();
    check(/بين علامتي \$/.test(await md.innerText()) && /111 → \$11111\$/.test(await md.innerText()), name + ": the Turing machine task says the answer goes between two $, with its example");
    await md.getByRole("button", { name: /إضافة حالة/ }).click();
    await md.getByRole("button", { name: /إضافة حالة/ }).click();
    await md.getByLabel("قبول").nth(2).check();
    await md.getByRole("button", { name: "إضافة انتقال" }).click();      // q0 —1/$,R→ q1
    await md.getByLabel("الانتقال 1: يكتب").fill("$");
    await md.getByLabel("الانتقال 1: إلى").selectOption("q1");
    await md.getByRole("button", { name: "إضافة انتقال" }).click();      // q1 —∆/$,S→ q2
    await md.getByLabel("الانتقال 2: من").selectOption("q1");
    await md.getByLabel("الانتقال 2: يقرأ").fill("∆");
    await md.getByLabel("الانتقال 2: يكتب").fill("$");
    await md.getByLabel("الانتقال 2: الحركة").selectOption("S");
    await md.getByLabel("الانتقال 2: إلى").selectOption("q2");
    check(await md.getByTestId("machine-design-issues").count() === 0, name + ": the two Turing-machine rows read (no issue listed)");
    const run = md.locator("section").filter({ has: page.getByRole("heading", { name: /شغّل آلتك خطوة خطوة/ }) });
    await run.getByLabel("الكلمة", { exact: true }).fill("1");
    await run.getByRole("button", { name: "شغّل", exact: true }).click();
    await run.getByRole("button", { name: "النهاية" }).click();
    const tape = await run.locator(".learning-automaton-tape").getAttribute("aria-label");
    check(await run.getByText(/الكلمة 1 مقبولة/).count() === 1 && /\$ \$/.test(tape || ""), name + ": «1» runs to the accepting state and the tape ends «$ $» (" + tape + ")");
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the Turing machine exercise (" + (await sideways()) + " px)");
  }

  // AUTO-B1 (§35) — a book SIMULATOR on the same page: «افتح في مختبر الآلات» under it
  {
    console.log(name + ": a book simulator opens in the lab");
    errors.length = 0;
    const panelB = page.getByTestId("tool-panel-automataLab");
    const closeLab = async () => { if (await panelB.isVisible()) await panelB.getByRole("button", { name: "إغلاق مختبر الآلات" }).click(); };
    const labStateNames = () => panelB.locator(".learning-autodesign-staterow .learning-autodesign-statename").allInnerTexts();
    await closeLab();
    const sim = page.getByTestId("simulator"), row = sim.getByTestId("automaton-to-lab");
    await row.scrollIntoViewIfNeeded();
    const simLook = () => sim.evaluate(el => el.querySelector("svg.learning-automaton-svg").outerHTML + "|" + el.querySelector("table")?.outerHTML);
    const before = await simLook();
    const place = await row.evaluate(el => { const r = el.getBoundingClientRect(), b = el.querySelector("button").getBoundingClientRect(), n = el.querySelector("span").getBoundingClientRect(), p = el.parentElement.getBoundingClientRect();
      return { inside: r.left >= p.left - 1 && r.right <= p.right + 1 && b.left >= r.left - 1 && b.right <= r.right + 1 && n.left >= r.left - 1 && n.right <= r.right + 1, tall: Math.round(b.height), under: r.top >= el.previousElementSibling.getBoundingClientRect().bottom - 1 }; });
    check(await row.getByRole("button", { name: "افتح في مختبر الآلات" }).count() === 1 && place.inside && place.under && place.tall >= 44,
      "«افتح في مختبر الآلات» under the simulator: the button (" + place.tall + " px high) and its line whole inside the activity");
    if (shots) await sim.screenshot({ path: path.join(shots, "automata-simulator-to-lab-" + name + ".png") });
    await row.getByRole("button", { name: "افتح في مختبر الآلات" }).click();
    await panelB.getByText(/فُتحت هنا نسخة من آلة المحاكاة في الكتاب/).waitFor({ timeout: 20000 });
    const names = await labStateNames();
    check(await panelB.isVisible() && names.join(",") === "q0,q1,q2" && await panelB.getByLabel("الأبجدية Σ").inputValue() === "a, b" && await panelB.getByRole("radio", { name: "أوتومات منتهٍ غير حتمي" }).isChecked(),
      "the book's tool bar opens its lab with the simulator's machine — a non-deterministic automaton, q0 q1 q2 over {a, b} — and says it is a copy");
    check(await panelB.getByLabel(/^الكلمات/).inputValue() === "ab\naab\nba\nε", "the simulator's example words wait in «كلمات كثيرة»");
    await panelB.getByRole("button", { name: "شغّل الكل" }).click();
    const got = (await panelB.locator("section").filter({ has: page.getByRole("heading", { name: /كلمات كثيرة/ }) }).locator("tbody tr").allInnerTexts()).map(r => r.replace(/\s+/g, " ").trim()).join(" | ");
    check(got === "ab ✓ تُقبل | aab ✓ تُقبل | ba ✗ تُرفض | ε ✗ تُرفض", "«شغّل الكل» in the lab on those words: " + got);
    await panelB.getByRole("button", { name: /^إضافة حالة/ }).click();
    check((await labStateNames()).length === 4 && await simLook() === before, "a state added in the lab: the lab has 4, the book's simulator is exactly as it was");
    if (shots) await page.screenshot({ path: path.join(shots, "automata-simulator-lab-" + name + ".png"), fullPage: false });
    await closeLab();
    const tmRow = page.getByTestId("simulator-tm").getByTestId("automaton-to-lab");
    await tmRow.scrollIntoViewIfNeeded();
    await tmRow.getByRole("button", { name: "افتح في مختبر الآلات" }).click();
    await panelB.getByText(/فُتحت هنا نسخة من آلة المحاكاة في الكتاب/).waitFor({ timeout: 20000 });
    check((await labStateNames()).join(",") === "q0,q1,qa" && await panelB.getByRole("radio", { name: "آلة تورنغ" }).isChecked() && await panelB.getByLabel(/^الكلمات/).inputValue() === "aa\na",
      "a Turing machine's simulator: the lab's machine is replaced by it (q0 q1 qa), its words too");
    await closeLab();
    const md = page.getByTestId("machine-design");
    await md.getByRole("button", { name: /^إضافة حالة/ }).click();
    const mdButton = md.getByRole("button", { name: "افتح في مختبر الآلات" });
    await mdButton.scrollIntoViewIfNeeded();
    await mdButton.click();
    await panelB.getByText(/فُتحت هنا نسخة من آلتك في التمرين/).waitFor({ timeout: 20000 });
    check(await panelB.getByRole("radio", { name: "أوتومات مكدّس" }).isChecked() && (await labStateNames()).length === await md.locator(".learning-autodesign-staterow").count(),
      "the push-down «صمّم الآلة» exercise: «افتح في مختبر الآلات» opens a copy of the learner's own machine");
    await closeLab();
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the simulators and their button (" + (await sideways()) + " px)");
    check(errors.length === 0, "no page or console error (" + errors.slice(0, 2).join(" | ") + ")");
    check(foreign.length === 0, "nothing fetched from another origin (" + foreign.slice(0, 2).join(" | ") + ")");

    // AUTO-B2 (§36) — a task of the book with no simulator: «ابنِها في مختبر الآلات»
    console.log(name + ": a book task opens the lab on its empty machine");
    errors.length = 0;
    const start = page.getByTestId("lab-start"), startRow = start.getByTestId("automaton-lab-start");
    await startRow.waitFor({ timeout: 20000 });
    await startRow.scrollIntoViewIfNeeded();
    const frame = await start.evaluate(el => { const a = el.querySelector(".learning-activity"), r = a.getBoundingClientRect(), b = el.querySelector("[data-testid=automaton-lab-start] button").getBoundingClientRect(), n = el.querySelector("[data-testid=automaton-lab-start] span").getBoundingClientRect();
      return { title: a.querySelector(".learning-activity-title")?.textContent, desc: a.querySelector(".learning-activity-desc")?.textContent ?? "", controls: a.querySelectorAll(".learning-activity-ctl").length, tall: Math.round(b.height),
        inside: b.left >= r.left - 1 && b.right <= r.right + 1 && n.left >= r.left - 1 && n.right <= r.right + 1 && b.bottom <= r.bottom + 1 && n.bottom <= r.bottom + 1 }; });
    check(frame.title === "ابنِها في مختبر الآلات" && frame.desc.includes("L2 إلى L5") && frame.controls === 0 && frame.inside && frame.tall >= 44,
      "the block in the reader's frame: its title, the task's line, no «توسيع» / «إعادة تعيين», the button (" + frame.tall + " px high) and its note whole inside");
    check((await startRow.innerText()).includes("أوتومات مكدّس") && (await startRow.innerText()).replace(/\s+/g, " ").includes("Σ = {a, b}"), "the note names what opens: a push-down automaton over {a, b}");
    if (shots) await start.screenshot({ path: path.join(shots, "automata-lab-start-" + name + ".png") });
    // the lab still holds the push-down exercise's copy — a machine being built: it must stay, and the task's empty machine be only offered
    const builtBefore = (await md.locator(".learning-autodesign-staterow").count());
    await startRow.getByRole("button", { name: "ابنِها في مختبر الآلات" }).click();
    const offer = panelB.getByTestId("alab-task-offer");
    await offer.waitFor({ timeout: 20000 });
    check(await panelB.isVisible() && (await labStateNames()).length === builtBefore && builtBefore >= 2 && (await offer.innerText()).includes("بقيت كما هي") && await panelB.getByText(/مختبر فارغ لمسألة الكتاب/).count() === 0,
      "the button while a machine is being built in the lab: its " + builtBefore + " states stay, and the task's empty machine is only offered");
    const offerBox = await offer.evaluate(el => { const r = el.getBoundingClientRect(), b = el.querySelector("button").getBoundingClientRect(), p = el.closest("[data-testid=tool-panel-automataLab]").getBoundingClientRect(); return { text: el.querySelector("button").innerText.replace(/\s+/g, " "), inside: b.left >= p.left - 1 && b.right <= p.right + 1 && r.left >= p.left - 1 && r.right <= p.right + 1, tall: Math.round(b.height) }; });
    check(offerBox.text.includes("أوتومات مكدّس") && offerBox.text.includes("Σ = {a, b}") && offerBox.inside, "the offer names the task's machine, whole inside the panel (" + offerBox.text + ", " + offerBox.tall + " px high)");
    if (shots) await page.screenshot({ path: path.join(shots, "automata-lab-start-offer-" + name + ".png"), fullPage: false });
    await offer.getByRole("button").click();
    await panelB.getByText(/مختبر فارغ لمسألة الكتاب/).waitFor({ timeout: 20000 });
    check((await labStateNames()).join(",") === "q0" && await panelB.getByRole("radio", { name: "أوتومات مكدّس" }).isChecked() && await panelB.getByLabel("الأبجدية Σ").inputValue() === "a, b" && await offer.count() === 0,
      "the offer's own press starts the task's machine: a push-down automaton, one state, Σ = a, b; the offer is gone");
    await closeLab();
    // nothing built yet: another task's button replaces it at once
    const tmStart = page.getByTestId("lab-start-tm").getByTestId("automaton-lab-start");
    await tmStart.scrollIntoViewIfNeeded();
    await tmStart.getByRole("button", { name: "ابنِ آلة السؤال 1 في مختبر الآلات" }).or(tmStart.getByRole("button", { name: "ابنِها في مختبر الآلات" })).first().click();
    await panelB.getByRole("radio", { name: "آلة تورنغ" }).and(panelB.locator(":checked")).waitFor({ timeout: 20000 });
    check((await labStateNames()).join(",") === "q0" && await panelB.getByLabel("الأبجدية Σ").inputValue() === "1, #" && await offer.count() === 0 && await panelB.getByText(/مختبر فارغ لمسألة الكتاب/).count() === 1,
      "nothing built yet: another task (a Turing machine over {1, #}) opens at once, with no offer");
    await panelB.getByRole("button", { name: /^إضافة حالة/ }).click();
    await closeLab();
    await startRow.scrollIntoViewIfNeeded();
    await startRow.getByRole("button", { name: "ابنِها في مختبر الآلات" }).click();
    await offer.waitFor({ timeout: 20000 });
    check((await labStateNames()).join(",") === "q0,q1" && await panelB.getByRole("radio", { name: "آلة تورنغ" }).isChecked() && await panelB.getByLabel("الأبجدية Σ").inputValue() === "1, #",
      "back on the page, the first task's button again: the Turing machine being built (q0 q1) is exactly as it was");
    await closeLab();
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the task's block (" + (await sideways()) + " px)");
    check(errors.length === 0, "no page or console error (" + errors.slice(0, 2).join(" | ") + ")");
    check(foreign.length === 0, "nothing fetched from another origin (" + foreign.slice(0, 2).join(" | ") + ")");
  }

  // AUTO-A8 — the exam question «تصميم أوتومات»
  console.log(name + ": the exam question «تصميم أوتومات»");
  errors.length = 0;
  await page.goto(origin + "/browser-harness/automaton-question.html");
  const stu = page.getByTestId("automaton-design-response");
  await stu.waitFor({ timeout: 20000 });
  const savedAnswer = async () => JSON.parse((await page.getByTestId("saved-answer").textContent()) || "null");
  const qcell = (scope, from, symbol) => scope.getByLabel("من " + from + " بالرمز " + symbol + " إلى", { exact: true });
  check(!/تحقّق من الآلة|مختبر الآلات/.test(await stu.innerText()), "the exam's builder has no «تحقّق» and no lab hand-over");
  if (name === "desktop") {
    const canvas = stu.getByTestId("alab-canvas");
    const centre = () => canvas.evaluate(el => el.scrollIntoView({ block: "center" }));
    const center = async q => { const b = await canvas.locator("g.learning-automaton-state").filter({ hasText: new RegExp("^" + q + "$") }).locator("circle").first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    await centre();
    let b = await canvas.boundingBox();
    await page.mouse.dblclick(b.x + b.width - 12, (await center("q0")).y);
    await stu.getByText(/^أُضيفت الحالة q1\.$/).waitFor({ timeout: 5000 });
    await centre(); b = await canvas.boundingBox();
    await page.mouse.dblclick((await center("q0")).x, b.y + b.height - 12);
    await stu.getByText(/^أُضيفت الحالة q2\.$/).waitFor({ timeout: 5000 });
    await centre(); b = await canvas.boundingBox();
    await page.mouse.dblclick(b.x + b.width - 12, b.y + b.height - 12);
    await stu.getByText(/^بلغت الحد: 3 حالة\.$/).waitFor({ timeout: 5000 });
    check(true, "student, desktop: the drawing adds q1, q2 and refuses a fourth state (the question's limit, 3)");
    await centre();
    const pick = await center("q0");
    await page.mouse.click(pick.x, pick.y);                                           // q0 chosen: its four link handles (A16a)
    const hb = await canvas.locator("circle[data-handle=link]").nth(1).boundingBox();
    const from = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 }, to = await center("q1");
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(from.x + (to.x - from.x) * k / 8, from.y + (to.y - from.y) * k / 8);
    await page.mouse.up();
    await stu.getByRole("group", { name: "رمز السهم من q0 إلى q1" }).getByRole("button", { name: "1", exact: true }).click();
    const a = await savedAnswer();
    // AUTO-A9 — the answer is the machine and, beside it, where the double-clicked states were put (presentation only)
    check(a && a.kind === "automatonDesign" && JSON.stringify(Object.keys(a).sort()) === '["kind","layout","machine"]' && JSON.stringify(a.machine) === JSON.stringify({ states: ["q0", "q1", "q2"], start: "q0", accept: [], transitions: [["q0", "1", "q1"]] })
      && Array.isArray(a.layout.q1) && Array.isArray(a.layout.q2),
      "student, desktop: the saved answer is the machine, with where q1 and q2 were put (" + JSON.stringify(a) + ")");
  } else {
    check(await stu.getByTestId("alab-canvas").count() === 0, "student, phone: no drawing editor (the table)");
    await stu.getByRole("button", { name: /إضافة حالة/ }).click();
    await qcell(stu, "q0", "1").selectOption("q1");
    const a = await savedAnswer();
    check(a && JSON.stringify(a.machine.transitions) === '[["q0","1","q1"]]', "student, phone: the table's arrow is the saved answer");
    check(await sideways() <= 1, "phone: no sideways scroll in the exam question (" + (await sideways()) + " px)");
  }
  const tea = page.getByTestId("qt-editor-automatonDesign");
  check(/الآلة النموذجية \(مفتاح التصحيح\) مفقودة/.test(await tea.innerText()), "teacher: a new question blocks until the reference is built");
  const ref = page.getByTestId("automaton-reference");
  await ref.getByRole("button", { name: /إضافة حالة/ }).click();
  await ref.getByLabel("قبول").nth(1).check();
  for (const [f, s, t] of [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q1"], ["q1", "b", "q0"]]) await qcell(ref, f, s).selectOption(t);
  const saved = JSON.parse(await page.getByTestId("saved-question").textContent());
  check(JSON.stringify(saved.answer.reference) === JSON.stringify({ states: ["q0", "q1"], start: "q0", accept: ["q1"], transitions: [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q1"], ["q1", "b", "q0"]] })
    && await page.getByTestId("automaton-question-issues").count() === 0, "teacher: the reference built with the table is the private key; the question is complete");
  // AUTO-A8b — the teacher's review (both machines drawn, the stored word) and the student's released breakdown
  const rv = page.getByTestId("automaton-design-review");
  await rv.scrollIntoViewIfNeeded();
  const drawnStates = async id => (await page.getByTestId(id).locator("g.learning-automaton-state text").allTextContents()).join(",");
  check(await drawnStates("automaton-review-student") === "p0,p1" && await drawnStates("automaton-review-reference") === "q0,q1,q2"
    && /الكلمة\s*b\s*يجب أن تُرفض، لكن آلة الطالب تقبلها/.test(await page.getByTestId("automaton-review-word").innerText()), "review: both machines drawn and the separating word in words");
  await page.getByTestId("result-breakdown").locator("summary").click();
  check(/الكلمة\s*b\s*كان يجب أن تُرفض، لكن آلتك تقبلها/.test(await page.getByTestId("breakdown-automaton").innerText()), "the student's released breakdown: one line with the word");
  // AUTO-S7 (§33) — the exam question's drawings, measured: the student's and the teacher's editors (a desktop), the review's two machines
  await inLook("the exam question's page");
  await whole(name + ": the exam question «تصميم أوتومات», the page", page.locator("#root"), { drawings: name === "desktop" ? 4 : 2 });
  await whole(name + ": the exam question «تصميم أوتومات», the teacher's review", page.getByTestId("review"), { drawings: 2, rest: 2, rings: 1 });
  if (name === "desktop") {
    check((await editorLook(stu.getByTestId("alab-canvas"))).leftFirst && (await editorLook(page.getByTestId("teacher").getByTestId("alab-canvas"))).leftFirst, "the exam question: «←» stands at the left of «→» in the student's editor and in the teacher's");
  }
  if (shots) await page.screenshot({ path: path.join(shots, "automaton-question-" + name + ".png"), fullPage: true });
  if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the teacher's editor (" + (await sideways()) + " px)");
  // AUTO-A11a — the exam question «تصميم آلة»: a Turing machine that computes, built with the lab's rows ($ typed as a tape symbol); the
  // saved answer is the machine as written (never a verdict); the teacher switches the question to a computing Turing machine and builds
  // the private reference — the question is then complete
  {
    console.log(name + ": the exam question «تصميم آلة»");
    await page.goto(origin + "/browser-harness/machine-question.html");
    const mq = page.getByTestId("machine-design-response");
    await mq.waitFor({ timeout: 20000 });
    const saved = async () => JSON.parse((await page.getByTestId("saved-answer").textContent()) || "null");
    check(!/تحقّق من الآلة|مختبر الآلات/.test(await mq.innerText()) && /111 → \$11111\$/.test(await mq.innerText()), name + ": the exam's machine builder has no «تحقّق»; the task shows its example");
    await mq.getByRole("button", { name: /إضافة حالة/ }).click();
    await mq.getByRole("button", { name: /إضافة حالة/ }).click();
    await mq.getByLabel("قبول").nth(2).check();
    await mq.getByRole("button", { name: "إضافة انتقال" }).click();
    await mq.getByLabel("الانتقال 1: يكتب").fill("$");
    await mq.getByLabel("الانتقال 1: إلى").selectOption("q1");
    await mq.getByRole("button", { name: "إضافة انتقال" }).click();
    await mq.getByLabel("الانتقال 2: من").selectOption("q1");
    await mq.getByLabel("الانتقال 2: يقرأ").fill("∆");
    await mq.getByLabel("الانتقال 2: يكتب").fill("$");
    await mq.getByLabel("الانتقال 2: الحركة").selectOption("S");
    await mq.getByLabel("الانتقال 2: إلى").selectOption("q2");
    const a = await saved();
    check(a && a.kind === "machineDesign" && Object.keys(a).every(k => ["kind", "machine", "layout"].includes(k)) && JSON.stringify(a.machine.transitions) === JSON.stringify([{ from: "q0", read: "1", write: "$", move: "R", to: "q1" }, { from: "q1", read: "∆", write: "$", move: "S", to: "q2" }]) && JSON.stringify(a.machine.accept) === "[\"q2\"]",
      name + ": the saved answer is the machine as written — the two rows, the accepting state, nothing else");
    if (name === "desktop") {
      // AUTO-A12 — on the drawing: move q1 one cell down; the saved answer is the SAME machine with where q1 was put
      const canvas = mq.getByTestId("alab-canvas");
      await canvas.scrollIntoViewIfNeeded();
      await mq.getByLabel("الحالة", { exact: true }).selectOption("q1");
      await mq.getByRole("group", { name: "انقل q1 خانة" }).getByRole("button", { name: "أسفل" }).click();
      const moved = await saved();
      check(JSON.stringify(moved.machine) === JSON.stringify(a.machine) && Array.isArray(moved.layout && moved.layout.q1),
        name + ": moving q1 on the drawing saves the same machine with where q1 was put (" + JSON.stringify(moved.layout) + ")");
    }
    const run = mq.locator("section").filter({ has: page.getByRole("heading", { name: /شغّل آلتك خطوة خطوة/ }) });
    await run.getByLabel("الكلمة", { exact: true }).fill("1");
    await run.getByRole("button", { name: "شغّل", exact: true }).click();
    await run.getByRole("button", { name: "النهاية" }).click();
    check(await run.getByText(/الكلمة 1 مقبولة/).count() === 1, name + ": the student runs the own machine step by step («1» accepted) — never against the reference");
    check((await mq.getByTestId("alab-canvas").count()) === (name === "desktop" ? 1 : 0), name + ": the drawing editor " + (name === "desktop" ? "on the desktop" : "not on the phone"));
    const ed = page.getByTestId("qt-editor-machineDesign");
    await ed.getByRole("radio", { name: /آلة تورنغ/ }).check();
    await ed.getByRole("radio", { name: /تحسب دالة/ }).check();
    await ed.getByLabel(/^الأبجدية \(رموز/).fill("1");
    const ref = ed.getByTestId("machine-reference");
    await ref.getByRole("button", { name: "إضافة انتقال" }).click();
    await ref.getByLabel("الانتقال 1: يكتب").fill("$");
    await ref.getByLabel("الانتقال 1: الحركة").selectOption("S");
    await ref.getByLabel("قبول").first().check();
    const sq = JSON.parse((await page.getByTestId("saved-question").textContent()) || "{}");
    check(sq.machineDesign && sq.machineDesign.machine === "TM" && sq.machineDesign.mode === "compute" && sq.machineDesign.leftEnd === true && JSON.stringify(sq.machineDesign.alphabet) === "[\"1\"]"
      && sq.answer && sq.answer.reference && sq.answer.reference.transitions.length === 1 && await page.getByTestId("machine-question-issues").count() === 0,
      name + ": teacher: a computing Turing machine on the book's tape (├); the reference built with the rows is the private key; the question is complete (" + JSON.stringify(sq).slice(0, 160) + ")");
    // AUTO-A11b — the teacher's review (both Turing machines drawn, the stored verdict in words) and the student's released breakdown
    const mrv = page.getByTestId("machine-design-review");
    await mrv.scrollIntoViewIfNeeded();
    const drawn = async id => (await page.getByTestId(id).locator("g.learning-automaton-state text").allTextContents()).join(",");
    check(await drawn("machine-review-student") === "p0,p1" && await drawn("machine-review-reference") === "q0,q1,q2"
      && /على المدخل ε \(الكلمة الفارغة\) الجواب الصحيح «ε»، وآلة الطالب تعطي لا جواب بين علامتي \$/.test(await page.getByTestId("machine-review-verdict").innerText()), name + ": review: both Turing machines drawn and the function's expected / given answers in words");
    await page.getByTestId("result-breakdown").locator("summary").click();
    const lines = await page.getByTestId("breakdown-machine").allInnerTexts();
    check(lines.length === 2 && /على المدخل\s*1\s*الجواب الصحيح\s*«111»، وآلتك تعطي\s*«11»/.test(lines[0]) && /حتى الطول 8 \(511 كلمة\). هذا فحص وليس برهانًا/.test(lines[1]), name + ": the student's released breakdown: one line per machine question («" + lines.join(" | ").slice(0, 120) + "»)");
    await whole(name + ": the exam question «تصميم آلة», the page", page.locator("#root"), { drawings: name === "desktop" ? 4 : 2 });
    await whole(name + ": the exam question «تصميم آلة», the teacher's review", page.getByTestId("review"), { drawings: 2, rest: 2, rings: 1 });
    if (shots) await page.screenshot({ path: path.join(shots, "machine-question-" + name + ".png"), fullPage: true });
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the machine question (" + (await sideways()) + " px)");
  }
  // AUTO-A15a — the exam question «تتبّع تشغيل آلة»: the student sees the machine as a TABLE (no player, no run button), writes the run with
  // the symbol buttons (├ ∆ never typed) and the head chosen from the cells, and the verdict; the saved answer is the rows as written. The
  // teacher writes a push-down automaton in the book's notation and sees the true run; the key stays empty
  {
    console.log(name + ": the exam question «تتبّع تشغيل آلة»");
    await page.goto(origin + "/browser-harness/machine-trace.html");
    const tr = page.getByTestId("machine-trace-response");
    await tr.waitFor({ timeout: 20000 });
    const saved = async () => JSON.parse((await page.getByTestId("saved-answer").textContent()) || "null");
    check(/آلة تورنغ — الانتقالات/.test(await tr.getByTestId("machine-trace-machine").innerText()) && await tr.locator("svg, canvas").count() === 0
      && await tr.getByRole("button", { name: /شغّل/ }).count() === 0, name + ": the machine is a table — no drawing to run, no «شغّل»");
    const rowN = k => tr.getByTestId("machine-trace-row").nth(k);
    const fillRow = async (k, state, cells, head) => {
      await rowN(k).getByLabel("الحالة").selectOption(state);
      const tape = rowN(k).getByRole("textbox");
      await tape.fill("");
      for (const c of cells) await rowN(k).getByRole("button", { name: "أضف " + c, exact: true }).click();
      await rowN(k).getByLabel("موضع الرأس").selectOption(String(head));
    };
    await fillRow(0, "q0", ["├", "a", "b"], 1);
    await tr.getByRole("button", { name: /أضف خطوة/ }).click();
    await fillRow(1, "q0", ["├", "A", "b"], 2);
    await tr.getByRole("button", { name: /أضف خطوة/ }).click();
    await rowN(2).getByLabel("الحالة").selectOption("q1");
    await tr.getByLabel("الكلمة مقبولة").check();
    const a = await saved();
    check(a && JSON.stringify(a) === JSON.stringify({ kind: "machineTrace", rows: [{ state: "q0", tape: "├[a]b" }, { state: "q0", tape: "├A[b]" }, { state: "q1", tape: "├A[b]" }], verdict: "accept" }),
      name + ": the saved answer is the three rows as written (├ and the head by buttons) and the verdict — " + JSON.stringify(a));
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the trace question (" + (await sideways()) + " px)");
    const ed = page.getByTestId("qt-editor-machineTrace");
    await ed.getByRole("radio", { name: "أوتومات مكدّس" }).check();
    await ed.getByLabel(/^حالات القبول/).fill("q1");
    await ed.getByLabel(/^الانتقالات، سطر لكل انتقال/).fill("q0 → q0 : ادفع a,⏊/A\nq0 → q0 : ادفع a,A/A\nq0 → q1 : اسحب b,A/A\nq1 → q1 : اسحب b,A/A");
    await ed.getByLabel(/^الكلمة التي يتتبّعها الطالب/).fill("aabb");
    check(await ed.getByRole("radio", { name: "أوتومات مكدّس" }).isChecked() && !(await ed.getByRole("radio", { name: "أوتومات منتهٍ غير حتمي" }).isChecked()), name + ": the kind's radio shows «أوتومات مكدّس» chosen (one radio group)");
    const run = await ed.getByTestId("machine-trace-true-run").locator("li").allInnerTexts();
    const sq = JSON.parse((await page.getByTestId("saved-question").textContent()) || "{}");
    check(JSON.stringify(run.map(t => t.replace(/\s+/g, " "))) === JSON.stringify(["q0 ⏊", "q0 ⏊A", "q0 ⏊AA", "q1 ⏊A", "q1 ⏊"]) && sq.machineTrace.machine.kind === "PDA" && sq.machineTrace.word === "aabb"
      && JSON.stringify(sq.answer) === "{}" && await page.getByTestId("machine-trace-issues").count() === 0,
      name + ": teacher: a push-down automaton in the book's notation; the true run shown (" + run.join(" | ") + "); the key stays empty; the question is complete");
    if (shots) await page.screenshot({ path: path.join(shots, "machine-trace-" + name + ".png"), fullPage: true });
    if (name === "phone") check(await sideways() <= 1, "phone: no sideways scroll with the trace editor (" + (await sideways()) + " px)");
  }
  // AUTO-S7 (§33) — the question where a student meets it: on the exam's paper (`.interactive-exam-page`), once for every presentation
  // preset (the drawing's lines are then the preset's own colours) and once for every theme of an exam without a presentation. The
  // paper is a light island: in the dark look the page around it is dark and every paper, with its drawing, is as in the light look.
  if (name === "desktop") {
    console.log(name + ": the question on the exam's paper");
    await page.goto(origin + "/browser-harness/automata-exam-paper.html");
    const papers = page.getByTestId("exam-paper"), names = await papers.evaluateAll(els => els.map(e => e.getAttribute("data-paper")));
    await page.waitForFunction(n => document.querySelectorAll('[data-testid="exam-paper"] [data-testid="alab-canvas"] .learning-automaton-ring').length >= n, names.length, { timeout: 20000 });
    const presets = names.filter(x => x.startsWith("preset ")).length, themes = names.filter(x => x.startsWith("theme ")).length;
    check(presets >= 10 && themes >= 5 && presets + themes === names.length, "exam paper: " + presets + " presentation presets and " + themes + " exam themes, each with the student's drawing editor");
    // each paper really is the preset it names: a palette the exam's own contrast policy refuses is replaced by the safe default preset
    // (data-xp-fallback) — a paper that fell back would be measured as another preset's
    const shown = await papers.evaluateAll(els => els.filter(e => e.getAttribute("data-paper").startsWith("preset ")).map(e => { const r = e.querySelector(".exam-presentation"); return e.getAttribute("data-paper") + "→" + (r ? r.getAttribute("data-xp-preset") + (r.hasAttribute("data-xp-fallback") ? " (fallback)" : "") : "none"); }));
    const strayed = shown.filter(s => { const [paper, got] = s.split("→"); return "preset " + got !== paper; });
    check(shown.length === presets && strayed.length === 0, "exam paper: each of the " + presets + " preset papers shows the preset it names, none fell back to the default" + (strayed.length ? " — " + strayed.join(" | ") : ""));
    await inLook("the exam paper's page");
    const bad = [], notLight = [], seen = { line: Infinity, word: Infinity, lineAt: "", wordAt: "" };
    for (let i = 0; i < names.length; i++) {
      const l = await drawingsLook(papers.nth(i));
      if (!lookOk(l) || l.rest < 1 || l.rings < 1) bad.push(names[i] + " (" + lookSays(l) + ")");
      if (l.dark !== 0 || l.schemes.join() !== "light") notLight.push(names[i] + " (" + l.schemes.join() + ")");
      if (l.leastLine < seen.line) { seen.line = l.leastLine; seen.lineAt = names[i]; }
      if (l.leastWord < seen.word) { seen.word = l.leastWord; seen.wordAt = names[i]; }
    }
    check(bad.length === 0, "exam paper" + (dark ? " (dark page)" : "") + ": on each of the " + names.length + " papers a state at rest, the accept ring and the arrows are 3:1 or more on the sheet and the words 4.5:1 or more (the least line " + seen.line.toFixed(2) + " in «" + seen.lineAt + "», the least word " + seen.word.toFixed(2) + " in «" + seen.wordAt + "»)" + (bad.length ? " — " + bad.join(" | ") : ""));
    check(notLight.length === 0, "exam paper" + (dark ? " (dark page): every paper stays a light sheet in the light scheme — a light island" : ": every paper is a light sheet") + (notLight.length ? " — " + notLight.join(" | ") : ""));
    check((await editorLook(papers.first().getByTestId("alab-canvas"))).leftFirst, "exam paper: «←» stands at the left of «→»");
    if (shots) await page.screenshot({ path: path.join(shots, "automata-exam-paper.png"), fullPage: true });
  }
  check(errors.length === 0, "no page or console error (" + errors.slice(0, 2).join(" | ") + ")");
  check(foreign.length === 0, "nothing fetched from another origin (" + foreign.slice(0, 2).join(" | ") + ")");
  await ctx.close();
}
// AUTO-J1 (§34) — the same lab as an EXAM page mounts it (`?exam`: the tool bar without the book's hand-over): no «ملف», no file chooser
// in the page, and the picture «حفظ صورة» saves there carries no machine — stacked, and in the studio
{
  console.log("the lab on an exam page 1280×900");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(origin + "/browser-harness/automata-lab.html?exam");
  await page.getByTestId("student-tools-button").click();
  await page.getByRole("button", { name: "مختبر الآلات" }).click();
  const lab = page.getByTestId("tool-automataLab");
  await lab.waitFor({ timeout: 20000 });
  await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
  const none = async () => await lab.getByTestId("alab-files").count() === 0 && await page.locator("input[type=file]").count() === 0 && await lab.getByRole("button", { name: /ملف/ }).count() === 0;
  check(await none(), "an exam page's lab: no «ملف», no file chooser anywhere in the page (stacked)");
  const plain = await downloaded(page, () => lab.getByTestId("save-drawing").click());
  const chunks = pngChunks(plain.bytes);
  check(plain.name === "machine.png" && !!chunks && carriedText(chunks) === "" && !chunks.some(c => c.type === "iTXt" || c.type === "tEXt" || c.type === "zTXt"), "its «حفظ صورة»: a sound PNG with no text chunk at all — no machine leaves an exam inside a picture");
  await page.getByTestId("tool-fullscreen").click();
  check(await lab.getAttribute("data-layout") === "studio" && await none(), "the same in the studio: no «ملف» in the tool bar");
  const plain2 = await downloaded(page, () => lab.getByTestId("save-drawing").click());
  check(carriedText(pngChunks(plain2.bytes)) === "" && !!pngChunks(plain2.bytes), "the studio's «حفظ صورة» there: no machine in the picture");
  check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
  await ctx.close();
}
// AUTO-S5 (§30) — medium screens, each its own window (a full-screen window is not resized): a Turing machine's run, the longest stage
for (const [w, h] of [[1366, 768], [1280, 720], [1024, 768]]) {
  console.log("studio " + w + "×" + h);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(origin + "/browser-harness/automata-lab.html");
  await page.getByTestId("student-tools-button").click();
  await page.getByRole("button", { name: "مختبر الآلات" }).click();
  const lab = page.getByTestId("tool-automataLab");
  await lab.waitFor({ timeout: 20000 });
  await page.getByTestId("tool-fullscreen").click();
  check(await lab.getAttribute("data-layout") === "studio", "the studio layout");
  const rows = sel => page.evaluate(q => { const b = document.querySelector(q), kids = [...b.querySelectorAll("button, input, select")].filter(e => e.getBoundingClientRect().width > 0); return new Set(kids.map(e => Math.round(e.getBoundingClientRect().top / 20))).size; }, sel);
  check(await rows(".alab-bar") === 1, "the tool bar is one row (an automaton)");
  // AUTO-J1 (§34) — the studio's «ملف»: one button in that row; its menu opens inside the window; real downloads and a real file chooser
  {
    const fileButton = lab.getByTestId("alab-file-menu");
    await lab.getByRole("button", { name: /^افتح مثالًا/ }).first().click();
    await fileButton.click();
    const menu = lab.getByRole("menu", { name: "ملف الآلة" });
    const mb = await menu.boundingBox(), bb = await fileButton.boundingBox();
    const onTop = await menu.evaluate(el => [...el.querySelectorAll("[role=menuitem]")].every(i => { const r = i.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return hit === i || i.contains(hit); }));
    check(!!mb && mb.x >= 0 && mb.x + mb.width <= w && mb.y >= bb.y + bb.height - 1 && mb.y + mb.height <= h && onTop && await menu.getByRole("menuitem").count() === 3,
      "«ملف»: its menu of 3 actions opens under the button, whole inside the window and above the drawing (" + (mb ? Math.round(mb.width) + "×" + Math.round(mb.height) + " at " + Math.round(mb.x) + "," + Math.round(mb.y) : "none") + ")");
    check(await page.evaluate(() => document.activeElement?.getAttribute("role") === "menuitem"), "the menu's first action has the focus");
    if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-file-menu-" + w + "x" + h + ".png"), fullPage: false });
    const json = await downloaded(page, () => menu.getByRole("menuitem", { name: "احفظ ملف JSON" }).click());
    check(json.name === "machine.json" && await menu.count() === 0 && JSON.parse(json.bytes.toString("utf8")).automaton.kind === "DFA", "«احفظ ملف JSON» from the menu: a real download, and the menu closes");
    await fileButton.click();
    const png = await downloaded(page, () => menu.getByRole("menuitem", { name: /^احفظ صورة PNG/ }).click());
    check(carriedText(pngChunks(png.bytes)) === json.bytes.toString("utf8"), "«احفظ صورة PNG» from the menu: the studio's clean drawing, a sound PNG that carries the machine");
    const inked = await labelInk(lab, png.bytes);
    check(!!inked && inked.length >= 1 && inked.every(l => l.ink >= 12), "and the symbols on its arrows are in it (" + (inked ?? []).map(l => "«" + l.text + "» " + l.ink + " px").join(", ") + ")");
    const edge = await pictureEdge(page, png.bytes);
    check(!!edge && edge.clear === 0 && edge.oneColour, "and its background covers all of it (" + (edge ? edge.clear + " of " + edge.edge + " edge pixels see-through" : "not read") + ")");
    await lab.getByRole("button", { name: "آلة جديدة" }).click();
    await fileButton.click();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), menu.getByRole("menuitem", { name: "افتح من ملف…" }).click()]);
    await chooser.setFiles({ name: "machine.png", mimeType: "image/png", buffer: png.bytes });
    await lab.getByTestId("alab-file-said").waitFor({ timeout: 15000 });
    check(/الحالات: 2/.test(await lab.getByTestId("alab-status").innerText()) && await lab.getByTestId("alab-canvas").locator(".learning-automaton-state").count() === 2,
      "«افتح من ملف…» from the menu (the real file chooser): the machine is on the studio's drawing");
    await lab.getByRole("button", { name: "تراجع", exact: true }).click();
    check(/الحالات: 1/.test(await lab.getByTestId("alab-status").innerText()), "the drawing's «تراجع» brings back the machine the file replaced");
    check(await rows(".alab-bar") === 1, "the tool bar is still one row with «ملف» and its line under it");
    await lab.getByRole("button", { name: "آلة جديدة" }).click();
  }
  await lab.getByTestId("alab-kind").selectOption("TM");
  await lab.getByRole("button", { name: /^افتح مثالًا: كلمات من a طولها زوجي/ }).click();   // found by its whole NAME, whatever of its label shows
  await lab.getByLabel("جرّب كلمة").fill("aa");
  await lab.getByRole("button", { name: "شغّل خطوة خطوة" }).click();
  await lab.getByRole("button", { name: "الخطوة التالية" }).click();
  const fit = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), sh = r('[data-testid="alab-canvas"]'), st = r(".alab-statusbar"), body = document.querySelector(".alab-stage-body");
    return { sheetH: Math.round(sh.height), inside: sh.bottom <= st.top + 1, stageScrolls: body.scrollHeight > body.clientHeight + 1, page: document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1 }; });
  check(fit.inside && !fit.stageScrolls && fit.sheetH >= 170 && fit.page, "a Turing machine's run: the whole sheet above the status bar (" + fit.sheetH + " px high), the stage and the page do not scroll");
  // from 1280 px the word's row is one row during a run; at 1024 px its last button may go under it (the sheet above still fits)
  const wordRows = await rows(".alab-run-form");
  check(w >= 1280 ? wordRows === 1 : wordRows <= 2, "the word's row during the run: " + wordRows + " row(s) (one from 1280 px; two at most under it)");
  check(await lab.getByRole("button", { name: "إنهاء التشغيل" }).isVisible(), "«إنهاء التشغيل» is found by its whole name");
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-studio-" + w + "x" + h + ".png"), fullPage: false });
  check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
  await ctx.close();
}
// Fix (§38; owner report 2026-12-11: «اختار الملف أو الصورة ولا شيء يحدث») — the studio is the tool bar's full screen, which asks for the
// browser's own. A browser leaves its own full screen when a page opens its file window; here that is done by the page's own
// `exitFullscreen()` while the file chooser is open (the chooser this check answers is the real one, without the system's window).
{
  console.log("studio: a file opened while the browser leaves its own full screen");
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(origin + "/browser-harness/automata-lab.html");
  await page.getByTestId("student-tools-button").click();
  await page.getByRole("button", { name: "مختبر الآلات" }).click();
  const lab = page.getByTestId("tool-automataLab");
  await lab.waitFor({ timeout: 20000 });
  const fullButton = page.getByTestId("tool-fullscreen"), fileButton = lab.getByTestId("alab-file-menu"), menu = lab.getByRole("menu", { name: "ملف الآلة" });
  const native = () => page.evaluate(() => !!document.fullscreenElement);
  const place = async () => ({ studio: await lab.getAttribute("data-layout") === "studio", overlay: await page.locator(".stt-panel.is-fullscreen").count() === 1, native: await native() });
  const enter = async () => { await fullButton.click(); await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 15000 }); };
  await enter();
  const at = await place();
  check(at.studio && at.overlay && at.native, "the studio: the tool bar's full screen, and the browser's own");
  await lab.getByRole("button", { name: /^افتح مثالًا/ }).first().click();
  await fileButton.click();
  const json = await downloaded(page, () => menu.getByRole("menuitem", { name: "احفظ ملف JSON" }).click());
  await fileButton.click();
  const png = await downloaded(page, () => menu.getByRole("menuitem", { name: /^احفظ صورة PNG/ }).click());
  for (const [what, file] of [["a JSON file", { name: "machine.json", mimeType: "application/json", buffer: json.bytes }], ["a picture", { name: "machine.png", mimeType: "image/png", buffer: png.bytes }]]) {
    const now = await place();
    if (!now.native) { if (now.overlay) await fullButton.click(); await enter(); }   // the browser's own full screen again (a press each)
    await lab.getByRole("button", { name: "آلة جديدة" }).click();
    await fileButton.click();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), menu.getByRole("menuitem", { name: "افتح من ملف…" }).click()]);
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 15000 });
    await page.waitForTimeout(300);   // (the page has heard it)
    const left = await place();
    check(left.studio && left.overlay && !left.native, what + ": the browser left its own full screen for the file window — the lab is still the studio, filling the window");
    await chooser.setFiles(file);
    const opened = await lab.getByTestId("alab-file-said").waitFor({ timeout: 5000 }).then(() => true, () => false);
    check(opened && /^فُتحت الآلة من الملف/.test(await lab.getByTestId("alab-file-said").innerText()) && /الحالات: 2/.test(await lab.getByTestId("alab-status").innerText())
      && await lab.getByTestId("alab-canvas").locator(".learning-automaton-state").count() === 2 && (await place()).studio,
      what + " chosen then: the machine is on the studio's drawing, and the lab says so" + (opened ? "" : " — NOTHING happened"));
  }
  check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
  await ctx.close();
}
// AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة», the TEACHER's book lab (the harness page with `?teacher`: the app's own
// reader of pictures; this check answers /api/automaton-image itself and reads every request the page made to it).
{
  const READ = { kind: "DFA", states: ["A", "B", "C"], alphabet: ["0", "1"], start: "A", accept: ["C"], transitions: [["A", "0", "B"], ["A", "1", "A"], ["B", "0", "C"], ["B", "1", "A"], ["C", "0", "C"], ["C", "1", "C"]] };
  const NOTE = "أسهم لم تُرسم لأن إحدى حالتيها لم تُقرأ (العدد: 1): قارن الأسهم بالصورة.";
  /** The width and height a JPEG declares (its frame header). */
  const jpegSize = b => { for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; i += 2 + b.readUInt16BE(i + 2); } return null; };
  const open = async (viewport, query, answer, phone = false) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
    const page = await ctx.newPage();
    const errors = [], asked = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.route("**/api/automaton-image", async route => {
      const r = route.request();
      asked.push({ method: r.method(), headers: r.headers(), body: r.postDataBuffer() ?? Buffer.alloc(0) });
      const a = answer(asked.length);
      await route.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body) });
    });
    await page.goto(origin + "/browser-harness/automata-lab.html" + query);
    await page.getByTestId("student-tools-button").click();
    await page.getByRole("button", { name: "مختبر الآلات" }).click();
    const lab = page.getByTestId("tool-automataLab");
    await lab.waitFor({ timeout: 20000 });
    return { ctx, page, lab, errors, asked };
  };
  const names = lab => lab.locator(".learning-autodesign-statename").allInnerTexts();
  const ok = () => ({ status: 200, body: { ok: true, automaton: READ, notes: [NOTE] } });

  console.log("«آلة من صورة» — a student's book lab (no reader of pictures)");
  {
    const { ctx, page, lab, errors, asked } = await open({ width: 1280, height: 900 }, "", ok);
    check(await lab.getByTestId("alab-files").count() === 1 && await lab.getByTestId("alab-file-image").count() === 0 && await page.getByTestId("alab-image-input").count() === 0 && await page.getByText("آلة من صورة").count() === 0,
      "the lab has «ملف» and NO «آلة من صورة», no chooser of pictures (stacked)");
    await page.getByTestId("tool-fullscreen").click();
    await lab.getByTestId("alab-file-menu").click();
    check(await lab.getByRole("menuitem").count() === 3 && await page.getByText("آلة من صورة").count() === 0, "the same in the studio: the «ملف» menu has its 3 actions only");
    check(asked.length === 0 && errors.length === 0, "the page asked /api/automaton-image nothing; no page error");
    await ctx.close();
  }

  console.log("«آلة من صورة» — the teacher's book lab, desktop 1280×900");
  {
    const { ctx, page, lab, errors, asked } = await open({ width: 1280, height: 900 }, "?teacher", ok);
    // a real picture of a machine: the lab's own saved PNG (it carries the machine as text — the copy that is sent must not)
    await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
    const png = await downloaded(page, () => lab.getByTestId("alab-file-png").click());
    const carried = carriedText(pngChunks(png.bytes));
    await lab.getByRole("button", { name: "آلة جديدة" }).click();
    check(await lab.getByTestId("alab-files").getByRole("button").count() === 4, "«ملف الآلة» has a fourth action: «آلة من صورة…»");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByTestId("alab-file-image").click()]);
    await chooser.setFiles({ name: "صف 9ب — لوحة الدرس.png", mimeType: "image/png", buffer: png.bytes });
    const panel = lab.getByTestId("alab-image");
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "confirm", null, { timeout: 15000 });
    const shown = await panel.getByTestId("alab-image-picture").evaluate(async img => { await img.decode(); return { w: img.naturalWidth, h: img.naturalHeight, src: img.src.slice(0, 5) }; });
    check(shown.w >= 64 && shown.h >= 64 && shown.src === "blob:", "the chosen picture is shown before anything is sent (" + shown.w + "×" + shown.h + ", held on the device)");
    const terms = await panel.getByTestId("alab-image-terms").innerText();
    check(/خدمة ذكاء اصطناعي خارجية/.test(terms) && /خدمة مدفوعة/.test(terms) && /أسماء طلاب أو بيانات شخصية/.test(terms) && /مسودة/.test(terms), "the teacher reads what pressing does: an outside AI service, paid, no personal data, a draft");
    check(await page.evaluate(() => document.activeElement?.id === "alab-image-title"), "the panel's title has the focus when it opens");
    check(asked.length === 0 && (await names(lab)).join() === "q0", "NOTHING was sent by choosing the picture; the lab's machine is as it was");
    await panel.getByTestId("alab-image-cancel").click();
    check(await panel.count() === 0 && asked.length === 0, "«إلغاء»: the panel is gone and nothing was sent");

    const [again] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByTestId("alab-file-image").click()]);
    await again.setFiles({ name: "صف 9ب — لوحة الدرس.png", mimeType: "image/png", buffer: png.bytes });
    await panel.getByTestId("alab-image-read").click();
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "review", null, { timeout: 15000 });
    const sent = asked[0];
    check(asked.length === 1 && sent.method === "POST" && sent.headers["content-type"] === "image/jpeg" && sent.headers["x-builder-token"] === "harness-session", "one POST, with the session's header, an image/jpeg body");
    const size = sent && jpegSize(sent.body);
    check(!!sent && sent.body.length > 500 && sent.body.length <= 3 * 1024 * 1024 && sent.body[0] === 0xff && sent.body[1] === 0xd8 && sent.body[2] === 0xff && !!size && size.w === shown.w && size.h === shown.h,
      "the body is a real JPEG the browser encoded, of the picture's size (" + (size ? size.w + "×" + size.h : "?") + ", " + (sent ? sent.body.length : 0) + " bytes)");
    const latin = sent ? sent.body.toString("latin1") : "";
    check(carried.length > 50 && !latin.includes("exambank-automaton") && !latin.includes('"transitions"') && !Buffer.from(latin, "latin1").includes(Buffer.from("لوحة الدرس", "utf8")) && !JSON.stringify(sent?.headers ?? {}).includes("%D9"),
      "what left is the drawing's pixels only: not the machine the file carried, not the file's name");
    check((await names(lab)).join() === "A,B,C" && await lab.getByLabel("الأبجدية Σ").inputValue() === "0, 1", "the machine read is the lab's machine now (A, B, C over 0, 1)");
    const result = await panel.getByTestId("alab-image-result").innerText();
    check(/أوتومات منتهٍ حتمي، ٣ حالات و٦ انتقالات/.test(result) && /هذه مسودة/.test(result) && (await panel.getByTestId("alab-image-notes").innerText()).includes(NOTE), "the review: what was read, «هذه مسودة», and the server's note");
    check(await panel.getByTestId("alab-image-picture").isVisible() && await panel.getByTestId("alab-image-restore").count() === 0, "the picture stays for the review (nothing was built before: no «أعد آلتي السابقة»)");
    check(/✓ الأوتومات كامل/.test(await lab.locator("section").filter({ hasText: /الفحوص/ }).first().innerText()), "the lab's own checks run on the machine read (a complete automaton)");
    if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-image-review-desktop.png"), fullPage: false });

    // the studio: the picture beside the sheet
    await page.getByTestId("tool-fullscreen").click();
    check(await lab.getAttribute("data-layout") === "studio" && await panel.getAttribute("data-phase") === "review" && asked.length === 1 && await panel.getByTestId("alab-image-picture").evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }),
      "full screen keeps the review and its picture (no second reading)");
    await lab.getByTestId("alab-file-menu").click();
    check(await lab.getByRole("menuitem").count() === 4, "the studio's «ملف» menu has the fourth action");
    const wasNative = await page.evaluate(() => !!document.fullscreenElement);
    const [third] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByRole("menuitem", { name: "آلة من صورة…" }).click()]);
    // (§38 of the lab's record) a browser leaves its own full screen when a file window opens: the picture chosen then is still heard
    await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));
    await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 15000 });
    await page.waitForTimeout(300);
    check(wasNative && await lab.getAttribute("data-layout") === "studio" && await page.locator(".stt-panel.is-fullscreen").count() === 1,
      "the browser left its own full screen for the picture's file window — the lab is still the studio");
    await third.setFiles({ name: "machine.png", mimeType: "image/png", buffer: png.bytes });
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "confirm", null, { timeout: 15000 });
    check(/ستحلّ الآلة المقروءة محلّها/.test(await panel.getByTestId("alab-image-terms").innerText()), "a machine is in the lab: the teacher is told it will be replaced");
    await panel.getByTestId("alab-image-read").click();
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "review", null, { timeout: 15000 });
    const place = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), p = r('[data-testid="alab-image"]'), img = r('[data-testid="alab-image-picture"]'), c = r('[data-testid="alab-canvas"]'), side = r(".alab-side");
      return { beside: p.right <= c.left + 1 || p.left >= c.right - 1, inSide: p.left >= side.left - 1 && p.right <= side.right + 1, img: img.left >= side.left && img.right <= side.right + 1 && img.width >= 200, pw: Math.round(p.width), cw: Math.round(c.width),
        tab: document.querySelector('[data-testid="alab-rail-picture"]')?.getAttribute("aria-selected"), page: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1 }; });
    check(place.tab === "true" && place.beside && place.inSide && place.img && place.pw >= 300 && place.cw >= 480 && place.page,
      "the studio: the picture has its own panel on the rail («من صورة»), BESIDE the sheet, which keeps its width (panel " + place.pw + " px, sheet " + place.cw + " px); the page does not scroll");
    await lab.getByTestId("alab-rail-build").click();
    check(await panel.isHidden() && await lab.getByTestId("alab-pane-build").isVisible(), "«البناء» is a press away while the picture is kept");
    await lab.getByTestId("alab-rail-picture").click();
    check(await panel.isVisible() && await panel.getAttribute("data-phase") === "review", "and «من صورة» brings the review back as it was (no second reading)");
    check(asked.length === 2 && await lab.getByTestId("alab-canvas").locator(".learning-automaton-state").count() === 3, "the machine read is on the studio's drawing (3 states), one more request");
    check(await panel.getByTestId("alab-image-restore").count() === 1, "a machine was replaced: «أعد آلتي السابقة» is offered");
    if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-image-review-studio.png"), fullPage: false });
    await panel.getByTestId("alab-image-close").click();
    check(await panel.count() === 0 && await lab.getByTestId("alab-rail-picture").count() === 0 && await lab.getByTestId("alab-canvas").locator(".learning-automaton-state").count() === 3, "«أخفِ الصورة»: the panel and its place on the rail are gone, the machine stays");
    check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
    await ctx.close();
  }

  console.log("«آلة من صورة» — a large photo, and the server's refusals");
  {
    let reply = { status: 403, body: { ok: false, code: "CAPABILITY_DENIED", error: "x" } };
    const { ctx, page, lab, errors, asked } = await open({ width: 1280, height: 900 }, "?teacher", () => reply);
    // a photo larger than the copy's limit, made by the browser itself (3200×2000, with a transparent corner)
    const photo = Buffer.from(await page.evaluate(async () => {
      const c = document.createElement("canvas"); c.width = 3200; c.height = 2000;
      const g = c.getContext("2d"); g.fillStyle = "#fdfdf5"; g.fillRect(0, 0, 3200, 1900); g.strokeStyle = "#111"; g.lineWidth = 12;
      for (const x of [700, 1600, 2500]) { g.beginPath(); g.arc(x, 1000, 260, 0, 7); g.stroke(); }
      const blob = await new Promise(r => c.toBlob(r, "image/png"));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }));
    await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
    const before = (await names(lab)).join();
    const choose = async () => { const [c] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByTestId("alab-file-image").click()]); await c.setFiles({ name: "photo.png", mimeType: "image/png", buffer: photo }); await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "confirm", null, { timeout: 20000 }); };
    const failed = () => page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "failed", null, { timeout: 15000 });
    const panel = lab.getByTestId("alab-image");
    await choose();
    // the photo's see-through strip (its last 100 rows) is WHITE in the copy that is shown and sent — in any look of the page
    const strip = await panel.getByTestId("alab-image-picture").evaluate(async img => { await img.decode(); const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const px = (x, y) => [...g.getImageData(x, y, 1, 1).data]; return { bottom: px(20, c.height - 8), corner: px(c.width - 20, c.height - 8), paper: px(20, 20) }; });
    check(strip.bottom.every((v, i) => (i === 3 ? v === 255 : v >= 250)) && strip.corner.every((v, i) => (i === 3 ? v === 255 : v >= 250)) && strip.paper[3] === 255,
      "a see-through part of the photo is white in the copy (rgba " + strip.bottom.join(",") + "), never the page's colour");
    await panel.getByTestId("alab-image-read").click();
    await failed();
    const size = jpegSize(asked[0].body);
    check(!!size && size.w === 1600 && size.h === 1000 && asked[0].body.length < photo.length && asked[0].body.length <= 3 * 1024 * 1024, "a 3200×2000 photo leaves as a 1600×1000 JPEG (" + asked[0].body.length + " bytes; the file was " + photo.length + ")");
    check(await panel.getByTestId("alab-image-failed").innerText() === "قراءة الآلة من صورة غير مفعّلة لحسابك. يفعّلها مالك المنصة من صلاحياتك." && await panel.getByTestId("alab-image-retry").count() === 0 && (await names(lab)).join() === before,
      "403 (the service is not on for this teacher): said plainly, no retry, the lab's machine untouched");
    await panel.getByTestId("alab-image-close").click();
    reply = { status: 200, body: { ok: false, code: "NO_DIAGRAM", message: "لم يُعثر في الصورة على رسم آلة." } };
    await choose();
    await panel.getByTestId("alab-image-read").click();
    await failed();
    check(await panel.getByTestId("alab-image-failed").innerText() === "لم يُعثر في الصورة على رسم آلة." && (await names(lab)).join() === before, "no diagram in the picture: the server's sentence, the machine untouched");
    await panel.getByTestId("alab-image-close").click();
    reply = { status: 200, body: { ok: true, automaton: { ...READ, start: "Z", states: ["A", "<b>"] }, notes: ["x"] } };
    await choose();
    await panel.getByTestId("alab-image-read").click();
    await failed();
    check(/ليس آلة يفتحها هذا المختبر/.test(await panel.getByTestId("alab-image-failed").innerText()) && (await names(lab)).join() === before, "an answer that is not a machine is refused by the lab's own reader; the machine untouched");
    reply = { status: 502, body: { ok: false, code: "AI_PROVIDER_FAILED", error: "تعذّر الوصول إلى خدمة الذكاء الاصطناعي حاليًا؛ أعد المحاولة لاحقًا." } };
    await panel.getByTestId("alab-image-close").click();
    await choose();
    await panel.getByTestId("alab-image-read").click();
    await failed();
    check(await panel.getByTestId("alab-image-retry").count() === 1, "the service failed (502): «أعد المحاولة» is offered");
    reply = ok();
    await panel.getByTestId("alab-image-retry").click();
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "review", null, { timeout: 15000 });
    check((await names(lab)).join() === "A,B,C" && asked.length === 5 && asked[4].body.equals(asked[3].body), "the retry sends the same copy; its good answer becomes the machine");
    await panel.getByTestId("alab-image-restore").click();
    check((await names(lab)).join() === before && await panel.count() === 0, "«أعد آلتي السابقة»: the machine that was replaced is back");
    check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
    await ctx.close();
  }

  console.log("«آلة من صورة» — the teacher's book lab on a phone (390×844) and in the dark look");
  {
    const { ctx, page, lab, errors, asked } = await open({ width: 390, height: 844 }, "?teacher", ok, true);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
    const png = await downloaded(page, () => lab.getByTestId("alab-file-png").click());
    const edge = await pictureEdge(page, png.bytes);
    check(!!edge && edge.clear === 0 && edge.oneColour && edge.corner !== "255,255,255,255", "the picture the lab saved in the dark look is dark all over (" + (edge ? edge.clear + " of " + edge.edge + " edge pixels see-through; rgba " + edge.corner : "not read") + ")");
    const [c] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByTestId("alab-file-image").click()]);
    await c.setFiles({ name: "machine.png", mimeType: "image/png", buffer: png.bytes });
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "confirm", null, { timeout: 15000 });
    const panel = lab.getByTestId("alab-image");
    const fits = () => page.evaluate(() => { const p = document.querySelector('[data-testid="alab-image"]'), r = p.getBoundingClientRect(), img = p.querySelector("img").getBoundingClientRect();
      const buttons = [...p.querySelectorAll("button")].map(b => b.getBoundingClientRect());
      return { inside: r.left >= 0 && r.right <= innerWidth + 1 && img.left >= r.left && img.right <= r.right + 1, buttons: buttons.every(b => b.left >= 0 && b.right <= innerWidth + 1 && b.height >= 40), page: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    const f = await fits();
    check(f.inside && f.buttons && f.page, "the panel, its picture and its buttons (40 px high at least) are inside the phone's width");
    if (process.env.SHOT_DIR) await panel.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-image-confirm-phone-dark.png") });
    await panel.getByTestId("alab-image-read").click();
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "review", null, { timeout: 15000 });
    const g = await fits();
    check(g.inside && g.buttons && g.page && asked.length === 1 && (await names(lab)).join() === "A,B,C", "the review on the phone: inside the width, the machine read is the lab's");
    check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
    await ctx.close();
  }

  // AUTO-I2 (docs/enterprise-automata-image-i2.md) — the kinds that are read, the states where the picture has them, «راجِع هذه أولًا»
  const PDA = {
    kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], bottom: "⏊",
    transitions: [{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }, { from: "q0", read: "a", top: "S", op: "push", write: "S", to: "q0" }, { from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" }, { from: "q1", read: "b", top: "S", op: "pop", write: "S", to: "q1" }, { from: "q1", read: "a", top: "⏊", op: "none", write: "", to: "q2" }],
  };
  const TM = { kind: "TM", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], blank: "∆", transitions: [{ from: "q0", read: "a", write: "b", move: "R", to: "q0" }, { from: "q0", read: "∆", write: "∆", move: "S", to: "q1" }] };
  const reviewing = page => page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "review", null, { timeout: 15000 });

  console.log("«آلة من صورة» I2 — a push-down automaton, its places and its marks, in the studio (1280×900)");
  {
    // q1 above, between q0 and q2; the state q1 and two arrows are to look at first (q2 → q0 is no arrow of the machine: never shown)
    const answer = () => ({ status: 200, body: { ok: true, automaton: PDA, notes: [], layout: { q0: [0, 1], q1: [1, 0], q2: [2, 1] }, review: { states: ["q1"], arrows: [["q0", "q1"], ["q1", "q1"], ["q2", "q0"]] } } });
    const { ctx, page, lab, errors, asked } = await open({ width: 1280, height: 900 }, "?teacher", answer);
    await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
    const png = await downloaded(page, () => lab.getByTestId("alab-file-png").click());
    await page.getByTestId("tool-fullscreen").click();
    await lab.getByTestId("alab-file-menu").click();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByRole("menuitem", { name: "آلة من صورة…" }).click()]);
    await chooser.setFiles({ name: "pda.png", mimeType: "image/png", buffer: png.bytes });
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "confirm", null, { timeout: 15000 });
    const panel = lab.getByTestId("alab-image");
    check((await panel.getByTestId("alab-image-terms").innerText()).includes("يُقرأ من الصورة ما يفتحه هذا المختبر: الأوتومات المنتهي، وأوتومات المكدّس، وآلة تورنغ."), "before confirming: the kinds this lab reads are named (finite, push-down, Turing)");
    await panel.getByTestId("alab-image-read").click();
    await reviewing(page);
    const result = await panel.getByTestId("alab-image-result").innerText();
    check(asked.length === 1 && await lab.getByTestId("alab-kind").inputValue() === "PDA" && /أوتومات مكدّس، ٣ حالات و٥ انتقالات/.test(result), "one request; the lab's machine is the push-down automaton read (" + result.slice(0, 60) + ")");
    check(/الحالات مرسومة بترتيبها في الصورة/.test(result), "the review says the states are drawn in the picture's order");
    const at = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".alab-canvas .learning-automaton-state")].map(g => { const c = g.querySelector("circle").getBoundingClientRect(); return [g.querySelector("text").textContent, { x: c.left + c.width / 2, y: c.top + c.height / 2 }]; })));
    check(!!at.q0 && !!at.q1 && !!at.q2 && at.q0.x < at.q1.x && at.q1.x < at.q2.x && at.q1.y < at.q0.y - 20 && Math.abs(at.q0.y - at.q2.y) < 2,
      "the drawing has the states where the reply places them: q1 above, between q0 and q2 (" + JSON.stringify(Object.fromEntries(Object.entries(at).map(([q, p]) => [q, [Math.round(p.x), Math.round(p.y)]]))) + ")");
    const marks = panel.getByTestId("alab-image-marks");
    check((await marks.getByRole("button").allInnerTexts()).join("|") === "q1|q0 → q1|q1 → q1", "«راجِع هذه أولًا»: the state and the two arrows of the machine, as buttons — an arrow the machine does not have is not shown");
    check(/اضغط اسمًا ليُختار على الرسم/.test(await marks.innerText()) && /العلامة تلميح فقط/.test(await marks.innerText()), "the marks say what a press does, and that a mark is a hint only");
    await marks.getByRole("button", { name: "اختر q1 على الرسم", exact: true }).click();
    check(await lab.locator(".alab-canvas").getByText("اختيرت الحالة q1 على الرسم.").count() === 1, "a press on a marked state chooses it on the drawing beside the panel");
    await marks.getByRole("button", { name: "السهم من q0 إلى q1: اختر q0 على الرسم", exact: true }).click();
    check(await lab.locator(".alab-canvas").getByText("اختيرت الحالة q0 على الرسم.").count() === 1, "a press on a marked arrow chooses the state it leaves");
    const inside = await page.evaluate(() => { const p = document.querySelector('[data-testid="alab-image"]').getBoundingClientRect(); return [...document.querySelectorAll('[data-testid="alab-image-marks"] button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1 && r.height >= 24; }); });
    check(inside, "the marks' buttons are inside the picture's panel (24 px high at least)");
    if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-image-i2-studio.png"), fullPage: false });
    await panel.getByTestId("alab-image-restore").click();
    check(await lab.getByTestId("alab-kind").inputValue() === "DFA" && await lab.getByTestId("alab-image").count() === 0, "«أعد آلتي السابقة» brings back the finite automaton that was being built");
    check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
    await ctx.close();
  }

  console.log("«آلة من صورة» I2 — a Turing machine with no places, on a phone (390×844)");
  {
    const answer = () => ({ status: 200, body: { ok: true, automaton: TM, notes: ["أبجدية الإدخال أُخذت من الرموز المكتوبة على الأسهم: احذف منها رموز العمل إن وُجدت."], layout: { q0: [0, 0], q1: [99, 0] }, review: { states: ["q1"], arrows: [["q0", "q0"]] } } });
    const { ctx, page, lab, errors, asked } = await open({ width: 390, height: 844 }, "?teacher", answer, true);
    await lab.getByRole("button", { name: /^افتح مثالًا: عدد a زوجي/ }).click();
    const png = await downloaded(page, () => lab.getByTestId("alab-file-png").click());
    const [c] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), lab.getByTestId("alab-file-image").click()]);
    await c.setFiles({ name: "tm.png", mimeType: "image/png", buffer: png.bytes });
    await page.waitForFunction(() => document.querySelector('[data-testid="alab-image"]')?.getAttribute("data-phase") === "confirm", null, { timeout: 15000 });
    const panel = lab.getByTestId("alab-image");
    await panel.getByTestId("alab-image-read").click();
    await reviewing(page);
    const result = await panel.getByTestId("alab-image-result").innerText();
    check(asked.length === 1 && (await names(lab)).join() === "q0,q1" && /آلة تورنغ، حالتان وانتقالان/.test(result), "the lab's machine is the Turing machine read (" + result.slice(0, 50) + ")");
    check(/لم تُؤخذ أماكن الحالات من الصورة/.test(result), "places the lab refuses (a cell outside the grid) never cost the machine: the lab arranged it, and says so");
    const marks = panel.getByTestId("alab-image-marks");
    check(await marks.getByRole("button").count() === 0 && (await panel.getByTestId("alab-image-marked-states").innerText()).replace(/\s+/g, "") === "حالات:q1" && (await panel.getByTestId("alab-image-marked-arrows").innerText()).replace(/\s+/g, "") === "أسهم:q0→q0",
      "the marks are plain names on the phone (no drawing beside the panel to choose on)");
    const fit = await page.evaluate(() => { const p = document.querySelector('[data-testid="alab-image"]').getBoundingClientRect(), m = document.querySelector('[data-testid="alab-image-marks"]').getBoundingClientRect(); return p.left >= 0 && p.right <= innerWidth + 1 && m.left >= p.left && m.right <= p.right + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
    check(fit, "the review and its marks are inside the phone's width");
    if (process.env.SHOT_DIR) await panel.screenshot({ path: path.join(process.env.SHOT_DIR, "automata-lab-image-i2-phone.png") });
    check(errors.length === 0, "no page error (" + errors.slice(0, 2).join(" | ") + ")");
    await ctx.close();
  }
}
await browser.close();
server.close();
fs.rmSync(out, { recursive: true, force: true });
console.log(failures ? "AUTOMATA LAB BROWSER FAILED (" + failures + ")" : "AUTOMATA LAB BROWSER PASS");
process.exit(failures ? 1 : 0);

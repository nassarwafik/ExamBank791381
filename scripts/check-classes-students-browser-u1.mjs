#!/usr/bin/env node
// Phases U.1 + U.2 — the Classes & Students page in a REAL Chromium on the production build (certification only; nothing is
// deployed). The build in DIST (default ./dist) is served next to the REAL API, in process (browser-harness/learning-l8-api.cjs:
// every Azure Functions handler of api/src/functions on the in-memory storage of the API tests, real signed sessions; the class
// and student routes, which take their container from their own module, are bound to the same storage). One teacher; eight
// classes (five active — 5, 29, 16, 24 and 3 students — and three archived), so the class filter is shown; U.2 adds a sixth
// active class whose 12 students share one family name (created out of order) for the name tie-break.
//
// At 390 and 834 px (touch) and 1024 and 1440 px, on «الصفوف والطلاب»:
//   1. the class filter and the roster search are single-line fields (≤ 48 px tall);
//   2. every class chip («بدون مشروع» / a project) is fully inside its card (not clipped);
//   3. from 834 px: the class bar sits ABOVE the roster and the roster takes ≥ 90 % of the workspace width; the bar is at most
//      340 px tall, so the roster starts near the top of the page;
//   4. at 390 px: the classes are one sideways strip (≤ 170 px tall); a card selected while half outside the strip is scrolled
//      fully into view; each student card is ≤ 132 px tall and shows the full name (the family name follows the first name, R1: in the name cell);
//   5. «تفاصيل <student>» opens the student dialog as a full-height side sheet at the inline end (the left edge in RTL) from 834 px and
//      as a bottom sheet at 390 px; Escape closes it and focus returns to that button;
//   6. axe-core (WCAG 2.1 A/AA): no serious or critical violation; no horizontal overflow of the page.
// U.2, at every width:
//   7. Arabic number agreement on the class cards («5 طلاب»، «29 طالبًا»، «طالبان»), the roster header and the bulk bar
//      («طالب واحد محدد»);
//   8. students with the same family name are listed by first name in numeric order (طالب1, طالب2 … طالب12);
//   9. «الأرشيف» selects the first archived class (the roster never shows a class the bar does not list); the archive line is
//      «مؤرشف» + «في <day>» — no time, no leading «·»;
//  10. at 390 and 834 px (touch): every visible control on the page, with the bulk bar open, in an open row menu and in the
//      student sheet is at least 44 × 44 px (a checkbox counts with the label around it; WCAG 2.5.8 / the L.8 rule).
// R3, at every width:
//  13. «قائمة الصفوف» folds the class bar to one line naming the selected class (no list; ≤ 140 px, ≤ 200 px on a phone) and the
//      roster rises ≥ 100 px; axe and (touch) 44 px targets on the folded bar; «تغيير الصف» opens it with focus on the selected card.
// R4, at every width (the active classes but «العاشر 1» are seeded with 4 assignments past due — one in its late window — and 1 open;
// student i of a class handed in i mod 5 of the past ones):
//  14. «الواجبات» says «س / م» in <bdi> with a bar toned by what was missed and one sentence («سلّم …») for its tooltip and a screen
//      reader; sorting by it puts the lowest share first; axe on the page with the column.
// R5, at every width (the same seed):
//  15. the summary strip's sixth figure «فاتهم واجب» counts the students with something missed (one row of six; three columns on a
//      tablet, two on a phone; no label wraps);
//      pressing it shows only them and names the filter; axe and (touch) 44 px targets with it pressed; pressing again shows all.
// R6, once at 1024 px after S.4:
//  16. a student created in a class after its assignments fell due is not asked for them («لا مستحقّ بعد»), while a student of the
//      class from the start of the year still is (the seeded accounts are dated 30 days back).
// S.4, once at 1024 px after the widths above (it deletes and archives, so it runs last):
//  11. one term for assignments («الواجبات», never «الوظائف») on the page and in the student sheet; the roster table is named
//      «طلاب <class>»; each row's details button names its student; an assignments cell of a class with nothing due reads
//      «لا واجبات مستحقّة بعد» (R4; «لا واجبات مسلّمة» before R4, and still without assignment access);
//  12. focus never falls to <body>: after a single delete from a row menu and after a bulk archive, focus is on the roster heading.
//
// Tools are measuring instruments, not project dependencies: PLAYWRIGHT_CORE_DIR and AXE_CORE_DIR each name a directory whose
// node_modules holds playwright-core / axe-core; CHROMIUM_PATH the browser. Output: HARNESS_OUT/<LABEL>/record.json (+ screenshots).
// Exit 1 when any check fails, 2 when a tool or the build is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const label = process.env.LABEL || "head";
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-u1"), label);
const require = createRequire(import.meta.url);
let chromium, axeSource;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { console.error("playwright-core unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); }
try { axeSource = fs.readFileSync(createRequire(path.join(process.env.AXE_CORE_DIR || root, "package.json")).resolve("axe-core/axe.min.js"), "utf8"); }
catch { console.error("axe-core unavailable (set AXE_CORE_DIR)"); process.exit(2); }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// ── the real API, in process ────────────────────────────────────────────────────────────────────────────────────────────────
const { withObservability, setSink } = require(path.join(root, "api/src/lib/observability.js"));
setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {} });
{
  const classrooms = require(path.join(root, "api/src/functions/manage-classrooms.js"));
  const students = require(path.join(root, "api/src/functions/manage-students.js"));
  for (const r of api.routes) {
    if (r.name === "manageClassrooms") r.handler = withObservability("classrooms", (req, ctx, obs) => classrooms.handler(req, { container: api.mem.container }, obs));
    if (r.name === "manageStudents") r.handler = withObservability("students", (req, ctx, obs) => students.handler(req, { container: api.mem.container }, obs));
  }
}
const teacherToken = api.teacherToken();
const call = async (method, url, body) => {
  const r = await api.handle(method, url, { authorization: "Bearer " + teacherToken, "x-builder-token": teacherToken }, body ? JSON.stringify(body) : "");
  return { status: r.status, json: r.body ? JSON.parse(r.body) : null };
};
let identity = 312000000;
async function seedClass(name, grade, count, archive, names) {
  const c = await call("POST", "/api/classrooms", { action: "create", name, grade, schoolYear: "2026-2027" });
  if (c.status !== 200) throw new Error("seed class: " + JSON.stringify(c.json));
  const classId = c.json.classroom.classId;
  for (let i = 0; i < count; i++) {
    const s = await call("POST", "/api/students", { action: "create", classId, firstName: names ? names[i] : "طالب" + (i + 1), familyName: names ? "الأحمد" : "العائلة" + (i + 1), identityNumber: String(identity++) });
    if (s.status !== 200) throw new Error("seed student: " + JSON.stringify(s.json));
  }
  if (archive && (await call("POST", "/api/classrooms", { action: "archive", classId })).status !== 200) throw new Error("seed archive");
  return classId;
}
// R4 — assignments and submissions for «الواجبات» (written straight into the API's storage: a published assignment is plain data)
const NOW = Date.now(), DAY = 86400000;
async function seedAssignments(classId) {
  const due = [-9, -6, -3].map(d => new Date(NOW + d * DAY).toISOString());
  const docs = [
    ...due.map((dueAt, i) => ({ id: "past" + i, dueAt })),
    { id: "late", dueAt: new Date(NOW - 2 * 3600000).toISOString(), latePolicy: { windowHours: 72, deductionPercent: 10 } },
    { id: "open", dueAt: new Date(NOW + 5 * DAY).toISOString() }
  ];
  for (const d of docs) {
    api.mem.setJson("platform/assignments/" + classId + "-" + d.id + ".json", { assignmentId: classId + "-" + d.id, classId, status: "published", title: "واجب " + d.id, publishedAt: new Date(NOW - 20 * DAY).toISOString(), dueAt: d.dueAt, ...(d.latePolicy ? { latePolicy: d.latePolicy } : {}), maxAttempts: 1, totalMarks: 10, examSnapshot: { questions: [] } });
  }
  const roster = (await call("GET", "/api/students?classId=" + classId)).json.students;
  // R6 — the seeded students were in the class from the start of the year: their accounts are dated before the assignments (a
  // student created after an assignment fell due is not asked for it; check 16 covers that case).
  for (const st of roster) {
    const name = "platform/users/" + st.userId + ".json";
    api.mem.setJson(name, { ...api.mem.getJson(name), createdAt: new Date(NOW - 30 * DAY).toISOString() });
  }
  roster.forEach((st, i) => {
    for (const d of docs.slice(0, i % 5)) {
      api.mem.setJson("platform/submissions/" + classId + "-" + d.id + "/" + st.userId + ".json", { assignmentId: classId + "-" + d.id, studentId: st.userId, classId, attempts: [{ attemptNumber: 1, submittedAt: new Date(NOW - 10 * DAY).toISOString(), score: 7, percentage: 70, finalized: true }], activeAttempt: null });
    }
  });
}
for (const [name, grade, count] of [["الصف التجريبي 2", "الحادي عشر", 5], ["الحادي عشر 7", "الحادي عشر", 29], ["الثاني عشر 2", "الثاني عشر", 16], ["الثاني عشر 8", "الثاني عشر", 24]]) await seedAssignments(await seedClass(name, grade, count));
await seedClass("العاشر 1", "العاشر", 3);
for (const n of ["أرشيف 2023", "أرشيف 2024", "أرشيف 2025"]) await seedClass(n, "العاشر", 2, true);
const SAME_FAMILY = [10, 2, 12, 1, 7, 11, 3, 9, 5, 4, 8, 6].map(n => "طالب" + n);
const namesClassId = await seedClass("صف الأسماء", "التاسع", SAME_FAMILY.length, false, SAME_FAMILY);
await seedAssignments(namesClassId);

const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon" };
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

const record = { label, dist, screens: [], failures: [] };
const fail = (where, what) => { record.failures.push(where + ": " + what); console.log("  ✗ " + where + ": " + what); };
const pass = (where, what) => console.log("  ✓ " + where + ": " + what);
const check = (where, ok, what) => (ok ? pass(where, what) : fail(where, what));

async function openStudents(vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.touch, isMobile: vp.touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(t => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم"); }, teacherToken);
  const page = await ctx.newPage();
  page.on("pageerror", e => fail("page error @" + vp.width, e.message));
  await page.goto(origin + "/");
  // Below the shell breakpoint (1024 px) the destinations live in the drawer. Open it explicitly and wait until it is open and its
  // slide has ended before tapping the destination inside it. Hotfix: the former «is the destination visible? else open the menu»
  // raced the page's first paint — the destination could be tapped while the drawer was still closed, Playwright then scrolled the
  // document to reach it, and the page opened mid-way (the class strip check measured the strip, then clicked where it no longer was).
  if (vp.width < 1024) {
    const menu = page.locator("button.eb-drawer-toggle");
    await menu.waitFor({ state: "visible", timeout: 15000 });
    await menu.click();
    await page.locator(".eb-shell.is-drawer-open #eb-sidebar button.eb-drawer-close").waitFor({ state: "visible", timeout: 15000 });
    await page.waitForTimeout(350);   // the drawer's slide (--eb-dur)
    await page.locator("#eb-sidebar").getByRole("button", { name: "الصفوف والطلاب" }).first().click({ timeout: 15000 });
  } else {
    await page.getByRole("button", { name: "الصفوف والطلاب" }).first().click({ timeout: 15000 });
  }
  await page.locator(".eb-roster-table tbody tr").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  return { ctx, page };
}

// Every measurement of one screen, taken in the page.
const MEASURE = () => {
  const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const layout = document.querySelector(".eb-students-layout"), classes = document.querySelector(".eb-classes-pane"), roster = document.querySelector(".eb-roster-pane");
  const list = document.querySelector(".eb-class-list");
  const clipped = [];
  for (const chip of document.querySelectorAll(".eb-class-row .eb-chip")) {
    const card = chip.closest(".eb-class-row"), c = chip.getBoundingClientRect(), k = card.getBoundingClientRect();
    const own = chip.closest(".eb-class-select")?.getBoundingClientRect();
    // the chip must be inside its card AND inside the select button that holds it (a clipping ancestor hides what sticks out)
    const inside = r => c.top >= r.top - 0.5 && c.bottom <= r.bottom + 0.5 && c.left >= r.left - 0.5 && c.right <= r.right + 0.5;
    if (!inside(k) || (own && !inside(own))) clipped.push((card.querySelector(".eb-class-name")?.textContent || "?") + " / " + chip.textContent);
  }
  const rows = [...document.querySelectorAll(".eb-roster-table tbody tr")].slice(0, 6).map(tr => Math.round(tr.getBoundingClientRect().height));
  // roster polish R1 — one name column: the first name (bold) and then the family name, both drawn in the name cell
  const strong = document.querySelector(".eb-roster-table tbody td.eb-col-name strong");
  const familyEl = document.querySelector(".eb-roster-table tbody td.eb-col-name .eb-name-family");
  const familyBox = familyEl ? familyEl.getBoundingClientRect() : null;
  const familyText = familyEl?.textContent || "";
  const familyShown = !!familyBox && familyBox.width > 0 && familyBox.height > 0;
  return {
    filter: box(document.querySelector(".eb-class-filter")), search: box(document.querySelector(".eb-roster-toolbar .eb-search-field")),
    layout: box(layout), classes: box(classes), roster: box(roster), list: box(list),
    listScroll: list ? { sw: list.scrollWidth, cw: list.clientWidth, sh: list.scrollHeight, ch: list.clientHeight } : null,
    clipped, rows, nameText: strong ? strong.textContent : "", familyText, familyShown, overflow: document.documentElement.scrollWidth - innerWidth,
  };
};

async function axe(page, where) {
  await page.evaluate(axeSource + "\n;0");   // D2: evaluated, not an inline <script> — the production CSP stays in force
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(" ")) }));
  });
  const blocking = result.filter(v => v.impact === "serious" || v.impact === "critical");
  check(where, blocking.length === 0, blocking.length ? "axe: " + blocking.map(v => v.id + " ×" + v.nodes + " (" + v.targets.join(", ") + ")").join("; ") : "axe: no serious / critical violation" + (result.length ? " (" + result.map(v => v.id + ":" + v.impact).join(", ") + ")" : ""));
  return result;
}

// Every visible control under ROOT smaller than 44 × 44 px; a control inside a <label> counts with its label (its tap area).
const SMALL_TARGETS = root => {
  const out = [];
  for (const el of document.querySelector(root).querySelectorAll("button, a[href], [role=button], select, input:not([type=hidden]), summary")) {
    const target = el.matches("input") && el.closest("label") ? el.closest("label") : el;
    const r = target.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === "hidden" || el.closest("[aria-hidden=true], [inert]")) continue;
    if (r.bottom < 0 || r.top > innerHeight * 3) continue;
    if (r.width < 44 || r.height < 44) out.push(((el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 28)) + " " + Math.round(r.width) + "×" + Math.round(r.height));
  }
  return [...new Set(out.map(x => x.replace(/طالب\d+ العائلة\d+|طالب\d+ الأحمد/g, "‹طالب›")))];
};
const STUDENT_NOUN = n => (n % 100 >= 3 && n % 100 <= 10 ? "طلاب" : n % 100 >= 11 ? "طالبًا" : "طالب");
const CLASS_COUNTS = { "الصف التجريبي 2": "5 طلاب", "الحادي عشر 7": "29 طالبًا", "الثاني عشر 2": "16 طالبًا", "العاشر 1": "3 طلاب", "صف الأسماء": "12 طالبًا" };
const touchCheck = async (page, root, where, at) => { const small = await page.evaluate(SMALL_TARGETS, root); check("touch targets " + at, small.length === 0, small.length ? where + ": " + small.length + " control(s) under 44 px: " + small.slice(0, 6).join(" · ") : where + ": every control ≥ 44 px"); };

const VIEWPORTS = [{ width: 390, height: 844, touch: true }, { width: 834, height: 1112, touch: true }, { width: 1024, height: 768, touch: false }, { width: 1440, height: 900, touch: false }];
for (const vp of VIEWPORTS) {
  const at = "@" + vp.width;
  console.log("«الصفوف والطلاب» " + at);
  const { ctx, page } = await openStudents(vp);
  const m = await page.evaluate(MEASURE);
  await page.screenshot({ path: path.join(out, "students-" + vp.width + ".png"), fullPage: vp.width === 390 });
  // 1. single-line fields
  check("class filter " + at, !!m.filter && m.filter.height <= 48, "the class filter is " + (m.filter ? Math.round(m.filter.height) + " px tall" : "missing") + " (≤ 48)");
  check("roster search " + at, !!m.search && m.search.height <= 48, "the roster search is " + (m.search ? Math.round(m.search.height) + " px tall" : "missing") + " (≤ 48)");
  // 2. chips
  check("class chips " + at, m.clipped.length === 0, m.clipped.length ? "clipped: " + m.clipped.slice(0, 4).join(" · ") : "every class chip is fully inside its card");
  // 3. structure
  if (vp.width >= 834) {
    const share = m.roster.width / m.layout.width;
    check("structure " + at, m.classes.bottom <= m.roster.top + 1, "the class bar is above the roster (bar bottom " + Math.round(m.classes.bottom) + ", roster top " + Math.round(m.roster.top) + ")");
    check("structure " + at, share >= 0.9, "the roster takes " + Math.round(share * 100) + " % of the workspace width (≥ 90 %)");
    check("structure " + at, m.classes.height <= 340, "the class bar is " + Math.round(m.classes.height) + " px tall (≤ 340)");
  }
  // 4. phone
  if (vp.width < 768) {
    check("class strip " + at, !!m.listScroll && m.listScroll.sw > m.listScroll.cw && m.list.height <= 170, "the classes are one sideways strip (" + (m.list ? Math.round(m.list.height) : "?") + " px tall, scroll " + (m.listScroll ? m.listScroll.sw + "/" + m.listScroll.cw : "?") + ")");
    const tallest = Math.max(...m.rows);
    check("student cards " + at, tallest <= 132, "student cards are " + m.rows.join(", ") + " px tall (≤ 132)");
    check("student cards " + at, !!m.familyText && m.familyShown, "the card shows the full name («" + m.nameText + "» + «" + m.familyText + "», family drawn: " + m.familyShown + ")");
    // a card half outside the strip, selected → scrolled fully into view (the list scrolls, the page does not)
    const partial = await page.evaluate(() => {
      const l = document.querySelector(".eb-class-list").getBoundingClientRect();
      const cards = [...document.querySelectorAll(".eb-class-row")];
      const i = cards.findIndex(c => { const r = c.getBoundingClientRect(); return r.right > l.left + 40 && r.left < l.left - 1; });
      if (i < 0) return null;
      const r = cards[i].getBoundingClientRect();
      return { i, x: Math.max(r.left, l.left) + 16, y: r.top + 20 };
    });
    const before = await page.evaluate(() => scrollY);
    if (partial) {
      await page.mouse.click(partial.x, partial.y);
      await page.waitForTimeout(500);
      const after = await page.evaluate(i => { const l = document.querySelector(".eb-class-list").getBoundingClientRect(); const card = document.querySelectorAll(".eb-class-row")[i]; const c = card.getBoundingClientRect(); return { inView: c.left >= l.left - 1 && c.right <= l.right + 1, pressed: card.querySelector(".eb-class-select").getAttribute("aria-pressed"), y: scrollY }; }, partial.i);
      check("class strip " + at, after.pressed === "true" && after.inView, "a card selected while half outside the strip is fully in view (pressed " + after.pressed + ", in view " + after.inView + ")");
      check("class strip " + at, Math.abs(after.y - before) < 2, "selecting a card does not scroll the page (" + before + " → " + after.y + ")");
      await page.locator(".eb-roster-table tbody tr").first().waitFor({ timeout: 10000 });
    } else fail("class strip " + at, "no class card is half outside the strip");
  }
  // 7. agreement on the cards and the roster header
  const cards = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".eb-class-row")].map(c => [c.querySelector(".eb-class-name").textContent, c.querySelector(".eb-class-meta").textContent])));
  const wrong = Object.entries(CLASS_COUNTS).filter(([name, phrase]) => !(cards[name] || "").includes(phrase));
  check("number agreement " + at, wrong.length === 0, wrong.length ? "class cards: " + wrong.map(([n, p]) => n + " → «" + (cards[n] || "missing") + "» (want «" + p + "»)").join("; ") : "class cards say «5 طلاب», «29 طالبًا», «16 طالبًا», «3 طلاب», «12 طالبًا»");
  const header = await page.evaluate(() => { const b = document.querySelector(".eb-roster-pane .student-count-badge"); return { n: Number(b?.textContent), text: b?.parentElement?.textContent || "" }; });
  check("number agreement " + at, header.text.includes(header.n + " " + STUDENT_NOUN(header.n)), "the roster header says «" + header.n + " " + STUDENT_NOUN(header.n) + "» (" + header.text.slice(0, 40) + ")");
  // 10. touch targets on the page
  if (vp.touch) await touchCheck(page, ".eb-students-workspace", "page", at);
  // 7 + 10. the bulk bar
  await page.locator(".eb-roster-table tbody tr .eb-col-select").first().locator("label, input").first().click();
  const bulk = await page.locator(".eb-bulk-summary strong").first().innerText().catch(() => "");
  check("number agreement " + at, bulk.trim() === "طالب واحد محدد", "one selected student: «" + bulk.trim() + "» (want «طالب واحد محدد»)");
  if (vp.touch) await touchCheck(page, ".eb-students-workspace", "with the bulk bar", at);
  await page.locator(".eb-roster-table tbody tr .eb-col-select").first().locator("label, input").first().click();
  // 10. an open row menu
  if (vp.touch) {
    await page.locator(".eb-roster-table tbody tr .eb-menu-trigger").first().click();
    await page.locator(".eb-menu-panel").first().waitFor({ timeout: 5000 });
    await touchCheck(page, ".eb-menu-panel", "row menu", at);
    await page.keyboard.press("Escape");
  }
  // 8. tie-break by first name, numeric
  await page.locator(".eb-class-row", { hasText: "صف الأسماء" }).locator(".eb-class-select").click();
  await page.waitForFunction(() => /صف الأسماء/.test(document.querySelector(".eb-roster-pane h2")?.textContent || "") && document.querySelectorAll(".eb-roster-table tbody tr").length === 12, null, { timeout: 10000 }).catch(() => {});
  const order = await page.evaluate(() => [...document.querySelectorAll(".eb-roster-table tbody td.eb-col-name strong")].map(s => s.textContent));
  const wanted = Array.from({ length: 12 }, (_, i) => "طالب" + (i + 1));
  check("name order " + at, order.join(",") === wanted.join(","), "same family name → first names in numeric order (" + order.join(" ") + ")");
  // 14. Roster polish R4 — «سلّم س من م»
  const cellsOf = () => page.evaluate(() => [...document.querySelectorAll(".eb-roster-table tbody td.eb-col-tasks")].map(td => {
    const fig = td.querySelector("bdi.eb-roster-progress-figure"), bar = td.querySelector(".eb-roster-progress-fill"), tone = td.querySelector(".eb-roster-progress");
    const box = bar ? bar.getBoundingClientRect() : null;
    return { figure: fig ? fig.textContent : "", bar: !!box && box.height > 0, tone: tone ? (tone.className.match(/is-(calm|attention|danger)/) || [])[1] : "", title: td.querySelector("[title]")?.getAttribute("title") || "" };
  }));
  const cells = await cellsOf();
  const parsed = cells.map(c => { const m2 = /^(\d+) \/ (\d+)$/.exec(c.figure); return m2 ? { s: +m2[1], d: +m2[2], ...c } : null; });
  check("assignments column " + at, parsed.length === 12 && parsed.every(c => c && c.d === 4 && c.bar && /^سلّم \d+ من 4 واجبات/.test(c.title)), "every row shows «س / 4» with a bar and a «سلّم …» sentence (" + cells.slice(0, 5).map(c => c.figure).join(", ") + " …)");
  const toneOk = parsed.every(c => c && c.tone === (c.d - c.s >= 2 ? "danger" : c.d - c.s === 1 ? "attention" : "calm"));
  check("assignments column " + at, toneOk, "the tone follows what was missed (0 calm, 1 attention, 2+ danger): " + [...new Set(parsed.map(c => c && c.tone))].join(" · "));
  check("assignments column " + at, parsed.some(c => c && /منها واحد يمكنه تسليمه حتى/.test(c.title)), "the assignment still in its late window is named («منها واحد يمكنه تسليمه حتى …»)");
  await page.getByRole("columnheader", { name: /^الواجبات/ }).getByRole("button").click();
  await page.waitForTimeout(300);
  const sorted = (await cellsOf()).map(c => { const m2 = /^(\d+) \/ (\d+)$/.exec(c.figure); return m2 ? +m2[1] / +m2[2] : 9; });
  check("assignments column " + at, sorted.every((v, i) => i === 0 || sorted[i - 1] <= v) && sorted[0] < sorted[sorted.length - 1], "sorting by «الواجبات» puts the lowest share first (" + sorted.map(v => Math.round(v * 100) + "%").join(" ") + ")");
  await page.screenshot({ path: path.join(out, "assignments-" + vp.width + ".png"), fullPage: vp.width === 390 });
  await axe(page, "assignments column " + at);
  if (vp.touch) await touchCheck(page, ".eb-roster-table", "assignments column", at);
  await page.getByRole("button", { name: /^العائلة/ }).first().click();   // back to the default order (family name) for the checks below
  await page.waitForTimeout(200);
  // 15. Roster polish R5 — «فاتهم واجب»: the figure, then the filter it is
  const missedWanted = parsed.filter(c => c && c.s < c.d).length;
  const tile = page.getByRole("group", { name: /ملخص الصف/ }).getByRole("button", { name: /^فاتهم واجب/ });
  const tileText = (await tile.count()) ? await tile.textContent() : "";
  check("missed figure " + at, tileText === "فاتهم واجب" + missedWanted, "the strip's sixth figure «فاتهم واجب» counts the students who missed one (" + JSON.stringify(tileText) + ", wanted " + missedWanted + ")");
  const strip = await page.evaluate(() => {
    const el = document.querySelector(".eb-roster-stats");
    const wrapped = [...el.querySelectorAll(".eb-roster-stat-label")].filter(l => l.getBoundingClientRect().height > 1.6 * parseFloat(getComputedStyle(l).lineHeight || "20")).map(l => l.textContent);
    return { cols: getComputedStyle(el).gridTemplateColumns.split(" ").length, wrapped };
  });
  const wantCols = vp.width < 768 ? 2 : vp.width < 1024 ? 3 : 6;
  check("missed figure " + at, strip.cols === wantCols, "the strip lays its six figures in " + strip.cols + " columns (wanted " + wantCols + ": two on a phone, three on a tablet, one row above)");
  check("missed figure " + at, strip.wrapped.length === 0, "no figure's label wraps to a second line" + (strip.wrapped.length ? " (" + strip.wrapped.join(", ") + ")" : ""));
  if (tileText) {
    await tile.click();
    await page.waitForTimeout(300);
    const filtered = (await cellsOf()).map(c => /^(\d+) \/ (\d+)$/.exec(c.figure)).map(m2 => (m2 ? +m2[2] - +m2[1] : -1));
    const chip = await page.locator(".eb-roster-filter-chip").textContent().catch(() => "");
    check("missed figure " + at, filtered.length === missedWanted && filtered.every(n => n > 0) && (await tile.getAttribute("aria-pressed")) === "true" && /فاتهم واجب/.test(chip || ""),
      "pressing it shows only those " + missedWanted + " students (" + filtered.length + " rows) and names the filter in the chip");
    await page.screenshot({ path: path.join(out, "missed-" + vp.width + ".png"), fullPage: vp.width === 390 });
    await axe(page, "missed figure " + at);
    if (vp.touch) await touchCheck(page, ".eb-roster-stats", "missed figure", at);
    await tile.click();
    await page.waitForTimeout(300);
    check("missed figure " + at, (await page.locator(".eb-roster-table tbody tr").count()) === 12, "pressing it again shows everyone");
  }
  // 9. the archive view
  await page.getByRole("button", { name: /^الأرشيف/ }).click();
  await page.waitForTimeout(600);
  const arch = await page.evaluate(() => ({ first: document.querySelector(".eb-class-row .eb-class-name")?.textContent, heading: document.querySelector(".eb-roster-pane h2")?.textContent, pressed: document.querySelector(".eb-class-row .eb-class-select")?.getAttribute("aria-pressed"), line: document.querySelector(".eb-class-row .eb-class-archive-line")?.textContent || document.querySelector(".eb-class-row.archived .eb-class-meta:last-of-type")?.textContent || "" }));
  check("archive view " + at, arch.pressed === "true" && arch.heading === arch.first, "«الأرشيف» selects its first class (heading «" + arch.heading + "», first card «" + arch.first + "», pressed " + arch.pressed + ")");
  check("archive view " + at, /^مؤرشف\s*في \d{1,2} \S+ \d{4}$/.test(arch.line.trim()), "the archive line is «مؤرشف في <day>» without a time or a leading «·» («" + arch.line.trim() + "»)");
  await page.screenshot({ path: path.join(out, "archive-" + vp.width + ".png") });
  await page.getByRole("button", { name: /^الصفوف النشطة/ }).click();
  await page.waitForTimeout(400);
  await page.locator(".eb-roster-table tbody tr").first().waitFor({ timeout: 10000 });
  // 6. page-level
  check("page " + at, m.overflow <= 0, m.overflow > 0 ? "horizontal overflow " + m.overflow + " px" : "no horizontal overflow");
  const violations = await axe(page, "page " + at);
  // 5. the student dialog
  const details = page.getByRole("button", { name: /^تفاصيل / }).first();
  await details.click();
  const panel = page.locator(".eb-student-dialog");
  await panel.waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  const d = await panel.evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, vw: document.documentElement.clientWidth, vh: innerHeight }; });
  await page.screenshot({ path: path.join(out, "student-dialog-" + vp.width + ".png") });
  if (vp.width >= 768) check("student dialog " + at, d.left <= 1 && d.top <= 1 && d.bottom >= d.vh - 1 && d.width < d.vw, "a full-height side sheet at the inline end (left " + Math.round(d.left) + ", top " + Math.round(d.top) + ", height " + Math.round(d.height) + "/" + d.vh + ", width " + Math.round(d.width) + ")");
  else check("student dialog " + at, d.bottom >= d.vh - 1 && d.width >= d.vw - 1, "a bottom sheet (bottom " + Math.round(d.bottom) + "/" + d.vh + ", width " + Math.round(d.width) + "/" + d.vw + ")");
  await axe(page, "student dialog " + at);
  if (vp.touch) await touchCheck(page, ".eb-student-dialog", "student sheet", at);
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
  const focus = await page.evaluate(() => ({ open: !!document.querySelector(".eb-student-dialog"), label: document.activeElement?.getAttribute("title") || document.activeElement?.textContent || "" }));
  check("student dialog " + at, !focus.open && /تفاصيل/.test(focus.label), "Escape closes it and focus returns to «تفاصيل <student>» (" + (focus.open ? "still open" : focus.label.trim().slice(0, 30)) + ")");
  // 13. Roster polish R3 — «قائمة الصفوف» folds the class bar to one line and the roster rises; «تغيير الصف» opens it again and
  //     focus lands on the selected class's card (never <body>)
  const top = () => page.evaluate(() => { const c = document.querySelector(".eb-classes-pane").getBoundingClientRect(), r = document.querySelector(".eb-roster-pane").getBoundingClientRect(); return { bar: c.height, roster: r.top + scrollY }; });
  await page.evaluate(() => scrollTo(0, 0));
  const open = await top();
  await page.getByRole("button", { name: "قائمة الصفوف" }).click();
  await page.locator(".eb-class-folded").waitFor({ timeout: 5000 });
  const shut = await top();
  const foldedState = await page.evaluate(() => ({ expanded: document.querySelector(".eb-classes-fold")?.getAttribute("aria-expanded"), list: !!document.querySelector(".eb-class-list"), name: document.querySelector(".eb-class-folded-name")?.textContent || "", heading: document.querySelector(".eb-roster-pane h2")?.textContent || "" }));
  check("class fold " + at, foldedState.expanded === "false" && !foldedState.list && foldedState.name === foldedState.heading, "folded: one line naming the selected class («" + foldedState.name + "», roster «" + foldedState.heading + "»), no list, aria-expanded " + foldedState.expanded);
  check("class fold " + at, shut.bar <= (vp.width < 768 ? 200 : 140) && open.roster - shut.roster >= 100, "the bar is " + Math.round(shut.bar) + " px tall (was " + Math.round(open.bar) + "); the roster rises " + Math.round(open.roster - shut.roster) + " px (≥ 100)");
  await page.screenshot({ path: path.join(out, "folded-" + vp.width + ".png") });
  await axe(page, "class fold " + at);
  if (vp.touch) await touchCheck(page, ".eb-classes-pane", "folded class bar", at);
  await page.getByRole("button", { name: "تغيير الصف" }).click();
  await page.locator(".eb-class-list").waitFor({ timeout: 5000 });
  const reopened = await page.evaluate(() => ({ focusOnCard: !!document.activeElement?.closest(".eb-class-row.selected") && document.activeElement.classList.contains("eb-class-select"), stored: localStorage.getItem("examBankViewPref:classes.folded") }));
  check("class fold " + at, reopened.focusOnCard && reopened.stored === null, "«تغيير الصف» opens the list, focus is on the selected card (" + reopened.focusOnCard + "), the default is stored as no key (" + reopened.stored + ")");
  record.screens.push({ width: vp.width, measures: m, dialog: d, violations, fold: { open, shut } });
  await ctx.close();
}

// ── S.4: terms, names and focus (runs last: it deletes and archives students) ─────────────────────────────────────────────────
{
  const at = "@1024 (S.4)";
  const { ctx, page } = await openStudents({ width: 1024, height: 800, touch: false });
  await page.locator(".eb-class-row", { hasText: "العاشر 1" }).locator(".eb-class-select").click();
  await page.waitForFunction(() => /العاشر 1/.test(document.querySelector(".eb-roster-pane h2")?.textContent || "") && document.querySelectorAll(".eb-roster-table tbody tr").length === 3, null, { timeout: 10000 }).catch(() => {});
  const aria = await page.locator(".eb-roster-pane").ariaSnapshot();
  check("terms " + at, !/الوظائف/.test(await page.locator(".eb-students-workspace").innerText()), "the page never says «الوظائف» (one term: «الواجبات»)");
  check("names " + at, aria.includes('table "طلاب العاشر 1"'), "the roster table is named «طلاب العاشر 1»");
  check("names " + at, /button "تفاصيل طالب1 العائلة\d+"/.test(aria), "each row's details button names its student («تفاصيل طالب1 …»)");
  check("names " + at, aria.includes('cell "لا واجبات مستحقّة بعد"'), "the assignments cell of a class with nothing due reads «لا واجبات مستحقّة بعد» (not «—»)");
  await page.getByRole("button", { name: /^تفاصيل / }).first().click();
  await page.locator(".eb-student-dialog").waitFor({ timeout: 10000 });
  check("terms " + at, !/الوظائف/.test(await page.locator(".eb-student-dialog").innerText()), "the student sheet never says «الوظائف»");
  await page.keyboard.press("Escape");
  await page.locator(".eb-student-dialog").waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
  const focused = () => page.evaluate(() => { const a = document.activeElement; return a === document.body || !a ? "<body>" : (a.id || a.tagName) + " «" + (a.textContent || "").trim().slice(0, 30) + "»"; });
  // 12. a single delete from the row menu removes the row and its menu (focus's return target)
  await page.locator(".eb-roster-table tbody tr").first().getByRole("button", { name: /^إجراءات / }).click();
  await page.locator(".eb-menu-panel").getByRole("button", { name: "حذف نهائي" }).click();
  await page.locator('.eb-confirm[role="dialog"] .is-danger').click();
  await page.waitForFunction(() => document.querySelectorAll(".eb-roster-table tbody tr").length === 2, null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  const afterDelete = await focused();
  check("focus " + at, afterDelete.startsWith("eb-roster-title"), "after a single delete focus is on the roster heading (" + afterDelete + ")");
  // 12. a bulk archive clears the selection, which removes the bulk bar (focus's return target)
  for (const i of [0, 1]) await page.locator(".eb-roster-table tbody tr").nth(i).locator("label.eb-check-hit").click();
  await page.getByRole("region", { name: "إجراءات جماعية" }).getByRole("button", { name: "أرشفة" }).click();
  await page.locator('.eb-confirm[role="dialog"] .is-primary').click();
  await page.waitForFunction(() => !document.querySelector(".eb-bulk-bar"), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  const afterBulk = await focused();
  check("focus " + at, afterBulk.startsWith("eb-roster-title"), "after a bulk archive focus is on the roster heading (" + afterBulk + ")");
  await ctx.close();
}

// ── R6: a student created mid-year (runs after the widths above: it adds a 13th student to «صف الأسماء») ─────────────────────────
{
  const at = "@1024 (R6)";
  const created = await call("POST", "/api/students", { action: "create", classId: namesClassId, firstName: "منضمّ", familyName: "حديثًا", identityNumber: String(identity++) });
  check("new student " + at, created.status === 200, "a student is created in «صف الأسماء» after its assignments fell due (" + created.status + ")");
  const { ctx, page } = await openStudents({ width: 1024, height: 800, touch: false });
  await page.locator(".eb-class-row", { hasText: "صف الأسماء" }).locator(".eb-class-select").click();
  await page.waitForFunction(() => /صف الأسماء/.test(document.querySelector(".eb-roster-pane h2")?.textContent || "") && document.querySelectorAll(".eb-roster-table tbody tr").length === 13, null, { timeout: 10000 }).catch(() => {});
  const cellOf = name => page.locator(".eb-roster-table tbody tr", { hasText: name }).locator("td.eb-col-tasks");
  const fresh = await cellOf("منضمّ").innerText().catch(() => "");
  const freshTitle = await cellOf("منضمّ").locator("[title]").first().getAttribute("title").catch(() => "");
  check("new student " + at, /لا مستحقّ بعد/.test(fresh) && /^لا واجبات مستحقّة بعد/.test(freshTitle || ""), "the new student is not asked for what fell due before they existed: «لا مستحقّ بعد» (" + JSON.stringify(freshTitle) + ")");
  const older = await cellOf(/طالب1(?!\d)/).locator("bdi.eb-roster-progress-figure").textContent().catch(() => "");
  check("new student " + at, /^\d+ \/ 4$/.test(older || ""), "a student of the class from the start of the year is still asked for all four («" + older + "»)");
  await axe(page, "new student " + at);
  await ctx.close();
}

await browser.close();
server.close();
fs.writeFileSync(path.join(out, "record.json"), JSON.stringify(record, null, 2));
console.log("\n" + (record.failures.length ? "U.1 GATE FAILED: " + record.failures.length + " check(s)" : "U.1 gate passed") + " — record: " + path.join(out, "record.json"));
process.exit(record.failures.length ? 1 : 0);

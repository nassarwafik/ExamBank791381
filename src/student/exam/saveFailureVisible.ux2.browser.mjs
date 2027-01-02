#!/usr/bin/env node
// UX2 · H3-1 — a failed save is on screen without scrolling, measured in real Chromium on a PRODUCTION build. Isolated and re-runnable:
// it serves the built files and every /api answer itself (made-up data, nothing leaves the machine). Not part of a shared gate
// (docs/enterprise-ux2-h3-1-save-failure.md §4 holds the proposal).
//
//   npm run build
//   DIST=dist PLAYWRIGHT_CORE_DIR=/tmp/pw AXE_CORE_DIR=/tmp/pw CHROMIUM_PATH=/usr/bin/google-chrome node src/student/exam/saveFailureVisible.ux2.browser.mjs
//   optional: HARNESS_OUT (default .harness-out/ux2-h3-1) receives report.json and the screenshots.
//
// For each size and theme, in a running timed exam: an edit made offline, an edit the server refuses (503) while the page retries by
// itself, and the retries exhausted. In each state, with the page scrolled to its top, middle and end, the sticky bar's message must be
// whole, inside the screen and covered by nothing. Then the connection returns and the retry button saves what was typed.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-out", "ux2-h3-1"));
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core");
const axe = process.env.AXE_CORE_DIR ? fs.readFileSync(path.join(process.env.AXE_CORE_DIR, "node_modules", "axe-core", "axe.min.js"), "utf8") : "";
fs.mkdirSync(out, { recursive: true });

const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let full = path.resolve(dist, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  if (!full.startsWith(dist + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) full = path.join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
console.log("Chromium " + browser.version() + " (emulated viewports, not a physical device)");

// ---- a made-up timed exam with a long title and a page longer than every screen ----
const TITLE = "امتحان الفصل الأول في أساسيات الشبكات وبروتوكولات التوجيه — النموذج الثاني";
const LONG = Array.from({ length: 24 }, (_, i) => "البند " + (i + 1) + ": راجع مسار الرزمة بين الراوتر والسويتش ثم قارن بين الشبكتين.").join("\n");
const QUESTIONS = [
  { examQuestionId: "q1", presentationType: "open", text: "اشرح مفهوم الشبكة المحلية.\n" + LONG, marks: 6 },
  { examQuestionId: "q2", presentationType: "multipleChoice", text: "ما الجهاز الذي يربط بين شبكتين مختلفتين؟", marks: 4, options: [{ text: "الراوتر" }, { text: "السويتش" }] },
];
const ASSIGNMENT = { assignmentId: "a1", title: TITLE, instructions: "", openAt: "", dueAt: "", effectiveDueAt: "", maxAttempts: 1, durationMinutes: 60, requiresStart: false, timed: true, questionCount: 2, totalMarks: 10,
  exam: { title: TITLE, metadata: {}, presentationTheme: "default", sections: [{ id: "s1", title: "القسم الأول", gradingPolicy: "all", questions: QUESTIONS }] } };

function mockApi() {
  const s = { failing: false, writes: [], saved: {}, revision: 0 };
  const started = new Date().toISOString(), ends = new Date(Date.now() + 3600e3).toISOString();
  const state = () => ({ attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, canWrite: true, dueClosed: false, availability: "open", draftAnswers: s.saved, draftSavedAt: "", draftRevision: s.revision, latestResult: null, attempts: [], timed: true, attemptModelVersion: 2, requiresStart: true, durationMinutes: 60,
    serverNow: new Date().toISOString(), activeAttempt: { attemptNumber: 1, startedAt: started, endsAt: ends, status: "active", attemptEpoch: 1 }, effectiveAttemptEndsAt: ends, attemptExpired: false, canStartAttempt: false });
  const card = { ...ASSIGNMENT, exam: undefined, availability: "open", attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, attemptStatus: "inProgress", hasActiveAttempt: true };
  const handle = route => {
    const req = route.request(), p = new URL(req.url()).pathname, send = (status, json) => route.fulfill({ status, json });
    if (p === "/api/platform-session") return send(200, { ok: true, role: "student", displayName: "طالب تجريبي" });
    if (p === "/api/student-dashboard") return send(200, { ok: true, student: { userId: "u1", code: "C-1", displayName: "طالب تجريبي", classId: "c1", shareAchievements: false }, classroom: { classId: "c1", name: "الحادي عشر — أ", grade: "11", schoolYear: "2026" }, assignments: [card], stats: { assigned: 1, completed: 0, average: 0 } });
    if (p.startsWith("/api/student-assignment/")) return send(200, { ok: true, assignment: ASSIGNMENT });
    if (p.startsWith("/api/student-submission/")) {
      if (req.method() === "GET") return send(200, { ok: true, state: state() });
      const body = req.postDataJSON() || {};
      s.writes.push({ action: body.action, answer: body.answers?.q1?.value ?? "", refused: s.failing });
      if (s.failing) return send(503, { ok: false, error: "busy" });
      if (body.action === "saveDraft") { s.saved = body.answers; s.revision++; }
      return send(200, { ok: true, savedAt: new Date().toISOString(), draftRevision: s.revision, serverNow: new Date().toISOString(), state: state() });
    }
    return send(200, { ok: true, items: [], posts: [], threads: [], messages: [], unread: 0, total: 0 });
  };
  return { s, handle };
}

const checks = [], measures = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok: !!ok, detail: String(detail) }); if (!ok || process.env.VERBOSE) console.log((ok ? "PASS " : "FAIL ") + name + (detail === "" ? "" : " — " + detail)); };

/** The sticky bar's message as the student sees it: its box, what covers it, whether its text is cut. */
const measure = page => page.evaluate(() => {
  const chip = document.querySelector("[data-testid='topbar-save']"), label = chip?.querySelector(".iex-topbar-save-label"), button = chip?.querySelector("button"), q = s => document.querySelector(s);
  const box = e => {
    if (!e || !e.checkVisibility()) return null;
    const r = e.getBoundingClientRect(), pts = [[.5, .5], [.04, .5], [.96, .5], [.5, .15], [.5, .85]];
    return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), font: parseFloat(getComputedStyle(e).fontSize),
      whole: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
      uncovered: pts.every(([x, y]) => { const h = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return !!h && (h === e || e.contains(h) || h.contains(e) && !!h.closest(".iex-topbar")); }),
      cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 };
  };
  const card = q(".iex-progress .iex-save")?.getBoundingClientRect(), bar = q(".iex-topbar")?.getBoundingClientRect(), timer = box(q(".iex-countdown"));
  return { vw: innerWidth, vh: innerHeight, scrollY: Math.round(scrollY), maxScroll: document.documentElement.scrollHeight - innerHeight, overflowX: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.theme || "",
    text: label?.textContent.trim() || "", label: box(label), button: box(button), bar: bar && +bar.height.toFixed(1), timer, cardSeen: !!card && card.top >= (bar?.bottom || 0) && card.bottom <= innerHeight };
});
const LABELS = { offline: "غير متصل — توجد تغييرات لم تصل إلى الخادم", retrying: "تعذر الحفظ — تتم إعادة المحاولة...", error: "تعذر حفظ التغييرات" };

async function everyScroll(page, id, state, touch) {
  let hiddenCard = 0;
  for (const [where, part] of [["top", 0], ["middle", .5], ["end", 1]]) {
    await page.evaluate(part => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * part), part);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const m = await measure(page), name = id + " " + state + " " + where;
    measures.push({ id: name, ...m });
    if (!m.cardSeen) hiddenCard++;
    check(name + ": the message is whole on screen and uncovered", m.text === LABELS[state] && m.label.whole && m.label.uncovered && !m.label.cut, m.label ? m.label.top + "→" + m.label.bottom + " of " + m.vh : "no message");
    check(name + ": the countdown stays whole, no sideways scroll", m.timer?.whole && m.timer.uncovered && m.overflowX <= 0, m.overflowX);
    check(name + ": the bar takes at most 140px from the question", m.bar <= 140, m.bar);
    if (state === "offline") check(name + ": no retry button (it could only fail)", !m.button);
    else check(name + ": the retry button is whole and uncovered", m.button?.whole && m.button.uncovered, m.button && m.button.w + "×" + m.button.h);
    if (touch && m.button) check(name + ": the retry button is at least 44×44", m.button.h >= 44 && m.button.w >= 44, m.button.w + "×" + m.button.h);
    check(name + ": the message is at least 14px", m.label?.font >= 14, m.label?.font);
  }
  // Without the bar the student would have missed it: the save card itself is off the screen at some of these positions.
  check(id + " " + state + ": the save card alone would not do (off screen while scrolled)", hiddenCard > 0, hiddenCard + " of 3");
  await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
  await page.screenshot({ path: path.join(out, id.replace(" ", "-") + "-" + state + ".png") });
  if (axe) {
    if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(axe);
    const bad = await page.evaluate(async () => (await window.axe.run(document.querySelector(".iex-topbar"))).violations.filter(v => ["serious", "critical"].includes(v.impact)).map(v => v.id));
    check(id + " " + state + ": axe finds nothing serious or critical in the bar", !bad.length, bad.join(" "));
  }
}

async function waitUntil(done) { for (let i = 0; i < 200 && !done(); i++) await new Promise(r => setTimeout(r, 25)); if (!done()) throw new Error("the expected request never came"); }

async function run([width, height, touch], theme) {
  const id = width + "x" + height + " " + theme, api = mockApi();
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, locale: "ar", reducedMotion: "reduce", serviceWorkers: "block" });
  await ctx.addInitScript(theme => {
    sessionStorage.setItem("examBankBuilderToken", "made-up"); sessionStorage.setItem("examBankSessionRole", "student");
    if (theme === "dark") localStorage.setItem("examBankTheme", "dark");
    Math.random = () => 0.5;                                                                          // the retries' jitter is zero
  }, theme);
  await ctx.route("**/api/**", api.handle);
  const page = await ctx.newPage();
  await page.clock.install();                                                                         // the back-offs are skipped over, not waited for
  await page.goto(origin + "/#/s/tasks");
  await page.locator(".eb-sp-task-action").first().click();
  const field = page.locator(".iex-page textarea").first();
  await field.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const chip = page.locator("[data-testid='topbar-save']"), stateIs = async s => {
    const shown = await page.locator(".iex-topbar-save.is-" + s).waitFor({ timeout: 5000 }).then(() => true, () => false);
    if (!shown) { check(id + ": the sticky bar says «" + LABELS[s] + "»", false, "nothing shown; the page's own save card reads: " + await page.locator(".iex-save-state").textContent()); throw new Error("no message for " + s); }
  };
  check(id + ": nothing is shown while all is well", await chip.count() === 0);

  await ctx.setOffline(true);
  await field.fill("إجابة أولى");
  await stateIs("offline");
  check(id + ": the theme is the one asked for", ((await measure(page)).theme === "dark") === (theme === "dark"));
  await everyScroll(page, id, "offline", touch);

  api.s.failing = true;
  await ctx.setOffline(false);
  await field.fill("إجابة ثانية");
  await stateIs("retrying");
  // Skip to the last automatic wait (20 s), long enough to measure the state while the page's clock keeps running.
  for (const ms of [2000, 5000, 10000]) { const n = api.s.writes.length; await page.clock.fastForward(ms); await waitUntil(() => api.s.writes.length > n); await stateIs("retrying"); }
  await everyScroll(page, id, "retrying", touch);

  check(id + ": the page is still waiting for its last retry", await page.locator(".iex-topbar-save.is-retrying").count() === 1);
  await page.clock.fastForward(20000);
  await stateIs("error");
  await everyScroll(page, id, "error", touch);
  if (touch) {
    await page.setViewportSize({ width, height: height - 300 });                                      // what a phone keyboard leaves
    await field.focus();
    await field.scrollIntoViewIfNeeded();
    const m = await measure(page), seen = await field.evaluate(e => { const r = e.getBoundingClientRect(), bar = document.querySelector(".iex-topbar").getBoundingClientRect(), nav = document.querySelector(".iex-bottom-nav")?.getBoundingClientRect(); return Math.round(Math.min(r.bottom, nav ? nav.top : innerHeight) - Math.max(r.top, bar.bottom)); });
    measures.push({ id: id + " keyboard", ...m, fieldSeen: seen });
    check(id + " keyboard open: the message and its button are whole and uncovered, and the field being typed in shows", m.label.whole && m.label.uncovered && m.button.whole && m.button.uncovered && seen >= 44, "message to " + m.label.bottom + ", bar " + m.bar + ", field " + seen + "px of " + m.vh);
    await page.screenshot({ path: path.join(out, id.replace(" ", "-") + "-keyboard.png") });
    await page.setViewportSize({ width, height });
  }

  api.s.failing = false;
  const before = api.s.writes.length;
  await chip.locator("button").click();
  await waitUntil(() => api.s.writes.length > before);
  await page.locator(".iex-save-state.iex-save-saved").waitFor({ state: "attached" });
  await page.waitForTimeout(150);                                                                     // a doubled request would show by now
  check(id + ": the message leaves once the server has the answer", await chip.count() === 0);
  const sent = api.s.writes.slice(before);
  check(id + ": the retry button saves what was typed, once", sent.length === 1 && sent[0].action === "saveDraft" && sent[0].answer === "إجابة ثانية" && api.s.saved.q1?.value === "إجابة ثانية", JSON.stringify(sent));
  await ctx.close();
}

const SIZES = [[320, 640, true], [360, 800, true], [768, 1024, true], [1366, 768, false]];
const jobs = SIZES.flatMap(size => ["light", "dark"].map(theme => () => run(size, theme).catch(e => check(size[0] + "x" + size[1] + " " + theme + ": the scene ran to its end", false, String(e).slice(0, 300)))));
await Promise.all(Array.from({ length: Number(process.env.JOBS || 3) }, async () => { for (let j; (j = jobs.shift());) await j(); }));

await browser.close(); server.close();
const failed = checks.filter(c => !c.ok);
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ dist, checks, measures }, null, 1));
console.log("\n" + (checks.length - failed.length) + " passed, " + failed.length + " failed");
process.exitCode = failed.length ? 1 : 0;

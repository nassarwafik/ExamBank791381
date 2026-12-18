#!/usr/bin/env node
// Tadris+ TU5 — the tutoring screens of TU1–TU4 in a REAL Chromium on the production build (certification only; nothing is deployed).
// docs/enterprise-individual-tutoring-tu-plan.md §11.
//
// The build in DIST (default ./dist) is served next to the REAL API, in process (browser-harness/learning-l8-api.cjs: every Azure
// Functions handler on the in-memory storage of the API tests, real signed sessions). The data is made through the API itself, the
// way a teacher and a student make it: one teacher, one «تعليم فردي» class with one student, two published tasks (the first answered
// by the student and graded by the teacher, the second not started), one lesson that links both. Then, in the browser:
//
// Teacher, «الصفوف والطلاب» → the tutoring class:
//   1. the «الحصص» panel shows the lesson and its two tasks; «متابعة الطلاب» shows the student's chain «المحاولة 1: …»;
//   2. the attempt opens the grading page; its «إرجاع للتعديل» section is there with one checkbox per question, the question short of
//      full marks ticked, the one at full marks not, and the rounds left «5»;
//   3. (once, at 1280 px) «إرجاع للتعديل» → confirm → the section shows the open request (round 1, awaiting the student); closing the
//      grading page reloads the timeline, which now says «أُرجعت للتعديل».
// Student, «الواجبات»:
//   4. the returned task's card says «أُعيدت للتعديل» and its action is «ابدأ التعديل»;
//   5. «حصصي» lists «مطلوب الآن» with the returned task FIRST and the untouched one after it, each once;
//   6. opening the returned task shows the banner «أعاد معلمك هذه المهمة للتعديل» with the question to revise and the teacher's note;
//   7. (once, at 1280 px) «ابدأ التعديل» → inside the revision attempt the returned question shows the teacher's comment and stays
//      editable, the other shows «إجابتك على هذا السؤال مقبولة» and its inputs are disabled.
// At every screen and width (390 and 834 px with touch, 1280 px, 1280 px at 200 % zoom, 1280 px dark):
//   8. no horizontal overflow of the page and no page error;
//   9. axe-core (WCAG 2.1 A/AA): no serious or critical violation inside the tutoring parts;
//  10. at 390 and 834 px (touch): every visible control of the tutoring parts is at least 44 × 44 px (WCAG 2.5.8 / the L.8 rule);
//  11. dark: the tutoring parts have no light background left (each background's luminance is below the page text's).
// TU8 (docs/enterprise-individual-tutoring-tu-plan.md §14), once each at 1280 px after the screens above:
//  12. the student submits the revision through the exam page (graded 5/5: the accepted question keeps its mark);
//  13. the teacher's timeline chains «المحاولة 1: 2/5 ← تعديل الجولة 1: 5/5»; a SECOND round is returned from the revision attempt
//      (4 rounds left); the student's card, «مطلوب الآن» and banner name «الجولة 2» and the right question;
//  14. the teacher finishes the lesson with a summary and a note for the student; the student reads «تمّت», the summary and her own
//      note in «حصصي», never the teacher's private note;
//  15. a composite question: returned from the review page; inside the revision attempt it shows the teacher's comment on its PART,
//      and the other question is accepted with its choices disabled;
//  16. TU9: a task with a parametric question is returned; the teacher reads «سيعدّل الطالب على الأرقام نفسها»; inside the revision the
//      accepted parametric question shows the ORIGINAL attempt's numbers;
//  17. TU10: «تتكرر أسبوعيًا» — the teacher creates a weekly series of 3 lessons from the dialog (its hint, axe, touch targets and dark
//      checked); the panel lists «الحصة n من 3», the server stores 3 lessons a week apart, and the student sees them in «حصصي»;
//  18. TU11: on that series, «نقل هذه الحصة وما بعدها» (the dialog checked) moves lessons 2 and 3 by a day; then «إلغاء هذه الحصة وما
//      بعدها» on lesson 2 cancels 2 and 3 (the last lesson offers no such cancel); lesson 1 never changes; the student's bell shows what
//      is true now — «أُلغيت حصص», the earlier move notice hidden since those lessons are cancelled;
//  19. TU12: «تقرير التقدّم» opens from «متابعة الطلاب» (desktop and phone: no overflow, axe, touch targets), sums the student's work, and
//      in the print view the report is ALL that shows (the app around it is hidden).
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
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-tu5"), label);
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
  // The class and student routes take their container from their own module (as in the U.1 gate): bind them to the same storage.
  const classrooms = require(path.join(root, "api/src/functions/manage-classrooms.js"));
  const students = require(path.join(root, "api/src/functions/manage-students.js"));
  const savedExams = require(path.join(root, "api/src/functions/manage-saved-exams.js"));   // TU6: its own container too
  for (const r of api.routes) {
    if (r.name === "manageSavedExams") r.handler = withObservability("saved-exams", (req) => savedExams.handler(req, { getContainer: () => api.mem.container }));
    if (r.name === "manageClassrooms") r.handler = withObservability("classrooms", (req, ctx, obs) => classrooms.handler(req, { container: api.mem.container }, obs));
    if (r.name === "manageStudents") r.handler = withObservability("students", (req, ctx, obs) => students.handler(req, { container: api.mem.container }, obs));
  }
}
const failedModules = api.routes.filter(r => r.failed);
if (failedModules.length) { console.error("API modules failed to load: " + failedModules.map(r => r.name + " (" + r.failed + ")").join("; ")); process.exit(2); }
const teacherToken = api.teacherToken();
const callAs = token => async (method, url, body) => {
  const r = await api.handle(method, url, { authorization: "Bearer " + token, "x-builder-token": token }, body ? JSON.stringify(body) : "");
  return { status: r.status, json: r.body ? JSON.parse(r.body) : null };
};
const teacher = callAs(teacherToken);
const must = (what, r) => { if (r.status !== 200) throw new Error("seed " + what + ": " + r.status + " " + JSON.stringify(r.json)); return r.json; };

// The tutoring class and its student, through the routes a teacher uses.
const classId = must("class", await teacher("POST", "/api/classrooms", { action: "create", name: "تعليم فردي — سارة", grade: "الحادي عشر", schoolYear: "2026-2027", classType: "tutoring" })).classroom.classId;
const created = must("student", await teacher("POST", "/api/students", { action: "create", classId, firstName: "سارة", familyName: "الخطيب", identityNumber: "318000001" }));
const studentId = String(created.student?.userId || created.userId || "");
if (!studentId) throw new Error("seed student: no userId in " + JSON.stringify(created));
const classDoc = api.mem.getJson("platform/classes/" + classId + ".json");
const studentDoc = api.mem.getJson("platform/users/" + studentId + ".json");
const studentToken = api.studentToken(studentDoc);
const student = callAs(studentToken);

// Two published tasks of that class (the exam builder's own output shape, as the API tests seed it).
const iso = d => new Date(Date.now() + d * 86400000).toISOString();
const EXAM = { questions: [
  { examQuestionId: "q1", presentationType: "multipleChoice", marks: 2, text: "ما ناتج 3 × 4؟", options: [{ text: "7" }, { text: "12" }], answer: { correctOptionIndex: 1 } },
  { examQuestionId: "q2", presentationType: "multipleChoice", marks: 3, text: "أيّ الأعداد التالية أوليّ؟", options: [{ text: "9" }, { text: "7" }], answer: { correctOptionIndex: 1 } }
] };
const assignment = (assignmentId, title) => ({
  schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId, classId, ownerId: classDoc.ownerId, title, status: "published",
  openAt: "", dueAt: iso(7), maxAttempts: 1, durationMinutes: 0, questionCount: 2, totalMarks: 5, examSnapshot: EXAM, createdAt: iso(-3), updatedAt: iso(-3),
});
const A1 = "tu5-returned", A2 = "tu5-todo";
api.mem.setJson("platform/assignments/" + A1 + ".json", assignment(A1, "تمارين الضرب والأعداد الأولية"));
api.mem.setJson("platform/assignments/" + A2 + ".json", assignment(A2, "تمارين القسمة"));

// TU6 — one saved exam of the teacher, the content the lesson's «مهمة جديدة لهذه الحصة» wizard assigns (the saved-exam document shape).
api.mem.setJson("exams/tu6-fractions.json", { savedAt: iso(-1), exam: { examId: "tu6", title: "تمارين الكسور", totalMarks: 4, questions: [
  { examQuestionId: "f1", presentationType: "multipleChoice", marks: 2, text: "أيّهما أكبر: 1/2 أم 1/3؟", options: [{ text: "1/2" }, { text: "1/3" }], answer: { correctOptionIndex: 0 } },
  { examQuestionId: "f2", presentationType: "multipleChoice", marks: 2, text: "كم يساوي 2/4؟", options: [{ text: "1/2" }, { text: "1/4" }], answer: { correctOptionIndex: 0 } }
] } });

// The lesson that links both tasks.
const lesson = must("lesson", await teacher("POST", "/api/tutoring-lessons", { action: "create", classId, title: "الحصة الأولى: الضرب والقسمة", scheduledAt: iso(2), durationMinutes: 60, teacherNote: "ملاحظة المعلم الخاصة" })).lesson;
for (const id of [A1, A2]) must("link " + id, await teacher("POST", "/api/tutoring-lessons", { action: "linkAssignment", classId, lessonId: lesson.lessonId, assignmentId: id }));

// The student's first attempt on A1 (q1 right, q2 wrong), then the teacher's saved review with a comment on q2.
const started = must("start", await student("POST", "/api/student-submission/" + A1, { action: "startAttempt" })).state;
must("submit", await student("POST", "/api/student-submission/" + A1, { action: "submit", answers: { q1: { kind: "choice", index: 1 }, q2: { kind: "choice", index: 0 } }, expectedAttemptNumber: started.activeAttempt.attemptNumber, expectedStartedAt: started.activeAttempt.startedAt }));
must("review", await teacher("POST", "/api/assignment-review", { action: "saveReview", assignmentId: A1, studentId, attemptNumber: 1, expectedReviewRevision: 0, overrides: { q2: { comment: "راجع تعريف العدد الأولي" } }, teacherFeedback: "عمل جيد، صحّح السؤال الثاني" }));

// ── the static build + the API on one origin ──────────────────────────────────────────────────────────────────────────────────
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
// A full-page screenshot switches the page's touch emulation off (afterwards `(pointer: coarse)` no longer matches, measured on 834 px):
// on a touch screen only the viewport is captured, so every later touch measure still sees the finger.
let currentTouch = false;
const shot = (page, name) => page.screenshot({ path: path.join(out, name + ".png"), fullPage: !currentTouch });

// 200 % zoom of a 1280 px window is a 640 px wide layout drawn at twice the density (what the browser's zoom does to CSS pixels).
const VIEWPORTS = [
  { key: "390", width: 390, height: 844, touch: true },
  { key: "834", width: 834, height: 1112, touch: true },
  { key: "1280", width: 1280, height: 900, touch: false },
  { key: "zoom200", width: 640, height: 450, scale: 2, touch: false },
  { key: "dark", width: 1280, height: 900, touch: false, dark: true },
];

const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);   // a debugging aid: ONLY=dark,390 runs those viewports alone
if (ONLY.length) VIEWPORTS.splice(0, VIEWPORTS.length, ...VIEWPORTS.filter(v => ONLY.includes(v.key)));

async function open(vp, role) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale || 1, hasTouch: vp.touch, isMobile: vp.touch, serviceWorkers: "block", locale: "ar", colorScheme: vp.dark ? "dark" : "light" });
  await ctx.addInitScript(({ t, role, dark }) => {
    sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", role); sessionStorage.setItem("examBankSessionDisplayName", role === "teacher" ? "المعلم" : "سارة");
    if (dark) { try { localStorage.setItem("examBankTheme", "dark"); } catch { /* storage may be blocked */ } }
  }, { t: role === "teacher" ? teacherToken : studentToken, role, dark: !!vp.dark });
  const page = await ctx.newPage();
  currentTouch = !!vp.touch;
  page.on("pageerror", e => fail("page error @" + vp.key, e.message));
  return { ctx, page };
}

async function openClass(vp) {
  // A teacher's theme is an account preference, applied when the page opens (src/teacher/teacherAppearance.ts): set it the way the
  // «المظهر» settings do, through the API, for the dark screen (and back to light for the others).
  must("appearance", await teacher("POST", "/api/teacher-profile", { action: "setAppearance", appearance: { theme: vp.dark ? "dark" : "light" } }));
  const { ctx, page } = await open(vp, "teacher");
  await page.goto(origin + "/");
  if (vp.width < 1024) {
    const menu = page.locator("button.eb-drawer-toggle");
    await menu.waitFor({ state: "visible", timeout: 15000 });
    await menu.click();
    await page.locator(".eb-shell.is-drawer-open #eb-sidebar button.eb-drawer-close").waitFor({ state: "visible", timeout: 15000 });
    await page.waitForTimeout(350);
    await page.locator("#eb-sidebar").getByRole("button", { name: "الصفوف والطلاب" }).first().click({ timeout: 15000 });
  } else {
    await page.getByRole("button", { name: "الصفوف والطلاب" }).first().click({ timeout: 15000 });
  }
  await page.locator(".eb-tu-panel").waitFor({ timeout: 20000 });
  await page.locator(".eb-tu-lesson").first().waitFor({ timeout: 20000 });
  await page.locator(".eb-tu-timeline").waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  return { ctx, page };
}

async function openTasks(vp) {
  const { ctx, page } = await open(vp, "student");
  await page.goto(origin + "/#/s/tasks", { waitUntil: "networkidle" });
  await page.locator(".eb-sp-lessons").waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  return { ctx, page };
}

// ── shared measures ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const overflowOf = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function axe(page, include, where) {
  await page.evaluate(axeSource + "\n;0");   // evaluated, not an inline <script>: the production CSP stays in force
  const result = await page.evaluate(async sel => {
    const ctx = { include: [...document.querySelectorAll(sel)].map(el => el) };
    if (!ctx.include.length) return { missing: true, violations: [] };
    const r = await window.axe.run(ctx, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return { violations: r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(" ")) })) };
  }, include);
  if (result.missing) { fail(where, "axe: nothing matches " + include); return []; }
  const blocking = result.violations.filter(v => v.impact === "serious" || v.impact === "critical");
  check(where, blocking.length === 0, blocking.length ? "axe: " + blocking.map(v => v.id + " ×" + v.nodes + " (" + v.targets.join(", ") + ")").join("; ") : "axe: no serious / critical violation" + (result.violations.length ? " (" + result.violations.map(v => v.id + ":" + v.impact).join(", ") + ")" : ""));
  return result.violations;
}

// Every visible control under SEL smaller than 44 × 44 px; a control inside a <label> counts with its label (its tap area).
const SMALL_TARGETS = sel => {
  const found = [];
  for (const host of document.querySelectorAll(sel)) for (const el of host.querySelectorAll("button, a[href], [role=button], select, input:not([type=hidden]), textarea, summary")) {
    const target = el.matches("input") && el.closest("label") ? el.closest("label") : el;
    const r = target.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === "hidden" || el.closest("[aria-hidden=true], [inert]")) continue;
    if (r.width < 44 || r.height < 44) found.push(((el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 32)) + " " + Math.round(r.width) + "×" + Math.round(r.height));
  }
  return [...new Set(found)];
};
async function touch(page, sel, where, vp) {
  if (!vp.touch) return;
  const small = await page.evaluate(SMALL_TARGETS, sel);
  const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
  check(where, coarse, "the page sees a touch pointer (pointer: coarse)");
  check(where, small.length === 0, small.length ? small.length + " control(s) under 44 px: " + small.slice(0, 6).join(" · ") : "every control ≥ 44 × 44 px");
}

// Dark: no background inside SEL is lighter than the page's own text colour (a light card left in the dark theme).
const LIGHT_BACKGROUNDS = sel => {
  const lum = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (a === 0) return null; const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const text = lum(getComputedStyle(document.body).color);
  const light = [];
  for (const host of document.querySelectorAll(sel)) for (const el of [host, ...host.querySelectorAll("*")]) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const l = lum(getComputedStyle(el).backgroundColor);
    if (l !== null && text !== null && l > text) light.push((el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : el.tagName) + " " + getComputedStyle(el).backgroundColor);
  }
  return { text, theme: document.documentElement.getAttribute("data-theme"), light: [...new Set(light)] };
};
async function darkCheck(page, sel, where, vp) {
  if (!vp.dark) return;
  const d = await page.evaluate(LIGHT_BACKGROUNDS, sel);
  check(where, d.theme === "dark", "the page is in the dark theme (<html data-theme=\"" + d.theme + "\">)");
  check(where, d.light.length === 0, d.light.length ? "light background(s) in the dark theme: " + d.light.slice(0, 5).join(" · ") : "no light background in the dark theme");
}

// The student's exam paper stays light in «داكن» on purpose (docs/enterprise-ux-r0-redesign-foundation.md, «What stays light»): the
// revision banner and notes on it are not dark-checked.
const EXAM_PAPER = [".iex-revision-banner", ".iex-revision-q"];
async function screen(page, vp, where, sel) {
  const ov = await overflowOf(page);
  check(where, ov <= 0, ov > 0 ? "horizontal overflow " + ov + " px" : "no horizontal overflow");
  const violations = await axe(page, sel, where);
  await touch(page, sel, where, vp);
  if (!EXAM_PAPER.includes(sel)) await darkCheck(page, sel, where, vp);
  record.screens.push({ where, overflow: ov, violations });
}

// ── teacher ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The return happens once, at 1280 px (or at the last screen when a subset runs); the screens after it see the open request.
const RETURN_PANEL = ".rv-revision";
const actOn = key => key === "1280" || (!VIEWPORTS.some(v => v.key === "1280") && key === VIEWPORTS[VIEWPORTS.length - 1].key);
let returned = false;
for (const vp of VIEWPORTS) {
  const at = "@" + vp.key;
  console.log("teacher «الحصص» " + at);
  const { ctx, page } = await openClass(vp);
  await page.locator(".eb-tu-panel").scrollIntoViewIfNeeded();
  await shot(page, "teacher-lessons-" + vp.key);
  const lessonText = await page.locator(".eb-tu-lesson").first().innerText();
  check("lessons " + at, lessonText.includes("الحصة الأولى: الضرب والقسمة") && lessonText.includes("تمارين الضرب والأعداد الأولية") && lessonText.includes("تمارين القسمة"), "the lesson and its two tasks are listed");
  const chain = (await page.locator(".eb-tu-timeline").innerText()).replace(/\s+/g, " ");
  check("timeline " + at, /المحاولة 1/.test(chain) && (!returned || /أُرجعت للتعديل/.test(chain)), "«متابعة الطلاب» shows «المحاولة 1»" + (returned ? " and «أُرجعت للتعديل»" : "") + " (" + chain.slice(0, 110) + ")");
  await screen(page, vp, "lessons panel " + at, ".eb-tu-panel");

  // the attempt opens the grading page
  await page.locator(".eb-tu-tl-chain .eb-chip-button").first().click();
  const panel = page.locator(RETURN_PANEL);
  await panel.waitFor({ timeout: 20000 });
  await panel.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, "teacher-return-" + vp.key);
  if (!returned) {
    const boxes = await panel.evaluate(el => [...el.querySelectorAll("input[type=checkbox]")].map(b => ({ checked: b.checked, label: (b.closest("label")?.textContent || "").trim().replace(/\s+/g, " ") })));
    check("return panel " + at, boxes.length === 2 && !boxes[0].checked && boxes[1].checked, "one checkbox per question, the one short of full marks ticked (" + boxes.map(b => (b.checked ? "☑ " : "☐ ") + b.label.slice(0, 24)).join(" | ") + ")");
    check("return panel " + at, /المتبقي: 5 من 5 جولات/.test(await panel.innerText()), "the rounds left read «المتبقي: 5 من 5 جولات»");
  } else {
    const openText = (await panel.innerText()).replace(/\s+/g, " ");
    check("return panel " + at, /الجولة 1/.test(openText) && !(await panel.locator("input[type=checkbox]").count()), "the open request is shown, round 1 («" + openText.slice(0, 80) + "»)");
  }
  await screen(page, vp, "return panel " + at, RETURN_PANEL);

  if (!returned && actOn(vp.key)) {
    // 3. the real return, once
    await panel.getByRole("button", { name: /^إرجاع الأسئلة المحددة للتعديل/ }).click();
    await page.getByRole("dialog", { name: /إرجاع للتعديل؟/ }).getByRole("button", { name: "إرجاع للتعديل" }).click();
    await page.waitForFunction(sel => /الجولة 1/.test(document.querySelector(sel)?.textContent || ""), RETURN_PANEL, { timeout: 15000 }).catch(() => {});
    const openText = (await panel.innerText()).replace(/\s+/g, " ");
    check("return " + at, /الجولة 1/.test(openText) && !(await panel.locator("input[type=checkbox]").count()), "after «إرجاع للتعديل» the section shows the open request, round 1 («" + openText.slice(0, 80) + "»)");
    await shot(page, "teacher-returned-" + vp.key);
    await page.locator(".review-top").getByRole("button", { name: "إغلاق" }).click();
    await page.locator(".review-overlay").waitFor({ state: "detached", timeout: 10000 });
    await page.waitForFunction(() => /أُرجعت للتعديل/.test(document.querySelector(".eb-tu-timeline")?.textContent || ""), null, { timeout: 15000 }).catch(() => {});
    check("return " + at, /أُرجعت للتعديل/.test(await page.locator(".eb-tu-timeline").innerText()), "closing the grading page reloads the timeline: «أُرجعت للتعديل»");
    returned = true;
  }
  await ctx.close();
}
if (!returned) fail("return", "the return never happened");

// ── TU6: «مهمة جديدة لهذه الحصة», once, at 1280 px ────────────────────────────────────────────────────────────────────────────
// The lesson card opens the assignments workspace's wizard on the lesson's class, with a line naming the lesson; the task is created
// there (as a draft: the students' screens below are unchanged) and appears under the lesson when the teacher goes back to the class.
{
  const vp = VIEWPORTS.find(v => actOn(v.key));
  const at = "@" + vp.key + " (TU6)";
  console.log("teacher «مهمة جديدة لهذه الحصة» " + at);
  const { ctx, page } = await openClass(vp);
  await page.locator(".eb-tu-lesson").first().getByRole("button", { name: "مهمة جديدة لهذه الحصة" }).click();
  const wizard = page.getByRole("region", { name: "إنشاء واجب جديد" });
  await wizard.waitFor({ timeout: 20000 });
  const note = (await wizard.getByTestId("composer-lesson-note").innerText().catch(() => "")).trim();
  check("new task " + at, note === "ستُضاف هذه المهمة إلى الحصة «الحصة الأولى: الضرب والقسمة» بعد إنشائها.", "the wizard names the lesson («" + note + "»)");
  await screen(page, vp, "wizard " + at, ".eb-assign-composer");
  await wizard.getByLabel("اختيار الامتحان").selectOption("exams/tu6-fractions.json");
  await wizard.getByText("2 سؤال · 4 علامة").first().waitFor({ timeout: 15000 });
  await wizard.getByRole("button", { name: "التالي" }).click();
  const chosen = await wizard.getByRole("checkbox", { name: /تعليم فردي — سارة/ }).isChecked();
  check("new task " + at, chosen, "the lesson's class is the chosen class");
  await wizard.getByRole("button", { name: /المراجعة/ }).click();
  await wizard.getByRole("button", { name: /^إنشاء الواجب/ }).click();
  const done = page.getByText("✓ أُنشئت المهمة وأُضيفت إلى الحصة «الحصة الأولى: الضرب والقسمة».");
  check("new task " + at, await done.waitFor({ timeout: 15000 }).then(() => true, () => false), "after «إنشاء الواجب»: «✓ أُنشئت المهمة وأُضيفت إلى الحصة …»");
  await shot(page, "teacher-new-task-" + vp.key);
  await page.getByRole("button", { name: "الصفوف والطلاب" }).first().click();
  await page.locator(".eb-tu-lesson").first().waitFor({ timeout: 20000 });
  const lessonNow = (await page.locator(".eb-tu-lesson").first().innerText()).replace(/\s+/g, " ");
  check("new task " + at, /تمارين الكسور/.test(lessonNow) && /مسودة/.test(lessonNow), "back in the class, the lesson lists «تمارين الكسور» (a draft: students do not see it yet)");
  await ctx.close();
}

// ── student ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The revision starts once, at the same screen; the screens after it open straight into the running revision attempt.
const TITLE = "تمارين الضرب والأعداد الأولية";
let revising = false;
async function revisionAttempt(page, vp, at) {
  await page.locator(".iex-revision-q").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  await shot(page, "student-revising-q1-" + vp.key);
  const state = () => page.evaluate(() => {
    const note = document.querySelector(".iex-revision-q");
    const card = document.querySelector(".iex-page") || document;
    const controls = [...card.querySelectorAll("input:not([type=hidden]), select, textarea")].filter(el => el.closest(".iex-revision-q") === null);
    return { cls: note?.className || "", text: (note?.textContent || "").trim().replace(/\s+/g, " "), disabled: controls.map(el => !!(el.disabled || el.getAttribute("aria-disabled") === "true")), what: controls.map(el => el.tagName + "." + String(el.className).split(" ")[0] + (el.type ? "[" + el.type + "]" : "") + (el.disabled ? ":disabled" : "")) };
  });
  const q1 = await state();
  check("revision attempt " + at, /is-locked/.test(q1.cls) && /إجابتك على هذا السؤال مقبولة/.test(q1.text), "question 1 says «إجابتك على هذا السؤال مقبولة»");
  check("revision attempt " + at, q1.disabled.length > 0 && q1.disabled.every(Boolean), "question 1's choices are disabled (" + q1.what.join(" ") + ")");
  await screen(page, vp, "revision attempt q1 " + at, ".iex-revision-q");
  await page.getByRole("button", { name: /^التالي/ }).first().click();
  await page.waitForFunction(() => /is-returned/.test(document.querySelector(".iex-revision-q")?.className || ""), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  await shot(page, "student-revising-q2-" + vp.key);
  const q2 = await state();
  check("revision attempt " + at, /is-returned/.test(q2.cls) && /راجع تعريف العدد الأولي/.test(q2.text), "question 2 shows the teacher's comment («" + q2.text.slice(0, 60) + "»)");
  check("revision attempt " + at, q2.disabled.length > 0 && q2.disabled.every(d => !d), "question 2's choices stay editable (" + q2.disabled.map(d => (d ? "×" : "✓")).join("") + ")");
  await screen(page, vp, "revision attempt q2 " + at, ".iex-revision-q");
}
for (const vp of VIEWPORTS) {
  const at = "@" + vp.key;
  console.log("student «الواجبات» " + at);
  const { ctx, page } = await openTasks(vp);
  await shot(page, "student-tasks-" + vp.key);
  const now = (await page.locator(".eb-sp-lessons-now").innerText().catch(() => "")).replace(/\s+/g, " ");
  const iReturned = now.indexOf(TITLE), iTodo = now.indexOf("تمارين القسمة");
  check("مطلوب الآن " + at, iReturned >= 0 && iTodo > iReturned && now.split("تمارين القسمة").length === 2 && now.split(TITLE).length === 2, "the returned task first, the untouched one after it, each once («" + now.slice(0, 110) + "»)");
  const card = page.locator(".eb-sp-task", { hasText: TITLE }).first();
  const cardText = (await card.innerText()).replace(/\s+/g, " ");
  const action = card.locator(".eb-sp-task-action");
  if (!revising) {
    check("task card " + at, /أُعيدت للتعديل/.test(cardText), "the returned task's card says «أُعيدت للتعديل»");
    check("task card " + at, (await action.innerText()).trim() === "ابدأ التعديل", "its action is «ابدأ التعديل»");
  } else {
    check("مطلوب الآن " + at, /تعدّلها الآن/.test(now), "a running revision reads «تعدّلها الآن»");
  }
  await screen(page, vp, "حصصي " + at, ".eb-sp-lessons");
  await screen(page, vp, "task card " + at, ".eb-sp-task");

  await action.click();
  if (!revising) {
    const banner = page.locator(".iex-revision-banner");
    await banner.waitFor({ timeout: 20000 });
    await page.waitForTimeout(400);
    await shot(page, "student-banner-" + vp.key);
    const bannerText = (await banner.innerText()).replace(/\s+/g, " ");
    check("banner " + at, /أعاد معلمك هذه المهمة للتعديل/.test(bannerText) && /عدّل السؤال 2 فقط/.test(bannerText) && /صحّح السؤال الثاني/.test(bannerText), "the banner names the question and the teacher's note («" + bannerText.slice(0, 110) + "»)");
    await screen(page, vp, "banner " + at, ".iex-revision-banner");
    if (actOn(vp.key)) {
      await page.locator(".iex-result-actions").getByRole("button", { name: "ابدأ التعديل" }).click();
      revising = true;
      await revisionAttempt(page, vp, at);
    }
  } else {
    await revisionAttempt(page, vp, at);
  }
  await ctx.close();
}
if (!revising) fail("revision", "the revision attempt never started");

// ── TU8: deeper journeys, once each at 1280 px (or the last screen of a subset) ────────────────────────────────────────────────
// They run after every screen above, so nothing they change is seen by an earlier check.
const deepVp = VIEWPORTS.find(v => actOn(v.key));
const flushLocal = page => page.waitForTimeout(400);

// D1 — the student submits the running revision (answers question 2 right), through the real exam page.
{
  const at = "@" + deepVp.key + " (TU8 submit)";
  console.log("student submits the revision " + at);
  const { ctx, page } = await openTasks(deepVp);
  await page.locator(".eb-sp-task", { hasText: TITLE }).first().locator(".eb-sp-task-action").click();
  await page.locator(".iex-revision-q").first().waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: /^التالي/ }).first().click();
  await page.waitForFunction(() => /is-returned/.test(document.querySelector(".iex-revision-q")?.className || ""), null, { timeout: 10000 });
  await page.locator(".iex-option", { hasText: /^\s*7\s*$/ }).first().click();
  await page.getByRole("button", { name: /مراجعة الإجابات/ }).first().click();
  await page.locator(".iex-submit").click();
  await page.getByRole("button", { name: "تسليم الآن" }).click();
  const result = page.locator(".iex-result-card");
  await result.waitFor({ timeout: 20000 });
  const resultText = (await result.innerText()).replace(/\s+/g, " ");
  check("revision submitted " + at, /تم تسليم المحاولة 2/.test(resultText) && /5\s*\/\s*5/.test(resultText), "the revision attempt is submitted and graded 5/5 (the accepted question kept its mark) («" + resultText.slice(0, 70) + "»)");
  check("revision submitted " + at, !(await page.locator(".iex-revision-banner").count()), "no revision banner once the round is closed");
  await shot(page, "student-revision-done-" + deepVp.key);
  await ctx.close();
}

// D2 — the teacher's timeline shows the chain, and a SECOND round is returned from the revision attempt.
{
  const at = "@" + deepVp.key + " (TU8 round 2)";
  console.log("teacher returns a second round " + at);
  const { ctx, page } = await openClass(deepVp);
  const chain = (await page.locator(".eb-tu-timeline").innerText()).replace(/\s+/g, " ");
  check("round 2 " + at, /المحاولة 1: 2\/5/.test(chain) && /تعديل الجولة 1: 5\/5/.test(chain), "the timeline chains «المحاولة 1: 2/5 ← تعديل الجولة 1: 5/5» («" + chain.slice(0, 140) + "»)");
  const chips = page.locator(".eb-tu-tl-chain .eb-chip-button", { hasText: "تعديل الجولة 1" });
  await chips.first().click();
  const panel = page.locator(RETURN_PANEL);
  await panel.waitFor({ timeout: 20000 });
  const panelText = (await panel.innerText()).replace(/\s+/g, " ");
  check("round 2 " + at, /المتبقي: 4 من 5 جولات/.test(panelText) && (await panel.locator("input[type=checkbox]").count()) === 2, "the revision attempt can be returned again, 4 rounds left («" + panelText.slice(0, 90) + "»)");
  const boxes = panel.locator("input[type=checkbox]");
  if (!(await boxes.nth(0).isChecked())) await boxes.nth(0).check();       // the full-mark questions are not pre-ticked: choose question 1
  if (await boxes.nth(1).isChecked()) await boxes.nth(1).uncheck();
  await panel.getByRole("button", { name: /^إرجاع الأسئلة المحددة للتعديل/ }).click();
  await page.getByRole("dialog", { name: /إرجاع للتعديل؟/ }).getByRole("button", { name: "إرجاع للتعديل" }).click();
  await page.waitForFunction(sel => /الجولة 2/.test(document.querySelector(sel)?.textContent || ""), RETURN_PANEL, { timeout: 15000 }).catch(() => {});
  check("round 2 " + at, /أُرجعت للتعديل · الجولة 2 من 5/.test(await panel.innerText()), "the open request reads «أُرجعت للتعديل · الجولة 2 من 5»");
  await shot(page, "teacher-round2-" + deepVp.key);
  await page.locator(".review-top").getByRole("button", { name: "إغلاق" }).click();
  await page.locator(".review-overlay").waitFor({ state: "detached", timeout: 10000 });
  await page.waitForFunction(() => /الجولة 2/.test(document.querySelector(".eb-tu-timeline")?.textContent || ""), null, { timeout: 15000 }).catch(() => {});
  check("round 2 " + at, /أُرجعت للتعديل \(الجولة 2\)/.test(await page.locator(".eb-tu-timeline").innerText()), "the timeline says «أُرجعت للتعديل (الجولة 2)»");
  await ctx.close();
}

// D3 — the student sees round 2: the card, «مطلوب الآن» and the banner name it, and question 1 is the one to revise.
{
  const at = "@" + deepVp.key + " (TU8 round 2)";
  console.log("student sees round 2 " + at);
  const { ctx, page } = await openTasks(deepVp);
  const now = (await page.locator(".eb-sp-lessons-now").innerText()).replace(/\s+/g, " ");
  check("round 2 " + at, /الجولة 2/.test(now), "«مطلوب الآن» names round 2 («" + now.slice(0, 90) + "»)");
  const card = page.locator(".eb-sp-task", { hasText: TITLE }).first();
  check("round 2 " + at, /أُعيدت للتعديل/.test(await card.innerText()) && (await card.locator(".eb-sp-task-action").innerText()).trim() === "ابدأ التعديل", "the card is returned again with «ابدأ التعديل»");
  await card.locator(".eb-sp-task-action").click();
  const banner = page.locator(".iex-revision-banner");
  await banner.waitFor({ timeout: 20000 });
  const text = (await banner.innerText()).replace(/\s+/g, " ");
  check("round 2 " + at, /\(الجولة 2\)/.test(text) && /عدّل السؤال 1 فقط/.test(text), "the banner reads round 2 and question 1 («" + text.slice(0, 90) + "»)");
  await screen(page, deepVp, "round 2 banner " + at, ".iex-revision-banner");
  await ctx.close();
}

// D4 — the teacher finishes the lesson with a summary and a note for the student; the student reads both in «حصصي».
{
  const at = "@" + deepVp.key + " (TU8 finish)";
  console.log("teacher finishes the lesson " + at);
  const { ctx, page } = await openClass(deepVp);
  await page.locator(".eb-tu-lesson").first().getByRole("button", { name: "إنهاء الحصة" }).click();
  const dialog = page.getByRole("dialog", { name: /إنهاء الحصة/ });
  await dialog.waitFor({ timeout: 10000 });
  await dialog.getByLabel("ملخص الحصة للطلاب").fill("راجعنا جدول الضرب والأعداد الأولية.");
  await dialog.getByLabel("سارة الخطيب").fill("أحسنتِ في السؤال الثاني.");
  await screen(page, deepVp, "finish dialog " + at, ".eb-lesson-form");
  await dialog.getByRole("button", { name: "حفظ وإنهاء الحصة" }).click();
  await dialog.waitFor({ state: "detached", timeout: 15000 });
  const lessonNow = (await page.locator(".eb-tu-lesson").first().innerText()).replace(/\s+/g, " ");
  check("finish " + at, /تمّت/.test(lessonNow) && /راجعنا جدول الضرب/.test(lessonNow), "the lesson reads «تمّت» with its summary («" + lessonNow.slice(0, 80) + "»)");
  await ctx.close();
  const st = await openTasks(deepVp);
  const lessonCard = st.page.locator(".eb-sp-lesson").first();
  const sText = (await lessonCard.innerText()).replace(/\s+/g, " ");
  check("finish " + at, /تمّت/.test(sText) && /راجعنا جدول الضرب والأعداد الأولية/.test(sText) && /أحسنتِ في السؤال الثاني/.test(sText), "the student reads «تمّت», the summary and her own note in «حصصي»");
  check("finish " + at, !/ملاحظة المعلم الخاصة/.test(await st.page.locator(".eb-sp-lessons").innerText()), "never the teacher's private note");
  await screen(st.page, deepVp, "finished lesson " + at, ".eb-sp-lessons");
  await shot(st.page, "student-finished-lesson-" + deepVp.key);
  await st.ctx.close();
}

// D5 — a composite question: the teacher returns it; the student's revision shows the comment on its part and keeps the other question.
{
  const at = "@" + deepVp.key + " (TU8 composite)";
  console.log("composite question " + at);
  const A3 = "tu8-composite", TITLE3 = "مهمة مركّبة: الكسور";
  const COMPOSITE_EXAM = { schemaVersion: 1, examId: "tu8", title: TITLE3, metadata: {}, sections: [{ id: "s1", title: "القسم الأول", gradingPolicy: "all", questions: [
    { examQuestionId: "c1", presentationType: "composite", questionTypeVersion: 1, marks: 4, text: "أجب عن البندين.", composite: { v: 1, contexts: [], groups: [{ id: "g", gradingPolicy: "all", requiredAnswers: null, maxMarks: null, parts: [
      { id: "pA", label: "أ", type: "multipleChoice", questionTypeVersion: 1, text: "أيّهما أكبر: 1/2 أم 1/4؟", marks: 2, options: [{ text: "1/2" }, { text: "1/4" }], answer: { correctOptionIndex: 0 } },
      { id: "pB", label: "ب", type: "multipleChoice", questionTypeVersion: 1, text: "كم يساوي 1/2 + 1/4؟", marks: 2, options: [{ text: "3/4" }, { text: "2/6" }], answer: { correctOptionIndex: 0 } }] }] } },
    { examQuestionId: "c2", presentationType: "multipleChoice", marks: 1, text: "هل 2/4 = 1/2؟", options: [{ text: "نعم" }, { text: "لا" }], answer: { correctOptionIndex: 0 } }
  ] }] };
  api.mem.setJson("platform/assignments/" + A3 + ".json", { ...assignment(A3, TITLE3), examSnapshot: COMPOSITE_EXAM, questionCount: 2, totalMarks: 5 });
  must("link " + A3, await teacher("POST", "/api/tutoring-lessons", { action: "linkAssignment", classId, lessonId: lesson.lessonId, assignmentId: A3 }));
  const st3 = must("start " + A3, await student("POST", "/api/student-submission/" + A3, { action: "startAttempt" })).state;
  must("submit " + A3, await student("POST", "/api/student-submission/" + A3, { action: "submit", answers: { c1: { kind: "composite", parts: { pA: { kind: "choice", index: 0 }, pB: { kind: "choice", index: 1 } }, contexts: {} }, c2: { kind: "choice", index: 0 } }, expectedAttemptNumber: st3.activeAttempt.attemptNumber, expectedStartedAt: st3.activeAttempt.startedAt }));
  must("review " + A3, await teacher("POST", "/api/assignment-review", { action: "saveReview", assignmentId: A3, studentId, attemptNumber: 1, expectedReviewRevision: 0, overrides: { "c1::part::pB": { comment: "اجمع بعد توحيد المقامات" } }, teacherFeedback: "" }));

  const { ctx, page } = await openClass(deepVp);
  await page.locator(".eb-tu-tl-task", { hasText: TITLE3 }).locator(".eb-chip-button").first().click();
  const panel = page.locator(RETURN_PANEL);
  await panel.waitFor({ timeout: 20000 });
  const boxes = await panel.evaluate(el => [...el.querySelectorAll("input[type=checkbox]")].map(b => ({ checked: b.checked, label: (b.closest("label")?.textContent || "").trim().replace(/\s+/g, " ") })));
  check("composite " + at, boxes.length === 2 && boxes[0].checked && !boxes[1].checked, "the composite question (short of full marks) is ticked, the full-mark one is not (" + boxes.map(b => (b.checked ? "☑ " : "☐ ") + b.label.slice(0, 22)).join(" | ") + ")");
  await panel.getByRole("button", { name: /^إرجاع الأسئلة المحددة للتعديل/ }).click();
  await page.getByRole("dialog", { name: /إرجاع للتعديل؟/ }).getByRole("button", { name: "إرجاع للتعديل" }).click();
  await page.waitForFunction(sel => /الجولة 1/.test(document.querySelector(sel)?.textContent || ""), RETURN_PANEL, { timeout: 15000 }).catch(() => {});
  check("composite " + at, /الجولة 1/.test(await panel.innerText()), "the composite question is returned (round 1)");
  await ctx.close();

  const s = await openTasks(deepVp);
  await s.page.locator(".eb-sp-task", { hasText: TITLE3 }).first().locator(".eb-sp-task-action").click();
  await s.page.locator(".iex-revision-banner").waitFor({ timeout: 20000 });
  check("composite " + at, /عدّل السؤال 1 فقط/.test(await s.page.locator(".iex-revision-banner").innerText()), "the banner names question 1");
  await s.page.locator(".iex-result-actions").getByRole("button", { name: "ابدأ التعديل" }).click();
  await s.page.locator(".iex-revision-q").first().waitFor({ timeout: 20000 });
  await flushLocal(s.page);
  const note = (await s.page.locator(".iex-revision-q").first().innerText()).replace(/\s+/g, " ");
  const cls = await s.page.locator(".iex-revision-q").first().getAttribute("class");
  check("composite " + at, /is-returned/.test(cls || "") && /اجمع بعد توحيد المقامات/.test(note), "the returned composite question shows the teacher's comment on its part («" + note.slice(0, 70) + "»)");
  await screen(s.page, deepVp, "composite revision " + at, ".iex-revision-q");
  await shot(s.page, "student-composite-revision-" + deepVp.key);
  await s.page.getByRole("button", { name: /^التالي/ }).first().click();
  await s.page.waitForFunction(() => /is-locked/.test(document.querySelector(".iex-revision-q")?.className || ""), null, { timeout: 10000 }).catch(() => {});
  const locked = await s.page.evaluate(() => ({ cls: document.querySelector(".iex-revision-q")?.className || "", disabled: [...(document.querySelector(".iex-page") || document).querySelectorAll("input:not([type=hidden])")].filter(el => !el.closest(".iex-revision-q")).map(el => el.disabled) }));
  check("composite " + at, /is-locked/.test(locked.cls) && locked.disabled.length > 0 && locked.disabled.every(Boolean), "the other question is accepted and its choices are disabled");
  await s.ctx.close();
}

// D6 — TU9: a task with a parametric question is returned; the teacher reads the line; the student revises on the SAME numbers.
{
  const at = "@" + deepVp.key + " (TU9 parametric)";
  console.log("parametric question " + at);
  const A4 = "tu9-parametric", TITLE4 = "مهمة بأرقام متغيّرة";
  const PARAM_Q = { examQuestionId: "p1", presentationType: "parametricNumeric", questionTypeVersion: 1, text: "احسب ناتج ضرب {{a}} في {{b}}.", marks: 4, parametric: { v: 1, generatorVersion: 1, variables: [{ id: "a", kind: "int", min: 2, max: 97, step: 1 }, { id: "b", kind: "int", min: 100, max: 997, step: 1 }], constraints: ["a < b"], response: { unit: "none" } }, answer: { expression: "a * b", mode: "tolerance", tolerance: 0 } };
  const MC_Q = { examQuestionId: "m1", presentationType: "multipleChoice", marks: 1, text: "هل 2/4 = 1/2؟", options: [{ text: "نعم" }, { text: "لا" }], answer: { correctOptionIndex: 0 } };
  api.mem.setJson("platform/assignments/" + A4 + ".json", { ...assignment(A4, TITLE4), examSnapshot: { schemaVersion: 1, examId: "tu9", title: TITLE4, metadata: {}, sections: [{ id: "s1", title: "القسم الأول", gradingPolicy: "all", questions: [PARAM_Q, MC_Q] }] }, questionCount: 2, totalMarks: 5 });
  must("link " + A4, await teacher("POST", "/api/tutoring-lessons", { action: "linkAssignment", classId, lessonId: lesson.lessonId, assignmentId: A4 }));
  const st4 = must("start " + A4, await student("POST", "/api/student-submission/" + A4, { action: "startAttempt" })).state;
  const shown1 = must("open " + A4, await student("GET", "/api/student-assignment/" + A4)).assignment.exam.sections[0].questions[0].parametric.values;
  must("submit " + A4, await student("POST", "/api/student-submission/" + A4, { action: "submit", answers: { p1: { kind: "numeric", value: String(shown1.a * shown1.b) }, m1: { kind: "choice", index: 1 } }, expectedAttemptNumber: st4.activeAttempt.attemptNumber, expectedStartedAt: st4.activeAttempt.startedAt }));

  const { ctx, page } = await openClass(deepVp);
  await page.locator(".eb-tu-tl-task", { hasText: TITLE4 }).locator(".eb-chip-button").first().click();
  const panel = page.locator(RETURN_PANEL);
  await panel.waitFor({ timeout: 20000 });
  const line = (await panel.getByTestId("rv-revision-param").innerText().catch(() => "")).trim();
  check("parametric " + at, /سيعدّل الطالب على الأرقام نفسها/.test(line), "the teacher reads that the student revises on the same numbers («" + line.slice(0, 60) + "»)");
  await screen(page, deepVp, "parametric return panel " + at, RETURN_PANEL);
  await panel.getByRole("button", { name: /^إرجاع الأسئلة المحددة للتعديل/ }).click();
  await page.getByRole("dialog", { name: /إرجاع للتعديل؟/ }).getByRole("button", { name: "إرجاع للتعديل" }).click();
  await page.waitForFunction(sel => /الجولة 1/.test(document.querySelector(sel)?.textContent || ""), RETURN_PANEL, { timeout: 15000 }).catch(() => {});
  check("parametric " + at, /أُرجعت للتعديل · الجولة 1 من 5/.test(await panel.innerText()), "the task with a parametric question is returned (it was refused before TU9)");
  await ctx.close();

  const s = await openTasks(deepVp);
  await s.page.locator(".eb-sp-task", { hasText: TITLE4 }).first().locator(".eb-sp-task-action").click();
  await s.page.locator(".iex-result-actions").getByRole("button", { name: "ابدأ التعديل" }).click();
  await s.page.locator(".iex-revision-q").first().waitFor({ timeout: 20000 });
  await flushLocal(s.page);
  const stem = (await s.page.locator(".iex-page").first().innerText()).replace(/\s+/g, " ");
  const want = "احسب ناتج ضرب " + shown1.a + " في " + shown1.b;
  check("parametric " + at, stem.includes(want) && /إجابتك على هذا السؤال مقبولة/.test(stem), "the accepted parametric question shows the ORIGINAL numbers («" + want + "») and is accepted");
  await shot(s.page, "student-parametric-revision-" + deepVp.key);
  await s.ctx.close();
}

// D7 — TU10: «تتكرر أسبوعيًا», a weekly series of three lessons created from the dialog.
{
  const at = "@" + deepVp.key + " (TU10 series)";
  console.log("weekly series " + at);
  const TITLE7 = "حصة أسبوعية: الكسور";
  const { ctx, page } = await openClass(deepVp);
  await page.locator(".eb-tu-panel").getByRole("button", { name: "حصة جديدة" }).click();
  const dialog = page.getByRole("dialog", { name: "حصة جديدة" });
  await dialog.waitFor({ timeout: 15000 });
  await dialog.getByLabel("عنوان الحصة").fill(TITLE7);
  // The series starts two days from now at 17:00 local time, so its lessons 2 and 3 are always in the future when TU11 runs: the
  // panel offers «نقل هذه الحصة وما بعدها» only for a lesson still to come. (A fixed date stopped working once it had passed.)
  const first = new Date(Date.now() + 2 * 864e5); first.setHours(17, 0, 0, 0);
  const lastMonth = new Date(first.getTime() + 14 * 864e5).toLocaleString("ar", { month: "long" });
  const pad2 = n => String(n).padStart(2, "0");
  await dialog.getByLabel("الموعد").fill(first.getFullYear() + "-" + pad2(first.getMonth() + 1) + "-" + pad2(first.getDate()) + "T17:00");
  await dialog.getByLabel("تتكرر أسبوعيًا").check();
  await dialog.getByLabel("عدد الحصص").fill("3");
  const hint = (await dialog.getByTestId("lesson-repeat-hint").innerText()).trim();
  check("series " + at, hint.startsWith("تُنشأ 3 حصص، كل أسبوع في اليوم والساعة نفسيهما، آخرها ") && hint.includes(" " + lastMonth + " "), "the dialog says how many lessons and the last one, in " + lastMonth + " («" + hint.slice(0, 90) + "»)");
  await shot(page, "teacher-series-dialog-" + deepVp.key);
  await screen(page, deepVp, "series dialog " + at, ".eb-dialog");
  await dialog.getByRole("button", { name: "إنشاء 3 حصص" }).click();
  const done = page.getByText("✓ أُنشئت 3 حصص، واحدة كل أسبوع.");
  check("series " + at, await done.waitFor({ timeout: 15000 }).then(() => true, () => false), "after «إنشاء 3 حصص»: «✓ أُنشئت 3 حصص، واحدة كل أسبوع.»");
  const cards = page.locator(".eb-tu-lesson", { hasText: TITLE7 });
  const marks = (await cards.locator(".eb-tu-when").allInnerTexts()).map(t => (t.match(/الحصة (\d+) من 3/) || [])[1]).sort();
  check("series " + at, marks.join(",") === "1,2,3", "the panel lists the three lessons, «الحصة 1/2/3 من 3» (" + marks.join(",") + ")");
  await shot(page, "teacher-series-" + deepVp.key);
  await ctx.close();
  const stored = must("list", await teacher("GET", "/api/tutoring-lessons?classId=" + classId)).lessons.filter(l => l.title === TITLE7).map(l => Date.parse(l.scheduledAt)).sort((a, b) => a - b);
  const weekly = stored.length === 3 && stored.every((t, i) => !i || t - stored[i - 1] === 7 * 864e5);
  check("series " + at, weekly, "the server stores three lessons, a week apart");
  const s = await openTasks(deepVp);
  const seen = await s.page.locator(".eb-sp-lesson", { hasText: TITLE7 }).count();
  check("series " + at, seen === 3, "the student sees the three lessons in «حصصي» (" + seen + ")");
  await s.ctx.close();
}

// D8 — TU11: the series actions on the TU10 series, and the student's notices.
{
  const at = "@" + deepVp.key + " (TU11 series actions)";
  console.log("series actions " + at);
  const TITLE7 = "حصة أسبوعية: الكسور";
  const before = must("list", await teacher("GET", "/api/tutoring-lessons?classId=" + classId)).lessons.filter(l => l.title === TITLE7).sort((a, b) => a.series.index - b.series.index);
  const { ctx, page } = await openClass(deepVp);
  const cardOf = n => page.locator(".eb-tu-lesson", { hasText: TITLE7 }).filter({ hasText: "الحصة " + n + " من 3" });
  await cardOf(2).getByRole("button", { name: "نقل هذه الحصة وما بعدها" }).click();
  const dialog = page.getByRole("dialog", { name: "نقل هذه الحصة وما بعدها" });
  await dialog.waitFor({ timeout: 15000 });
  const next = new Date(Date.parse(before[1].scheduledAt) + 864e5), pad = n => String(n).padStart(2, "0");
  await dialog.getByLabel("الموعد الجديد لهذه الحصة").fill(next.getFullYear() + "-" + pad(next.getMonth() + 1) + "-" + pad(next.getDate()) + "T" + pad(next.getHours()) + ":" + pad(next.getMinutes()));
  const hint = (await dialog.getByTestId("series-shift-hint").innerText()).trim();
  check("series actions " + at, /^تنتقل هذه الحصة والحصة التي بعدها بالمقدار نفسه\./.test(hint), "the move dialog says what moves («" + hint.slice(0, 60) + "»)");
  await screen(page, deepVp, "series move dialog " + at, ".eb-dialog");
  await dialog.getByRole("button", { name: "نقل الحصتين" }).click();
  check("series actions " + at, await page.getByText("✓ نُقلت حصتان إلى مواعيدها الجديدة.").waitFor({ timeout: 15000 }).then(() => true, () => false), "«✓ نُقلت حصتان إلى مواعيدها الجديدة.»");
  await cardOf(3).getByRole("button", { name: "إلغاء الحصة" }).waitFor({ timeout: 15000 });
  await ctx.close();
  const moved = must("list", await teacher("GET", "/api/tutoring-lessons?classId=" + classId)).lessons.filter(l => l.title === TITLE7).sort((a, b) => a.series.index - b.series.index);
  check("series actions " + at, moved[0].scheduledAt === before[0].scheduledAt && [1, 2].every(i => Date.parse(moved[i].scheduledAt) - Date.parse(before[i].scheduledAt) === 864e5), "lessons 2 and 3 moved by one day; lesson 1 did not");

  const t2 = await openClass(deepVp);
  const c3 = t2.page.locator(".eb-tu-lesson", { hasText: TITLE7 }).filter({ hasText: "الحصة 3 من 3" });
  check("series actions " + at, !(await c3.getByRole("button", { name: "إلغاء هذه الحصة وما بعدها" }).count()), "the last lesson offers no «… وما بعدها» cancel (nothing after it)");
  await t2.page.locator(".eb-tu-lesson", { hasText: TITLE7 }).filter({ hasText: "الحصة 2 من 3" }).getByRole("button", { name: "إلغاء هذه الحصة وما بعدها" }).click();
  const confirmBox = t2.page.getByRole("dialog", { name: "إلغاء هذه الحصة وما بعدها؟" });
  const says = (await confirmBox.innerText()).replace(/\s+/g, " ");
  check("series actions " + at, /تُلغى حصتان من هذه السلسلة/.test(says), "the confirmation says how many («تُلغى حصتان …»)");
  await confirmBox.getByRole("button", { name: "إلغاء الحصص" }).click();
  check("series actions " + at, await t2.page.getByText("✓ أُلغيت حصتان.").waitFor({ timeout: 15000 }).then(() => true, () => false), "«✓ أُلغيت حصتان.»");
  await t2.ctx.close();
  const after = must("list", await teacher("GET", "/api/tutoring-lessons?classId=" + classId)).lessons.filter(l => l.title === TITLE7).sort((a, b) => a.series.index - b.series.index);
  check("series actions " + at, after.map(l => l.status).join(",") === "planned,cancelled,cancelled", "the statuses read planned, cancelled, cancelled (" + after.map(l => l.status).join(",") + ")");
  const bell = must("bell", await student("GET", "/api/student-notifications")).items.filter(i => i.type === "lesson_changed");
  check("series actions " + at, bell.length === 1 && bell[0].change === "cancelled" && bell[0].count === 1, "the student's bell shows what is true now: «أُلغيت حصص» (the earlier move notice is hidden: those lessons are cancelled) (" + JSON.stringify(bell.map(i => [i.change, i.count])) + ")");
}

// D9 — TU12: «تقرير التقدّم», for the teacher, on the desktop and the phone; the print view shows the report alone.
for (const vp of [deepVp, VIEWPORTS.find(v => v.key === "390")].filter(Boolean)) {
  const at = "@" + vp.key + " (TU12 report)";
  console.log("progress report " + at);
  const { ctx, page } = await openClass(vp);
  await page.locator(".eb-tu-timeline").getByRole("button", { name: "تقرير التقدّم" }).click();
  const dialog = page.getByRole("dialog", { name: /^تقرير التقدّم: / });
  await dialog.waitFor({ timeout: 15000 });
  const summary = (await dialog.getByTestId("pr-summary").innerText()).replace(/\s+/g, " ");
  check("report " + at, /الحصص/.test(summary) && /المهام \d+ · سلّم منها \d+/.test(summary) && /جولات التعديل \d+/.test(summary), "the summary counts lessons, tasks and revision rounds («" + summary.slice(0, 90) + "»)");
  check("report " + at, await dialog.locator(".eb-pr-table").count() > 0, "the lessons' tasks are listed in tables");
  await shot(page, "teacher-report-" + vp.key);
  await screen(page, vp, "report dialog " + at, ".eb-dialog");
  if (vp === deepVp) {
    await page.evaluate(() => document.documentElement.classList.add("eb-printing-report"));
    await page.emulateMedia({ media: "print" });
    const shown = await page.evaluate(() => {
      const visible = el => !!el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().height > 0;
      const others = [...document.body.children].filter(el => !el.classList.contains("eb-dialog-root"));
      return { report: visible(document.querySelector(".eb-pr")), others: others.filter(visible).length, controls: visible(document.querySelector(".eb-pr-controls")), foot: visible(document.querySelector(".eb-dialog-foot")) };
    });
    check("report print " + at, shown.report && !shown.others && !shown.controls && !shown.foot, "in the print view only the report shows (" + JSON.stringify(shown) + ")");
    await shot(page, "teacher-report-print-" + vp.key);
    await page.emulateMedia({ media: "screen" });
  }
  await ctx.close();
}

await browser.close();
server.close();
fs.writeFileSync(path.join(out, "record.json"), JSON.stringify(record, null, 2));
console.log("\n" + (record.failures.length ? "TU5 GATE FAILED: " + record.failures.length + " check(s)" : "TU5 gate passed") + " — record: " + path.join(out, "record.json"));
process.exit(record.failures.length ? 1 : 0);

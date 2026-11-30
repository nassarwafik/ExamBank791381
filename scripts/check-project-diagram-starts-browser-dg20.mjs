#!/usr/bin/env node
// Phase DG20 (docs/enterprise-diagram-editor-design.md §33) — «نماذج المخططات» from the teacher to the student, in a REAL Chromium on
// the production build next to the REAL API in process (browser-harness/learning-l8-api.cjs: every handler on the in-memory storage of
// the API tests, real signed sessions). Certification only; nothing is deployed. Project 899373, whose form asks «أرفق صورة مخطط ERD
// وصورة مخطط DFD من كتابك»; one class, the form opened (image answers on).
//
//   1. the teacher (1280): the project's «نماذج المخططات» lists the image questions; two templates are chosen for that question
//      (a second choice appears after the first), each drawn small beside its choice; «حفظ» stores them in that order; axe-core;
//   2. a student at 390 (touch) and another at 1280: the form shows one button per template; «ارسم: تدفّق البيانات (DFD)» saves the
//      form and opens the diagram editor on the DFD sheet with the teacher's template; «أرفق بالاستمارة» lists that question first
//      («السؤال الذي جئت منه») and attaches the real picture to it (stored by the server's image pipeline); the page never scrolls
//      sideways; axe-core on the form.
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
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-dg20"), label);
const require = createRequire(import.meta.url);
let chromium, axeSource;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { console.error("playwright-core unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); }
try { axeSource = fs.readFileSync(createRequire(path.join(process.env.AXE_CORE_DIR || root, "package.json")).resolve("axe-core/axe.min.js"), "utf8"); }
catch { console.error("axe-core unavailable (set AXE_CORE_DIR)"); process.exit(2); }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// ── the real API, in process ────────────────────────────────────────────────────────────────────────────────────────────────
const CODE = "899373";
const { getStorageNamespace, getExamFormTemplate } = require(path.join(root, "api/src/lib/project-tracker/registry.js"));
const NS = getStorageNamespace(CODE);
const SECTIONS = getExamFormTemplate(CODE).sections;
const TWO = SECTIONS.flatMap(s => s.questions).find(q => q.kind === "image" && /ERD/.test(q.prompt) && /DFD/.test(q.prompt));
const SECTION = SECTIONS.find(s => s.questions.includes(TWO));
const NOW = "2026-11-29T00:00:00.000Z";
const STUDENT_VIEWPORTS = [{ width: 390, height: 844, touch: true }, { width: 1280, height: 900, touch: false }];
const students = STUDENT_VIEWPORTS.map((vp, i) => ({ userId: "dg20s" + (i + 1), role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب " + (i + 1), code: "D2" + (i + 1) }));
const seed = { "platform/classes/c1.json": { classId: "c1", name: "الثاني عشر 3", grade: "12", schoolYear: "2026", status: "active", active: true, studentIds: students.map(s => s.userId), programCodes: [CODE], createdAt: NOW, updatedAt: NOW } };
for (const s of students) seed["platform/users/" + s.userId + ".json"] = s;
const { setSink } = require(path.join(root, "api/src/lib/observability.js"));
setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed });
const teacherToken = api.teacherToken();
const teacherCall = async (body) => api.handle("POST", "/api/project-tracker", { authorization: "Bearer " + teacherToken, "x-builder-token": teacherToken, "content-type": "application/json" }, JSON.stringify({ projectCode: CODE, classId: "c1", ...body }));

const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) {
    const chunks = []; req.on("data", c => { chunks.push(c); });
    req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, Buffer.concat(chunks).toString("utf8")); res.writeHead(r.status, r.headers); res.end(r.body); });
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

const record = { label, dist, question: TWO && TWO.questionId, screens: [], failures: [] };
const fail = (where, what) => { record.failures.push(where + ": " + what); console.log("  ✗ " + where + ": " + what); };
const pass = (where, what) => console.log("  ✓ " + where + ": " + what);
const check = (where, ok, what) => (ok ? pass(where, what) : fail(where, what));
async function axe(page, where) {
  await page.evaluate(axeSource + "\n;0");   // evaluated, not an inline <script>: the production CSP stays in force
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(" ")) }));
  });
  const blocking = result.filter(v => v.impact === "serious" || v.impact === "critical");
  check(where, blocking.length === 0, blocking.length ? "axe: " + blocking.map(v => v.id + " ×" + v.nodes + " (" + v.targets.join(", ") + ")").join("; ") : "axe: no serious / critical violation" + (result.length ? " (" + result.map(v => v.id + ":" + v.impact).join(", ") + ")" : ""));
  return result;
}
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

if (!TWO) { fail("setup", "no image question asking for an ERD and a DFD in " + CODE); }
else {
  // the form opened for the class, image answers on (the teacher's own action, through the real route)
  const opened = await teacherCall({ action: "examForm.open", imageAnswers: true });
  check("setup", opened.status === 200, "the form is opened for the class (" + opened.status + ")");

  // ── 1. the teacher ────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    const at = "teacher @1280";
    console.log("«نماذج المخططات» " + at);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block", locale: "ar" });
    await ctx.addInitScript(t => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم"); }, teacherToken);
    const page = await ctx.newPage();
    page.on("pageerror", e => fail("page error " + at, e.message));
    await page.goto(origin + "/");
    const nav = page.getByRole("button", { name: "المشاريع", exact: true }).first();
    await page.getByRole("button", { name: /القائمة/ }).first().waitFor({ timeout: 15000 }).catch(() => {});
    if (!(await nav.isVisible().catch(() => false))) await page.getByRole("button", { name: /القائمة/ }).first().click().catch(() => {});
    await nav.click({ timeout: 15000 });
    const open = page.getByRole("button", { name: "فتح المشروع" });
    await open.first().waitFor({ timeout: 20000 });
    for (let i = 0, n = await open.count(); i < n; i++) {
      const card = open.nth(i).locator("xpath=ancestor::*[self::article or self::li][1]");
      if ((await card.textContent()).includes(CODE)) { await open.nth(i).click(); break; }
      if (i === n - 1) await open.first().click();
    }
    const toggle = page.getByTestId("exam-form-diagram-starts-toggle");
    await toggle.waitFor({ timeout: 20000 });
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    const panel = page.getByTestId("exam-form-diagram-starts");
    const first = panel.getByTestId("diagram-start-" + TWO.questionId);
    await first.waitFor({ timeout: 15000 });
    check(at, (await panel.getByTestId("diagram-start-" + TWO.questionId + "-2").count()) === 0, "no second choice before the first");
    await first.selectOption("school.erd");
    const second = panel.getByTestId("diagram-start-" + TWO.questionId + "-2");
    await second.waitFor({ timeout: 5000 });
    const offered = await second.locator("option").evaluateAll(os => os.map(o => o.value));
    check(at, !offered.includes("school.erd"), "the chosen template is not offered again in the second choice");
    await second.selectOption("school.dfd");
    for (const id of ["school.erd", "school.dfd"]) {
      const preview = panel.getByTestId("diagram-start-preview-" + id);
      await preview.waitFor({ timeout: 15000 }).catch(() => {});
      const nodes = await preview.locator("[data-node]").count();
      const box = await preview.boundingBox();
      check(at, nodes > 3 && box && box.width > 60 && box.height > 40, id + " is drawn small beside its choice (" + nodes + " components, " + (box ? Math.round(box.width) + "×" + Math.round(box.height) : "no box") + ")");
    }
    await second.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(out, "teacher-starts-1280.png"), fullPage: false });
    record.screens.push({ at, violations: await axe(page, at) });
    await panel.getByTestId("diagram-starts-save").click();
    await panel.getByText("حُفظت نماذج المخططات").waitFor({ timeout: 10000 });
    const stored = api.mem.getJson(NS.examFormClassName("c1")).diagramStarts;
    check(at, JSON.stringify(stored) === JSON.stringify({ [TWO.questionId]: ["school.erd", "school.dfd"] }), "stored in the teacher's order: " + JSON.stringify(stored));
    check(at, (await overflow(page)) <= 1, "no horizontal scroll");
    await ctx.close();
  }

  // ── 2. the students ───────────────────────────────────────────────────────────────────────────────────────────────────────
  for (const [i, vp] of STUDENT_VIEWPORTS.entries()) {
    const student = students[i], at = "student @" + vp.width;
    console.log("«ارسم في محرّر المخططات» " + at);
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.touch, isMobile: vp.touch, serviceWorkers: "block", locale: "ar" });
    await ctx.addInitScript(([t, n]) => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "student"); sessionStorage.setItem("examBankSessionDisplayName", n); }, [api.studentToken(student), student.displayName]);
    const page = await ctx.newPage();
    page.on("pageerror", e => fail("page error " + at, e.message));
    await page.goto(origin + "/#/s/projects");
    const card = page.getByTestId("exam-form-card");
    await card.waitFor({ timeout: 20000 });
    await card.scrollIntoViewIfNeeded();
    await card.getByRole("button").first().click();
    const sections = page.getByRole("navigation", { name: "أقسام الاستمارة" });
    await sections.waitFor({ timeout: 15000 });
    await sections.getByRole("button", { name: new RegExp(SECTION.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
    const question = page.locator('[data-question="' + TWO.questionId + '"]');
    await question.waitFor({ timeout: 10000 });
    const draw = question.getByTestId("exam-form-draw-diagram");
    await draw.scrollIntoViewIfNeeded();
    const labels = (await draw.locator("button").allTextContents()).map(s => s.trim());
    check(at, JSON.stringify(labels) === JSON.stringify(["ارسم: الكيانات والعلاقات (ERD)", "ارسم: تدفّق البيانات (DFD)"]), "one button per template: " + labels.join(" | "));
    if (vp.touch) {
      const h = await draw.locator("button").evaluateAll(bs => bs.map(b => b.getBoundingClientRect().height));
      check(at, h.every(x => x >= 44), "touch targets ≥ 44 px (" + h.map(Math.round).join(", ") + ")");
    }
    check(at, (await overflow(page)) <= 1, "the form never scrolls sideways");
    await page.screenshot({ path: path.join(out, "student-form-" + vp.width + ".png"), fullPage: false });
    record.screens.push({ at, violations: await axe(page, at + " form") });
    await question.getByTestId("exam-form-draw-" + TWO.questionId + "-school.dfd").click();
    const editor = page.getByTestId("diagram-editor");
    await editor.waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="diagram-kind"]')?.value === "dfd", null, { timeout: 10000 }).catch(() => {});
    const kind = await editor.getByTestId("diagram-kind").inputValue();
    const nodes = await editor.getByTestId("diagram-canvas").locator("[data-node]").count();
    check(at, kind === "dfd" && nodes > 3, "the editor opens on the DFD sheet with the teacher's template (" + kind + ", " + nodes + " components)");
    check(at, (await editor.textContent()).includes("الذي اختاره معلمك"), "it says whose template it is");
    await page.screenshot({ path: path.join(out, "student-editor-" + vp.width + ".png"), fullPage: false });
    await editor.getByTestId("diagram-attach").click();
    const list = page.getByTestId("diagram-attach-questions");
    await list.waitFor({ timeout: 20000 });
    const firstId = await list.locator("button").first().getAttribute("data-testid");
    check(at, firstId === "diagram-attach-to-" + TWO.questionId, "«أرفق بالاستمارة» lists the question the student came from first (" + firstId + ")");
    check(at, (await list.locator("li").first().getByTestId("diagram-attach-from").count()) === 1, "and marks it «السؤال الذي جئت منه»");
    await list.locator("button").first().click();
    await page.getByTestId("diagram-attach-done").waitFor({ timeout: 20000 });
    const answers = api.mem.getJson(NS.examFormAnswersName("c1", student.userId));
    const images = answers && answers.answers && answers.answers[TWO.questionId] && answers.answers[TWO.questionId].images;
    check(at, Array.isArray(images) && images.length === 1 && images[0].width > 100, "the diagram's picture is stored on that question by the server (" + JSON.stringify(images && images.map(x => x.width + "×" + x.height)) + ")");
    check(at, (await overflow(page)) <= 1, "no horizontal scroll in the editor");
    await page.screenshot({ path: path.join(out, "student-attached-" + vp.width + ".png"), fullPage: false });
    await ctx.close();
  }
}

await browser.close();
server.close();
fs.writeFileSync(path.join(out, "record.json"), JSON.stringify(record, null, 2));
console.log("\n" + (record.failures.length ? "DG20 GATE FAILED: " + record.failures.length + " check(s)" : "DG20 gate passed") + " — record: " + path.join(out, "record.json"));
process.exit(record.failures.length ? 1 : 0);

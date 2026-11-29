#!/usr/bin/env node
// Phase DG21 (docs/enterprise-diagram-editor-design.md §34) — «أرفق بالاستمارة» from the course BOOK's diagram editor, in a REAL
// Chromium on the production build next to the REAL API in process (browser-harness/learning-l8-api.cjs). Certification only.
// One student of a class that has book 791381 published and project 899373 with its exam form opened (image answers on).
//
//   1. the student (390 touch and 1280): «ابدأ القراءة» opens the book; its tool bar opens «محرّر المخططات»; an example is drawn;
//      «أرفق بالاستمارة» reads the student's projects and shows the project's attach panel (one project with a form); «أرفق هنا» on the
//      first image question stores the real picture there (the server's image pipeline); no horizontal scroll;
//   2. the teacher reading the same book: the editor offers no «أرفق بالاستمارة».
//
// Tools: PLAYWRIGHT_CORE_DIR (or the global playwright), CHROMIUM_PATH. HARNESS_OUT / SHOT_DIR (optional) receive the record and
// screenshots. Exit 1 when a check fails, 2 when a tool or the build is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const out = path.resolve(process.env.HARNESS_OUT || process.env.SHOT_DIR || path.join(root, ".harness-dg21"));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = require("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

// ── the real API, in process ────────────────────────────────────────────────────────────────────────────────────────────────
require(path.join(root, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const { getStorageNamespace, getExamFormTemplate } = require(path.join(root, "api/src/lib/project-tracker/registry.js"));
const CODE = "899373", CID = "791381", NOW = "2026-11-29T00:00:00.000Z";
const NS = getStorageNamespace(CODE);
const FIRST_IMAGE = getExamFormTemplate(CODE).sections.slice().sort((a, b) => a.order - b.order).flatMap(s => s.questions).find(q => q.kind === "image");
const modules = require(path.join(root, "api/src/lib/learning-materials-registry.js")).listLearningModules(CID).map(m => m.moduleId);
const VIEWPORTS = [{ width: 390, height: 844, touch: true }, { width: 1280, height: 900, touch: false }];
const students = VIEWPORTS.map((_, i) => ({ userId: "dg21s" + (i + 1), role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "طالب " + (i + 1), code: "D21" + i }));
const seed = { "platform/classes/cA.json": { classId: "cA", name: "الثاني عشر 1", grade: "12", schoolYear: "2026", status: "active", active: true, studentIds: students.map(s => s.userId), programCodes: [CODE],
  learningMaterials: [{ courseId: CID, visibleModuleIds: modules }], createdAt: NOW, updatedAt: NOW } };
for (const s of students) seed["platform/users/" + s.userId + ".json"] = s;
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed });
const teacherToken = api.teacherToken();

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

const failures = [];
const check = (ok, what) => { console.log((ok ? "  ✓ " : "  ✗ ") + what); if (!ok) failures.push(what); return ok; };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const openEditor = async page => {
  await page.getByTestId("student-tools-button").click();
  await page.getByRole("button", { name: "محرّر المخططات" }).click();
  const ed = page.getByTestId("diagram-editor");
  await ed.waitFor({ timeout: 20000 });
  return ed;
};

// the form opened for the class, image answers on (the teacher's own action, through the real route)
const opened = await api.handle("POST", "/api/project-tracker", { authorization: "Bearer " + teacherToken, "x-builder-token": teacherToken, "content-type": "application/json" },
  JSON.stringify({ projectCode: CODE, classId: "cA", action: "examForm.open", imageAnswers: true }));
check(opened.status === 200, "setup: the form of " + CODE + " is opened for the class (" + opened.status + ")");

for (const [i, vp] of VIEWPORTS.entries()) {
  const student = students[i], at = "student @" + vp.width;
  console.log(at);
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.touch, isMobile: vp.touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(([t, n]) => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "student"); sessionStorage.setItem("examBankSessionDisplayName", n); }, [api.studentToken(student), student.displayName]);
  const page = await ctx.newPage();
  page.on("pageerror", e => failures.push(at + " page error: " + e.message));
  await page.goto(origin + "/#/s/today");
  await page.getByRole("button", { name: "ابدأ القراءة" }).first().click({ timeout: 20000 });
  await page.locator(".learning-reader-page").first().waitFor({ timeout: 20000 });
  const ed = await openEditor(page);
  await ed.getByTestId("diagram-kind").selectOption("erd");
  await ed.getByTestId("diagram-example").click();
  const attach = ed.getByTestId("diagram-attach");
  check(await attach.count() === 1 && (await attach.textContent()).trim() === "أرفق بالاستمارة", at + ": the book's editor offers «أرفق بالاستمارة»");
  await attach.click();
  const list = page.getByTestId("diagram-attach-questions");
  await list.waitFor({ timeout: 20000 });
  check(await page.getByTestId("book-diagram-attach-projects").count() === 0, at + ": one project with a form, so the project's attach panel at once");
  const target = list.getByTestId("diagram-attach-to-" + FIRST_IMAGE.questionId);
  check(await target.count() === 1, at + ": the form's image questions are listed (" + FIRST_IMAGE.questionId + ")");
  if (process.env.SHOT_DIR || process.env.HARNESS_OUT) await page.screenshot({ path: path.join(out, "dg21-attach-" + vp.width + ".png") });
  await target.click();
  await page.getByTestId("diagram-attach-done").waitFor({ timeout: 20000 });
  const doc = api.mem.getJson(NS.examFormAnswersName("cA", student.userId));
  const images = doc && doc.answers && doc.answers[FIRST_IMAGE.questionId] && doc.answers[FIRST_IMAGE.questionId].images;
  check(Array.isArray(images) && images.length === 1 && images[0].width > 100, at + ": the diagram's picture is stored on that question by the server (" + JSON.stringify(images && images.map(x => x.width + "×" + x.height)) + ")");
  check((await overflow(page)) <= 1, at + ": no horizontal scroll");
  await ctx.close();
}

{
  const at = "teacher @1280";
  console.log(at);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(t => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "المعلم"); }, teacherToken);
  const page = await ctx.newPage();
  page.on("pageerror", e => failures.push(at + " page error: " + e.message));
  const index = JSON.parse(fs.readFileSync(path.join(root, "api/src/data/learning-pages", CID + ".json"), "utf8"));
  await page.goto(origin + "/#/learning/" + CID + "/read/" + Object.values(index.modules)[0][0]);
  await page.reload();
  await page.locator(".learning-reader-page").first().waitFor({ timeout: 20000 });
  const ed = await openEditor(page);
  await ed.getByTestId("diagram-example").click();
  check(await ed.getByTestId("diagram-attach").count() === 0, at + ": the teacher's book editor offers no «أرفق بالاستمارة»");
  await ctx.close();
}

await browser.close();
server.close();
if (failures.length) { console.error("\n" + failures.length + " check(s) failed:\n  " + failures.join("\n  ")); process.exit(1); }
console.log("\nall checks passed");

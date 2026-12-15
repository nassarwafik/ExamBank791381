#!/usr/bin/env node
// BGB-G1 (docs/enterprise-bagrut-practice-exams-791381b.md §11) — the graded Bagrut exams BG791381-01, -02 in a REAL Chromium on the
// production build, next to the REAL API in process (browser-harness/learning-l8-api.cjs), as AUTO-A14's check
// (scripts/check-899271-automata-theory-browser.mjs). Certification only.
//
//   1. TEACHER «الواجبات» → «إنشاء واجب» → «المكتبة الرسمية»: the chip «امتحانات بعلامة · بجروت 791381» lists exactly BG791381-01, -02;
//      choosing the second shows «26 سؤال · 36 علامة»; the wizard creates the assignment by libraryRef (the browser sends no key).
//   2. What the server stored is the frozen library item, keys included.
//   3. STUDENT of that class: the assignment arrives with NO key; on the student's own exam page the questions' drawings load (the
//      Bagrut image and the network drawings, through the signed content-asset route).
//   4. TEACHER «بنك الامتحانات» → «فتح نسخة في الباني»: the structured builder opens the item at «جاهز للاعتماد 100%».
//   5. axe-core (WCAG 2.1 A/AA), no horizontal overflow, at 390 (touch) and 1440: the composer, and the student's exam.
//
// Tools are measuring instruments, not project dependencies: PLAYWRIGHT_CORE_DIR (or the global `playwright`), AXE_CORE_DIR,
// CHROMIUM_PATH. SHOT_DIR (optional) receives screenshots. Exit 1 when a check fails, 2 when a tool or the build is missing.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const require = createRequire(import.meta.url);
let chromium, axeSource;
try { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core")); }
catch { try { ({ chromium } = require("playwright")); } catch { console.error("playwright unavailable (set PLAYWRIGHT_CORE_DIR)"); process.exit(2); } }
try { axeSource = fs.readFileSync(createRequire(path.join(process.env.AXE_CORE_DIR || root, "package.json")).resolve("axe-core/axe.min.js"), "utf8"); }
catch { console.error("axe-core unavailable (set AXE_CORE_DIR)"); process.exit(2); }
if (!fs.existsSync(path.join(dist, "index.html"))) { console.error("no production build at " + dist); process.exit(2); }

require(path.join(root, "api/src/lib/observability.js")).setSink(() => {});
const { createLearningApi } = require(path.join(root, "browser-harness/learning-l8-api.cjs"));
const IDS = ["BG791381-01", "BG791381-02"];
const ITEM = JSON.parse(fs.readFileSync(path.join(root, "api/src/data/exam-library/items/BG791381-02.json"), "utf8"));
const ITEM_QS = ITEM.examSnapshot.sections.flatMap(s => s.questions);
const student = { userId: "u1", role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "سارة أحمد", code: "S1001" };
const api = createLearningApi({ apiRoot: path.join(root, "api"), seed: {
  "platform/users/u1.json": student,
  "platform/classes/cA.json": { classId: "cA", name: "الصف الحادي عشر", grade: "11", status: "active", active: true, studentIds: ["u1"] },
} });
// handlers that build their own blob client (classrooms, assignments) get the same in-memory container — as check-access-e2e-p9b1
// does; the development connection string is never dialled (nothing here talks to Azure)
process.env.AZURE_STORAGE_CONNECTION_STRING = "UseDevelopmentStorage=true";
require(require.resolve("@azure/storage-blob", { paths: [path.join(root, "api")] })).BlobServiceClient.fromConnectionString = () => ({ getContainerClient: () => api.mem.container });
const studentToken = api.studentToken(student), teacherToken = api.teacherToken();
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
const traffic = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname.startsWith("/api/")) {
    let body = ""; req.on("data", c => { body += c; });
    req.on("end", async () => { const r = await api.handle(req.method, req.url, req.headers, body); traffic.push({ method: req.method, path: u.pathname, role: req.headers["x-student-token"] === studentToken || req.headers["x-builder-token"] === studentToken ? "student" : "teacher", sent: body, got: String(r.body || "") }); res.writeHead(r.status, r.headers); res.end(r.body); });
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
const check = (ok, what) => { console.log((ok ? "  ✓ " : "  ✗ ") + what); if (!ok) failures.push(what); };
const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name + ".png") }); };
async function session(role, viewport, { touch = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, serviceWorkers: "block", locale: "ar" });
  await ctx.addInitScript(([t, r]) => { sessionStorage.setItem("examBankBuilderToken", t); sessionStorage.setItem("examBankSessionRole", r); sessionStorage.setItem("examBankSessionDisplayName", r === "student" ? "سارة أحمد" : "المعلم"); }, [role === "student" ? studentToken : teacherToken, role]);
  const page = await ctx.newPage();
  page.on("pageerror", e => failures.push("page error (" + role + "): " + e.message));
  return { ctx, page };
}
/** The teacher's composer on «المكتبة الرسمية», filtered to the graded Bagrut chip. */
async function composerOnLab(page) {
  await page.goto(origin + "/");
  await page.waitForLoadState("networkidle").catch(() => {});
  // the app's own navigation (the side bar, or the bottom bar on a phone) — the dashboard's cards carry «الواجبات» buttons too
  await page.locator("nav").getByRole("button", { name: "الواجبات", exact: true }).locator("visible=true").first().click({ timeout: 15000 });
  await page.getByRole("button", { name: "إنشاء واجب" }).first().click({ timeout: 15000 });
  const composer = page.getByRole("region", { name: "إنشاء واجب جديد" });
  await composer.getByRole("button", { name: "المكتبة الرسمية" }).click();
  const list = composer.getByRole("list", { name: "عناصر المكتبة" });
  await list.waitFor({ timeout: 15000 });
  await composer.getByRole("button", { name: "امتحانات بعلامة · بجروت 791381", exact: true }).click();
  return { composer, list };
}
const codes = list => list.locator(".library-item-code").allInnerTexts();
// axe measures colours as drawn: it runs once no animation or transition is still running (choosing content enables the wizard's
// steps, which fade from .5 to full opacity in 0.18s — measured mid-fade they read 4.28:1, settled they pass).
const settled = page => page.waitForFunction(() => document.getAnimations().every(a => a.playState !== "running"), null, { timeout: 5000 }).catch(() => {});
async function axe(page, where) {
  await settled(page);
  await page.evaluate(axeSource + "\n;0");
  const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map(v => v.id + " ×" + v.nodes.length + " [" + v.nodes.slice(0, 3).map(n => n.target.join(" ") + " :: " + (n.failureSummary || "").split("\n").slice(-1)[0]).join(" ; ") + "]"));
  check(r.length === 0, where + ": axe WCAG 2.1 A/AA — " + (r.join(", ") || "no violation"));
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(over <= 1, where + ": no horizontal overflow (" + over + "px)");
}

const KEY = /"correctOptionIndex"|"correctCategoryByItem"|"correct"|"exactSequence"/;
const IMAGES = ITEM_QS.filter(q => q.image).length;

console.log("1. teacher: the graded Bagrut exams in «المكتبة الرسمية», assigned in the wizard");
let assignmentId = "";
{
  const { ctx, page } = await session("teacher", { width: 1440, height: 900 });
  const { composer, list } = await composerOnLab(page);
  const shown = await codes(list);
  check(JSON.stringify(shown) === JSON.stringify(IDS), "the chip lists exactly BG791381-01, -02 (" + shown.join(" ") + ")");
  const first = await list.locator(".library-item-main small").first().innerText();
  check(/26 سؤال · 36 علامة · امتحانات بعلامة · بجروت 791381/.test(first), "the first item reads «26 سؤال · 36 علامة · امتحانات بعلامة · بجروت 791381» (" + first + ")");
  await list.getByRole("button", { name: /^BG791381-02/ }).click();
  await composer.getByText("26 سؤال · 36 علامة").first().waitFor({ timeout: 15000 });
  check(true, "choosing «امتحان تدريبي 2 بعلامة» selects it: «26 سؤال · 36 علامة»");
  await shot(page, "g1-composer-1440");
  await axe(page, "composer 1440");
  for (let i = 0; i < 5; i++) {
    for (const name of [/الصف الحادي عشر/, "نشر مباشرة"]) {
      const box = composer.getByRole("checkbox", { name });
      if (await box.count() && !(await box.isChecked())) await box.check();
    }
    if (i < 4) await composer.getByRole("button", { name: "التالي" }).click();
  }
  const before = traffic.length;
  const created = page.waitForResponse(r => r.url().endsWith("/api/assignments") && r.request().method() === "POST", { timeout: 15000 });
  await composer.getByRole("button", { name: /^إنشاء الواجب/ }).click();
  await created;
  const post = traffic.slice(before).find(t => t.method === "POST" && t.path === "/api/assignments");
  const sent = JSON.parse(post?.sent || "{}");
  check(sent.libraryRef?.itemId === "BG791381-02" && !KEY.test(post.sent), "the browser sent libraryRef BG791381-02 and no key");
  assignmentId = JSON.parse(post.got).assignment?.assignmentId || "";
  check(!!assignmentId, "the assignment was created (" + assignmentId + ")");
  await ctx.close();
  console.log("2. what the server stored");
  const stored = api.mem.getJson("platform/assignments/" + assignmentId + ".json");
  check(stored?.status === "published" && stored.classId === "cA", "it is published to the class (" + stored?.status + ", " + stored?.classId + ")");
  check(stored?.source?.kind === "library" && stored.source.itemId === "BG791381-02", "the stored assignment names its library source");
  const sq = (stored?.examSnapshot?.sections || []).flatMap(s => s.questions || []);
  check(sq.length === 26 && JSON.stringify(sq) === JSON.stringify(ITEM_QS), "its snapshot is the frozen item: all 26 questions, keys included");
}

console.log("3. student: no key reaches the student; the drawings load on the exam page");
for (const [viewport, touch, label] of [[{ width: 390, height: 844 }, true, "390"], [{ width: 1440, height: 900 }, false, "1440"]]) {
  const { ctx, page } = await session("student", viewport, { touch });
  await page.goto(origin + "/#/s/tasks");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.getByRole("button", { name: /^(ابدأ الحل|تابع|متابعة|استئناف)/ }).first().click({ timeout: 15000 });   // the second session resumes the attempt
  const cover = page.getByRole("button", { name: "ابدأ الامتحان" });   // the exam's cover page; a resumed attempt skips it
  if (await cover.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    check(/الإجابة القصيرة التي لا تطابق المفتاح حرفيًا تذهب إلى مراجعة المعلم/.test(await page.locator("body").innerText()), label + ": the cover's instructions explain the marks and the teacher's review");
    await axe(page, "exam cover " + label);
    await cover.click();
  }
  // one question at a time: walk «التالي» through the exam and record every drawing that loads (its protected path, its width)
  await page.getByRole("button", { name: "التالي" }).first().waitFor({ timeout: 20000 });
  const seen = new Map();
  for (let i = 0; i < ITEM_QS.length; i++) {
    await page.waitForTimeout(150);
    await page.waitForFunction(() => [...document.querySelectorAll("img[src*='/api/content-asset']")].every(im => im.complete), null, { timeout: 15000 }).catch(() => {});
    for (const [p, w] of await page.evaluate(() => [...document.querySelectorAll("img[src*='/api/content-asset']")].map(im => [new URL(im.src).searchParams.get("p"), im.naturalWidth]))) seen.set(p, Math.max(w, seen.get(p) ?? 0));
    if (i === 16) await shot(page, "g1-student-q17-" + label);
    const next = page.getByRole("button", { name: "التالي" }).first();
    if (i < ITEM_QS.length - 1) { if (!(await next.isEnabled())) break; await next.click(); }
  }
  const expected = ITEM_QS.filter(q => q.image).map(q => "exam-library/" + q.image.assets[0].dataUrl.split("/exam-library/assets/")[1]);
  check(JSON.stringify([...seen.keys()].sort()) === JSON.stringify([...expected].sort()) && [...seen.values()].every(w => w > 0), label + ": the " + IMAGES + " drawings load through the signed route (" + [...seen.entries()].map(([p, w]) => p.split("/").pop() + " " + w + "px").join(", ") + ")");
  if (label === "390") {
    const r = await page.evaluate(async ([id, t]) => {
      const h = { "x-student-token": t, "content-type": "application/json" };
      const x = await fetch("/api/student-assignment/" + encodeURIComponent(id), { headers: h });
      return { status: x.status, text: await x.text() };
    }, [assignmentId, studentToken]);
    check(r.status === 200, "GET /api/student-assignment → " + r.status);
    check(!KEY.test(r.text), "no correct option, category, pair, order or answer in what the student receives");
    const short = ITEM_QS.filter(q => q.presentationType === "shortAnswer");
    check(short.every(q => !r.text.includes(JSON.stringify({ text: q.answer.text }))), "no short-answer key (" + short.length + " questions)");
  }
  await shot(page, "g1-student-" + label);
  await axe(page, "student exam " + label);
  await ctx.close();
}

console.log("4. teacher: «فتح نسخة في الباني» opens the structured builder");
{
  const { ctx, page } = await session("teacher", { width: 1440, height: 900 });
  await page.goto(origin + "/");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.getByRole("button", { name: "بنك الامتحانات" }).first().click({ timeout: 15000 });
  await page.getByRole("tab", { name: "المكتبة الرسمية" }).or(page.getByRole("button", { name: "المكتبة الرسمية", exact: true })).first().click({ timeout: 15000 });
  const row = page.locator("li.eb-bank-exam-row").filter({ hasText: "امتحان تدريبي 1 بعلامة" });
  check(/26 سؤال · 36 علامة/.test(await row.innerText({ timeout: 15000 })), "«بنك الامتحانات» → «المكتبة الرسمية» lists «امتحان تدريبي 1 بعلامة», 26 questions, 36 marks");
  await row.getByRole("button", { name: "فتح نسخة في الباني" }).click({ timeout: 15000 });
  await page.getByText("نُسخ امتحان المكتبة").first().waitFor({ timeout: 20000 });
  const ready = await page.getByText("جاهز للاعتماد").first().locator("xpath=..").innerText().catch(() => "");
  check(/100%/.test(ready), "the builder's own finalization: «جاهز للاعتماد 100%» (" + ready.replace(/\s+/g, " ") + ")");
  await shot(page, "g1-builder-1440");
  await ctx.close();
}

console.log("5. the composer on a phone");
{
  const { ctx, page } = await session("teacher", { width: 390, height: 844 }, { touch: true });
  const { list } = await composerOnLab(page);
  check((await codes(list)).length === 2, "the 2 graded exams at 390");
  await axe(page, "composer 390");
  await ctx.close();
}

await browser.close();
server.close();
console.log(failures.length ? "\n✗ " + failures.length + " check(s) failed:\n  " + failures.join("\n  ") : "\n✓ every BGB-G1 browser check passed");
process.exit(failures.length ? 1 : 0);

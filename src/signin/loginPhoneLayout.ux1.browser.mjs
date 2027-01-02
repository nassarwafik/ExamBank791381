#!/usr/bin/env node
// UX1 — the teacher / student sign-in page on small screens, measured in real Chromium on a PRODUCTION build (never a text search in
// the stylesheet). Isolated and re-runnable: it serves the built files itself, every /api answer is made up here, nothing leaves the
// machine. Not part of a shared gate (docs/enterprise-ux1-mobile-login.md §5 holds the proposal).
//
//   npm run build
//   DIST=dist PLAYWRIGHT_CORE_DIR=/tmp/pw AXE_CORE_DIR=/tmp/pw CHROMIUM_PATH=/usr/bin/google-chrome node src/signin/loginPhoneLayout.ux1.browser.mjs
//   optional: BASE_DIST=<the baseline's dist> also proves, pixel by pixel, that the owner's and the other public pages did not move;
//             HARNESS_OUT (default .harness-out/ux1) receives report.json and the screenshots.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { compareImages, decodePng } from "../../scripts/ux-visual-gate-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dist = path.resolve(process.env.DIST || path.join(root, "dist"));
const baseDist = process.env.BASE_DIST ? path.resolve(process.env.BASE_DIST) : "";
const out = path.resolve(process.env.HARNESS_OUT || path.join(root, ".harness-out", "ux1"));
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || root, "package.json"))("playwright-core");
const axePath = process.env.AXE_CORE_DIR ? path.join(process.env.AXE_CORE_DIR, "node_modules", "axe-core", "axe.min.js") : "";
fs.mkdirSync(out, { recursive: true });

const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json" };
async function serve(dir) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://localhost");
    let full = path.resolve(dir, "." + decodeURIComponent(u.pathname));
    if (!full.startsWith(dir + path.sep) && full !== dir) { res.writeHead(404); res.end(); return; }
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) full = path.join(dir, "index.html");
    res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}

const checks = [], measures = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok: !!ok, detail: String(detail) }); console.log((ok ? "PASS " : "FAIL ") + name + (detail === "" ? "" : " — " + detail)); };

const head = await serve(dist), base = baseDist ? await serve(baseDist) : null;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
console.log("Chromium " + browser.version() + " (emulated viewports, not a physical phone)");

const PHONES = [[320, 640], [360, 740], [360, 800]];                                                // the no-scroll promise
const OTHERS = [[390, 844, true], [768, 1024, true], [1180, 820, true], [1366, 768, false]];
const THEMES = ["light", "dark"];

/** A fresh page: theme stored as the app stores it; `session` is the answer of the boot probe ("" = signed out). */
async function open(origin, [width, height, touch = true], theme, { hash = "", session = "", installed = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, locale: "ar", reducedMotion: "reduce", serviceWorkers: "block" });
  await ctx.addInitScript(({ theme, session, installed }) => {
    if (theme === "dark") localStorage.setItem("examBankTheme", "dark");
    if (session) sessionStorage.setItem("examBankBuilderToken", "made-up");
    if (installed) Object.defineProperty(navigator, "standalone", { value: true });
  }, { theme, session, installed });
  const logins = [];
  await ctx.route("**/api/**", async route => {
    const url = route.request().url();
    if (url.includes("/api/platform-session") && session === "pending") return;                       // never answered
    if (url.includes("/api/platform-session") && session === "failed") return route.fulfill({ status: 503, json: { ok: false } });
    if (url.includes("/api/platform-login")) logins.push(route.request().postDataJSON());
    return route.fulfill({ status: 401, json: { ok: false, error: "كود المستخدم أو كلمة المرور غير صحيحة." } });
  });
  const page = await ctx.newPage();
  await page.goto(origin + "/" + hash, { waitUntil: session === "pending" ? "load" : "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, logins };
}

/** Everything the checks read, measured in the page. */
const measure = page => page.evaluate(() => {
  const q = s => document.querySelector(s), named = t => [...document.querySelectorAll("main button")].find(b => b.textContent.trim() === t) || null;
  const parts = { switchTeacher: q('.eb-account-switch a[aria-current="page"]'), switchOwner: q(".eb-account-switch a:not([aria-current])"), brand: q("main .auth-logo-text bdi"), title: q("main h1"), user: q('input[autocomplete="username"]'), password: q('input[autocomplete="current-password"]'), submit: q("form.auth-form button[type=submit]"), qr: named("الدخول بالباركود"), install: named("تثبيت التطبيق"), note: q(".auth-note") };
  const rects = {};
  for (const [k, e] of Object.entries(parts)) {
    if (!e || !e.checkVisibility()) { rects[k] = null; continue; }
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    rects[k] = { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), font: parseFloat(getComputedStyle(e).fontSize), uncovered: !!hit && (hit === e || e.contains(hit) || hit.contains(e)) };
  }
  const clipped = [...document.querySelectorAll("main *")].filter(e => !e.closest("svg") && e.checkVisibility() && e.childElementCount === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => e.textContent.trim().slice(0, 30));
  const spill = [...document.querySelectorAll("main *")].filter(e => !e.closest("svg") && e.checkVisibility()).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).map(e => e.className || e.tagName);
  return { vw: innerWidth, vh: innerHeight, scrollY, overflowX: document.documentElement.scrollWidth - innerWidth, docH: document.documentElement.scrollHeight, font: getComputedStyle(q("main")).fontFamily.split(",")[0], arabicFont: [...document.fonts].some(f => f.status === "loaded" && /arabic/i.test(f.family)), rects, clipped, spill };
});
const inView = (m, k) => { const r = m.rects[k]; return !!r && r.uncovered && r.top >= 0 && r.bottom <= m.vh; };
const shot = (page, name) => page.screenshot({ path: path.join(out, name + ".png") });
const ring = page => page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e), r = e.getBoundingClientRect(); return { text: (e.getAttribute("autocomplete") || e.textContent || "").trim(), ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2, seen: r.top >= -0.5 && r.bottom <= innerHeight + 0.5 }; });

// 1 — the resting page at every size, both themes
for (const theme of THEMES) for (const vp of [...PHONES, ...OTHERS]) {
  const { ctx, page } = await open(head.origin, vp, theme), id = vp[0] + "x" + vp[1] + " " + theme, m = await measure(page);
  measures.push({ id, ...m });
  await shot(page, "login-" + id.replace(" ", "-"));
  const phone = vp[0] < 600, strict = PHONES.includes(vp);
  check(id + ": the Arabic web font is the one measured", m.arabicFont, m.font);
  check(id + ": every control and help text is still there", Object.values(m.rects).every(Boolean), Object.entries(m.rects).filter(([, r]) => !r).map(([k]) => k).join(" "));
  if (strict) for (const k of ["user", "password", "submit", "qr"]) check(id + ": «" + k + "» is whole on screen without scrolling", m.scrollY === 0 && inView(m, k), m.rects[k] && m.rects[k].top + "→" + m.rects[k].bottom + " of " + m.vh);
  check(id + ": no sideways scroll, spill or cut text", m.overflowX <= 0 && !m.spill.length && !m.clipped.length, [m.overflowX, ...m.spill, ...m.clipped].join(" "));
  if (phone) {
    for (const k of ["user", "password"]) check(id + ": «" + k + "» text is at least 16px", m.rects[k].font >= 16, m.rects[k].font);
    for (const k of ["switchTeacher", "switchOwner", "user", "password", "submit", "qr", "install"]) check(id + ": «" + k + "» is at least 44×44", m.rects[k] && m.rects[k].h >= 44 && m.rects[k].w >= 44, m.rects[k] && m.rects[k].w + "×" + m.rects[k].h);
  }
  if (axePath && [320, 360, 1366].includes(vp[0])) {
    await page.addScriptTag({ path: axePath }).catch(() => page.evaluate(fs.readFileSync(axePath, "utf8")));
    const bad = await page.evaluate(async () => (await window.axe.run()).violations.filter(v => ["serious", "critical"].includes(v.impact)).map(v => v.id));
    check(id + ": axe finds nothing serious or critical", !bad.length, bad.join(" "));
  }
  await ctx.close();
}

// 2 — the error, the open keyboard (a short viewport), Tab, Enter and the focus ring
for (const theme of THEMES) for (const vp of PHONES) {
  const id = vp[0] + "x" + vp[1] + " " + theme, { ctx, page, logins } = await open(head.origin, vp, theme);
  await page.locator('input[autocomplete="username"]').focus();
  await page.keyboard.press("Enter");                                                                // empty: the local message
  await page.locator(".auth-error").waitFor();
  check(id + ": Enter on empty fields shows the message, sends nothing", logins.length === 0 && await page.locator('input[aria-invalid="true"]').count() === 2);
  await page.locator('input[autocomplete="username"]').fill("harness");
  await page.keyboard.press("Tab");
  check(id + ": Tab goes from the code to the password", (await ring(page)).text === "current-password");
  await page.keyboard.type("made-up");
  await page.keyboard.press("Enter");
  await page.locator(".auth-error", { hasText: "غير صحيحة" }).waitFor();
  check(id + ": Enter signs in once with what was typed", logins.length === 1 && logins[0].userCode === "harness" && logins[0].password === "made-up");
  let m = await measure(page);
  check(id + ": the error page has no sideways scroll or cut text", m.overflowX <= 0 && !m.spill.length && !m.clipped.length, [m.overflowX, ...m.spill, ...m.clipped].join(" "));
  await shot(page, "error-" + id.replace(" ", "-"));
  await page.setViewportSize({ width: vp[0], height: vp[1] - 300 });                                  // what a phone keyboard leaves
  for (const sel of ['input[autocomplete="username"]', 'input[autocomplete="current-password"]', ".auth-error", "form.auth-form button[type=submit]"]) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    const ok = await page.locator(sel).evaluate(e => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight + 0.5 && e.contains(h); });
    check(id + ": with the keyboard open «" + sel + "» can be scrolled whole into view", ok);
  }
  await shot(page, "keyboard-" + id.replace(" ", "-"));
  await page.evaluate(() => { scrollTo(0, 0); document.activeElement.blur(); });
  await page.reload({ waitUntil: "networkidle" });
  const order = [], wanted = ["معلم أو طالب", "مالك المنصة", "username", "current-password", "دخول", "الدخول بالباركود", "تثبيت التطبيق"];
  let rings = true, seen = true;
  for (let i = 0; i < wanted.length; i++) { await page.keyboard.press("Tab"); const r = await ring(page); order.push(r.text); rings &&= r.ring; seen &&= r.seen; }
  check(id + ": Tab order follows the page", JSON.stringify(order) === JSON.stringify(wanted), order.join(" ← "));
  check(id + ": every stop shows a focus ring and is on screen", rings && seen);
  await ctx.close();
}

// 3 — zoom: 200% and 400% of 1366×768, and a pinch on the phone
for (const vp of [[683, 384, false], [342, 192, false]]) {
  const id = vp[0] + "x" + vp[1] + " (zoomed)", { ctx, page } = await open(head.origin, vp, "light"), m = await measure(page);
  check(id + ": no sideways scroll or cut text", m.overflowX <= 0 && !m.spill.length && !m.clipped.length, [m.overflowX, ...m.spill, ...m.clipped].join(" "));
  let reach = true;
  for (const t of ["دخول", "الدخول بالباركود", "تثبيت التطبيق"]) { const b = page.getByRole("button", { name: t, exact: true }); await b.scrollIntoViewIfNeeded(); reach &&= await b.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 0.5; }); }
  check(id + ": every button can be scrolled whole into view", reach);
  await ctx.close();
}
{
  const { ctx, page } = await open(head.origin, [360, 740], "light"), cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  check("360x740: pinch zoom is not disabled", await page.evaluate(() => visualViewport.scale) === 2);
  await ctx.close();
}

// 4 — the other states of the page: installed app, open QR panel, a session being checked, a session that could not be checked
for (const vp of PHONES) {
  const size = vp[0] + "x" + vp[1];
  let s = await open(head.origin, vp, "light", { installed: true });
  let m = await measure(s.page);
  check(size + " installed: no install button, the rest whole on screen", !m.rects.install && ["user", "password", "submit", "qr"].every(k => inView(m, k)));
  await s.ctx.close();
  s = await open(head.origin, vp, "light");
  await s.page.getByRole("button", { name: "الدخول بالباركود" }).click();
  await s.page.getByRole("button", { name: /الدخول بكلمة المرور/ }).waitFor();
  m = await measure(s.page);
  check(size + " QR panel: the form stays, no sideways scroll", m.rects.user && m.rects.submit && m.overflowX <= 0 && !m.spill.length, m.spill.join(" "));
  await s.ctx.close();
  for (const session of ["pending", "failed"]) {
    s = await open(head.origin, vp, "light", { session });
    if (session === "failed") await s.page.getByRole("button", { name: "إعادة المحاولة" }).waitFor();
    const box = await s.page.locator("main .auth-card").boundingBox();
    check(size + " session " + session + ": the card is whole on screen", box.y >= 0 && box.y + box.height <= vp[1] && await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), Math.round(box.y) + "→" + Math.round(box.y + box.height));
    await shot(s.page, "session-" + session + "-" + size);
    await s.ctx.close();
  }
}

// 5 — what must not move: the owner's and the other public pages, the session states, and this page from 768px up
if (base) for (const theme of THEMES) for (const vp of [...PHONES, ...OTHERS]) {
  const cases = { owner: { hash: "#/owner" }, qr: { hash: "#/qr-scan" }, invite: { hash: "#/invite/" + "A".repeat(43) }, session: { session: "failed" } };
  if (vp[0] >= 768) cases.login = {};
  for (const [name, opts] of Object.entries(cases)) {
    const png = [];
    for (const o of [base.origin, head.origin]) { const s = await open(o, vp, theme, opts); await s.page.waitForTimeout(150); png.push(decodePng(await s.page.screenshot({ fullPage: true }))); await s.ctx.close(); }
    const d = compareImages(png[0], png[1]);
    check(vp[0] + "x" + vp[1] + " " + theme + ": «" + name + "» is pixel for pixel the baseline's", !d.changed, d.changedPixels + " px");
  }
}

await browser.close(); head.server.close(); base?.server.close();
const failed = checks.filter(c => !c.ok);
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ dist, baseDist, checks, measures }, null, 1));
console.log("\n" + (checks.length - failed.length) + " passed, " + failed.length + " failed");
process.exitCode = failed.length ? 1 : 0;

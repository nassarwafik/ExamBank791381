// WL (docs/enterprise-883589-web-languages-plan.md §5) — the web editor's engines: the preview document is safe to show whatever the
// learner writes; the HTML and CSS notes name a beginner's mistakes; the exercise goals read structure.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { declarationsFor, normalizeCssValue, normalizeSelector, parseCss } from "./cssParse";
import { buildPreview, GALLERY, lintHtml, parseHtml, PREVIEW_POLICY, queryAll, textOf } from "./webPreview";
import { readWebConfig, runWebExercise } from "./webExercise";

const PAGE = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <title>شيكاتي</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1 class="title">شيكاتي</h1>
  <p>أهلًا <strong>بكم</strong></p>
  <img src="images/logo.png" alt="الشعار">
  <a href="about.html">من نحن</a>
</body>
</html>`;
const CSS = "h1 { color: red; }\n.title { font-size: 24px; }";
const messages = (notes: { message: string }[]) => notes.map(n => n.message).join(" | ");

describe("buildPreview — safe whatever is written", () => {
  it("writes the policy first, links the learner's style sheet, uses the gallery picture, and disarms links", () => {
    const { srcdoc, notes } = buildPreview({ html: PAGE, css: CSS });
    expect(srcdoc.startsWith("<!DOCTYPE html><html")).toBe(true);
    const head = srcdoc.slice(srcdoc.indexOf("<head>"), srcdoc.indexOf("</head>"));
    expect(head.indexOf('<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + PREVIEW_POLICY + '"><base target="_blank">')).toBe("<head>".length);
    expect(head).toContain("<style>" + CSS + "</style>");
    expect(head).not.toContain("<link");
    expect(srcdoc).toContain('<img src="' + GALLERY["images/logo.png"].replace(/&/g, "&amp;") + '" alt="الشعار">');
    expect(srcdoc).toContain('<a href="about.html">من نحن</a>');
    expect(srcdoc).toContain('<html lang="ar" dir="rtl">');
    expect(notes).toEqual([]);
  });
  it("removes every way to run a script or to leave the frame", () => {
    const hostile = `<html><head><base href="https://evil.example/"><meta http-equiv="refresh" content="0;url=https://evil.example">
      <script>alert(1)</script><script src="https://evil.example/x.js"></script><link rel="stylesheet" href="https://evil.example/x.css"></head>
      <body onload="alert(1)"><img src="x" onerror="alert(1)"><a href="javascript:alert(1)" target="_top" onclick="alert(1)">x</a>
      <a href=" JaVaScRiPt:alert(1)">y</a><a href="java\tscript:alert(1)">z</a>
      <iframe src="https://evil.example"></iframe><iframe srcdoc="<script>alert(1)</script>"></iframe><object data="x"></object><embed src="x">
      <form action="javascript:alert(1)"><button formaction="javascript:alert(1)">b</button></form>
      <svg><script>alert(1)</script><a xlink:href="javascript:alert(1)"><text>t</text></a></svg>
      <math><mtext><script>alert(1)</script></mtext></math><template><script>alert(1)</script><img src=x onerror=alert(1)></template>
      <img src="https://evil.example/pixel.png" srcset="https://evil.example/2x.png 2x"><div style="background:url(https://evil.example/a.png)">d</div></body></html>`;
    const { srcdoc, notes } = buildPreview({ html: hostile, css: "" });
    expect(srcdoc).not.toMatch(/<script|<iframe|<object|<embed|<base href|http-equiv="refresh"|javascript:|\sonload=|\sonerror=|\sonclick=|target="_top"|srcset=|srcdoc=/i);
    expect(srcdoc.match(/evil\.example/g)).toEqual(["evil.example"]);   // only inside the style attribute — and the policy lets no address load
    expect(srcdoc).toContain(PREVIEW_POLICY);
    expect(srcdoc.match(/<base /g)).toEqual(["<base "]);
    expect(messages(notes)).toContain("<script> لا يعمل");
    expect(messages(notes)).toContain("غير موجود هنا");
    expect(messages(notes)).toContain("تحتاج JavaScript");
  });
  it("says when a picture or the style sheet is not reachable", () => {
    expect(messages(buildPreview({ html: '<img src="logo.png" alt="">', css: "" }).notes)).toContain("داخل المجلّد images");
    expect(messages(buildPreview({ html: '<img src="images/cat.png" alt="">', css: "" }).notes)).toContain("غير موجودة");
    expect(messages(buildPreview({ html: "<p>x</p>", css: "p { color: red; }" }).notes)).toContain("لا تربطه");
    expect(buildPreview({ html: '<img src="data:image/png;base64,AAAA" alt="">', css: "" }).srcdoc).toContain("data:image/png;base64,AAAA");
    expect(buildPreview({ html: '<img src="data:text/html,<script>1</script>" alt="">', css: "" }).srcdoc).not.toContain("data:text/html");
  });
  it("a piece of HTML with no <html> still gets the policy", () => {
    const { srcdoc } = buildPreview({ html: "<h1>مرحبا</h1>", css: "" });
    expect(srcdoc).toContain(PREVIEW_POLICY);
    expect(srcdoc).toContain("<body><h1>مرحبا</h1></body>");
    expect(srcdoc).toContain('<html lang="ar" dir="rtl">');   // a piece is drawn right-to-left: the course is in Arabic
    expect(buildPreview({ html: "<!DOCTYPE html><html><head><title>x</title></head><body><p>x</p></body></html>", css: "" }).srcdoc).toContain("<html><head>");   // a whole page keeps its own direction
  });
  it("the policy allows nothing but inline styles and data: pictures", () => {
    expect(PREVIEW_POLICY).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
  });
});

describe("lintHtml — a beginner's mistakes, named", () => {
  it("a clean page has nothing to say", () => { expect(lintHtml(PAGE)).toEqual([]); });
  const cases: [string, string][] = [
    ["<p>نص", "الوسم <p> (السطر 1) لم يُغلق"],
    ["<div><p>x</div>", "لم يُغلق"],
    ["<p>x</p></div>", "بلا وسم مفتوح"],
    ["<b><i>x</b></i>", "بعكس ترتيب فتحها"],
    ["<hedaer>x</hedaer>", "هل قصدت <header>؟"],
    ["<center>x</center>", "قديم"],
    ["<img src=\"images/logo.png\">", "ينقصها alt"],
    ["<img alt=\"x\">", "ينقصها src"],
    ["<a>x</a>", "ينقصه href"],
    ["<p id=\"a\">1</p><p id=\"a\">2</p>", "مكرّر"],
    ["<input type=\"text\">", "بلا <label>"],
    ["<p class=\"a\" class=\"b\">x</p>", "مرتين"],
    ["<p class=>x</p>", "بلا قيمة"],
    ["<!-- x", "لم يُغلق بـ -->"],
    ["<p", "ينقصه >"],
  ];
  it.each(cases)("%s → …%s…", (html, part) => { expect(messages(lintHtml(html, { fragment: true }))).toContain(part); });
  it("a labelled input is fine, in both ways of labelling", () => {
    expect(lintHtml('<label>الاسم <input type="text"></label><label for="a">العمر</label><input id="a" type="number"><input type="submit">', { fragment: true })).toEqual([]);
  });
  it("a whole page is told what it lacks; a fragment is not", () => {
    expect(messages(lintHtml("<h1>x</h1>"))).toContain("<!DOCTYPE html>");
    expect(messages(lintHtml("<!DOCTYPE html><html><head></head><body></body></html>"))).toContain("<title>");
    expect(messages(lintHtml("<!DOCTYPE html><html><body></body></html>"))).toContain("<head>");
    expect(lintHtml("<h1>x</h1>", { fragment: true })).toEqual([]);
  });
});

describe("parseCss", () => {
  it("reads rules, selector lists, @media, and keeps the lines", () => {
    const s = parseCss("/* c */\nh1, .a > B {\n  color: RED;\n  margin: 0 auto\n}\n@media (max-width: 600px) {\n  nav { display: none; }\n}");
    expect(s.issues).toEqual([]);
    expect(s.rules).toEqual([
      { selectors: ["h1", ".a>b"], declarations: [{ property: "color", value: "RED", line: 3 }, { property: "margin", value: "0 auto", line: 4 }], media: undefined, line: 2 },
      { selectors: ["nav"], declarations: [{ property: "display", value: "none", line: 7 }], media: "(max-width: 600px)", line: 7 },
    ]);
    expect(declarationsFor(s, "H1", "COLOR").map(d => d.value)).toEqual(["RED"]);
    expect(declarationsFor(s, ".a > b", "margin").length).toBe(1);
  });
  const cases: [string, string][] = [
    ["h1 { color: red;", "لم يُغلق بـ }"],
    ["h1 { color: red\n  font-size: 20px; }", "ينقص ; في نهاية السطر 1"],
    ["h1 { color = red; }", "لا ="],
    ["h1 { color red; }", "ليست خاصية كاملة"],
    ["h1 { color: ; }", "بلا قيمة"],
    ["h1 { colour: red; }", "هل قصدت «color»؟"],
    ["h1 { color: redd; }", "ليس لونًا معروفًا"],
    ["h1 { font-size: 20; }", "تحتاج وحدة"],
    ["{ color: red; }", "بلا محدّد"],
    ["h1 color: red;", "بلا { }"],
    ["h1 { color: red; \n p { margin: 0; }", "هل نسيت }"],
    ["h1 { color: red; } }", "قوس } زائد"],
    ["@import url(x.css);", "غير مدعوم"],
    ["/* open\nh1 { }", "*/"],
  ];
  it.each(cases)("%s → …%s…", (css, part) => { expect(messages(parseCss(css).issues)).toContain(part); });
  it("accepts what is right: zero without a unit, line-height without a unit, colours in every spelling, strings with braces", () => {
    expect(parseCss("p { margin: 0; line-height: 1.5; color: #fff; background-color: rgb(1, 2, 3); border-color: transparent; width: 50%; font-size: 1.2em; content: \"}\"; }").issues.filter(i => i.level === "error")).toEqual([]);
    expect(parseCss("p { margin: 0; line-height: 1.5; color: #fff; background-color: rgb(1, 2, 3); width: 50%; }").issues).toEqual([]);
  });
  it("one spelling for a value and for a selector", () => {
    expect(normalizeCssValue("Red")).toBe("#ff0000");
    expect(normalizeCssValue("#F00")).toBe("#ff0000");
    expect(normalizeCssValue(" 1px  solid   BLACK ")).toBe("1px solid #000000");
    expect(normalizeCssValue("0px")).toBe("0");
    expect(normalizeCssValue("'Arial',  sans-serif")).toBe("arial,sans-serif");
    expect(normalizeSelector(" NAV   A ")).toBe("nav a");
    expect(normalizeSelector("ul > li")).toBe("ul>li");
    expect(normalizeSelector(".Title")).toBe(".Title");
  });
});

describe("queryAll", () => {
  const doc = parseHtml(PAGE);
  it("finds by tag, class, id, attribute and «inside»", () => {
    expect(queryAll(doc, "h1").length).toBe(1);
    expect(queryAll(doc, ".title").length).toBe(1);
    expect(queryAll(doc, "h1.title").map(textOf)).toEqual(["شيكاتي"]);
    expect(queryAll(doc, "p strong").map(textOf)).toEqual(["بكم"]);
    expect(queryAll(doc, "h1 strong")).toEqual([]);
    expect(queryAll(doc, "img[alt]").length).toBe(1);
    expect(queryAll(doc, "html[dir=rtl]").length).toBe(1);
    expect(queryAll(doc, "a[href=\"about.html\"]").length).toBe(1);
    expect(queryAll(doc, "body").length).toBe(1);
    expect(queryAll(parseHtml("<p>x</p>"), "body")).toEqual([]);   // the parser's own body does not count: the learner did not write it
    expect(queryAll(doc, "p:hover")).toEqual([]);
    expect(queryAll(doc, "")).toEqual([]);
  });
});

describe("the web exercise", () => {
  const config = readWebConfig({
    mode: "task", html: "<h1></h1>", css: "", solution: { html: PAGE, css: CSS },
    goals: [
      { label: "عنوان", check: "element", selector: "h1", text: "شيكاتي" }, { label: "صورة بنص بديل", check: "attribute", selector: "img", name: "alt" },
      { label: "اتجاه", check: "attribute", selector: "html", name: "dir", value: "rtl" }, { label: "لون العنوان", check: "css", selector: "h1", property: "color", value: "#f00" },
      { label: "مربوط", check: "linked" }, { label: "بلا أخطاء", check: "clean" }, { label: "فقرة واحدة", check: "element", selector: "p", min: 1, max: 1 },
    ],
  })!;
  it("reads its config strictly", () => {
    expect(config).not.toBeNull();
    expect(readWebConfig({ mode: "example", html: "<p>x</p>" })).toMatchObject({ mode: "example", fragment: false, height: 260, goals: [] });
    for (const broken of [null, { mode: "example" }, { mode: "example", html: "<p/>", css: 5 }, { mode: "task", html: "", goals: [{ label: "x", check: "clean" }] },
      { mode: "task", html: "", solution: { html: "" }, goals: [{ label: "x", check: "script" }] }, { mode: "example", html: "", height: 5000 },
      { mode: "example", html: "", solution: { html: "", js: "" } }, { mode: "example", html: "", onload: "x" }, { mode: "task", html: "", solution: { html: "" }, goals: [{ label: "x", check: "css", selector: "h1" }] }]) {
      expect(readWebConfig(broken), JSON.stringify(broken)).toBeNull();
    }
  });
  it("ticks each goal when it holds", () => {
    expect(runWebExercise(config, { html: PAGE, css: CSS })).toMatchObject({ goals: [true, true, true, true, true, true, true], done: true, notes: [] });
    expect(runWebExercise(config, { html: "<h1></h1>", css: "" }).goals).toEqual([false, false, false, false, false, true, false]);
  });
  it("a rule in style.css counts only when the page links it; a <style> in the page counts by itself", () => {
    const unlinked = PAGE.replace('<link rel="stylesheet" href="style.css">', "");
    expect(runWebExercise(config, { html: unlinked, css: CSS }).goals[3]).toBe(false);
    expect(runWebExercise(config, { html: unlinked.replace("</head>", "<style>h1 { color: RED }</style></head>"), css: "" }).goals[3]).toBe(true);
    expect(runWebExercise(config, { html: PAGE, css: "h1 { color: blue; }" }).goals[3]).toBe(false);
    expect(runWebExercise(config, { html: PAGE, css: "h1 { color: red; } h1 { color: blue; }" }).goals[3]).toBe(false);   // the last one wins
  });
  it("«بلا أخطاء» falls on an HTML or a CSS error, and the note says where", () => {
    const r = runWebExercise(config, { html: PAGE.replace("</h1>", ""), css: "h1 { color: red;" });
    expect(r.goals[5]).toBe(false);
    expect(messages(r.notes)).toContain("الوسم <h1>");
    expect(messages(r.notes)).toContain("style.css — ");
  });
  it("@media", () => {
    const g = { goals: [{ label: "m", check: "media" as const }], fragment: false };
    expect(runWebExercise(g, { html: PAGE, css: "@media (max-width: 600px) { h1 { font-size: 18px; } }" }).done).toBe(true);
    expect(runWebExercise(g, { html: PAGE, css: "@media (max-width: 600px) { }" }).done).toBe(false);
  });
});

describe("no way out", () => {
  it("the web engines use no eval, network, storage or live DOM", () => {
    for (const f of ["cssParse.ts", "webPreview.ts", "webExercise.ts"]) {
      const src = readFileSync(fileURLToPath(new URL("./" + f, import.meta.url)), "utf8");
      expect(src, f).not.toMatch(/\beval\s*\(|new Function|\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB|\bdocument\.|\bwindow\.|DOMParser|innerHTML|import\s*\(/);
    }
  });
});

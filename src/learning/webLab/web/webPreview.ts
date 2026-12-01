// WL (docs/enterprise-883589-web-languages-plan.md §5) — the web editor: the learner's HTML and CSS → a page that is safe to show.
//
// The page is shown in an <iframe sandbox=""> written from text (srcdoc): NO script runs there, it has an opaque origin (no session,
// no storage), no form is sent and no window opens. On top of that the document itself is cleaned here — defence in depth, never
// the only protection:
//   • script / iframe / object / embed / base / meta http-equiv are removed, and so is every on… attribute and javascript: address;
//   • a policy is written first in <head>: default-src 'none' (styles inline only, images from data: only) — nothing is fetched;
//   • <base target="_blank">: a link keeps its look, and a click on it does nothing (the sandbox allows no new window);
//   • <link rel="stylesheet" href="style.css"> becomes the learner's own style sheet; an image name becomes a picture of the
//     course's small gallery (data:), anything else a placeholder.
// HTML is read with parse5 (plain objects, never the browser's parser on live nodes). Pure: no DOM, no network, no eval.
import { parse, serialize } from "parse5";

export type WebFiles = { html: string; css: string };
export type WebNote = { message: string; line: number; level: "error" | "warn" | "info" };

type Loc = { startLine: number; startOffset: number; endOffset: number; startTag?: { startLine: number }; endTag?: unknown };
export type HtmlNode = {
  nodeName: string; tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: HtmlNode[]; parentNode?: HtmlNode;
  value?: string; content?: HtmlNode; sourceCodeLocation?: Loc | null;
};

export const PREVIEW_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
export const WEB_LIMITS = { htmlBytes: 64 * 1024, cssBytes: 32 * 1024 };

// ── the course's picture gallery: drawn here, served from nowhere ────────────────────────────────────────────────────
const svg = (body: string, bg: string) => "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect width="240" height="160" rx="12" fill="' + bg + '"/>' + body + "</svg>");
export const GALLERY: Readonly<Record<string, string>> = Object.freeze({
  "images/logo.png": svg('<circle cx="120" cy="80" r="46" fill="#ffffff"/><path d="M98 82l15 15 30-34" fill="none" stroke="#1d6fa5" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>', "#1d6fa5"),
  "images/cheque.png": svg('<rect x="30" y="40" width="180" height="80" rx="6" fill="#ffffff" stroke="#8a6d1f" stroke-width="3"/><path d="M46 62h70M46 80h110M46 98h50" stroke="#8a6d1f" stroke-width="5" stroke-linecap="round"/><path d="M150 100c8-10 14 8 22-2s12 4 20-2" fill="none" stroke="#1d3557" stroke-width="3"/>', "#f4e3b1"),
  "images/bank.png": svg('<path d="M120 30l80 34H40z" fill="#ffffff"/><path d="M58 72v44M92 72v44M148 72v44M182 72v44" stroke="#ffffff" stroke-width="14"/><rect x="40" y="118" width="160" height="14" fill="#ffffff"/>', "#2a7f62"),
  "images/person.png": svg('<circle cx="120" cy="62" r="26" fill="#ffffff"/><path d="M70 134c0-30 22-46 50-46s50 16 50 46z" fill="#ffffff"/>', "#7a5ea8"),
  "images/shop.png": svg('<path d="M50 58h140l-12-24H62z" fill="#ffffff"/><rect x="58" y="62" width="124" height="68" fill="#ffffff"/><rect x="104" y="88" width="32" height="42" fill="#c8553d"/>', "#c8553d"),
});
const MISSING_IMAGE = svg('<path d="M70 50l100 60M170 50L70 110" stroke="#9aa3ad" stroke-width="6" stroke-linecap="round"/>', "#e7eaee");

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const REMOVED = new Set(["script", "iframe", "frame", "frameset", "object", "embed", "applet", "base"]);
const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "poster", "data", "background"]);
const KNOWN_TAGS = new Set(("html head body title meta link style h1 h2 h3 h4 h5 h6 p br hr div span a img ul ol li table thead tbody tfoot tr th td caption form label input select option "
  + "textarea button header nav main section article aside footer strong em b i u small mark sub sup pre code blockquote figure figcaption fieldset legend dl dt dd abbr address time q "
  + "cite del ins s colgroup col optgroup datalist output progress meter details summary audio video source canvas svg path circle rect line g center font noscript template script iframe").split(" "));
const OLD_TAGS: Record<string, string> = { center: "text-align: center", font: "color و font-size و font-family", marquee: "CSS", big: "font-size" };

const attr = (n: HtmlNode, name: string): string | undefined => n.attrs?.find(a => a.name === name)?.value;
export const isElement = (n: HtmlNode): boolean => !!n.tagName;
export function walkHtml(node: HtmlNode, visit: (n: HtmlNode) => void): void {
  visit(node);
  for (const c of node.childNodes ?? []) walkHtml(c, visit);
  if (node.content) walkHtml(node.content, visit);
}
export const parseHtml = (html: string): HtmlNode => parse(html, { sourceCodeLocationInfo: true }) as unknown as HtmlNode;
export const textOf = (node: HtmlNode): string => { let out = ""; walkHtml(node, n => { if (n.nodeName === "#text") out += n.value ?? ""; }); return out.replace(/\s+/g, " ").trim(); };

/** The name a style-sheet or image address points at: "./css/style.css" → "style.css". */
const baseName = (address: string) => address.trim().replace(/[?#].*$/, "").replace(/^\.\//, "").split("/").pop()!.toLowerCase();
// a browser drops tabs, line breaks and other control characters inside an address before reading its scheme: so do we
const isDangerousUrl = (v: string) => /^(javascript|vbscript|data:text\/html)/i.test([...v].filter(c => c.charCodeAt(0) > 32).join(""));

/** The document the preview frame shows, and what was changed on the way (said to the learner, never silent). */
export function buildPreview(files: WebFiles): { srcdoc: string; notes: WebNote[] } {
  const notes: WebNote[] = [];
  const said = new Set<string>();
  const note = (level: WebNote["level"], message: string, n?: HtmlNode) => { if (said.has(message)) return; said.add(message); notes.push({ level, message, line: n?.sourceCodeLocation?.startLine ?? 0 }); };
  const doc = parseHtml(files.html.length > WEB_LIMITS.htmlBytes ? "" : files.html);
  if (files.html.length > WEB_LIMITS.htmlBytes) note("error", "الصفحة أكبر من حدّ هذا المحرّر (64KB).");
  const css = files.css.length > WEB_LIMITS.cssBytes ? "" : files.css;
  let linked = false;

  const clean = (parent: HtmlNode) => {
    const kids = parent.childNodes ?? [];
    for (let i = kids.length - 1; i >= 0; i--) {
      const n = kids[i];
      const tag = n.tagName;
      if (!tag) continue;
      if (REMOVED.has(tag) || (tag === "meta" && attr(n, "http-equiv") !== undefined)) {
        note("info", tag === "script" ? "هذا المحرّر لـ HTML و CSS: وسم <script> لا يعمل في المعاينة." : "الوسم <" + tag + (tag === "meta" ? " http-equiv" : "") + "> لا يُعرض في هذه المعاينة.", n);
        kids.splice(i, 1);
        continue;
      }
      if (tag === "link") {
        const rel = (attr(n, "rel") ?? "").toLowerCase(), href = attr(n, "href") ?? "";
        if (rel.split(/\s+/).includes("stylesheet") && baseName(href) === "style.css") {
          linked = true;
          kids.splice(i, 1, { nodeName: "style", tagName: "style", attrs: [], childNodes: [{ nodeName: "#text", value: css }], namespaceURI: "http://www.w3.org/1999/xhtml" } as HtmlNode);
        } else {
          if (rel.split(/\s+/).includes("stylesheet")) note("warn", "ملف التنسيق «" + href + "» غير موجود هنا. ملف التنسيق في هذا المحرّر اسمه style.css.", n);
          kids.splice(i, 1);
        }
        continue;
      }
      n.attrs = (n.attrs ?? []).filter(a => {
        if (/^on/i.test(a.name)) { note("info", "خصائص الأحداث (مثل " + a.name + ") تحتاج JavaScript، وهي لا تعمل في هذه المعاينة.", n); return false; }
        if (a.name === "srcdoc" || a.name === "target") return false;
        if (URL_ATTRS.has(a.name) && isDangerousUrl(a.value)) return false;
        return true;
      });
      if (tag === "img" || (tag === "input" && attr(n, "type") === "image")) {
        const src = n.attrs.find(a => a.name === "src");
        if (src && !/^data:image\//i.test(src.value)) {
          const key = Object.keys(GALLERY).find(k => baseName(k) === baseName(src.value));
          if (key && /(^|\/)images\//i.test(src.value.replace(/^\.\//, "")) ) src.value = GALLERY[key];
          else if (key) { note("warn", "الصورة «" + src.value + "»: الصور في هذا المحرّر داخل المجلّد images، فاكتب images/" + baseName(key) + ".", n); src.value = MISSING_IMAGE; }
          else { note("warn", "الصورة «" + src.value + "» غير موجودة. الصور المتوفّرة: " + Object.keys(GALLERY).join("، ") + ".", n); src.value = MISSING_IMAGE; }
        }
        n.attrs = n.attrs.filter(a => a.name !== "srcset");
      }
      clean(n);
      if (n.content) clean(n.content);
    }
  };
  clean(doc);
  if (css.trim() && !linked) note("warn", "في style.css قواعد، لكن الصفحة لا تربطه. أضف داخل <head>: <link rel=\"stylesheet\" href=\"style.css\">");

  const html = (doc.childNodes ?? []).find(n => n.tagName === "html");
  const head = html?.childNodes?.find(n => n.tagName === "head");
  // A PIECE of HTML (the learner wrote no <html>): the course is in Arabic, so the piece is drawn right-to-left. A whole page keeps
  // exactly the direction its own <html> gives it — writing dir="rtl" is a lesson.
  if (html && !html.sourceCodeLocation) html.attrs = [{ name: "lang", value: "ar" }, { name: "dir", value: "rtl" }];
  if (head) {
    const el = (tag: string, attrs: Record<string, string>): HtmlNode => ({ nodeName: tag, tagName: tag, attrs: Object.entries(attrs).map(([name, value]) => ({ name, value })), childNodes: [], namespaceURI: "http://www.w3.org/1999/xhtml" } as HtmlNode);
    head.childNodes = [
      el("meta", { charset: "utf-8" }),
      el("meta", { "http-equiv": "Content-Security-Policy", content: PREVIEW_POLICY }),
      el("base", { target: "_blank" }),
      ...(head.childNodes ?? []).filter(n => !(n.tagName === "meta" && attr(n, "charset") !== undefined)),
    ];
  }
  const body = serialize({ ...doc, childNodes: (doc.childNodes ?? []).filter(n => n.nodeName !== "#documentType") } as never);
  return { srcdoc: "<!DOCTYPE html>" + body, notes };
}

// ── what a beginner should be told about their HTML ──────────────────────────────────────────────────────────────────
const PARSE_MESSAGES: Record<string, [WebNote["level"], string]> = {
  "duplicate-attribute": ["error", "خاصية مكتوبة مرتين في الوسم نفسه."],
  "eof-in-tag": ["error", "وسم لم يكتمل في آخر الصفحة: ينقصه >."],
  "eof-in-comment": ["error", "تعليق بدأ بـ <!-- ولم يُغلق بـ -->."],
  "missing-end-tag-name": ["error", "«</>» وسم إغلاق بلا اسم."],
  "invalid-first-character-of-tag-name": ["error", "بعد < يأتي اسم الوسم مباشرة (حرف)، بلا مسافة."],
  "missing-attribute-value": ["error", "خاصية كُتب بعدها = بلا قيمة."],
  "missing-whitespace-between-attributes": ["warn", "ضع مسافة بين الخاصية والخاصية التي بعدها."],
  "unexpected-character-in-unquoted-attribute-value": ["warn", "قيمة الخاصية تُكتب بين علامتَي اقتباس: خاصية=\"قيمة\"."],
  "unexpected-character-in-attribute-name": ["warn", "حرف غير متوقّع في اسم خاصية. هل نسيت علامة اقتباس تغلق القيمة السابقة؟"],
  "end-tag-with-attributes": ["warn", "وسم الإغلاق لا يحمل خصائص."],
  "misplaced-doctype": ["warn", "<!DOCTYPE html> يُكتب مرة واحدة، في أول سطر."],
  "eof-in-element-that-can-contain-only-text": ["error", "وسم <style> أو <title> أو <textarea> فُتح ولم يُغلق."],
};

/** `fragment`: a small piece of HTML in an early lesson — the notes about the whole page (DOCTYPE, <title>, …) are not said. */
export function lintHtml(source: string, options: { fragment?: boolean } = {}): WebNote[] {
  const notes: WebNote[] = [];
  const add = (level: WebNote["level"], message: string, line: number) => { if (!notes.some(n => n.message === message && n.line === line)) notes.push({ level, message, line }); };
  const doc = parse(source, {
    sourceCodeLocationInfo: true,
    onParseError: e => {
      const known = PARSE_MESSAGES[e.code];
      if (known) add(known[0], known[1].replace("{src}", source.slice(e.startOffset, e.endOffset) || "الوسم"), e.startLine);
      else if (e.code === "missing-doctype" && !options.fragment) add("warn", "أضف في أول سطر من صفحة HTML: <!DOCTYPE html>", 1);
    },
  }) as unknown as HtmlNode;
  for (const n of tagBalance(source)) add(n.level, n.message, n.line);
  const ids = new Map<string, number>();
  let title = false;
  walkHtml(doc, n => {
    const tag = n.tagName, loc = n.sourceCodeLocation;
    if (!tag || !loc) return;
    const line = loc.startLine;
    if (!KNOWN_TAGS.has(tag) && !tag.includes("-")) add("warn", "الوسم <" + tag + "> ليس من وسوم HTML." + suggestTag(tag), line);
    if (OLD_TAGS[tag]) add("warn", "الوسم <" + tag + "> قديم. اليوم نستعمل CSS بدلًا منه (" + OLD_TAGS[tag] + ").", line);
    if (tag === "img" && attr(n, "alt") === undefined) add("warn", "الصورة <img> ينقصها alt: نصّ يصف الصورة لمن لا يراها.", line);
    if (tag === "img" && attr(n, "src") === undefined) add("error", "الصورة <img> ينقصها src: عنوان ملف الصورة.", line);
    if (tag === "a" && attr(n, "href") === undefined) add("warn", "الرابط <a> ينقصه href: العنوان الذي يذهب إليه.", line);
    if (tag === "title") title = true;
    const id = attr(n, "id");
    if (id) { if (ids.has(id)) add("warn", "المعرّف id=\"" + id + "\" مكرّر (السطر " + ids.get(id) + " والسطر " + line + "). كل id يظهر مرة واحدة في الصفحة.", line); else ids.set(id, line); }
    if ((tag === "input" || tag === "select" || tag === "textarea") && attr(n, "type") !== "hidden" && attr(n, "type") !== "submit" && attr(n, "type") !== "button") {
      const idv = attr(n, "id");
      let labelled = attr(n, "aria-label") !== undefined;
      for (let p = n.parentNode; p && !labelled; p = p.parentNode) if (p.tagName === "label") labelled = true;
      if (!labelled && idv) walkHtml(doc, m => { if (m.tagName === "label" && attr(m, "for") === idv) labelled = true; });
      if (!labelled) add("warn", "حقل الإدخال <" + tag + "> بلا <label>: المستخدم لا يعرف ماذا يكتب فيه.", line);
    }
  });
  if (!options.fragment) {
    const html = (doc.childNodes ?? []).find(n => n.tagName === "html");
    const present = (tag: string) => !!html?.childNodes?.find(n => n.tagName === tag)?.sourceCodeLocation;
    if (!html?.sourceCodeLocation) add("warn", "الصفحة ينقصها الوسم <html> الذي يحوي كل شيء.", 1);
    else {
      if (!present("head")) add("warn", "الصفحة ينقصها <head> (فيه العنوان <title> ومعلومات الصفحة).", 1);
      if (!present("body")) add("warn", "الصفحة ينقصها <body> (فيه كل ما يظهر على الشاشة).", 1);
      if (present("head") && !title) add("warn", "الصفحة ينقصها <title> داخل <head>: العنوان الذي يظهر في علامة التبويب في المتصفّح.", 1);
    }
  }
  return notes.sort((a, b) => a.line - b.line);
}
/**
 * Every tag that is opened is closed, in the reverse order — checked on the TEXT, as a beginner is taught to write it. (A browser
 * repairs such mistakes silently, each in its own way; the learner should hear about them instead.)
 */
function tagBalance(source: string): WebNote[] {
  const out: WebNote[] = [];
  const stack: { tag: string; line: number }[] = [];
  const lineAt = (at: number) => { let n = 1; for (let k = 0; k < at; k++) if (source[k] === "\n") n++; return n; };
  const re = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<!(?:[^>"']|"[^"]*"|'[^']*')*>|<(\/?)([A-Za-z][A-Za-z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    if (!m[2]) continue;
    const tag = m[2].toLowerCase(), line = lineAt(m.index);
    if (!m[1]) {
      if (VOID.has(tag) || /\/\s*$/.test(m[3])) continue;
      stack.push({ tag, line });
      if (tag === "script" || tag === "style" || tag === "textarea" || tag === "title") {   // their content is text, not tags
        const end = new RegExp("</" + tag + "\\s*>", "i").exec(source.slice(re.lastIndex));
        if (!end) break;
        re.lastIndex += end.index;
      }
      continue;
    }
    if (VOID.has(tag)) { out.push({ level: "warn", message: "الوسم <" + tag + "> لا يُغلق: ليس له محتوى، فلا يُكتب </" + tag + ">.", line }); continue; }
    const at = stack.map(s => s.tag).lastIndexOf(tag);
    if (at < 0) { out.push({ level: "error", message: "وسم إغلاق </" + tag + "> بلا وسم مفتوح يطابقه.", line }); continue; }
    for (const open of stack.splice(at).slice(1)) out.push({ level: "error", message: "الوسم <" + open.tag + "> (السطر " + open.line + ") لم يُغلق قبل </" + tag + ">: الوسوم تُغلق بعكس ترتيب فتحها.", line: open.line });
  }
  for (const open of stack) out.push({ level: "error", message: "الوسم <" + open.tag + "> (السطر " + open.line + ") لم يُغلق. أضف </" + open.tag + ">.", line: open.line });
  return out;
}
function suggestTag(tag: string): string {
  let best = "", bestD = tag.length >= 5 ? 3 : 2;
  for (const o of KNOWN_TAGS) {
    if (Math.abs(o.length - tag.length) > 1) continue;
    const row = Array.from({ length: o.length + 1 }, (_, i) => i);
    for (let i = 1; i <= tag.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= o.length; j++) { const cur = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (tag[i - 1] === o[j - 1] ? 0 : 1)); prev = cur; }
    }
    if (row[o.length] < bestD) { bestD = row[o.length]; best = o; }
  }
  return best ? " هل قصدت <" + best + ">؟" : "";
}

// ── finding elements (for the exercises' goals) ──────────────────────────────────────────────────────────────────────
type Simple = { tag?: string; id?: string; classes: string[]; attrs: { name: string; value?: string }[] };
function parseSimple(part: string): Simple | null {
  const m = /^([a-zA-Z][a-zA-Z0-9]*|\*)?((?:[.#][A-Za-z0-9_؀-ۿ-]+|\[[a-zA-Z-]+(?:=(?:"[^"]*"|'[^']*'|[^\]]*))?\])*)$/.exec(part);
  if (!m) return null;
  const out: Simple = { tag: m[1] && m[1] !== "*" ? m[1].toLowerCase() : undefined, classes: [], attrs: [] };
  for (const piece of m[2].match(/[.#][A-Za-z0-9_؀-ۿ-]+|\[[^\]]+\]/g) ?? []) {
    if (piece[0] === ".") out.classes.push(piece.slice(1));
    else if (piece[0] === "#") out.id = piece.slice(1);
    else { const [name, ...rest] = piece.slice(1, -1).split("="); out.attrs.push({ name: name.toLowerCase(), value: rest.length ? rest.join("=").replace(/^["']|["']$/g, "") : undefined }); }
  }
  return out;
}
const matches = (n: HtmlNode, s: Simple): boolean =>
  !!n.tagName && (!s.tag || n.tagName === s.tag) && (!s.id || attr(n, "id") === s.id)
  && s.classes.every(c => (attr(n, "class") ?? "").split(/\s+/).includes(c))
  && s.attrs.every(a => { const v = attr(n, a.name); return v !== undefined && (a.value === undefined || v.trim().toLowerCase() === a.value.trim().toLowerCase()); });

/**
 * Elements matching a SMALL selector: tag, .class, #id, [attr], [attr=value], and «a b» (b anywhere inside a). Only elements the
 * learner WROTE count (the html / head / body the parser adds by itself do not). An unreadable selector matches nothing.
 */
export function queryAll(doc: HtmlNode, selector: string): HtmlNode[] {
  const chain = selector.trim().split(/\s+/).map(part => (part ? parseSimple(part) : null));
  if (!chain.length || chain.some(s => !s)) return [];
  const out: HtmlNode[] = [];
  walkHtml(doc, n => {
    if (!n.tagName || !n.sourceCodeLocation || !matches(n, chain[chain.length - 1]!)) return;
    let k = chain.length - 2;
    for (let p = n.parentNode; p && k >= 0; p = p.parentNode) if (matches(p, chain[k]!)) k--;
    if (k < 0) out.push(n);
  });
  return out;
}
/** The text of every <style> the learner wrote in the page. */
export function inlineStyles(doc: HtmlNode): string {
  let out = "";
  walkHtml(doc, n => { if (n.tagName === "style" && n.sourceCodeLocation) out += (n.childNodes ?? []).map(c => c.value ?? "").join("") + "\n"; });
  return out;
}
/** Whether the page links the editor's style sheet. */
export const linksStyleSheet = (doc: HtmlNode): boolean => queryAll(doc, "link").some(n => (attr(n, "rel") ?? "").toLowerCase().split(/\s+/).includes("stylesheet") && baseName(attr(n, "href") ?? "") === "style.css");
export const attributeOf = attr;

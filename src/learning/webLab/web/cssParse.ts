// WL (docs/enterprise-883589-web-languages-plan.md §5) — a small CSS reader for the web editor.
//
// The BROWSER draws the page; this reader never computes a layout. It exists for two things: telling a beginner, in Arabic and with
// the line, what is wrong in their style sheet (a missing brace or semicolon, an unknown property, a length without a unit), and
// letting an exercise check «the rule for h1 sets color». Pure: no DOM, no network, no eval.

export type CssDeclaration = { property: string; value: string; line: number };
export type CssRule = { selectors: string[]; declarations: CssDeclaration[]; media?: string; line: number };
export type CssIssue = { message: string; line: number; level: "error" | "warn" };
export type CssSheet = { rules: CssRule[]; issues: CssIssue[] };

// The properties this course uses or a beginner is likely to try. Anything else is said to be unknown (a warning, never an error).
const PROPERTIES = ("color background background-color background-image background-size background-position background-repeat opacity "
  + "font font-family font-size font-weight font-style line-height letter-spacing word-spacing text-align text-decoration text-transform text-indent text-shadow direction white-space vertical-align "
  + "width height min-width max-width min-height max-height margin margin-top margin-right margin-bottom margin-left padding padding-top padding-right padding-bottom padding-left "
  + "border border-width border-style border-color border-top border-right border-bottom border-left border-radius border-collapse border-spacing outline box-sizing box-shadow "
  + "display position top right bottom left float clear overflow overflow-x overflow-y z-index visibility cursor "
  + "flex flex-direction flex-wrap flex-grow flex-shrink flex-basis justify-content align-items align-self align-content gap row-gap column-gap order "
  + "list-style list-style-type list-style-position table-layout caption-side text-overflow transition "
  + "margin-inline margin-inline-start margin-inline-end padding-inline padding-inline-start padding-inline-end margin-block padding-block inset object-fit").split(" ");
const COLOR_PROPERTIES = new Set(["color", "background-color", "border-color"]);
const LENGTH_PROPERTIES = new Set(["width", "height", "min-width", "max-width", "min-height", "max-height", "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding", "padding-top", "padding-right", "padding-bottom", "padding-left", "font-size", "border-width", "border-radius", "gap", "top", "right", "bottom", "left", "letter-spacing", "text-indent"]);
export const NAMED_COLORS: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080", pink: "#ffc0cb", brown: "#a52a2a",
  gray: "#808080", grey: "#808080", silver: "#c0c0c0", gold: "#ffd700", navy: "#000080", teal: "#008080", maroon: "#800000", olive: "#808000", lime: "#00ff00", aqua: "#00ffff", cyan: "#00ffff",
  fuchsia: "#ff00ff", magenta: "#ff00ff", lightgray: "#d3d3d3", lightgrey: "#d3d3d3", darkgray: "#a9a9a9", darkgrey: "#a9a9a9", lightblue: "#add8e6", darkblue: "#00008b", lightgreen: "#90ee90",
  darkgreen: "#006400", darkred: "#8b0000", skyblue: "#87ceeb", steelblue: "#4682b4", royalblue: "#4169e1", tomato: "#ff6347", crimson: "#dc143c", coral: "#ff7f50", salmon: "#fa8072",
  khaki: "#f0e68c", beige: "#f5f5dc", ivory: "#fffff0", whitesmoke: "#f5f5f5", gainsboro: "#dcdcdc", slategray: "#708090", dimgray: "#696969", indigo: "#4b0082", violet: "#ee82ee",
  turquoise: "#40e0d0", seagreen: "#2e8b57", forestgreen: "#228b22", firebrick: "#b22222", chocolate: "#d2691e", tan: "#d2b48c", lavender: "#e6e6fa", aliceblue: "#f0f8ff", honeydew: "#f0fff0",
  mintcream: "#f5fffa", lightyellow: "#ffffe0", wheat: "#f5deb3", darkorange: "#ff8c00", dodgerblue: "#1e90ff", midnightblue: "#191970", darkslategray: "#2f4f4f", lightcoral: "#f08080",
};
const COLOR_WORDS = new Set(["transparent", "inherit", "initial", "unset", "currentcolor"]);

function near(word: string, options: readonly string[]): string {
  let best = "", bestD = 3;
  for (const o of options) {
    if (Math.abs(o.length - word.length) > 2) continue;
    const row = Array.from({ length: o.length + 1 }, (_, i) => i);
    for (let i = 1; i <= word.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= o.length; j++) { const cur = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (word[i - 1] === o[j - 1] ? 0 : 1)); prev = cur; }
    }
    if (row[o.length] < bestD) { bestD = row[o.length]; best = o; }
  }
  return best ? " هل قصدت «" + best + "»؟" : "";
}

const isColor = (v: string): boolean => {
  const t = v.trim().toLowerCase();
  return /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(t) || /^(rgb|rgba|hsl|hsla)\(.+\)$/.test(t) || COLOR_WORDS.has(t) || Object.prototype.hasOwnProperty.call(NAMED_COLORS, t);
};

/** A value in one spelling, so «red», «#F00» and «#ff0000» are the same answer. */
export function normalizeCssValue(value: string): string {
  let t = value.trim().toLowerCase().replace(/\s*!important$/, "").replace(/\s+/g, " ").replace(/\s*,\s*/g, ",").replace(/["']/g, "");
  t = t.split(" ").map(part => {
    if (Object.prototype.hasOwnProperty.call(NAMED_COLORS, part)) return NAMED_COLORS[part];
    if (/^#[0-9a-f]{3}$/.test(part)) return "#" + [...part.slice(1)].map(c => c + c).join("");
    if (/^0(px|em|rem|%|pt)$/.test(part)) return "0";
    return part;
  }).join(" ");
  return t;
}
export const normalizeSelector = (s: string): string => s.trim().replace(/\s+/g, " ").replace(/\s*([>+~,])\s*/g, "$1").replace(/(^|[\s>+~,])([A-Za-z][A-Za-z0-9]*)/g, (_, a: string, b: string) => a + b.toLowerCase());

export function parseCss(source: string): CssSheet {
  // comments become blanks (line breaks kept, so line numbers stay true)
  let unclosedComment = -1;
  const text = source.replace(/\/\*[\s\S]*?(\*\/|$)/g, (m, end: string, at: number) => { if (!end) unclosedComment = at; return m.replace(/[^\n]/g, " "); });
  const rules: CssRule[] = [];
  const issues: CssIssue[] = [];
  const lineAt = (at: number) => { let n = 1; for (let k = 0; k < at && k < text.length; k++) if (text[k] === "\n") n++; return n; };
  const issue = (level: CssIssue["level"], message: string, at: number) => { issues.push({ level, message, line: lineAt(at) }); };
  if (unclosedComment >= 0) issue("error", "تعليق بدأ بـ /* ولم يُغلق بـ */.", unclosedComment);

  /** The index of the character `ch` at depth 0 from `from`, skipping strings and (…); -1 when absent. */
  const find = (chars: string, from: number, to = text.length): number => {
    let depth = 0;
    for (let k = from; k < to; k++) {
      const c = text[k];
      if (c === '"' || c === "'") { const end = text.indexOf(c, k + 1); if (end < 0 || end >= to) return -1; k = end; continue; }
      if (c === "(") depth++;
      else if (c === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && chars.includes(c)) return k;
    }
    return -1;
  };

  function declarations(from: number, to: number, into: CssDeclaration[]) {
    let at = from;
    while (at < to) {
      let end = find(";", at, to);
      if (end < 0) end = to;
      const raw = text.slice(at, end);
      const startAt = at + (raw.length - raw.trimStart().length);
      const piece = raw.trim();
      at = end + 1;
      if (!piece) continue;
      const colon = piece.indexOf(":");
      if (colon < 0) {
        issue("error", piece.includes("=") ? "«" + piece.slice(0, 30) + "»: في CSS نكتب الخاصية ثم : ثم القيمة، لا =." : "«" + piece.slice(0, 30) + "» ليست خاصية كاملة. الشكل: خاصية: قيمة;", startAt);
        continue;
      }
      const property = piece.slice(0, colon).trim().toLowerCase();
      let value = piece.slice(colon + 1).trim();
      // «color: red⏎ font-size: 20px» — a second property swallowed by a missing semicolon
      const swallowed = /\n\s*[a-z-]+\s*:/i.exec(value);
      if (swallowed) {
        issue("error", "ينقص ; في نهاية السطر " + lineAt(startAt) + " (بعد قيمة «" + property + "»). كل خاصية تنتهي بـ ;", startAt);
        value = value.slice(0, swallowed.index).trim();
      }
      if (!/^-{0,2}[a-z][a-z0-9-]*$/.test(property)) { issue("error", "«" + property.slice(0, 30) + "» ليس اسم خاصية.", startAt); continue; }
      if (!value) { issue("error", "الخاصية «" + property + "» بلا قيمة.", startAt); continue; }
      if (!property.startsWith("-") && !PROPERTIES.includes(property)) issue("warn", "الخاصية «" + property + "» غير معروفة في هذا المحرّر." + near(property, PROPERTIES), startAt);
      else if (COLOR_PROPERTIES.has(property) && !isColor(value.replace(/\s*!important$/i, ""))) issue("warn", "«" + value + "» ليس لونًا معروفًا (مثال: red أو #ff0000)." + near(value.toLowerCase(), Object.keys(NAMED_COLORS)), startAt);
      else if (LENGTH_PROPERTIES.has(property) && value.split(/\s+/).some(p => /^-?\d*\.?\d+$/.test(p) && Number(p) !== 0)) issue("warn", "القيمة «" + value + "» تحتاج وحدة: اكتب مثلًا " + value.split(/\s+/)[0] + "px (أو % أو em).", startAt);
      into.push({ property, value, line: lineAt(startAt) });
    }
  }

  function block(from: number, to: number, media?: string) {
    let at = from;
    while (at < to) {
      const rest = text.slice(at, to);
      if (!rest.trim()) return;
      at += rest.length - rest.trimStart().length;
      const open = find("{", at, to);
      const semi = find(";", at, to);
      if (text[at] === "}") { issue("error", "قوس } زائد: لا يوجد { يقابله.", at); at++; continue; }
      if (text[at] === "@" && semi >= 0 && (open < 0 || semi < open)) {
        issue("warn", "«" + text.slice(at, semi).trim().split(/\s/)[0] + "» غير مدعوم في هذا المحرّر (الملفات الخارجية لا تُحمَّل).", at);
        at = semi + 1;
        continue;
      }
      if (open < 0) {
        issue("error", "«" + text.slice(at, to).trim().slice(0, 30) + "»: محدّد بلا { }. الشكل: المحدّد { خاصية: قيمة; }", at);
        return;
      }
      const prelude = text.slice(at, open).trim();
      // the matching }
      let depth = 1, close = -1;
      for (let k = open + 1; k < to; k++) {
        const c = text[k];
        if (c === '"' || c === "'") { const end = text.indexOf(c, k + 1); if (end < 0) break; k = end; continue; }
        if (c === "{") depth++;
        else if (c === "}") { depth--; if (depth === 0) { close = k; break; } }
      }
      if (close < 0) {
        issue("error", "القوس { في السطر " + lineAt(open) + " لم يُغلق بـ }.", open);
        close = to;
      }
      if (prelude.startsWith("@")) {
        if (/^@media\b/i.test(prelude)) {
          if (media) issue("warn", "@media داخل @media: خارج مواضيع هذه المادة.", at);
          block(open + 1, close, prelude.replace(/^@media\s*/i, "").trim());
        }
      } else {
        const inner = text.slice(open + 1, close);
        const nested = inner.indexOf("{");
        if (nested >= 0) {
          issue("error", "بدأت قاعدة جديدة قبل إغلاق القاعدة «" + prelude.slice(0, 20) + "» (السطر " + lineAt(open) + "). هل نسيت } ؟", open + 1 + nested);
          const cut = inner.lastIndexOf("\n", nested);
          const rule: CssRule = { selectors: prelude.split(",").map(normalizeSelector).filter(Boolean), declarations: [], media, line: lineAt(at) };
          declarations(open + 1, open + 1 + Math.max(0, cut), rule.declarations);
          rules.push(rule);
          block(open + 1 + Math.max(0, cut), close, media);
        } else {
          if (!prelude) issue("error", "قاعدة بلا محدّد قبل {. اكتب ما تريد تنسيقه، مثل h1 أو .box.", open);
          const rule: CssRule = { selectors: prelude.split(",").map(normalizeSelector).filter(Boolean), declarations: [], media, line: lineAt(at) };
          declarations(open + 1, close, rule.declarations);
          rules.push(rule);
        }
      }
      at = close + 1;
    }
  }
  block(0, text.length);
  return { rules, issues: issues.sort((a, b) => a.line - b.line) };
}

/** The declarations of `property` in rules whose selector list has exactly `selector` (later ones last). */
export function declarationsFor(sheet: CssSheet, selector: string, property: string): CssDeclaration[] {
  const want = normalizeSelector(selector), prop = property.toLowerCase();
  return sheet.rules.filter(r => r.selectors.includes(want)).flatMap(r => r.declarations.filter(d => d.property === prop));
}

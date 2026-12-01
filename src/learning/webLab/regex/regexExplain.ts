// WL-R (docs/enterprise-883589-web-languages-plan.md §18) — «شرح التعبير»: a pattern the simulator has read, explained piece by piece
// in Arabic (what each piece accepts, and how many times). Presentation only: it reads the parsed pieces and their own text; what a
// value matches is decided by regexEngine.ts alone.
import type { RegexNode } from "./regexEngine";

/** One explained piece: its text in the pattern, what it means, and its inner pieces (a group, the options of «|»). */
export type RegexPiece = { code: string; text: string; children?: RegexPiece[] };

const ESCAPES: Record<string, string> = {
  "\\d": "رقم واحد (0–9)", "\\D": "حرف واحد ليس رقمًا", "\\w": "حرف إنجليزي أو رقم أو _", "\\W": "حرف واحد ليس حرفًا إنجليزيًا ولا رقمًا ولا _",
  "\\s": "مسافة (أو Tab)", "\\S": "أي حرف ليس مسافة", "\\t": "Tab", "\\n": "سطر جديد", "\\r": "رجوع السطر",
};
const KNOWN_CLASSES: Record<string, string> = {
  "[0-9]": "رقم واحد (0–9)", "[a-z]": "حرف إنجليزي صغير", "[A-Z]": "حرف إنجليزي كبير", "[A-Za-z]": "حرف إنجليزي", "[a-zA-Z]": "حرف إنجليزي",
  "[A-Za-z0-9]": "حرف إنجليزي أو رقم", "[a-zA-Z0-9]": "حرف إنجليزي أو رقم", "[ء-ي]": "حرف عربي", "[ء-ي ]": "حرف عربي أو مسافة",
};

/** The members of a class's inner text, in words: «من a إلى z»، «رقم»، «.» … */
function classMembers(inner: string): string {
  const out: string[] = [];
  for (let i = 0; i < inner.length; i++) {
    let c = inner[i];
    if (c === "\\" && i + 1 < inner.length) {
      const e = "\\" + inner[i + 1];
      i++;
      if (ESCAPES[e]) { out.push(ESCAPES[e]); continue; }
      c = inner[i];
    }
    if (inner[i + 1] === "-" && i + 2 < inner.length) {
      let hi = inner[i + 2];
      let skip = 2;
      if (hi === "\\" && i + 3 < inner.length) { hi = inner[i + 3]; skip = 3; }
      out.push("من «" + c + "» إلى «" + hi + "»");
      i += skip;
      continue;
    }
    out.push(c === " " ? "مسافة" : "«" + c + "»");
  }
  return out.join("، ");
}

function describeChar(src: string): string {
  if (src === ".") return "أي حرف واحد";
  if (ESCAPES[src]) return ESCAPES[src];
  if (src.startsWith("\\u")) return "الحرف «" + String.fromCharCode(parseInt(src.slice(2), 16)) + "»";
  if (src.startsWith("[")) {
    if (KNOWN_CLASSES[src]) return KNOWN_CLASSES[src];
    const negate = src[1] === "^";
    const inner = src.slice(negate ? 2 : 1, -1);
    return (negate ? "حرف واحد ليس من: " : "حرف واحد من: ") + classMembers(inner);
  }
  const lit = src.startsWith("\\") ? src.slice(1) : src;
  return lit === " " ? "مسافة" : "الحرف «" + lit + "» نفسه";
}

function times(min: number, max: number, lazy: boolean): string {
  let t: string;
  if (min === 0 && max === 1) t = "اختياري (مرة واحدة أو لا شيء)";
  else if (min === 0 && max === Infinity) t = "صفر مرة أو أكثر";
  else if (min === 1 && max === Infinity) t = "مرة أو أكثر";
  else if (max === Infinity) t = min + " مرات أو أكثر";
  else if (min === max) t = "بالضبط " + min + (min === 1 ? " مرة" : min === 2 ? " مرتين" : " مرات");
  else t = "من " + min + " إلى " + max + " مرات";
  return t + (lazy ? "، أقل ما يمكن" : "");
}

/** A plain character (a literal or an escaped symbol): such neighbours are merged into one «النص …» line. */
const isPlain = (n: RegexNode): n is RegexNode & { t: "char" } =>
  n.t === "char" && !!n.src && n.src !== "." && !n.src.startsWith("[") && !ESCAPES[n.src] && !n.src.startsWith("\\u");
const plainText = (src: string) => (src.startsWith("\\") ? src.slice(1) : src);

function piece(n: RegexNode): RegexPiece {
  const code = n.src ?? "";
  switch (n.t) {
    case "start": return { code, text: "بداية القيمة: لا شيء قبلها" };
    case "end": return { code, text: "نهاية القيمة: لا شيء بعدها" };
    case "boundary": return { code, text: n.not ? "ليس حدّ كلمة" : "حدّ كلمة (بداية كلمة أو نهايتها)" };
    case "char": return { code, text: describeChar(code) };
    case "repeat": {
      const inner = n.body.t === "group" ? "المجموعة" : n.body.t === "char" ? describeChar(n.body.src ?? "") : "ما قبله";
      const p: RegexPiece = { code, text: inner + " — " + times(n.min, n.max, n.lazy) };
      if (n.body.t === "group") p.children = explainNode(n.body.body);
      return p;
    }
    case "group": return { code, text: "مجموعة", children: explainNode(n.body) };
    case "alt": return { code, text: "واحد من " + n.options.length + " بدائل", children: n.options.map(o => ({ code: o.src ?? "", text: o.src ? "البديل" : "لا شيء (فارغ)", children: o.src ? explainNode(o) : undefined })) };
    case "seq": return { code, text: "تسلسل", children: explainNode(n) };
  }
}

/** The pieces of a node, in order. A sequence is opened; neighbouring plain characters become one «النص «abc» كما هو». */
function explainNode(n: RegexNode): RegexPiece[] {
  const items = n.t === "seq" ? n.items : [n];
  const out: RegexPiece[] = [];
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    if (isPlain(it)) {
      let code = it.src!, text = plainText(it.src!);
      while (k + 1 < items.length && isPlain(items[k + 1])) { k++; code += items[k].src; text += plainText(items[k].src!); }
      if (text.length > 1) { out.push({ code, text: "النص «" + text + "» كما هو" }); continue; }
    }
    out.push(piece(it));
  }
  return out;
}

/** The whole pattern, explained; [] for an empty pattern. */
export function explainRegex(root: RegexNode): RegexPiece[] {
  return root.t === "seq" && root.items.length === 0 ? [] : explainNode(root);
}

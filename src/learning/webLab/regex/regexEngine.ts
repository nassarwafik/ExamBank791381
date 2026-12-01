// WL-V (docs/enterprise-883589-web-languages-plan.md §17) — the regular-expression engine of the «محاكي Regex».
//
// The learner types a pattern; this file reads it with its OWN closed grammar (never `new RegExp(…)` on what was typed) and matches it
// by backtracking with a STEP BUDGET. Why not the browser's RegExp: a pattern such as `(a+)+$` on a short value makes it backtrack for
// minutes and freezes the page (ReDoS); here the same pattern stops at the budget with an Arabic message instead.
//
// The subset is what the lessons teach, with the meaning it has in JavaScript / an HTML `pattern` (and in C# for these pieces):
//   literals · `.` · classes `[a-z0-9]`, `[^…]` · `\d \D \w \W \s \S \b \B` · escapes `\. \- \\ \/ \t \n \uXXXX` · groups `( )`, `(?: )`
//   · alternation `|` · quantifiers `* + ? {n} {n,} {n,m}` (and their lazy forms `*?` …) · anchors `^ $` (the whole value).
// Not supported (an Arabic message says so): look-around, back-references, named groups, flags.

export type RegexError = { message: string; at: number };
type CharTest = (c: string) => boolean;
/** A piece of the pattern. `src` = its own text in the pattern (for «شرح التعبير»). */
export type RegexNode = Node;
type Node = (
  | { t: "char"; test: CharTest }
  | { t: "seq"; items: Node[] }
  | { t: "alt"; options: Node[] }
  | { t: "group"; body: Node }
  | { t: "repeat"; body: Node; min: number; max: number; lazy: boolean }
  | { t: "start" } | { t: "end" } | { t: "boundary"; not: boolean }
) & { src?: string };

export const REGEX_PATTERN_MAX = 200;
export const REGEX_VALUE_MAX = 120;
/** Steps one value may take (every node visit is one step). Plenty for every lesson pattern; a runaway pattern stops here. */
export const REGEX_STEP_BUDGET = 200_000;

const isDigit: CharTest = c => c >= "0" && c <= "9";
const isWord: CharTest = c => /^[A-Za-z0-9_]$/.test(c);
const isSpace: CharTest = c => /^\s$/.test(c);
const not = (f: CharTest): CharTest => c => !f(c);
const CLASS_ESCAPES: Record<string, CharTest> = { d: isDigit, D: not(isDigit), w: isWord, W: not(isWord), s: isSpace, S: not(isSpace) };
const LITERAL_ESCAPES: Record<string, string> = { t: "\t", n: "\n", r: "\r" };
const UNSUPPORTED = "هذا الجزء غير مدعوم في المحاكي (المدعوم: الأحرف، . و [ ] و \\d \\w \\s و ( ) و | و * + ? { } و ^ $).";

class Fail extends Error { at: number; constructor(at: number, message: string) { super(message); this.at = at; } }

/** Reads a pattern; null + an Arabic error (with its place) when it is not a pattern this simulator understands. */
export function parseRegex(source: string): { ok: true; node: Node } | { ok: false; error: RegexError } {
  let i = 0;
  const peek = () => source[i];
  const fail = (message: string, at = i): never => { throw new Fail(at, message); };

  function escapeAt(inClass: boolean): CharTest | string {
    const at = i;
    i++;   // the backslash
    const c = source[i];
    if (c === undefined) fail("الشرطة المائلة \\ في آخر التعبير وحدها. بعدها يأتي حرف، مثل \\d أو \\.", at);
    i++;
    if (CLASS_ESCAPES[c]) return CLASS_ESCAPES[c];
    if (LITERAL_ESCAPES[c]) return LITERAL_ESCAPES[c];
    if (c === "u") {
      const hex = source.slice(i, i + 4);
      if (!/^[0-9A-Fa-f]{4}$/.test(hex)) fail("بعد \\u تأتي أربع خانات ست عشرية، مثل \\u0627.", at);
      i += 4;
      return String.fromCharCode(parseInt(hex, 16));
    }
    if (/[1-9]/.test(c) || c === "k") fail("الإحالة إلى مجموعة سابقة (\\1) غير مدعومة في المحاكي.", at);
    if (!inClass && (c === "b" || c === "B")) return c;   // handled by the caller (a boundary, not a character)
    if (/[A-Za-z0-9]/.test(c)) fail("\\" + c + " غير معروف في المحاكي. المعروف: \\d \\D \\w \\W \\s \\S \\b، أو \\ قبل رمز ليُقرأ كما هو (مثل \\.).", at);
    return c;   // \. \- \\ \/ \( … : the symbol itself
  }

  function readClass(): Node {
    const open = i;
    i++;   // [
    let negate = false;
    if (peek() === "^") { negate = true; i++; }
    const tests: CharTest[] = [];
    let first = true;
    for (;;) {
      const c = peek();
      if (c === undefined) fail("القوس [ لم يُغلق. أضف ] في نهاية مجموعة الأحرف.", open);
      if (c === "]" && !first) { i++; break; }
      first = false;
      let lo: CharTest | string;
      if (c === "\\") lo = escapeAt(true);
      else { lo = c; i++; }
      if (typeof lo === "string" && peek() === "-" && source[i + 1] !== undefined && source[i + 1] !== "]") {
        const dash = i;
        i++;
        let hi: CharTest | string;
        if (peek() === "\\") hi = escapeAt(true);
        else { hi = peek(); i++; }
        if (typeof hi !== "string") fail("المجال في [ ] يكون بين حرفين، مثل [a-z] أو [0-9].", dash);
        const from = lo, to = hi as string;
        if (from > to) fail("المجال [" + from + "-" + to + "] مقلوب: الحرف الأول يجب أن يسبق الثاني، مثل [0-9] لا [9-0].", dash);
        tests.push(ch => ch >= from && ch <= to);
      } else if (typeof lo === "string") { const ch0 = lo; tests.push(ch => ch === ch0); }
      else tests.push(lo);
    }
    const any: CharTest = ch => tests.some(t => t(ch));
    return { t: "char", test: negate ? ch => !any(ch) : any };
  }

  const mark = <N extends Node>(n: N, start: number): N => { n.src = source.slice(start, i); return n; };

  function readAtom(): Node | null {
    const start = i;
    const n = readAtomRaw();
    return n && mark(n, start);
  }

  function readAtomRaw(): Node | null {
    const c = peek();
    if (c === undefined) return null;   // the end of the pattern
    switch (c) {
      case "(": {
        const open = i;
        i++;
        if (peek() === "?") {
          if (source[i + 1] === ":") i += 2;
          else fail(source[i + 1] === "=" || source[i + 1] === "!" || source[i + 1] === "<" ? "النظر إلى الأمام أو الخلف (?= ?! ?<) غير مدعوم في المحاكي." : UNSUPPORTED, open);
        }
        const body = readAlt();
        if (peek() !== ")") fail("القوس ( لم يُغلق. أضف ) في المكان المناسب.", open);
        i++;
        return { t: "group", body };
      }
      case ")": return null;
      case "|": return null;
      case "[": return readClass();
      case ".": i++; return { t: "char", test: ch => ch !== "\n" };
      case "^": i++; return { t: "start" };
      case "$": i++; return { t: "end" };
      case "*": case "+": case "?": return fail("الرمز " + c + " يكرّر ما قبله، لكن لا شيء قبله هنا. ضع قبله حرفًا أو مجموعة، مثل [0-9]" + c + ".");
      case "{": if (/^\{\d+(,\d*)?\}/.test(source.slice(i))) fail("التكرار { } يأتي بعد شيء يُكرَّر، مثل [0-9]{9}."); i++; return { t: "char", test: ch => ch === "{" };
      case "]": case "}": i++; return { t: "char", test: ch => ch === c };
      case "\\": {
        const e = escapeAt(false);
        if (e === "b" || e === "B") return { t: "boundary", not: e === "B" };
        if (typeof e === "string") return { t: "char", test: ch => ch === e };
        return { t: "char", test: e };
      }
      default: i++; return { t: "char", test: ch => ch === c };
    }
  }

  function readQuantified(): Node | null {
    const at = i;
    const atom = readAtom();
    if (!atom) return null;
    let min = -1, max = -1;
    const q = peek();
    if (q === "*") { min = 0; max = Infinity; i++; }
    else if (q === "+") { min = 1; max = Infinity; i++; }
    else if (q === "?") { min = 0; max = 1; i++; }
    else if (q === "{") {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(i));
      if (m) {
        min = Number(m[1]);
        max = m[2] === undefined ? min : m[3] === "" ? Infinity : Number(m[3]);
        if (min > 1000 || (max !== Infinity && max > 1000)) fail("العدد في { } كبير جدًا للمحاكي (حتى 1000).");
        if (max < min) fail("في {" + m[1] + "," + m[3] + "} الحدّ الأدنى أكبر من الأعلى.");
        i += m[0].length;
      }
    }
    if (min < 0) return atom;
    const repeatStart = at;
    if (atom.t === "start" || atom.t === "end" || atom.t === "boundary") fail("لا معنى لتكرار ^ أو $ أو \\b.", at);
    let lazy = false;
    if (peek() === "?") { lazy = true; i++; }
    if (peek() === "*" || peek() === "+" || (peek() === "?" && lazy) || (peek() === "{" && /^\{\d+(,\d*)?\}/.test(source.slice(i)))) fail("تكراران متتاليان. ضع التكرار مرة واحدة بعد الشيء الذي يُكرَّر.");
    return mark({ t: "repeat", body: atom, min, max, lazy }, repeatStart);
  }

  function readSeq(): Node {
    const start = i;
    const items: Node[] = [];
    for (;;) { const n = readQuantified(); if (!n) break; items.push(n); }
    return items.length === 1 ? items[0] : mark({ t: "seq", items }, start);
  }

  function readAlt(): Node {
    const start = i;
    const options = [readSeq()];
    while (peek() === "|") { i++; options.push(readSeq()); }
    return options.length === 1 ? options[0] : mark({ t: "alt", options }, start);
  }

  try {
    if (source.length > REGEX_PATTERN_MAX) fail("التعبير طويل جدًا للمحاكي (حتى " + REGEX_PATTERN_MAX + " حرفًا).", REGEX_PATTERN_MAX);
    const node = readAlt();
    if (i < source.length) fail("القوس ) زائد: لا يوجد ( يقابله.");
    return { ok: true, node };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: { message: e.message, at: e.at } };
    throw e;
  }
}

class OutOfSteps extends Error {}

/**
 * Finds the first match of the pattern in the value, as JavaScript's RegExp.exec / C#'s Regex.Match would (leftmost, then the
 * pattern's own preference). `null` = no match; `"slow"` = the step budget ran out (a pattern that backtracks without end).
 */
export function findMatch(node: Node, value: string, budget = REGEX_STEP_BUDGET): { start: number; end: number } | null | "slow" {
  const s = value;
  let steps = 0;
  const wordAt = (p: number) => p >= 0 && p < s.length && isWord(s[p]);

  function m(n: Node, p: number, k: (p: number) => boolean): boolean {
    if (++steps > budget) throw new OutOfSteps();
    switch (n.t) {
      case "char": return p < s.length && n.test(s[p]) && k(p + 1);
      case "start": return p === 0 && k(p);
      case "end": return p === s.length && k(p);
      case "boundary": return (wordAt(p - 1) !== wordAt(p)) !== n.not && k(p);
      case "group": return m(n.body, p, k);
      case "alt": return n.options.some(o => m(o, p, k));
      case "seq": {
        const go = (idx: number, q: number): boolean => (idx === n.items.length ? k(q) : m(n.items[idx], q, r => go(idx + 1, r)));
        return go(0, p);
      }
      case "repeat": {
        const rep = (count: number, q: number): boolean => {
          const more = () => count < n.max && m(n.body, q, r => (r === q && count >= n.min ? false : rep(count + 1, r)));
          const stop = () => count >= n.min && k(q);
          return n.lazy ? stop() || more() : more() || stop();
        };
        return rep(0, p);
      }
    }
  }

  try {
    for (let start = 0; start <= s.length; start++) {
      let end = -1;
      if (m(node, start, e => { end = e; return true; })) return { start, end };
    }
    return null;
  } catch (e) {
    if (e instanceof OutOfSteps) return "slow";
    throw e;
  }
}

export type RegexLine = { value: string; match: { start: number; end: number } | null; slow: boolean };
/** The pattern tried on each value. */
export function testValues(node: Node, values: string[]): RegexLine[] {
  return values.map(value => {
    const r = findMatch(node, value);
    return { value, match: r === "slow" ? null : r, slow: r === "slow" };
  });
}
/** Does the WHOLE value fit the pattern (what an HTML `pattern` asks)? Only true when the match covers it from start to end. */
export const whole = (line: RegexLine) => !!line.match && line.match.start === 0 && line.match.end === line.value.length;

// CE13 (docs/enterprise-csharp-editor-review-ce.md §23) — «تنسيق» (Shift+Alt+F) in the C# studio: each line's LEADING indentation
// set from the program's structure, and the spaces at the end of lines removed. Nothing else in a line changes, no line is added or
// removed (so the line numbers, the breakpoints and the compiler's places stay), and a line that starts inside a multi-line string or
// comment keeps its text exactly. Pure; runs in the page (no lab, no Runner, nothing sent).
//
// The structure, read outside strings, characters and comments:
//   • braces: one level each (`}` at the start of a line closes it on that line);
//   • a `switch` block: `case …:` / `default:` one level in, the statements under them one more;
//   • an open parenthesis or bracket carried to the next line, or a line starting with `.` (a call chain): one level more for that line;
//   • a line starting with `&&`, `||`, `??` or `+` (never `++`) carries on the statement before it: one level more than that statement
//     (CS-B2, docs/enterprise-csharp-simulator-to-editor-csb.md §9.7). Not `-`: «-3,» is an element of a list, «-1 => …» a switch arm;
//   • a braceless `if (…)`, `else`, `for (…)`, `foreach (…)`, `while (…)`, `using (…)`, `lock (…)`, `fixed (…)`, `do`: the one statement
//     that follows, one level in;
//   • `#if` / `#else` / `#elif` / `#endif` / `#define` / `#undef` at the line's start (column 1); other directives at the code's level.

export const FORMAT_INDENT = "    ";

type Scan = {
  /** the code part of the line (strings, characters and comments blanked), for reading its shape */
  code: string;
  /** what the line leaves open for the next one */
  state: State;
};
/** What is open at a line's end: a block comment, a verbatim (multi-line) string, a raw string. */
type State = { comment: boolean; verbatim: false | "plain" | "interpolated"; raw: number; hole: number };
const CLEAR: State = { comment: false, verbatim: false, raw: 0, hole: 0 };

/** One line read from `state`: its code part (everything inside a string, a character or a comment blanked out) and the state after it. */
function scanLine(line: string, state: State): Scan {
  let code = "";
  let { comment, verbatim, raw, hole } = state;
  let i = 0;
  const blank = (n: number) => { code += " ".repeat(n); i += n; };
  while (i < line.length) {
    const c = line[i], next = line[i + 1];
    if (comment) {
      if (c === "*" && next === "/") { comment = false; blank(2); } else blank(1);
      continue;
    }
    if (raw) {
      const quotes = line.slice(i).match(/^"+/)?.[0].length ?? 0;
      if (quotes >= raw) { raw = 0; blank(quotes); } else blank(Math.max(1, quotes));
      continue;
    }
    if (verbatim) {
      if (verbatim === "interpolated" && hole === 0 && c === "{" && next === "{") { blank(2); continue; }
      if (verbatim === "interpolated" && hole === 0 && c === "}" && next === "}") { blank(2); continue; }
      if (verbatim === "interpolated" && c === "{") { hole++; blank(1); continue; }
      if (verbatim === "interpolated" && c === "}" && hole > 0) { hole--; blank(1); continue; }
      if (hole === 0 && c === '"' && next === '"') { blank(2); continue; }
      if (hole === 0 && c === '"') { verbatim = false; blank(1); continue; }
      blank(1);
      continue;
    }
    if (c === "/" && next === "/") { blank(line.length - i); break; }
    if (c === "/" && next === "*") { comment = true; blank(2); continue; }
    // a string's opening: its prefix ($, @, $@, @$) and its quotes
    const open = line.slice(i).match(/^(\$@|@\$|\$+|@)?("+)/);
    if (open && (open[1] !== undefined || c === '"')) {
      const prefix = open[1] ?? "", quotes = open[2].length;
      if (quotes >= 3) { raw = quotes; blank(prefix.length + quotes); continue; }
      const interpolated = prefix.includes("$"), multi = prefix.includes("@");
      blank(prefix.length + 1);
      if (multi) { verbatim = interpolated ? "interpolated" : "plain"; hole = 0; continue; }
      // a regular string, on this line: escapes, and an interpolated string's holes
      let depth = 0;
      while (i < line.length) {
        const s = line[i];
        if (s === "\\" && depth === 0) { blank(Math.min(2, line.length - i)); continue; }
        if (s === '"' && depth > 0) {   // a string inside a hole: «$"{(a ? "}" : "{")}"»
          blank(1);
          while (i < line.length && line[i] !== '"') blank(line[i] === "\\" ? Math.min(2, line.length - i) : 1);
          if (i < line.length) blank(1);
          continue;
        }
        if (interpolated && s === "{" && line[i + 1] === "{" && depth === 0) { blank(2); continue; }
        if (interpolated && s === "{") { depth++; blank(1); continue; }
        if (interpolated && s === "}" && depth > 0) { depth--; blank(1); continue; }
        if (s === '"' && depth === 0) { blank(1); break; }
        blank(1);
      }
      continue;
    }
    if (c === "'") {   // a character: 'a', '\n', '\'', '{'
      const m = line.slice(i).match(/^'(?:\\.[^']*|[^'\\])'/);
      if (m) { blank(m[0].length); continue; }
    }
    code += c; i++;
  }
  return { code, state: { comment, verbatim, raw, hole } };
}

const CONTROL = /^(?:(?:else\s+)?if|for|foreach|while|using|lock|fixed)\s*\(/;
const BARE = /^(?:else|do)$/;
const DIRECTIVE_LEFT = /^#\s*(?:if|elif|else|endif|define|undef)\b/;
const CASE = /^(?:case\b|default\s*:)/;

/** A line that carries on the statement before it with an operator no statement, list element or switch arm starts with. */
const CARRIED = /^(?:&&|\|\||\?\?|\+(?!\+))/;

/** Whether a line's code (trimmed, comments blanked) is a braceless control head: the next statement belongs to it. */
function controlHead(code: string): boolean {
  if (BARE.test(code)) return true;
  if (!CONTROL.test(code)) return false;
  // the head's parenthesis must close at the line's end: «if (x)» yes; «if (x) y();» or «while (x);» no
  let depth = 0, end = -1;
  for (let k = code.indexOf("("); k < code.length; k++) {
    if (code[k] === "(") depth++;
    else if (code[k] === ")" && --depth === 0) { end = k; break; }
  }
  return end >= 0 && code.slice(end + 1).trim() === "";
}

/** The text formatted (see above). A text already formatted comes back the same. */
export function formatCSharp(text: string, indent = FORMAT_INDENT): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let state: State = CLEAR;
  let depth = 0;                         // braces open
  const switches: boolean[] = [];        // for each open brace: is it a switch's block
  const outer: number[] = [];            // for each open brace: the parentheses open around it (a lambda's body starts at 0)
  const extras: number[] = [];           // for each open brace: how much further in than the braces alone its line stood (its body follows)
  let extra = 0;                         // their sum
  let parens = 0;                        // ( and [ open at the line's start, inside the innermost brace
  let heads: ("if" | "other")[] = [];    // braceless control heads waiting for their statement (an `if` kept apart: an `else` may pair)
  let dangling: ("if" | "other")[] = []; // the heads the last statement closed: an `else` right after goes with the last `if` among them
  let shift = 0;                         // how far the last statement's first line moved: a continuation line the author aligned moves with it
  let stmt = 0;                          // the level of the last statement's first line: a line carried on by an operator is one further in
  const width = (lead: string) => lead.replace(/\t/g, indent).length;
  let lastCode = "";                     // the last line's code (trimmed), to know whether a `{` opens a switch
  for (const raw of lines) {
    const startedInside = state.comment || !!state.verbatim || state.raw > 0;
    const scan = scanLine(raw, state);
    const endsInside = scan.state.comment || !!scan.state.verbatim || scan.state.raw > 0;
    state = scan.state;
    const code = scan.code.trim();
    if (startedInside) {                 // the line begins inside a string or a comment: its text is kept as it is
      out.push(endsInside ? raw : raw.replace(/[ \t]+$/, ""));
      count(scan.code, depth + extra);
      continue;
    }
    const body = raw.trim();
    if (!body) { out.push(""); continue; }
    // this line's level
    let level = depth + extra;
    if (code.startsWith("}")) level = Math.max(0, level - 1);
    const inSwitch = switches.length > 0 && switches[switches.length - 1];
    const closesSwitch = code.startsWith("}") && inSwitch;
    if (inSwitch && !closesSwitch && !CASE.test(code)) level++;
    if (parens > 0 && !/^[)\]]/.test(code)) level++;
    else if (code.startsWith(".")) level++;
    const carried = parens === 0 && CARRIED.test(code);
    const continued = (parens > 0 && !/^[)\]]/.test(code)) || code.startsWith(".") || carried;
    const pairs = /^else\b/.test(code) && heads.length === 0 ? dangling.lastIndexOf("if") : -1;
    if (pairs >= 0) level += pairs;                                 // the else of a braceless `if` inside a braceless head
    else if (heads.length > 0 && !code.startsWith("{")) level += heads.length;
    else if (heads.length > 0 && code.startsWith("{")) level += heads.length - 1;
    if (carried) level = stmt + 1;
    const directive = /^#/.test(body);
    const old = width(raw.slice(0, raw.length - raw.trimStart().length));
    let lead = directive && DIRECTIVE_LEFT.test(body) ? "" : indent.repeat(level);
    if (continued && !directive) lead = " ".repeat(Math.max(lead.length, old + shift));   // kept aligned as the author aligned it
    else if (code && !directive) { shift = lead.length - old; stmt = level; }
    out.push(endsInside ? lead + raw.trimStart() : lead + body);
    // what it leaves open for the next line
    const before = depth;
    count(scan.code, level);
    const opened = depth > before || /\{\s*$/.test(code);
    if (code && !directive) {
      const head = controlHead(code) ? (/^(?:else\s+)?if\b/.test(code) ? "if" as const : "other" as const) : null;
      if (pairs >= 0) heads = dangling.slice(0, pairs);            // the else takes the place of its `if`
      if (head) { heads.push(head); dangling = []; }
      else if (opened || !(heads.length > 0 && code === "{")) {
        dangling = opened || continued || !/;\s*$/.test(code) ? [] : heads;
        heads = [];
      }
      if (opened) { heads = []; dangling = []; }
      lastCode = code;
    }
  }
  return out.join("\n");

  /** braces, parentheses and brackets of a line's code; `level`: the line's own level (a brace opened on it keeps how far in it stood) */
  function count(code: string, level: number) {
    let first = true;
    for (let k = 0; k < code.length; k++) {
      const ch = code[k];
      if (ch === "{") {
        const head = code.slice(0, k).trim() || lastCode;
        switches.push(/^switch\b/.test(head) || /\bswitch\s*\(.*\)\s*$/.test(head));
        outer.push(parens); parens = 0;
        const more = first ? Math.max(0, level - depth - extra) : 0;
        first = false;
        extras.push(more); extra += more;
        depth++;
      } else if (ch === "}") { if (depth > 0) { depth--; switches.pop(); parens = outer.pop() ?? 0; extra -= extras.pop() ?? 0; } }
      else if (ch === "(" || ch === "[") parens++;
      else if (ch === ")" || ch === "]") parens = Math.max(0, parens - 1);
    }
  }
}

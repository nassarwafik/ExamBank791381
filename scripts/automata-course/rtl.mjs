// EDU-01 (docs/enterprise-edu01-accuracy.md §2) — notation inside Arabic text, for the two automata books (899271, 899271b).
//
// A plain-string field of the content model (a title, an example's step, a question's prompt, an option, an explanation) has no direction of
// its own, so the browser re-orders notation inside the Arabic line: the tape `1#111` was SHOWN as 111#1, the word `000$$` as $$000, and
// «q0 ← q1» with its arrow pointing back at q0. `isolate` wraps each run of notation in LRI … PDI (U+2066 / U+2069, invisible); search and
// the assistant's index drop them (searchNormalize.ts removes \p{Cf}). The generators call `isolateBlock` / `isolate` on what they EMIT; the
// authored units stay as written, and the shared helper files (dsl.mjs), which other books use, are untouched.
export const LRI = "\u2066", PDI = "\u2069";
/** The text without its isolates (to compare with an authored string). */
export const bare = s => s.replaceAll(LRI, "").replaceAll(PDI, "");

const ARABIC = /[\u0600-\u06ff]/;
const WORDY = /[A-Za-z0-9\u0370-\u03ff\u00b2\u00b3\u00b9\u2070-\u209c\u1d2c-\u1d6a\u00d8]/;
// «←» belongs to the Arabic sentence (it points on, to the left): it separates runs and is never inside one
const RUN = /[^\u0600-\u06ff\u00ab\u00bb\u2190\u2013\u2014\u2066\u2069\n!?]+/g;
const OPEN = "([{", CLOSE = ")]}";

/** [from, to) without the spaces, sentence marks, loose operators and unbalanced brackets at its ends. */
function trim(s, from, to) {
  for (let again = true; again && from < to;) {
    again = false;
    const text = s.slice(from, to);
    const lead = /^(?:\s+|[.,:;·•"'](?=\s|$)|[-+=<>≤≥≠⇔→↔|/×·](?=\s)|[:;,."'])/.exec(text);
    if (lead) { from += lead[0].length; again = true; continue; }
    const tail = /(?:\s+|…+|(?<=\s)[-+=<>≤≥≠⇔→↔|/×·•]|[.,:;"'])$/.exec(text);
    if (tail) { to -= tail[0].length; again = true; continue; }
    const depth = []; let bad = -1;
    for (let i = 0; i < text.length && bad < 0; i++) {
      if (OPEN.includes(text[i])) depth.push(i);
      else if (CLOSE.includes(text[i])) { if (!depth.length || OPEN.indexOf(text[depth.at(-1)]) !== CLOSE.indexOf(text[i])) bad = i; else depth.pop(); }
    }
    if (bad < 0 && depth.length) bad = depth[0];
    if (bad === 0) { from += 1; again = true; } else if (bad === text.length - 1 && bad >= 0) { to -= 1; again = true; }
    else if (bad > 0) return [...trim(s, from, from + bad), ...trim(s, from + bad + 1, to)];
  }
  return from < to ? [[from, to]] : [];
}

/** The set definitions with an Arabic comma or a short Arabic word inside («{w | w فوق {a,b}، #a(w) < #b(w)}»): one left-to-right formula. */
function formulas(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "{") continue;
    let d = 0, j = i;
    for (; j < s.length; j++) { if (s[j] === "{") d++; else if (s[j] === "}" && --d === 0) break; }
    if (d !== 0) continue;
    const inside = s.slice(i + 1, j);
    const words = inside.match(/[\u0620-\u0652]{2,}/g) ?? [];
    if (inside.includes("|") && ARABIC.test(inside) && words.length <= 2 && !inside.includes("←")) {
      const name = /[A-Za-z](?:[A-Za-z0-9\u2080-\u209c]|\u0304)*\s*=\s*$/.exec(s.slice(0, i));
      out.push([i - (name ? name[0].length : 0), j + 1]);
    }
    i = j;
  }
  return out;
}

/** The runs of notation of a text: [from, to) of each. */
export function runsOf(s) {
  const whole = formulas(s);
  const runs = [...whole];
  const free = [];
  let at = 0;
  for (const [a, b] of whole) { free.push([at, a]); at = b; }
  free.push([at, s.length]);
  for (const [a, b] of free) for (const m of s.slice(a, b).matchAll(RUN)) {
    // a sentence ends at «. » and a label at «: »: the two sides are read one after the other, not as one run
    // («3 (aⁿbⁿ)» too: a remark in brackets follows what it is about)
    let from = a + m.index;
    const end = from + m[0].length;
    for (const cut of [...m[0].matchAll(/[.:;](?=\s)|(?<=[A-Za-z0-9)\]}\u2070-\u209c]) (?=\()|(?<=\)) (?=[A-Za-z0-9{])/g)].map(c => a + m.index + c.index)) { runs.push(...trim(s, from, cut)); from = cut + 1; }
    runs.push(...trim(s, from, end));
  }
  const found = runs.filter(([a, b]) => WORDY.test(s.slice(a, b)));
  // EDU-16 — a sign that turns round in an Arabic line («تكتب <» was SHOWN as «تكتب >»): on a tape it ends the tape's run; alone it is a run itself.
  // Not ∈: between two Arabic names it is read from the right, and must turn.
  for (const m of s.matchAll(/(?<=^|[\s«(])[<>≤≥⊆⊂⊇⊃⊢⊣](?=$|[\s»).،,:؛])/g)) {
    if (found.some(([a, b]) => a <= m.index && m.index < b)) continue;
    const tape = found.find(([a, b]) => s[a] === "├" && s.slice(b, m.index) === " ");
    if (tape) tape[1] = m.index + 1; else found.push([m.index, m.index + 1]);
  }
  return found.sort((x, y) => x[0] - y[0]);
}

const SIMPLE = /^[A-Za-z0-9]+(?: [A-Za-z]+)*$/;
// EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §4) — a short run of notation stays on one line: on a phone `(q0, p0)` was broken at its
// space, and the second line showed «(p0» with its bracket turned. Inside a run of up to SHORT_RUN characters every space becomes a no-break
// space (U+00A0). Search and the assistant's index read it as a space (NFKC in searchNormalize.ts); a longer run may still wrap, or it would
// widen the screen. A no-break space does not hold after «|» or «-» (Unicode lets a line break there, and Chromium does: «{aⁿ |» then
// «n ≥ 1}»), so a word joiner (U+2060, invisible, removed by the search with every format character) follows each of them in a short run.
export const NBSP = "\u00a0", WJ = "\u2060", SHORT_RUN = 24;
/** The run with no place to break when it is short. */
export const unbroken = text => ([...text.replaceAll(WJ, "")].length <= SHORT_RUN ? text.replace(/ /g, NBSP).replace(/([|-])(?=[^\u2060])/g, "$1" + WJ) : text);
/**
 * The text with its notation isolated; unchanged when the browser already shows it in order. Marks already in the text are placed anew: the
 * exam books' helpers isolate a whole back-ticked piece, its Arabic word included («ادفع a,⏊/S» was shown with the word at the wrong end).
 */
export function isolate(authored) {
  if (typeof authored !== "string" || !authored) return authored;
  const s = bare(authored);
  const runs = runsOf(s);
  let out = "", at = 0;
  runs.forEach(([a, b], i) => {
    const near = j => { const r = runs[j]; return !!r && !ARABIC.test((j < i ? s.slice(r[1], a) : s.slice(b, r[0])).replace(/[\u060c\u061b\u061f]/g, "")); };
    const text = s.slice(a, b);
    out += s.slice(at, a) + (SIMPLE.test(text) && !near(i - 1) && !near(i + 1) ? text : LRI + unbroken(text) + PDI);
    at = b;
  });
  return out + s.slice(at);
}

// the plain-text fields of a block that a reader sees (never a key, an answer, a word to run, a bank word or a machine)
const TEXT_KEYS = new Set(["title", "prompt", "text", "note", "result", "explanation", "caption", "term", "intro", "description", "correct", "incorrect"]);
const TEXT_LISTS = new Set(["hints", "headers", "segments"]);
const SKIP = new Set(["automaton", "reference", "examples", "answers", "accept", "bank", "answer", "fallback", "code", "alt", "keywords", "source"]);

// a plain-text field shows its characters as they are: the backticks of the authored text are dropped («`(Q)`» was shown with them)
const shown = s => isolate(s.replace(/`([^`]+)`/g, "$1"));

function walk(v, key) {
  if (Array.isArray(v)) return v.map(x => (typeof x === "string" ? (TEXT_LISTS.has(key) ? shown(x) : x) : walk(x, key)));
  if (!v || typeof v !== "object") return v;
  if (typeof v.text === "string" && v.dir === "ltr") return { ...v, text: unbroken(v.text) };   // EDU-17 — an inline left-to-right piece too
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (SKIP.has(k)) out[k] = x;
    else if (k === "rows") out[k] = x.map(r => r.map(c => (typeof c === "string" ? shown(c) : c)));
    else if (typeof x === "string") out[k] = TEXT_KEYS.has(k) ? shown(x) : x;
    else out[k] = walk(x, k);
  }
  return out;
}
// EDU-17 — a run isolated before this file (the exam books' helpers wrap a back-ticked piece, also in a text this file leaves as it is, such as
// a simulator's fallback) is kept on one line too when it is short
const RUN_MARKED = /\u2066([^\u2066\u2069]*)\u2069/g;
const keepShort = v => (typeof v === "string" ? (v.includes(LRI) ? v.replace(RUN_MARKED, (_, run) => LRI + unbroken(run) + PDI) : v)
  : Array.isArray(v) ? v.map(keepShort) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, keepShort(x)])) : v);
/** A block as the reader gets it: every plain text a student reads, with its notation isolated. */
export const isolateBlock = block => (block.type === "code" ? block : keepShort(walk(block, "")));
/** The escapes of the generated files, so the invisible marks can be seen in a review. */
export const escapeMarks = text => text.replaceAll(LRI, "\\u2066").replaceAll(PDI, "\\u2069").replaceAll(NBSP, "\\u00a0").replaceAll(WJ, "\\u2060");

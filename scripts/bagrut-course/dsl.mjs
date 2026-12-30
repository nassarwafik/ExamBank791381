// BGB — the AUTHORING helpers of the Bagrut exam-solution books «حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md).
//
// An exam is written once, compactly, in scripts/bagrut-course/<courseId>/eYYYY….mjs with these helpers;
// scripts/build-bagrut-course.mjs turns it into the site's content files (manifest + one module per exam). Nothing here runs in
// the browser.
//
// Two kinds of block, never mixed:
//   • the EXAM itself — its words, drawings and printed listings — origin "book", sourced by the page to the exam PDF page;
//   • the ANSWERING — one practice block per thing the student answers, origin "teacher-enrichment", always in REVEAL mode: the
//     student answers, the answer turns green or red, the right answer and the worked solution show at once (owner, 2026-12-13:
//     «الطلاب ضعيفة تريد اجابة فورية»). The key and the solution stay on the server until the student answers.
//
// Inline text: `…` = a left-to-right run (an address, a command, a protocol name with marks) · **…** = bold.
import { plain, spans, dedent } from "../web-course/dsl.mjs";

export { plain, dedent };

const book = b => ({ ...b, origin: "book" });
const enr = b => ({ ...b, origin: "teacher-enrichment" });
const letters = ["أ", "ب", "ج", "د", "هـ", "و"];

// ── the exam (origin "book") ────────────────────────────────────────────────────────────────────────────────────────────
/** A paragraph of the exam as printed. */
export const STEM = md => book({ type: "text", spans: spans(md) });
/** A drawing of the exam: `sha` is the file name (sha256-16) of the protected image of this course, `alt` names every label. */
export const FIG = (sha, alt) => ({ _fig: sha, ...book({ type: "diagram", alt: plain(alt) }) });
/**
 * BGB-D1 — a network drawing the SOLVER adds to a question of a practice exam (origin "teacher-enrichment"): `visualId` is the key of a
 * trusted SVG of src/learning/visuals (registry.ts), `alt` names every device, port and address it draws, `caption` says what it shows.
 * A drawing sets the scene of the question; it never draws the answer. Its block id is `…-dNN` (build-bagrut-course.mjs): the blocks after
 * it keep their ids.
 */
export const NET = (visualId, alt, caption) => {
  if (!/^[0-9a-z]+\/m\d{2}\/[a-z0-9-]+$/.test(visualId)) throw new Error("BGB-D1: a network drawing is named by its registry key: " + visualId);
  return { _net: true, ...enr({ type: "visual", visualId, alt: plain(alt), ...(caption ? { caption: plain(caption) } : {}) }) };
};
/** A listing printed in the exam (router commands, an output): left-to-right, untouched. */
export const LISTING = code => book({ type: "code", language: "cli", dir: "ltr", code: dedent(code) });
/** BNET1 — a drawing, listing or table the exam prints once for several items, printed again on the page of an item that needs it: an id of its
 *  own (`-gNN`), so no block number — and no learner's recorded answer — moves. The paper does not print it there, so it is an added block; and
 *  a revision one: the assistant reads the givens once, on the page where the exam prints them. */
export const AGAIN = b => ({ _own: "g", ...b, origin: "teacher-enrichment", revision: true });
/** A table printed in the exam (`ltr`: the indexes of its left-to-right columns). BGB-C1: `solver: true` — a table the solver adds
 *  (an example to trace), origin "teacher-enrichment". */
export const TABLE = (headers, rows, opts = {}) => (opts.solver ? enr : book)({
  type: "table", headers: headers.map(plain), rows: rows.map(r => r.map(plain)),
  ...(opts.ltr ? { columnDirs: headers.map((_, i) => (opts.ltr.includes(i) ? "ltr" : "rtl")) } : {}),
});

// ── the answering (origin "teacher-enrichment", reveal) ───────────────────────────────────────────────────────────────────
const solution = text => {
  const t = dedent(text);
  if (!t) throw new Error("BGB: every answer carries its worked solution");
  return plain(t);
};
/**
 * A multiple-choice question as printed: `options` in the exam's order (lettered أ ب ج د, numbered 1–4 when `numbered`, or I–IV when `roman`),
 * `right` the 0-based index of the right one, `why` the worked solution shown after any answer.
 */
export const MC = (prompt, options, right, why, opts = {}) => {
  if (!Number.isInteger(right) || right < 0 || right >= options.length) throw new Error("BGB: MC «right» must index an option: " + prompt);
  return enr({
    type: "practice", reveal: true,
    question: {
      kind: "multipleChoice", prompt: plain(prompt),
      options: options.map((o, i) => ({ id: "o" + (i + 1), text: (opts.roman ? ["I", "II", "III", "IV", "V", "VI"][i] + ". " : opts.numbered ? i + 1 + ". " : letters[i] + ". ") + plain(o), ...(i === right ? { correct: true } : {}) })),
      feedback: { explanation: solution(why) },
    },
  });
};
/** One statement of a «صحيح / غير صحيح» question: `answer` true = صحيح. */
export const TF = (statement, answer, why) => {
  if (typeof answer !== "boolean") throw new Error("BGB: TF needs true / false: " + statement);
  return enr({ type: "practice", reveal: true, question: { kind: "trueFalse", prompt: plain(statement), answer, feedback: { explanation: solution(why) } } });
};
/**
 * A written answer (a number, an address, a command): `answer` is the one shown as the right answer, `accept` other spellings
 * that are just as right («conf t»). Compared without case and extra spaces; Arabic-Indic digits count as digits.
 */
export const INPUT = (prompt, answer, why, accept = []) => {
  if (typeof answer !== "string" || !answer.trim()) throw new Error("BGB: INPUT needs its answer: " + prompt);
  return enr({
    type: "practice", reveal: true,
    question: { kind: "shortInput", prompt: plain(prompt), answer, ...(accept.length ? { accept } : {}), feedback: { explanation: solution(why) } },
  });
};
/**
 * BGB3 Review Fix 4 — a note FOR THE TEACHER about the answer above it (a misprint, what is accepted, the answer decided). It names the
 * answer, so it is never a callout on the page (visible before the student answers): the generator appends it to the worked solution
 * of the nearest practice block before it on the same page — or of the one whose prompt starts with `to` (Review Fix 5) — which the
 * server sends only after an answer to that block (§12.8, §12.9).
 */
export const TEACHER = (md, to) => {
  // Review Fix 5 — a note about one answer of a question with several is aimed at that answer: `to` is the start of its prompt (a
  // note placed after the last blank, about the first, was shown with the last one's solution: answering it first gave the first away)
  if (to !== undefined && (typeof to !== "string" || !to.trim())) throw new Error("BGB: TEACHER aims at an answer by the start of its prompt");
  return { _teacher: [{ md: dedent(md), ...(to !== undefined ? { to: plain(to) } : {}) }] };
};
/** Review Fix 5 — several notes at one place in the page (one block number), each aimed at its answer: [[to, md], …]. */
export const TEACHERS = (...notes) => ({ _teacher: notes.map(([to, md]) => TEACHER(md, to)._teacher[0]) });
/** TN1 — a block of the page (e.g. a NOTE about the exam's text, which the student needs) that ALSO carries a TEACHER note for the
 *  answer before it (or the one `to` names): the block keeps its slot and its id, the note joins that answer's worked solution. */
export const TEACHER_TOO = (block, md, to) => ({ ...block, _teacher: TEACHER(md, to)._teacher });
/** A note of the solver beside the exam (never the exam's words): a «tip» callout. */
export const NOTE = (title, md) => enr({ type: "callout", kind: "tip", title: plain(title), spans: spans(md) });

// ── BGB-P1 (docs/enterprise-bagrut-exam-books.md §15): the STRUCTURED kinds of the practice exams ───────────────────────────
// The platform's structured kinds (791381s Phase 3: wordBank, matching, ordering, classify), in REVEAL mode like every answer of the
// book: the student answers every part, «تحقّق», each part turns green or red, and the right answer of every wrong part and the worked
// solution show at once. Nothing of the key reaches the browser before the answer (the server holds it, learning-check.js revealOf).
// The order the parts are SHOWN in is a fixed shuffle of the authored order (seeded by the prompt), so a re-run of the generator never
// moves anything, and the authored order — the answer order — is never the one shown.
/** The stem of a PRACTICE exam's question (the solver's words, never the exam's): a paragraph, origin "teacher-enrichment". */
export const ASK = md => enr({ type: "text", spans: spans(md) });
function seededOrder(seedText, n) {
  let h = 2166136261;
  for (const ch of seedText) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const next = () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  // never the authored order itself (an ordering shown in its answer order, a bank or a list that gives its key away by its order)
  if (n > 1 && idx.every((v, i) => v === i)) idx.push(idx.shift());
  return idx;
}
/** A fixed shuffle that also passes `ok` (the first of the seeds prompt, prompt#1, prompt#2 … whose order does): an order shown to the
 *  student should not hint at the key — an ordering with most steps already in place, a sorting whose items are shown group by group. */
function shownOrder(seedText, n, ok = () => true) {
  for (let k = 0; k < 50; k++) { const o = seededOrder(k ? seedText + "#" + k : seedText, n); if (ok(o)) return o; }
  throw new Error("BGB-P1: no shuffle passes for " + seedText);
}
const unique = (xs, what, prompt) => { if (new Set(xs).size !== xs.length) throw new Error("BGB-P1: " + what + " repeats a text: " + prompt); };

/**
 * «اختر من المخزن» — a passage with blanks, filled from a bank of words: `text` marks each blank as [[word]] (the right word), `extra`
 * are the bank's distractors. Every word of the bank is used at most once, so a word is the answer of one blank only.
 */
export const BANK = (prompt, text, extra, why) => {
  const segments = [], answers = {}, words = [];
  let at = 0, m;
  const re = /\[\[([^\]]+)\]\]/g;
  while ((m = re.exec(text))) {
    if (m.index > at) segments.push(plain(text.slice(at, m.index)));
    const id = "b" + (words.length + 1), word = plain(m[1]);
    segments.push({ blank: id });
    answers[id] = word; words.push(word);
    at = m.index + m[0].length;
  }
  if (at < text.length) segments.push(plain(text.slice(at)));
  if (!words.length) throw new Error("BGB-P1: BANK needs at least one [[blank]]: " + prompt);
  const all = [...words, ...extra.map(plain)];
  unique(all, "BANK's bank", prompt);
  const bank = seededOrder(prompt, all.length).map(i => all[i]);
  return enr({ type: "practice", reveal: true, question: { kind: "wordBank", prompt: plain(prompt), segments, bank, answers, feedback: { explanation: solution(why) } } });
};
/**
 * «اختر من القائمة المنسدلة» — every item on the right gets a drop-down list of the answers (the Reader's matching surface: one native
 * <select> per row). `pairs` [item, its answer] in any order; `extra` more answers that fit no item. One answer per item, one item per
 * answer.
 */
export const DROPDOWNS = (prompt, pairs, extra, why) => {
  if (pairs.length < 2) throw new Error("BGB-P1: DROPDOWNS needs at least two rows: " + prompt);
  const left = pairs.map(([l], i) => ({ id: "l" + (i + 1), text: plain(l) }));
  const answersText = [...pairs.map(([, r]) => r), ...extra].map(plain);
  unique(left.map(x => x.text), "DROPDOWNS' rows", prompt); unique(answersText, "DROPDOWNS' answers", prompt);
  // the ids follow the SHOWN order (r1 is the first answer in the list), so an id never tells which row an answer belongs to
  const shown = seededOrder(prompt, answersText.length);
  const right = shown.map((a, k) => ({ id: "r" + (k + 1), text: answersText[a] }));
  const keyPairs = Object.fromEntries(left.map((l, i) => [l.id, "r" + (shown.indexOf(i) + 1)]));
  return enr({ type: "practice", reveal: true, question: { kind: "matching", prompt: plain(prompt), left, right, pairs: keyPairs, feedback: { explanation: solution(why) } } });
};
/** «رتّب» — `steps` in the RIGHT order (at least three); the student sees them in a fixed shuffle and moves them with ▲ / ▼. */
export const ORDER = (prompt, steps, why) => {
  if (steps.length < 3) throw new Error("BGB-P1: ORDER needs at least three steps: " + prompt);
  const texts = steps.map(plain);
  unique(texts, "ORDER's steps", prompt);
  // the ids follow the SHOWN order (s1 is the first step shown), so the ids never spell the right order
  // at most one step already in its place
  const shown = shownOrder(prompt, texts.length, o => o.filter((a, k) => a === k).length <= 1);
  const items = shown.map((a, k) => ({ id: "s" + (k + 1), text: texts[a] }));
  const order = texts.map((_, a) => "s" + (shown.indexOf(a) + 1));
  return enr({ type: "practice", reveal: true, question: { kind: "ordering", prompt: plain(prompt), items, order, feedback: { explanation: solution(why) } } });
};
/** «صنّف» — `groups` (at least two names) and `items` [text, the index of its group]; every item is sorted into one group. */
export const SORT = (prompt, groups, items, why) => {
  if (groups.length < 2 || items.length < 2) throw new Error("BGB-P1: SORT needs two groups and two items: " + prompt);
  for (const [t, g] of items) if (!Number.isInteger(g) || g < 0 || g >= groups.length) throw new Error("BGB-P1: SORT item without its group: " + t);
  const gs = groups.map((g, i) => ({ id: "g" + (i + 1), text: plain(g) }));
  const texts = items.map(([t]) => plain(t));
  unique(gs.map(x => x.text), "SORT's groups", prompt); unique(texts, "SORT's items", prompt);
  // the ids follow the SHOWN order (i1 is the first item shown), so they never group the items as the key does
  // never shown group by group (every item of a group next to the others of its group)
  const grouped = o => o.every((a, k) => k === 0 || items[a][1] === items[o[k - 1]][1] || !o.slice(0, k - 1).some(b => items[b][1] === items[a][1]));
  const shown = shownOrder(prompt, texts.length, o => !grouped(o));
  const its = shown.map((a, k) => ({ id: "i" + (k + 1), text: texts[a] }));
  const assign = Object.fromEntries(shown.map((a, k) => ["i" + (k + 1), "g" + (items[a][1] + 1)]));
  return enr({ type: "practice", reveal: true, question: { kind: "classify", prompt: plain(prompt), groups: gs, items: its, assign, feedback: { explanation: solution(why) } } });
};

// ── BGB-C1: the programming books (899371b) ─────────────────────────────────────────────────────────────────────────────
// A C# block of the course is a program panel in the Reader (highlighting, line numbers, «نسخ الكود») and, while the book's tool bar
// offers the C# editor that runs, «افتح في محرر C#» — the student tries the program in the editor on the same page.
/** A C# listing printed in the exam (a piece of program to trace), as printed. */
export const CS = code => book({ type: "code", language: "csharp", dir: "ltr", code: dedent(code) });
/** CS4 — a C# listing of the book's own question (never the exam's words): origin "teacher-enrichment". */
export const CSX = code => enr({ type: "code", language: "csharp", dir: "ltr", code: dedent(code) });
/** A heading the solver adds above the worked program («الحل المقترح»). */
export const HEAD = text => enr({ type: "heading", level: 3, text: plain(text) });
/**
 * The worked solution of a writing question: a WHOLE program (its methods / classes and a `Main` that runs them on the exam's own
 * example), so «افتح في محرر C#» opens a program that runs as it is. `expect` (authoring only, never in the content) is what the
 * program prints — scripts/prove-bagrut-csharp.mjs compiles and runs every such program and compares; `random: true` for a program
 * whose output is random (it is only compiled and run). A written program has no automatic check: the exam's own answers to check
 * (what is printed, a value, how many times) are MC / TF / INPUT beside it.
 */
export const SOLUTION = (code, expect, opts = {}) => {
  if (typeof expect !== "string" && !opts.random) throw new Error("BGB-C1: a worked program states what it prints (or random: true)");
  return { _expect: opts.random ? null : expect, ...(opts.stdin ? { _stdin: opts.stdin } : {}), ...enr({ type: "code", language: "csharp", dir: "ltr", code: dedent(code) }) };
};

// ── BGB-A1 (899271b, الأتمتة): the machines ───────────────────────────────────────────────────────────────────────────
// A question «ابنوا / أكمِلوا الآلة» is answered in the book's own «صمّم الآلة» exercise (AUTO-A3 for a finite automaton, AUTO-A10 for a
// push-down automaton or a Turing machine): the SERVER judges the learner's machine against the reference, and — REVEAL, owner decision
// 2026-12-14 — answers every judged machine with the reference machine and the worked solution. The reference never reaches the
// browser before an answer. `lang` / `fn` (authoring only, never emitted) are the declared language / function: the course's proof test
// checks the reference against them, the examples against them, and that the reference passes the real judge under the task's rules.
// A machine printed in the exam may also be offered to run step by step (`TRACE`, the book's simulator «تتبّع الآلة خطوة بخطوة»).
export { dfa, nfa, pda, tm } from "../automata-course/dsl.mjs";
import { DESIGN, DESIGN_MACHINE, SIM, LAB_START, WRITE as WRITE_BLOCK } from "../automata-course/dsl.mjs";

/** «ابنِها في مختبر الآلات»: an empty machine of the kind and alphabet in the book's lab — for a machine too big for «صمّم الآلة» (more
 *  than 12 states); nothing is checked, the solution machine follows on its own page (TRACE). */
export const BUILD_IN_LAB = ({ machine, alphabet, description, title }) => LAB_START({ machine, alphabet, title: title ?? "ابنِها في مختبر الآلات", description: plain(description) });

/**
 * EDU-10 — «اكتب تعليلك أولًا» before the answers of a question that asks to justify, prove, refute or trace. It is added to published
 * pages, so it takes an id of its own (`-wNN`) and no block number: no activity id — and no learner's recorded answer — moves.
 */
const WRITE_PROMPTS = {
  claim: "قبل أن تختار «صحيح» أو «غير صحيح»: اكتب قرارك، ومعه السبب العامّ أو المثال المناقض.",
  words: "قبل أن تجيب: اكتب لكل كلمة هل تتبع للّغة، ولماذا.",
  regular: "قبل أن تجيب: اكتب لكل لغة هل هي نظاميّة، ولماذا.",
  closure: "اكتب برهانك كاملًا **قبل أن تقرأ الخيارات تحت هذا الصندوق**. بعد ذلك اختر البرهان الصحيح، وقارن.",
  trace: "تتبّع الآلة في دفترك خطوة خطوة **قبل أن تقرأ الخيارات تحت هذا الصندوق**. ثم اكتب هنا الشريط الأخير وسبب التوقّف.",
  cases: "قبل أن تجيب: اكتب لكل حالة مثالًا، وماذا تفعل الآلة عليه.",
  example: "اكتب كلمة من عندك لكل بند **قبل أن تقرأ الخيارات تحت هذا الصندوق**، وافحص عليها كل الشروط.",
};
export const WRITE = kind => ({ _own: "w", ...WRITE_BLOCK(kind, WRITE_PROMPTS[kind]), config: { kind } });

/** «الكلمة w تتبع للّغة L» (صحيح / غير صحيح): `lang` (authoring only) lets the course test prove the answer on the word itself. */
export const WORD_IN = (lang, w, answer, why, statement) =>
  ({ ...TF(statement ?? ("الكلمة `" + (w || "ε") + "` تتبع للّغة L."), answer, why), _prove: { lang, word: w } });

/** A formula printed in the exam (a language, a tape): left-to-right, untouched. */
export const FORMULA = text => book({ type: "code", language: "text", dir: "ltr", code: dedent(text) });

/** «ابنوا أوتومات منتهيًا…»: the learner builds a DFA / an NFA; `reference` a dfa()/nfa(), `lang` a predicate of the language. */
export const BUILD_FA = ({ intro, machine, alphabet, maxStates, complete, accept = [], reject = [], reference, lang, langMax, why, hints, title }) => {
  const b = DESIGN({ intro: plain(intro), machine, alphabet, maxStates, complete, accept, reject, reference, lang, langMax, explanation: solution(why), hints: hints?.map(plain), title: title ?? "ابنِ الآلة وافحصها" });
  return { ...b, reveal: true };
};
/** «ابنوا أوتومات راصّة / آلة تورنغ…»: `reference` a pda()/tm(); `lang` (recognize) or `fn` with mode "compute". */
/** `probes` (EDU-13): longer words the judge runs too, beside the page's examples — needed where the shortest words are long. Never served. */
export const BUILD_MACHINE = ({ intro, reference, maxStates, mode, maxLength, accept = [], reject = [], compute = [], probes = [], lang, fn, langMax, why, hints, title }) => {
  const b = DESIGN_MACHINE({ intro: plain(intro), reference, maxStates, mode, maxLength, accept, reject, compute, probes, lang, fn, langMax, explanation: solution(why), hints: hints?.map(plain), title: title ?? "ابنِ الآلة وافحصها" });
  return { ...b, reveal: true };
};
/** A machine of the exam to run step by step (enrichment over the exam's drawing): the simulator with a few words to try. */
/** `tapes` (authoring only): [input, the tape after it, without ├ and the blanks at its ends] — the course test runs each one. */
export const TRACE = (machine, { words, title, description, layout, lang, langMax, tapes } = {}) =>
  SIM(machine, { title: title ?? "شغّل الآلة خطوة بخطوة", ...(description ? { description: plain(description) } : {}), ...(words ? { words } : {}), ...(layout ? { layout } : {}), ...(lang ? { lang, langMax } : {}), ...(tapes ? { tapes } : {}), bookOnly: true });

// ── structure ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** One page = one question (or one item «بند» of a question). `pdf`: the page of the exam PDF that prints it. */
export const Q = (title, pdf, blocks, opts = {}) => ({ title, pdf, blocks, ...opts });
/**
 * BGB-P1 — one page of a PRACTICE exam: a question of the bank (an exam of this book) asked again, often in another form. `from` is
 * that exam (its module, imported) and `item` the question it builds on («السؤال 19»): the page is sourced to that exam's PDF page `pdf`,
 * and its source note names both, so every practice question can be traced to the Bagrut question it comes from.
 */
export const PQ = (title, from, item, pdf, blocks) => {
  if (!from?.title || !from?.pdf) throw new Error("BGB-P1: a practice question names the exam it comes from: " + title);
  if (typeof item !== "string" || !item.trim()) throw new Error("BGB-P1: a practice question names the question it builds on: " + title);
  return Q(title, pdf, blocks, { from: from.title + "، " + item });
};

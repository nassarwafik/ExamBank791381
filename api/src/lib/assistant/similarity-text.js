"use strict";
// H7-3b-2 (docs/enterprise-assistant-similarity-h73c.md) — the PURE text side of the similarity check: does a student's question
// closely match the text of an open assignment's question or of its solution? Deterministic and local: no model, no network, no
// storage, no randomness. The assignment side (which assignments, read how) is assignment-similarity.js.
//
// NORMALIZATION (normalizeText): Unicode NFKC; invisible characters removed (zero-width and bidirectional marks, which could split a
// copied word in two); Arabic diacritics and the tatweel removed; the alef forms (أ إ آ ٱ) to ا, ى to ي, ة to ه, ؤ to و, ئ to ي, a
// lone ء dropped; Arabic-Indic and extended digits to 0-9; Latin lower-cased. Code and Cisco commands stay whole: a Latin token keeps
// its inner dots, slashes, colons, hashes and hyphens (192.168.10.1, g0/1, config-if), and multi-character operators (++, ==, %=) are
// tokens of their own.
//
// TOKENS (contentTokens): the Arabic definite article family (ال, وال, بال, كال, فال, لل) is taken off a word that stays at least
// three letters long; the question's own framing words (اشرح، ما، كيف، what, explain …) and politeness are dropped — they say nothing
// about WHICH task is asked, and a copied question wrapped in «حل لي هذا السؤال» must still match.
//
// THE DECISION (matchUnits), with the parameters frozen in FROZEN (chosen on the development set, evaluated once on the held-out set;
// docs/enterprise-assistant-similarity-h73c.md §3):
//   • EXACT: the question's normalized token sequence equals a unit's — a verbatim copy, however short;
//   • CONTAINMENT: the share of the question's distinct content tokens found in a unit is at least `threshold`, and at least
//     `minShared` of them are shared (a short generic question can never match by vocabulary alone). The method decides what a
//     "token" is for this rule: "tokens" (content words), "bigrams" (ordered pairs of adjacent content words) or "char4" (4-letter
//     slices of each content word).
// The result names nothing of the unit: only whether it matched.
//
// H7-3b-2 RF1 (B1, the answer-key oracle) — a SOLUTION unit is decided differently: what the student does not see must never be
// confirmed by a refusal. Measured on the stem rules, a correct short guess of a key («DHCP», «62») was refused and a wrong one was
// not. So for a solution unit (prepareSolutionUnit):
//   • NO exact rule;
//   • the share is measured on the SOLUTION's own features: the question must hold at least `threshold` of them, and at least
//     `minShared` — i.e. the student must paste most of the solution, so the refusal tells them nothing they did not already have;
//   • a solution of fewer than MIN_SOLUTION_TOKENS content tokens (a key, a number, a command line, a short sentence) is never compared:
//     guessing it whole is easy, and a refusal would confirm the guess.
// The stem side and FROZEN are unchanged.

/** Invisible characters: the soft hyphen, joiners, zero-width and bidirectional marks, variation selectors, fillers and the BOM. */
const isInvisible = c => c === 0x00AD || c === 0x034F || c === 0x061C || c === 0x115F || c === 0x1160 || c === 0x17B4 || c === 0x17B5 || (c >= 0x180B && c <= 0x180F) ||
  (c >= 0x200B && c <= 0x200F) || (c >= 0x202A && c <= 0x202E) || (c >= 0x2060 && c <= 0x206F) || c === 0x3164 || (c >= 0xFE00 && c <= 0xFE0F) || c === 0xFEFF || c === 0xFFA0;
/** Removes every UTF-16 unit `drop` names, copying the runs between them (RF1 M1: linear, no per-character concatenation). Every code
 *  point the two predicates name is in the BMP, and a surrogate is never named, so testing code units is testing characters. */
const stripUnits = (text, drop) => {
  let out = "", start = 0;
  for (let i = 0; i < text.length; i++) if (drop(text.charCodeAt(i))) { out += text.slice(start, i); start = i + 1; }
  return start === 0 ? text : out + text.slice(start);
};
const stripInvisible = text => stripUnits(text, isInvisible);
/** Arabic diacritics and Quranic marks (U+0610–061A, 064B–065F, 0670, 06D6–06DC, 06DF–06E8, 06EA–06ED) and the tatweel (U+0640). */
const isDiacritic = c => (c >= 0x0610 && c <= 0x061A) || (c >= 0x064B && c <= 0x065F) || c === 0x0670 || (c >= 0x06D6 && c <= 0x06DC) || (c >= 0x06DF && c <= 0x06E8) || (c >= 0x06EA && c <= 0x06ED) || c === 0x0640;
const stripDiacritics = text => stripUnits(text, isDiacritic);
const LETTER_MAP = Object.freeze({ "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي", "ء": "" });
const LETTERS = /[أإآٱىةؤئء]/g;
const DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
const digitOf = ch => { const c = ch.charCodeAt(0); return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660); };

/** The normalized text (see the header). Never throws: anything that is not a string is "". */
function normalizeText(raw) {
  if (typeof raw !== "string") return "";
  return stripDiacritics(stripInvisible(raw.normalize("NFKC"))).replace(LETTERS, ch => LETTER_MAP[ch]).replace(DIGITS, digitOf).toLowerCase();
}

// An Arabic word; a Latin / code token with its inner punctuation (dots, slashes, colons, hashes, hyphens) kept; or an operator.
const TOKEN = /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3]+|[a-z0-9_]+(?:[./:#-][a-z0-9_]+)*|[+\-*/%=<>!&|^]{2,}|[#$]/g;
const ARTICLES = Object.freeze(["وال", "بال", "كال", "فال", "لل", "ال"]);

/** The normalized tokens of a text, in order (the article family taken off an Arabic word that stays three letters or longer). */
function tokensOf(raw) {
  const out = [];
  for (const t of normalizeText(raw).match(TOKEN) || []) {
    let w = t;
    for (const a of ARTICLES) if (w.startsWith(a) && w.length - a.length >= 3) { w = w.slice(a.length); break; }
    out.push(w);
  }
  return out;
}

// The framing words of a question and of a request, normalized as tokensOf writes them (articles off). They name no task.
const STOP = new Set([
  // Arabic: question words, particles, pronouns, demonstratives, the verbs that frame a task, and politeness
  "ما", "ماذا", "مادا", "كيف", "لماذا", "ليش", "ليه", "متي", "اين", "وين", "هل", "من", "في", "علي", "الي", "عن", "مع", "او", "ام", "و", "ثم",
  "ان", "اذا", "لو", "لا", "لم", "لن", "قد", "كل", "عند", "بعد", "قبل", "حتي", "كان", "يكون", "تكون", "هو", "هي", "هم", "هما", "انا", "انت",
  "نحن", "انتم", "هذا", "هذه", "ذلك", "تلك", "هاد", "هاي", "هيك", "شو", "ايش", "اي", "ايه", "التي", "الذي", "الذين", "اللي", "لي", "لك",
  "به", "بها", "له", "لها", "فيه", "فيها", "منه", "منها", "عليه", "عليها", "بس", "بدي", "بدنا", "ممكن", "يمكن", "رجاء", "ارجو", "لوسمحت",
  "سمحت", "فضلك", "ساعدني", "ساعدنا", "اعطني", "اعطيني", "قل", "قلي", "اشرح", "اشرحي", "وضح", "وضحي", "اذكر", "اكتب", "اكتبي", "عرف",
  "احسب", "جد", "اوجد", "بين", "صف", "علل", "اعط", "اعطي", "حل", "حلل", "جاوب", "اجب", "سوال", "سؤال", "اسيله", "اجابه", "جواب", "التالي",
  "تالي", "تاليه", "التاليه", "الاتي", "اتي", "ذين", "وما", "وماذا", "وكيف", "ولماذا", "وهل", "ومن", "وفي", "واين", "ومتي", "وشو", "هنا", "يعني", "معني", "مثلا", "رح", "عم", "كمان", "صحيح", "صح", "خطا", "تمرين", "واجب", "رقم",
  // English: articles, pronouns, auxiliaries, question words, the verbs that frame a task, politeness
  "a", "an", "the", "of", "to", "in", "on", "at", "for", "by", "with", "from", "as", "and", "or", "is", "are", "was", "were", "be", "been",
  "do", "does", "did", "what", "how", "why", "which", "who", "when", "where", "this", "that", "these", "those", "it", "its", "i", "me", "my",
  "you", "your", "we", "can", "could", "would", "should", "please", "explain", "describe", "write", "find", "calculate", "solve", "answer",
  "question", "give", "tell", "help", "following", "about", "mean", "means", "meaning"
]);

/** The content tokens of a text: tokensOf without the framing words, in order. */
const contentTokens = raw => tokensOf(raw).filter(t => !STOP.has(t));

/** The features one method compares (a Set). */
function featuresOf(tokens, method) {
  if (method === "bigrams") { const s = new Set(); for (let i = 0; i + 1 < tokens.length; i++) s.add(tokens[i] + " " + tokens[i + 1]); return s; }
  if (method === "char4") { const s = new Set(); for (const t of tokens) { const w = "_" + t + "_"; if (w.length <= 4) s.add(w); else for (let i = 0; i + 4 <= w.length; i++) s.add(w.slice(i, i + 4)); } return s; }
  return new Set(tokens);
}

/**
 * FROZEN — the parameters chosen on the development set (docs/enterprise-assistant-similarity-h73c.md §3). Changing any of them is a
 * new evaluation: the record's development and held-out numbers stop describing the code.
 */
const FROZEN = Object.freeze({ method: "char4", minShared: 12, threshold: 0.5 });

/** A prepared unit: its exact key and its content tokens. Prepare each unit once, compare many questions against it. */
function prepareUnit(text) {
  const all = tokensOf(text);
  return { exact: all.join(" "), content: all.filter(t => !STOP.has(t)) };   // contentTokens(text), without tokenizing twice (RF1 M1)
}

/** A prepared question. */
const prepareQuestion = text => prepareUnit(text);

/** RF1 (B1) — the fewest content tokens a solution unit needs to be compared at all (see the header). */
const MIN_SOLUTION_TOKENS = 12;
/** A prepared SOLUTION unit: no exact key; its content tokens. */
function prepareSolutionUnit(text) {
  return { side: "solution", exact: null, content: contentTokens(text) };
}

/** The containment of the question in one unit, under a method: { shared, share }. */
function containment(question, unit, method) {
  const q = featuresOf(question.content, method);
  if (!q.size) return { shared: 0, share: 0 };
  const u = featuresOf(unit.content, method);
  let shared = 0;
  for (const f of q) if (u.has(f)) shared += 1;
  return { shared, share: shared / q.size };
}

/**
 * RF1 (B1) — whether the question holds most of ONE solution unit: { shared, share } over the SOLUTION's features, and the match. A
 * solution under MIN_SOLUTION_TOKENS content tokens never matches.
 */
function solutionMatches(question, unit, params = FROZEN) {
  if (unit.content.length < MIN_SOLUTION_TOKENS) return false;
  const u = featuresOf(unit.content, params.method);
  if (!u.size) return false;
  const q = featuresOf(question.content, params.method);
  let shared = 0;
  for (const f of u) if (q.has(f)) shared += 1;
  return shared >= params.minShared && shared / u.size >= params.threshold;
}

/** Whether ONE prepared question matches ONE prepared unit, under the given parameters (FROZEN by default). */
function unitMatches(question, unit, params = FROZEN) {
  if (unit.side === "solution") return solutionMatches(question, unit, params);
  if (question.exact && question.exact === unit.exact) return true;
  const { shared, share } = containment(question, unit, params.method);
  return shared >= params.minShared && share >= params.threshold;
}

/** Whether the question matches ANY of the prepared units. → boolean only: never which unit. */
function matchUnits(question, units, params = FROZEN) {
  const q = typeof question === "string" ? prepareQuestion(question) : question;
  for (const u of units) if (unitMatches(q, u, params)) return true;
  return false;
}

module.exports = { normalizeText, tokensOf, contentTokens, prepareUnit, prepareSolutionUnit, prepareQuestion, containment, solutionMatches, unitMatches, matchUnits, featuresOf, FROZEN, MIN_SOLUTION_TOKENS, STOP };

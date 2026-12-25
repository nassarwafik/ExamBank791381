// AI1 (docs/enterprise-assistant-retrieval-ai1.md §3) — the text rules of the student assistant's retrieval index: how a book passage
// and a student's question become the same search terms. Pure and deterministic; no I/O.
//
//   1. digits: Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits become 0-9, the Arabic decimal / thousands marks «٫ ٬» become
//      «. ,» (NFKC does not fold them);
//   2. the books' Arabic search normalization, SHARED with the reader's in-book search (src/learning/content/searchNormalize.ts, compiled
//      for the API by scripts/build-shared-finalization.mjs and drift-guarded): NFKC, invisible format marks dropped, tashkeel and tatweel
//      stripped, «أ إ آ ٱ» → «ا», «ى» → «ي», «ة» → «ه», lower case;
//   3. tokens: anything that is not a letter, a digit or one of «. # + _ / -» separates tokens (so «C#», «C++», «192.168.1.0/24»,
//      «f0/1», «Console.WriteLine» survive); a token is cut where Arabic meets Latin or digits («بـVLAN» → «ب» «vlan»); a compound token
//      («console.writeline», «/24», «192.168.1.1») also yields its distinct parts once, so «WriteLine» or «24» alone still find it;
//   4. stop words (Arabic and English function words; Cisco / SQL keywords such as «no», «show», «and», «or», «in» are NOT stop words);
//   5. Arabic light stemming: the light stemmer of Larkey et al. (the «Light10» rules) — ONE prefix of «ال وال بال كال فال لل و» (a one-letter
//      prefix only on a word of 4+ letters; at least 2 letters stay), then the suffixes «ها ان ات ون ين يه ه ي» in that order (each only if
//      2+ letters stay), with two additions: the alef of an accusative tanween («عددًا») and an attached two-letter pronoun («هما هم هن
//      كما كم») are removed before those suffixes. This is how «الشبكة», «شبكات», «للشبكة» and «والشبكه» meet. A Latin word of 4+ letters loses a plural «s»
//      (not «ss»): «routers» → «router». Digits, code and command tokens are kept as they are.
const { normalizeSearchText } = require("../shared-finalization/learning/content/searchNormalize");

const DIGITS = /[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/g;
const foldDigit = ch => {
  const c = ch.charCodeAt(0);
  if (c >= 0x0660 && c <= 0x0669) return String(c - 0x0660);
  if (c >= 0x06f0 && c <= 0x06f9) return String(c - 0x06f0);
  return c === 0x066b ? "." : ",";
};

/** Step 1 + 2: the folded form of a text (also used to compare the evaluation's evidence with a passage). */
function foldText(text) {
  if (typeof text !== "string" || !text) return "";
  return normalizeSearchText(text.replace(DIGITS, foldDigit).replace(/[`*]/g, " "));
}

const ARABIC = /[\u0600-\u06FF]/;
const ARABIC_RUN = /[\u0600-\u06FF]+|[^\u0600-\u06FF]+/g;
const HAS_WORD = /[\p{L}\p{N}]/u;
const COMPOUND_SPLIT = /[./_-]+/;

const STOP_WORDS = new Set([
  // Arabic function and question words, in their folded spelling (step 2), before stemming.
  "في", "من", "الي", "علي", "عن", "ما", "ماذا", "لماذا", "كيف", "متي", "اين", "هل", "هو", "هي", "هم", "هما", "انا", "انت", "نحن",
  "كم", "هذا", "هذه", "ذلك", "تلك", "هذان", "هاتان", "هولاء", "التي", "الذي", "الذين", "اللذان", "ان", "او", "ثم", "لا", "لم", "لن", "قد",
  "كل", "بين", "مع", "عند", "حتي", "اذا", "كان", "كانت", "يكون", "تكون", "و", "ب", "ل", "ك", "ف", "ال", "اي", "ايه", "به", "بها",
  "له", "لها", "فيه", "فيها", "منه", "منها", "عليه", "عليها", "الا", "اما", "لكن", "بل", "يا", "مثلا", "ايضا",
  // English function words only (never a Cisco / SQL / C# keyword).
  "the", "a", "an", "of", "is", "are", "what", "how", "which", "why", "does",
]);

const PREFIXES = ["ال", "وال", "بال", "كال", "فال", "لل", "و"];
/** Attached pronouns of two letters, removed first when 3+ letters stay («مجموعهما» → «مجموع», «منازلهم» → «منازل»). */
const PRONOUNS = ["هما", "كما", "هم", "هن", "كم"];
const SUFFIXES = ["ها", "ان", "ات", "ون", "ين", "يه", "ه", "ي"];

/** Step 5 — the Arabic light stem of one folded Arabic token. */
function stemArabic(word) {
  let w = word;
  for (const p of PREFIXES) {
    if (p.length === 1 && w.length < 4) continue;
    if (w.length > p.length + 1 && w.startsWith(p)) { w = w.slice(p.length); break; }
  }
  // the alef of an accusative tanween («عددًا» → «عددا» once folded) on a word of 4+ letters: «عددا» meets «عدد».
  if (w.length >= 4 && w.endsWith("ا")) w = w.slice(0, -1);
  for (const s of PRONOUNS) if (w.length >= s.length + 3 && w.endsWith(s)) { w = w.slice(0, w.length - s.length); break; }
  for (const s of SUFFIXES) if (w.length >= s.length + 2 && w.endsWith(s)) w = w.slice(0, w.length - s.length);
  return w;
}
const stemLatin = word => (/^[a-z]{4,}s$/.test(word) && !word.endsWith("ss") ? word.slice(0, -1) : word);

function termOf(piece) {
  if (!piece || STOP_WORDS.has(piece)) return null;
  if (ARABIC.test(piece)) {
    const stem = stemArabic(piece);
    return stem && !STOP_WORDS.has(stem) ? stem : null;
  }
  return HAS_WORD.test(piece) ? stemLatin(piece) : null;
}

/** The search terms of a text, in order (a term may repeat). The same function reads the books and the questions. */
function tokenize(text) {
  const folded = foldText(text).replace(/[^\p{L}\p{N}\p{M}.#+_/\s-]+/gu, " ");
  const out = [];
  for (const raw of folded.split(/\s+/)) {
    if (!raw) continue;
    for (const run of raw.match(ARABIC_RUN) || []) {
      // trailing sentence dots / dashes and leading dots belong to the sentence, not the token («IPv4.» → «ipv4»); a leading «/» stays («/24»).
      const token = run.replace(/[.\-_/]+$/, "").replace(/^[.\-_]+/, "");
      if (!token) continue;
      const whole = termOf(token);
      if (whole) out.push(whole);
      if (COMPOUND_SPLIT.test(token)) {
        const seen = new Set([whole]);
        for (const part of token.split(COMPOUND_SPLIT)) {
          const t = part && part !== token ? termOf(part) : null;
          if (t && !seen.has(t)) { seen.add(t); out.push(t); }
        }
      }
    }
  }
  return out;
}

/**
 * Step 6 — the LOOSE companion terms: for each Arabic term, the term without a leading present-tense / first-person verb prefix
 * («ي ت ن ا», only when 3+ letters stay), marked with «~» so it never meets a strict term. «يقلب» and «قلب» share «~قلب», «تفحص» and
 * «فحص» share «~فحص». The index weighs a loose match at LOOSE_WEIGHT of a strict one (retrieval-index.js).
 */
function looseTerms(terms) {
  const out = [];
  for (const t of terms) {
    if (!ARABIC.test(t)) continue;
    out.push("~" + (t.length >= 4 && /^[اينت]/.test(t) ? t.slice(1) : t));
  }
  return out;
}

module.exports = { foldText, tokenize, looseTerms, stemArabic, STOP_WORDS };

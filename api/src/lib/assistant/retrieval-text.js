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
//   5. Arabic light stemming: the light stemmer of Larkey et al. (the «Light10» rules) — ONE prefix of «ال وال بال كال فال لل» (at least 2
//      letters stay), then the suffixes «ها ان ات ون ين يه ه ي» in that order (each only if 2+ letters stay; «ان ين ون يه» only if 3+
//      stay, so «مكان» and «بيان» keep theirs), with two additions: the alef of an accusative tanween («عددًا») and an attached two-letter
//      pronoun («هما هم هن كما كم») are removed before those suffixes. The conjunction «و» (RF1): a leading «و» is as often the word's
//      own letter («وحدة», «وسيط», «واجهة») as «and» («وشبكة»), so the main term keeps it, and a word of 5+ letters also gives the stem
//      without it — «واجهة» meets «الواجهة», «وشبكة» meets «شبكة», and «وحدة» no longer meets «حد». This is how «الشبكة», «شبكات»,
//      «للشبكة» and «والشبكه» meet. A Latin word of 4+ letters loses a plural «s» (not «ss»): «routers» → «router». Digits, code and
//      command tokens are kept as they are.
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
  // an article written apart from its word with a tatweel («والـ VLAN», «بالـ IP»): the tatweel is stripped, the prefix stays alone.
  "وال", "بال", "كال", "فال", "لل",
  // English function words only (never a Cisco / SQL / C# keyword).
  "the", "a", "an", "of", "is", "are", "what", "how", "which", "why", "does",
]);

const PREFIXES = ["ال", "وال", "بال", "كال", "فال", "لل", "و"];
/** The conjunction «و» is removed only from a word of this many letters or more («وشبكة» → «شبك»; «وحدة», «وقت» keep it). */
const WAW_MIN_LENGTH = 5;
/** Attached pronouns of two letters, removed first when 3+ letters stay («مجموعهما» → «مجموع», «منازلهم» → «منازل»). */
const PRONOUNS = ["هما", "كما", "هم", "هن", "كم"];
const SUFFIXES = ["ها", "ان", "ات", "ون", "ين", "يه", "ه", "ي"];
/** Suffixes removed only when 3+ letters stay: «مكان», «بيان», «زمن» keep their «ان» / «ين» («مكان» would become «مك»). «ات» and «ها»
 *  keep the 2-letter rule, so «لغات» still meets «لغة». */
const LONG_STEM_SUFFIXES = new Set(["ان", "ين", "ون", "يه"]);

/**
 * Step 5 — the Arabic light stem of one folded Arabic token. The one-letter prefix «و» is removed only when `stripWaw` is set: a
 * leading «و» is as often the word's own first letter («وحدة», «وسيط», «واجهة») as the conjunction «and» («وشبكة»), so termsOf
 * keeps it in the main term and adds the stripped stem only for a word long enough to be «و» + a word of 4+ letters.
 */
function stemArabic(word, stripWaw = false) {
  let w = word;
  for (const p of PREFIXES) {
    if (p === "و" && !stripWaw) continue;
    if (p.length === 1 && w.length < WAW_MIN_LENGTH) continue;
    if (w.length > p.length + 1 && w.startsWith(p)) { w = w.slice(p.length); break; }
  }
  // the alef of an accusative tanween («عددًا» → «عددا» once folded) on a word of 4+ letters: «عددا» meets «عدد».
  if (w.length >= 4 && w.endsWith("ا")) w = w.slice(0, -1);
  for (const s of PRONOUNS) if (w.length >= s.length + 3 && w.endsWith(s)) { w = w.slice(0, w.length - s.length); break; }
  for (const s of SUFFIXES) if (w.length >= s.length + (LONG_STEM_SUFFIXES.has(s) ? 3 : 2) && w.endsWith(s)) w = w.slice(0, w.length - s.length);
  return w;
}
const stemLatin = word => (/^[a-z]{4,}s$/.test(word) && !word.endsWith("ss") ? word.slice(0, -1) : word);

/** The terms of one token: none (a stop word), one, or for a word that may begin with the conjunction «و» its two readings. */
function termsOf(piece) {
  if (!piece || STOP_WORDS.has(piece)) return [];
  if (ARABIC.test(piece)) {
    const out = [];
    for (const stem of [stemArabic(piece), stemArabic(piece, true)]) if (stem && !STOP_WORDS.has(stem) && !out.includes(stem)) out.push(stem);
    return out;
  }
  return HAS_WORD.test(piece) ? [stemLatin(piece)] : [];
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
      const whole = termsOf(token);
      out.push(...whole);
      if (COMPOUND_SPLIT.test(token)) {
        const seen = new Set(whole);
        for (const part of token.split(COMPOUND_SPLIT)) {
          for (const t of part && part !== token ? termsOf(part) : []) if (!seen.has(t)) { seen.add(t); out.push(t); }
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

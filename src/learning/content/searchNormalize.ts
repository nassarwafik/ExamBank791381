// The ONE Arabic search normalization of the learning books (L3-A), kept in a leaf module with no imports so the API can share it:
// scripts/build-shared-finalization.mjs compiles this file to api/src/lib/shared-finalization/learning/content/searchNormalize.js, where
// the assistant retrieval index (AI1, api/src/lib/assistant/retrieval-text.js) folds text with byte-identical rules to the reader's
// in-book search. The drift test regenerates it on every run, so the two can never differ.

/** Normalize Arabic spelling for search, without modifying original titles. */
export function normalizeSearchText(text: string): string {
  return text.normalize("NFKC")
    // Invisible format characters (ZWNJ / ZWJ, bidi marks, Arabic letter mark) and sentence punctuation attached to a word.
    // Technical characters (. / - + _ #) are kept: index and query share this normalization, so "IPv4" or "/24" still match.
    .replace(/\p{Cf}/gu, "")
    .replace(/[\u061F\u060C\u061B?!,;:"'\u00AB\u00BB()[\]{}\u2026]/g, " ")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/\s+/g, " ").trim();
}

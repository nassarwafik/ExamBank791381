// CE12 (docs/enterprise-csharp-editor-review-ce.md §22) — SEARCH IN EVERY FILE of the C# studio (Ctrl+Shift+F) and QUICK OPEN of a
// file by its name (Ctrl+P), as in a real IDE once a program has grown to several files. Pure: the files' text as the editor holds it,
// never sent anywhere; no React, no DOM. Nothing in the lab, the Runner or grading changes.

import type { CsFile } from "./csharpProject";

export type SearchOptions = { caseSensitive?: boolean; wholeWord?: boolean };
/** One match: its file (index in the tab order), its line and column (1-based, in the file's own lines), its length, and its line's text. */
export type SearchHit = { file: number; line: number; column: number; length: number; text: string };
export type SearchResult = { hits: SearchHit[]; total: number; files: number; clipped: boolean };

/** At most this many matches are listed (the count says how many there are). */
export const SEARCH_HITS_MAX = 200;
/** A query longer than this is not searched (a line of code is shorter). */
export const SEARCH_QUERY_MAX = 200;
/** A line's text shown with its match is cut to this many characters around the match. */
export const SEARCH_LINE_MAX = 120;

const WORD = /[A-Za-z0-9_]/;
const isWordAt = (s: string, i: number) => i >= 0 && i < s.length && WORD.test(s[i]);

/** Every place `query` appears in the files — literal text (never a pattern), in tab order, then line, then column. */
export function searchProject(files: readonly CsFile[], query: string, options: SearchOptions = {}): SearchResult {
  const empty: SearchResult = { hits: [], total: 0, files: 0, clipped: false };
  if (!query || query.length > SEARCH_QUERY_MAX || query.includes("\n")) return empty;
  const needle = options.caseSensitive ? query : query.toLowerCase();
  const hits: SearchHit[] = [];
  const inFiles = new Set<number>();
  let total = 0;
  files.forEach((f, file) => {
    f.source.split("\n").forEach((raw, i) => {
      const hay = options.caseSensitive ? raw : raw.toLowerCase();
      for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + needle.length)) {
        if (options.wholeWord && (isWordAt(raw, at - 1) || isWordAt(raw, at + needle.length))) continue;
        total++;
        inFiles.add(file);
        if (hits.length < SEARCH_HITS_MAX) hits.push({ file, line: i + 1, column: at + 1, length: needle.length, text: raw });
      }
    });
  });
  return { hits, total, files: inFiles.size, clipped: total > hits.length };
}

/** A hit's line as shown: its leading spaces dropped and, when long, cut around the match — before / match / after. */
export function hitParts(hit: SearchHit): { before: string; match: string; after: string } {
  const start = hit.column - 1;
  const lead = hit.text.length - hit.text.trimStart().length;
  let from = Math.min(lead, start);
  let to = hit.text.length;
  if (to - from > SEARCH_LINE_MAX) {
    from = Math.max(from, start - Math.floor((SEARCH_LINE_MAX - hit.length) / 2));
    to = Math.min(to, from + SEARCH_LINE_MAX);
  }
  return {
    before: (from > lead ? "…" : "") + hit.text.slice(from, start),
    match: hit.text.slice(start, start + hit.length),
    after: hit.text.slice(start + hit.length, to).trimEnd() + (to < hit.text.length ? "…" : ""),
  };
}

/** Quick open: the files whose name holds the typed letters IN ORDER (case ignored), best first — a name that starts with what was
 *  typed, then one that holds it together, then letters apart (the fewer gaps the better); ties keep the tab order. Empty: every file. */
export function quickOpen(files: readonly CsFile[], typed: string): number[] {
  const q = typed.trim().toLowerCase();
  const all = files.map((_, i) => i);
  if (!q) return all;
  const scored: { i: number; score: number }[] = [];
  files.forEach((f, i) => {
    const name = f.name.toLowerCase();
    if (name.startsWith(q)) { scored.push({ i, score: 0 }); return; }
    if (name.includes(q)) { scored.push({ i, score: 1 }); return; }
    let at = -1, gaps = 0;
    for (const ch of q) {
      const next = name.indexOf(ch, at + 1);
      if (next < 0) return;
      if (next > at + 1 && at >= 0) gaps++;
      at = next;
    }
    scored.push({ i, score: 2 + gaps });
  });
  return scored.sort((a, b) => a.score - b.score || a.i - b.i).map(s => s.i);
}

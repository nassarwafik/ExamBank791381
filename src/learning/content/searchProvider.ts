import type { SearchEntry } from "./search";
// The normalization lives in a leaf module (shared with the API's assistant retrieval index, AI1); re-exported here unchanged.
import { normalizeSearchText } from "./searchNormalize";

export { normalizeSearchText };

/** A result contains public manifest metadata only, never page bodies or answer keys. */
export interface SearchResult {
  courseId: string;
  moduleId: string;
  lessonId: string;
  pageId: string;
  title: string;
  matchedField: "title" | "keyword";
  snippet?: string;
}

export interface SearchScope {
  courseId: string;
  /** The release set, always explicit (fails closed): student callers pass the module ids from the authenticated
   *  release list; only teacher-only callers pass "all". Anything else returns no results. */
  allowedModuleIds: ReadonlySet<string> | "all";
}

export interface SearchProvider {
  query(text: string, scope: SearchScope): SearchResult[];
}

/** Lightweight, deterministic title/keyword index; never imports content bodies. */
export function createTitleKeywordSearchProvider(entries: readonly SearchEntry[]): SearchProvider {
  const index = entries.map(entry => ({
    entry, title: normalizeSearchText(entry.title),
    keywords: entry.keywords.map(normalizeSearchText),
  }));
  return {
    query(text, scope) {
      const terms = normalizeSearchText(text).split(" ").filter(Boolean);
      const released = scope.allowedModuleIds;
      if (!terms.length || !scope.courseId || (released !== "all" && !(released instanceof Set))) return [];
      const results: SearchResult[] = [];
      for (const { entry, title, keywords } of index) {
        // Restrict candidates BEFORE title/keyword matching and result creation.
        if (entry.courseId !== scope.courseId) continue;
        if (released !== "all" && !released.has(entry.moduleId)) continue;
        const matchedTitle = terms.every(term => title.includes(term));
        const matchedAny = terms.every(term => title.includes(term) || keywords.some(k => k.includes(term)));
        if (!matchedAny) continue;
        results.push({
          courseId: entry.courseId,
          moduleId: entry.moduleId,
          lessonId: entry.lessonId,
          pageId: entry.pageId,
          title: entry.title,
          matchedField: matchedTitle ? "title" : "keyword",
        });
      }
      return results;
    },
  };
}

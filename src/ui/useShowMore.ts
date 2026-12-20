import { useState } from "react";

/**
 * DC2 (owner request 2026-12-18) — a long list shows its first `step` rows and offers «عرض المزيد» / «عرض الكل» / «عرض أقل».
 *
 * Presentation only: every row stays in the document (the caller marks a row past the limit with `beyondClass(i)`), so print,
 * CSV export, search in the page and the existing tests still see the whole list; on screen a row past the limit is not drawn
 * (`.eb-list-beyond`, screen media only — show-more.css, loaded with ShowMoreBar) and therefore not reachable by the keyboard or a screen reader until it is shown.
 * `resetKey` puts the list back to its first rows (a new filter, a new scope).
 */
export function useShowMore(total: number, step: number, resetKey: string = "") {
  // Forget the old limit even if the next list fits on one page and nobody clicks its controls.
  // Otherwise a trip from A to B and back to A silently restores A's expanded list.
  const [saved, setSaved] = useState({ key: resetKey, limit: step });
  if (saved.key !== resetKey) setSaved({ key: resetKey, limit: step });
  const limit = saved.key === resetKey ? saved.limit : step;
  const setLimit = (next: number) => setSaved({ key: resetKey, limit: next });
  const shown = Math.min(total, limit);
  return {
    total, step, shown,
    hidden: Math.max(0, total - limit),
    expanded: limit > step,
    beyondClass: (index: number) => (index >= limit ? " eb-list-beyond" : ""),
    more: () => setLimit(limit + step),
    all: () => setLimit(Math.max(step, total)),
    less: () => setLimit(step)
  };
}

export type ShowMore = ReturnType<typeof useShowMore>;

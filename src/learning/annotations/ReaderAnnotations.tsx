import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import { QUOTE_MAX, QUOTE_MIN } from "./annotationsClient";
import type { ReaderAnnotationsApi } from "./useReaderAnnotations";
import "./annotations.css";

// Phase L.5 — the Reader's PRIVATE annotations for a student: the selection chip that highlights a
// passage (the «ملاحظاتي» panel, opened on demand, is AnnotationsPanel.tsx) (the state hook and the highlight painter live in useReaderAnnotations.ts). Everything here is mounted only when the
// host hands the Reader an annotations client (the student portal); a teacher preview has none.

/** Direction marks (NET6) are not text: the same passage with and without them is one passage. */
const bare = (quote: string) => quote.replace(/[\u200e\u200f]/g, "");

/** The selected passage inside the page article, collapsed as the server stores it, with where to show the chip. */
function readSelection(contentRoot: HTMLElement | null): { quote: string; top: number; left: number } | null {
  const sel = typeof window.getSelection === "function" ? window.getSelection() : null;
  const article = contentRoot?.querySelector(".learning-reader-page");
  if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !article) return null;
  if (!sel.anchorNode || !sel.focusNode || !article.contains(sel.anchorNode) || !article.contains(sel.focusNode)) return null;
  const quote = sel.toString().replace(/\s+/g, " ").trim();
  if (!quote) return null;
  const rect = sel.getRangeAt(0).getBoundingClientRect?.();
  const top = rect ? Math.min(Math.max(rect.bottom + 8, 8), window.innerHeight - 56) : 8;
  const left = rect ? Math.min(Math.max(rect.left + rect.width / 2, 72), window.innerWidth - 72) : 72;
  return { quote, top, left };
}

/**
 * «تظليل» — appears under a passage the student selects in the page text. Pressing it never steals the selection
 * (pointerdown is prevented), so it works with a mouse, a pen and a finger alike.
 */
export function HighlightChip({ contentRef, pageId, api }: { contentRef: RefObject<HTMLElement | null>; pageId: string; api: ReaderAnnotationsApi }) {
  const [sel, setSel] = useState<{ quote: string; top: number; left: number } | null>(null);
  useEffect(() => {
    const onChange = () => setSel(readSelection(contentRef.current));
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [contentRef]);
  if (!sel || api.state.status !== "ready") return null;
  const tooLong = sel.quote.length > QUOTE_MAX, tooShort = sel.quote.length < QUOTE_MIN;
  const already = api.state.data.highlights.some(h => h.pageId === pageId && bare(h.quote) === bare(sel.quote));
  const style = { "--eb-hl-chip-top": sel.top + "px", "--eb-hl-chip-left": sel.left + "px" } as CSSProperties;
  return (
    <div className="learning-reader-hl-chip" style={style} role="group" aria-label="المقطع المحدد">
      {tooLong ? (
        <span className="learning-reader-hl-chip-note">حدّد مقطعًا أقصر (حتى {QUOTE_MAX} حرف)</span>
      ) : (
        <button
          type="button"
          className="eb-button is-small is-primary"
          disabled={api.busy || tooShort || already}
          onPointerDown={e => e.preventDefault()}
          onMouseDown={e => e.preventDefault()}
          onClick={async () => { await api.highlight(pageId, sel.quote); window.getSelection()?.removeAllRanges(); setSel(null); }}
        >
          {already ? "مظلّل" : "تظليل"}
        </button>
      )}
    </div>
  );
}

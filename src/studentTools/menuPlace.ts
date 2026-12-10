// CE11b (docs/enterprise-csharp-editor-review-ce.md §21; owner request 2026-12-10) — where a small menu opens: under the control that
// opened it, its start edge on that control's start edge (the right edge in RTL, the left in LTR), kept inside its box.

export interface MenuPlaceInput {
  anchorLeft: number; anchorRight: number;   // the control that opened the menu (viewport pixels)
  boxLeft: number; boxWidth: number;         // the menu's positioned box
  menuWidth: number;
  rtl: boolean;
}

/** The menu's `left`, in pixels from its box's left edge. */
export function menuLeft(p: MenuPlaceInput): number {
  const wanted = p.rtl ? p.anchorRight - p.boxLeft - p.menuWidth : p.anchorLeft - p.boxLeft;
  return Math.max(0, Math.min(wanted, Math.max(0, p.boxWidth - p.menuWidth)));
}

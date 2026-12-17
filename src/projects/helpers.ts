// Presentational helpers for the generic Project Tracker. All progress math is computed on the backend
// and returned ready-made; these only label statuses and filter/search already-computed cards.
import type { StageStatus, StudentCard, StudentFilter } from "./types";
import { isNotStarted, isStalled, type CardForm } from "./studentCardsView";

export const STATUS_META: Record<StageStatus, { label: string; icon: string; className: string }> = {
  not_started: { label: "لم يبدأ", icon: "⬜", className: "status-not-started" },
  in_progress: { label: "قيد التنفيذ", icon: "🟡", className: "status-in-progress" },
  ready_for_review: { label: "جاهز للفحص", icon: "🔵", className: "status-ready" },
  approved: { label: "تم الاعتماد", icon: "✅", className: "status-approved" }
};

export function statusLabel(status: StageStatus): string {
  return (STATUS_META[status] || STATUS_META.not_started).label;
}

export function trackIcon(icon?: string): string {
  return icon || "📁";
}

/**
 * `forms` (optional): the class's exam form per student. «مكتملون» then lists only the students who finished everything —
 * every stage AND the form handed in (owner request 2026-12-17), the same reading as the card's green. A student without an
 * entry (no form for the class, or it could not be read) is read on the stages alone, as before.
 */
export function filterStudentCards(cards: StudentCard[], filter: StudentFilter, search: string, lateThreshold: number, forms?: ReadonlyMap<string, CardForm>): StudentCard[] {
  const term = search.trim().toLowerCase();
  return cards.filter(card => {
    if (term && !(card.displayName.toLowerCase().includes(term) || String(card.code || "").toLowerCase().includes(term))) return false;
    switch (filter) {
      case "ready": return card.readyForReviewCount > 0;
      case "self": return (card.selfReportedCount || 0) > 0;                // Phase P6 — marks waiting for the teacher
      case "late": return !card.complete && card.overallProgress < lateThreshold;
      // Phase P-5 — «لم يبدأوا» and «بلا تحديث» never overlap (a never-started student is not «بلا تحديث»).
      case "not_started": return isNotStarted(card);
      case "complete": { const form = forms?.get(card.studentId); return card.complete && (!form || form.done); }
      case "stale": return isStalled(card);
      default: return true;
    }
  });
}

export function fmtDate(iso: string): string {
  return iso ? new Date(iso).toLocaleDateString("ar") : "—";
}

// Groups a track's stages by group, preserving order, for the accordion in student detail.
export function stagesByGroup<T extends { groupId: string; order: number; track: string }>(stages: T[], track: string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const s of stages.filter(x => x.track === track).sort((a, b) => a.order - b.order)) {
    if (!map.has(s.groupId)) map.set(s.groupId, []);
    map.get(s.groupId)!.push(s);
  }
  return map;
}

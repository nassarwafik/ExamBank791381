import StatCard from "../ui/StatCard";
import type { HomeKpis, ProgressState } from "./assignmentsHome";

const assignmentsCount = (n: number) => (n === 1 ? "واجب واحد" : n === 2 ? "واجبين" : n >= 3 && n <= 10 ? n + " واجبات" : n + " واجبًا");

/**
 * Phase 21G.2 — the assignments home KPI strip over the assignments in scope (class filter, current view). Figures that need the
 * server progress read show «—» when it is unavailable, never a zero that is not known. Assignments home P1: while the read is still
 * loading they say so («…», «جارٍ التحميل»), never «failed»; a failure is explained ONCE by ProgressNotice, not on every card.
 */
export default function AssignmentsHomeKpis({ kpis: k, progressState = "ready" }: { kpis: HomeKpis; progressState?: ProgressState }) {
  const loading = progressState === "loading" && !k.progressKnown;
  const unknown = loading ? "…" : "—", why = loading ? "جارٍ التحميل" : "غير متاح الآن";
  return (
    <section className="eb-assign-kpis" aria-label="ملخص الواجبات">
      <div className="eb-stat-grid is-primary">
        <StatCard primary label="مفتوحة الآن" value={k.open} tone={k.closingSoon > 0 ? "attention" : "neutral"} hint={k.closingSoon === 1 ? "واحد منها يُغلق خلال 48 ساعة" : k.closingSoon > 1 ? k.closingSoon + " منها تُغلق خلال 48 ساعة" : "لا شيء يُغلق خلال 48 ساعة"} />
        <StatCard primary label="بانتظار التصحيح" value={k.progressKnown ? k.pendingReview : unknown} tone={k.progressKnown && k.pendingReview > 0 ? "attention" : "neutral"} hint={!k.progressKnown ? why : k.pendingReview > 0 ? "في " + assignmentsCount(k.pendingAssignments) : "لا شيء بانتظارك"} />
        <StatCard primary label="يحاولون الآن" value={k.progressKnown ? k.active : unknown} tone={k.progressKnown && k.active > 0 ? "info" : "neutral"} hint={!k.progressKnown ? why : "طلاب في محاولة جارية"} />
        <StatCard primary label="نسبة التسليم" value={!k.progressKnown ? unknown : k.completion === null ? unknown : k.completion + "%"} tone={k.completion !== null && k.completion >= 80 ? "success" : "neutral"} hint={!k.progressKnown ? why : k.expected ? k.submitted + " من " + k.expected + " في الواجبات المفتوحة" : "لا توجد واجبات مفتوحة"} />
      </div>
    </section>
  );
}

/**
 * Assignments home P1 — the ONE place a failed progress read is reported, with a retry. role="status" (polite), not an alert:
 * the list keeps working and nothing the teacher did failed.
 */
export function ProgressNotice({ state, onRetry }: { state: ProgressState; onRetry: () => void }) {
  if (state !== "failed") return null;
  return (
    <div className="platform-notice eb-assign-progress-notice" role="status" aria-label="إحصاءات التسليم">
      <span>تعذّر تحميل إحصاءات التسليم والتصحيح. قائمة الواجبات تعمل كالمعتاد.</span>
      <button type="button" className="eb-button is-small" onClick={onRetry}>إعادة المحاولة</button>
    </div>
  );
}

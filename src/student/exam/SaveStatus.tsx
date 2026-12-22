import { IconCheck, IconRefresh, IconWarning } from "../../icons";
import { canManualRetry, formatLastSaved, saveStateHint, saveStateLabel, type SaveStateKind } from "../../studentSaveState";

/**
 * SaveStatus (UX-7b-1) — the ONE student-facing rendering of the derived save state. It receives the kind
 * already computed by `deriveSaveState` (server-confirmed revision, in-flight save, offline, exhausted retries)
 * and never inspects the save machinery itself. Global (one snapshot is saved), never per question. The canonical six labels
 * come from studentSaveState.ts unchanged.
 * Phase 21E.3 — the label is no longer a live region (it announced every pending → saving → saved cycle of every edit). The
 * page's single polite announcer says only the changes that matter (examAnnouncements.saveAnnouncement).
 */
// B1 review fix — `retryButton={false}` when the page shows its one retry button elsewhere (the running exam's sticky bar, ExamTopBar).
type Props = { kind: SaveStateKind; lastSavedAt: string; onRetry: () => void; retryButton?: boolean };

// Never label a permissively parsed date (e.g. "0" or February 30) as a
// confirmed server instant. The server writes UTC ISO with optional milliseconds.
function recoveryStamp(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString() !== value.replace(/(\d{2}:\d{2}:\d{2})Z$/, "$1.000Z")) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = instant.toDateString() === new Date().toDateString() ? ""
    : instant.getFullYear() + "-" + pad(instant.getMonth() + 1) + "-" + pad(instant.getDate());
  return { time: formatLastSaved(value), date };
}

export default function SaveStatus({ kind, lastSavedAt, onRetry, retryButton = true }: Props) {
  // B2 — also while a failed save waits for its automatic retry (up to 20 s): the student sees which answers the server holds.
  const recovery = kind === "offline" || kind === "error" || kind === "retrying" ? recoveryStamp(lastSavedAt) : null;
  const savedTime = kind === "saved" || kind === "pending" ? formatLastSaved(lastSavedAt) : "";
  const hint = saveStateHint(kind);
  const showRetry = retryButton && canManualRetry(kind);
  const Icon = kind === "saved" ? IconCheck : kind === "saving" || kind === "retrying" ? IconRefresh : kind === "offline" || kind === "error" ? IconWarning : null;
  return (
    <div className={"iex-save iex-save-" + kind}>
      <span className={"iex-save-state iex-save-" + kind}>
        {Icon && <Icon size={14} aria-hidden="true" />}
        {saveStateLabel(kind)}{savedTime ? " · آخر حفظ: " + savedTime : ""}
      </span>
      {(hint || recovery) && (
        <em className="iex-save-hint">
          {hint}
          {recovery && (
            <span> آخر حفظ مؤكّد: <bdi dir="ltr">{recovery.time}</bdi>{recovery.date && <> بتاريخ <bdi dir="ltr">{recovery.date}</bdi></>}</span>
          )}
        </em>
      )}
      {showRetry && <button type="button" className="eb-button is-small iex-retry-save" onClick={onRetry}>إعادة محاولة الحفظ</button>}
    </div>
  );
}

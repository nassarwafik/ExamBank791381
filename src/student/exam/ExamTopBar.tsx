import "./topbar-save.css";
import IconButton from "../../ui/IconButton";
import { IconChevronBack, IconHistory, IconRefresh, IconWarning } from "../../icons";
import { formatCountdown } from "../../examTimer";
import { canManualRetry, saveStateLabel, type SaveStateKind } from "../../studentSaveState";

/** The tone vocabulary of examTimer.countdownTone (kept local so examTimer.ts stays untouched). */
export type CountdownTone = "" | "warn" | "danger";

/**
 * ExamTopBar (UX-7b-1) — the one compact sticky region of the running exam: back, title, quiet context and, for a
 * timed live attempt, the countdown chip. The chip is presentation only: it receives the page's existing
 * `remainingMs` (server-anchored) and `countdownTone` — no clock is read here. `role="timer"` is implicitly
 * aria-live="off", so the per-second value is never announced.
 */
export type TopBarTimer = { remainingMs: number; tone: CountdownTone };

/**
 * B1 review fix (Phase E defect 1) — while answers are NOT reaching the server (offline, an automatic retry, retries exhausted) the
 * sticky bar also carries the save state: the page's save-status card scrolls out of view on a phone and on a desktop, so a sighted
 * student would otherwise see nothing. The chip shows the canonical label of the derived kind (studentSaveState.ts, unchanged) and,
 * for the exhausted state only, the page's ONE «إعادة محاولة الحفظ» button (moved here from the card, so it is never doubled). It is
 * not a live region: the page's single polite announcer already says these changes. Nothing is shown for saved / pending / saving.
 * B2 — `retry`, when given, decides whether the button is offered (the page also offers it while a failed save waits for its
 * automatic retry, and withholds it while a submit or the time-up finalize runs); absent, the exhausted state alone offers it.
 */
export type TopBarSave = { kind: SaveStateKind; onRetry: () => void; retry?: boolean };
const SAVE_PROBLEM_KINDS: ReadonlySet<SaveStateKind> = new Set<SaveStateKind>(["offline", "retrying", "error"]);
const showsTopBarSave = (kind: SaveStateKind) => SAVE_PROBLEM_KINDS.has(kind);

// UX-S3 (docs/enterprise-ux-student-s3.md §2.3) — the result page reuses this bar: there the page's own <h1> is the result heading,
// so the title renders as text (`titleAs="p"`), and its back control is named «رجوع» (the page keeps its «العودة إلى المهام» button).
// B2 Review Fix 2 — `backDisabled`: the page disables the back control while a strict exit saves and ends the attempt.
export default function ExamTopBar({ title, context, onBack, timer, titleAs = "h1", backLabel = "العودة إلى المهام", save = null, backDisabled = false }: { title: string; context: string; onBack: () => void; timer: TopBarTimer | null; titleAs?: "h1" | "p"; backLabel?: string; save?: TopBarSave | null; backDisabled?: boolean }) {
  const Title = titleAs;
  const saveProblem = save && showsTopBarSave(save.kind) ? save : null;
  const SaveIcon = saveProblem?.kind === "retrying" ? IconRefresh : IconWarning;
  return (
    <header className="iex-topbar">
      <IconButton label={backLabel} icon={<IconChevronBack size={18} className="eb-flip-rtl" />} onClick={onBack} className="iex-topbar-back" disabled={backDisabled} />
      <div className="iex-topbar-text">
        <Title className="iex-topbar-title">{title}</Title>
        {context && <p className="iex-topbar-context">{context}</p>}
      </div>
      {timer && (
        <div className={"iex-countdown " + timer.tone} role="timer" aria-label="الوقت المتبقي">
          <IconHistory size={16} aria-hidden="true" />
          <strong className="iex-countdown-clock">{formatCountdown(timer.remainingMs)}</strong>
        </div>
      )}
      {saveProblem && (
        <div className={"iex-topbar-save is-" + saveProblem.kind} data-testid="topbar-save">
          <span className="iex-topbar-save-label"><SaveIcon size={14} aria-hidden="true" />{saveStateLabel(saveProblem.kind)}</span>
          {(saveProblem.retry ?? canManualRetry(saveProblem.kind)) && <button type="button" className="eb-button is-small iex-retry-save" onClick={saveProblem.onRetry}>إعادة محاولة الحفظ</button>}
        </div>
      )}
    </header>
  );
}

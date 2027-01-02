import { QUIET_SAVE_FAILED, type StudioSaveFacts, type StudioSaveView } from "./saveFacts";

// ES8 — what the teacher must know about saving, on every step of the Studio: a save that failed (and why), a newer version on the server, and
// an exam the server has never held. Each says what is safe and offers the one action that helps. The saves themselves are the owner's.
type Props = {
  view: StudioSaveView;
  facts?: StudioSaveFacts;
  notice?: string;
  error?: string;
  /** The exam has a question: work worth a first save. */
  hasWork: boolean;
  busy: boolean;
  onSaveDraft?: () => void;
  onFinalize?: () => void;
};
export default function SaveAlerts({ view, facts, notice, error, hasWork, busy, onSaveDraft, onFinalize }: Props) {
  const issue = view === "failed" ? facts?.issue : null, retry = issue?.mode === "final" ? onFinalize : onSaveDraft;
  const nudge = view === "never" && hasWork && !error && onSaveDraft;
  return (
    <>
      {view === "conflict" && (
        <div className="st-banner is-error st-save-alert" role="alert" data-save-alert="conflict">
          <span>نسخة هذا الامتحان على الخادم تغيّرت بعد أن فتحته. تغييراتك باقية هنا ولم تُحفظ، والحفظ التلقائي متوقف حتى تختار.</span>
          {facts?.onOpenConflict && <button type="button" className="st-btn is-small" onClick={facts.onOpenConflict} disabled={busy}>حل التعارض</button>}
        </div>
      )}
      {issue && (
        <div className="st-banner is-error st-save-alert" role="alert" data-save-alert="failed">
          <span>{issue.kind === "offline" ? "تعذّر الحفظ لأن الخادم لا يُجيب. تحقّق من الاتصال بالإنترنت." : "لم يُحفظ الامتحان: " + issue.message} تغييراتك باقية في هذه الصفحة، فلا تغلقها قبل نجاح الحفظ.</span>
          {retry && <button type="button" className="st-btn is-small" onClick={retry} disabled={busy}>إعادة المحاولة</button>}
        </div>
      )}
      {error && error !== issue?.message && <div className="st-banner is-error" role="alert">{error}</div>}
      {nudge && (
        <div className="st-banner is-note st-save-alert" role="note" data-save-alert="never">
          <span>لم يُحفظ هذا الامتحان على الخادم بعد. بعد أول حفظ تُحفظ المسودة تلقائيًا.</span>
          <button type="button" className="st-btn is-small" onClick={onSaveDraft} disabled={busy}>احفظ المسودة الآن</button>
        </div>
      )}
      {notice && !(issue && notice.startsWith(QUIET_SAVE_FAILED)) && <div className="st-banner is-ok" role="status">{notice}</div>}
    </>
  );
}

import { useEffect, useState } from "react";
import { IconWarning } from "../icons";
import { printReport } from "../reports/printReport";
import BagrutReportView from "../bagrutScreens/BagrutReportView";
import { reportPrint } from "../bagrutScreens/bagrutReportView";
import { ownerBagrutApi, type OwnerBagrutReport as Answer } from "./ownerApi";
import StepUpPrompt from "./StepUpPrompt";
import "../bagrutScreens/bagrut.css";

/**
 * BGR7 — the owner's READING of a layer (owner decision 3; /api/owner-bagrut/report, design record §21): the same report the
 * coordinator reads — statuses per class, «يحتاج متابعة», the exams ahead, the subjects — read only, printed if wanted. Opened only
 * when the owner asks (its own lazy chunk); a recent second-factor check is asked inline, then the request is sent again. No identity
 * number and no staff note in it; editing a grade stays with the coordinator and the homeroom teacher.
 */
export default function OwnerBagrutReport({ token, cohortId, onClose, onSignedOut }: { token: string; cohortId: string; onClose: () => void; onSignedOut: () => void }) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  const [stepUp, setStepUp] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    void ownerBagrutApi.report(token, cohortId).then(r => {
      if (!live) return;
      if (r.ok) { setAnswer(r.data); setError(""); setStepUp(false); return; }
      if (r.status === 401) { onSignedOut(); return; }
      if (r.code === "STEP_UP_REQUIRED") { setStepUp(true); return; }
      setError(r.error);
    });
    return () => { live = false; };
  }, [token, cohortId, nonce, onSignedOut]);

  const generatedAt = () => new Date().toLocaleString("ar", { numberingSystem: "latn", dateStyle: "medium", timeStyle: "short" } as Intl.DateTimeFormatOptions);
  return (
    <section className="eb-owner-bagrut-report" aria-label="تقرير الطبقة">
      <div className="eb-owner-actions">
        {answer && answer.report && (
          <button type="button" className="eb-owner-secondary" onClick={() => { if (answer.report && !printReport(reportPrint(answer.report, { cohortLabel: answer.cohort.label, scopeLabel: answer.cohort.label + " — الطبقة كلها", ruleSetId: answer.ruleSetId }, generatedAt()))) setError("تعذّرت الطباعة في هذا المتصفح."); }}>طباعة التقرير</button>
        )}
        <button type="button" className="eb-owner-secondary" onClick={onClose}>إغلاق التقرير</button>
      </div>
      {stepUp && <StepUpPrompt token={token} onSignedOut={onSignedOut} onCancel={onClose} onConfirmed={() => setNonce(n => n + 1)} />}
      {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
      {!answer && !error && !stepUp && <p className="eb-owner-hint" role="status">جارٍ تحميل التقرير…</p>}
      {answer && !answer.report && <p className="eb-owner-hint" role="status">لم يفعّل المركّز قواعد لهذه الطبقة بعد، فلا تقرير.</p>}
      {answer && answer.report && <BagrutReportView report={answer.report} />}
    </section>
  );
}

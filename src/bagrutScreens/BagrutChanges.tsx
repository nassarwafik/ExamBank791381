import { useCallback, useEffect, useMemo, useState } from "react";
import { errorText } from "../userFacingErrors";
import { useConfirm } from "../ui/useConfirm";
import { useAutoRefresh } from "../ui/useAutoRefresh";
import type { CompiledRules } from "../bagrut/engine";
import { SecondFactorCancelled, bagrutApi, type BagrutChange, type BagrutHomeroom, type BagrutScopeRef } from "./bagrutApi";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
import { changeKindText, changeSourceText, changeValueText, questionnaireName, whenText } from "./bagrutText";

/**
 * BGR5 — «بجروتي+»: «آخر التغييرات» (design record §4.6, §19): the newest changes to the grades of the scope's students — who, when,
 * what, the value before and after. A homeroom teacher's edit is here for the coordinator as soon as it is saved: the list is read
 * again when the page is looked at and every half minute while it is open. The coordinator may revert a change (a NEW change that
 * puts back what it replaced; refused when the value was edited again since), with a fresh second factor. Nothing is ever removed.
 */
const REFRESH_MS = 30_000;

export default function BagrutChanges({ token, scopeRef, compiled, homerooms, canRevert, onChanged, onOpenStudent }: {
  token: string; scopeRef: BagrutScopeRef; compiled: CompiledRules | null; homerooms: BagrutHomeroom[]; canRevert: boolean; onChanged: () => void; onOpenStudent: (studentId: string) => void;
}) {
  const [changes, setChanges] = useState<BagrutChange[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const { run, prompt } = useSecondFactorRetry(token);
  const { confirm, confirmDialog } = useConfirm();
  const names = useMemo(() => new Map(homerooms.flatMap(h => h.students.map(s => [s.userId, s.displayName] as const))), [homerooms]);

  const load = useCallback(async () => {
    try { setChanges((await bagrutApi.changes(token, scopeRef)).changes); setError(""); }
    catch (e) { setError(errorText(e, "تعذّر تحميل سجل التغييرات.")); }
  }, [token, scopeRef]);
  useEffect(() => {
    let live = true;
    bagrutApi.changes(token, scopeRef).then(r => { if (live) { setChanges(r.changes); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل سجل التغييرات.")); });
    return () => { live = false; };
  }, [token, scopeRef]);
  useAutoRefresh(load, { intervalMs: REFRESH_MS, enabled: !busy });

  async function revert(change: BagrutChange) {
    const name = names.get(change.studentId) || "الطالب";
    const ok = await confirm({ title: "تراجع عن تغيير", message: "تعود قيمة «" + changeKindText(change.kind) + "» لدى " + name + " إلى: " + changeValueText(change, change.before) + ". يُسجَّل التراجع تغييرًا جديدًا.", confirmLabel: "تراجع" });
    if (!ok) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await run(() => bagrutApi.revert(token, scopeRef.cohortId, change.key));
      setNotice("تم التراجع."); onChanged();
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر التراجع عن التغيير.")); }
    finally { setBusy(false); void load(); }
  }

  return (
    <div className="eb-bg-changes">
      <div className="eb-bg-tools">
        <p className="eb-bg-hint">أحدث 100 تغيير. تُحدَّث القائمة تلقائيًّا.</p>
        <button type="button" className="eb-button is-small" onClick={() => void load()}>تحديث الآن</button>
      </div>
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {changes === null && !error && <p className="eb-muted" role="status">جارٍ التحميل...</p>}
      {changes && changes.length === 0 && <p className="eb-muted">لا تغييرات بعد.</p>}
      {changes && changes.length > 0 && (
        <div className="eb-bg-scroll" role="region" aria-label="آخر التغييرات" tabIndex={0}>
          <table className="eb-bg-table is-changes">
            <caption className="eb-visually-hidden">آخر التغييرات على علامات الطلاب</caption>
            <thead><tr><th scope="col">الوقت</th><th scope="col">من</th><th scope="col">الطالب</th><th scope="col">ماذا</th><th scope="col">قبل</th><th scope="col">بعد</th><th scope="col">المصدر</th>{canRevert && <th scope="col">إجراء</th>}</tr></thead>
            <tbody>
              {changes.map(c => (
                <tr key={c.key} className={c.applied ? "" : "is-void"}>
                  <td><bdi dir="ltr">{whenText(c.at)}</bdi></td>
                  <td><bdi>{c.actorName || "—"}</bdi></td>
                  <td><button type="button" className="eb-bg-student" onClick={() => onOpenStudent(c.studentId)}><bdi>{names.get(c.studentId) || "—"}</bdi></button></td>
                  <td>{changeKindText(c.kind)}{c.questionnaire && compiled ? <> «<bdi>{questionnaireName(compiled, c.questionnaire)}</bdi>»</> : null}</td>
                  <td>{changeValueText(c, c.before)}</td>
                  <td>{changeValueText(c, c.after)}</td>
                  <td>{changeSourceText(c.source)}{c.applied ? "" : " · لم يُطبَّق"}</td>
                  {canRevert && <td>{c.applied && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void revert(c)} aria-label={"تراجع عن تغيير " + (names.get(c.studentId) || "") + " في " + whenText(c.at)}>تراجع</button>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {prompt}
      {confirmDialog}
    </div>
  );
}

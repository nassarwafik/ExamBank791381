import { dateText } from "../student/studentBagrutView";
import { useEffect, useState } from "react";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, bagrutApi, type BagrutScopeRef, type BagrutTrend as Trend } from "./bagrutApi";
import { REPORT_STATUSES, statusLabel } from "./bagrutReportView";

/**
 * BGR31 — «بجروتي+»: the layer over time (design record §45). The server keeps, on demand, the counts of a school day (counts only: no
 * student, no name, no grade); this section lists them, oldest first, with the change in «مستحق» from the day before. The layer
 * coordinator keeps today's («احفظ لقطة اليوم»; again today replaces it); a homeroom teacher reads her class's numbers only. An
 * archived layer keeps none: the server refuses it, and the button is not offered. Folded: nothing is asked of the server until the teacher
 * opens it (the reports tab still sends one request).
 */
export default function BagrutTrend({ token, scopeRef, archived, run, keptDay = "" }: {
  token: string; scopeRef: BagrutScopeRef; archived: boolean; run: <T>(call: () => Promise<T>) => Promise<T>;
  /** The day the reports tab kept by itself (BGR53): an open list is read again when it comes. */
  keptDay?: string;
}) {
  const [trend, setTrend] = useState<Trend | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [open, setOpen] = useState(false);
  const layer = scopeRef.scope === "layer";
  const wholeLayer = layer || scopeRef.scope === "principal";   // BGR35: the principal reads the layer's counts (and keeps none)

  useEffect(() => {
    if (!open) return;
    let live = true;
    bagrutApi.trend(token, scopeRef).then(t => { if (live) { setTrend(t); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل الاتجاه.")); });
    return () => { live = false; };
  }, [token, scopeRef, nonce, open, keptDay]);

  async function keep() {
    if (busy) return;
    setBusy(true); setError(""); setNote("");
    try {
      const r = await run(() => bagrutApi.takeSnapshot(token, scopeRef.cohortId));
      setNote("حُفظت لقطة " + dateText(r.snapshot.day) + ". لقطة أخرى اليوم تحلّ محلّها.");
      setNonce(n => n + 1);
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر حفظ اللقطة.")); }
    finally { setBusy(false); }
  }

  const days = trend ? trend.days : [];
  return (
    <details className="eb-bg-section eb-bg-fold eb-bg-trend" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><h3 id="eb-bg-trend-title">الطبقة عبر الزمن</h3></summary>
      {open && <>
      <p className="eb-muted">{wholeLayer ? "لقطات محفوظة لعدد الطلاب في كل حالة، يومًا بيوم. أعداد فقط: لا أسماء ولا علامات." : "عدد طلاب صفك في كل حالة، في الأيام التي حفظ فيها مركّز الطبقة لقطة."}</p>
      {layer && !archived && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void keep()}>احفظ لقطة اليوم</button>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {note && <p className="eb-muted" role="status">{note}</p>}
      {trend && days.length === 0 && <p className="eb-muted">لا لقطات بعد.</p>}
      {trend && trend.unreadable > 0 && <p className="eb-bg-warning">لم تُعرض {trend.unreadable} لقطة لا يمكن قراءتها.</p>}
      {days.length > 0 && (
        <div className="eb-bg-scroll" role="region" aria-label="الاتجاه" tabIndex={0}>
          <table className="eb-bg-table is-cards is-flow">
            <caption className="eb-visually-hidden">عدد الطلاب في كل حالة في كل يوم حُفظت فيه لقطة</caption>
            <thead><tr><th scope="col" className="eb-bg-sticky">اليوم</th><th scope="col">الطلاب</th>{REPORT_STATUSES.map(s => <th key={s} scope="col">{statusLabel(s)}</th>)}<th scope="col">تغيّر «{statusLabel("eligible")}»</th></tr></thead>
            <tbody>
              {days.map((d, i) => {
                const now = d.totals.byStatus, before = i === 0 ? null : days[i - 1].totals.byStatus;   // BGR39: null when hidden
                const delta = now === null || before === null ? null : now.eligible - before.eligible;
                return (
                  <tr key={d.day}>
                    <th scope="row" className="eb-bg-sticky"><bdi dir="ltr">{dateText(d.day)}</bdi></th>
                    <td data-label="الطلاب">{d.totals.students}</td>
                    {REPORT_STATUSES.map(s => <td key={s} data-label={statusLabel(s)}>{now === null ? "—" : now[s as keyof typeof now] ?? 0}</td>)}
                    <td data-label={"تغيّر «" + statusLabel("eligible") + "»"}><bdi dir="ltr">{delta === null ? "—" : delta > 0 ? "+" + delta : String(delta)}</bdi></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </>}
    </details>
  );
}

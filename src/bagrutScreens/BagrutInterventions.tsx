import { useState, type FormEvent } from "react";
import type { BagrutIntervention, InterventionType, RecordOp } from "./bagrutApi";
import { INTERVENTION_TYPES, interventionsOf, schoolDay } from "./bagrutInterventions";
import { INTERVENTION_LABEL } from "./bagrutText";

/**
 * BGR34 — «بجروتي+»: the student's interventions on the card (design record §48): what the staff did (a fixed type — no free text), its
 * day, an optional follow-up day; «أُنجز» marks it done (it stays). For the staff only: never shown to the student, never in a report.
 * Folded: its form is not rendered until the teacher opens it (the card keeps one form at a time). The server validates and records
 * every change; this only sends it.
 */
export default function BagrutInterventions({ record, busy, onSend }: {
  record: { interventions?: BagrutIntervention[] }; busy: boolean; onSend: (ops: RecordOp[], done: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<InterventionType | "">("");
  const [date, setDate] = useState(() => schoolDay(Date.now()));
  const [followUp, setFollowUp] = useState("");
  const [problem, setProblem] = useState("");
  const list = interventionsOf(record);
  const openCount = list.filter(i => i.status === "open").length;

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!type) { setProblem("اختر نوع التدخّل."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setProblem("اختر تاريخ التدخّل."); return; }
    if (followUp && followUp < date) { setProblem("موعد المتابعة لا يسبق تاريخ التدخّل."); return; }
    setProblem("");
    onSend([{ kind: "intervention.add", type, date, followUp: followUp || null }], "سُجّل التدخّل.");
    setType(""); setFollowUp("");
  };

  return (
    <details className="eb-bg-section eb-bg-fold eb-bg-interventions" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><h3 id="eb-bg-card-interventions">التدخّلات والمتابعة</h3><span className="eb-bg-fold-hint">{list.length === 0 ? "لا تدخّلات بعد" : openCount + " مفتوحة من " + list.length} · للطاقم فقط: لا تظهر للطالب.</span></summary>
      {open && (
        <>
          {list.length > 0 && (
            <ul className="eb-bg-interventions-list" aria-label="التدخّلات">
              {[...list].reverse().map(iv => (
                <li key={iv.interventionId}>
                  <span><strong>{INTERVENTION_LABEL[iv.type] || "—"}</strong> · <bdi dir="ltr">{iv.date}</bdi>
                    {iv.followUp && <> · متابعة <bdi dir="ltr">{iv.followUp}</bdi></>}
                    {iv.status === "done" ? <> · <span className="eb-muted">أُنجز</span></> : null}</span>
                  {iv.status === "open" && (
                    <button type="button" className="eb-bg-link" disabled={busy} onClick={() => onSend([{ kind: "intervention.close", interventionId: iv.interventionId }], "عُلّم التدخّل منجَزًا.")}
                      aria-label={"أُنجز: " + (INTERVENTION_LABEL[iv.type] || "") + " " + iv.date}>أُنجز</button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form className="eb-bg-interventions-form" onSubmit={add} noValidate aria-label="تدخّل جديد">
            <label>النوع
              <select value={type} onChange={e => { setType(e.target.value as InterventionType | ""); setProblem(""); }}>
                <option value="">— اختر —</option>
                {INTERVENTION_TYPES.map(t => <option key={t} value={t}>{INTERVENTION_LABEL[t]}</option>)}
              </select>
            </label>
            <label>التاريخ<input type="date" dir="ltr" value={date} onChange={e => setDate(e.target.value)} /></label>
            <label>موعد المتابعة (اختياري)<input type="date" dir="ltr" value={followUp} min={date} onChange={e => setFollowUp(e.target.value)} /></label>
            <button type="submit" className="eb-button is-small" disabled={busy}>سجّل التدخّل</button>
            {problem && <p className="eb-bg-error" role="alert">{problem}</p>}
          </form>
        </>
      )}
    </details>
  );
}

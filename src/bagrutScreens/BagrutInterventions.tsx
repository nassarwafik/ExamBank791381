import { useState, type FormEvent } from "react";
import type { BagrutIntervention, BagrutScopeRef, InterventionType, RecordOp, TaskPriority } from "./bagrutApi";
import { INTERVENTION_TYPES, interventionsOf, schoolDay } from "./bagrutInterventions";
import { CloseTask, TaskFields } from "./BagrutTaskParts";
import { OUTCOME_LABEL, responsibleText, staffOf } from "./bagrutTasks";
import { INTERVENTION_LABEL } from "./bagrutText";
import { useTaskStaff } from "./useTaskStaff";

/**
 * BGR34 — «بجروتي+»: the student's interventions on the card (design record §48): what the staff did (a fixed type — no free text), its
 * day, an optional follow-up day; «أُنجز» marks it done (it stays). For the staff only: never shown to the student, never in a report.
 * Folded: its form is not rendered until the teacher opens it (the card keeps one form at a time). The server validates and records
 * every change; this only sends it.
 * BGR52 (§64) — an intervention is a task: somebody is responsible for it (the coordinator chooses; a homeroom teacher's are her own),
 * it has a priority, and «أُنجز» asks how it ended.
 */
export default function BagrutInterventions({ token, scopeRef, classId, record, busy, onSend }: {
  token: string; scopeRef: BagrutScopeRef; classId: string; record: { interventions?: BagrutIntervention[] }; busy: boolean; onSend: (ops: RecordOp[], done: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<InterventionType | "">("");
  const [date, setDate] = useState(() => schoolDay(Date.now()));
  const [followUp, setFollowUp] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [problem, setProblem] = useState("");
  const { answer, failed, retry } = useTaskStaff(token, scopeRef, open);
  const layer = scopeRef.scope === "layer", me = answer ? answer.me : "", staff = answer ? staffOf(answer.staff, classId) : [];
  const to = assignee || me;
  const list = interventionsOf(record);
  const openCount = list.filter(i => i.status === "open").length;

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!type) { setProblem("اختر نوع التدخّل."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setProblem("اختر تاريخ التدخّل."); return; }
    if (followUp && followUp < date) { setProblem("موعد المتابعة لا يسبق تاريخ التدخّل."); return; }
    if (to !== me && !followUp) { setProblem("المهمة المسندة إلى غيرك تحتاج موعد متابعة."); return; }
    setProblem("");
    onSend([{ kind: "intervention.add", type, date, followUp: followUp || null, priority, ...(to !== me ? { assignee: to } : {}) }], "سُجّل التدخّل.");
    setType(""); setFollowUp(""); setAssignee(""); setPriority("normal");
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
                    {iv.status === "open" && iv.priority === "high" && <> · <strong>أولوية عالية</strong></>}
                    {iv.status === "open" && answer && <> · المسؤول: <bdi>{responsibleText(iv, me, staff)}</bdi></>}
                    {iv.status === "done" ? <> · <span className="eb-muted">أُنجز{iv.outcome ? ": " + (OUTCOME_LABEL[iv.outcome] || "—") : ""}</span></> : null}</span>
                  {iv.status === "open" && <CloseTask name={(INTERVENTION_LABEL[iv.type] || "") + " " + iv.date} busy={busy} onClose={outcome => onSend([{ kind: "intervention.close", interventionId: iv.interventionId, outcome }], "عُلّم التدخّل منجَزًا.")} />}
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
            <TaskFields staff={layer && answer ? staff : null} me={me} assignee={to} onAssignee={setAssignee} priority={priority} onPriority={setPriority} />
            <button type="submit" className="eb-button is-small" disabled={busy}>سجّل التدخّل</button>
            {problem && <p className="eb-bg-error" role="alert">{problem}</p>}
            {layer && failed && <p className="eb-muted">تعذّر تحميل أسماء المسؤولين، فتُسجَّل المهمة عليك. <button type="button" className="eb-bg-link" onClick={retry}>إعادة المحاولة</button></p>}
          </form>
        </>
      )}
    </details>
  );
}

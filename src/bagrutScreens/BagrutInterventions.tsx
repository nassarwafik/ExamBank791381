import { dateText } from "../student/studentBagrutView";
import { useState, type FormEvent } from "react";
import type { BagrutIntervention, BagrutScopeKind, InterventionType, RecordOp, TaskPriority } from "./bagrutApi";
import { INTERVENTION_TYPES, interventionsOf, schoolDay } from "./bagrutInterventions";
import { CloseTask, TaskFields } from "./BagrutTaskParts";
import { responsibleName, responsibleOf, staffOf } from "./bagrutTasks";
import { INTERVENTION_LABEL, OUTCOME_LABEL } from "./bagrutText";
import type { StaffRead } from "./useTaskStaff";

/**
 * BGR34 — «بجروتي+»: the student's interventions on the card (design record §48): what the staff did (a fixed type — no free text), its
 * day, an optional follow-up day; «أُنجز» marks it done (it stays). For the staff only: never shown to the student, never in a report.
 * Folded: its form is not rendered until the teacher opens it (the card keeps one form at a time). The server validates and records
 * every change; this only sends it.
 * BGR52 (§64) — an intervention is a task: somebody is responsible for it (the coordinator chooses; a homeroom teacher's are her own),
 * it has a priority, and «أُنجز» asks how it ended.
 */
export default function BagrutInterventions({ scope, classIds, record, busy, onSend, staffRead, open, onOpen }: {
  scope: BagrutScopeKind; classIds: readonly string[]; record: { interventions?: BagrutIntervention[] }; busy: boolean; onSend: (ops: RecordOp[], done: string) => Promise<boolean>;
  staffRead: StaffRead; open: boolean; onOpen: (open: boolean) => void;
}) {
  const [type, setType] = useState<InterventionType | "">("");
  const [date, setDate] = useState(() => schoolDay(Date.now()));
  const [followUp, setFollowUp] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [problem, setProblem] = useState("");
  const { answer, error: staffError, retry } = staffRead;
  const layer = scope === "layer", me = answer ? answer.me : "", staff = answer ? staffOf(answer.staff, classIds) : [];
  const to = (layer && answer && assignee) || me;   // without the names nobody else can be chosen, so nobody else is sent
  const list = interventionsOf(record);
  const openCount = list.filter(i => i.status === "open").length;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!type) { setProblem("اختر نوع التدخّل."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setProblem("اختر تاريخ التدخّل."); return; }
    if (followUp && followUp < date) { setProblem("موعد المتابعة لا يسبق تاريخ التدخّل."); return; }
    if (to !== me && !followUp) { setProblem("المهمة المسندة إلى غيرك تحتاج موعد متابعة."); return; }
    setProblem("");
    if (!(await onSend([{ kind: "intervention.add", type, date, followUp: followUp || null, priority, ...(to !== me ? { assignee: to } : {}) }], "سُجّل التدخّل."))) return;   // refused: what was typed stays
    setType(""); setFollowUp(""); setAssignee(""); setPriority("normal");
  };

  return (
    <details className="eb-bg-section eb-bg-fold eb-bg-interventions" open={open} onToggle={e => onOpen(e.currentTarget.open)}>
      <summary><h3 id="eb-bg-card-interventions">التدخّلات والمتابعة</h3><span className="eb-bg-fold-hint">{list.length === 0 ? "لا تدخّلات بعد" : openCount + " مفتوحة من " + list.length} · للطاقم فقط: لا تظهر للطالب.</span></summary>
      {open && (
        <>
          {list.length > 0 && (
            <ul className="eb-bg-interventions-list" aria-label="التدخّلات">
              {[...list].reverse().map(iv => (
                <li key={iv.interventionId}>
                  <span><strong>{INTERVENTION_LABEL[iv.type] || "—"}</strong> · <bdi dir="ltr">{dateText(iv.date)}</bdi>
                    {iv.followUp && <> · متابعة <bdi dir="ltr">{dateText(iv.followUp)}</bdi></>}
                    {iv.status === "open" && iv.priority === "high" && <> · <strong>أولوية عالية</strong></>}
                    {iv.status === "open" && answer && <> · المسؤول: <bdi>{responsibleName(responsibleOf(iv), me, staff, scope)}</bdi></>}
                    {iv.status === "done" ? <> · <span className="eb-muted">أُنجز{iv.outcome ? ": " + (OUTCOME_LABEL[iv.outcome] || "—") : ""}</span></> : null}</span>
                  {iv.status === "open" && <CloseTask name={(INTERVENTION_LABEL[iv.type] || "") + " " + dateText(iv.date)} busy={busy} onClose={outcome => void onSend([{ kind: "intervention.close", interventionId: iv.interventionId, outcome }], "عُلّم التدخّل منجَزًا.")} />}
                </li>
              ))}
            </ul>
          )}
          <form className="eb-bg-interventions-form" onSubmit={e => void add(e)} noValidate aria-label="تدخّل جديد">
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
            {layer && staffError && <p className="eb-muted">أسماء المسؤولين غير محمّلة، فتُسجَّل المهمة عليك. {staffError} <button type="button" className="eb-bg-link" onClick={retry}>إعادة المحاولة</button></p>}
          </form>
        </>
      )}
    </details>
  );
}

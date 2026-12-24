import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { BagrutIntervention, RecordOp, TaskOutcome, TaskPriority, TaskStaff } from "./bagrutApi";
import { TASK_OUTCOMES, responsibleOf } from "./bagrutTasks";
import { OUTCOME_LABEL } from "./bagrutText";

/** BGR52 — «أُنجز» asks how it ended (a fixed list, no free text), then closes the task. `name`: what the buttons are said to be about. */
export function CloseTask({ name, busy, onClose }: { name: string; busy: boolean; onClose: (outcome: TaskOutcome) => void }) {
  const [asking, setAsking] = useState(false);
  const first = useRef<HTMLButtonElement>(null), opener = useRef<HTMLButtonElement>(null), returned = useRef(false);
  useEffect(() => { if (asking) first.current?.focus(); else if (returned.current) { returned.current = false; opener.current?.focus(); } }, [asking]);
  if (!asking) return <button type="button" ref={opener} className="eb-bg-link" disabled={busy} onClick={() => setAsking(true)} aria-label={"أُنجز: " + name}>أُنجز</button>;
  return (
    <span role="group" aria-label={"نتيجة: " + name} className="eb-bg-task-outcome">
      <span>كيف انتهت؟</span>
      {TASK_OUTCOMES.map((o, i) => <button key={o} type="button" ref={i === 0 ? first : undefined} className="eb-button is-small" disabled={busy} onClick={() => onClose(o)}>{OUTCOME_LABEL[o]}</button>)}
      <button type="button" className="eb-bg-link" onClick={() => { returned.current = true; setAsking(false); }}>إلغاء</button>
    </span>
  );
}

/** Who, by when, how urgent. `staff`: the people the coordinator may choose from; null for a homeroom teacher, whose tasks are her own. */
export function TaskFields({ staff, me, assignee, onAssignee, priority, onPriority }: {
  staff: readonly TaskStaff[] | null; me: string; assignee: string; onAssignee: (id: string) => void; priority: TaskPriority; onPriority: (p: TaskPriority) => void;
}) {
  return (
    <>
      {staff && (
        <label>المسؤول
          <select value={assignee} onChange={e => onAssignee(e.target.value)}>
            {!staff.some(s => s.accountId === assignee) && <option value={assignee}>{assignee === me ? "أنت" : "لم يعد مسؤولًا هنا"}</option>}
            {staff.map(s => <option key={s.accountId} value={s.accountId}>{s.accountId === me ? "أنت" : s.displayName + (s.coordinator ? " (مركّز)" : " (مربّي الصف)")}</option>)}
          </select>
        </label>
      )}
      <label>الأولوية
        <select value={priority} onChange={e => onPriority(e.target.value as TaskPriority)}><option value="normal">عادية</option><option value="high">عالية</option></select>
      </label>
    </>
  );
}

type TaskEdit = { assignee?: string; followUp?: string; priority?: TaskPriority };
/**
 * BGR52 — changing an open task: its responsible (the coordinator only), its day, its priority. Only what was touched is sent, and what
 * was not shows the task as it is now: when somebody else changed it meanwhile, saving one field never puts the others back.
 */
export function EditTask({ task, staff, me, busy, onSave, onCancel }: {
  task: BagrutIntervention; staff: readonly TaskStaff[] | null; me: string; busy: boolean; onSave: (op: RecordOp) => void; onCancel: () => void;
}) {
  const [edit, setEdit] = useState<TaskEdit>({});
  const [problem, setProblem] = useState("");
  const day = useRef<HTMLInputElement>(null), problemId = useId();
  useEffect(() => { day.current?.focus(); }, []);
  const change = (next: TaskEdit) => { setEdit({ ...edit, ...next }); setProblem(""); };
  const assignee = edit.assignee ?? responsibleOf(task), followUp = edit.followUp ?? (task.followUp || "");
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (followUp && followUp < task.date) { setProblem("الموعد لا يسبق تاريخ التدخّل."); return; }
    if (assignee !== me && !followUp && (edit.assignee !== undefined || edit.followUp !== undefined)) { setProblem("المهمة المسندة إلى غيرك تحتاج موعدًا."); return; }
    onSave({ kind: "intervention.update", interventionId: task.interventionId, ...edit, ...(edit.followUp === undefined ? {} : { followUp: edit.followUp || null }) });
  };
  return (
    <form className="eb-bg-interventions-form" onSubmit={save} noValidate aria-label="تعديل المهمة">
      <label>الموعد<input ref={day} type="date" dir="ltr" value={followUp} min={task.date} aria-describedby={problem ? problemId : undefined} onChange={e => change({ followUp: e.target.value })} /></label>
      <TaskFields staff={staff} me={me} assignee={assignee} onAssignee={id => change({ assignee: id })} priority={edit.priority ?? (task.priority || "normal")} onPriority={p => change({ priority: p })} />
      <button type="submit" className="eb-button is-small" disabled={busy}>حفظ التعديل</button>
      <button type="button" className="eb-bg-link" onClick={onCancel}>إلغاء</button>
      {problem && <p id={problemId} className="eb-bg-error" role="alert">{problem}</p>}
    </form>
  );
}

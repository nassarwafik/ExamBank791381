// BGR52 — «بجروتي+»: tasks (design record §64). A task is an intervention of a student's record with somebody responsible for it. Pure:
// what the tab lists, from the records the page already read. The server decides who may be given a task and who may change one.
import type { BagrutHomeroom, BagrutIntervention, BagrutScopeKind, TaskOutcome, TaskStaff } from "./bagrutApi";
import { interventionsOf, schoolDay } from "./bagrutInterventions";
import { daysBetween, inDays } from "./examDays";

export const TASK_OUTCOMES: readonly TaskOutcome[] = ["improved", "unchanged", "more", "notDone"];
/** The outcomes of this many days are counted on the tab. */
export const OUTCOME_DAYS = 30;
export const TASK_REFUSAL: Record<string, string> = {
  BAGRUT_ASSIGNEE_INVALID: "لا يمكن إسناد المهمة إلى هذا المسؤول.", BAGRUT_TASK_NEEDS_DAY: "المهمة المسندة إلى غيرك تحتاج موعدًا.",
  BAGRUT_TASK_NOT_YOURS: "يعدّل هذه المهمة مركّز الطبقة.", BAGRUT_TASK_CLOSED: "أُنجزت هذه المهمة ولا تُعدَّل.",
  BAGRUT_INTERVENTION_INVALID: "نوع المهمة أو تاريخها غير صالح.", BAGRUT_INTERVENTION_NOT_FOUND: "المهمة غير موجودة."
};

/** Who is responsible: whoever it was given to; one recorded before BGR52 stays with whoever recorded it (as on the server). */
export const responsibleOf = (iv: BagrutIntervention): string => iv.assignee || iv.createdBy || "";
/** Who may be given a task of a student of these classes (a student may be in two of the layer): the coordinators and each one's own teacher. */
export const staffOf = (staff: readonly TaskStaff[], classIds: readonly string[]): TaskStaff[] => staff.filter(s => s.coordinator || classIds.some(id => s.classIds.includes(id)));
/** A responsible person's name: «أنت», the name, or — not among those who may hold a task here — what that means in this scope: in the
 * layer, that they left; in one class's view, somebody of another class of the student (that view reads only its own teacher's name). */
export const responsibleName = (id: string, me: string, staff: readonly TaskStaff[], scope: BagrutScopeKind): string =>
  (id !== "" && id === me ? "أنت" : staff.find(s => s.accountId === id)?.displayName || (scope === "layer" ? "لم يعد مسؤولًا هنا" : "مسؤول من خارج هذا الصف"));
/** The layer's coordinator changes any open task; a homeroom teacher only her own that she recorded herself. */
export const canEditTask = (iv: BagrutIntervention, scope: BagrutScopeKind, me: string): boolean => iv.status === "open" && (scope === "layer" || (me !== "" && iv.createdBy === me && responsibleOf(iv) === me));

export type TaskRow = { studentId: string; displayName: string; classIds: string[]; className: string; rev: number; task: BagrutIntervention };
/** Every task of the scope, a student who is in two of its classes once. */
export function taskRows(homerooms: readonly BagrutHomeroom[]): TaskRow[] {
  const seen = new Set<string>();
  const classesOf = (id: string) => homerooms.filter(h => h.students.some(s => s.userId === id));
  return homerooms.flatMap(room => room.students.flatMap(s => interventionsOf(s.record).filter(iv => { const id = s.userId + "|" + iv.interventionId; return seen.has(id) ? false : Boolean(seen.add(id)); })
    .map(task => ({ studentId: s.userId, displayName: s.displayName, classIds: classesOf(s.userId).map(h => h.classId), className: classesOf(s.userId).map(h => h.name).join("، "), rev: s.record.rev, task }))));
}

export type TaskState = "late" | "today" | "ahead" | "undated";
export const TASK_STATES: readonly TaskState[] = ["late", "today", "ahead", "undated"];
export const TASK_STATE_LABEL: Record<TaskState, string> = { late: "متأخّرة", today: "موعدها اليوم", ahead: "قادمة", undated: "بلا موعد" };
export const taskState = (iv: BagrutIntervention, today: string): TaskState => (!iv.followUp ? "undated" : iv.followUp < today ? "late" : iv.followUp === today ? "today" : "ahead");
/** «اليوم»، «بعد 5 أيام»، «متأخّرة 3 أيام». */
export function taskDayText(iv: BagrutIntervention, today: string): string {
  if (!iv.followUp) return "بلا موعد";
  const days = daysBetween(today, iv.followUp);
  return days >= 0 ? inDays(days) : days === -1 ? "متأخّرة يومًا واحدًا" : "متأخّرة " + inDays(-days).replace("بعد ", "");
}
/** The open tasks by state; in each the high priority first, then the nearest day, then the name. */
export function openByState(rows: readonly TaskRow[], today: string): { state: TaskState; rows: TaskRow[] }[] {
  const high = (r: TaskRow) => (r.task.priority === "high" ? 0 : 1);
  return TASK_STATES.map(state => ({ state, rows: rows.filter(r => r.task.status === "open" && taskState(r.task, today) === state)
    .sort((a, b) => high(a) - high(b) || (a.task.followUp || "").localeCompare(b.task.followUp || "") || a.displayName.localeCompare(b.displayName, "ar")) })).filter(g => g.rows.length > 0);
}
/** How the tasks finished in the last OUTCOME_DAYS days ended (one closed without saying is counted apart). */
export function recentOutcomes(rows: readonly TaskRow[], today: string): { total: number; by: Record<TaskOutcome, number>; unsaid: number } {
  const by: Record<TaskOutcome, number> = { improved: 0, unchanged: 0, more: 0, notDone: 0 };
  let total = 0, unsaid = 0;
  for (const { task } of rows) {
    if (task.status !== "done" || !task.closedAt || !(daysBetween(schoolDay(Date.parse(task.closedAt)), today) < OUTCOME_DAYS)) continue;
    total += 1;
    if (task.outcome && task.outcome in by) by[task.outcome] += 1; else unsaid += 1;
  }
  return { total, by, unsaid };
}

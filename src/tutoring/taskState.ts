// Tadris+ TU4 — the words for one task's state, shared by the teacher's timeline and the student's «حصصي» (the server sends the state; never a mark).
import type { BadgeTone } from "../ui/StatusBadge";

export type TaskState = "returned" | "revising" | "inProgress" | "todo" | "missed" | "submitted";
/** The teacher's wording (third person). */
export const TASK_STATE: Record<TaskState, { label: string; tone: BadgeTone }> = {
  returned: { label: "أُرجعت للتعديل", tone: "warn" }, revising: { label: "يعدّل الآن", tone: "info" }, inProgress: { label: "يحلّ الآن", tone: "info" },
  todo: { label: "لم يسلّم بعد", tone: "neutral" }, missed: { label: "انتهى الموعد دون تسليم", tone: "danger" }, submitted: { label: "سُلِّمت", tone: "success" }
};
/** The student's wording (second person). */
export const STUDENT_TASK_STATE: Record<TaskState, { label: string; tone: BadgeTone }> = {
  returned: { label: "أُعيدت للتعديل", tone: "warn" }, revising: { label: "تعدّلها الآن", tone: "info" }, inProgress: { label: "بدأت حلّها", tone: "info" },
  todo: { label: "مطلوبة", tone: "neutral" }, missed: { label: "انتهى موعدها", tone: "danger" }, submitted: { label: "سلّمتها", tone: "success" }
};
/** «مطلوب الآن»: a returned task first, then one being revised, then one started, then one still to do. */
export const NEEDS_NOW: readonly TaskState[] = ["returned", "revising", "inProgress", "todo"];

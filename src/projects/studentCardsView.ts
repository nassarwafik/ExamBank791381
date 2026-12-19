// Phase P-5 — the student cards' view model (pure; no request). It tells a student who never started apart from one who
// started and then stopped, and orders the cards the way the teacher chooses. Every value it reads is an API field of the
// card; nothing about progress is recomputed.
import type { StudentCard } from "./types";

/** No stage has left «لم يبدأ»: nothing in progress, nothing waiting for review, nothing approved. */
export function isNotStarted(card: StudentCard): boolean {
  const c = card.counts;
  return (c.in_progress || 0) + (c.ready_for_review || 0) + (c.approved || 0) === 0;
}

/**
 * «بلا تحديث» — a STARTED, unfinished student whose last update is older than the class's staleDays. The server's `stale`
 * flag is also true for a student who never started (an empty updatedAt reads as infinitely old), so it is narrowed here:
 * a never-started student is «لم يبدأ», never «بلا تحديث».
 */
export function isStalled(card: StudentCard): boolean {
  return card.stale && !card.complete && !isNotStarted(card);
}

/** The one state shown on a card / table row (complete wins, then stalled, then not started); null for a student in progress. */
export function cardState(card: StudentCard): { label: string; tone: "success" | "warn" | "neutral" } | null {
  if (card.complete) return { label: "مكتمل", tone: "success" };
  if (isStalled(card)) return { label: "بلا تحديث", tone: "warn" };
  if (isNotStarted(card)) return { label: "لم يبدأ", tone: "neutral" };
  return null;
}

export type StudentSort = "name" | "progressAsc" | "progressDesc" | "readyFirst" | "updatedOldest";
export const STUDENT_SORTS: { key: StudentSort; label: string }[] = [
  { key: "name", label: "الاسم" },
  { key: "progressAsc", label: "التقدم: الأقل أولًا" },
  { key: "progressDesc", label: "التقدم: الأعلى أولًا" },
  { key: "readyFirst", label: "جاهز للفحص: الأكثر أولًا" },
  { key: "updatedOldest", label: "آخر تحديث: الأقدم أولًا" }
];

const byName = (a: StudentCard, b: StudentCard) =>
  a.displayName.localeCompare(b.displayName, "ar", { numeric: true }) || String(a.code || "").localeCompare(String(b.code || ""), "ar", { numeric: true });
// A student with no update at all is the oldest; an unparsable date sorts with them.
const updatedMs = (card: StudentCard) => { const t = Date.parse(card.updatedAt || ""); return Number.isFinite(t) ? t : -Infinity; };

/** A new array in the chosen order; equal keys fall back to the name (numeric: «طالب2» before «طالب10»), then the code. */
export function sortStudentCards(cards: StudentCard[], sort: StudentSort): StudentCard[] {
  const key: Record<StudentSort, (a: StudentCard, b: StudentCard) => number> = {
    name: () => 0,
    progressAsc: (a, b) => a.overallProgress - b.overallProgress,
    progressDesc: (a, b) => b.overallProgress - a.overallProgress,
    readyFirst: (a, b) => b.readyForReviewCount - a.readyForReviewCount,
    updatedOldest: (a, b) => { const x = updatedMs(a), y = updatedMs(b); return x === y ? 0 : x < y ? -1 : 1; }
  };
  return [...cards].sort((a, b) => key[sort](a, b) || byName(a, b));
}

/**
 * The exam form («الاستمارة») of one student, as the class's form list (`exam-form-students`) reports it: how much of it is
 * filled (answered of total, as a percentage) and its state. `done` = handed in (submitted or approved) — a draft, even a
 * full one, or a form the teacher returned, is not done. Presentation only: the API's own fields, nothing recomputed.
 */
export type CardFormStatus = "not_started" | "draft" | "submitted" | "returned" | "approved";
export type CardForm = { percent: number; status: CardFormStatus; done: boolean };
type FormRow = { studentId?: unknown; status?: unknown; answered?: unknown; total?: unknown };
const FORM_STATUSES: readonly CardFormStatus[] = ["not_started", "draft", "submitted", "returned", "approved"];

/** The class's form list → one entry per student. Anything unreadable (no list, a row without a student) is left out. */
export function formsByStudent(list: { students?: unknown } | null | undefined): Map<string, CardForm> {
  const out = new Map<string, CardForm>();
  if (!list || !Array.isArray(list.students)) return out;
  for (const row of list.students as FormRow[]) {
    if (!row || typeof row.studentId !== "string" || !row.studentId) continue;
    const status = FORM_STATUSES.includes(row.status as CardFormStatus) ? (row.status as CardFormStatus) : "not_started";
    const total = Number(row.total), answered = Number(row.answered);
    const percent = Number.isFinite(total) && total > 0 && Number.isFinite(answered) ? Math.max(0, Math.min(100, Math.round((answered / total) * 100))) : 0;
    out.set(row.studentId, { percent, status, done: status === "submitted" || status === "approved" });
  }
  return out;
}

export const FORM_STATUS_TEXT: Record<CardFormStatus, string> = {
  not_started: "لم تبدأ", draft: "قيد التعبئة", submitted: "سُلّمت", returned: "أُعيدت للطالب", approved: "اعتُمدت"
};

/**
 * The card's one tone. Green («complete») is for a student who finished EVERYTHING: every stage and — where the class has a
 * form — the form handed in (owner request 2026-12-17). Every stage done but the form not handed in yet is «form-pending»,
 * its own colour. A class without a form (no entry) keeps the stages-only reading.
 */
export function cardLook(card: StudentCard, form?: CardForm): "complete" | "form-pending" | "stale" | "not-started" | "ready" | "progress" {
  if (card.complete) return form && !form.done ? "form-pending" : "complete";
  if (isStalled(card)) return "stale";
  if (cardState(card)) return "not-started";
  return card.readyForReviewCount > 0 ? "ready" : "progress";
}

/** The card / table badge with the form taken into account: every stage done but the form not handed in → «بانتظار الاستمارة». */
export function cardStateWithForm(card: StudentCard, form?: CardForm): ReturnType<typeof cardState> {
  if (card.complete && form && !form.done) return { label: "بانتظار الاستمارة", tone: "warn" };
  return cardState(card);
}

// Phase PN1 — the teacher's «ذكّر».
// `subject`: the nominative of two («طالبان») where the count is the sentence's subject; «إلى طالبين» otherwise.
const studentsWord = (n: number, subject = false) => (n === 1 ? "طالب واحد" : n === 2 ? (subject ? "طالبان" : "طالبين") : n <= 10 ? n + " طلاب" : n + " طالبًا");
/** What one «ذكّر» did, in one line. */
export function remindSummary(r: { sent: number; nothing: number; alreadySent: number; failed: number }): string {
  const parts: string[] = [];
  if (r.sent) parts.push("أُرسل التذكير إلى " + studentsWord(r.sent) + ".");
  if (r.nothing) parts.push(studentsWord(r.nothing, true) + (r.nothing === 1 ? " لا ينقصه" : " لا ينقصهم") + " شيء.");
  if (r.alreadySent) parts.push(studentsWord(r.alreadySent, true) + " ذُكّر" + (r.alreadySent === 1 ? "" : "وا") + " خلال الساعة الأخيرة.");
  if (r.failed) parts.push("تعذر الإرسال إلى " + studentsWord(r.failed) + ".");
  return parts.join(" ") || "لم يُرسل أي تذكير.";
}

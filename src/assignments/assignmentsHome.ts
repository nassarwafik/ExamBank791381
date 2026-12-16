// Phase 21G.2 — the assignments home model (pure): each assignment's TIME status (scheduled / open / closing soon / closed, from its
// own opening time and deadline — a per-student extension does not change the class-wide status), the time filter, and the KPI
// strip over the assignments in scope and their server progress (GET /api/assignment-progress). No React, no requests.
import type { AssignmentProgress, Item } from "./types";
import { lateUntilIso } from "./latePolicy";

export const CLOSING_SOON_MS = 48 * 3600 * 1000;
export type TimeStatus = "draft" | "archived" | "scheduled" | "open" | "closingSoon" | "closed";
export type TimeFilter = "all" | "open" | "closingSoon" | "scheduled" | "closed" | "draft";

const ms = (v: string) => { const t = Date.parse(String(v || "")); return Number.isFinite(t) ? t : null; };

/** The class-wide time status of an assignment at `now`. */
export function timeStatusOf(x: Item, now: number): TimeStatus {
  if (x.status === "archived") return "archived";
  if (x.status === "draft") return "draft";
  const open = ms(x.openAt), due = ms(x.dueAt);
  if (open !== null && open > now) return "scheduled";
  if (due !== null && due <= now) return "closed";
  if (due !== null && due - now <= CLOSING_SOON_MS) return "closingSoon";
  return "open";
}

// Arabic counted nouns (1 · 2 · 3–10 · 11+), the same agreement the rest of the app uses.
const counted = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + " " + few : n + " " + many);
/** A duration in the largest whole unit: «5 ساعات», «يومان», «دقيقة واحدة». Never below one minute. */
export function durationArabic(deltaMs: number): string {
  const minutes = Math.max(1, Math.round(Math.abs(deltaMs) / 60000));
  if (minutes < 60) return counted(minutes, "دقيقة واحدة", "دقيقتين", "دقائق", "دقيقة");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return counted(hours, "ساعة واحدة", "ساعتين", "ساعات", "ساعة");
  const days = Math.round(hours / 24);
  return counted(days, "يوم واحد", "يومين", "أيام", "يومًا");
}

/** The time chip of a published assignment (null for drafts / archived: their status badge already says it). */
export function timeLabel(x: Item, now: number): { status: TimeStatus; label: string; tone: "info" | "attention" | "neutral" | "success" } | null {
  const status = timeStatusOf(x, now), open = ms(x.openAt), due = ms(x.dueAt);
  if (status === "scheduled") return { status, label: "يفتح بعد " + durationArabic((open as number) - now), tone: "info" };
  if (status === "closed") {
    // D5 (item 10) — past the due date but inside the teacher's late window: still accepting (late) submissions.
    const lateEnd = ms(lateUntilIso(x.dueAt, x.latePolicy));
    if (lateEnd !== null && lateEnd >= now) return { status, label: "انتهى الموعد · تسليم متأخر خلال " + durationArabic(lateEnd - now), tone: "attention" };
    return { status, label: "أُغلق منذ " + durationArabic(now - (lateEnd ?? due as number)), tone: "neutral" };
  }
  if (status === "closingSoon") return { status, label: "يُغلق خلال " + durationArabic((due as number) - now), tone: "attention" };
  if (status === "open") return { status, label: due === null ? "مفتوح بلا موعد نهائي" : "مفتوح · يُغلق خلال " + durationArabic(due - now), tone: "success" };
  return null;
}

/**
 * Assignments home P1 — the ONE lifecycle badge of a row (it replaces «منشور» beside a separate time chip, which could read
 * «منشور» and «أُغلق منذ 20 يومًا» at once) and the time detail beside it, which never repeats the badge's word. Derived from
 * timeStatusOf / timeLabel only: no new rule.
 */
export type LifecycleTone = "success" | "neutral" | "warn" | "info";
export function lifecycleOf(x: Item, now: number): { status: TimeStatus; badge: string; tone: LifecycleTone; detail: string; detailTone: "info" | "attention" | "neutral" | "success" } {
  const status = timeStatusOf(x, now);
  if (status === "draft") return { status, badge: "مسودة", tone: "warn", detail: "", detailTone: "neutral" };
  if (status === "archived") return { status, badge: "مؤرشف", tone: "neutral", detail: "", detailTone: "neutral" };
  const t = timeLabel(x, now)!;
  if (status === "scheduled") return { status, badge: "مجدول", tone: "info", detail: t.label, detailTone: t.tone };
  if (status === "closingSoon") return { status, badge: "يُغلق قريبًا", tone: "warn", detail: t.label, detailTone: t.tone };
  if (status === "open") return { status, badge: "مفتوح", tone: "success", detail: ms(x.dueAt) === null ? "بلا موعد نهائي" : t.label.replace(/^مفتوح · /, ""), detailTone: t.tone };
  const late = t.tone === "attention";
  return { status, badge: late ? "تسليم متأخر" : "مغلق", tone: late ? "warn" : "neutral", detail: late ? t.label.replace(/^انتهى الموعد · تسليم متأخر/, "يقبل التسليم المتأخر") : t.label, detailTone: t.tone };
}

/**
 * Assignments home P2 — the «الكل» view is grouped by what the teacher has to do, in this order: «يحتاج انتباهك» (submissions waiting
 * for grading, or closing within 48 hours, or inside a late window), «مفتوحة», «مجدولة», «مسودات», «مغلقة». Every row is in exactly
 * one group; within a group the list keeps its own order. Without progress (loading / failed) only the time decides «يحتاج انتباهك»:
 * nothing is guessed. Empty groups are left out.
 */
export type GroupKey = "attention" | "open" | "scheduled" | "draft" | "closed";
export const GROUP_LABELS: Record<GroupKey, string> = { attention: "يحتاج انتباهك", open: "مفتوحة", scheduled: "مجدولة", draft: "مسودات", closed: "مغلقة" };
const GROUP_ORDER: GroupKey[] = ["attention", "open", "scheduled", "draft", "closed"];
/** How many closed rows the grouped view shows before «عرض كل المغلقة». */
export const CLOSED_PREVIEW = 5;
export function groupOf(x: Item, progress: ReadonlyMap<string, AssignmentProgress> | null | undefined, now: number): GroupKey {
  const life = lifecycleOf(x, now), pending = x.status === "published" ? progress?.get(x.assignmentId)?.pendingReview ?? 0 : 0;
  if (life.status === "draft") return "draft";
  if (life.status === "archived") return "closed";
  if (pending > 0 || life.status === "closingSoon" || (life.status === "closed" && life.tone === "warn")) return "attention";
  if (life.status === "scheduled") return "scheduled";
  return life.status === "open" ? "open" : "closed";
}
export function groupAssignments(items: readonly Item[], progress: ReadonlyMap<string, AssignmentProgress> | null | undefined, now: number): { key: GroupKey; label: string; items: Item[] }[] {
  const by = new Map<GroupKey, Item[]>(GROUP_ORDER.map(k => [k, []]));
  for (const x of items) by.get(groupOf(x, progress, now))!.push(x);
  return GROUP_ORDER.filter(k => by.get(k)!.length > 0).map(k => ({ key: k, label: GROUP_LABELS[k], items: by.get(k)! }));
}

/**
 * Assignments home P3 — whether «تذكير من لم يسلّم» is offered for an assignment: published, still accepting submissions (open,
 * closing soon, or inside its late window), and — when the server's progress is known — someone has not submitted yet. The
 * server still decides who is reminded (at most once a day per student, never one who submitted or is closed out).
 */
export function canRemind(x: Item, progress: ReadonlyMap<string, AssignmentProgress> | null | undefined, now: number): boolean {
  if (x.status !== "published") return false;
  const life = lifecycleOf(x, now);
  const accepting = life.status === "open" || life.status === "closingSoon" || (life.status === "closed" && life.tone === "warn");
  if (!accepting) return false;
  const p = progress?.get(x.assignmentId);
  return !p || p.notSubmitted > 0;
}

/** Assignments home P1 — the progress read's state: still loading, answered, or failed (null progress alone cannot tell). */
export type ProgressState = "loading" | "ready" | "failed";

// Arabic counted nouns standing alone (nominative dual: «سؤالان», not «سؤالين»). Whole numbers only; a fraction keeps the
// singular after the number («17.5 علامة»).
const countedNominative = (n: number, one: string, two: string, few: string, many: string) => (!Number.isInteger(n) ? n + " " + many : counted(n, one, two, few, many));
export const questionsLabel = (n: number) => countedNominative(n, "سؤال واحد", "سؤالان", "أسئلة", "سؤالًا");
export const marksLabel = (n: number) => countedNominative(n, "علامة واحدة", "علامتان", "علامات", "علامة");
export const attemptsLabel = (n: number) => countedNominative(n, "محاولة واحدة", "محاولتان", "محاولات", "محاولة");
export const assignmentsLabel = (n: number) => countedNominative(n, "واجب واحد", "واجبان", "واجبات", "واجبًا");
export const minutesLabel = (n: number) => countedNominative(n, "دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة");

/**
 * Assignments home P1 — a list row's date: day, month name and minutes, never seconds; the year only when it is not `now`'s.
 * Empty / invalid → «بدون موعد» (the wording the rows used before).
 */
export function shortDate(value: string, now: number): string {
  const t = ms(value);
  if (t === null) return "بدون موعد";
  const d = new Date(t), sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleString("ar", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }), hour: "numeric", minute: "2-digit" });
}

export const TIME_FILTERS: { key: TimeFilter; label: string }[] = [
  { key: "all", label: "الكل" }, { key: "open", label: "مفتوحة" }, { key: "closingSoon", label: "تُغلق قريبًا" },
  { key: "scheduled", label: "مجدولة" }, { key: "closed", label: "مغلقة" }, { key: "draft", label: "مسودات" }
];
/** «مفتوحة» includes the ones closing soon (they are open); the other filters are exact. */
export function matchesTimeFilter(x: Item, f: TimeFilter, now: number): boolean {
  if (f === "all") return true;
  const s = timeStatusOf(x, now);
  return f === "open" ? s === "open" || s === "closingSoon" : s === f;
}
export function timeFilterCounts(items: readonly Item[], now: number): Record<TimeFilter, number> {
  const out: Record<TimeFilter, number> = { all: 0, open: 0, closingSoon: 0, scheduled: 0, closed: 0, draft: 0 };
  for (const x of items) { if (x.status === "archived") continue; out.all++; for (const f of TIME_FILTERS) if (f.key !== "all" && matchesTimeFilter(x, f.key, now)) out[f.key]++; }
  return out;
}

export type HomeKpis = { open: number; closingSoon: number; pendingReview: number; pendingAssignments: number; active: number; submitted: number; expected: number; completion: number | null; progressKnown: boolean };
/**
 * The KPI strip over the (current, non-archived) assignments in scope. «بانتظار التصحيح» and «يحاولون الآن» count every published
 * assignment in scope (a closed one can still wait for grading); the submission rate covers the OPEN ones (what is still being
 * collected). progressKnown=false when the progress read is unavailable: the figures that need it are then shown as unknown.
 */
export function homeKpis(items: readonly Item[], progress: ReadonlyMap<string, AssignmentProgress> | null, now: number): HomeKpis {
  let open = 0, closingSoon = 0, pendingReview = 0, pendingAssignments = 0, active = 0, submitted = 0, expected = 0;
  for (const x of items) {
    const s = timeStatusOf(x, now), p = progress?.get(x.assignmentId) || null;
    if (s === "open" || s === "closingSoon") { open++; if (s === "closingSoon") closingSoon++; if (p) { submitted += p.submitted; expected += p.expected; } }
    if (p && x.status === "published") { pendingReview += p.pendingReview; if (p.pendingReview > 0) pendingAssignments++; active += p.active; }
  }
  return { open, closingSoon, pendingReview, pendingAssignments, active, submitted, expected, completion: expected ? Math.round(submitted / expected * 100) : null, progressKnown: progress !== null };
}

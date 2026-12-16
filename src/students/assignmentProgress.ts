// Roster polish R4 — «سلّم س من م» in the roster's «الواجبات» column. The SERVER counts (api/src/lib/student-assignment-progress.js,
// owner decisions 2026-12-16); this module only words, tones and orders what it returned. Nothing here decides a count.
import { arabicCount, type ArabicCountForms } from "../learning/arabicCount";

/** As GET /api/students?classId= returns it; `{ unavailable: true }` when the server could not vouch for the class's counts. */
export type AssignmentProgress =
  | { due: number; submitted: number; missing: number; inLateWindow: number; lateUntil: string; openNow: number; incomplete: boolean; unavailable?: undefined }
  | { unavailable: true };
export type ReadyProgress = Extract<AssignmentProgress, { due: number }>;

const FROM_DUE: ArabicCountForms = { zero: "من 0", one: "من واجب واحد", two: "من واجبين", few: "من {n} واجبات", many: "من {n} واجبًا", other: "من {n} واجب" };
const MISSED: ArabicCountForms = { zero: "لم يفُته شيء", one: "فاتَه واجب واحد", two: "فاتَه واجبان", few: "فاتَه {n} واجبات", many: "فاتَه {n} واجبًا", other: "فاتَه {n} واجب" };
const LATE_OPEN: ArabicCountForms = { zero: "", one: "منها واحد يمكنه تسليمه", two: "منها اثنان يمكنه تسليمهما", few: "منها {n} يمكنه تسليمها", many: "منها {n} يمكنه تسليمها", other: "منها {n} يمكنه تسليمها" };
const OPEN_NOW: ArabicCountForms = { zero: "", one: "وواجب مفتوح الآن", two: "وواجبان مفتوحان الآن", few: "و{n} واجبات مفتوحة الآن", many: "و{n} واجبًا مفتوحًا الآن", other: "و{n} واجب مفتوح الآن" };

export function isReady(p: AssignmentProgress | undefined | null): p is ReadyProgress {
  return !!p && p.unavailable !== true && typeof (p as ReadyProgress).due === "number";
}

/** The one sentence the cell's tooltip and screen-reader text say. */
export function progressSentence(p: ReadyProgress, fmtDate: (value: string) => string): string {
  if (p.due === 0) {
    const open = p.openNow > 0 ? "، " + arabicCount(p.openNow, OPEN_NOW).replace(/^و/, "") : "";
    return "لا واجبات مستحقّة بعد" + open + (p.incomplete ? " (تعذّرت قراءة بعض التسليمات)" : "");
  }
  const parts = ["سلّم " + p.submitted + " " + arabicCount(p.due, FROM_DUE)];
  if (p.missing > 0) {
    let missed = arabicCount(p.missing, MISSED);
    if (p.inLateWindow > 0) missed += "، " + arabicCount(p.inLateWindow, LATE_OPEN) + (p.lateUntil ? " حتى " + fmtDate(p.lateUntil) : "");
    parts.push(missed);
  }
  let out = parts.join("، ");
  if (p.openNow > 0) out += " " + arabicCount(p.openNow, OPEN_NOW);
  if (p.incomplete) out += " (تعذّرت قراءة بعض التسليمات)";
  return out;
}

/** The tone follows what was MISSED, not the ratio (one missed of two is not «50 %»): 0 calm, 1 attention, 2+ danger — the reports'
 *  own «يحتاج متابعة» threshold (api/src/lib/reports/follow-up.js: missing ≥ 2). */
export function progressTone(p: ReadyProgress): "calm" | "attention" | "danger" {
  return p.missing >= 2 ? "danger" : p.missing === 1 ? "attention" : "calm";
}

/** Roster polish R5 (decision 7) — the «فاتهم واجب» figure and filter: a current count that says at least one was missed. */
export function hasMissed(p: AssignmentProgress | undefined | null): boolean {
  return isReady(p) && p.missing > 0;
}

/** The «الواجبات» sort: ascending puts the lowest share handed in first (ties: more missed first); «لا واجبات مستحقّة» after 100 %.
 *  A row without counts (archived, no access, unavailable) is not comparable: null, and the caller keeps it last in both directions. */
export function progressSortKey(p: AssignmentProgress | undefined | null): { share: number; missing: number } | null {
  if (!isReady(p)) return null;
  return { share: p.due > 0 ? p.submitted / p.due : 2, missing: p.missing };
}

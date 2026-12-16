// Assignment type (owner decision 2026-12-16, docs/enterprise-assignment-type-p4.md): an optional LABEL on an assignment. It
// organises the teacher's list and tells students what kind of work it is; it never decides a grade, an attempt, a timer or a
// release. The API stores and validates it (api/src/lib/assignment-type.js); an assignment created before it has none.
import type { Item } from "./types";

export type AssignmentType = "homework" | "quiz" | "exam" | "practice";

export const ASSIGNMENT_TYPE_OPTIONS: ReadonlyArray<{ value: AssignmentType; label: string }> = [
  { value: "homework", label: "واجب بيتي" },
  { value: "quiz", label: "اختبار قصير" },
  { value: "exam", label: "اختبار" },
  { value: "practice", label: "تدريب" }
];

/** The type of a stored value, or "" when it has none (or anything unknown — never guessed). */
export function normalizeAssignmentType(v: unknown): AssignmentType | "" {
  return ASSIGNMENT_TYPE_OPTIONS.some(o => o.value === v) ? (v as AssignmentType) : "";
}
export const assignmentTypeLabel = (v: unknown): string => ASSIGNMENT_TYPE_OPTIONS.find(o => o.value === normalizeAssignmentType(v))?.label ?? "";

/** The list's type filter: "" = every type, "none" = assignments without a type. */
export type TypeFilter = "" | AssignmentType | "none";
export const TYPE_FILTER_OPTIONS: ReadonlyArray<{ value: TypeFilter; label: string }> = [
  { value: "", label: "كل الأنواع" },
  ...ASSIGNMENT_TYPE_OPTIONS,
  { value: "none", label: "بلا نوع" }
];
export function matchesTypeFilter(x: Pick<Item, "assignmentType">, f: TypeFilter | undefined): boolean {
  if (!f) return true;
  const t = normalizeAssignmentType(x.assignmentType);
  return f === "none" ? t === "" : t === f;
}

/**
 * The settings suggested when the teacher picks a type in the create form — applied to the form only, visible in their steps and
 * changeable before «إنشاء». Owner decision: «اختبار» → one attempt, results after the due date. The other types suggest nothing.
 */
export const TYPE_SUGGESTIONS: Partial<Record<AssignmentType, { maxAttempts: number; resultsRelease: "afterDue"; note: string }>> = {
  exam: { maxAttempts: 1, resultsRelease: "afterDue", note: "اقترحنا إعدادات الاختبار: محاولة واحدة، وتظهر النتائج بعد الموعد النهائي. يمكنك تغييرها في الخطوات التالية." }
};

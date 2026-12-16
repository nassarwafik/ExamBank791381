// Assignment type P4 — the type a library item suggests (owner request 2026-12-16: «اربط نوع الاختبار بعناصر المكتبة تلقائيًا»).
// It reads the item through the SAME rule the platform uses to deliver it (examActivityContext: the library record's own
// activityType first, else the exam's cover): «امتحان» → «اختبار», «تدريب» → «تدريب», neither → no type (owner decision: an item
// without a type stays without one). Used by the create form only, as a pre-selected value the teacher can change; the server
// never derives the type. Kept apart from assignmentType.ts so the student pages, which import that module, never load the
// activity policy for it.
import { examActivityContext } from "../assessmentActivityPolicy";
import { assignmentTypeLabel, type AssignmentType } from "./assignmentType";

export function libraryAssignmentType(item: { activityType?: unknown; examSnapshot?: unknown } | null | undefined): AssignmentType | "" {
  const context = examActivityContext(item?.examSnapshot, item?.activityType);
  return context === "exam" ? "exam" : context === "training" ? "practice" : "";
}

/** The line the form shows when it chose the type from the library item. */
export function libraryTypeNote(type: AssignmentType): string {
  const why = type === "exam" ? "لأن عنصر المكتبة امتحان" : "لأن عنصر المكتبة تدريب";
  return "حُدّد النوع «" + assignmentTypeLabel(type) + "» تلقائيًا " + why + "، ويمكنك تغييره.";
}

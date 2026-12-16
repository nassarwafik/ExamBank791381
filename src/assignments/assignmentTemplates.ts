// Assignment templates P5 (owner decisions 2026-12-16): «ابدأ من قالب» in the create form. Four built-in templates, one per type,
// live HERE (never stored); a teacher's own templates are stored by /api/assignment-templates. A template sets the form's settings
// and instructions only — never the content, the classes or the title — and the teacher can change anything afterwards. Its window
// is a length (dueAfterHours): applying it opens the assignment now and sets the deadline that many hours later. The server stays
// the authority on every field (the same create request as before; the templates route validates a saved template the same way).
import { assignmentTypeLabel, normalizeAssignmentType, type AssignmentType } from "./assignmentType";
import { attemptPolicyLabel, normalizeAttemptPolicy, type AttemptPolicy } from "./attemptPolicy";
import { normalizeResultsRelease, resultsReleaseLabel, type ResultsRelease } from "./resultsRelease";
import { normalizeLatePolicy, lateWindowLabel, type LatePolicy } from "./latePolicy";

export type TemplateSettings = {
  assignmentType: AssignmentType | "";
  dueAfterHours: number;            // 0 = no deadline
  maxAttempts: number;
  durationMinutes: number;          // 0 = no timer
  attemptPolicy: AttemptPolicy;
  resultsRelease: ResultsRelease;
  latePolicy: LatePolicy | null;
  instructions: string;
};
export type AssignmentTemplate = TemplateSettings & { id: string; name: string; builtin: boolean };

export const MAX_TEMPLATE_NAME = 60;
export const MAX_DUE_AFTER_HOURS = 2160;

/** The four built-in templates (owner decision: the proposed values). */
export const BUILTIN_TEMPLATES: ReadonlyArray<AssignmentTemplate> = [
  { id: "builtin:homework", builtin: true, name: "واجب بيتي", assignmentType: "homework", dueAfterHours: 72, maxAttempts: 2, durationMinutes: 0, attemptPolicy: "pausable", resultsRelease: "immediate", latePolicy: { windowHours: 24, deductionPercent: 10 },
    instructions: "حل جميع الأسئلة وراجع إجاباتك قبل التسليم. يمكنك حفظ المحاولة والعودة إليها لاحقًا قبل الموعد النهائي." },
  { id: "builtin:quiz", builtin: true, name: "اختبار قصير", assignmentType: "quiz", dueAfterHours: 24, maxAttempts: 1, durationMinutes: 15, attemptPolicy: "continuous", resultsRelease: "immediate", latePolicy: null,
    instructions: "اختبار قصير مدته 15 دقيقة ولك محاولة واحدة. اقرأ كل سؤال جيدًا قبل الإجابة." },
  { id: "builtin:exam", builtin: true, name: "اختبار", assignmentType: "exam", dueAfterHours: 24, maxAttempts: 1, durationMinutes: 45, attemptPolicy: "strict", resultsRelease: "afterDue", latePolicy: null,
    instructions: "اختبار مدته 45 دقيقة ولك محاولة واحدة. لا تغادر صفحة الاختبار أثناء المحاولة، فمغادرتها تنهي المحاولة. تظهر النتائج بعد الموعد النهائي." },
  { id: "builtin:practice", builtin: true, name: "تدريب", assignmentType: "practice", dueAfterHours: 168, maxAttempts: 5, durationMinutes: 0, attemptPolicy: "pausable", resultsRelease: "immediate", latePolicy: null,
    instructions: "تدريب للمراجعة: لك 5 محاولات، وتظهر نتيجتك فور التصحيح. استفد من أخطائك في المحاولة التالية." }
];

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** A teacher's template as the server returned it, or null when anything is outside the create request's rules (never guessed). */
export function teacherTemplateOf(v: unknown): AssignmentTemplate | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  const name = typeof t.name === "string" ? t.name.trim() : "";
  if (typeof t.templateId !== "string" || !t.templateId || !name) return null;
  if (!isInt(t.dueAfterHours, 0, MAX_DUE_AFTER_HOURS) || !isInt(t.maxAttempts, 1, 10) || !isInt(t.durationMinutes, 0, 1440)) return null;
  if (normalizeAttemptPolicy(t.attemptPolicy) !== t.attemptPolicy || normalizeResultsRelease(t.resultsRelease) !== t.resultsRelease) return null;
  const latePolicy = normalizeLatePolicy(t.latePolicy);
  if (t.latePolicy != null && !latePolicy) return null;
  return {
    id: t.templateId, builtin: false, name, assignmentType: normalizeAssignmentType(t.assignmentType), dueAfterHours: t.dueAfterHours, maxAttempts: t.maxAttempts,
    durationMinutes: t.durationMinutes, attemptPolicy: t.attemptPolicy as AttemptPolicy, resultsRelease: t.resultsRelease as ResultsRelease,
    latePolicy: t.dueAfterHours ? latePolicy : null, instructions: typeof t.instructions === "string" ? t.instructions : ""
  };
}

/** The form's current settings as a template body (the window becomes its length in whole hours; no deadline → 0). */
export function templateFromForm(name: string, f: { assignmentType: AssignmentType | ""; openAt: string; dueAt: string; maxAttempts: number; durationMinutes: number; attemptPolicy: AttemptPolicy; resultsRelease: ResultsRelease; latePolicy: LatePolicy | null; instructions: string }, now = Date.now()) {
  const due = Date.parse(f.dueAt || ""), open = f.openAt ? Date.parse(f.openAt) : now;
  const from = Number.isFinite(open) ? open : now;
  const dueAfterHours = Number.isFinite(due) ? Math.min(MAX_DUE_AFTER_HOURS, Math.max(1, Math.round((due - from) / 3600000))) : 0;
  return {
    name: name.trim(), assignmentType: f.assignmentType, dueAfterHours, maxAttempts: f.maxAttempts, durationMinutes: f.durationMinutes,
    attemptPolicy: f.attemptPolicy, resultsRelease: f.resultsRelease, latePolicy: dueAfterHours ? f.latePolicy : null, instructions: f.instructions.trim()
  };
}

const attemptsLabel = (n: number) => (n === 1 ? "محاولة واحدة" : n === 2 ? "محاولتان" : n <= 10 ? n + " محاولات" : n + " محاولة");
export function dueAfterLabel(hours: number): string {
  if (!hours) return "بلا موعد نهائي";
  if (hours === 168) return "آخر موعد بعد أسبوع";
  if (hours % 24) return "آخر موعد بعد " + (hours === 1 ? "ساعة" : hours === 2 ? "ساعتين" : hours <= 10 ? hours + " ساعات" : hours + " ساعة");
  const d = hours / 24;
  return "آخر موعد بعد " + (d === 1 ? "يوم" : d === 2 ? "يومين" : d <= 10 ? d + " أيام" : d + " يومًا");
}

/** One line with what the template sets (its card and its note). */
export function templateSummary(t: TemplateSettings): string {
  return [
    dueAfterLabel(t.dueAfterHours), attemptsLabel(t.maxAttempts), t.durationMinutes ? t.durationMinutes + " دقيقة" : "بلا مؤقت",
    attemptPolicyLabel(t.attemptPolicy), "النتائج " + resultsReleaseLabel(t.resultsRelease),
    t.latePolicy ? "تأخير حتى " + lateWindowLabel(t.latePolicy.windowHours) + (t.latePolicy.deductionPercent ? " بخصم " + t.latePolicy.deductionPercent + "٪" : "") : "لا تأخير"
  ].join(" · ");
}

/** The status line after a template is applied. */
export function appliedTemplateNote(t: AssignmentTemplate): string {
  return "طُبّق القالب «" + t.name + "»" + (t.assignmentType ? " (النوع: " + assignmentTypeLabel(t.assignmentType) + ")" : "") + ": " + templateSummary(t) + ". يمكنك تغيير أي إعداد في الخطوات التالية.";
}

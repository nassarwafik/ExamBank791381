// TV6 — «تطوعي»: the shape of the student's own volunteering (GET /api/student-volunteer) and the words the window shows. Pure
// functions only. Every number comes from the server (one hours computation, lib/volunteer/hours.js); nothing here counts hours.

export type SvCategory = { code: string; label: string; kind: "place" | "project"; requiredHours: number | null; mandatory: boolean; complete: boolean | null; studentHours: number; supervisorHours: number; schoolHours: number; verifiedHours: number; closedHours: number };
export type SvSummary = { gradeLevel: number; policyVersion: number | null; categories: SvCategory[]; totals: { studentHours: number; supervisorHours: number; schoolHours: number; verifiedHours: number; closedHours: number; requiredMandatoryHours: number; verifiedMandatoryHours: number }; mandatoryComplete: boolean; excellence: boolean | null };
export type SvPlace = { placeId: string; name: string; description: string; category: string; categoryLabel: string; city: string; minGrade: number; orgName: string; status: string; full: boolean };
export type SvApplication = { applicationId: string; placeId: string; placeName: string; status: string; note: string; decisionNote: string; createdAt: string };
export type SvPlacement = { placementId: string; placeId: string; placeName: string; kind: "Official" | "Provisional"; status: string; startedOn: string; endedOn: string; hasCode: boolean; signingLockedUntil: string };
export type SvSession = { sessionId: string; kind: "place" | "project"; placementId: string; placeId: string; placeName: string; projectId: string; categoryCode: string; date: string; start: string; end: string; minutes: number; description: string; status: string; version: number; revisionNo: number; attested: boolean; supervisorName: string; note: string; updatedAt: string };
export type SvProject = { projectId: string; title: string; description: string; status: string };
export type SvCriterion = { id: string; type: "scale" | "text"; label: string; hint?: string; max?: number; required?: boolean };
export type SvForm = { formId: string; version: number; title: string; intro?: string; criteria: SvCriterion[] };
export type SvAnswer = { id: string; score?: number | null; text?: string };
export type SvEvaluation = { evaluationId: string; kind: string; formVersion: number; answers: SvAnswer[]; result: { total: number; max: number; band: string } | null; at: string; projectId?: string; placementId?: string };
export type SvReflection = { reflectionId: string; answers: SvAnswer[]; at: string };
export type SvPolicy = { version: number; categories: { code: string; label: string; kind: "place" | "project" }[]; requirements: { code: string; gradeLevel: number; hours: number; mandatory: boolean }[] };
export type StudentVolunteer = {
  center: { label: string; year: { label: string; startsOn: string; endsOn: string } };
  className: string; gradeLevel: number; policy: SvPolicy | null; summary: SvSummary; nextStep: { key: string };
  places: SvPlace[]; applications: SvApplication[]; placements: SvPlacement[]; sessions: SvSession[]; projects: SvProject[];
  forms: { supervisor: SvForm | null; project: SvForm | null; reflection: SvForm | null };
  evaluations: { supervisor: SvEvaluation | null; project: SvEvaluation[]; reflectionEval: SvEvaluation | null };
  reflection: SvReflection | null;
};

/** The server's answer → the student's volunteering, or null when the student has no center (the tab is not offered). */
export function volunteerOfAnswer(json: unknown): StudentVolunteer | null {
  if (!json || typeof json !== "object") return null;
  const j = json as { ok?: unknown; center?: unknown; summary?: unknown };
  if (j.ok !== true || !j.center || typeof j.center !== "object" || !j.summary) return null;
  return json as StudentVolunteer;
}

export type Tone = "success" | "neutral" | "warn" | "danger" | "info";
const SESSION_WORDS: Record<string, [string, Tone]> = {
  Draft: ["مسودة", "neutral"], Submitted: ["بانتظار توقيع المشرف", "warn"], SupervisorAttested: ["وقّع المشرف — بانتظار المدرسة", "info"],
  SchoolUnderReview: ["قيد مراجعة المدرسة", "info"], Verified: ["معتمد", "success"], NeedsCorrection: ["أُعيد للتصحيح", "danger"],
  Rejected: ["مرفوض", "danger"], Cancelled: ["ملغى", "neutral"]
};
const APPLICATION_WORDS: Record<string, [string, Tone]> = {
  Submitted: ["بانتظار قرار المدرسة", "warn"], NeedsInformation: ["المدرسة تطلب معلومات", "danger"], Approved: ["مقبول", "success"],
  Rejected: ["مرفوض", "danger"], Withdrawn: ["سحبتَه", "neutral"]
};
export const sessionWords = (status: string): [string, Tone] => SESSION_WORDS[status] || [status, "neutral"];
export const applicationWords = (status: string): [string, Tone] => APPLICATION_WORDS[status] || [status, "neutral"];
export const placementWords = (p: SvPlacement): string => (p.status !== "Active" ? "انتهى التسجيل" : p.kind === "Official" ? "مسجّل رسميًا" : "تسجيل مؤقت (المكان قيد المراجعة)");
export const BAND_WORDS: Record<string, string> = { Excellence: "تميّز", Meets: "يستوفي", DoesNotMeet: "لا يستوفي بعد" };

/** «خطوتك التالية»: one sentence for each key the server answers (lib/volunteer/hours.js nextStep). */
const NEXT: Record<string, string> = {
  "no-policy": "لم تنشر المدرسة سياسة الساعات بعد. ستظهر هنا عند نشرها.",
  correct: "أعادت المدرسة لقاءً للتصحيح: افتحه وصحّحه ثم أرسله.",
  "answer-application": "تطلب المدرسة معلومات عن طلبك: افتحه وأجب.",
  sign: "لديك لقاء ينتظر توقيع المشرف: سلّم هاتفك للمشرف في نهاية اللقاء.",
  "finish-draft": "لديك مسودة لقاء: أكملها وأرسلها.",
  "wait-application": "طلبك بانتظار قرار مسؤول التطوع.",
  reflect: "أنهيت الساعات الإلزامية! اكتب تأمّلك في تجربتك.",
  done: "أنهيت الساعات الإلزامية والتأمّل. أحسنت!",
  "choose-place": "اختر مكان تطوع وقدّم طلبًا.",
  "first-session": "سجّل لقاءك الأول في مكان تطوعك.",
  "next-session": "واصل: سجّل لقاءك التالي."
};
export const nextStepText = (key: string): string => NEXT[key] || "";

/** Hours as the logbook writes them: one decimal at most, Arabic comma-free. */
export const hoursText = (h: number | null | undefined): string => (h === null || h === undefined ? "—" : (Math.round(h * 10) / 10).toLocaleString("ar", { maximumFractionDigits: 1 }));
export const minutesText = (m: number): string => {
  const h = Math.floor(m / 60), r = m % 60;
  return (h ? h + " س" : "") + (h && r ? " و" : "") + (r ? r + " د" : "") || "0 د";
};

/** Every answer of a form, ready to send: a scale's chosen score (null when not chosen), a text's text. */
export function answersOf(form: SvForm, values: Record<string, string>): SvAnswer[] {
  return form.criteria.map(c => (c.type === "scale" ? { id: c.id, score: values[c.id] === undefined || values[c.id] === "" ? null : Number(values[c.id]) } : { id: c.id, text: values[c.id] || "" }));
}

/** Four digits, the way the supervisor types them (Arabic-Indic and Persian digits are accepted by the server too). */
export const codeLooksComplete = (v: string): boolean => /^[0-9٠-٩۰-۹]{4}$/.test(v.trim());

/** A unique key for one form fill: a retried submit returns the first session (the server's idempotency). */
export const newIdemKey = (): string => "sv" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/** Today in the school's time zone (Asia/Jerusalem), YYYY-MM-DD, for the date field's maximum. */
export function schoolToday(now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    const get = (t: string) => parts.find(p => p.type === t)?.value || "";
    return get("year") + "-" + get("month") + "-" + get("day");
  } catch { return now.toISOString().slice(0, 10); }
}

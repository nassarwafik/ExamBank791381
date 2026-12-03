// BGR6 — «بجروتي+»: the student's own Bagrut card as /api/student-bagrut sends it, and how «بطاقتي في البجروت» words it
// (docs/enterprise-bagrut-bgr-plan.md §8, §20). PURE: every number is the server's (the engine's answer for the cohort's rule set);
// nothing here computes a grade, a final or a required grade — it only chooses the words. A state that is not a grade is never
// written as a number, and a missing component is never a zero. Subject and questionnaire names are the rule set's own (Hebrew, as
// the school writes them) and are shown as they are.

export type SbLabels = { he: string; ar?: string };
export type SbAttempt = { status: string; exam: number | null; magen: number | null; session: string; counted: boolean };
export type SbQuestionnaire = {
  kind: "questionnaire"; key: string; labels: SbLabels; codes: string[]; weightPermille: number | null; state: string; gradeMilli: number | null;
  flags: string[]; missingReason: string | null; pendingMagen: number | null; attempts: SbAttempt[];
};
export type SbSourceSubject = { kind: "subject"; subjectId: string; labels: SbLabels; weightPermille: number; state: string; final: number | null; missingReason: string | null; components: SbComponent[] };
export type SbComponent = SbQuestionnaire | SbSourceSubject;
export type SbRequired = { kind: string; grade?: number; bestFinal?: number; final?: number; reached?: boolean; remaining?: number };
export type SbSubject = {
  subjectId: string; labels: SbLabels; units: number | null; standing: string; state: string; final: number | null; passed: boolean | null;
  coveredWeightPermille: number; required: SbRequired; components: SbComponent[];
};
export type SbReason = { kind: string; subject?: SbLabels; slot?: SbLabels; item?: SbLabels; earned?: number; reachable?: number; min?: number };
export type SbCount = { earned: number; reachable: number; min: number };
export type SbExam = { date: string; session: string; questionnaire: string; labels: SbLabels; codes: string[]; magen: number | null; subjects: { subjectId: string; labels: SbLabels; required: SbRequired }[] };
export type StudentBagrutCard = {
  cohort: { label: string; graduationYear: number }; className: string; passMark: number; track: { trackId: string; labels: SbLabels } | null;
  certificate: { status: string; reasons: SbReason[]; units: SbCount; fiveUnitSubjects: SbCount };
  subjects: SbSubject[]; others: SbQuestionnaire[]; schoolItems: { itemId: string; labels: SbLabels; done: boolean }[]; exams: SbExam[];
};

/** The answer of GET /api/student-bagrut → the card, `null` (the student has none), or `undefined` when the answer is not one. */
export function cardOfAnswer(answer: unknown): StudentBagrutCard | null | undefined {
  if (!answer || typeof answer !== "object" || (answer as { ok?: unknown }).ok !== true) return undefined;
  const card = (answer as { card?: unknown }).card;
  if (card === null) return null;
  if (!card || typeof card !== "object") return undefined;
  const c = card as Partial<StudentBagrutCard>;
  const shaped = c.certificate && typeof c.certificate === "object" && typeof c.certificate.status === "string" && Array.isArray(c.certificate.reasons)
    && Array.isArray(c.subjects) && Array.isArray(c.others) && Array.isArray(c.schoolItems) && Array.isArray(c.exams) && c.cohort && typeof c.cohort === "object";
  return shaped ? (card as StudentBagrutCard) : undefined;
}

export const nameOf = (labels: SbLabels | undefined, fallback = ""): string => (labels && (labels.ar || labels.he)) || fallback;

/** 82000 → "82", 82500 → "82.5": a questionnaire grade (×1000 on the server) as text. The digits the server holds; no rounding. */
export function gradeText(milli: number): string {
  const whole = Math.trunc(milli / 1000), rest = milli % 1000;
  return rest ? whole + "." + String(rest).padStart(3, "0").replace(/0+$/, "") : String(whole);
}
/** 350 → "35%", 175 → "17.5%". */
export const weightText = (permille: number): string => (permille % 10 ? (permille / 10).toFixed(1) : String(permille / 10)) + "%";
/** "2027-01-20" → "20/01/2027" (a calendar day, written as the school writes it). Anything else is shown as it came. */
export function dateText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || "");
}

export type Tone = "success" | "neutral" | "warn" | "danger" | "info";
const CERTIFICATE: Record<string, { label: string; tone: Tone; line: string }> = {
  eligible: { label: "مستحقّ للشهادة", tone: "success", line: "أكملت كل ما تطلبه شهادة البجروت بحسب العلامات المسجَّلة." },
  missing: { label: "ما زال ينقصك", tone: "neutral", line: "ما زالت أمامك مكوّنات لم تكتمل. التفاصيل في الأسفل." },
  at_risk: { label: "في خطر", tone: "warn", line: "بعض ما بقي يحتاج علامة عالية أو فيه مكوّن محجوب. راجع مربّي صفك." },
  impossible: { label: "غير ممكن بالعلامات الحالية", tone: "danger", line: "مطلب من مسارك لا يُبلَغ بالعلامات المسجَّلة الآن. امتحان معاد قد يغيّر ذلك؛ راجع مربّي صفك." },
  needs_decision: { label: "بانتظار قرار المركّز", tone: "info", line: "في سجلك أمر يحتاج قرار مركّز الطبقة قبل أن تُحسب حالتك." }
};
const UNKNOWN_STATUS = { label: "غير محدَّدة", tone: "neutral" as Tone, line: "حالة الشهادة غير متاحة الآن." };
export const certificateWords = (status: string) => (Object.prototype.hasOwnProperty.call(CERTIFICATE, status) ? CERTIFICATE[status] : UNKNOWN_STATUS);

const STANDING: Record<string, { label: string; tone: Tone }> = {
  passed: { label: "ناجح", tone: "success" }, failed: { label: "راسب", tone: "danger" }, open: { label: "لم تكتمل", tone: "neutral" },
  unreachable: { label: "لا تبلغ النجاح بما بقي", tone: "danger" }, needsDecision: { label: "بانتظار قرار", tone: "info" }, invalid: { label: "سجل غير مقروء", tone: "warn" }
};
export const standingWords = (standing: string) => (Object.prototype.hasOwnProperty.call(STANDING, standing) ? STANDING[standing] : { label: "—", tone: "neutral" as Tone });

const ATTEMPT_STATUS: Record<string, string> = { not_taken: "لم تُمتحن بعد", blocked: "محجوبة (חסם)", suspected: "اشتباه (חשד)", exempt: "معفى", absent: "غائب", appeal: "استئناف" };
/** One attempt in a few words: «82», «82 (مجين 90)», «محجوبة (חסם)», «مجين 70 — لم تُمتحن بعد». Never a number for a status. */
export function attemptText(a: SbAttempt): string {
  const magen = typeof a.magen === "number" ? "مجين " + a.magen : "";
  if (a.status === "graded" || a.status === "appeal") {
    const exam = typeof a.exam === "number" ? String(a.exam) : "—";
    return exam + (magen ? " (" + magen + ")" : "") + (a.status === "appeal" ? " — استئناف" : "");
  }
  const word = ATTEMPT_STATUS[a.status] || "—";
  return magen ? magen + " — " + word : word;
}

const MISSING: Record<string, string> = { not_taken: "لم تُمتحن بعد", absent: "غائب", blocked: "محجوبة (חסם)", suspected: "اشتباه (חשד)", source_incomplete: "لم تكتمل" };
/** What a component's «علامتي» cell says: the grade that counts, or — in words — why there is none. */
export function componentText(c: SbComponent): string {
  if (c.kind === "subject") return c.state === "counted" && c.final !== null ? String(c.final) : c.state === "needsDecision" ? "بانتظار قرار" : c.state === "invalid" ? "سجل غير مقروء" : "لم تكتمل";
  if (c.state === "counted" && c.gradeMilli !== null) return gradeText(c.gradeMilli);
  if (c.state === "needsDecision") return "معفى — بانتظار قرار";
  if (c.state === "invalid") return "سجل غير مقروء";
  return (c.missingReason && MISSING[c.missingReason]) || "لم تُمتحن بعد";
}

/** The lowest grade still needed in a subject, said to the student («» when nothing is asked). */
export function requiredText(required: SbRequired, passMark: number): string {
  switch (required.kind) {
    case "required": return "يلزمك " + required.grade + " على الأقل في " + (required.remaining === 1 ? "المكوّن المتبقي" : "كل مكوّن متبقٍّ") + " لتبلغ علامة النجاح (" + passMark + ").";
    case "guaranteed": return "ضمنت النجاح في هذه المادة مهما كانت العلامات المتبقية.";
    case "impossible": return "لا تبلغ علامة النجاح بما بقي: أقصى علامة نهائية ممكنة " + required.bestFinal + ". راجع مربّي صفك.";
    case "needsDecision": return "فيها إعفاء يحتاج قرار مركّز الطبقة.";
    case "invalid": return "سجل هذه المادة غير مقروء. راجع مربّي صفك.";
    default: return "";
  }
}
/** What ONE coming exam asks, in a few words (the subject's required grade). */
export function examAskText(required: SbRequired): string {
  switch (required.kind) {
    case "required": return "يلزمك " + required.grade + " على الأقل";
    case "guaranteed": return "ضمنت النجاح في المادة";
    case "impossible": return "لا تبلغ النجاح في المادة بما بقي";
    case "needsDecision": return "بانتظار قرار المركّز";
    default: return "—";
  }
}

/** One reason the certificate is not «eligible», said to the student. */
export function reasonText(reason: SbReason): string {
  const subject = "«" + nameOf(reason.subject, "مادة") + "»", slot = "«" + nameOf(reason.slot, "مطلب") + "»";
  switch (reason.kind) {
    case "trackNotChosen": return "لم يُحدَّد مسارك بعد. راجع مربّي صفك.";
    case "trackUnknown": return "مسارك غير موجود في قواعد الطبقة. راجع مربّي صفك.";
    case "subjectUnknown": return "مادة في خطتك غير موجودة في قواعد الطبقة. راجع مربّي صفك.";
    case "subjectNeedsDecision": return subject + ": فيها إعفاء يحتاج قرار مركّز الطبقة.";
    case "subjectInvalid": return subject + ": سجلها غير مقروء. راجع مربّي صفك.";
    case "unitsUnknown": return subject + ": عدد وحداتها غير محدَّد في القواعد.";
    case "slotNotChosen": return slot + ": لا مادة في خطتك لهذا المطلب.";
    case "slotOpen": return (slot === subject ? subject : slot + ": " + subject) + " لم تكتمل.";
    case "slotUnreachable": return slot + ": لا يُبلَغ النجاح بالعلامات المسجَّلة.";
    case "unitsShort": return "الوحدات: أنجزت " + reason.earned + " من " + reason.min + " (الممكن بلوغه بخطتك " + reason.reachable + ").";
    case "fiveUnitShort": return "مواد 5 وحدات: أنجزت " + reason.earned + " من " + reason.min + " (الممكن بلوغه بخطتك " + reason.reachable + ").";
    case "schoolItemMissing": return "تقييم مدرسي لم يُنجَز: «" + nameOf(reason.item, "تقييم") + "».";
    default: return "أمر في سجلك يحتاج مراجعة مربّي صفك.";
  }
}

/** The line under a subject's name: its final when it has one, otherwise what is still asked. */
export function subjectLine(subject: SbSubject, passMark: number): string {
  if (subject.state === "final" && subject.final !== null) return "علامتك النهائية " + subject.final + (subject.passed ? "." : " — أقل من علامة النجاح (" + passMark + ").");
  return requiredText(subject.required, passMark);
}

// BGR6 — «بجروتي+»: the student's own Bagrut card as /api/student-bagrut sends it, and how «بطاقتي في البجروت» words it
// (docs/enterprise-bagrut-bgr-plan.md §8, §20). PURE: every number is the server's (the engine's answer for the cohort's rule set);
// nothing here computes a grade, a final or a required grade — it only chooses the words. A state that is not a grade is never
// written as a number, and a missing component is never a zero. Subject and questionnaire names are the rule set's own (Hebrew, as
// the school writes them) and are shown as they are.

import { daysBetween } from "../bagrutScreens/examDays";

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
export type SbSitting = { session: string; date: string | null; grades: { key: string; labels: SbLabels; codes: string[]; status: string; exam: number; magen: number | null; counted: boolean }[] };
/** BGR58 — a learning material the teacher sent for a paper the student still needs, with what of it is open to the student now. */
export type SbMaterial = { questionnaire: string; labels: SbLabels; codes: string[]; courseId: string; title: string; whole: boolean; modules: { moduleId: string; title: string }[]; note: string; sentAt: string };
export type StudentBagrutCard = {
  cohort: { label: string; graduationYear: number }; className: string; passMark: number; track: { trackId: string; labels: SbLabels } | null;
  certificate: { status: string; reasons: SbReason[]; units: SbCount; fiveUnitSubjects: SbCount };
  subjects: SbSubject[]; others: SbQuestionnaire[]; schoolItems: { itemId: string; labels: SbLabels; done: boolean }[]; exams: SbExam[];
  /** BGR50 — the exam grades by the day they were taken, oldest first (those without a day last). Absent in an answer of an older server. */
  timeline?: SbSitting[];
  /** BGR58 — null: they could not be read now. Absent in an answer of an older server. */
  materials?: SbMaterial[] | null;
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
  if (!shaped) return undefined;
  const materials = (answer as { materials?: unknown }).materials;   // BGR58: beside the card in the answer
  return Array.isArray(materials) || materials === null ? { ...(card as StudentBagrutCard), materials: materials as SbMaterial[] | null } : (card as StudentBagrutCard);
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

// ─── BGR19 — «بجروتي+»: the student's PLAN towards a full Bagrut certificate (docs/enterprise-bagrut-bgr-plan.md §33) ───────────
// Still PURE wording: every number below is one the server sent (a final, a required grade, a best final, a count, a date). The plan
// only CHOOSES which of the server's facts to say first and in which words; it never adds, weighs or estimates a grade.

export type PlanTone = "done" | "todo" | "warn" | "danger" | "wait";
export type PlanStep = { key: string; tone: PlanTone; title: string; text: string; details: string[]; next: string };
export type BagrutPlan = { tone: Tone; title: string; text: string; steps: PlanStep[]; done: PlanStep[] };

const HEADLINE: Record<string, { tone: Tone; title: string; text: string }> = {
  eligible: { tone: "success", title: "مبروك! أنت مستحقّ لشهادة بجروت كاملة", text: "كل مطالب الشهادة مكتملة بحسب العلامات المسجَّلة لك. تابع امتحاناتك المتبقية إن وُجدت لتحسين علاماتك." },
  missing: { tone: "info", title: "أنت في الطريق إلى بجروت كامل", text: "هذه الخطوات المتبقية لك، الأهم أولًا. أكملها وستصبح مستحقًّا للشهادة." },
  at_risk: { tone: "warn", title: "طريقك إلى البجروت الكامل يحتاج انتباهك الآن", text: "في بعض موادك علامة مطلوبة عالية أو مكوّن محجوب. ابدأ بالخطوات المعلَّمة، وتحدّث مع مربّي صفك." },
  impossible: { tone: "danger", title: "بالعلامات الحالية لا تكتمل شهادة البجروت", text: "هذا ليس نهائيًّا: امتحان إعادة (שיפור) أو مادة بديلة قد يغيّران ذلك. تحدّث مع مربّي صفك عن الخطوات أدناه." },
  needs_decision: { tone: "info", title: "حالتك بانتظار قرار مركّز الطبقة", text: "في سجلك أمر يقرّره المركّز قبل أن تُحسب حالتك. أكمل في هذه الأثناء ما يخصّك من الخطوات أدناه." }
};
const UNKNOWN_HEADLINE = { tone: "neutral" as Tone, title: "خطتك غير متاحة الآن", text: "راجع مربّي صفك." };

const quote = (s: string) => "«" + s + "»";
const listText = (names: string[]) => names.map(quote).join("، ");

/** The questionnaires of a subject that have no grade that counts yet (nested subjects included), in rule order, each once. */
export function pendingParts(components: SbComponent[], out: SbQuestionnaire[] = []): SbQuestionnaire[] {
  for (const c of components) {
    if (c.kind === "subject") { if (c.state !== "counted") pendingParts(c.components, out); }
    else if (c.state !== "counted" && !out.some(o => o.key === c.key)) out.push(c);
  }
  return out;
}

/** The first coming exam (the server's order) that a subject waits for, or null. */
export const nextExamOf = (card: StudentBagrutCard, subjectId: string): SbExam | null => card.exams.find(e => e.subjects.some(s => s.subjectId === subjectId)) || null;

const TONE_RANK: Record<PlanTone, number> = { danger: 0, warn: 1, todo: 2, wait: 3, done: 4 };

/** One subject's step: what the student has, and what is left for them to do — in the server's numbers. */
export function subjectStep(card: StudentBagrutCard, s: SbSubject): PlanStep {
  const name = nameOf(s.labels), pass = card.passMark, pending = pendingParts(s.components);
  const flagged = pending.filter(q => q.missingReason === "blocked" || q.missingReason === "suspected");
  const exam = nextExamOf(card, s.subjectId);
  const next = exam ? "أقرب موعد: " + dateText(exam.date) + " — " + nameOf(exam.labels) + (exam.session ? " (" + exam.session + ")" : "") : "";
  const details = flagged.map(q => quote(nameOf(q.labels)) + ": " + (q.missingReason === "blocked" ? "محجوبة (חסם)" : "عليها اشتباه (חשד)") + " — راجع مربّي صفك لمعرفة ما يلزم.");
  const step = (tone: PlanTone, text: string, withNext = true): PlanStep => ({ key: s.subjectId, tone, title: name, text, details, next: withNext ? next : "" });
  const left = pending.length ? listText(pending.map(q => nameOf(q.labels))) : "";

  switch (s.standing) {
    case "passed": return step("done", s.final !== null ? "أنجزتها بعلامة نهائية " + s.final + "." : "أنجزتها.", false);
    case "failed": return step("danger", (s.final !== null ? "علامتك النهائية " + s.final + " أقل من علامة النجاح (" + pass + "). " : "")
      + "لتُحتسب لك هذه المادة تحتاج إلى رفع علامة أحد مكوّناتها بامتحان إعادة (שיפור). اسأل مربّي صفك عن الموعد القادم.");
    case "unreachable": return step("danger", "بالعلامات المسجَّلة لا تبلغ علامة النجاح (" + pass + ")"
      + (s.required.kind === "impossible" && typeof s.required.bestFinal === "number" ? "؛ أقصى علامة نهائية ممكنة " + s.required.bestFinal : "")
      + ". امتحان إعادة لمكوّن أنجزته قد يغيّر ذلك — تحدّث مع مربّي صفك.");
    case "needsDecision": return step("wait", "فيها إعفاء ينتظر قرار مركّز الطبقة. لا شيء مطلوب منك الآن.", false);
    case "invalid": return step("warn", "سجل هذه المادة غير مقروء الآن. راجع مربّي صفك.", false);
    case "open": {
      if (s.required.kind === "required") {
        const each = pending.length === 1 ? "فيه" : "في كل منها";
        return step(flagged.length ? "warn" : "todo", (left ? "بقي لك: " + left + ". " : "") + "تحتاج " + s.required.grade + " على الأقل " + each + " لتبلغ علامة النجاح (" + pass + ").");
      }
      if (s.required.kind === "guaranteed") return step(flagged.length ? "warn" : "todo", "النجاح فيها مضمون بالعلامات الحالية. " + (left ? "أكمل ما بقي (" + left + ") لتحصل على علامتك النهائية." : "أكمل ما بقي لتحصل على علامتك النهائية."));
      if (s.required.kind === "impossible") return step("danger", "بالعلامات المسجَّلة لا تبلغ علامة النجاح (" + pass + ")"
        + (typeof s.required.bestFinal === "number" ? "؛ أقصى علامة نهائية ممكنة " + s.required.bestFinal : "") + ". تحدّث مع مربّي صفك عن امتحان إعادة.");
      if (s.required.kind === "needsDecision") return step("wait", "فيها إعفاء ينتظر قرار مركّز الطبقة.", false);
      return step(flagged.length ? "warn" : "todo", left ? "بقي لك: " + left + "." : "لم تكتمل بعد.");
    }
    default: return step("warn", "حالتها غير محدَّدة الآن. راجع مربّي صفك.", false);
  }
}

/** A certificate reason that is not about one subject (the subjects' own steps say those): a step of its own. */
function reasonStep(r: SbReason, i: number): PlanStep | null {
  const base = (tone: PlanTone, text: string): PlanStep => ({ key: "r" + i + ":" + r.kind, tone, title: "", text, details: [], next: "" });
  switch (r.kind) {
    case "trackNotChosen": case "trackUnknown": case "subjectUnknown": case "unitsUnknown": return { ...base("warn", reasonText(r)), title: "خطتك" };
    case "slotNotChosen": return { ...base("danger", reasonText(r) + " اختر مع مربّي صفك مادة تسدّ هذا المطلب."), title: "مطلب في مسارك" };
    case "unitsShort": case "fiveUnitShort": {
      const short = typeof r.reachable === "number" && typeof r.min === "number" && r.reachable < r.min;
      const tail = short ? " حتى لو نجحت في كل موادك الحالية لن تبلغ الحدّ الأدنى: تحدّث مع مربّي صفك عن إضافة مادة." : " تكتمل حين تنجح في موادك المفتوحة.";
      return { ...base(short ? "danger" : "todo", reasonText(r) + tail), title: r.kind === "unitsShort" ? "عدد الوحدات" : "مواد 5 وحدات" };
    }
    case "schoolItemMissing": return { ...base("todo", "أنجز هذا التقييم المدرسي: " + quote(nameOf(r.item, "تقييم")) + ". هو من شروط الشهادة."), title: "تقييم مدرسي" };
    default: return null;   // slotOpen, slotUnreachable, subjectNeedsDecision, subjectInvalid: the subject's own step says it
  }
}

/** The whole plan: a headline for the status, then what is left — the most urgent first — and what is already done. */
export function bagrutPlan(card: StudentBagrutCard): BagrutPlan {
  const head = Object.prototype.hasOwnProperty.call(HEADLINE, card.certificate.status) ? HEADLINE[card.certificate.status] : UNKNOWN_HEADLINE;
  const all = [
    ...card.certificate.reasons.map(reasonStep).filter((s): s is PlanStep => s !== null),
    ...card.subjects.map(s => subjectStep(card, s))
  ];
  const ordered = all.map((s, i) => ({ s, i })).sort((a, b) => TONE_RANK[a.s.tone] - TONE_RANK[b.s.tone] || a.i - b.i).map(x => x.s);
  return { ...head, steps: ordered.filter(s => s.tone !== "done"), done: ordered.filter(s => s.tone === "done") };
}

/** How many subjects stand where (the server's standings, counted for the overview). */
export function standingCounts(card: StudentBagrutCard): { passed: number; open: number; attention: number; waiting: number } {
  const out = { passed: 0, open: 0, attention: 0, waiting: 0 };
  for (const s of card.subjects) {
    if (s.standing === "passed") out.passed++;
    else if (s.standing === "open") out.open++;
    else if (s.standing === "needsDecision") out.waiting++;
    else out.attention++;
  }
  return out;
}

/** 700 → "70%": how much of a subject's weight already has a grade (the server's figure). */
export const coveredText = (permille: number): string => weightText(Math.max(0, Math.min(1000, permille)));

// ─── BGR50 — the card's quick look, the countdown, the development of the grades and the calendar file (design record §63) ─────────────
// Still no arithmetic of grades: counts of what is on the card, calendar days, and the difference between two recorded exam grades.

/** Every questionnaire of the student's subjects, each once, in the card's order, with the subject it is listed under. */
export function papersOf(card: StudentBagrutCard): { subject: SbSubject; paper: SbQuestionnaire }[] {
  const seen = new Set<string>(), out: { subject: SbSubject; paper: SbQuestionnaire }[] = [];
  const walk = (subject: SbSubject, parts: SbComponent[]) => {
    for (const p of parts) {
      if (p.kind === "subject") walk(subject, p.components);
      else if (!seen.has(p.key)) { seen.add(p.key); out.push({ subject, paper: p }); }
    }
  };
  for (const s of card.subjects) walk(s, s.components);
  return out;
}

/** The exams still ahead on `today` (the card may have been read yesterday), each with the days left. */
export const examsAhead = (card: StudentBagrutCard, today: string): (SbExam & { days: number })[] =>
  card.exams.map(e => ({ ...e, days: daysBetween(today, e.date) })).filter(e => e.days >= 0);

export type Retake = { key: string; labels: SbLabels; codes: string[]; steps: { exam: number; session: string }[]; change: number | null };
/** The questionnaires sat more than once: their exam grades in order, and the change from the first to the last — only when the school's
 *  dates put every sitting in order; otherwise `change` is null and nothing is said about rising or falling. */
export function retakesOf(timeline: readonly SbSitting[]): Retake[] {
  const byKey = new Map<string, Retake & { days: (string | null)[] }>();
  for (const sitting of timeline) for (const g of sitting.grades) {
    const r = byKey.get(g.key) || { key: g.key, labels: g.labels, codes: g.codes, steps: [], change: null, days: [] };
    r.steps.push({ exam: g.exam, session: sitting.session });
    r.days.push(sitting.date);
    byKey.set(g.key, r);
  }
  return [...byKey.values()].filter(r => r.steps.length > 1).map(({ days, ...r }) => ({
    ...r, change: days.every((d, i) => d !== null && (i === 0 || (days[i - 1] as string) < d)) ? r.steps[r.steps.length - 1].exam - r.steps[0].exam : null
  }));
}
export const changeText = (change: number | null): string => (change === null ? "" : change > 0 ? "ارتفعت " + change : change < 0 ? "انخفضت " + -change : "بلا تغيير");

const icsText = (s: string): string => s.replace(/[^\P{Cc}\r\n\t]/gu, "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n|\r/g, "\\n");
/** RFC 5545 §3.1: a line holds at most 75 octets; a longer one continues on the next, after a space. Never cut inside a character. */
function icsFold(line: string): string {
  const size = (s: string) => new TextEncoder().encode(s).length;
  let out = "", used = 0;
  for (const ch of line) {
    const n = size(ch);
    if (used + n > 75) { out += "\r\n "; used = 1; }
    out += ch; used += n;
  }
  return out;
}
const icsDay = (iso: string, plus = 0): string => new Date(Date.parse(iso + "T00:00:00Z") + plus * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
/** The coming exams as an iCalendar file: whole days (the school records no hour), nothing of the student in it — no name, no grade.
 *  An exam's identity is its paper and session, never its date, and each file is newer than the last: an exam the school moved is the same
 *  event, moved. (Whether a calendar app replaces it is the app's own; the page says what to do when it does not.) */
export function calendarFile(exams: readonly SbExam[], nowMs: number): string {
  const stamp = new Date(nowMs).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const used = new Map<string, number>();
  const uidOf = (e: SbExam): string => {
    const base = e.questionnaire + "-" + encodeURIComponent(e.session.replace(/[\ud800-\udfff]/gu, "")), n = (used.get(base) || 0) + 1;
    used.set(base, n);
    return base + "-" + n + "@bagrut";
  };
  // A day that is not in the calendar (30 February) is left out, never moved to another day.
  const events = exams.filter(e => daysBetween(e.date, e.date) === 0 && icsDay(e.date) === e.date.replace(/-/g, "")).flatMap(e => [
    "BEGIN:VEVENT", "UID:" + uidOf(e), "DTSTAMP:" + stamp, "SEQUENCE:" + Math.floor(nowMs / 60_000), "DTSTART;VALUE=DATE:" + icsDay(e.date), "DTEND;VALUE=DATE:" + icsDay(e.date, 1),
    "SUMMARY:" + icsText("امتحان بجروت: " + nameOf(e.labels) + (e.codes.length ? " (" + e.codes.join(" · ") + ")" : "")),
    ...(e.session ? ["DESCRIPTION:" + icsText(e.session)] : []), "TRANSP:TRANSPARENT", "END:VEVENT"
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tadris+//Bagrut//AR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...events, "END:VCALENDAR"].map(icsFold).join("\r\n") + "\r\n";
}

/** «82», or Arabic-Indic digits, as a whole grade 0–100; null otherwise. */
export function gradeOf(text: string): number | null {
  const t = text.trim().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0));
  return /^\d{1,3}$/.test(t) && Number(t) <= 100 ? Number(t) : null;
}

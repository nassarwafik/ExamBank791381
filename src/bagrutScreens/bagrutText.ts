// BGR5 — «بجروتي+»: the wording of the screens. The engine and the routes answer with codes; every word a teacher reads is here, so a
// status is always written (never colour alone) and the same code reads the same on every screen. Subject and questionnaire names are
// the rule set's own data (Hebrew, as the school writes them) and are shown as they are.
import { dateText } from "../student/studentBagrutView";
import type { CertificateReason, CertificateStatus, CompiledRules, GradeStatus, Labels, ManualEstimate, RequiredGrade, RuleProblem, SubjectStanding } from "../bagrut/engine";
import type { ActivationImpact, BagrutChange, ImportRowState, TaskOutcome } from "./bagrutApi";

export const labelOf = (labels: Labels | undefined, fallback = ""): string => (labels && (labels.ar || labels.he)) || fallback;
export const subjectName = (c: CompiledRules, subjectId: string): string => labelOf(c.subject.get(subjectId)?.labels, subjectId);
export const questionnaireName = (c: CompiledRules, key: string): string => labelOf(c.questionnaire.get(key)?.labels, key);
/** BGR10 — the subject's main questionnaire number, as the coordinator typed it ("" when none). */
export const subjectCode = (c: CompiledRules, subjectId: string): string => c.subject.get(subjectId)?.mainCode || "";
/** BGR10 — the questionnaire's own number (its first code, "" when none). */
export const questionnaireCode = (c: CompiledRules, key: string): string => c.questionnaire.get(key)?.codes[0] || "";

export const CERTIFICATE_LABEL: Record<CertificateStatus, string> = {
  eligible: "مستحق", missing: "ينقصه", at_risk: "في خطر", impossible: "غير ممكن بالعلامات الحالية", needs_decision: "يحتاج قرارًا"
};
export const CERTIFICATE_TONE: Record<CertificateStatus, "success" | "neutral" | "warn" | "danger" | "info"> = {
  eligible: "success", missing: "neutral", at_risk: "warn", impossible: "danger", needs_decision: "info"
};
/** The order of «يحتاج متابعة»: the most urgent first. */
export const CERTIFICATE_URGENCY: Record<CertificateStatus, number> = { impossible: 0, at_risk: 1, needs_decision: 2, missing: 3, eligible: 4 };

export const STANDING_LABEL: Record<SubjectStanding, string> = {
  passed: "ناجح", failed: "راسب", open: "لم يكتمل", unreachable: "لا يبلغ النجاح بما بقي", needsDecision: "يحتاج قرارًا", invalid: "سجل غير مقروء"
};

export const GRADE_STATUS_LABEL: Record<GradeStatus, string> = {
  graded: "علامة", not_taken: "لم يُمتحن", blocked: "محجوبة (חסם)", suspected: "اشتباه (חשד)", exempt: "معفى", absent: "غائب", appeal: "استئناف"
};
/** What fast entry accepts in a cell besides a number: the school's own words and their Arabic. */
export const STATUS_WORDS: Readonly<Record<string, GradeStatus>> = Object.freeze({
  "חסם": "blocked", "محجوب": "blocked", "محجوبة": "blocked", "حجب": "blocked",
  "חשד": "suspected", "اشتباه": "suspected",
  "غائب": "absent", "غياب": "absent", "נעדר": "absent",
  "معفى": "exempt", "إعفاء": "exempt", "פטור": "exempt"
});
/** The short text of a status in a table cell. */
export const STATUS_SHORT: Record<GradeStatus, string> = { graded: "", not_taken: "—", blocked: "חסם", suspected: "חשד", exempt: "معفى", absent: "غائب", appeal: "استئناف" };

export const ESTIMATE_LABEL: Record<ManualEstimate, string> = { eligible: "مستحق (זכאי)", chance: "له فرصة (יש סיכוי)", slim: "فرصة ضعيفة (סיכוי קלוש)" };

/** A requirement by its name in the rules: the student's own track first (two tracks may give one id to different requirements). */
export function slotName(c: CompiledRules, slotId: string, trackId: string | null = null): string {
  for (const t of [...c.rules.tracks].sort((a, b) => Number(b.trackId === trackId) - Number(a.trackId === trackId))) for (const s of t.slots) if (s.slotId === slotId) return labelOf(s.labels, slotId);
  return slotId;
}
/** One reason the certificate is not «eligible», in words. */
export function reasonText(c: CompiledRules, reason: CertificateReason, trackId: string | null = null): string {
  const slot = (slotId: string) => slotName(c, slotId, trackId);
  switch (reason.kind) {
    case "trackNotChosen": return "لم يُحدَّد مسار الطالب بعد.";
    case "trackUnknown": return "مسار الطالب غير موجود في قواعد الطبقة.";
    case "subjectUnknown": return "مادة في خطة الطالب غير موجودة في قواعد الطبقة.";
    case "subjectNeedsDecision": return "«" + subjectName(c, reason.subjectId) + "»: فيها إعفاء يحتاج قرار المركّز.";
    case "subjectInvalid": return "«" + subjectName(c, reason.subjectId) + "»: سجلها غير مقروء.";
    case "unitsUnknown": return "«" + subjectName(c, reason.subjectId) + "»: عدد وحداتها غير محدَّد في القواعد.";
    case "slotNotChosen": return "«" + slot(reason.slotId) + "»: لا مادة في خطة الطالب لهذا المطلب.";
    case "slotOpen": return "«" + slot(reason.slotId) + "»: «" + subjectName(c, reason.subjectId) + "» لم تكتمل.";
    case "slotUnreachable": return "«" + slot(reason.slotId) + "»: لا يُبلَغ النجاح بالعلامات المسجَّلة.";
    case "unitsShort": return "الوحدات: " + reason.earned + " من " + reason.min + " (الممكن بلوغه " + reason.reachable + ").";
    case "fiveUnitShort": return "مواد 5 وحدات: " + reason.earned + " من " + reason.min + " (الممكن بلوغه " + reason.reachable + ").";
    case "schoolItemMissing": {
      const item = c.rules.eligibility.schoolItems.find(i => i.itemId === reason.itemId);
      return "تقييم مدرسي لم يُنجَز: «" + labelOf(item?.labels, reason.itemId) + "».";
    }
  }
}

/** The lowest grade still needed, in words («—» when nothing is asked). */
export function requiredText(required: RequiredGrade): string {
  switch (required.kind) {
    case "required": return "يلزمه " + required.grade + " في كل مكوّن متبقٍّ";
    case "guaranteed": return "ناجح مهما كانت العلامات المتبقية";
    case "impossible": return "لا يبلغ النجاح: أقصى نهائي " + required.bestFinal;
    case "needsDecision": return "يحتاج قرارًا";
    case "invalid": return "سجل غير مقروء";
    case "complete": return "—";
  }
}

const CHANGE_KIND: Record<string, string> = {
  "grade.set": "علامة", "grade.delete": "حذف علامة", "grade.restore": "استعادة علامة", "grade.import": "علامة من المصنّف",
  "estimate.set": "التقدير اليدوي", "note.set": "ملاحظة الطاقم", "plan.set": "المسار والمواد",
  "intervention.add": "تدخّل جديد", "intervention.update": "تعديل مهمة", "intervention.close": "إنجاز تدخّل"
};
/** BGR34 — the fixed kinds of an intervention (no free text). */
export const INTERVENTION_LABEL: Record<string, string> = {
  meeting: "لقاء مع الطالب", parents: "تواصل مع الأهل", tutoring: "دروس تقوية", counselor: "إحالة إلى المستشار/ة", plan: "خطة تعلّم"
};
/** BGR52 — how a task ended: a fixed list, as the server's (no free text). */
export const OUTCOME_LABEL: Record<TaskOutcome, string> = { improved: "تحسّن", unchanged: "بلا تغيير", more: "يحتاج متابعة أخرى", notDone: "لم يتمّ" };
/** A task's change is not put back from the log (the server refuses it): the task itself is changed again. */
export const revertible = (kind: string): boolean => !kind.startsWith("intervention.");
export const changeKindText = (kind: string): string => CHANGE_KIND[kind] || "تغيير";
export function changeSourceText(source: string): string {
  if (source === "manual") return "إدخال يدوي";
  if (source.startsWith("import:")) return "استيراد من Excel";
  if (source.startsWith("revert:")) return "تراجع";
  return "غير معروف";
}

type AttemptLike = { status?: unknown; exam?: unknown; magen?: unknown; deleted?: unknown };
const isAttempt = (v: unknown): v is AttemptLike => Boolean(v) && typeof v === "object" && !Array.isArray(v) && "status" in (v as object);
/** A grade attempt in a few words: «82», «82 (مجين 90)», «חסם», «محذوفة». Null → «لا شيء». */
export function attemptText(value: unknown): string {
  if (value === null || value === undefined) return "لا شيء";
  if (!isAttempt(value)) return "—";
  if (value.deleted === true) return "محذوفة";
  const status = String(value.status) as GradeStatus;
  if (status !== "graded") return GRADE_STATUS_LABEL[status] || "—";
  const exam = typeof value.exam === "number" ? String(value.exam) : "—";
  return typeof value.magen === "number" ? exam + " (مجين " + value.magen + ")" : exam;
}
/** One side (before / after) of a change, in words. Staff notes and plans are not spelled out in the feed. `staffName` — BGR52: names a task's responsible. */
export function changeValueText(change: Pick<BagrutChange, "kind">, value: unknown, staffName?: (accountId: string) => string): string {
  if (change.kind.startsWith("grade.")) return attemptText(value);
  if (change.kind === "estimate.set") return value === null || value === undefined ? "بلا تقدير" : ESTIMATE_LABEL[value as ManualEstimate] || "—";
  if (change.kind === "note.set") return typeof value === "string" && value ? "«" + value + "»" : "بلا ملاحظة";
  if (change.kind.startsWith("intervention.")) {
    const iv = value as { type?: unknown; date?: unknown; followUp?: unknown; priority?: unknown; status?: unknown; assignee?: unknown; createdBy?: unknown; outcome?: unknown } | null;
    if (!iv || typeof iv !== "object") return "لا شيء";
    return (INTERVENTION_LABEL[String(iv.type)] || "—") + " " + dateText(String(iv.date || "")) + (iv.followUp ? "، موعدها " + dateText(String(iv.followUp)) : "") + (iv.priority === "high" ? "، أولوية عالية" : "") + (staffName ? "، المسؤول: " + staffName(String(iv.assignee || iv.createdBy || "")) : "") + (iv.status === "done" ? " (أُنجز" + (OUTCOME_LABEL[iv.outcome as TaskOutcome] ? ": " + OUTCOME_LABEL[iv.outcome as TaskOutcome] : "") + ")" : "");
  }
  if (change.kind === "plan.set") {
    const plan = value as { subjects?: unknown } | null;
    return plan && Array.isArray(plan.subjects) ? plan.subjects.length + " مادة" : "—";
  }
  return "—";
}

export const IMPORT_STATE_LABEL: Record<ImportRowState, string> = {
  ready: "جاهز للاستيراد", otherClass: "طالب في صف تربوي آخر من الطبقة", noStudentInLayer: "لا طالب بهذا الرقم في الطبقة",
  identityInvalid: "رقم هوية غير صالح", duplicateIdentity: "الرقم نفسه مرتين في الملف", sheetNotMapped: "ورقته بلا صف محدَّد"
};
const FINDING: Record<string, string> = {
  crossSubjectReference: "صيغة تقرأ عمود مادة أخرى", brokenReference: "صيغة بمرجع مكسور", formulaWeightsDiffer: "أوزان الصيغة تخالف قواعد الطبقة",
  blankTreatedAsZero: "خانة فارغة حُسبت صفرًا", textStatus: "نص حالة في خانة علامة", titleNamesOtherClass: "عنوان الورقة يسمّي صفًّا آخر",
  unknownColumn: "عمود غير معروف (لا يُستورد)", weightsRowDiffers: "صف الأوزان يخالف قواعد الطبقة", duplicateIdentity: "الطالب نفسه في أكثر من سطر",
  sheetWithoutHeader: "ورقة بلا صف عناوين (لا تُستورد)", ambiguousColumn: "عمود يطابق أكثر من استمارة (لا يُستورد)", duplicateColumn: "عمود مكرَّر للاستمارة نفسها",
  finalColumnUnknown: "عمود «نهائي» لا تُعرف مادته", unrecognisedFormula: "صيغة «نهائي» بشكل غير معروف", formulaWithoutValue: "صيغة بلا قيمة محفوظة",
  unknownTextInGradeCell: "نص غير معروف في خانة علامة (لا يُستورد)", gradeNotAnInteger: "علامة بكسر (لا تُستورد)", gradeOutOfRange: "علامة خارج 0–100 (لا تُستورد)",
  errorInGradeCell: "خطأ في خانة علامة (لا تُستورد)", classColumnDiffers: "عمود الصف يخالف صف الورقة", estimateUnknown: "تقدير يدوي بنص غير معروف"
};
export const findingText = (kind: string): string => FINDING[kind] || "ملاحظة على المصنّف (" + kind + ")";

const PROBLEM: Record<string, string> = {
  UNITS_NOT_SET: "عدد الوحدات غير محدَّد", WEIGHTS_SUM: "مجموع الأوزان ليس 100%", WEIGHT: "وزن غير صالح", UNITS: "عدد وحدات غير صالح", LABEL: "الاسم مطلوب",
  LABELS: "التسمية مطلوبة", ID: "معرّف غير صالح", DUPLICATE: "مكرَّر", PASS_MARK: "علامة النجاح غير صالحة", MAGEN_RATIO: "نسبة المجين غير صالحة",
  SLOT_SUBJECTS: "المطلب يحتاج مادة واحدة على الأقل", MIN_UNITS: "الحد الأدنى للوحدات غير صالح", MIN_FIVE_UNIT: "عدد مواد 5 وحدات غير صالح",
  AT_RISK_GRADE: "عتبة «في خطر» غير صالحة", NO_COMPONENTS: "المادة بلا مكوّنات", UNKNOWN_QUESTIONNAIRE: "استمارة غير معروفة", UNKNOWN_SUBJECT: "مادة غير معروفة",
  MAIN_CODE: "رقم النموذج الرئيسي غير صالح (3 إلى 8 أرقام)", LISTED: "قائمة النماذج غير صالحة", LISTED_AND_COUNTED: "نموذج بلا نسبة ومعدود في الوقت نفسه", CODES: "رقم النموذج غير صالح (3 إلى 8 أرقام)"
};
/** A rule-set problem with where it is, in words (the path's subject is named when it has one). */
export function problemText(problem: RuleProblem, rules: { subjects?: readonly { labels: Labels; subjectId: string }[] } | null): string {
  const m = /^subjects\[(\d+)\]/.exec(problem.path);
  const subject = m && rules && rules.subjects ? rules.subjects[Number(m[1])] : null;
  return (subject ? "«" + labelOf(subject.labels, subject.subjectId) + "»: " : "") + (PROBLEM[problem.code] || "خلل في القواعد (" + problem.code + ")");
}

/** A moment as the teacher reads it: the day and the minute, in the browser's time zone. */
export function whenText(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

/** BGR24 — the activation's effect on the layer, in words, for the confirmation (counts only; nothing here decides anything). */
export function impactText(i: ActivationImpact): string {
  const status = (s: CertificateStatus | null) => (s ? "«" + CERTIFICATE_LABEL[s] + "»" : "بلا حالة");
  const parts = [i.changedTotal
    ? "تتغيّر حالة " + i.changedTotal + " من " + i.students + " طالب: " + i.transitions.map(t => status(t.from) + " ← " + status(t.to) + " (" + t.count + ")").join("، ") + "."
    : "لا تتغيّر حالة أي طالب من " + i.students + "."];
  if (i.orphanGrades.length) parts.push("علامات في استمارات ليست في المجموعة تبقى مسجَّلة ولا تُحسب: " + i.orphanGrades.map(o => o.questionnaire + " (" + o.students + ")").join("، ") + ".");
  if (i.unknownPlans.subjects.length) parts.push("مواضيع في خطط الطلاب ليست في المجموعة: " + i.unknownPlans.subjects.map(s => s.subjectId + " (" + s.students + ")").join("، ") + ".");
  if (i.unknownPlans.tracks.length) parts.push("مسارات في خطط الطلاب ليست في المجموعة: " + i.unknownPlans.tracks.map(t => t.trackId + " (" + t.students + ")").join("، ") + ".");
  if (i.exams.length) parts.push("مواعيد امتحانات لاستمارات ليست في المجموعة: " + i.exams.map(e => e.questionnaire + " " + dateText(e.date)).join("، ") + ".");
  return parts.join(" ");
}

/** BGR47/BGR53 — one line of «ما يعيق الاستحقاق»: the same words on the coordinator's dashboard, the principal's page and his sheet. */
export function holdText(h: { kind: string; labels: Partial<Labels> | null }): string {
  const name = "«" + ((h.labels && (h.labels.ar || h.labels.he)) || "—") + "»";
  switch (h.kind) {
    case "trackNotChosen": return "لم يُحدَّد المسار";
    case "trackUnknown": return "المسار غير موجود في قواعد الطبقة";
    case "subjectUnknown": return "مادة في الخطة غير موجودة في قواعد الطبقة";
    case "subjectNeedsDecision": return name + ": إعفاء يحتاج قرار المركّز";
    case "subjectInvalid": return name + ": سجل غير مقروء";
    case "unitsUnknown": return name + ": عدد وحداتها غير محدَّد في القواعد";
    case "slotNotChosen": return name + ": لا مادة في الخطة لهذا المطلب";
    case "slotOpen": return name + ": لم تكتمل";
    case "slotUnreachable": return name + ": لا يُبلَغ النجاح بالعلامات المسجَّلة";
    case "planUnits": return "الوحدات الممكن بلوغها أقل من المطلوب";
    case "openUnits": return "وحدات من مواد لم تكتمل";
    case "planFives": return "مواد 5 وحدات الممكن بلوغها أقل من المطلوب";
    case "openFives": return "مادة 5 وحدات لم تكتمل";
    case "schoolItemMissing": return "تقييم مدرسي لم يُنجَز: " + name;
    default: return "أمر آخر يحتاج مراجعة";
  }
}

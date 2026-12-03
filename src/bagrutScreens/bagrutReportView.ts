// BGR7 — «بجروتي+»: the words and the tables of a report (docs/enterprise-bagrut-bgr-plan.md §8, §21). PURE: every number is the
// server's (the engine's answer, a student's row built from that student's own card); nothing here computes a grade, a final or a
// required grade — it chooses the words, orders the rows and lays out the print and the Excel file. A state that is not a grade is
// written in words, never as a number; an empty cell is never a zero. The print, the Excel file and the screen read the SAME report.
import type { CertificateStatus, ManualEstimate } from "../bagrut/engine";
import type { PrintReport, PrintSection } from "../reports/printReport";
import type { ExportCell, ReportExport } from "../reports/reportExport";
import { dateText, gradeText, nameOf, type SbReason, type SbRequired } from "../student/studentBagrutView";
import type { BagrutReport, ReportGrade, ReportStudent } from "./bagrutApi";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, CERTIFICATE_URGENCY, ESTIMATE_LABEL, STANDING_LABEL } from "./bagrutText";

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
export const REPORT_STATUSES: CertificateStatus[] = ["eligible", "missing", "at_risk", "impossible", "needs_decision"];
const REPORT_STANDINGS = ["passed", "failed", "open", "unreachable", "needsDecision", "invalid"] as const;
const UNKNOWN = "غير محدَّدة";

export const statusLabel = (status: string): string => (has(CERTIFICATE_LABEL, status) ? CERTIFICATE_LABEL[status as CertificateStatus] : UNKNOWN);
export const statusTone = (status: string) => (has(CERTIFICATE_TONE, status) ? CERTIFICATE_TONE[status as CertificateStatus] : "neutral");
export const standingLabel = (standing: string): string => (has(STANDING_LABEL, standing) ? STANDING_LABEL[standing as keyof typeof STANDING_LABEL] : "—");
export const estimateLabel = (estimate: ManualEstimate | null): string => (estimate && has(ESTIMATE_LABEL, estimate) ? ESTIMATE_LABEL[estimate] : "");

/** One reason the certificate is not «eligible», said to the staff (the row carries the rule set's names, as the card does). */
export function reportReasonText(reason: SbReason): string {
  const subject = "«" + nameOf(reason.subject, "مادة") + "»", slot = "«" + nameOf(reason.slot, "مطلب") + "»";
  switch (reason.kind) {
    case "trackNotChosen": return "لم يُحدَّد مسار الطالب بعد.";
    case "trackUnknown": return "مسار الطالب غير موجود في قواعد الطبقة.";
    case "subjectUnknown": return "مادة في خطة الطالب غير موجودة في قواعد الطبقة.";
    case "subjectNeedsDecision": return subject + ": فيها إعفاء يحتاج قرار المركّز.";
    case "subjectInvalid": return subject + ": سجلها غير مقروء.";
    case "unitsUnknown": return subject + ": عدد وحداتها غير محدَّد في القواعد.";
    case "slotNotChosen": return slot + ": لا مادة في خطة الطالب لهذا المطلب.";
    case "slotOpen": return (slot === subject ? subject : slot + ": " + subject) + " لم تكتمل.";
    case "slotUnreachable": return slot + ": لا يُبلَغ النجاح بالعلامات المسجَّلة.";
    case "unitsShort": return "الوحدات: " + reason.earned + " من " + reason.min + " (الممكن بلوغه " + reason.reachable + ").";
    case "fiveUnitShort": return "مواد 5 وحدات: " + reason.earned + " من " + reason.min + " (الممكن بلوغه " + reason.reachable + ").";
    case "schoolItemMissing": return "تقييم مدرسي لم يُنجَز: «" + nameOf(reason.item, "تقييم") + "».";
    default: return "أمر في السجل يحتاج مراجعة.";
  }
}

/** What a subject still asks, in a few words («—» when nothing is asked). */
export function askText(required: SbRequired): string {
  switch (required.kind) {
    case "required": return "يلزمه " + required.grade + " في كل مكوّن متبقٍّ";
    case "guaranteed": return "ناجح مهما كانت العلامات المتبقية";
    case "impossible": return "لا يبلغ النجاح: أقصى نهائي " + required.bestFinal;
    case "needsDecision": return "يحتاج قرارًا";
    case "invalid": return "سجل غير مقروء";
    default: return "—";
  }
}

const MISSING: Record<string, string> = { not_taken: "لم يُمتحن", absent: "غائب", blocked: "محجوبة (חסם)", suspected: "اشتباه (חשד)", source_incomplete: "لم يكتمل" };
/** The cell of a questionnaire in the grades sheet: the grade that counts (a number), or why there is none (words). No entry: empty. */
export function gradeCell(grade: ReportGrade | undefined): ExportCell {
  if (!grade) return "";
  if (grade.state === "counted" && typeof grade.gradeMilli === "number") return Number(gradeText(grade.gradeMilli));
  if (grade.state === "needsDecision") return "معفى — يحتاج قرارًا";
  if (grade.state === "invalid") return "سجل غير مقروء";
  return (grade.missingReason && MISSING[grade.missingReason]) || "لم يُمتحن";
}
/** A subject's cell: its final (a number) when it has one, otherwise its standing in words. */
export function subjectCell(subject: ReportStudent["subjects"][number] | undefined): ExportCell {
  if (!subject) return "";
  return typeof subject.final === "number" && (subject.standing === "passed" || subject.standing === "failed") ? subject.final : standingLabel(subject.standing);
}

export const classNameOf = (report: BagrutReport, classId: string): string => report.classes.find(c => c.classId === classId)?.name || classId;
const urgency = (status: string) => (has(CERTIFICATE_URGENCY, status) ? CERTIFICATE_URGENCY[status as CertificateStatus] : CERTIFICATE_URGENCY.needs_decision);

/**
 * «يحتاج متابعة»: every student who is not «مستحق», the most urgent first (غير ممكن، في خطر، يحتاج قرارًا، ينقصه), then by class in the
 * report's order and by name as the server ordered them. A status this screen does not know is never hidden: it reads «غير محدَّدة».
 */
export function followUpRows(report: BagrutReport): ReportStudent[] {
  const classOrder = new Map(report.classes.map((c, i) => [c.classId, i]));
  const position = new Map(report.students.map((s, i) => [s.studentId + "|" + s.classId, i]));
  return report.students.filter(s => s.status !== "eligible").sort((a, b) =>
    urgency(a.status) - urgency(b.status) || (classOrder.get(a.classId) ?? 0) - (classOrder.get(b.classId) ?? 0) || (position.get(a.studentId + "|" + a.classId) ?? 0) - (position.get(b.studentId + "|" + b.classId) ?? 0));
}

/** The highest grade any open subject of the student asks (for «أعلى علامة مطلوبة»), or null. Read, never computed. */
export function highestAsked(student: ReportStudent): number | null {
  const asked = student.subjects.map(s => s.required).filter(r => r.kind === "required" && typeof r.grade === "number").map(r => r.grade as number);
  return asked.length ? Math.max(...asked) : null;
}

const countsHeader = (report: BagrutReport) => {
  const other = report.totals.byStatus.other > 0;
  return { other, columns: ["الصف", "الطلاب", ...REPORT_STATUSES.map(statusLabel), ...(other ? [UNKNOWN] : [])] };
};
function summarySection(report: BagrutReport) {
  const { other, columns } = countsHeader(report);
  const line = (name: string, students: number, by: Record<string, number>): ExportCell[] => [name, students, ...REPORT_STATUSES.map(s => by[s] ?? 0), ...(other ? [by.other ?? 0] : [])];
  return { title: "الطلاب بحسب حالة الشهادة", columns, rows: [...report.classes.map(c => line(c.name, c.students, c.byStatus)), ...(report.classes.length > 1 ? [line("المجموع", report.totals.students, report.totals.byStatus)] : [])] };
}
function followUpSection(report: BagrutReport, identity: boolean) {
  return {
    title: "يحتاج متابعة",
    columns: ["الطالب", "الصف", ...(identity ? ["رقم الهوية"] : []), "حالة الشهادة", "أعلى علامة مطلوبة", "التقدير اليدوي", "الأسباب"],
    rows: followUpRows(report).map(s => {
      const asked = highestAsked(s);
      return [s.displayName, classNameOf(report, s.classId), ...(identity ? [s.identityNumber || ""] : []), statusLabel(s.status), asked === null ? "" : asked,
        estimateLabel(s.estimate) + (s.estimateDisagrees ? " — يخالف المحسوب" : ""), s.reasons.map(reportReasonText).join(" · ")] as ExportCell[];
    })
  };
}
function examsSection(report: BagrutReport, identity: boolean) {
  const byId = new Map(report.students.map(s => [s.studentId, s]));
  const subjectName = (id: string) => nameOf(report.subjects.find(x => x.subjectId === id)?.labels, id);
  return {
    title: "الامتحانات القادمة",
    columns: ["التاريخ", "الموعد", "الاستمارة", "الرمز", "الطالب", "الصف", ...(identity ? ["رقم الهوية"] : []), "المطلوب"],
    rows: report.exams.flatMap(e => e.students.map(x => {
      const s = byId.get(x.studentId);
      return [dateText(e.date), e.session, nameOf(e.labels, e.questionnaire), e.codes.join("، "), s ? s.displayName : x.studentId, s ? classNameOf(report, s.classId) : "",
        ...(identity ? [s?.identityNumber || ""] : []), x.subjects.map(y => subjectName(y.subjectId) + ": " + askText(y.required)).join(" · ")] as ExportCell[];
    }))
  };
}
function subjectsSection(report: BagrutReport) {
  return {
    title: "المواد",
    columns: ["المادة", "الوحدات", "الطلاب", ...REPORT_STANDINGS.map(standingLabel)],
    rows: report.subjects.map(s => [nameOf(s.labels, s.subjectId), s.units ?? "", s.taking, ...REPORT_STANDINGS.map(k => s.byStanding[k] ?? 0)] as ExportCell[])
  };
}

export type ReportContext = { cohortLabel: string; scopeLabel: string; ruleSetId: string | null };
const metaOf = (report: BagrutReport, ctx: ReportContext): [string, string][] => [["الطبقة", ctx.cohortLabel], ["النطاق", ctx.scopeLabel], ["علامة النجاح", String(report.passMark)], ["تاريخ الحالة", dateText(report.today)]];

/** The Excel file: the summary, every student with each subject, the grades that count, the follow-up list, the exams and the subjects. */
export function reportExport(report: BagrutReport, ctx: ReportContext, identity = false): ReportExport {
  const id = identity && report.students.some(s => typeof s.identityNumber === "string");
  const students = {
    title: "الطلاب",
    columns: ["الطالب", "الصف", ...(id ? ["رقم الهوية"] : []), "حالة الشهادة", "الوحدات", "مواد 5 وحدات", "التقدير اليدوي", "الأسباب", ...report.subjects.map(s => nameOf(s.labels, s.subjectId))],
    rows: report.students.map(s => [s.displayName, classNameOf(report, s.classId), ...(id ? [s.identityNumber || ""] : []), statusLabel(s.status),
      s.units.earned + " من " + s.units.min, s.fiveUnitSubjects.earned + " من " + s.fiveUnitSubjects.min, estimateLabel(s.estimate) + (s.estimateDisagrees ? " — يخالف المحسوب" : ""),
      s.reasons.map(reportReasonText).join(" · "), ...report.subjects.map(x => subjectCell(s.subjects.find(y => y.subjectId === x.subjectId)))] as ExportCell[])
  };
  const grades = {
    title: "العلامات المحتسبة",
    columns: ["الطالب", "الصف", ...(id ? ["رقم الهوية"] : []), ...report.questionnaires.map(q => nameOf(q.labels, q.key) + (q.codes.length ? " (" + q.codes.join("، ") + ")" : ""))],
    rows: report.students.map(s => [s.displayName, classNameOf(report, s.classId), ...(id ? [s.identityNumber || ""] : []), ...report.questionnaires.map(q => gradeCell(s.grades[q.key]))] as ExportCell[])
  };
  return {
    kind: "تقرير-البجروت", title: "تقرير البجروت — " + ctx.scopeLabel, subject: ctx.scopeLabel, meta: metaOf(report, ctx),
    sections: [summarySection(report), students, grades, followUpSection(report, id), examsSection(report, id), subjectsSection(report)]
  };
}

/** The printed report of a class or a layer: the summary, «يحتاج متابعة», the exams ahead and the subjects (no identity number). */
export function reportPrint(report: BagrutReport, ctx: ReportContext, generatedAt: string): PrintReport {
  const sections: PrintSection[] = [summarySection(report), followUpSection(report, false), examsSection(report, false), subjectsSection(report)];
  return { title: "تقرير البجروت — " + ctx.scopeLabel, meta: metaOf(report, ctx), columns: [], rows: [], generatedAt, sections };
}

/**
 * The students' own cards, printed for the homeroom teacher to hand out: for each student exactly what the student's own screen
 * shows (the report's `card`, the very projection /api/student-bagrut answers) — the subjects, what is still missing and the exams
 * ahead. Never the estimate, the staff note or an identity number.
 */
export function cardsPrint(report: BagrutReport, ctx: ReportContext, generatedAt: string): PrintReport {
  const sections: PrintSection[] = [];
  for (const s of report.students) {
    const card = s.card;
    if (!card) continue;
    const head = s.displayName + " — " + classNameOf(report, s.classId) + " — " + statusLabel(card.certificate.status)
      + " — الوحدات " + card.certificate.units.earned + " من " + card.certificate.units.min;
    sections.push({ title: head, columns: ["المادة", "الوحدات", "الوضع", "العلامة النهائية", "المطلوب"],
      rows: card.subjects.map(x => [nameOf(x.labels, x.subjectId), x.units ?? "", standingLabel(x.standing), typeof x.final === "number" ? x.final : "", askText(x.required)]) });
    if (card.certificate.reasons.length) sections.push({ title: s.displayName + ": ما زال ينقص", columns: ["البند"], rows: card.certificate.reasons.map(r => [reportReasonText(r)]) });
    if (card.exams.length) sections.push({ title: s.displayName + ": الامتحانات القادمة", columns: ["التاريخ", "الموعد", "الاستمارة", "المطلوب"],
      rows: card.exams.map(e => [dateText(e.date), e.session, nameOf(e.labels, e.questionnaire), e.subjects.map(y => nameOf(y.labels, y.subjectId) + ": " + askText(y.required)).join(" · ")]) });
  }
  return { title: "بطاقات البجروت — " + ctx.scopeLabel, meta: metaOf(report, ctx), columns: [], rows: [], generatedAt, sections };
}

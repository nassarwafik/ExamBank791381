// BGR7 — «بجروتي+»: the words and the tables of a report (docs/enterprise-bagrut-bgr-plan.md §8, §21). PURE: every number is the
// server's (the engine's answer, a student's row built from that student's own card); nothing here computes a grade, a final or a
// required grade — it chooses the words, orders the rows and lays out the print and the Excel file. A state that is not a grade is
// written in words, never as a number; an empty cell is never a zero. The print, the Excel file and the screen read the SAME report.
import type { CertificateStatus, ManualEstimate } from "../bagrut/engine";
import type { PrintReport, PrintSection } from "../reports/printReport";
import type { ExportCell, ReportExport } from "../reports/reportExport";
import { dateText, gradeText, nameOf, type SbReason, type SbRequired } from "../student/studentBagrutView";
import type { BagrutReport, BagrutSummary, BagrutSummaryAnswer, ReportGrade, ReportStudent } from "./bagrutApi";
import { shareText } from "./bagrutDashboardView";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, CERTIFICATE_URGENCY, ESTIMATE_LABEL, STANDING_LABEL, holdText } from "./bagrutText";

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

// ── BGR53 / BGR55 (design record §67) ────────────────────────────────────────────────────────────────────────────────────────────

const eligibleOf = (by: Record<string, number> | null): number | null => (by ? by.eligible ?? 0 : null);
/** The classes whose counts are shown, the highest share of «مستحق» first (as many: the school's order). An empty class has no share. */
export function classShares(s: BagrutSummary): { classId: string; name: string; students: number; eligible: number }[] {
  return s.classes.flatMap(c => { const eligible = eligibleOf(c.byStatus); return eligible === null || !c.students ? [] : [{ classId: c.classId, name: c.name, students: c.students, eligible }]; })
    .sort((a, b) => b.eligible / b.students - a.eligible / a.students);
}
const points = (n: number) => (n === 1 ? "نقطة مئوية" : n === 2 ? "نقطتين مئويتين" : n <= 10 ? n + " نقاط مئوية" : n + " نقطة مئوية");
/** The share of «مستحق» now beside that of the kept snapshot, in words; "" without one. The two groups may differ, so both sizes are said. */
export function sinceText(s: BagrutSummary, previous: BagrutSummaryAnswer["previous"]): string {
  const now = eligibleOf(s.totals.byStatus), then = previous ? eligibleOf(previous.totals.byStatus) : null;
  if (!previous || now === null || then === null || !s.totals.students || !previous.totals.students) return "";
  const change = now * previous.totals.students - then * s.totals.students;   // exact: 0% and «أقل من 1%» are not «no change»
  const diff = Math.round((now / s.totals.students) * 100) - Math.round((then / previous.totals.students) * 100);
  return "في " + dateText(previous.day) + " كان المستحقون " + then + " من " + previous.totals.students + " (" + shareText(then, previous.totals.students) + "): "
    + (change === 0 ? "لم تتغيّر النسبة." : (change > 0 ? "ارتفعت النسبة " : "انخفضت النسبة ") + (diff === 0 ? "أقل من نقطة مئوية" : points(Math.abs(diff))) + ".");
}
export const fewText = (n: number | null, min: number): string | number => (n === null ? "أقل من " + min : n);

const summaryNote = (min: number) => "أعداد فقط، بلا أسماء ولا علامات. «—»: مجموعة فيها أقل من " + min + " طلاب، أو أُخفيت معها كي لا تُستنتج من المجموع. لا يدخل في الامتحانات طلاب مادة يأخذها أقل من " + min + ".";
/** Reasons that are not named: too few students, or a requirement that would tell of a subject taken by a few. */
export const otherHolds = (s: BagrutSummary): string => (s.holds.length > 0 ? "وهناك أسباب أخرى" : "هناك أسباب") + " لا تُعرض، لأنها قد تدل على مجموعة فيها أقل من " + (s.minGroup ?? 5) + " طلاب.";
/** The principal's sheet: the page he reads, on paper. Counts only, from the server's suppressed answer. */
export function summaryPrint(answer: BagrutSummaryAnswer, s: BagrutSummary, generatedAt: string): PrintReport {
  const min = s.minGroup ?? 5, n = s.totals.students, other = (s.totals.byStatus?.other ?? 0) > 0;
  const cell = (by: Record<string, number> | null, k: string, total: number): ExportCell => (by ? (by[k] ?? 0) + (by[k] ? " (" + shareText(by[k], total) + ")" : "") : "—");
  const statuses: string[] = [...REPORT_STATUSES, ...(other ? ["other"] : [])], since = sinceText(s, answer.previous);
  const line = (name: string, students: number, by: Record<string, number> | null): ExportCell[] => [name, students, ...statuses.map(k => cell(by, k, students))];
  const sections: PrintSection[] = [
    { title: "الطلاب بحسب حالة الشهادة", columns: ["الصف", "الطلاب", ...statuses.map(statusLabel)], rows: [...s.classes.map(c => line(c.name, c.students, c.byStatus)), ...(s.classes.length > 1 ? [line("المجموع", n, s.totals.byStatus)] : [])] },
    { title: "ما يؤخّر الاستحقاق (قد يؤخّر الطالب أكثر من سبب، فلا تُجمع الأعداد)", columns: ["السبب", "النوع", "الطلاب", "من الطبقة"],
      rows: [...s.holds.map(h => [holdText(h), h.waiting ? "بانتظار الامتحانات" : "يحتاج قرارًا أو عملًا", h.students, shareText(h.students, n)]), ...(s.moreHolds ? [[otherHolds(s), "", "", ""]] : [])] },
    { title: "الامتحانات القادمة", columns: ["التاريخ", "الموعد", "الاستمارة", "الرمز", "طلاب بلا علامة محتسبة"], rows: s.exams.map(e => [dateText(e.date), e.session, nameOf(e.labels, e.questionnaire), e.codes.join("، "), fewText(e.students, min)]) },
    { title: "المواد", columns: ["المادة", "الوحدات", "الطلاب", ...REPORT_STANDINGS.map(standingLabel)], rows: s.subjects.map(x => [nameOf(x.labels, x.subjectId), x.units ?? "", x.taking, ...REPORT_STANDINGS.map(k => (x.byStanding ? x.byStanding[k] ?? 0 : "—"))]) }
  ];
  return { title: "بجروتي+: ورقة المدير — " + answer.cohort.label, subtitle: summaryNote(min),
    meta: [["الطبقة", answer.cohort.label], ["تاريخ الحالة", dateText(s.today)], ["علامة النجاح", String(s.passMark)], ...(since ? [["مقارنة", since] as [string, string]] : [])],
    columns: [], rows: [], generatedAt, sections: sections.filter(x => x.rows.length > 0) };
}

/** Room to write on paper (a cell of ordinary spaces would shrink to nothing). */
const WRITE = "\u00a0".repeat(48);
/**
 * The class meeting: every student of ONE class, the most urgent first and the eligible last, with what each still lacks, the next exam
 * and room to write what was decided. The staff's sheet: the manual estimate is on it, never an identity number.
 */
export function meetingPrint(report: BagrutReport, ctx: ReportContext, classId: string, generatedAt: string): PrintReport {
  const mine = report.students.filter(s => s.classId === classId), className = classNameOf(report, classId);
  const next = (id: string) => { const e = report.exams.find(x => x.students.some(y => y.studentId === id)); return e ? dateText(e.date) + ": " + nameOf(e.labels, e.questionnaire) : ""; };
  const rows = [...followUpRows(report).filter(s => s.classId === classId), ...mine.filter(s => s.status === "eligible")].map((s, i) => {
    const asked = highestAsked(s);
    return [i + 1, s.displayName, statusLabel(s.status), estimateLabel(s.estimate) + (s.estimateDisagrees ? " — يخالف المحسوب" : ""), s.reasons.length ? s.reasons.map(reportReasonText).join(" · ") : s.status === "eligible" ? "لا ينقصه شيء" : "غير محدَّد", asked === null ? "" : asked, next(s.studentId), WRITE] as ExportCell[];
  });
  return { title: "جلسة الصف — " + className, subtitle: "ورقة للطاقم: فيها أسماء الطلاب ووضعهم، فلا تُوزَّع.", meta: [["الطبقة", ctx.cohortLabel], ["الصف", className], ["الطلاب", String(mine.length)], ["مستحقون", String(mine.filter(s => s.status === "eligible").length)], ["تاريخ الحالة", dateText(report.today)]],
    columns: ["#", "الطالب", "حالة الشهادة", "التقدير اليدوي", "ما ينقصه", "أعلى علامة مطلوبة", "أقرب امتحان", "القرار ومن يتابعه"], rows, generatedAt };
}

const STANDING_FIRST = ["unreachable", "failed", "needsDecision", "invalid", "open", "passed"];
/** One subject across the layer: who passed, who has not, what each is still asked and the next exam in it. */
export function subjectPrint(report: BagrutReport, ctx: ReportContext, subjectId: string, generatedAt: string): PrintReport {
  const subject = report.subjects.find(x => x.subjectId === subjectId), name = nameOf(subject?.labels, subjectId);
  const order = (standing: string) => { const i = STANDING_FIRST.indexOf(standing); return i < 0 ? 0 : i; };   // a standing this screen does not know comes first
  const taking = report.students.flatMap(s => { const own = s.subjects.find(x => x.subjectId === subjectId); return own ? [{ s, own }] : []; }).sort((a, b) => order(a.own.standing) - order(b.own.standing));
  const next = (id: string) => { const e = report.exams.find(x => x.students.some(y => y.studentId === id && y.subjects.some(z => z.subjectId === subjectId))); return e ? dateText(e.date) + ": " + nameOf(e.labels, e.questionnaire) : ""; };
  const classes = report.classes.map(c => ({ c, own: taking.filter(x => x.s.classId === c.classId) })).filter(x => x.own.length > 0);
  const other = taking.some(x => !(REPORT_STANDINGS as readonly string[]).includes(x.own.standing));   // a standing this screen does not know still counts
  const passed = taking.filter(x => x.own.standing === "passed").length;
  return { title: "تقرير مادة — " + name, subtitle: "ورقة للطاقم: فيها أسماء الطلاب وعلاماتهم، فلا تُوزَّع.",
    meta: [["الطبقة", ctx.cohortLabel], ["الوحدات", subject?.units == null ? "—" : String(subject.units)], ["نجحوا", passed + " من " + taking.length + (taking.length ? " (" + shareText(passed, taking.length) + ")" : "")], ["تاريخ الحالة", dateText(report.today)]],
    columns: [], rows: [], generatedAt, sections: [
      { title: "بحسب الصف", columns: ["الصف", "الطلاب", ...REPORT_STANDINGS.map(standingLabel), ...(other ? ["غير محدَّد"] : [])], rows: classes.map(({ c, own }) => [c.name, own.length, ...REPORT_STANDINGS.map(k => own.filter(x => x.own.standing === k).length), ...(other ? [own.filter(x => !(REPORT_STANDINGS as readonly string[]).includes(x.own.standing)).length] : [])]) },
      { title: "الطلاب", columns: ["الطالب", "الصف", "الوضع", "العلامة النهائية", "المطلوب", "أقرب امتحان"], rows: taking.map(({ s, own }) => [s.displayName, classNameOf(report, s.classId), standingLabel(own.standing), typeof own.final === "number" ? own.final : "", askText(own.required), next(s.studentId)]) }
    ] };
}

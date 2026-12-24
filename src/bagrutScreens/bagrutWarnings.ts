// BGR49 — «بجروتي+»: the early warning (design record §62; the owner's choices of 2026-12-24). Pure. Every warning is one RULE read from
// what is RECORDED, and says in words what it read. What is not recorded is never a warning: a student without a grade, an exam that is
// still ahead or whose result was not typed yet are listed apart, as missing data. Nothing here is stored, nothing changes a status or a
// grade, and none of it reaches the student. The arithmetic is the engine's (readQuestionnaire, requiredGrade through the server's answer).
import { readQuestionnaire, type CompiledRules, type StudentGrades } from "../bagrut/engine";
import type { BagrutHomeroom, BagrutIntervention, BagrutSession, BagrutStudent } from "./bagrutApi";
import { interventionsOf } from "./bagrutInterventions";
import { questionnaireCode, questionnaireName, subjectName } from "./bagrutText";
import { dashboardRows, levelFamilies, liveAttempts, questionnairesOf, type DashboardRow } from "./bagrutView";

/** From this required grade on (the rule set's own «at risk» threshold replaces it). */
export const HIGH_REQUIRED = 75;
/** An exam this many points or more below its magen. */
export const MAGEN_DROP = 20;
/** An exam in this many days or fewer makes its warning urgent. */
export const URGENT_DAYS = 30;

export type WarningRule = "unreachable" | "highRequired" | "flagged" | "lowMagen" | "magenDrop";
/** In the order a teacher should read them. */
export const WARNING_RULES: readonly WarningRule[] = ["unreachable", "highRequired", "flagged", "lowMagen", "magenDrop"];
export const thresholdOf = (c: CompiledRules): number => c.rules.eligibility.atRiskRequiredGrade ?? HIGH_REQUIRED;
export const WARNING_LABEL: Record<WarningRule, string> = {
  unreachable: "لا يبلغ النجاح", highRequired: "علامة مطلوبة عالية", flagged: "غياب أو حجب أو اشتباه", lowMagen: "مجين تحت النجاح", magenDrop: "هبوط عن المجين"
};
export function ruleText(c: CompiledRules, rule: WarningRule): string {
  switch (rule) {
    case "unreachable": return "مادة في خطته نهائيّها تحت علامة النجاح (" + c.rules.passMark + ")، أو لا يُبلَغ النجاح فيها ولو نال 100 في كل ما بقي.";
    case "highRequired": return "سُجّلت له علامة أو مجين في المادة، ويلزمه " + thresholdOf(c) + " أو أكثر في كل ما بقي منها كي ينجح.";
    case "flagged": return "استمارة سُجّل فيها غائب أو محجوبة أو اشتباه، ولا علامة فيها.";
    case "lowMagen": return "المجين المسجَّل أقل من " + c.rules.passMark + "، وعلامة الامتحان لم تُسجَّل بعد.";
    case "magenDrop": return "علامة الامتحان أقل من المجين بـ" + MAGEN_DROP + " نقطة أو أكثر، والمادة لم تُنجَز بعد.";
  }
}

export type NextExam = { date: string; days: number };
export type Warning = { key: string; rule: WarningRule; subject: string; text: string; exam: NextExam | null; required: number };
export type WarnedStudent = { student: BagrutStudent; className: string; warnings: Warning[]; urgent: NextExam | null; open: BagrutIntervention[] };

const DAY = 86_400_000;
/** Whole calendar days between two «YYYY-MM-DD»; NaN when one is not a day. */
const daysBetween = (from: string, to: string): number => (/^\d{4}-\d\d-\d\d$/.test(from) && /^\d{4}-\d\d-\d\d$/.test(to) ? Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY) : NaN);
const datesOf = (sessions: readonly BagrutSession[], questionnaire: string): string[] =>
  sessions.flatMap(s => s.exams.filter(e => e.questionnaire === questionnaire).map(e => e.date)).sort();
/** The nearest exam of these questionnaires, today included. */
export function nextExam(sessions: readonly BagrutSession[], questionnaires: readonly string[], today: string): NextExam | null {
  const ahead = questionnaires.flatMap(q => datesOf(sessions, q)).map(date => ({ date, days: daysBetween(today, date) })).filter(e => e.days >= 0).sort((a, b) => a.days - b.days);
  return ahead[0] || null;
}
export const isUrgent = (exam: NextExam | null): boolean => exam !== null && exam.days <= URGENT_DAYS;

/** A questionnaire as a line names it: two exams of one subject may share a name, so its number stands beside it. */
export const paperName = (c: CompiledRules, key: string): string => { const code = questionnaireCode(c, key); return "«" + questionnaireName(c, key) + "»" + (code ? " " + code : ""); };

/** The subjects of the plan that are still his concern: not passed, and not another LEVEL (3 / 4 / 5 units) of a subject he passed. Two
 *  majors are two subjects: passing one never silences the other. */
function openSubjects(c: CompiledRules, student: BagrutStudent): string[] {
  const { plan } = student.record, results = student.results?.subjects || {};
  const families = levelFamilies(c);
  const passed = (id: string) => results[id]?.standing === "passed";
  return [...new Set(plan.subjects)].filter(id => c.subject.has(id) && results[id] && !passed(id) && results[id].standing !== "invalid"
    && !families.some(f => f.members.includes(id) && f.members.some(other => plan.subjects.includes(other) && passed(other))));
}

const FLAG_TEXT = { absent: "سُجّل غائبًا", blocked: "علامته محجوبة", suspected: "فيها اشتباه" } as const;

/** The warnings of ONE student; none without the server's results. */
export function warningsOf(c: CompiledRules, student: BagrutStudent, sessions: readonly BagrutSession[], today: string): Warning[] {
  const grades = student.record.grades as StudentGrades, out: Warning[] = [];
  const add = (w: Warning) => { if (!out.some(x => x.key === w.key)) out.push(w); };
  for (const id of openSubjects(c, student)) {
    const { standing, final, required } = student.results!.subjects[id], subject = subjectName(c, id);
    const reads = [...new Set(questionnairesOf(c, id))].map(key => ({ key, read: readQuestionnaire(c, key, grades) }));
    const waiting = reads.filter(r => r.read.state === "missing").map(r => r.key);
    const exam = nextExam(sessions, waiting.length ? waiting : reads.map(r => r.key), today);
    if (standing === "failed") add({ key: "unreachable:" + id, rule: "unreachable", subject, text: "النهائي " + final + "، والنجاح من " + c.rules.passMark, exam, required: 101 });
    if (standing === "unreachable") add({ key: "unreachable:" + id, rule: "unreachable", subject, text: "لا يبلغ النجاح ولو نال 100 في كل ما بقي" + (required.kind === "impossible" ? " (أقصى نهائي " + required.bestFinal + ")" : ""), exam, required: 101 });
    // A grade must be on record: what the pass mark itself asks of a student with none is no sign of anything.
    if (standing === "open" && required.kind === "required" && required.grade >= thresholdOf(c) && reads.some(r => r.read.state === "counted" || r.read.pendingMagen))
      add({ key: "highRequired:" + id, rule: "highRequired", subject, text: "يلزمه " + required.grade + " في كل ما بقي كي ينجح", exam, required: required.grade });
    for (const { key, read } of reads) {
      const name = paperName(c, key) + ": ", own = nextExam(sessions, [key], today);
      if (read.state === "missing" && read.missingReason && read.missingReason in FLAG_TEXT) add({ key: "flagged:" + key, rule: "flagged", subject, text: name + FLAG_TEXT[read.missingReason as keyof typeof FLAG_TEXT] + "، ولا علامة فيها", exam: own, required: 0 });
      if (read.state === "missing" && read.pendingMagen && read.pendingMagen.magen < c.rules.passMark) add({ key: "lowMagen:" + key, rule: "lowMagen", subject, text: name + "المجين " + read.pendingMagen.magen + "، ولا علامة امتحان بعد", exam: own, required: 0 });
      const counted = read.state === "counted" ? liveAttempts(student.record, key).find(a => a.attemptId === read.attemptId) : null;
      if (counted && typeof counted.exam === "number" && typeof counted.magen === "number" && counted.magen - counted.exam >= MAGEN_DROP)
        add({ key: "magenDrop:" + key, rule: "magenDrop", subject, text: name + "الامتحان " + counted.exam + " والمجين " + counted.magen + " (أقل بـ" + (counted.magen - counted.exam) + ")", exam, required: 0 });
    }
  }
  return out.sort((a, b) => WARNING_RULES.indexOf(a.rule) - WARNING_RULES.indexOf(b.rule) || b.required - a.required);
}

/** The students with a warning: the nearest urgent exam first, then the most serious rule, the highest required grade, the name. */
export function warnedStudents(c: CompiledRules, rows: readonly DashboardRow[], sessions: readonly BagrutSession[], today: string): WarnedStudent[] {
  return rows.map(row => {
    const warnings = warningsOf(c, row.student, sessions, today);
    const urgent = warnings.map(w => w.exam).filter(isUrgent).sort((a, b) => a!.days - b!.days)[0] || null;
    return { student: row.student, className: row.className, warnings, urgent, open: interventionsOf(row.student.record).filter(iv => iv.status === "open") };
  }).filter(w => w.warnings.length > 0).sort((a, b) => (a.urgent?.days ?? Infinity) === (b.urgent?.days ?? Infinity)
    ? WARNING_RULES.indexOf(a.warnings[0].rule) - WARNING_RULES.indexOf(b.warnings[0].rule) || b.warnings[0].required - a.warnings[0].required || a.student.displayName.localeCompare(b.student.displayName, "ar")
    : (a.urgent?.days ?? Infinity) - (b.urgent?.days ?? Infinity));
}

export type MissingData = {
  /** Nothing on record to judge by: no subject in the plan, or no grade, magen or status in any of them. */
  unjudged: DashboardRow[];
  /** Exams whose day has passed, with the students who still wait for a grade in them (`next`: a later session of the same exam). */
  past: { questionnaire: string; date: string; next: NextExam | null; students: DashboardRow[] }[];
};
export function missingData(c: CompiledRules, rows: readonly DashboardRow[], sessions: readonly BagrutSession[], today: string): MissingData {
  const waits = new Map<string, DashboardRow[]>(), unjudged: DashboardRow[] = [];
  for (const row of rows) {
    const { record, results } = row.student, own = [...new Set(record.plan.subjects.filter(id => c.subject.has(id)).flatMap(id => questionnairesOf(c, id)))];
    const recorded = (key: string) => { const read = readQuestionnaire(c, key, record.grades as StudentGrades); return read.state !== "missing" || read.missingReason !== "not_taken" || read.pendingMagen !== null; };
    if (!results || !own.some(recorded)) unjudged.push(row);
    for (const key of new Set(openSubjects(c, row.student).flatMap(id => questionnairesOf(c, id)))) {
      const read = readQuestionnaire(c, key, record.grades as StudentGrades);
      if (read.state === "missing" && read.missingReason === "not_taken") waits.set(key, [...(waits.get(key) || []), row]);
    }
  }
  const past = [...waits].flatMap(([questionnaire, students]) => {
    const date = datesOf(sessions, questionnaire).filter(d => daysBetween(today, d) < 0).pop();
    return date ? [{ questionnaire, date, next: nextExam(sessions, [questionnaire], today), students }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date) || b.students.length - a.students.length);
  return { unjudged, past };
}

/** What the teacher chose to see; the page keeps it while a card is open. */
export type WarningFilter = { classId: string; rule: WarningRule | ""; alone: boolean };
export const NO_WARNING_FILTER: WarningFilter = { classId: "", rule: "", alone: false };
export const rowsOf = (homerooms: readonly BagrutHomeroom[], classId: string): DashboardRow[] => { const room = homerooms.find(h => h.classId === classId); return dashboardRows(room ? [room] : homerooms); };
export const shownWarned = (list: readonly WarnedStudent[], f: WarningFilter): WarnedStudent[] => list.filter(w => (!f.rule || w.warnings.some(x => x.rule === f.rule)) && (!f.alone || w.open.length === 0));

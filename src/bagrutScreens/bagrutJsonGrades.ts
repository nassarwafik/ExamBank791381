// BGR18 — «بجروتي+»: grades of a class from a JSON file (owner request 2026-12-08: «امكانية ادخال العلامات عن طريق json»).
//
// The file is read IN THE BROWSER and only fills the class sheet's unsaved cells — exactly what typing them would do. Nothing is
// sent or stored when a file is read: the teacher sees the cells, and «حفظ العلامات» saves them through the same route, with the same
// revision checks and the same server-side validation as typed cells. So a file can never write what typing could not.
//
// The file:
//   {
//     "format": "bagrut-grades", "version": 1,
//     "students": [
//       { "name": "اسم الطالب",              ← or "id": the identifier the template gives (one of the two is enough)
//         "grades": {
//           "23283": 78,                     ← a questionnaire by one of its numbers, or by its key ("history.alt")
//           "history.ext1": "غائب",          ← a status word, as in a cell
//           "899271": { "exam": 70, "magen": 85 }   ← a magen, where the questionnaire has one
//         } } ] }
//
// What is not applied is REPORTED, never guessed: a student not in the class (or two students with that name), a questionnaire the
// rules do not know, a questionnaire of a subject the student does not learn (counted apart: a file may hold every level of a subject
// and each student takes the level he learns), a value that is not a grade 0–100 or a status word, a magen where the rule has none, a
// questionnaire that already holds several attempts (edited in the student's card), the same cell twice. Nothing here writes a zero.
//
// Pure: no request, no state.
import type { CompiledRules } from "../bagrut/engine";
import type { BagrutStudent } from "./bagrutApi";
import { questionnaireName } from "./bagrutText";
import { draftKey, entryCell, entryTakes, foldName, parseCell, questionnairesOf, type Drafts } from "./bagrutView";

export const GRADES_JSON_FORMAT = "bagrut-grades";
export const GRADES_JSON_VERSION = 1;
/** A class file is small; a larger one is refused before it is parsed. */
export const GRADES_JSON_MAX_BYTES = 1024 * 1024;
const MAX_STUDENTS = 1000;
const MAX_GRADES_PER_STUDENT = 300;

export type JsonValue = { exam: string | null; magen: string | null };
export type JsonStudent = { id: string | null; name: string | null; grades: { ref: string; value: JsonValue }[] };
export type ParsedGrades = { ok: true; students: JsonStudent[] } | { ok: false; error: string };

const asText = (v: unknown): string | null | undefined =>
  v === null || v === undefined ? null : typeof v === "number" ? (Number.isFinite(v) ? String(v) : undefined) : typeof v === "string" ? v : undefined;

/** The file's text → its students, or why it cannot be read at all. A value of a wrong TYPE is kept as text and reported later. */
export function parseGradesJson(text: string): ParsedGrades {
  if (text.length > GRADES_JSON_MAX_BYTES) return { ok: false, error: "الملف أكبر من الحد المسموح (1 ميغابايت)." };
  let data: unknown;
  try { data = JSON.parse(text.replace(/^﻿/, "")); } catch { return { ok: false, error: "الملف ليس JSON صالحًا." }; }
  const root = Array.isArray(data) ? { students: data } : data;
  if (!root || typeof root !== "object") return { ok: false, error: "الملف لا يحوي قائمة طلاب (\"students\")." };
  const { format, version, students } = root as { format?: unknown; version?: unknown; students?: unknown };
  if (format !== undefined && format !== GRADES_JSON_FORMAT) return { ok: false, error: "صيغة الملف ليست \"" + GRADES_JSON_FORMAT + "\"." };
  if (version !== undefined && version !== GRADES_JSON_VERSION) return { ok: false, error: "إصدار الملف غير مدعوم (المدعوم: " + GRADES_JSON_VERSION + ")." };
  if (!Array.isArray(students)) return { ok: false, error: "الملف لا يحوي قائمة طلاب (\"students\")." };
  if (students.length > MAX_STUDENTS) return { ok: false, error: "في الملف طلاب أكثر من المسموح (" + MAX_STUDENTS + ")." };
  const out: JsonStudent[] = [];
  for (const [i, raw] of students.entries()) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "الطالب رقم " + (i + 1) + " في الملف ليس كائنًا." };
    const { id, name, grades } = raw as { id?: unknown; name?: unknown; grades?: unknown };
    const sid = typeof id === "string" && id.trim() ? id.trim() : null, sname = typeof name === "string" && name.trim() ? name.trim() : null;
    if (!sid && !sname) return { ok: false, error: "الطالب رقم " + (i + 1) + " في الملف بلا اسم (\"name\") ولا معرّف (\"id\")." };
    if (grades !== undefined && (grades === null || typeof grades !== "object" || Array.isArray(grades))) return { ok: false, error: "علامات الطالب رقم " + (i + 1) + " ليست كائنًا (\"grades\")." };
    const entries = Object.entries((grades || {}) as Record<string, unknown>);
    if (entries.length > MAX_GRADES_PER_STUDENT) return { ok: false, error: "للطالب رقم " + (i + 1) + " علامات أكثر من المسموح." };
    out.push({
      id: sid, name: sname,
      grades: entries.map(([ref, v]) => {
        if (v && typeof v === "object" && !Array.isArray(v)) {
          const { exam, magen } = v as { exam?: unknown; magen?: unknown };
          const e = asText(exam), m = asText(magen);
          return { ref: ref.trim(), value: { exam: e === undefined ? "?" : e, magen: m === undefined ? "?" : m } };
        }
        const e = asText(v);
        return { ref: ref.trim(), value: { exam: e === undefined ? "?" : e, magen: null } };
      })
    });
  }
  return { ok: true, students: out };
}

export type GradesIssue =
  | { kind: "studentUnknown"; student: string }
  | { kind: "studentAmbiguous"; student: string }
  | { kind: "studentTwice"; student: string }
  | { kind: "questionnaireUnknown"; student: string; ref: string }
  | { kind: "questionnaireAmbiguous"; student: string; ref: string }
  | { kind: "notStudied"; student: string; ref: string }
  | { kind: "valueInvalid"; student: string; ref: string; value: string }
  | { kind: "magenNotAllowed"; student: string; ref: string }
  | { kind: "magenWithStatus"; student: string; ref: string }
  | { kind: "severalAttempts"; student: string; ref: string }
  | { kind: "cellTwice"; student: string; ref: string };
export type GradesApplied = {
  /** The sheet's drafts with the file's cells added (a cell typed before is replaced by the file's value). */
  drafts: Drafts;
  /** Cells the file put in the sheet, and the students they belong to. */
  cells: number;
  students: number;
  /** Cells whose value is already the stored one: nothing to save. */
  unchanged: number;
  issues: GradesIssue[];
};

/**
 * The file's students against ONE class: their cells in the sheet's drafts, and everything not applied. A student is the class's
 * student with that identifier, or the one (only) student with that name (Arabic written with or without hamza and marks).
 */
export function applyGradesJson(c: CompiledRules, classStudents: readonly BagrutStudent[], parsed: readonly JsonStudent[], drafts: Drafts): GradesApplied {
  const next: Record<string, string> = { ...drafts };
  const issues: GradesIssue[] = [];
  const byId = new Map(classStudents.map(s => [s.userId, s]));
  const byName = new Map<string, BagrutStudent[]>();
  for (const s of classStudents) byName.set(foldName(s.displayName), [...(byName.get(foldName(s.displayName)) || []), s]);
  // a questionnaire by its key, or by any of its numbers (a number two questionnaires share is resolved per student below)
  const byRef = new Map<string, string[]>();
  for (const q of c.rules.questionnaires) for (const ref of [q.key, ...q.codes]) byRef.set(ref, [...new Set([...(byRef.get(ref) || []), q.key])]);
  const seenStudents = new Set<string>(), touched = new Set<string>();
  let cells = 0, unchanged = 0;

  for (const entry of parsed) {
    const label = entry.name || entry.id || "";
    const named = entry.id ? null : byName.get(foldName(entry.name || "")) || [];
    const student = entry.id ? byId.get(entry.id) || null : named && named.length === 1 ? named[0] : null;
    if (!student) { issues.push({ kind: named && named.length > 1 ? "studentAmbiguous" : "studentUnknown", student: label }); continue; }
    if (seenStudents.has(student.userId)) { issues.push({ kind: "studentTwice", student: student.displayName }); continue; }
    seenStudents.add(student.userId);
    const open = new Set(c.rules.subjects.filter(s => entryTakes(c, student.record, s.subjectId)).flatMap(s => questionnairesOf(c, s.subjectId)));
    // every value to its questionnaire first: a cell the file names twice (by a number and by its key, say) is applied neither time
    // (JSON gives an object's number keys in number order, not the file's: no «first» can be trusted)
    const resolved = entry.grades.map(({ ref, value }) => {
      const known = byRef.get(ref) || [];
      const mine = known.filter(k => open.has(k));
      const kind = !known.length ? "questionnaireUnknown" as const : !mine.length ? "notStudied" as const : mine.length > 1 ? "questionnaireAmbiguous" as const : null;
      return { ref, value, key: kind ? null : mine[0], kind };
    });
    const times = new Map<string, number>();
    for (const r of resolved) if (r.key) times.set(r.key, (times.get(r.key) || 0) + 1);
    for (const { ref, value, key, kind } of resolved) {
      const at = { student: student.displayName, ref };
      if (kind || !key) { issues.push({ kind: kind || "questionnaireUnknown", ...at }); continue; }
      if ((times.get(key) || 0) > 1) { issues.push({ kind: "cellTwice", ...at }); continue; }
      const cell = entryCell(c, student.record, key);
      if (!cell.editable) { issues.push({ kind: "severalAttempts", ...at }); continue; }
      const exam = value.exam === null ? null : parseCell(value.exam), magen = value.magen === null ? null : parseCell(value.magen);
      if (exam && exam.kind === "invalid") { issues.push({ kind: "valueInvalid", ...at, value: String(value.exam) }); continue; }
      if (magen && (magen.kind === "invalid" || magen.kind === "status")) { issues.push({ kind: "valueInvalid", ...at, value: String(value.magen) }); continue; }
      if (magen && magen.kind === "grade" && !c.questionnaire.get(key)?.magen) { issues.push({ kind: "magenNotAllowed", ...at }); continue; }
      // a magen beside «absent» / «blocked» … would be ambiguous: the sheet refuses it, so the file does not put it there
      if (magen && magen.kind === "grade" && exam && exam.kind === "status") { issues.push({ kind: "magenWithStatus", ...at }); continue; }
      const put = (field: "exam" | "magen", text: string, shown: string) => {
        const k = draftKey(student.userId, key, field);
        if (text === shown) { delete next[k]; unchanged++; return; }
        next[k] = text; cells++; touched.add(student.userId);
      };
      if (exam && exam.kind !== "empty") put("exam", exam.kind === "grade" ? String(exam.value) : String(value.exam).trim(), cell.shown);
      if (magen && magen.kind === "grade") put("magen", String(magen.value), cell.magenShown);
    }
  }
  return { drafts: next, cells, students: touched.size, unchanged, issues };
}

/** One line of the report, in the teacher's words. */
export function issueText(c: CompiledRules, issue: GradesIssue): string {
  const q = (ref: string) => {
    const key = c.questionnaire.has(ref) ? ref : c.rules.questionnaires.find(x => x.codes.includes(ref))?.key;
    return key ? "«" + ref + "» (" + questionnaireName(c, key) + ")" : "«" + ref + "»";
  };
  switch (issue.kind) {
    case "studentUnknown": return "«" + issue.student + "»: لا يوجد طالب بهذا الاسم أو المعرّف في هذا الصف";
    case "studentAmbiguous": return "«" + issue.student + "»: في الصف أكثر من طالب بهذا الاسم؛ استعمل المعرّف (\"id\") من القالب";
    case "studentTwice": return issue.student + ": ورد في الملف أكثر من مرة؛ طُبِّق أول ظهور فقط";
    case "questionnaireUnknown": return issue.student + " · " + q(issue.ref) + ": استمارة غير معروفة في قواعد الطبقة";
    case "questionnaireAmbiguous": return issue.student + " · " + q(issue.ref) + ": الرقم لأكثر من استمارة من مواضيع الطالب؛ استعمل مفتاح الاستمارة من القالب";
    case "notStudied": return issue.student + " · " + q(issue.ref) + ": ليست من مواضيع الطالب";
    case "valueInvalid": return issue.student + " · " + q(issue.ref) + ": «" + issue.value + "» ليست علامة 0–100 ولا كلمة حالة";
    case "magenNotAllowed": return issue.student + " · " + q(issue.ref) + ": لا مجين لهذه الاستمارة";
    case "magenWithStatus": return issue.student + " · " + q(issue.ref) + ": مجين بجانب كلمة حالة غير مقبول";
    case "severalAttempts": return issue.student + " · " + q(issue.ref) + ": فيها أكثر من محاولة؛ تُعدَّل من بطاقة الطالب";
    case "cellTwice": return issue.student + " · " + q(issue.ref) + ": الاستمارة نفسها وردت أكثر من مرة للطالب نفسه؛ لم تُطبَّق";
  }
}

/**
 * The template of one class: every student with the identifier the file may use, and every questionnaire of his subjects with what is
 * stored now (null where nothing is). Filled in and read back, it changes only what was changed in it.
 */
export function gradesTemplate(c: CompiledRules, className: string, classStudents: readonly BagrutStudent[]): object {
  const used = new Set<string>();
  const students = classStudents.map(s => {
    const grades: Record<string, unknown> = {};
    for (const subject of c.rules.subjects) {
      if (!entryTakes(c, s.record, subject.subjectId)) continue;
      for (const key of questionnairesOf(c, subject.subjectId)) {
        if (Object.prototype.hasOwnProperty.call(grades, key)) continue;
        const cell = entryCell(c, s.record, key);
        if (!cell.editable) continue;
        used.add(key);
        // what is stored, as the file writes it: the grade (an appeal's too), a status word, or null
        const a = cell.attempt;
        const exam = !a ? null : typeof a.exam === "number" && (a.status === "graded" || a.status === "appeal") ? a.exam : parseCell(cell.shown).kind === "status" ? cell.shown : null;
        grades[key] = cell.magenShown ? { exam, magen: Number(cell.magenShown) } : exam;
      }
    }
    return { id: s.userId, name: s.displayName, grades };
  });
  const questionnaires = Object.fromEntries(c.rules.questionnaires.filter(q => used.has(q.key)).map(q => [q.key, [questionnaireName(c, q.key), ...q.codes].join(" · ") + (q.magen ? " · مع مجين" : "")]));
  return {
    format: GRADES_JSON_FORMAT, version: GRADES_JSON_VERSION, class: className,
    help: "اكتب لكل استمارة علامة 0–100 أو كلمة حالة (غائب، معفى، محجوب، اشتباه)، أو { \"exam\": 80, \"magen\": 85 } لاستمارة لها مجين. تُعرَّف الاستمارة بمفتاحها أو بأحد أرقامها، والطالب بمعرّفه أو باسمه. null أو حذف السطر لا يغيّر شيئًا. الملف يملأ الجدول فقط؛ يُحفظ بزر «حفظ العلامات».",
    questionnaires, students
  };
}

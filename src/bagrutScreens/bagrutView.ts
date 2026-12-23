// BGR5 — «بجروتي+»: what the screens show, derived from the server's records with the SHARED engine (src/bagrut/engine — the same
// source the API computes with). Pure: no request, no state. Nothing here is arithmetic of its own: a final, a required grade and a
// status are always the engine's answer; this file only decides which column a value sits in and what a typed cell means.
import { GRADE_STATUSES, MILLI, isGrade, readQuestionnaire, requiredGrade, subjectResult, type CertificateStatus, type CompiledRules, type GradeStatus, type RequiredGrade, type StudentGrades, type SubjectResult } from "../bagrut/engine";
import type { BagrutAttempt, BagrutHomeroom, BagrutRecord, BagrutStudent, GradeOp, SaveItem } from "./bagrutApi";
import { STATUS_SHORT, STATUS_WORDS, labelOf } from "./bagrutText";

/** 82000 → "82", 82500 → "82.5": a questionnaire grade (×1000 in the engine) as text. No rounding: the digits the engine holds. */
export function milliText(milli: number): string {
  const whole = Math.trunc(milli / MILLI), rest = milli % MILLI;
  return rest ? whole + "." + String(rest).padStart(3, "0").replace(/0+$/, "") : String(whole);
}
/** 350 → "35%", 333 → "33.3%". */
export const weightText = (permille: number): string => (permille % 10 ? (permille / 10).toFixed(1) : String(permille / 10)) + "%";

// ── What a typed cell means ───────────────────────────────────────────────────────────────────────────────────────────────────────
export type CellInput = { kind: "empty" } | { kind: "grade"; value: number } | { kind: "status"; status: GradeStatus } | { kind: "invalid" };
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩", PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const asciiDigits = (text: string) => text.replace(/[٠-٩۰-۹]/g, d => String(ARABIC_DIGITS.indexOf(d) >= 0 ? ARABIC_DIGITS.indexOf(d) : PERSIAN_DIGITS.indexOf(d)));
/** A whole number 0..100, one of the status words, or nothing. Anything else is INVALID — never read as a grade, never as a zero. */
export function parseCell(text: string): CellInput {
  const t = asciiDigits(String(text ?? "")).trim().replace(/\s+/g, " ");
  if (!t) return { kind: "empty" };
  if (/^\d{1,3}$/.test(t)) { const value = Number(t); return isGrade(value) ? { kind: "grade", value } : { kind: "invalid" }; }
  return Object.prototype.hasOwnProperty.call(STATUS_WORDS, t) ? { kind: "status", status: STATUS_WORDS[t] } : { kind: "invalid" };
}

export const liveAttempts = (record: BagrutRecord, key: string): BagrutAttempt[] => (record.grades[key] || []).filter(a => a.deleted !== true);
export type EntryCell = {
  /** Fast entry edits a questionnaire that holds at most one attempt; several attempts are edited in the student's card. */
  editable: boolean;
  attempt: BagrutAttempt | null;
  /** What the cell shows while nothing is typed. */
  shown: string;
  magenShown: string;
  attempts: number;
};
export function entryCell(c: CompiledRules, record: BagrutRecord, key: string): EntryCell {
  const live = liveAttempts(record, key);
  if (live.length > 1) {
    const read = readQuestionnaire(c, key, record.grades as StudentGrades);
    return { editable: false, attempt: null, attempts: live.length, magenShown: "", shown: read.state === "counted" && read.gradeMilli !== null ? milliText(read.gradeMilli) : read.state === "missing" ? STATUS_SHORT[read.missingReason === "source_incomplete" || !read.missingReason ? "not_taken" : read.missingReason] : "؟" };
  }
  const attempt = live[0] || null;
  if (!attempt) return { editable: true, attempt: null, attempts: 0, shown: "", magenShown: "" };
  const graded = attempt.status === "graded" || attempt.status === "appeal";
  return {
    editable: true, attempt, attempts: 1,
    shown: graded ? (typeof attempt.exam === "number" ? String(attempt.exam) : "") + (attempt.status === "appeal" ? " (استئناف)" : "") : attempt.status === "not_taken" ? "" : STATUS_SHORT[attempt.status],
    magenShown: typeof attempt.magen === "number" ? String(attempt.magen) : ""
  };
}

/** The unsaved text of a cell, by `draftKey`. */
export type Drafts = Readonly<Record<string, string>>;
export const draftKey = (studentId: string, questionnaire: string, field: "exam" | "magen" = "exam"): string => studentId + "|" + questionnaire + "|" + field;

export type StudentDraft = {
  /** The operations a save would send for this student (empty when nothing typed changes anything). */
  ops: GradeOp[];
  /** The draft keys whose text cannot be saved. */
  invalid: string[];
  /** The student's grades as they would stand after the save: what the «after saving» final is computed from. */
  grades: StudentGrades;
};
/**
 * What the typed cells of ONE student mean, for the questionnaires given.
 *   a number          → that attempt's exam grade (a new attempt when the questionnaire holds none)
 *   a status word     → that status, with no grade beside it
 *   an emptied cell   → no change (a grade is removed in the student's card, by the coordinator)
 *   the magen field   → the school's annual grade, only for a questionnaire whose rule has a magen
 */
export function studentDraft(c: CompiledRules, studentId: string, record: BagrutRecord, drafts: Drafts, questionnaires: readonly string[]): StudentDraft {
  const ops: GradeOp[] = [], invalid: string[] = [];
  const grades: Record<string, BagrutAttempt[]> = { ...record.grades };
  for (const key of questionnaires) {
    const examKey = draftKey(studentId, key), magenKey = draftKey(studentId, key, "magen");
    const hasExam = Object.prototype.hasOwnProperty.call(drafts, examKey), hasMagen = Object.prototype.hasOwnProperty.call(drafts, magenKey);
    if (!hasExam && !hasMagen) continue;
    const rule = c.questionnaire.get(key);
    const cell = rule ? entryCell(c, record, key) : null;
    if (!rule || !cell || !cell.editable) { if (hasExam) invalid.push(examKey); if (hasMagen) invalid.push(magenKey); continue; }
    const exam = hasExam ? parseCell(drafts[examKey]) : { kind: "empty" as const };
    const magen = hasMagen ? parseCell(drafts[magenKey]) : { kind: "empty" as const };
    if (exam.kind === "invalid") invalid.push(examKey);
    if (magen.kind === "invalid" || magen.kind === "status" || (magen.kind === "grade" && !rule.magen)) invalid.push(magenKey);
    if (invalid.includes(examKey) || invalid.includes(magenKey)) continue;
    const now = cell.attempt;
    const next = { status: (now ? now.status : "not_taken") as GradeStatus, exam: now && typeof now.exam === "number" ? now.exam : null, magen: now && typeof now.magen === "number" ? now.magen : null, sessionId: now && now.sessionId ? now.sessionId : null };
    if (exam.kind === "grade") { next.status = next.status === "appeal" ? "appeal" : "graded"; next.exam = exam.value; }
    else if (exam.kind === "status") { next.status = exam.status; next.exam = null; next.magen = null; }
    if (magen.kind === "grade") {
      // A magen stands beside a grade, or alone while the exam is still ahead; beside «blocked» / «absent» it would be ambiguous.
      if (next.status !== "graded" && next.status !== "appeal" && next.status !== "not_taken") { invalid.push(magenKey); continue; }
      next.magen = magen.value;
    }
    if (now && now.status === next.status && (now.exam ?? null) === next.exam && (now.magen ?? null) === next.magen) continue;   // typed what is already there
    if (!now && next.status === "not_taken" && next.magen === null) continue;
    ops.push({ kind: "grade.set", questionnaire: key, ...(now ? { attemptId: now.attemptId } : {}), ...next });
    const attempt: BagrutAttempt = { attemptId: now ? now.attemptId : "draft", ...next };
    grades[key] = now ? (record.grades[key] || []).map(a => (a.attemptId === now.attemptId ? attempt : a)) : [...(record.grades[key] || []), attempt];
  }
  return { ops, invalid, grades };
}

// ── Columns ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type EntryColumn = ({ kind: "questionnaire"; key: string; weightPermille: number; hasMagen: boolean } | { kind: "subject"; subjectId: string; weightPermille: number }) & {
  /** BGR13: the subject this column belongs to when it is a component of a lower level the subject is built on (its weight is of that subject). */
  via?: string;
};
/** The columns of one subject's entry table: its components in the rule set's order. */
export function entryColumns(c: CompiledRules, subjectId: string): EntryColumn[] {
  const subject = c.subject.get(subjectId);
  if (!subject) return [];
  return subject.components.map(part => ("questionnaire" in part
    ? { kind: "questionnaire" as const, key: part.questionnaire, weightPermille: part.weightPermille, hasMagen: Boolean(c.questionnaire.get(part.questionnaire)?.magen) }
    : { kind: "subject" as const, subjectId: part.fromSubject, weightPermille: part.weightPermille }));
}
/**
 * BGR13 — the columns a grade ENTRY table types into for one subject: its components, and where a component is the final of a lower
 * level (Computer Science 5 = 60 % of Computer Science 3 + 899271) that level's own components first, marked `via` it, then its final
 * (read, never typed). So every questionnaire the subject's final waits for has a cell under the subject. A loop is never followed twice.
 */
export function sheetColumns(c: CompiledRules, subjectId: string, seen: Set<string> = new Set([subjectId])): EntryColumn[] {
  return entryColumns(c, subjectId).flatMap(col => {
    if (col.kind !== "subject" || seen.has(col.subjectId)) return [col];
    seen.add(col.subjectId);
    return [...sheetColumns(c, col.subjectId, seen).map(inner => ({ ...inner, via: inner.via || col.subjectId })), col];
  });
}
/**
 * BGR16: the part of its subject a questionnaire's name names — the name without the words it shares with the subject's name (from
 * the start), its «(…)» note and its units note. "" when nothing is left but a number: then the column is headed by its kind.
 */
export function partName(questionnaire: string, subject: string): string {
  const words = questionnaire.replace(/\s*\([^)]*\)\s*/g, " ").trim().split(/\s+/);
  const own = subject.trim().split(/\s+/);
  let i = 0;
  while (i < words.length && i < own.length && words[i] === own[i]) i++;
  // a units note («- 5 יח"ל») and a dash left at either end say nothing about the part
  const left = words.slice(i).join(" ").replace(/-?\s*\d+\s*יח"ל/g, "").replace(/^[\s\-–]+|[\s\-–]+$/g, "");
  return /^[\d\s'"]*$/.test(left) ? "" : left;
}
/** Every questionnaire a subject's final waits for, through the subjects it is built on. */
export function questionnairesOf(c: CompiledRules, subjectId: string, seen: Set<string> = new Set()): string[] {
  const subject = c.subject.get(subjectId);
  if (!subject || seen.has(subjectId)) return [];
  seen.add(subjectId);
  return subject.components.flatMap(part => ("questionnaire" in part ? [part.questionnaire] : questionnairesOf(c, part.fromSubject, seen)));
}
/** The subjects a table shows: those in a student's plan or holding a grade — in the rule set's order. None yet → every subject. */
export function subjectsInUse(c: CompiledRules, students: readonly BagrutStudent[]): string[] {
  const used = c.rules.subjects.filter(s => students.some(st => studentTakes(c, st.record, s.subjectId))).map(s => s.subjectId);
  return used.length ? used : c.rules.subjects.map(s => s.subjectId);
}
/**
 * BGR10 — the plan subjects of one student after his class's choice («مواضيع الصف»): a TOUCHED subject is what the user decided for the
 * whole class; every other subject stays as the student had it. Rule-set order; a subject the rules no longer know is not dropped here.
 */
export function classPlanSubjects(c: CompiledRules, current: readonly string[], touched: Readonly<Record<string, boolean>>): string[] {
  return c.rules.subjects.map(s => s.subjectId).filter(id => (Object.prototype.hasOwnProperty.call(touched, id) ? touched[id] : current.includes(id)))
    .concat(current.filter(id => !c.subject.has(id)));
}

// ── BGR12: a subject for SOME students, and one level per student ─────────────────────────────────────────────────────────────────
/**
 * Levels of one subject (mathematics at 3, 4 or 5 units): subjects whose Ministry main numbers differ in the units digit alone —
 * 35380 / 35480 / 35580, 899380 / 899580 («סמל ראשי» = the subject's number, its units, then 80). A project (899589) or a thesis
 * (46590) ends otherwise and stays a subject of its own. Members are listed from the fewest units. A student takes ONE level.
 */
export type LevelFamily = { key: string; name: string; members: readonly string[] };
const MAIN_CODE_RE = /^(\d+)([1-9])(\d\d)$/;
const UNITS_SUFFIX_RE = /\s*\d+\s*יח["״'׳]?ל\s*$/;
export function levelFamilies(c: CompiledRules): LevelFamily[] {
  const groups = new Map<string, { subjectId: string; level: number }[]>();
  for (const s of c.rules.subjects) {
    const m = s.mainCode ? MAIN_CODE_RE.exec(s.mainCode) : null;
    if (!m) continue;
    const key = m[1] + "-" + m[3];
    groups.set(key, [...(groups.get(key) || []), { subjectId: s.subjectId, level: Number(m[2]) }]);
  }
  const out: LevelFamily[] = [];
  for (const [key, list] of groups) {
    // two subjects with the same main number are not two levels: no family is guessed from them
    if (list.length < 2 || new Set(list.map(x => x.level)).size !== list.length) continue;
    const members = [...list].sort((a, b) => a.level - b.level).map(x => x.subjectId);
    const names = members.map(id => labelOf(c.subject.get(id)?.labels, id).replace(UNITS_SUFFIX_RE, "").trim());
    out.push({ key, name: names.every(n => n === names[0]) && names[0] ? names[0] : labelOf(c.subject.get(members[0])?.labels, members[0]), members });
  }
  return out;
}
/** «3 יח"ל» — a level as the select offers it (the subject's own name when its units are not stated). */
export const levelText = (c: CompiledRules, subjectId: string): string => {
  const units = c.subject.get(subjectId)?.units;
  return typeof units === "number" ? units + " יח\"ל" : labelOf(c.subject.get(subjectId)?.labels, subjectId);
};
/** What the user changed, student by student: subject → taken or not. A subject not named keeps the student's own choice. */
export type PlanChanges = Readonly<Record<string, Readonly<Record<string, boolean>>>>;
/** The subject for these students (on) or not (off). Taking one level of a family drops the student's other levels of it. */
export function changeSubject(changes: PlanChanges, studentIds: readonly string[], subjectId: string, on: boolean, families: readonly LevelFamily[]): PlanChanges {
  const family = families.find(f => f.members.includes(subjectId));
  const next: Record<string, Readonly<Record<string, boolean>>> = { ...changes };
  for (const id of studentIds) {
    const mine: Record<string, boolean> = { ...(next[id] || {}), [subjectId]: on };
    if (on && family) for (const other of family.members) if (other !== subjectId) mine[other] = false;
    next[id] = mine;
  }
  return next;
}
/** The level these students take of a family, or none of it (null). */
export function changeLevel(changes: PlanChanges, studentIds: readonly string[], family: LevelFamily, subjectId: string | null): PlanChanges {
  const next: Record<string, Readonly<Record<string, boolean>>> = { ...changes };
  for (const id of studentIds) {
    const mine: Record<string, boolean> = { ...(next[id] || {}) };
    for (const member of family.members) mine[member] = member === subjectId;
    next[id] = mine;
  }
  return next;
}
/**
 * Every student whose plan the changes alter, with the revision the class was read at; the school items are kept. BGR14.1: `trackId`
 * («مسار الصف») puts the whole class on that track (null: on none); left out, each student keeps his own.
 */
export function classSaveItems(c: CompiledRules, students: readonly BagrutStudent[], changes: PlanChanges, trackId?: string | null): SaveItem[] {
  return students.flatMap(st => {
    const before = st.record.plan.subjects, after = classPlanSubjects(c, before, changes[st.userId] || {});
    const track = trackId === undefined ? st.record.plan.trackId : trackId;
    const same = track === st.record.plan.trackId && after.length === new Set(before).size && after.every(id => before.includes(id));
    return same ? [] : [{ studentId: st.userId, expectedRev: st.record.rev, ops: [{ kind: "plan.set" as const, trackId: track, subjects: after, schoolItemsDone: st.record.plan.schoolItemsDone }] }];
  });
}
/**
 * Whether a subject concerns a student at all: in the plan, or a grade was entered for it. BGR13: a grade that belongs to a lower level a
 * PLANNED subject is built on does not make the lower level a subject of his own: its cells are already under the subject he learns.
 * BGR14 — the same for any questionnaire a planned subject waits for: Computer Science 5 is 899371 + 899373 + 899271 itself, so a grade
 * of 899371 for its student never adds Computer Science 3 (nor English 4 / 5 to a student of English 3, who share questionnaires).
 * Only a grade no planned subject explains makes a subject his.
 */
export function studentTakes(c: CompiledRules, record: BagrutRecord, subjectId: string): boolean {
  if (record.plan.subjects.includes(subjectId)) return true;
  const covered = new Set(record.plan.subjects.flatMap(planned => questionnairesOf(c, planned)));
  return questionnairesOf(c, subjectId).some(key => !covered.has(key) && liveAttempts(record, key).length > 0);
}
/**
 * Whether a subject's cells are open for a student in a grade ENTRY table (a subject's entry, BGR13's class sheet): a subject he learns
 * or holds a grade in — or every subject while no subject is chosen for him yet, so a class whose subjects are not chosen can still be typed.
 */
export const entryTakes = (c: CompiledRules, record: BagrutRecord, subjectId: string): boolean => record.plan.subjects.length === 0 || studentTakes(c, record, subjectId);

export type SubjectCell = { result: SubjectResult; required: RequiredGrade; text: string; tone: "ok" | "fail" | "open" | "attention" };
/** One subject of one student, as the engine sees it, with the short text of a table cell. */
export function subjectCell(c: CompiledRules, grades: StudentGrades, subjectId: string): SubjectCell {
  const result = subjectResult(c, subjectId, grades), required = requiredGrade(c, subjectId, grades);
  if (result.state === "final" && result.final !== null) return { result, required, text: String(result.final), tone: result.passed ? "ok" : "fail" };
  if (result.state === "incomplete") return { result, required, text: required.kind === "impossible" ? "لا يبلغ النجاح" : "ناقص", tone: required.kind === "impossible" ? "fail" : "open" };
  return { result, required, text: result.state === "needsDecision" ? "قرار" : "خلل", tone: "attention" };
}

// ── The layer dashboard ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export type DashboardRow = { student: BagrutStudent; className: string; status: CertificateStatus | null; highestRequired: number | null };
/** One row per student: one who is in two of the classes counts once, with both names. */
export function dashboardRows(homerooms: readonly BagrutHomeroom[]): DashboardRow[] {
  const rows = homerooms.flatMap(room => room.students.map(student => {
    const subjects = student.results ? Object.values(student.results.subjects) : [];
    const needed = subjects.map(s => (s.required.kind === "required" ? s.required.grade : null)).filter((g): g is number => g !== null);
    return { student, className: room.name, status: student.results ? student.results.certificate.status : null, highestRequired: needed.length ? Math.max(...needed) : null };
  }));
  const seen = new Map<string, DashboardRow>();
  for (const row of rows) { const first = seen.get(row.student.userId); seen.set(row.student.userId, first ? { ...first, className: first.className + "، " + row.className } : row); }
  return [...seen.values()];
}
export const STATUS_ORDER: CertificateStatus[] = ["eligible", "missing", "at_risk", "impossible", "needs_decision"];
export function statusCounts(rows: readonly DashboardRow[]): Record<CertificateStatus, number> {
  const counts: Record<CertificateStatus, number> = { eligible: 0, missing: 0, at_risk: 0, impossible: 0, needs_decision: 0 };
  for (const r of rows) if (r.status) counts[r.status]++;
  return counts;
}
/**
 * «متابعة الصف» (owner request 2026-12-13): every student in ONE section by status, in this order — the eligible first, then «في خطر»,
 * «يحتاج قرارًا», «ينقصه» and «غير ممكن بالعلامات الحالية». Within a section the one who needs the highest grade first, then by name.
 * A student whose status the server did not compute (no rules read for the record) is the last section, `status: null`: shown, never
 * dropped. Empty sections are not returned.
 */
export const SECTION_ORDER: CertificateStatus[] = ["eligible", "at_risk", "needs_decision", "missing", "impossible"];
export function statusSections(rows: readonly DashboardRow[]): Array<{ status: CertificateStatus | null; rows: DashboardRow[] }> {
  const order = (a: DashboardRow, b: DashboardRow) => (b.highestRequired ?? -1) - (a.highestRequired ?? -1) || a.student.displayName.localeCompare(b.student.displayName, "ar");
  const known = new Set<CertificateStatus | null>(SECTION_ORDER);
  return [...SECTION_ORDER.map(status => ({ status, rows: rows.filter(r => r.status === status).sort(order) })),
    { status: null, rows: rows.filter(r => !known.has(r.status)).sort(order) }].filter(section => section.rows.length > 0);
}
/** A name as the search and the JSON grades compare it: no marks or tatweel, hamza forms and final letters folded, spaces collapsed. */
export const foldName = (text: string): string => String(text || "").toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
/**
 * The instant search (Arabic written with or without hamza and marks): every word typed BEGINS a word of the student's name — «ج»
 * finds «جاد» and «جنى», never «حجازي» (a letter inside a name is not what the teacher looks for). A name word written with the
 * article («العلي») is also found by the word after it («علي»).
 */
export function matchesSearch(displayName: string, search: string): boolean {
  const words = foldName(search).split(" ").filter(Boolean);
  const own = foldName(displayName).split(" ").filter(Boolean).flatMap(w => (w.startsWith("ال") && w.length > 2 ? [w, w.slice(2)] : [w]));
  return words.every(typed => own.some(w => w.startsWith(typed)));
}

export const isStatus = (v: unknown): v is GradeStatus => typeof v === "string" && (GRADE_STATUSES as readonly string[]).includes(v);

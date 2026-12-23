// BGR48 — «بجروتي+»: the grade table used like a sheet (design record §60): a block pasted from Excel, the order of the students, the
// students with something missing, and the steps of undo. Pure: no request, no state, nothing here writes a grade — a paste only fills
// the table's UNSAVED cells, as typing them would, and «حفظ العلامات» saves them through the same route with the same checks.
//
// A paste is read by POSITION (row under row, column beside column, from the cell it is pasted in) or, when its first column is the
// students' NAMES, by name. A grade in the wrong student's row looks like any other grade, so a paste that does not fit is not applied
// in part: one value that is not a grade, one that falls outside the subject's cells — nothing is pasted, and the screen says why.
// By name, a student who cannot be found (or does not learn the subject) is left out alone and listed; a row of headings is read, and
// one that is not the column under it stops the paste. An empty pasted cell changes nothing, and nothing here writes a zero.
import type { CompiledRules, StudentGrades } from "../bagrut/engine";
import type { BagrutStudent } from "./bagrutApi";
import { questionnaireName, subjectName } from "./bagrutText";
import { SECTION_ORDER, draftKey, entryCell, entryTakes, foldName, parseCell, sheetColumns, studentDraft, subjectCell, type Drafts, type EntryColumn } from "./bagrutView";

// ── The clipboard ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const PASTE_MAX_CHARS = 200_000;
/** Direction marks a copied cell may carry; they are not part of a name or a grade. */
const clean = (text: string) => text.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/\s+/g, " ").trim();
/** Whether the clipboard holds cells of a sheet (a tab or a line break) and not one typed value. */
export const isBlock = (text: string): boolean => /[\t\r\n]/.test(text);
/** Excel's clipboard text → rows of cells. A cell that holds a line break or a tab comes in quotes. Empty last rows and columns are dropped. */
export function parseBlock(text: string): string[][] {
  const src = text.replace(/\r\n?/g, "\n"), rows: string[][] = [[]];
  for (let i = 0; ;) {
    let cell: string;
    const quoted = src[i] === "\"" ? /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(src.slice(i)) : null;
    if (quoted) { cell = quoted[1].replace(/""/g, "\""); i += quoted[0].length; }
    else { let end = i; while (end < src.length && src[end] !== "\t" && src[end] !== "\n") end++; cell = src.slice(i, end); i = end; }
    rows[rows.length - 1].push(clean(cell));
    if (i >= src.length) break;
    if (src[i] === "\n") rows.push([]);
    i++;
  }
  while (rows.length && rows[rows.length - 1].every(x => !x)) rows.pop();
  const width = Math.max(0, ...rows.map(r => r.reduce((n, x, j) => (x ? j + 1 : n), 0)));
  return rows.map(r => Array.from({ length: width }, (_, j) => r[j] || ""));
}
/** The first column is the students' names: something stands beside it, and none of what it holds is a grade or a status word. */
export function hasNames(block: readonly string[][]): boolean {
  const first = block.map(r => r[0]).filter(Boolean);
  return block.length > 0 && block[0].length > 1 && first.length > 0 && first.every(x => parseCell(x).kind === "invalid" && /\p{L}/u.test(x));
}

export type PasteTarget = {
  subjectId: string;
  /** The students in the order of the screen, and the one whose cell was pasted into. */
  rows: readonly BagrutStudent[]; studentId: string;
  /** The place of that cell among the subject's columns (sheetColumns), and whether it is the magen. */
  column: number; field: "exam" | "magen";
  /** Every student of the class: a name is looked for among them, on screen or not. */
  students: readonly BagrutStudent[];
  /** Whether the student's cells of this subject are open on this screen. */
  open: (s: BagrutStudent) => boolean;
  /** The short head of each of the subject's columns, as the screen writes it: a heading a copied block may carry. */
  heads: readonly string[];
  /** Whether a filter hides students who are otherwise in the table: rows then cannot be followed one under another. */
  filtered: boolean;
  /** Whether students of the class who do not learn the subject are not on the screen: a copied column of the whole class has a gap for each. */
  partial: boolean;
};
export type PasteResult = {
  /** The table's drafts with the pasted cells, or null: nothing was pasted (`problems` says why). */
  drafts: Drafts | null;
  problems: string[];
  /** By name only: who was left out, and why. */
  skipped: string[];
  byName: boolean;
  cells: number; students: number;
  /** Cells that stand in place of a stored grade or status. */
  replaced: number;
  unchanged: number;
  /** Stored or typed magens that a pasted status word will erase. */
  magens: string[];
  /** By position, several rows, while students who do not learn the subject are not on the screen: nothing shows a grade of one of them in the file. */
  partial: boolean;
  /** What the teacher checks at a glance: the first student and the last, and the first value under each questionnaire. */
  first: string; last: string; sample: { name: string; student: string; value: string }[];
};

export function applyPaste(c: CompiledRules, text: string, at: PasteTarget, drafts: Drafts): PasteResult {
  const block = text.length > PASTE_MAX_CHARS ? [] : parseBlock(text);
  const byName = hasNames(block);
  const out: PasteResult = { drafts: null, problems: [], skipped: [], byName, cells: 0, students: 0, replaced: 0, unchanged: 0, magens: [], partial: !byName && at.partial && block.length > 1, first: "", last: "", sample: [] };
  if (text.length > PASTE_MAX_CHARS) { out.problems.push("المنسوخ أكبر من جدول صف واحد"); return out; }
  if (!block.length) { out.problems.push("لا قيمة في المنسوخ"); return out; }

  const columns: EntryColumn[] = sheetColumns(c, at.subjectId);
  const name = (col: EntryColumn) => (col.kind === "questionnaire" ? questionnaireName(c, col.key) : "نهائي " + subjectName(c, col.subjectId));
  const values = byName ? block.map(r => r.slice(1)) : block;
  const width = values[0].length;
  if (at.column + width > columns.length) {
    out.problems.push("أعمدة المنسوخ: " + width + "، والخانات من هنا إلى آخر «" + subjectName(c, at.subjectId) + "»: " + (columns.length - at.column) + ". الصق خانات موضوع واحد في كل مرة، بلا عمود النهائي");
    return out;
  }
  // A list's own numbers (1, 2, 3 …) beside the grades would pass for grades.
  for (let j = 0; j < width && width > 1; j++) {
    const run = values.map(r => r[j]).filter(x => parseCell(x).kind === "grade");
    if (run.length > 1 && run.every((x, i) => parseCell(x).kind === "grade" && Number((parseCell(x) as { value: number }).value) === i + 1)) out.problems.push("العمود " + (j + 1 + (byName ? 1 : 0)) + ": أرقام متسلسلة (1، 2…) لا علامات");
  }

  // Which student each row is.
  const rowOf: (BagrutStudent | null)[] = [];
  let headed = false;
  const headings = (col: EntryColumn | undefined, j: number): string[] => { const q = col && col.kind === "questionnaire" ? c.questionnaire.get(col.key) : null; return col && q ? [name(col), at.heads[j], q.key, ...q.codes].map(foldName) : []; };
  if (byName) {
    const times = new Map<string, number>();
    for (const r of block) if (r[0]) times.set(foldName(r[0]), (times.get(foldName(r[0])) || 0) + 1);
    for (const [i, r] of block.entries()) {
      // A row above the students that is none of theirs and holds words is the headings: each must be the column it stands over.
      if (!rowOf.some(Boolean) && !at.students.some(s => foldName(s.displayName) === foldName(r[0])) && values[i].some(x => x && parseCell(x).kind === "invalid")) {
        for (const [j, x] of values[i].entries()) {
          const col = columns[at.column + j], known = headings(col, at.column + j);
          const over = values.some((v, k) => k !== i && v[j]);
          if (x ? !known.includes(foldName(x)) : over && width > 1) out.problems.push("السطر " + (i + 1) + ": عنوان العمود «" + (x.slice(0, 40) || "فارغ") + "» لا يطابق «" + name(col) + "»");
        }
        headed = true;
        rowOf.push(null);
        continue;
      }
      // Headings again under the students: a second table, whose columns may stand in another order.
      if (values[i].some((x, j) => x && columns.some((col, k) => k !== at.column + j && headings(col, k).includes(foldName(x))) && !headings(columns[at.column + j], at.column + j).includes(foldName(x)))) {
        out.problems.push("السطر " + (i + 1) + ": عناوين جدول ثانٍ بترتيب آخر. الصق كل جدول وحده");
        return out;
      }
      const same = r[0] ? at.students.filter(s => foldName(s.displayName) === foldName(r[0])) : [];
      const why = !r[0] ? (values[i].some(Boolean) ? "السطر " + (i + 1) + ": علامات بلا اسم" : "")
        : !same.length ? "«" + r[0] + "»: لا يوجد طالب بهذا الاسم في هذا الصف"
        : same.length > 1 ? "«" + r[0] + "»: في الصف أكثر من طالب بهذا الاسم"
        : (times.get(foldName(r[0])) || 0) > 1 ? "«" + r[0] + "»: ورد أكثر من مرة"
        : !at.open(same[0]) ? same[0].displayName + ": لا يتعلّم هذا الموضوع" : "";
      if (why) out.skipped.push(why);
      rowOf.push(why || !same.length ? null : same[0]);
    }
  } else {
    if (at.filtered && block.length > 1) { out.problems.push("الجدول لا يعرض كل الطلاب («الناقص فقط»)، فلا يُعرف لمن كل سطر. أطفئه، أو انسخ عمود الأسماء مع العلامات"); return out; }
    if (at.partial && block.some(r => !r.some(Boolean))) { out.problems.push("في المنسوخ أسطر فارغة، والجدول لا يعرض من لا يتعلّم الموضوع، فقد لا يقابل كل سطر طالبه. اختر «كل طلاب الصف»، أو انسخ عمود الأسماء مع العلامات"); return out; }
    const start = at.rows.findIndex(s => s.userId === at.studentId);
    for (const [i, r] of block.entries()) {
      const s = start < 0 ? undefined : at.rows[start + i];
      if (!s && r.some(Boolean)) { out.problems.push("أسطر المنسوخ: " + block.length + "، والطلاب من هنا إلى آخر الجدول: " + (at.rows.length - Math.max(start, 0))); return out; }
      rowOf.push(s || null);
    }
  }

  // A magen is written beside its grade: a value after a questionnaire that has one may be either, unless the headings said so.
  const magen = !headed && columns.slice(at.column, at.column + width - 1).find(col => col.kind === "questionnaire" && col.hasMagen);
  if (magen) out.problems.push("«" + name(magen) + "» لها مجين، فلا يُعرف هل العمود التالي مجينها أم علامة أخرى. الصق كل عمود وحده، أو انسخ عمود الأسماء وسطر العناوين معه");

  const next: Record<string, string> = { ...drafts };
  const touched: BagrutStudent[] = [], put: { key: string; magenKey: string; s: BagrutStudent; q: string; where: string }[] = [];
  for (const [i, s] of rowOf.entries()) {
    if (!s) continue;
    for (const [j, value] of values[i].entries()) {
      if (!value) continue;
      const col = columns[at.column + j], where = s.displayName + " · " + name(col);
      if (col.kind !== "questionnaire") { out.problems.push(where + ": يُحسب ولا يُكتب"); continue; }
      if (!at.open(s)) { out.problems.push(s.displayName + ": لا يتعلّم هذا الموضوع"); break; }
      const cell = entryCell(c, s.record, col.key), read = parseCell(value);
      if (read.kind === "invalid" || (at.field === "magen" && read.kind !== "grade")) { out.problems.push(where + ": «" + value.slice(0, 40) + "» ليست علامة 0–100" + (at.field === "exam" ? " ولا كلمة حالة" : "")); continue; }
      if (at.field === "magen" && !col.hasMagen) { out.problems.push(where + ": لا مجين لهذه الاستمارة"); continue; }
      if (!cell.editable) { (byName ? out.skipped : out.problems).push(where + ": فيها أكثر من محاولة؛ تُعدَّل من بطاقة الطالب"); continue; }
      const key = draftKey(s.userId, col.key, at.field), shown = at.field === "exam" ? cell.shown : cell.magenShown;
      const now = cell.attempt, counted = now !== null && (now.status === "graded" || now.status === "appeal");
      if (!touched.includes(s)) touched.push(s);
      if (!out.sample.some(x => x.name === name(col))) out.sample.push({ name: name(col), student: s.displayName, value });
      // the same MEANING as what is stored («80» over an appeal's 80, two words of one status) is nothing to save
      const same = read.kind === "grade" ? (at.field === "exam" ? counted && now.exam === read.value : now !== null && now.magen === read.value) : read.kind === "status" && (now ? now.status : "not_taken") === read.status;
      if (same) { delete next[key]; out.unchanged++; continue; }
      next[key] = read.kind === "grade" ? String(read.value) : value; out.cells++;
      if (shown) out.replaced++;
      const magenKey = draftKey(s.userId, col.key, "magen");
      put.push({ key, magenKey, s, q: col.key, where });
      if (at.field === "exam" && read.kind === "status" && cell.magenShown && !Object.prototype.hasOwnProperty.call(next, magenKey)) out.magens.push(where + ": مجين " + cell.magenShown);
    }
  }
  // What the table itself would refuse to save (a magen beside «absent») is not pasted.
  for (const x of put) {
    const { invalid } = studentDraft(c, x.s.userId, x.s.record, next, [x.q]);
    if (invalid.length) out.problems.push(x.where + (studentDraft(c, x.s.userId, x.s.record, drafts, [x.q]).invalid.length ? ": في هذه الاستمارة خانة غير صالحة؛ صحّحها أولًا" : ": مجين بجانب كلمة حالة غير مقبول"));
  }
  if (out.problems.length) return { ...out, cells: 0, replaced: 0, unchanged: 0, magens: [], sample: [] };
  if (!out.cells && !out.unchanged) return { ...out, problems: ["لا علامة لطالب من هذا الصف في المنسوخ"] };
  return { ...out, drafts: next, students: touched.length, first: touched[0].displayName, last: touched[touched.length - 1].displayName };
}

// ── What is missing, and the order of the students ────────────────────────────────────────────────────────────────────────────────
/** How many cells of these subjects the student has nothing stored in. A status word (absent, blocked …) is recorded, not missing. */
export function missingCells(c: CompiledRules, s: BagrutStudent, subjectIds: readonly string[]): number {
  const keys = new Set(subjectIds.filter(id => entryTakes(c, s.record, id)).flatMap(id => sheetColumns(c, id)).flatMap(col => (col.kind === "questionnaire" ? [col.key] : [])));
  return [...keys].filter(key => { const cell = entryCell(c, s.record, key); return cell.editable && !cell.shown; }).length;
}

export type SortBy = "list" | "name" | "status" | "missing" | "low" | "high";
/**
 * The students in the order asked for, always by what is STORED: a row never moves while something is typed in it. Equal students keep
 * the class's own order; one with no final yet is after every student who has one, whichever way the finals are ordered.
 */
export function sortStudents(c: CompiledRules | null, students: readonly BagrutStudent[], by: SortBy, subjectIds: readonly string[]): BagrutStudent[] {
  if (by === "name") return [...students].sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
  const rank = (s: BagrutStudent): number => {
    if (by === "status") { const at = s.results ? SECTION_ORDER.indexOf(s.results.certificate.status) : -1; return at < 0 ? SECTION_ORDER.length : at; }
    if (!c) return 0;
    if (by === "missing") return -missingCells(c, s, subjectIds);
    if ((by === "low" || by === "high") && subjectIds.length === 1) {
      const { result } = subjectCell(c, s.record.grades as StudentGrades, subjectIds[0]);
      return result.state !== "final" || result.final === null ? Infinity : by === "low" ? result.final : -result.final;
    }
    return 0;
  };
  return students.map(s => ({ s, r: rank(s) })).sort((a, b) => (a.r === b.r ? 0 : a.r - b.r)).map(x => x.s);
}

// ── Undo ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The steps of the unsaved cells. They lead to ONE state of the drafts (`at`): when the drafts are any other (a save took cells out, the
 * page started another class) the steps no longer apply, so undo never brings back a cell that was saved.
 */
export type Steps = { at: Drafts | null; past: readonly Drafts[]; future: readonly Drafts[] };
export const NO_STEPS: Steps = { at: null, past: [], future: [] };
const STEPS_MAX = 100;
const live = (steps: Steps, now: Drafts): Steps => (steps.at === now ? steps : NO_STEPS);
/** `joined`: the change goes on typing in the same cell, so it is part of the step before it. */
export function stepTo(steps: Steps, now: Drafts, next: Drafts, joined = false): Steps {
  const s = live(steps, now), before = s.past[s.past.length - 1];
  if (joined && before && !changedKeys(before, next).length) return { at: next, past: s.past.slice(0, -1), future: [] };   // back to what it was
  return { at: next, past: joined && s.past.length ? s.past : [...s.past, now].slice(-STEPS_MAX), future: [] };
}
export function undoStep(steps: Steps, now: Drafts): Steps | null {
  const s = live(steps, now), at = s.past[s.past.length - 1];
  return at ? { at, past: s.past.slice(0, -1), future: [now, ...s.future] } : null;
}
export function redoStep(steps: Steps, now: Drafts): Steps | null {
  const s = live(steps, now), at = s.future[0];
  return at ? { at, past: [...s.past, now], future: s.future.slice(1) } : null;
}
/** The cells two states of the drafts differ in. */
export const changedKeys = (a: Drafts, b: Drafts): string[] => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]);

// ── The arrows ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Whether ← / → leaves the cell: always when it is empty or wholly selected (as it is on arriving), else only from the edge the arrow
 * points at — inside a number or a word it still moves the caret. An Arabic or Hebrew word begins at its right edge.
 */
export function arrowLeaves(arrow: "ArrowLeft" | "ArrowRight", value: string, from: number | null, to: number | null): boolean {
  if (!value || from === null || to === null || (from === 0 && to === value.length)) return true;
  if (from !== to) return false;
  const rtl = /[\u0590-\u08ff]/.test(value);
  return from === ((arrow === "ArrowLeft") === rtl ? value.length : 0);
}

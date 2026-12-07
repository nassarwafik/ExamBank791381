// BGR4 — «بجروتي+»: reading a class WORKBOOK for the Excel import (docs/enterprise-bagrut-bgr-plan.md §6.2, §6.3).
//
// Input: the grid of a workbook (every sheet's cells with value, formula text and error — src/reports/xlsxRead.ts readXlsxWorkbook)
// and a cohort's compiled rules. Output: what each column is, each student's RAW component grades, and a report of everything in
// the workbook that must not be imported silently.
//
// Pure and deterministic, compiled into the shared server build: the browser shows this report at once from the file the coordinator
// picked, and the API computes it again from the same code — the API's report is the authoritative one.
//
// THE RULES OF THE READING
//   • Only RAW component grades are imported. A computed «final» column is read to be COMPARED with the engine, never imported.
//   • Columns are matched by the header's Ministry code or by its text (the questionnaire's label, or a header the rule set names) —
//     never by position. A column this cannot identify is reported and not imported; nothing is guessed.
//   • A cell is a grade only when it is an integer 0..100. «חסם» and «חשד» are statuses. Anything else in a grade cell is reported
//     and not imported. A BLANK cell is nothing at all: never a zero.
//   • The workbook's formulas are inspected, not trusted: a final that reads another subject's column, a broken reference, weights
//     that are not the rules', a blank treated as zero — each is a finding, with the cells it touches.
//
// What needs the platform (does an identity number match a student of the cohort? is it twice in the file?) is the SERVER's part
// (api/src/lib/bagrut/import.js); this file never sees a student account.

import { subjectResult, type Attempt, type StudentGrades } from "../engine/grades";
import { parseManualEstimate, type ManualEstimate } from "../engine/certificate";
import { PERMILLE, type CompiledRules } from "../engine/rules";

export type GridCell = Readonly<{ v?: string | number; f?: string; e?: string }>;
export type GridSheet = Readonly<{ name: string; merges: readonly string[]; cells: Readonly<Record<string, GridCell>> }>;
export type WorkbookGrid = Readonly<{ sheets: readonly GridSheet[] }>;

/** The words of the school workbook's own layout (Hebrew): data of the format, not of a subject. */
export const WORKBOOK_WORDS = Object.freeze({ name: "שם התלמיד", identity: "ת.ז", number: "מס'", className: "כיתה", estimate: "מיפוי זכאות" });
export const STATUS_BY_TEXT: Readonly<Record<string, "blocked" | "suspected">> = Object.freeze({ "חסם": "blocked", "חשד": "suspected" });
export const GRID_LIMITS = Object.freeze({ sheets: 40, cells: 200_000, rows: 5000, columns: 500, text: 400 });

export type ColumnRole =
  | Readonly<{ kind: "number" | "identity" | "name" | "class" | "estimate" }>
  | Readonly<{ kind: "questionnaire"; questionnaire: string }>
  | Readonly<{ kind: "final"; subjectId: string | null }>
  | Readonly<{ kind: "unknown"; hasValues: boolean }>;
export type SheetColumn = Readonly<{ col: string; header: string; role: ColumnRole; weight: number | string | null }>;

export type FindingKind =
  | "sheetWithoutHeader" | "titleNamesOtherClass" | "unknownColumn" | "ambiguousColumn" | "duplicateColumn" | "weightsRowDiffers"
  | "finalColumnUnknown" | "unrecognisedFormula" | "formulaWithoutValue" | "crossSubjectReference" | "brokenReference" | "formulaWeightsDiffer"
  | "blankTreatedAsZero" | "textStatus" | "unknownTextInGradeCell" | "gradeNotAnInteger" | "gradeOutOfRange" | "errorInGradeCell" | "classColumnDiffers" | "estimateUnknown";
/** `blocksCell` — the cells named are NOT imported. Every other finding is a report: the raw grades beside it are still imported. */
export type Finding = Readonly<{ kind: FindingKind; sheet: string; column?: string; cells: readonly string[]; subjectId?: string; questionnaire?: string; blocksCell: boolean; detail?: Readonly<Record<string, string | number | readonly string[]>> }>;

export type RowValue = Readonly<{ status: "graded"; exam: number } | { status: "blocked" | "suspected" }>;
export type WorkbookRow = Readonly<{
  sheet: string; sheetIndex: number; row: number;
  /** The identity cell as written (a number cell as its digits). Normalising and matching it is the server's. */
  identityText: string;
  name: string;
  className: string | null;
  estimate: ManualEstimate | null;
  values: Readonly<Record<string, RowValue>>;
}>;
export type FinalDifference = Readonly<{ sheet: string; cell: string; row: number; subjectId: string; shown: number | string | null; engine: number | "incomplete" | "needsDecision" | "invalid"; reasons: readonly string[] }>;
export type SheetReading = Readonly<{ name: string; titleCell: string | null; titleText: string | null; weightsRow: number | null; headerRow: number; firstDataRow: number; lastDataRow: number; columns: readonly SheetColumn[] }>;
export type WorkbookAnalysis = Readonly<{ sheets: readonly SheetReading[]; rows: readonly WorkbookRow[]; findings: readonly Finding[]; differences: readonly FinalDifference[]; finals: number }>;

const collapse = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
/** A header compared without its spacing and punctuation: letters and digits only. */
const textKey = (s: string) => s.normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
const columnNumber = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const splitRef = (ref: string) => { const m = /^([A-Z]{1,3})(\d+)$/.exec(ref); return m ? { col: m[1], row: Number(m[2]) } : null; };

/** The problems of a grid received from a client (its shape is not trusted): [] when it can be analysed. */
export function gridProblems(input: unknown): string[] {
  if (!input || typeof input !== "object" || !Array.isArray((input as { sheets?: unknown }).sheets)) return ["GRID_NOT_A_WORKBOOK"];
  const sheets = (input as { sheets: unknown[] }).sheets;
  if (!sheets.length || sheets.length > GRID_LIMITS.sheets) return ["GRID_SHEETS"];
  let total = 0;
  const names = new Set<string>();
  for (const sheet of sheets) {
    const s = sheet as { name?: unknown; merges?: unknown; cells?: unknown };
    if (!s || typeof s !== "object" || typeof s.name !== "string" || !s.name || s.name.length > 80 || names.has(s.name)) return ["GRID_SHEET_NAME"];
    names.add(s.name);
    if (!Array.isArray(s.merges) || s.merges.length > 2000 || s.merges.some(m => typeof m !== "string" || !/^[A-Z]{1,3}\d+:[A-Z]{1,3}\d+$/.test(m))) return ["GRID_MERGES"];
    if (!s.cells || typeof s.cells !== "object" || Array.isArray(s.cells)) return ["GRID_CELLS"];
    for (const [ref, cell] of Object.entries(s.cells as Record<string, unknown>)) {
      const at = splitRef(ref);
      if (!at || at.row < 1 || at.row > GRID_LIMITS.rows || columnNumber(at.col) > GRID_LIMITS.columns || ++total > GRID_LIMITS.cells) return ["GRID_BOUNDS"];
      const c = cell as { v?: unknown; f?: unknown; e?: unknown };
      if (!c || typeof c !== "object" || Array.isArray(c)) return ["GRID_CELL"];
      if (c.v !== undefined && !(typeof c.v === "number" && Number.isFinite(c.v)) && !(typeof c.v === "string" && c.v.length <= GRID_LIMITS.text)) return ["GRID_CELL"];
      if (c.f !== undefined && !(typeof c.f === "string" && c.f.length <= GRID_LIMITS.text)) return ["GRID_CELL"];
      if (c.e !== undefined && !(typeof c.e === "string" && c.e.length <= 40)) return ["GRID_CELL"];
    }
  }
  return [];
}

type Term = { col: string; weightPermille: number };
type ParsedFormula = { kind: "weighted"; terms: Term[] } | { kind: "broken" } | { kind: "unrecognised" };
const NUMBER = "(\\d+(?:\\.\\d+)?)", REF = "([A-Z]{1,3})(\\d+)";
/** A final's formula: ROUND(ref × weight + …, 0), every reference on the formula's own row. Anything else is not understood. */
export function parseFinalFormula(text: string, row: number): ParsedFormula {
  const formula = text.replace(/\s+/g, "").replace(/^=/, "");
  if (formula.includes("#REF!")) return { kind: "broken" };
  const m = /^ROUND\((.+),0\)$/i.exec(formula);
  if (!m) return { kind: "unrecognised" };
  const terms: Term[] = [];
  for (const part of m[1].split("+")) {
    const a = new RegExp("^" + REF + "\\*" + NUMBER + "$").exec(part), b = new RegExp("^" + NUMBER + "\\*" + REF + "$").exec(part);
    const col = a ? a[1] : b ? b[2] : "", at = a ? Number(a[2]) : b ? Number(b[3]) : -1, weight = a ? a[3] : b ? b[1] : "";
    if (!col || at !== row) return { kind: "unrecognised" };
    // «0.175» → 175 per mille, exactly: digits are moved, nothing is multiplied in floating point.
    const [whole, fraction = ""] = weight.split(".");
    if (fraction.length > 3 && /[1-9]/.test(fraction.slice(3))) return { kind: "unrecognised" };
    terms.push({ col, weightPermille: Number(whole) * PERMILLE + Number((fraction + "000").slice(0, 3)) });
  }
  return { kind: "weighted", terms };
}
/** A weights-row cell as per mille: 0.35 (or 35, when the cell is typed as a percentage) → 350; anything else → null. */
function weightPermilleOf(value: unknown): number | null {
  if (typeof value !== "number" || !(value > 0)) return null;
  const scaled = value <= 1 ? value * PERMILLE : value <= 100 ? value * 10 : NaN;
  const rounded = Math.round(scaled);
  return Number.isFinite(scaled) && Math.abs(scaled - rounded) < 1e-6 ? rounded : null;
}

export function analyzeWorkbook(grid: WorkbookGrid, c: CompiledRules): WorkbookAnalysis {
  const findings: Finding[] = [], rows: WorkbookRow[] = [], differences: FinalDifference[] = [], sheets: SheetReading[] = [];
  let finals = 0;
  // Which questionnaire a header names: by a Ministry code in it, else by its text.
  const byCode = new Map<string, string[]>(), byText = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, key: string, questionnaire: string) => { if (key) map.set(key, [...new Set([...(map.get(key) || []), questionnaire])]); };
  for (const q of c.rules.questionnaires) {
    for (const code of q.codes) add(byCode, code, q.key);
    for (const text of [q.labels.he, q.labels.ar || "", ...(q.headers || [])]) add(byText, textKey(text), q.key);
  }
  const subjectsOf = new Map<string, string[]>();   // questionnaire → the subjects it is a component of
  for (const s of c.rules.subjects) for (const part of s.components) if ("questionnaire" in part) subjectsOf.set(part.questionnaire, [...(subjectsOf.get(part.questionnaire) || []), s.subjectId]);
  // BGR14 — two levels of one subject may share questionnaires (Computer Science 3 units is 899371 + 899373; 5 units is the same two
  // and 899271). A tie in the vote is settled by what the formula READ: the one subject all of whose questionnaires it read and that
  // has the fewest of them (3 units, when 899271 is not read). Anything else stays undecided — reported, never guessed.
  const questionnairesOfSubject = new Map(c.rules.subjects.map(s => [s.subjectId, s.components.flatMap(part => ("questionnaire" in part ? [part.questionnaire] : []))]));
  const decide = (votes: Map<string, number>, read: Set<string>): string | null => {
    const ranked = [...votes].sort((a, b) => b[1] - a[1]);
    if (!ranked.length) return null;
    if (ranked.length === 1 || ranked[0][1] > ranked[1][1]) return ranked[0][0];
    const tied = ranked.filter(([, n]) => n === ranked[0][1]).map(([id]) => id)
      .filter(id => { const own = questionnairesOfSubject.get(id) || []; return own.length > 0 && own.every(q => read.has(q)); });
    const size = (id: string) => (questionnairesOfSubject.get(id) || []).length;
    const fewest = Math.min(...tied.map(size));
    const best = tied.filter(id => size(id) === fewest);
    return best.length === 1 ? best[0] : null;
  };

  grid.sheets.forEach((sheet, sheetIndex) => {
    const cells = sheet.cells;
    const finding = (kind: FindingKind, extra: Partial<Finding> = {}) => { findings.push({ kind, sheet: sheet.name, cells: [], blocksCell: false, ...extra }); };
    const refs = Object.keys(cells).map(ref => ({ ref, ...splitRef(ref)! })).filter(x => x.col);
    const header = refs.filter(x => collapse(cells[x.ref].v).includes(WORKBOOK_WORDS.name)).sort((a, b) => a.row - b.row)[0];
    if (!header) { if (refs.some(x => typeof cells[x.ref].v === "number")) finding("sheetWithoutHeader"); return; }
    const headerRow = header.row;
    const columnsAt = (row: number) => refs.filter(x => x.row === row).sort((a, b) => columnNumber(a.col) - columnNumber(b.col));
    // The weights row: the nearest row above the header with several weights in it.
    let weightsRow: number | null = null;
    for (let r = headerRow - 1; r >= 1 && weightsRow === null; r--) if (columnsAt(r).filter(x => weightPermilleOf(cells[x.ref].v) !== null).length >= 3) weightsRow = r;
    // The title: the first text above the weights / header rows that sits in a merged range.
    const mergedStarts = new Set(sheet.merges.map(m => m.split(":")[0]));
    const title = refs.filter(x => x.row < (weightsRow ?? headerRow) && mergedStarts.has(x.ref) && collapse(cells[x.ref].v)).sort((a, b) => a.row - b.row)[0] || null;
    const titleText = title ? collapse(cells[title.ref].v) : null;
    if (titleText !== null && !textKey(titleText).startsWith(textKey(sheet.name))) finding("titleNamesOtherClass", { cells: [title!.ref], detail: { title: titleText, sheet: sheet.name } });

    const dataRows = [...new Set(refs.filter(x => x.row > headerRow).map(x => x.row))].sort((a, b) => a - b);
    // A COMPUTED column: most of its filled cells are formulas (one stray formula in a grade column does not make it a final).
    const isFormulaColumn = (col: string) => {
      const filled = dataRows.filter(r => cells[col + r] !== undefined);
      return filled.length > 0 && filled.filter(r => cells[col + r].f !== undefined).length * 2 > filled.length;
    };
    const roleOfHeader = (col: string, text: string): ColumnRole => {
      if (text.includes(WORKBOOK_WORDS.name)) return { kind: "name" };
      if (text.startsWith(WORKBOOK_WORDS.identity)) return { kind: "identity" };
      if (text.startsWith(WORKBOOK_WORDS.number)) return { kind: "number" };
      if (text === WORKBOOK_WORDS.className) return { kind: "class" };
      if (text.startsWith(WORKBOOK_WORDS.estimate)) return { kind: "estimate" };
      if (isFormulaColumn(col)) return { kind: "final", subjectId: null };
      const codes = [...new Set((text.match(/\d{3,8}/g) || []).flatMap(code => byCode.get(code) || []))];
      const named = codes.length ? codes : byText.get(textKey(text)) || [];
      if (named.length === 1) return { kind: "questionnaire", questionnaire: named[0] };
      if (named.length > 1) finding("ambiguousColumn", { column: col, cells: [col + headerRow], detail: { header: text, questionnaires: named } });
      return { kind: "unknown", hasValues: dataRows.some(r => cells[col + r] !== undefined) };
    };
    const columns: SheetColumn[] = columnsAt(headerRow).map(x => {
      const text = collapse(cells[x.ref].v);
      const weightCell = weightsRow !== null ? cells[x.col + weightsRow] : undefined;
      return { col: x.col, header: text, role: roleOfHeader(x.col, text), weight: weightCell && weightCell.v !== undefined ? (typeof weightCell.v === "number" ? weightCell.v : collapse(weightCell.v)) : null };
    });
    const roleOf = new Map(columns.map(col => [col.col, col.role]));
    const questionnaireAt = (col: string) => { const r = roleOf.get(col); return r && r.kind === "questionnaire" ? r.questionnaire : null; };
    const seenQuestionnaires = new Map<string, string>();
    for (const col of columns) {
      if (col.role.kind === "questionnaire") {
        if (seenQuestionnaires.has(col.role.questionnaire)) finding("duplicateColumn", { column: col.col, cells: [col.col + headerRow], questionnaire: col.role.questionnaire, detail: { first: seenQuestionnaires.get(col.role.questionnaire)! } });
        else seenQuestionnaires.set(col.role.questionnaire, col.col);
      }
      if (col.role.kind === "unknown") finding("unknownColumn", { column: col.col, cells: [col.col + headerRow], detail: { header: col.header, hasValues: col.role.hasValues ? "yes" : "no" } });
    }
    const only = (kind: ColumnRole["kind"]) => columns.find(col => col.role.kind === kind)?.col || null;
    const identityCol = only("identity"), nameCol = only("name"), classCol = only("class"), estimateCol = only("estimate");
    const studentRows = dataRows.filter(r => (identityCol && cells[identityCol + r]) || (nameCol && cells[nameCol + r]));

    // The final columns: which subject each computes, from what its formulas read — and what is wrong with them.
    const finalColumns = columns.filter(col => col.role.kind === "final");
    const finalSubject = new Map<string, string | null>();
    const parsedAt = new Map<string, ParsedFormula>();
    // A final may read another final (Arabic 5 units reads the final of Arabic 3 units): resolve the plain ones first.
    for (const pass of [0, 1]) for (const col of finalColumns) {
      if (finalSubject.get(col.col)) continue;
      const votes = new Map<string, number>(), read = new Set<string>();
      for (const r of studentRows) {
        const cell = cells[col.col + r];
        if (!cell || cell.f === undefined) continue;
        const parsed = parsedAt.get(col.col + r) || parseFinalFormula(cell.f, r);
        parsedAt.set(col.col + r, parsed);
        if (parsed.kind !== "weighted") continue;
        for (const term of parsed.terms) {
          const q = questionnaireAt(term.col), sourceSubject = finalSubject.get(term.col) || null;
          if (q) read.add(q);
          const candidates = q ? subjectsOf.get(q) || [] : sourceSubject ? c.rules.subjects.filter(s => s.components.some(part => "fromSubject" in part && part.fromSubject === sourceSubject)).map(s => s.subjectId) : [];
          for (const id of candidates) votes.set(id, (votes.get(id) || 0) + 1);
        }
      }
      // A subject that is built on another is preferred over that other one when the formula reads the other's final column.
      const best = decide(votes, read);
      if (best || pass === 1) finalSubject.set(col.col, best);
    }
    // A broken formula votes for nothing by itself: the columns it still reads decide (the Arabic final with one deleted reference).
    for (const col of finalColumns) {
      if (finalSubject.get(col.col)) continue;
      const votes = new Map<string, number>(), read = new Set<string>();
      for (const r of studentRows) {
        const cell = cells[col.col + r];
        if (!cell || cell.f === undefined) continue;
        for (const m of cell.f.matchAll(/([A-Z]{1,3})(\d+)/g)) { const q = questionnaireAt(m[1]); if (q) read.add(q); for (const id of (q ? subjectsOf.get(q) || [] : [])) votes.set(id, (votes.get(id) || 0) + 1); }
      }
      finalSubject.set(col.col, decide(votes, read));
    }
    // …and a final that reads a final resolved only now (Arabic 5 units over the broken Arabic final).
    for (const col of finalColumns) {
      if (finalSubject.get(col.col)) continue;
      const sources = new Set<string>();
      for (const r of studentRows) { const cell = cells[col.col + r]; if (cell && cell.f !== undefined) for (const m of cell.f.matchAll(/([A-Z]{1,3})(\d+)/g)) { const s = finalSubject.get(m[1]); if (s) sources.add(s); } }
      const built = c.rules.subjects.filter(s => s.components.some(part => "fromSubject" in part && sources.has(part.fromSubject))).map(s => s.subjectId);
      if (built.length === 1) finalSubject.set(col.col, built[0]);
    }
    const resolvedColumns: SheetColumn[] = columns.map(col => (col.role.kind === "final" ? { ...col, role: { kind: "final", subjectId: finalSubject.get(col.col) || null } } : col));

    const columnReasons = new Map<string, Set<string>>();   // per final CELL: why the workbook's number is not the engine's
    const reason = (cell: string, why: string) => { if (!columnReasons.has(cell)) columnReasons.set(cell, new Set()); columnReasons.get(cell)!.add(why); };
    for (const col of finalColumns) {
      const subjectId = finalSubject.get(col.col) || null;
      const formulaCells = studentRows.filter(r => cells[col.col + r] && cells[col.col + r].f !== undefined).map(r => col.col + r);
      if (!subjectId) { finding("finalColumnUnknown", { column: col.col, cells: formulaCells, detail: { header: col.header } }); continue; }
      const subject = c.subject.get(subjectId)!;
      const weightOf = new Map<string, number>();   // the rule's weight of each column that IS a component of the subject
      for (const other of resolvedColumns) {
        const part = subject.components.find(p => ("questionnaire" in p ? other.role.kind === "questionnaire" && other.role.questionnaire === p.questionnaire : other.role.kind === "final" && other.role.subjectId === p.fromSubject));
        if (part) weightOf.set(other.col, part.weightPermille);
      }
      const cross: string[] = [], broken: string[] = [], weights: string[] = [], unrecognised: string[] = [], blanks: string[] = [], noValue: string[] = [];
      for (const r of studentRows) {
        const ref = col.col + r, cell = cells[ref];
        if (!cell || cell.f === undefined) continue;
        const parsed = parsedAt.get(ref) || parseFinalFormula(cell.f, r);
        if (cell.v === undefined && cell.e === undefined) noValue.push(ref);
        if (parsed.kind === "broken") { broken.push(ref); reason(ref, "brokenReference"); continue; }
        if (parsed.kind === "unrecognised") { unrecognised.push(ref); reason(ref, "unrecognisedFormula"); continue; }
        if (parsed.terms.some(t => !weightOf.has(t.col))) { cross.push(ref); reason(ref, "crossSubjectReference"); }
        const used = new Map(parsed.terms.filter(t => weightOf.has(t.col)).map(t => [t.col, t.weightPermille]));
        if (used.size !== weightOf.size || [...used].some(([c2, w]) => weightOf.get(c2) !== w) || subject.components.length !== weightOf.size) { weights.push(ref); reason(ref, "formulaWeightsDiffer"); }
      }
      // What the formula READS on its row, whatever it then shows (a number, or an error from a text or a broken reference): a blank
      // it would count as zero, a text, an error.
      for (const r of studentRows) {
        const ref = col.col + r, cell = cells[ref];
        if (!cell || cell.f === undefined) continue;
        const read = [...cell.f.matchAll(/([A-Z]{1,3})(\d+)/g)].filter(m => Number(m[2]) === r).map(m => cells[m[1] + r]);
        if (read.some(x => x === undefined)) { blanks.push(ref); reason(ref, "blankTreatedAsZero"); }
        if (read.some(x => typeof x?.v === "string")) reason(ref, "textInGradeCell");
        if (read.some(x => x?.e !== undefined)) reason(ref, "dependsOnError");
      }
      const at = (kind: FindingKind, list: string[]) => { if (list.length) finding(kind, { column: col.col, cells: list, subjectId }); };
      at("crossSubjectReference", cross); at("brokenReference", broken); at("formulaWeightsDiffer", weights); at("unrecognisedFormula", unrecognised); at("blankTreatedAsZero", blanks); at("formulaWithoutValue", noValue);
    }
    // The weights row against the rules: a number that is the weight of that questionnaire in no subject, or a text where a number belongs.
    if (weightsRow !== null) for (const col of resolvedColumns) {
      if (col.role.kind !== "questionnaire" || col.weight === null) continue;
      const allowed = c.rules.subjects.flatMap(s => s.components.filter(p => "questionnaire" in p && p.questionnaire === (col.role as { questionnaire: string }).questionnaire).map(p => p.weightPermille));
      const written = weightPermilleOf(col.weight);
      if (written === null || !allowed.includes(written)) finding("weightsRowDiffers", { column: col.col, cells: [col.col + weightsRow], questionnaire: col.role.questionnaire, detail: { written: String(col.weight), rules: allowed.map(String) } });
    }

    // The students: raw grades and statuses only.
    for (const r of studentRows) {
      const values: Record<string, RowValue> = {};
      for (const col of resolvedColumns) {
        if (col.role.kind !== "questionnaire") continue;
        const ref = col.col + r, cell = cells[ref];
        if (!cell) continue;
        const q = col.role.questionnaire;
        const refuse = (kind: FindingKind) => finding(kind, { column: col.col, cells: [ref], questionnaire: q, blocksCell: true });
        if (cell.e !== undefined || cell.f !== undefined) refuse("errorInGradeCell");
        else if (typeof cell.v === "string") {
          const status = STATUS_BY_TEXT[collapse(cell.v)];
          if (status) { if (!(q in values)) values[q] = { status }; finding("textStatus", { column: col.col, cells: [ref], questionnaire: q, detail: { status } }); }
          else refuse("unknownTextInGradeCell");
        } else if (typeof cell.v === "number") {
          if (!Number.isInteger(cell.v)) refuse("gradeNotAnInteger");
          else if (cell.v < 0 || cell.v > 100) refuse("gradeOutOfRange");
          else if (!(q in values)) values[q] = { status: "graded", exam: cell.v };
        }
      }
      const text = (col: string | null) => { const cell = col ? cells[col + r] : undefined; return cell && cell.v !== undefined ? collapse(String(cell.v)) : ""; };
      const estimateText = text(estimateCol);
      const estimate = parseManualEstimate(estimateText);
      if (estimateText && estimate === null) finding("estimateUnknown", { column: estimateCol!, cells: [estimateCol + String(r)] });
      const className = classCol ? text(classCol) || null : null;
      if (className !== null && textKey(className) !== textKey(sheet.name)) finding("classColumnDiffers", { column: classCol!, cells: [classCol + String(r)], detail: { written: className, sheet: sheet.name } });
      rows.push({ sheet: sheet.name, sheetIndex, row: r, identityText: text(identityCol), name: text(nameCol), className, estimate, values });

      // The workbook's finals against the engine's, for this student.
      const grades: StudentGrades = Object.fromEntries(Object.entries(values).map(([q, v]) => [q, [{ attemptId: "wb", status: v.status, ...(v.status === "graded" ? { exam: v.exam } : {}) } as Attempt]]));
      for (const col of finalColumns) {
        const ref = col.col + r, cell = cells[ref], subjectId = finalSubject.get(col.col) || null;
        if (!cell || cell.f === undefined || !subjectId) continue;
        finals++;
        const result = subjectResult(c, subjectId, grades);
        const shown = cell.e !== undefined ? cell.e : cell.v !== undefined ? cell.v : null;
        if (result.state === "final" && result.final === shown) continue;
        differences.push({ sheet: sheet.name, cell: ref, row: r, subjectId, shown, engine: result.state === "final" ? result.final! : result.state, reasons: [...(columnReasons.get(ref) || [])].sort() });
      }
    }
    sheets.push({ name: sheet.name, titleCell: title ? title.ref : null, titleText, weightsRow, headerRow, firstDataRow: studentRows[0] ?? headerRow + 1, lastDataRow: studentRows[studentRows.length - 1] ?? headerRow, columns: resolvedColumns });
  });
  return { sheets, rows, findings, differences, finals };
}

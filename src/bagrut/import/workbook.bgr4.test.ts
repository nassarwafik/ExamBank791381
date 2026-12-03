// BGR4 — «بجروتي+»: the workbook analysis (src/bagrut/import/workbook.ts) against the synthetic class workbook. It must find, from
// the workbook alone, what the hand-written column annotations say each column is; read exactly the raw grades the expected results
// start from; and REPORT every planted defect — never import one silently (docs/enterprise-bagrut-bgr-plan.md §6.3, §12).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeWorkbook, gridProblems, parseFinalFormula, type WorkbookGrid, type GridCell } from "./workbook";
import { compileRuleSet } from "../engine/rules";
import { SEED_RULE_SET } from "../seedRuleSet";
import { readXlsxWorkbook } from "../../reports/xlsxRead";

const DIR = join(import.meta.dirname, "..", "..", "..", "api", "tests", "fixtures", "bagrut");
const read = <T,>(name: string) => JSON.parse(readFileSync(join(DIR, name), "utf8")) as T;
type ModelCell = { s?: string; n?: number; f?: string; e?: string };
const model = read<{ sheets: { name: string; merges: string[]; cells: Record<string, ModelCell> }[] }>("workbook-model.json");
const annotations = read<{ sheets: { name: string; headerRow: number; weightsRow: number; titleCell: string; firstDataRow: number; lastDataRow: number; columns: { col: string; role: string }[] }[] }>("workbook-columns.json");
const expected = read<{ students: { sheet: string; row: number; identity: string; name: string; estimate: string; grades: Record<string, number>; statuses: Record<string, string>; differences: { subject: string; cell: string; workbook: number | string; engine: number | string; reasons: string[] }[] }[]; plantedDefects: Record<string, unknown>[] }>("expected.json");
const grid: WorkbookGrid = { sheets: model.sheets.map(s => ({ name: s.name, merges: s.merges, cells: Object.fromEntries(Object.entries(s.cells).map(([ref, c]) => [ref, { ...(c.f !== undefined ? { f: c.f } : {}), ...(c.e !== undefined ? { e: c.e } : {}), ...(c.s !== undefined ? { v: c.s } : c.n !== undefined ? { v: c.n } : {}) } as GridCell])) })) };
const C = compileRuleSet(SEED_RULE_SET);
const analysis = analyzeWorkbook(grid, C);
const of = (kind: string, sheet?: string) => analysis.findings.filter(f => f.kind === kind && (!sheet || f.sheet === sheet));

describe("BGR4 — what each column is, found from the workbook alone", () => {
  it("every sheet with a header row is read; the README sheet is not a class", () => {
    expect(analysis.sheets.map(s => [s.name, s.headerRow, s.weightsRow, s.titleCell, s.firstDataRow, s.lastDataRow])).toEqual(annotations.sheets.map(s => [s.name, s.headerRow, s.weightsRow, s.titleCell, s.firstDataRow, s.lastDataRow]));
    expect(of("sheetWithoutHeader")).toEqual([]);
  });
  it("every column's role equals the hand-written annotation — by code or text, never by position", () => {
    for (const [i, sheet] of analysis.sheets.entries()) {
      const got = sheet.columns.map(c => [c.col, c.role.kind === "questionnaire" ? "q:" + c.role.questionnaire : c.role.kind === "final" ? "final:" + c.role.subjectId : c.role.kind]);
      const want = annotations.sheets[i].columns.map(c => [c.col, /^(q|final):/.test(c.role) ? c.role : ["number", "identity", "name", "class", "estimate"].includes(c.role) ? c.role : "unknown"]);
      expect([sheet.name, got]).toEqual([sheet.name, want]);
    }
    expect(of("ambiguousColumn")).toEqual([]);
    expect(of("duplicateColumn")).toEqual([]);
    expect(of("finalColumnUnknown")).toEqual([]);
    // A column that is none of these is REPORTED, with whether it holds values, and never imported.
    expect(of("unknownColumn").map(f => [f.sheet, f.column, f.detail!.hasValues])).toEqual([
      ["יב 01", "N", "yes"], ["יב 01", "AQ", "no"], ["יב 01", "AR", "no"], ["יב 01", "AW", "no"], ["יב 01", "AX", "no"],
      ["יב 02", "N", "yes"], ["יב 02", "S", "no"], ["יב 02", "T", "no"],
      ["יב 03", "O", "no"], ["יב 03", "P", "no"], ["יב 03", "AU", "no"]]);
  });
});

describe("BGR4 — the students' raw grades", () => {
  it("every student row, with exactly the grades and statuses the expected results start from", () => {
    expect(analysis.rows.map(r => r.sheet + "!" + r.row)).toEqual(expected.students.map(s => s.sheet + "!" + s.row));
    for (const [i, row] of analysis.rows.entries()) {
      const want = expected.students[i];
      const numbers = Object.fromEntries(Object.entries(row.values).filter(([, v]) => v.status === "graded").map(([k, v]) => [k, (v as { exam: number }).exam]).sort());
      const statuses = Object.fromEntries(Object.entries(row.values).filter(([, v]) => v.status !== "graded").map(([k, v]) => [k, v.status]).sort());
      expect({ at: row.sheet + "!" + row.row, identity: row.identityText, name: row.name, numbers, statuses }).toEqual({ at: want.sheet + "!" + want.row, identity: want.identity, name: want.name, numbers: want.grades, statuses: want.statuses });
    }
    expect(analysis.rows.map(r => r.estimate).filter(e => e === null)).toEqual([]);
    expect(of("estimateUnknown")).toEqual([]);
    expect(analysis.rows.filter(r => r.sheet === "יב 03").every(r => r.className === "יב 03")).toBe(true);
  });
  it("what is not a grade is refused cell by cell, and a blank is nothing — never a zero", () => {
    const cells: Record<string, GridCell> = {
      A1: { v: "ת.ז." }, B1: { v: "שם התלמיד" }, C1: { v: "x 899381" }, D1: { v: "y 899283" },
      A2: { v: 12345 }, B2: { v: "تلميذ" }, C2: { v: 101 }, D2: { v: 55.5 },
      A3: { v: "000000002" }, B3: { v: "تلميذ" }, C3: { v: "غائب" }, D3: { f: "1+1", v: 2 },
      A4: { v: "000000003" }, B4: { v: "تلميذ" }, D4: { v: 0 },
      A5: { v: "000000004" }, B5: { v: "تلميذ" }, C5: { v: -1 }, D5: { e: "#N/A" }
    };
    const a = analyzeWorkbook({ sheets: [{ name: "ورقة", merges: [], cells }] }, C);
    expect(a.rows.map(r => [r.identityText, r.values])).toEqual([["12345", {}], ["000000002", {}], ["000000003", { "cs.alt": { status: "graded", exam: 0 } }], ["000000004", {}]]);
    expect(a.findings.filter(f => f.blocksCell).map(f => [f.kind, f.cells[0]])).toEqual([["gradeOutOfRange", "C2"], ["gradeNotAnInteger", "D2"], ["unknownTextInGradeCell", "C3"], ["errorInGradeCell", "D3"], ["gradeOutOfRange", "C5"], ["errorInGradeCell", "D5"]]);
  });
});

describe("BGR4 — the planted defects are reported, not imported", () => {
  it("1 — a final formula that reads a column of another subject (the Hebrew final, sheet יב 02)", () => {
    const found = of("crossSubjectReference");
    expect(found.map(f => [f.sheet, f.column, f.subjectId, f.cells.length])).toEqual([["יב 02", "R", "hebrew", 14]]);
  });
  it("2 — a formula with a broken reference (the Arabic final, and Arabic 5 units that depends on it)", () => {
    expect(of("brokenReference").map(f => [f.sheet, f.column, f.subjectId, f.cells.length])).toEqual([["יב 02", "X", "arabic3", 14]]);
    const arabic5 = analysis.differences.filter(d => d.sheet === "יב 02" && d.subjectId === "arabic5");
    expect([arabic5.length, arabic5.every(d => d.shown === "#REF!" && d.reasons.includes("dependsOnError"))]).toEqual([14, true]);
  });
  it("3 — formula weights that are not the rules' (History: 70 % + 30 %, the first exam skipped)", () => {
    const history = of("formulaWeightsDiffer").filter(f => f.subjectId === "history");
    expect(history.map(f => [f.sheet, f.column, f.cells.length])).toEqual([["יב 01", "H", 14], ["יב 03", "I", 11]]);
    // …and the weights row itself: a text where a weight belongs («יא» for the first History exam; «סופי» over the agriculture thesis).
    expect(of("weightsRowDiffers").map(f => [f.sheet, f.cells[0], f.questionnaire, f.detail!.written])).toEqual([["יב 02", "BP5", "agriculture.thesis", "סופי"], ["יב 03", "F6", "history.ext1", "יא"]]);
  });
  it("4 — blank component cells treated as zero: every such final cell is named", () => {
    const cells = of("blankTreatedAsZero").flatMap(f => f.cells.map(cell => f.sheet + "!" + cell)).sort();
    const want = expected.students.flatMap(s => s.differences.filter(d => d.reasons.includes("blankTreatedAsZero")).map(d => s.sheet + "!" + d.cell)).sort();
    expect([cells.length, cells]).toEqual([463, want]);
  });
  it("5 — text in a grade cell: «חסם» and «חשד» become statuses", () => {
    expect(of("textStatus").map(f => [f.sheet, f.cells[0], f.questionnaire, f.detail!.status])).toEqual([["יב 02", "AP8", "math.35381", "blocked"], ["יב 02", "U11", "arabic.grammar", "suspected"], ["יב 02", "U15", "arabic.grammar", "suspected"]]);
    expect(of("unknownTextInGradeCell")).toEqual([]);
  });
  it("7 — a title cell naming another class than the sheet tab", () => {
    expect(of("titleNamesOtherClass").map(f => [f.sheet, f.cells[0]])).toEqual([["יב 03", "M3"]]);
  });
  it("every final the workbook shows differently from the engine is listed, with the engine's answer and the reasons", () => {
    const want = expected.students.flatMap(s => s.differences.map(d => ({ at: s.sheet + "!" + d.cell, subject: d.subject, shown: d.workbook, engine: d.engine, reasons: d.reasons.map(r => (r === "weightsDiffer" ? "formulaWeightsDiffer" : r)).sort() })));
    const got = analysis.differences.map(d => ({ at: d.sheet + "!" + d.cell, subject: d.subjectId, shown: d.shown, engine: d.engine, reasons: [...d.reasons] }));
    expect(got).toEqual(want);
    expect([analysis.finals, analysis.differences.length]).toEqual([488, 465]);
    expect(of("unrecognisedFormula")).toEqual([]);
    expect(of("formulaWithoutValue")).toEqual([]);
  });
});

describe("BGR4 — the same reading from the real files, and its guards", () => {
  it("the built .xlsx and the copy saved by a spreadsheet application give the same analysis as the model", async () => {
    for (const file of ["sample-class-workbook.xlsx", "sample-class-workbook.saved.xlsx"]) {
      const fromFile = analyzeWorkbook(await readXlsxWorkbook(readFileSync(join(DIR, file))), C);
      expect([file, JSON.stringify(fromFile) === JSON.stringify(analysis)]).toEqual([file, true]);
    }
  });
  it("a final's formula is understood only as ROUND(reference × weight + …, 0) on its own row", () => {
    expect(parseFinalFormula("ROUND(G7*0.3+F7*0.7,0)", 7)).toEqual({ kind: "weighted", terms: [{ col: "G", weightPermille: 300 }, { col: "F", weightPermille: 700 }] });
    expect(parseFinalFormula("=round( 0.175*I8 + J8*0.175 , 0 )", 8)).toEqual({ kind: "weighted", terms: [{ col: "I", weightPermille: 175 }, { col: "J", weightPermille: 175 }] });
    // A weight is read digit by digit (per mille), never multiplied in floating point; one with more than three decimals is not understood.
    expect(parseFinalFormula("ROUND(G7*0.57+F7*0.43+E7*0.07+D7*1,0)", 7)).toEqual({ kind: "weighted", terms: [{ col: "G", weightPermille: 570 }, { col: "F", weightPermille: 430 }, { col: "E", weightPermille: 70 }, { col: "D", weightPermille: 1000 }] });
    expect(parseFinalFormula("ROUND(W8*0.3+#REF!*0.5,0)", 8)).toEqual({ kind: "broken" });
    for (const other of ["ROUND(G7*0.3+F8*0.7,0)", "G7*0.3+F7*0.7", "ROUND(SUM(F7:G7)/2,0)", "ROUND(G7*0.3333,0)", "ROUND(G7*0.3+F7*0.7,1)", "AVERAGE(F7:G7)"]) expect([other, parseFinalFormula(other, 7).kind]).toEqual([other, "unrecognised"]);
  });
  it("a grid from a client is checked before it is read", () => {
    expect(gridProblems(grid)).toEqual([]);
    const sheet = (cells: unknown, extra: object = {}) => ({ sheets: [{ name: "x", merges: [], cells, ...extra }] });
    const bad: [string, unknown][] = [["GRID_NOT_A_WORKBOOK", null], ["GRID_NOT_A_WORKBOOK", { sheets: "x" }], ["GRID_SHEETS", { sheets: [] }], ["GRID_SHEET_NAME", { sheets: [{ name: "", merges: [], cells: {} }] }],
      ["GRID_SHEET_NAME", { sheets: [{ name: "a", merges: [], cells: {} }, { name: "a", merges: [], cells: {} }] }], ["GRID_MERGES", sheet({}, { merges: ["A1"] })], ["GRID_CELLS", sheet([])],
      ["GRID_BOUNDS", sheet({ "A0": { v: 1 } })], ["GRID_BOUNDS", sheet({ "../x": { v: 1 } })], ["GRID_BOUNDS", sheet({ A5001: { v: 1 } })], ["GRID_CELL", sheet({ A1: { v: {} } })], ["GRID_CELL", sheet({ A1: { v: Infinity } })],
      ["GRID_CELL", sheet({ A1: { f: 5 } })], ["GRID_CELL", sheet({ A1: { v: "x".repeat(401) } })], ["GRID_CELL", sheet({ A1: null })]];
    for (const [code, input] of bad) expect([code, gridProblems(input)]).toEqual([code, [code]]);
  });
  it("is deterministic and does not touch its input", () => {
    const frozen = JSON.stringify(grid);
    expect(JSON.stringify(analyzeWorkbook(grid, C))).toBe(JSON.stringify(analysis));
    expect(JSON.stringify(grid)).toBe(frozen);
  });
});

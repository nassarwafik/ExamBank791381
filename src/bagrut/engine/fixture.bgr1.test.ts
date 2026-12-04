// BGR1 — «بجروتي+»: the engine against the SYNTHETIC class workbook (docs/enterprise-bagrut-bgr-plan.md §11, §12 acceptance of BGR1).
//
//   api/tests/fixtures/bagrut/workbook-model.json     every cell of the synthetic workbook (the source of the .xlsx)
//   api/tests/fixtures/bagrut/workbook-columns.json   what each column is (written by hand from the headers)
//   api/tests/fixtures/bagrut/expected.json           the correct results, computed with exact fractions and the weights typed from the
//                                                     owner's brief — independently of the engine and of the seed rule set
//
// The engine must give the expected result for every student and subject, and must NOT repeat the workbook's planted defects: where
// the workbook shows a number for a subject with a blank, a wrong weight, another subject's column, a broken reference or a status
// text, the engine's answer differs — and the test knows every such cell.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compileRuleSet, requiredGrade, subjectResult, type Attempt, type StudentGrades } from "./index";
import { SEED_RULE_SET } from "../seedRuleSet";

type Cell = { s?: string; n?: number; f?: string; e?: string };
type Column = { col: string; header: string; role: string; weight?: number | string };
type SheetColumns = { name: string; titleCell: string; titleClass: string; weightsRow: number; headerRow: number; firstDataRow: number; lastDataRow: number; columns: Column[] };
type Expected = {
  students: { sheet: string; row: number; identity: string; name: string; grades: Record<string, number>; statuses: Record<string, string>; workbookFinals: number;
    subjects: Record<string, { state: string; final: number | null; passed: boolean | null; missing: string[]; weightedSoFarMicro: number; coveredWeightPermille: number; required: Record<string, unknown> }>;
    differences: { subject: string; cell: string; workbook: number | string; engine: number | string; reasons: string[] }[] }[];
  plantedDefects: Record<string, unknown>[];
};

const DIR = join(import.meta.dirname, "..", "..", "..", "api", "tests", "fixtures", "bagrut");
const read = <T,>(name: string) => JSON.parse(readFileSync(join(DIR, name), "utf8")) as T;
const model = read<{ sheets: { name: string; cells: Record<string, Cell> }[] }>("workbook-model.json");
const columns = read<{ sheets: SheetColumns[] }>("workbook-columns.json");
const expected = read<Expected>("expected.json");
const C = compileRuleSet(SEED_RULE_SET);
const STATUS_BY_TEXT: Record<string, Attempt["status"]> = { "חסם": "blocked", "חשד": "suspected" };

/** A row of the workbook as the engine's input: a number is a graded attempt, «חסם» / «חשד» a status, a blank cell nothing at all. */
function gradesOfRow(sheet: SheetColumns, cells: Record<string, Cell>, row: number): StudentGrades {
  const out: Record<string, Attempt[]> = {};
  for (const column of sheet.columns) {
    if (!column.role.startsWith("q:")) continue;
    const cell = cells[column.col + row];
    if (!cell) continue;
    out[column.role.slice(2)] = [typeof cell.n === "number" ? { attemptId: "wb", status: "graded", exam: cell.n } : { attemptId: "wb", status: STATUS_BY_TEXT[String(cell.s).trim()] }];
  }
  return out;
}
const rows = columns.sheets.flatMap(sheet => {
  const cells = model.sheets.find(s => s.name === sheet.name)!.cells;
  return Array.from({ length: sheet.lastDataRow - sheet.firstDataRow + 1 }, (_, i) => ({ sheet, cells, row: sheet.firstDataRow + i }));
});

describe("BGR1 — the engine and the synthetic class workbook", () => {
  it("the expected results describe the workbook: the same students, rows and raw grades", () => {
    expect(rows.length).toBe(39);
    expect(expected.students.map(s => s.sheet + "!" + s.row)).toEqual(rows.map(r => r.sheet.name + "!" + r.row));
    for (const [i, { sheet, cells, row }] of rows.entries()) {
      const want = expected.students[i], got = gradesOfRow(sheet, cells, row);
      const numbers = Object.fromEntries(Object.entries(got).filter(([, a]) => a![0].status === "graded").map(([k, a]) => [k, a![0].exam]));
      const statuses = Object.fromEntries(Object.entries(got).filter(([, a]) => a![0].status !== "graded").map(([k, a]) => [k, a![0].status]));
      expect({ at: sheet.name + "!" + row, numbers, statuses }).toEqual({ at: want.sheet + "!" + want.row, numbers: want.grades, statuses: want.statuses });
    }
  });

  it("every subject of every student: state, final, pass, what is missing, the points so far and the required grade", () => {
    let subjects = 0, finals = 0;
    for (const [i, { sheet, cells, row }] of rows.entries()) {
      const grades = gradesOfRow(sheet, cells, row);
      for (const [subjectId, want] of Object.entries(expected.students[i].subjects)) {
        const r = subjectResult(C, subjectId, grades);
        const got = { state: r.state, final: r.final, passed: r.passed, missing: r.missing, weightedSoFarMicro: r.weightedSoFarMicro, coveredWeightPermille: r.coveredWeightPermille };
        expect({ at: sheet.name + "!" + row + " " + subjectId, ...got }).toEqual({ at: sheet.name + "!" + row + " " + subjectId, state: want.state, final: want.final, passed: want.passed, missing: want.missing, weightedSoFarMicro: want.weightedSoFarMicro, coveredWeightPermille: want.coveredWeightPermille });
        const required = requiredGrade(C, subjectId, grades);
        const flat = "unknowns" in required ? { ...required, unknowns: required.unknowns.map(u => u.questionnaire) } : required.kind === "complete" ? { kind: required.kind, final: required.final, reached: required.reached } : required;
        expect({ at: sheet.name + "!" + row + " " + subjectId, ...flat }).toEqual({ at: sheet.name + "!" + row + " " + subjectId, ...want.required });
        subjects++; if (r.state === "final") finals++;
      }
    }
    expect([subjects, finals]).toEqual([527, 52]);
  });

  it("the engine does not repeat the workbook's defects: every final the workbook shows differently is known, with its reason", () => {
    const differing: string[] = [], agreeing: string[] = [];
    for (const { sheet, cells, row } of rows) {
      const grades = gradesOfRow(sheet, cells, row);
      for (const column of sheet.columns) {
        const cell = cells[column.col + row];
        if (!column.role.startsWith("final:") || !cell || cell.f === undefined) continue;
        const r = subjectResult(C, column.role.slice(6), grades);
        const shown = cell.n ?? cell.e;
        (r.state === "final" && r.final === shown ? agreeing : differing).push(sheet.name + "!" + column.col + row);
      }
    }
    const known = expected.students.flatMap(s => s.differences.map(d => s.sheet + "!" + d.cell));
    expect(differing).toEqual(known);
    expect([differing.length, agreeing.length]).toEqual([465, 23]);
    const reasons = new Map<string, number>();
    for (const s of expected.students) for (const d of s.differences) for (const reason of d.reasons) reasons.set(reason, (reasons.get(reason) || 0) + 1);
    expect(Object.fromEntries(reasons)).toEqual({ blankTreatedAsZero: 463, weightsDiffer: 38, crossSubjectReference: 14, brokenReference: 14, dependsOnError: 14, textInGradeCell: 3 });
  });

  it("defect 4 — a blank component is a zero in the workbook and «incomplete» in the engine, never a failing grade", () => {
    const first = rows[0], grades = gradesOfRow(first.sheet, first.cells, first.row);
    const history = first.sheet.columns.find(c => c.role === "final:history")!;
    expect(first.cells[history.col + first.row]).toMatchObject({ n: 70 });   // the workbook: 0.7 × 100 + 0.3 × (blank = 0)
    const r = subjectResult(C, "history", grades);
    expect([r.state, r.final, r.passed, r.missing, r.weightedSoFarMicro]).toEqual(["incomplete", null, null, ["q:history.alt"], 67_900_000]);   // 0.35 × 94 + 0.35 × 100
    expect(requiredGrade(C, "history", grades).kind).toBe("guaranteed");
  });

  it("defect 3 — a complete row where only the weights differ: the workbook says 55 (pass), the correct final is 50 (fail)", () => {
    const at = rows.find(r => r.sheet.name === "יב 01" && r.row === 20)!;
    const g = gradesOfRow(at.sheet, at.cells, at.row);
    expect([g["history.ext1"]![0].exam, g["history.ext2"]![0].exam, g["history.alt"]![0].exam]).toEqual([40, 55, 55]);
    expect(at.cells.H20).toEqual({ f: "ROUND(G20*0.3+F20*0.7,0)", n: 55 });
    const r = subjectResult(C, "history", g);
    expect([r.final, r.passed, r.weightedSoFarMicro]).toEqual([50, false, 49_750_000]);   // 14 + 19.25 + 16.5 = 49.75
  });

  it("the brief's boundary in the fixture: 42 with 85 passes with 55, 41 with 85 fails with 54; and 54.5 rounds up to the pass mark", () => {
    const of = (row: number) => { const at = rows.find(r => r.sheet.name === "יב 01" && r.row === row)!; return gradesOfRow(at.sheet, at.cells, at.row); };
    expect([subjectResult(C, "ict", of(19)).final, subjectResult(C, "ict", of(19)).passed]).toEqual([55, true]);
    expect([subjectResult(C, "ict", of(20)).final, subjectResult(C, "ict", of(20)).passed]).toEqual([54, false]);
    expect([subjectResult(C, "civics", of(19)).weightedSoFarMicro, subjectResult(C, "civics", of(19)).final]).toEqual([54_500_000, 55]);
  });

  it("defect 5 — «חסם» and «חשד» are statuses: the subject is incomplete and flagged, where the workbook shows an error", () => {
    const sheet = columns.sheets.find(s => s.name === "יב 02")!, cells = model.sheets.find(s => s.name === "יב 02")!.cells;
    const texts = Object.entries(cells).filter(([ref, cell]) => Number(ref.replace(/\D/g, "")) > sheet.headerRow && cell.s !== undefined && STATUS_BY_TEXT[cell.s]).map(([ref, cell]) => ref + ":" + cell.s);
    expect(texts).toEqual(["AP8:חסם", "U11:חשד", "U15:חשד"]);
    const math = subjectResult(C, "math3", gradesOfRow(sheet, cells, 8));
    expect([math.state, math.final, math.components.find(p => p.ref === "q:math.35381")!.flags, math.components.find(p => p.ref === "q:math.35381")!.missingReason]).toEqual(["incomplete", null, ["blocked"], "blocked"]);
    expect(cells.AR8.e).toBe("#VALUE!");
    const arabic = subjectResult(C, "arabic3", gradesOfRow(sheet, cells, 11));
    expect([arabic.state, arabic.components.find(p => p.ref === "q:arabic.grammar")!.flags]).toEqual(["incomplete", ["suspected"]]);
  });

  it("the planted defects are in the fixture, where expected.json says (BGR4's importer must report each of them)", () => {
    const sheetOf = (name: string) => ({ columns: columns.sheets.find(s => s.name === name)!, cells: model.sheets.find(s => s.name === name)!.cells });
    const roleOf = (name: string, col: string) => sheetOf(name).columns.columns.find(c => c.col === col)!.role;
    const refs = (formula: string) => [...formula.matchAll(/([A-Z]+)\d+\*([0-9.]+)/g)].map(m => ({ col: m[1], weight: Number(m[2]) }));
    expect(expected.plantedDefects.map(d => d.kind)).toEqual(["crossSubjectReference", "brokenReference", "weightsDiffer", "blankTreatedAsZero", "textInGradeCell", "duplicateStudent", "titleNamesOtherClass"]);
    // 1 — the Hebrew final of sheet יב 02 reads the Arabic grammar column.
    const two = sheetOf("יב 02");
    const hebrew = two.columns.columns.find(c => c.role === "final:hebrew")!;
    expect(refs(two.cells[hebrew.col + "8"].f!).map(r => roleOf("יב 02", r.col))).toEqual(["q:hebrew.alt", "q:hebrew.oral", "q:arabic.grammar"]);
    // 2 — the Arabic final has a deleted reference, and Arabic 5 units depends on it.
    const arabic = two.columns.columns.find(c => c.role === "final:arabic3")!, arabic5 = two.columns.columns.find(c => c.role === "final:arabic5")!;
    expect([two.cells[arabic.col + "8"].f!.includes("#REF!"), two.cells[arabic.col + "8"].e, two.cells[arabic5.col + "8"].e]).toEqual([true, "#REF!", "#REF!"]);
    // 3 — History in sheets יב 01 and יב 03: 70 % + 30 %, the first exam skipped, against a weights row of 35 % + 35 % + 30 %.
    for (const name of ["יב 01", "יב 03"]) {
      const s = sheetOf(name), final = s.columns.columns.find(c => c.role === "final:history")!;
      const used = refs(s.cells[final.col + s.columns.firstDataRow].f!).map(r => roleOf(name, r.col) + "=" + r.weight);
      expect([name, used]).toEqual([name, ["q:history.alt=0.3", "q:history.ext2=0.7"]]);
    }
    expect(sheetOf("יב 01").columns.columns.filter(c => c.role.startsWith("q:history.")).map(c => c.weight)).toEqual([0.35, 0.35, 0.3]);
    // 6 — one identity number in two sheets, with one different grade.
    const counts = new Map<string, string[]>();
    for (const s of expected.students) counts.set(s.identity, [...(counts.get(s.identity) || []), s.sheet + "!" + s.row]);
    expect([...counts].filter(([, at]) => at.length > 1)).toEqual([["000000101", ["יב 01!7", "יב 03!19"]]]);
    const [a, b] = expected.students.filter(s => s.identity === "000000101");
    expect([a.name === b.name, a.grades["history.ext2"], b.grades["history.ext2"]]).toEqual([true, 100, 93]);
    // 7 — the title cell of sheet יב 03 names class יב 02.
    expect(columns.sheets.map(s => [s.name, s.titleClass])).toEqual([["יב 01", "יב 01"], ["יב 02", "יב 02"], ["יב 03", "יב 02"]]);
    // The layout differs per sheet, as in the school's workbook: header row, column order, one sheet with a class column.
    expect(columns.sheets.map(s => [s.headerRow, s.columns.slice(0, 5).map(c => c.role).join(",")])).toEqual([
      [6, "number,identity,name,estimate,q:history.ext1"], [7, "number,name,identity,estimate,q:history.ext1"], [8, "number,identity,name,class,estimate"]]);
  });

  it("the seed rule set's weights are the workbook's weights row wherever the row states a number (History excepted by the owner's decision)", () => {
    for (const sheet of columns.sheets) {
      let block: Column[] = [];
      for (const column of sheet.columns) {
        if (column.role.startsWith("q:")) { block.push(column); continue; }
        if (column.role.startsWith("final:")) {
          const subject = C.subject.get(column.role.slice(6))!;
          for (const part of block) {
            const rule = subject.components.find(c => "questionnaire" in c && "q:" + c.questionnaire === part.role);
            if (!rule || typeof part.weight !== "number") continue;
            expect([sheet.name, part.col, rule.weightPermille]).toEqual([sheet.name, part.col, Math.round(part.weight * 1000)]);
          }
        }
        block = [];
      }
    }
  });
});

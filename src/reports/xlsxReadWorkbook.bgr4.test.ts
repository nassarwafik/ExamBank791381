// BGR4 — «بجروتي+»: the whole-workbook reader (src/reports/xlsxRead.ts readXlsxWorkbook). It must return the synthetic class
// workbook exactly as its model describes it — from the file the repository builds (inline strings, stored) AND from the copy a
// spreadsheet application saved (shared strings, deflated, one cell's text split into runs) — and expand shared formulas as Excel does.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readXlsxWorkbook, readXlsxRows, shiftFormula, XlsxReadError, type XlsxGridCell } from "./xlsxRead";
// @ts-expect-error — the fixture builder is a plain .mjs script
import { zipStored } from "../../scripts/build-bagrut-fixture.mjs";

const DIR = join(import.meta.dirname, "..", "..", "api", "tests", "fixtures", "bagrut");
type ModelCell = { s?: string; n?: number; f?: string; e?: string };
const model = JSON.parse(readFileSync(join(DIR, "workbook-model.json"), "utf8")) as { sheets: { name: string; merges: string[]; cells: Record<string, ModelCell> }[] };
/** The model in the reader's vocabulary: text and number are `v`, a formula keeps its text beside its value or error. */
const expected = model.sheets.map(sheet => ({
  name: sheet.name, merges: sheet.merges,
  cells: Object.fromEntries(Object.entries(sheet.cells).map(([ref, c]) => [ref, { ...(c.f !== undefined ? { f: c.f } : {}), ...(c.e !== undefined ? { e: c.e } : {}), ...(c.s !== undefined ? { v: c.s } : c.n !== undefined ? { v: c.n } : {}) } as XlsxGridCell]))
}));
const collapse = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : s);

describe("BGR4 — readXlsxWorkbook", () => {
  it("the built workbook: every sheet, cell, formula text, saved value, error and merged range of the model", async () => {
    const grid = await readXlsxWorkbook(readFileSync(join(DIR, "sample-class-workbook.xlsx")));
    expect(grid.sheets).toEqual(expected);
    expect(grid.sheets.map(s => [s.name, Object.keys(s.cells).length])).toEqual(model.sheets.map(s => [s.name, Object.keys(s.cells).length]));
    expect(grid.sheets[2].cells.X8).toEqual({ f: "ROUND(W8*0.3+V8*0.2+#REF!*0.5,0)", e: "#REF!" });
    expect(grid.sheets[1].cells.H7).toEqual({ f: "ROUND(G7*0.3+F7*0.7,0)", v: 70 });
  });
  it("the copy saved by a spreadsheet application holds the same sheets, formulas, numbers and texts", async () => {
    const grid = await readXlsxWorkbook(readFileSync(join(DIR, "sample-class-workbook.saved.xlsx")));
    expect(grid.sheets.map(s => s.name)).toEqual(expected.map(s => s.name));
    grid.sheets.forEach((sheet, i) => {
      expect([sheet.name, sheet.merges]).toEqual([sheet.name, expected[i].merges]);
      expect([sheet.name, Object.keys(sheet.cells).sort()]).toEqual([sheet.name, Object.keys(expected[i].cells).sort()]);
      for (const [ref, want] of Object.entries(expected[i].cells)) {
        const got = sheet.cells[ref];
        // The application recalculated the formulas (the same values) and joined each cell's text runs; a text is compared without its spacing.
        expect([sheet.name, ref, got.f, got.e, collapse(got.v)]).toEqual([sheet.name, ref, want.f, want.e, collapse(want.v)]);
      }
    });
  });
  it("the first-sheet reader is unchanged by the new one", async () => {
    const rows = await readXlsxRows(readFileSync(join(DIR, "sample-class-workbook.xlsx")));
    expect(rows.length).toBe(15);   // the README sheet only: values of the first sheet
    expect(rows[0][0]).toBe(model.sheets[0].cells.A1.s);
  });
  it("a SHARED formula is expanded for every cell that uses it, as Excel moves a filled-down formula", async () => {
    const head = '<?xml version="1.0" encoding="UTF-8"?>';
    const sheet = head + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
      + '<row r="2"><c r="A2"><v>40</v></c><c r="B2"><v>85</v></c><c r="C2"><f t="shared" ref="C2:C4" si="0">ROUND(A2*0.7+B2*0.3,0)</f><v>54</v></c><c r="D2"><f>SUM($A$2:A2)&amp;"A1"</f><v>0</v></c></row>'
      + '<row r="3"><c r="A3"><v>42</v></c><c r="B3"><v>85</v></c><c r="C3"><f t="shared" si="0"/><v>55</v></c></row>'
      + '<row r="4"><c r="A4"><v>41</v></c><c r="C4"><f t="shared" si="0"/><v>29</v></c><c r="E4" t="b"><v>1</v></c><c r="F4"><f>A4+1</f></c></row>'
      + "</sheetData></worksheet>";
    const bytes = zipStored({
      "xl/workbook.xml": head + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="ورقة" sheetId="1" r:id="rId7"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="x" Target="worksheets/data.xml"/></Relationships>',
      "xl/worksheets/data.xml": sheet
    }) as Uint8Array;
    const grid = await readXlsxWorkbook(new Uint8Array(bytes));
    expect(grid.sheets).toEqual([{ name: "ورقة", merges: [], cells: {
      A2: { v: 40 }, B2: { v: 85 }, C2: { f: "ROUND(A2*0.7+B2*0.3,0)", v: 54 }, D2: { f: 'SUM($A$2:A2)&"A1"', v: 0 },
      A3: { v: 42 }, B3: { v: 85 }, C3: { f: "ROUND(A3*0.7+B3*0.3,0)", v: 55 },
      A4: { v: 41 }, C4: { f: "ROUND(A4*0.7+B4*0.3,0)", v: 29 }, E4: { v: "TRUE" }, F4: { f: "A4+1" }   // a formula with no saved value keeps its text
    } }]);
  });
  it("shiftFormula moves relative references only", () => {
    expect(shiftFormula("ROUND(G7*0.3+F7*0.7,0)", 2, 0)).toBe("ROUND(G9*0.3+F9*0.7,0)");
    expect(shiftFormula("$A$1+A$1+$A1+A1", 1, 1)).toBe("$A$1+B$1+$A2+B2");
    expect(shiftFormula('A1&"A1"&Sheet2!A1+LOG10(A1)', 1, 0)).toBe('A2&"A1"&Sheet2!A1+LOG10(A2)');
    expect(shiftFormula("A1+Z9", -1, 0)).toBe("#REF!+Z8");
    expect(shiftFormula("AA10*2", 0, -1)).toBe("Z10*2");
  });
  it("refuses what is not a workbook, as the first-sheet reader does", async () => {
    await expect(readXlsxWorkbook(new Uint8Array([1, 2, 3]))).rejects.toBeInstanceOf(XlsxReadError);
    await expect(readXlsxWorkbook(new Uint8Array(30))).rejects.toBeInstanceOf(XlsxReadError);
    const noSheets = zipStored({ "xl/workbook.xml": "<workbook/>" }) as Uint8Array;
    await expect(readXlsxWorkbook(new Uint8Array(noSheets))).rejects.toBeInstanceOf(XlsxReadError);
  });
});

#!/usr/bin/env node
// BGR1 — «بجروتي+»: builds the SYNTHETIC class workbook of the tests from its model (docs/enterprise-bagrut-bgr-plan.md §11).
//
//   api/tests/fixtures/bagrut/workbook-model.json   the source: every cell of every sheet (text, number, or formula with the value
//                                                   Excel shows for it), the merged ranges and the sheet names
//   api/tests/fixtures/bagrut/sample-class-workbook.xlsx   the output, committed; api/tests/bagrut-fixture-bgr1.test.js rebuilds it
//                                                   in memory on every test run and fails on the first differing byte
//
//   node scripts/build-bagrut-fixture.mjs        # regenerate the workbook after changing the model
//
// The workbook is synthetic by construction (names «תלמיד בדיקה NNN», identity numbers starting 000000, random grades); the same
// test refuses any other name or identity number in the fixture directory. No real workbook ever enters the repository.
// Dependency-free and deterministic: stored ZIP entries, a fixed timestamp, no author — the same model always gives the same bytes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FIXTURE_DIR = "api/tests/fixtures/bagrut";
export const MODEL_FILE = FIXTURE_DIR + "/workbook-model.json";
export const WORKBOOK_FILE = FIXTURE_DIR + "/sample-class-workbook.xlsx";

const xml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const columnNumber = letters => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const split = ref => { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) throw new Error("Bad cell reference: " + ref); return { col: m[1], row: Number(m[2]) }; };

function cellXml(ref, cell) {
  const has = k => Object.prototype.hasOwnProperty.call(cell, k);
  if (has("f")) {
    if (has("e")) return `<c r="${ref}" t="e"><f>${xml(cell.f)}</f><v>${xml(cell.e)}</v></c>`;
    if (!has("n")) throw new Error("A formula needs the value Excel shows for it: " + ref);
    return `<c r="${ref}"><f>${xml(cell.f)}</f><v>${cell.n}</v></c>`;
  }
  if (has("n")) return `<c r="${ref}"><v>${cell.n}</v></c>`;
  if (has("s")) return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(cell.s)}</t></is></c>`;
  throw new Error("An empty cell in the model: " + ref);
}

function sheetXml(sheet) {
  const rows = new Map();
  for (const ref of Object.keys(sheet.cells)) {
    const { row } = split(ref);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(ref);
  }
  const body = [...rows.keys()].sort((a, b) => a - b).map(row => {
    const refs = rows.get(row).sort((a, b) => columnNumber(split(a).col) - columnNumber(split(b).col));
    return `<row r="${row}">${refs.map(ref => cellXml(ref, sheet.cells[ref])).join("")}</row>`;
  }).join("");
  const merges = sheet.merges.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map(m => `<mergeCell ref="${xml(m)}"/>`).join("")}</mergeCells>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<sheetViews><sheetView workbookViewId="0"${sheet.rtl ? ' rightToLeft="1"' : ""}/></sheetViews><sheetData>${body}</sheetData>${merges}</worksheet>`;
}

/** The parts of the .xlsx package, by name, in a fixed order. */
export function workbookParts(model) {
  const sheets = model.sheets;
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const parts = {
    "[Content_Types].xml": head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")
      + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
    "_rels/.rels": head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
    "docProps/core.xml": head + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Tadris+ synthetic fixture</dc:creator><dc:title>Synthetic Bagruti+ fixture</dc:title></cp:coreProperties>',
    "xl/workbook.xml": head + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>",
    "xl/_rels/workbook.xml.rels": head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")
      + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": head + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>'
  };
  sheets.forEach((sheet, i) => { parts[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sheet); });
  return parts;
}

const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** A ZIP of STORED entries with a fixed timestamp (1980-01-01): the same parts always give the same bytes. */
export function zipStored(parts) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(parts)) {
    const nameBytes = Buffer.from(name, "utf8"), data = Buffer.from(text, "utf8"), crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6); header.writeUInt16LE(0, 8);
    header.writeUInt16LE(0, 10); header.writeUInt16LE(0x0021, 12); header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBytes.length, 26); header.writeUInt16LE(0, 28);
    local.push(header, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0800, 8); entry.writeUInt16LE(0, 10);
    entry.writeUInt16LE(0, 12); entry.writeUInt16LE(0x0021, 14); entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28); entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += header.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  const count = Object.keys(parts).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

/** The synthetic workbook's bytes for a model. */
export function buildWorkbook(model) {
  return zipStored(workbookParts(model));
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const model = JSON.parse(fs.readFileSync(path.join(root, MODEL_FILE), "utf8"));
  const bytes = buildWorkbook(model);
  fs.writeFileSync(path.join(root, WORKBOOK_FILE), bytes);
  console.log("bagrut fixture: " + model.sheets.length + " sheets, " + bytes.length + " bytes → " + WORKBOOK_FILE);
}

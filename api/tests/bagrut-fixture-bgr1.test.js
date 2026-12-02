// BGR1 — «بجروتي+»: the guard of the synthetic class workbook (docs/enterprise-bagrut-bgr-plan.md §11; the brief's hard rule 1:
// «no real student data in the repository, tests, fixtures»; the repository is public).
//
//   1. the committed .xlsx is exactly what scripts/build-bagrut-fixture.mjs builds from the model (no hand-edited binary);
//   2. EVERY text of the fixture — the model, both workbooks, the expected results — is on an allow-list: a column header, a word of
//      the fixture's fixed vocabulary, a README line, a synthetic student name «תלמיד בדיקה NNN», a synthetic teacher «מורה לדוגמה X»
//      or an identity number 000000NNN. Any other text (a real name, a real identity number) fails by name;
//   3. the workbooks carry no author;
//   4. no other spreadsheet exists in the repository, and the two that exist are pinned by hash.
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { buildWorkbook, FIXTURE_DIR, MODEL_FILE, WORKBOOK_FILE } from "../../scripts/build-bagrut-fixture.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIR = join(ROOT, FIXTURE_DIR);
const SAVED_FILE = FIXTURE_DIR + "/sample-class-workbook.saved.xlsx";
const model = JSON.parse(readFileSync(join(ROOT, MODEL_FILE), "utf8"));
const columns = JSON.parse(readFileSync(join(DIR, "workbook-columns.json"), "utf8"));
const expected = JSON.parse(readFileSync(join(DIR, "expected.json"), "utf8"));
const sha256 = buffer => createHash("sha256").update(buffer).digest("hex");

/** The entries of a ZIP (stored or deflated), by name → text. Enough for the two fixture workbooks; not a general reader. */
function unzip(buffer) {
  let end = -1;
  for (let i = buffer.length - 22; i >= 0; i--) if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("not a zip");
  const out = new Map();
  let p = buffer.readUInt32LE(end + 16);
  for (let n = buffer.readUInt16LE(end + 10); n > 0; n--) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error("bad central directory");
    const method = buffer.readUInt16LE(p + 10), size = buffer.readUInt32LE(p + 20), nameLength = buffer.readUInt16LE(p + 28), extra = buffer.readUInt16LE(p + 30), comment = buffer.readUInt16LE(p + 32), local = buffer.readUInt32LE(p + 42);
    const name = buffer.toString("utf8", p + 46, p + 46 + nameLength);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error("unsupported compression in " + name);
    out.set(name, (method === 8 ? inflateRawSync(data) : data).toString("utf8"));
    p += 46 + nameLength + extra + comment;
  }
  return out;
}
const unescape = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, "&");
/**
 * Every string of a workbook: each shared string (<si>) and each inline string (<is>), with its text runs joined — a spreadsheet
 * application splits one cell's text into several runs (<r><t>…</t></r>) where the direction changes («תלמיד בדיקה » + «127»).
 */
function workbookTexts(parts) {
  const out = [];
  for (const [name, text] of parts) {
    if (!/^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/.test(name)) continue;
    for (const item of text.matchAll(/<(si|is)>([\s\S]*?)<\/\1>/g)) out.push([...item[2].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unescape(m[1])).join(""));
  }
  return out;
}
/** Every string value inside a parsed JSON document (keys included). */
function jsonStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) jsonStrings(v, out);
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { out.push(k); jsonStrings(v, out); }
  return out;
}

// ── the allow-list ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
const collapse = s => String(s).replace(/\s+/g, " ").trim();
const HEADERS = new Set(columns.sheets.flatMap(sheet => sheet.columns.map(c => collapse(c.header))));
const VOCABULARY = new Set(["משקל הבחינה", "מס'", "סופי", "סופי 3", "סופי 4", "סופי 5", "יא", ")", "זכאי", "יש סיכוי", "סיכוי קלוש", "חסם", "חשד", "יב 01", "יב 02", "יב 03"]);
const README = new Set(Object.values(model.sheets[0].cells).map(c => collapse(c.s)));
const STUDENT = /^תלמיד בדיקה \d{3}$/, TEACHER_TITLE = /^יב 0\d מחנכ?ך?ת?: מורה לדוגמה [א-ת]$/, IDENTITY = /^000000\d{3}$/;
function refused(text) {
  const t = collapse(text);
  return !(t === "" || HEADERS.has(t) || VOCABULARY.has(t) || README.has(t) || STUDENT.test(t) || TEACHER_TITLE.test(t) || IDENTITY.test(t));
}
const NINE_DIGITS = /(?<![\d.])\d{9}(?!\d)/g;

describe("BGR1 — the synthetic workbook is built from its model, byte for byte", () => {
  it("the committed .xlsx equals the build of the model", () => {
    const built = buildWorkbook(model), committed = readFileSync(join(ROOT, WORKBOOK_FILE));
    expect(sha256(built)).toBe(sha256(committed));
    expect(Buffer.compare(built, committed)).toBe(0);
    expect(Buffer.compare(buildWorkbook(model), built)).toBe(0);   // deterministic
  });
  it("the .xlsx holds the model's sheets, cells, formulas and merged ranges", () => {
    const parts = unzip(readFileSync(join(ROOT, WORKBOOK_FILE)));
    expect([...parts.get("xl/workbook.xml").matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1])).toEqual(model.sheets.map(s => s.name));
    model.sheets.forEach((sheet, i) => {
      const text = parts.get("xl/worksheets/sheet" + (i + 1) + ".xml");
      expect([sheet.name, (text.match(/<c r="/g) || []).length]).toEqual([sheet.name, Object.keys(sheet.cells).length]);
      expect([sheet.name, [...text.matchAll(/<f>([^<]*)<\/f>/g)].map(m => unescape(m[1])).sort()]).toEqual([sheet.name, Object.values(sheet.cells).filter(c => c.f !== undefined).map(c => c.f).sort()]);
      expect([sheet.name, [...text.matchAll(/<mergeCell ref="([^"]+)"/g)].map(m => m[1])]).toEqual([sheet.name, sheet.merges]);
      expect([sheet.name, text.includes('rightToLeft="1"')]).toEqual([sheet.name, sheet.rtl]);
    });
  });
  it("the copy saved by a spreadsheet application (shared strings, deflated) holds the same formulas, texts and identity numbers", () => {
    const saved = unzip(readFileSync(join(ROOT, SAVED_FILE))), built = unzip(readFileSync(join(ROOT, WORKBOOK_FILE)));
    expect(saved.has("xl/sharedStrings.xml")).toBe(true);
    expect(built.has("xl/sharedStrings.xml")).toBe(false);
    expect([...saved.get("xl/workbook.xml").matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1])).toEqual(model.sheets.map(s => s.name));
    const formulas = parts => [...parts].filter(([name]) => /^xl\/worksheets\//.test(name)).flatMap(([, text]) => [...text.matchAll(/<f[^>]*>([^<]*)<\/f>/g)].map(m => unescape(m[1]))).sort();
    expect(formulas(saved)).toEqual(formulas(built));
    expect(new Set(workbookTexts(saved).map(collapse))).toEqual(new Set(workbookTexts(built).map(collapse)));
  });
});

describe("BGR1 — nothing but synthetic data in the fixture (hard rule 1)", () => {
  const workbooks = [WORKBOOK_FILE, SAVED_FILE].map(file => ({ file, parts: unzip(readFileSync(join(ROOT, file))) }));
  it("the guard itself refuses a real-looking name, teacher or identity number", () => {
    expect(["תלמיד בדיקה 101", "יב 03 מחנך: מורה לדוגמה ג", "000000101", "זכאי", "  יש   סיכוי ", ""].map(refused)).toEqual([false, false, false, false, false, false]);
    expect(["محمد أحمد", "תלמיד בדיקה", "תלמיד בדיקה 1010", "יב 03 מחנך: דוד כהן", "123456782", "0000001011", "00000010", "שלום"].map(refused)).toEqual([true, true, true, true, true, true, true, true]);
    expect("x 123456782 y 0.349999999999999 000000101".match(NINE_DIGITS)).toEqual(["123456782", "000000101"]);
  });
  it("every text of both workbooks is on the allow-list", () => {
    for (const { file, parts } of workbooks) {
      const texts = workbookTexts(parts);
      // The scan saw every string of the workbook (a shared-strings workbook stores each distinct text once).
      expect({ file, texts: [...new Set(texts.map(collapse))].sort() }).toEqual({ file, texts: [...new Set(model.sheets.flatMap(sheet => Object.values(sheet.cells).filter(c => c.s !== undefined).map(c => collapse(c.s))))].sort() });
      expect({ file, refused: texts.filter(refused) }).toEqual({ file, refused: [] });
    }
  });
  it("every text of the model and of the column annotations is on the allow-list", () => {
    const modelTexts = model.sheets.flatMap(sheet => Object.values(sheet.cells).filter(c => c.s !== undefined).map(c => c.s));
    expect(modelTexts.filter(refused)).toEqual([]);
    expect(model.sheets.map(s => s.name).filter(refused)).toEqual(["README"]);
    expect(columns.sheets.flatMap(s => [s.titleText, s.titleClass, s.name]).filter(refused)).toEqual([]);
  });
  it("every student of the expected results is synthetic", () => {
    expect(expected.students.length).toBe(39);
    for (const s of expected.students) expect([s.sheet + "!" + s.row, STUDENT.test(s.name), IDENTITY.test(s.identity), refused(s.estimate)]).toEqual([s.sheet + "!" + s.row, true, true, false]);
  });
  it("no nine-digit number anywhere in the fixture directory is anything but a synthetic identity number", () => {
    // A workbook: the raw text of every part. A JSON file: every string in it (its numbers are grades, weights and weighted sums —
    // 100 000 000 is «100 × weight 1000» in micro units, not an identity number; a cell's number is checked just below).
    for (const name of readdirSync(DIR).sort()) {
      const sources = name.endsWith(".xlsx") ? [...unzip(readFileSync(join(DIR, name)))].map(([part, text]) => [name + ":" + part, text])
        : name.endsWith(".json") ? [[name, jsonStrings(JSON.parse(readFileSync(join(DIR, name), "utf8"))).join("\n")]]
        : [[name, readFileSync(join(DIR, name), "utf8")]];
      for (const [where, text] of sources) expect({ where, real: (text.match(NINE_DIGITS) || []).filter(n => !IDENTITY.test(n)) }).toEqual({ where, real: [] });
    }
    // No number typed in a cell is long enough to be an identity number: grades, weights and row numbers only.
    const numbers = model.sheets.flatMap(sheet => Object.values(sheet.cells).filter(c => c.n !== undefined).map(c => c.n));
    expect(numbers.filter(n => typeof n !== "number" || n < 0 || n > 100)).toEqual([]);
  });
  it("the workbooks carry no author and no personal metadata", () => {
    for (const { file, parts } of workbooks) {
      const core = parts.get("docProps/core.xml") || "";
      expect([file, (core.match(/<dc:creator>([^<]*)<\/dc:creator>/) || [])[1]]).toEqual([file, "Tadris+ synthetic fixture"]);
      expect([file, (core.match(/<cp:lastModifiedBy>([^<]*)<\/cp:lastModifiedBy>/) || ["", ""])[1]]).toEqual([file, ""]);
      expect([file, [...parts.keys()].filter(name => /comments|person|custom|externalLink|vbaProject/i.test(name))]).toEqual([file, []]);
    }
  });
});

describe("BGR1 — no other spreadsheet in the repository", () => {
  const SKIP = new Set(["node_modules", ".git", "dist", "coverage", ".claude", "bin", "obj", "test-results", "playwright-report"]);
  const SPREADSHEET = /\.(xlsx|xlsm|xlsb|xls|ods|csv|tsv)$/i;
  function walk(dir, rel, out) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!SKIP.has(entry.name)) walk(join(dir, entry.name), rel + entry.name + "/", out); }
      else if (SPREADSHEET.test(entry.name)) out.push(rel + entry.name);
    }
    return out;
  }
  it("the only spreadsheets are the two synthetic workbooks, pinned by hash", () => {
    const PINNED = {
      [WORKBOOK_FILE]: "a4b9ede632852b700e9a96411e9ac25117ac2ef3601225ee9615c0b67c0ef86c",
      [SAVED_FILE]: "a633188c8239d800a6061816fbee4d9d5232d3e94caaa3d2cdcdfcc93e250dfa"
    };
    expect(walk(ROOT, "", []).sort()).toEqual(Object.keys(PINNED).sort());
    for (const [file, hash] of Object.entries(PINNED)) expect([file, sha256(readFileSync(join(ROOT, file)))]).toEqual([file, hash]);
  });
});

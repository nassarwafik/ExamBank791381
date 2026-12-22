// Phase G — quality scorecard consistency check (docs/development/quality-scorecard-g.md and its data table
// docs/development/quality-scorecard-g.csv). Dependency-free: Node fs + Vitest only, reading the real files (no fixtures).
// It fails BY NAME when the table loses a row or a field, carries a status outside the four allowed ones, scores a PASS
// without evidence, changes a status after an approved phase without naming the phase, or when the totals and the lists of
// open critical / high items written in the markdown no longer match the table. NOT TESTED is never counted as a pass.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const CSV_FILE = "docs/development/quality-scorecard-g.csv";
const MD_FILE = "docs/development/quality-scorecard-g.md";
const read = rel => (fs.existsSync(path.join(ROOT, rel)) ? fs.readFileSync(path.join(ROOT, rel), "utf8") : "");

const HEADER = ["id", "domain", "description", "severity", "measurement_method", "pass_condition", "status_main", "evidence",
  "improvement_needed", "priority", "status_after_fix", "fix_reference"];
const DOMAINS = ["EX", "GR", "PR", "PF", "TE", "ST", "LB", "OP"];
const STATUSES = ["PASS", "FAIL", "PARTIAL", "NOT TESTED"];
const SEVERITIES = ["حرجة", "عالية", "متوسطة", "منخفضة"];
const HIGH = new Set(["حرجة", "عالية"]);
const PRIORITIES = ["P0", "P1", "P2", "P3", "—"];
const PER_DOMAIN = 20;

/** RFC 4180 subset: comma separator, double-quoted fields with "" escapes, LF or CRLF records, optional BOM. */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false, i = 0;
  const src = text.replace(/^\uFEFF/, "");
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === "") { quoted = true; i++; continue; }
    if (ch === ",") { row.push(field); field = ""; i++; continue; }
    if (ch === "\r" && src[i + 1] === "\n") { i++; continue; }
    if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += ch; i++;
  }
  if (quoted) throw new Error("unterminated quoted field");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const csvText = read(CSV_FILE);
const md = read(MD_FILE);
const parsed = csvText ? parseCsv(csvText) : [];
const header = parsed[0] || [];
const records = parsed.slice(1).map(cells => Object.fromEntries(HEADER.map((h, k) => [h, cells[k]])));
const rawWidths = parsed.slice(1).map(cells => cells.length);

const count = (rows, key, status) => rows.filter(r => r[key] === status).length;
const score = passes => passes * 0.5; // the roadmap's rule: each passing, documented criterion is worth half a point

/** The block between <!-- name:start --> and <!-- name:end --> in the markdown ("" when missing). */
function block(name) {
  const m = md.match(new RegExp("<!-- " + name + ":start -->([\\s\\S]*?)<!-- " + name + ":end -->"));
  return m ? m[1] : "";
}
const idsIn = text => [...new Set(text.match(/\b(?:EX|GR|PR|PF|TE|ST|LB|OP)-\d{2}\b/g) || [])].sort();

describe("Phase G scorecard — the data table", () => {
  it("both files exist", () => {
    expect(csvText.length, CSV_FILE + " is missing or empty").toBeGreaterThan(0);
    expect(md.length, MD_FILE + " is missing or empty").toBeGreaterThan(0);
  });

  it("the header names the ten owner fields plus domain and fix reference, in order", () => {
    expect(header).toEqual(HEADER);
  });

  it("every record has exactly the header's number of fields", () => {
    const bad = rawWidths.map((w, k) => [k + 2, w]).filter(([, w]) => w !== HEADER.length);
    expect(bad, "CSV lines with a wrong field count [line, fields]").toEqual([]);
  });

  it("160 rows with unique ids, 8 domains × 20, ids numbered 01–20 inside their domain", () => {
    expect(records.length).toBe(DOMAINS.length * PER_DOMAIN);
    const ids = records.map(r => r.id);
    expect(new Set(ids).size, "duplicate ids").toBe(ids.length);
    for (const d of DOMAINS) {
      const expected = Array.from({ length: PER_DOMAIN }, (_, k) => d + "-" + String(k + 1).padStart(2, "0"));
      expect(records.filter(r => r.domain === d).map(r => r.id).sort(), "domain " + d).toEqual(expected);
    }
    expect(records.filter(r => !DOMAINS.includes(r.domain)).map(r => r.id), "unknown domain").toEqual([]);
    expect(records.filter(r => r.id.slice(0, 2) !== r.domain).map(r => r.id), "id prefix differs from domain").toEqual([]);
  });

  it("only the four allowed statuses, now and after the approved phases", () => {
    expect(records.filter(r => !STATUSES.includes(r.status_main)).map(r => r.id + ": " + r.status_main)).toEqual([]);
    expect(records.filter(r => !STATUSES.includes(r.status_after_fix)).map(r => r.id + ": " + r.status_after_fix)).toEqual([]);
  });

  it("only the four severities and the five priority values", () => {
    expect(records.filter(r => !SEVERITIES.includes(r.severity)).map(r => r.id)).toEqual([]);
    expect(records.filter(r => !PRIORITIES.includes(r.priority)).map(r => r.id + ": " + r.priority)).toEqual([]);
  });

  it("description, measurement method and pass condition are never empty", () => {
    const empty = records.filter(r => ["description", "measurement_method", "pass_condition"].some(k => !String(r[k] || "").trim()));
    expect(empty.map(r => r.id)).toEqual([]);
  });

  it("every PASS (now or after the approved phases) carries non-empty evidence", () => {
    const bare = records.filter(r => (r.status_main === "PASS" || r.status_after_fix === "PASS") && !String(r.evidence || "").trim());
    expect(bare.map(r => r.id), "PASS rows without evidence").toEqual([]);
  });

  it("a row that is not a PASS says what improvement it needs and has a priority", () => {
    const missing = records.filter(r => r.status_main !== "PASS" && (!String(r.improvement_needed || "").trim()
      || r.improvement_needed.trim() === "—" || r.priority === "—"));
    expect(missing.map(r => r.id)).toEqual([]);
  });

  it("a status that changes after the approved phases names the phase and its review", () => {
    const unnamed = records.filter(r => r.status_after_fix !== r.status_main && !/المرحلة/.test(r.fix_reference || ""));
    expect(unnamed.map(r => r.id)).toEqual([]);
  });

  it("no PASS on main is lost by merging the approved phases", () => {
    expect(records.filter(r => r.status_main === "PASS" && r.status_after_fix !== "PASS").map(r => r.id)).toEqual([]);
  });
});

describe("Phase G scorecard — the markdown agrees with the table", () => {
  const totals = block("scorecard-totals");
  /** Table lines of the totals block whose second cell is a code span: `EX` … or `ALL`. */
  const lines = totals.split("\n").map(l => l.trim()).filter(l => l.startsWith("|"))
    .map(l => l.split("|").slice(1, -1).map(c => c.trim()))
    .filter(cells => /^`[A-Z]+`$/.test(cells[1] || ""));
  const byCode = Object.fromEntries(lines.map(cells => [cells[1].replace(/`/g, ""), cells]));

  it("the totals block lists each domain once and the overall line", () => {
    expect(Object.keys(byCode).sort()).toEqual([...DOMAINS, "ALL"].sort());
    expect(lines.length).toBe(DOMAINS.length + 1);
  });

  it("per-domain counts and scores on main and after the approved phases match the table (NOT TESTED is not a pass)", () => {
    for (const d of DOMAINS) {
      const rows = records.filter(r => r.domain === d);
      const cells = byCode[d] || [];
      const want = [count(rows, "status_main", "PASS"), count(rows, "status_main", "FAIL"), count(rows, "status_main", "PARTIAL"),
        count(rows, "status_main", "NOT TESTED"), score(count(rows, "status_main", "PASS")),
        count(rows, "status_after_fix", "PASS"), score(count(rows, "status_after_fix", "PASS"))];
      expect(cells.slice(2, 9).map(Number), "domain " + d).toEqual(want);
    }
  });

  it("the overall line: totals, and the score is the mean of the eight domain scores without rounding", () => {
    const cells = byCode.ALL || [];
    const passMain = count(records, "status_main", "PASS"), passAfter = count(records, "status_after_fix", "PASS");
    const mean = passes => DOMAINS.map(d => score(records.filter(r => r.domain === d && r[passes] === "PASS").length))
      .reduce((a, b) => a + b, 0) / DOMAINS.length;
    expect(cells.slice(2, 9).map(Number)).toEqual([passMain, count(records, "status_main", "FAIL"), count(records, "status_main", "PARTIAL"),
      count(records, "status_main", "NOT TESTED"), mean("status_main"), passAfter, mean("status_after_fix")]);
    expect(passMain + count(records, "status_main", "FAIL") + count(records, "status_main", "PARTIAL")
      + count(records, "status_main", "NOT TESTED")).toBe(records.length);
  });

  it("the open critical / high list on main is exactly the critical or high rows that are FAIL or PARTIAL", () => {
    const want = records.filter(r => HIGH.has(r.severity) && (r.status_main === "FAIL" || r.status_main === "PARTIAL")).map(r => r.id).sort();
    expect(idsIn(block("scorecard-high-main"))).toEqual(want);
  });

  it("the open critical / high list after the approved phases is exactly those rows' status after the fix", () => {
    const want = records.filter(r => HIGH.has(r.severity) && (r.status_after_fix === "FAIL" || r.status_after_fix === "PARTIAL")).map(r => r.id).sort();
    expect(idsIn(block("scorecard-high-after"))).toEqual(want);
  });

  it("the list of critical / high criteria still NOT TESTED on main is exact", () => {
    const want = records.filter(r => HIGH.has(r.severity) && r.status_main === "NOT TESTED").map(r => r.id).sort();
    expect(idsIn(block("scorecard-untested-high"))).toEqual(want);
  });
});

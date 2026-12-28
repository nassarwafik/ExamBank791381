// Phase G — quality scorecard consistency check (docs/development/quality-scorecard-g.md and its data table
// docs/development/quality-scorecard-g.json). Dependency-free: Node fs + Vitest only, reading the real files (no fixtures).
// The table is JSON, not a spreadsheet file: api/tests/bagrut-fixture-bgr1.test.js keeps every spreadsheet format out
// of the repository. It fails BY NAME when the table loses a row or a field, carries a status outside the four allowed
// ones, scores a PASS without evidence, changes a status after an approved phase without naming the phase, or when the
// totals and the lists of open critical / high items written in the markdown no longer match the table.
// NOT TESTED is never counted as a pass.
// Phase G2 (re-score on a later main): the table now scores the G2 baseline; the G statuses stay in the data (`g_status`) and in the
// markdown (block scorecard-totals-g), and every status that differs from G is listed in `g2_changes` with its G status, its G2
// status, its evidence and the merged pull request(s) behind it. The test fails BY NAME when a status changes without such an entry,
// when an entry does not match the table, names no merged pull request or carries no evidence, or when the G totals or the list of
// changes written in the markdown no longer match the data.
// Review Fix 1 of G2: the criteria themselves (description, measurement method, pass condition, severity, in table order) and the
// G status column are pinned by SHA-256 digests taken from the G table as merged (610d3bb4), and the critical and high criteria are
// pinned by name. A change to a criterion's text or severity, or a consistent rewrite of the G column, fails the test BY NAME; it can
// only pass again by an owner decision that updates the pin in a reviewed pull request (the owner's rule: acceptance criteria are not
// changed to raise the score).
// Review Fix 1b of G2: committed evidence never points to a temporary session file (a path under /tmp/, a session scratch folder);
// a reviewer or the owner cannot open one. Measurements made outside the repository's tests are kept, with their method, head and
// date, in docs/development/quality-scorecard-g2-evidence.md, and every evidence string citing that file names a section it has.
// Review Fix 2 of G2: every file a scorecard, plan or evidence text cites in code marks exists in the repository at the head (a path
// with a folder must exist there; a bare file name must name a file somewhere in the tree). A review verdict is cited by the merged
// pull request on GitHub that records it («الطلب N»), never by a session review file.
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILE = "docs/development/quality-scorecard-g.json";
const MD_FILE = "docs/development/quality-scorecard-g.md";
const PLAN_FILE = "docs/development/master-execution-plan-97.md";
const EVIDENCE_FILE = "docs/development/quality-scorecard-g2-evidence.md";
/** Strings that only a temporary session file can carry. */
const SESSION_PATHS = ["/tmp/", "scratchpad", "G2-ev/", "G2-audit/"];
const read = rel => (fs.existsSync(path.join(ROOT, rel)) ? fs.readFileSync(path.join(ROOT, rel), "utf8") : "");

const HEADER = ["id", "domain", "description", "severity", "measurement_method", "pass_condition", "status_main", "evidence",
  "improvement_needed", "priority", "status_after_fix", "fix_reference"];
const DOMAINS = ["EX", "GR", "PR", "PF", "TE", "ST", "LB", "OP"];
const STATUSES = ["PASS", "FAIL", "PARTIAL", "NOT TESTED"];
const SEVERITIES = ["حرجة", "عالية", "متوسطة", "منخفضة"];
const HIGH = new Set(["حرجة", "عالية"]);
const PRIORITIES = ["P0", "P1", "P2", "P3", "—"];
const PER_DOMAIN = 20;
const BASELINE = "f4fcd38a32d4e8f58bfb807af417d36f35843d1b"; // G2: main measured by the re-score (merge of #1015)
const G_BASELINE = "d394eae077653b65b4b9a416360b54402ad8f0e3"; // G: main measured by the first score (merge of #977)

/** SHA-256 of JSON.stringify(rows.map(r => [id, domain, description, measurement_method, pass_condition, severity])), as in G. */
const CRITERIA_DIGEST = "b0fbf47ee1cc4f18c170465ff3e3836911e9521244a914fa05affd4c5154867b";
/** SHA-256 of JSON.stringify(rows.map(r => [id, g_status[id]])): the G statuses as merged in G (status_main of 610d3bb4). */
const G_STATUS_DIGEST = "17b67ee5e7883cabe1aec9f74f6777e45e6c5c9ec97d17bafbc6d70da4b53035";
const CRITICAL_IDS = ["EX-01", "EX-02", "EX-03", "EX-14", "EX-16", "EX-20", "GR-01", "GR-04", "GR-07", "GR-08", "GR-09", "GR-10",
  "GR-11", "PR-01", "PR-02", "PR-04", "PR-06", "PR-07", "PR-08", "PR-10", "PR-19", "PF-10", "LB-01", "LB-02", "LB-03", "LB-17",
  "OP-01", "OP-02"];
const HIGH_IDS = ["EX-04", "EX-05", "EX-07", "EX-08", "EX-09", "EX-10", "EX-11", "EX-13", "EX-15", "EX-18", "GR-02", "GR-03",
  "GR-05", "GR-06", "GR-12", "GR-13", "GR-14", "GR-15", "GR-16", "GR-20", "PR-03", "PR-05", "PR-09", "PR-11", "PR-13", "PR-16",
  "PR-18", "PR-20", "PF-01", "PF-06", "PF-07", "PF-11", "PF-12", "PF-13", "PF-14", "PF-15", "TE-01", "TE-09", "TE-15", "ST-01",
  "ST-03", "ST-04", "ST-12", "ST-14", "ST-15", "ST-17", "ST-18", "LB-04", "LB-05", "LB-06", "LB-07", "LB-08", "LB-13", "LB-19",
  "OP-07", "OP-08", "OP-10", "OP-11", "OP-12", "OP-14", "OP-15", "OP-19"];
const sha256 = text => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const dataText = read(DATA_FILE);
const md = read(MD_FILE);
let data = {}, parseError = "";
try { data = dataText ? JSON.parse(dataText) : {}; } catch (e) { parseError = String(e && e.message); }
const header = Array.isArray(data.fields) ? data.fields : [];
const raw = Array.isArray(data.rows) ? data.rows : [];
const records = raw.map(r => Object.fromEntries(HEADER.map(h => [h, typeof r?.[h] === "string" ? r[h] : undefined])));
const approved = Array.isArray(data.approved_phases) ? data.approved_phases : [];
const merged = Array.isArray(data.merged_phases) ? data.merged_phases : [];
const inReview = Array.isArray(data.in_review_phases) ? data.in_review_phases : [];
const gStatus = data.g_status && typeof data.g_status === "object" && !Array.isArray(data.g_status) ? data.g_status : {};
const g2Changes = Array.isArray(data.g2_changes) ? data.g2_changes : [];
/** Evidence that only says «nothing» — a dash, «لا يوجد», «لا شيء», N/A — is no evidence. */
const PLACEHOLDER = /^(?:[-–—_.…\s]*|لا يوجد|لا شيء|لا دليل|n\/?a|none|tbd)$/i;
/** Evidence must point at something checkable: a code span (a path, a SHA, a workflow), a run id, or a NAMED phase report
 *  («تقرير المرحلة E …», «تقرير D …»). The bare word «تقرير» names nothing and is not evidence. */
const POINTS_AT_SOMETHING = /`[^`]+`|\b\d{8,}\b|تقرير (?:المرحلة )?[A-Z][A-Z0-9-]*(?![A-Za-z])/;
const hasEvidence = text => { const t = String(text || "").trim(); return !PLACEHOLDER.test(t) && POINTS_AT_SOMETHING.test(t); };

const count = (rows, key, status) => rows.filter(r => r[key] === status).length;
const score = passes => passes * 0.5; // the roadmap's rule: each passing, documented criterion is worth half a point

/** The block between <!-- name:start --> and <!-- name:end --> in the markdown ("" when missing). */
function block(name) {
  const m = md.match(new RegExp("<!-- " + name + ":start -->([\\s\\S]*?)<!-- " + name + ":end -->"));
  return m ? m[1] : "";
}
const idsIn = text => [...new Set(text.match(/\b(?:EX|GR|PR|PF|TE|ST|LB|OP)-\d{2}\b/g) || [])].sort();

describe("Phase G scorecard — the data table", () => {
  it("both files exist, the table is valid JSON and names its baseline", () => {
    expect(dataText.length, DATA_FILE + " is missing or empty").toBeGreaterThan(0);
    expect(md.length, MD_FILE + " is missing or empty").toBeGreaterThan(0);
    expect(parseError, "JSON parse error").toBe("");
    expect(data.phase).toBe("G");
    expect(data.rescore).toBe("G2");
    expect(data.baseline).toBe(BASELINE);
    expect(data.g_baseline).toBe(G_BASELINE);
    expect(md).toContain(BASELINE);
    expect(md).toContain(G_BASELINE);
  });

  it("the field list names the ten owner fields plus domain and fix reference, in order", () => {
    expect(header).toEqual(HEADER);
  });

  it("every row has exactly those fields, each a string", () => {
    const bad = raw.map((r, k) => [k, r && typeof r === "object" ? Object.keys(r) : []])
      .filter(([k, keys]) => keys.join() !== HEADER.join() || HEADER.some(h => typeof raw[k][h] !== "string"))
      .map(([k]) => (raw[k] && raw[k].id) || "#" + k);
    expect(bad, "rows with missing, extra, reordered or non-string fields").toEqual([]);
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

  it("every PASS (now or after the approved phases) carries real evidence, not a placeholder", () => {
    const bare = records.filter(r => (r.status_main === "PASS" || r.status_after_fix === "PASS") && !hasEvidence(r.evidence));
    expect(bare.map(r => r.id), "PASS rows without evidence").toEqual([]);
  });

  it("a row that is not a PASS says what improvement it needs and has a priority", () => {
    const missing = records.filter(r => r.status_main !== "PASS" && (!String(r.improvement_needed || "").trim()
      || r.improvement_needed.trim() === "—" || r.priority === "—"));
    expect(missing.map(r => r.id)).toEqual([]);
  });

  it("the approved phases are reviewed CLEAN and unmerged; the merged ones are named with their pull request", () => {
    // The list may be empty (every approved phase merged): then no status may change after the fix (next test).
    expect(Array.isArray(data.approved_phases), "approved_phases is a list").toBe(true);
    expect(merged.length, "merged_phases").toBeGreaterThan(0);
    const bad = approved.filter(p => !/^[A-Z][A-Z0-9]*$/.test(String(p.phase)) || !/^review-[A-Za-z0-9-]+\.md$/.test(String(p.review))
      || p.verdict !== "نظيف" || !/^[0-9a-f]{8,40}$/.test(String(p.head)) || !/^[0-9a-f]{8,40}$/.test(String(p.reviewed_head)));
    expect(bad.map(p => p.phase), "approved phases without a phase id, a review file, a CLEAN verdict or heads").toEqual([]);
    const badMerged = merged.filter(p => !/^[A-Z][A-Z0-9]*$/.test(String(p.phase)) || !Number.isInteger(p.pr) || !/^[0-9a-f]{40}$/.test(String(p.merge)));
    expect(badMerged.map(p => p.phase), "merged phases without a pull request or merge SHA").toEqual([]);
    const both = approved.map(p => p.phase).filter(id => merged.some(m => m.phase === id));
    expect(both, "a phase cannot be both approved-unmerged and merged").toEqual([]);
  });

  it("phases still in review are named with their review report, are not CLEAN, and are neither approved nor merged", () => {
    expect(Array.isArray(data.in_review_phases), "in_review_phases is a list").toBe(true);
    const bad = inReview.filter(p => !/^[A-Z][A-Z0-9]*$/.test(String(p.phase)) || !/^review-[A-Za-z0-9-]+\.md$/.test(String(p.review))
      || p.verdict === "نظيف" || !String(p.verdict || "").trim() || !/^[0-9a-f]{8,40}$/.test(String(p.head)));
    expect(bad.map(p => p.phase), "in-review phases without a phase id, a review file, a verdict that is not CLEAN or a head").toEqual([]);
    const elsewhere = inReview.map(p => p.phase).filter(id => approved.some(p => p.phase === id) || merged.some(p => p.phase === id));
    expect(elsewhere, "a phase in review cannot also be approved or merged").toEqual([]);
  });

  it("a status that changes after the approved phases names an approved phase AND its CLEAN review report (a merged or in-review phase lifts nothing)", () => {
    const named = r => approved.some(p => new RegExp("المرحلة " + p.phase + "(?![A-Za-z0-9])").test(r.fix_reference || "")
      && (r.fix_reference || "").includes(p.review) && (r.fix_reference || "").includes(p.verdict));
    const unnamed = records.filter(r => r.status_after_fix !== r.status_main && !named(r));
    expect(unnamed.map(r => r.id), "upgrades without an approved phase and its review").toEqual([]);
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

  it("the markdown lists exactly the approved and in-review phases with their review reports, and the merged ones with their pull request and merge", () => {
    const text = block("scorecard-approved");
    const rows = text.split("\n").map(l => l.trim()).filter(l => l.startsWith("|"))
      .map(l => l.split("|").slice(1, -1).map(c => c.trim())).filter(c => /^`[A-Z][A-Z0-9]*`$/.test(c[0] || ""));
    const listed = rows.map(c => c[0].replace(/`/g, "")).sort();
    expect(listed).toEqual([...approved.map(p => p.phase), ...merged.map(p => p.phase), ...inReview.map(p => p.phase)].sort());
    for (const p of [...approved, ...inReview]) expect(rows.find(c => c[0] === "`" + p.phase + "`")?.join(" ") || "", p.phase).toContain(p.review);
    for (const p of merged) expect(rows.find(c => c[0] === "`" + p.phase + "`")?.join(" ") || "", p.phase).toContain(String(p.pr));
    for (const p of merged) expect(rows.find(c => c[0] === "`" + p.phase + "`")?.join(" ") || "", p.phase).toContain(p.merge.slice(0, 8));
  });

  it("the list of critical / high criteria still NOT TESTED on main is exact", () => {
    const want = records.filter(r => HIGH.has(r.severity) && r.status_main === "NOT TESTED").map(r => r.id).sort();
    expect(idsIn(block("scorecard-untested-high"))).toEqual(want);
  });
});

describe("Phase G2 re-score — the G column stays and every change is named", () => {
  it("the G status of all 160 criteria is kept, in table order, with the four allowed statuses", () => {
    expect(Object.keys(gStatus), "g_status ids").toEqual(records.map(r => r.id));
    expect(Object.entries(gStatus).filter(([, s]) => !STATUSES.includes(s)).map(([id, s]) => id + ": " + s)).toEqual([]);
  });

  it("every status that differs from G has exactly one change entry, and every entry is such a status", () => {
    const differs = records.filter(r => gStatus[r.id] !== r.status_main).map(r => r.id).sort();
    const listed = g2Changes.map(c => c && c.id).sort();
    expect(listed, "changes listed vs statuses that differ from G").toEqual(differs);
    expect(new Set(listed).size, "a criterion listed twice").toBe(listed.length);
  });

  it("each change names its G status, its G2 status, real evidence and merged pull requests", () => {
    const byId = Object.fromEntries(records.map(r => [r.id, r]));
    const mergedPrs = new Set(merged.map(p => p.pr));
    const bad = g2Changes.filter(c => !c || c.g !== gStatus[c.id] || c.g2 !== byId[c.id]?.status_main || !STATUSES.includes(c.g2)
      || !hasEvidence(c.evidence) || !Array.isArray(c.prs) || c.prs.length === 0 || c.prs.some(n => !Number.isInteger(n) || !mergedPrs.has(n)));
    expect(bad.map(c => (c && c.id) || "?"), "change entries that do not match the table, lack evidence or name no merged pull request").toEqual([]);
  });

  it("each pull request a change names is cited in that change's own evidence («الطلب N»)", () => {
    const missing = g2Changes.flatMap(c => (Array.isArray(c?.prs) ? c.prs : [])
      .filter(n => !new RegExp("الطلب " + n + "(?![0-9])").test(String(c.evidence || ""))).map(n => c.id + " #" + n));
    expect(missing, "pull requests named by a change but not cited in its evidence").toEqual([]);
  });

  it("a status raised to PASS carries the same evidence in its row as in its change entry", () => {
    const byId = Object.fromEntries(records.map(r => [r.id, r]));
    const bad = g2Changes.filter(c => c && c.g2 === "PASS" && byId[c.id]?.evidence !== c.evidence);
    expect(bad.map(c => c.id)).toEqual([]);
  });

  it("the G totals block in the markdown matches the kept G statuses (NOT TESTED is not a pass)", () => {
    const lines = block("scorecard-totals-g").split("\n").map(l => l.trim()).filter(l => l.startsWith("|"))
      .map(l => l.split("|").slice(1, -1).map(c => c.trim())).filter(cells => /^`[A-Z]+`$/.test(cells[1] || ""));
    const byCode = Object.fromEntries(lines.map(cells => [cells[1].replace(/`/g, ""), cells]));
    expect(Object.keys(byCode).sort()).toEqual([...DOMAINS, "ALL"].sort());
    const g = id => gStatus[id];
    for (const d of DOMAINS) {
      const ids = records.filter(r => r.domain === d).map(r => r.id);
      const n = s => ids.filter(id => g(id) === s).length;
      expect((byCode[d] || []).slice(2, 7).map(Number), "G domain " + d).toEqual([n("PASS"), n("FAIL"), n("PARTIAL"), n("NOT TESTED"), score(n("PASS"))]);
    }
    const all = s => records.filter(r => g(r.id) === s).length;
    const mean = DOMAINS.map(d => score(records.filter(r => r.domain === d && g(r.id) === "PASS").length)).reduce((a, b) => a + b, 0) / DOMAINS.length;
    expect((byCode.ALL || []).slice(2, 7).map(Number), "G overall").toEqual([all("PASS"), all("FAIL"), all("PARTIAL"), all("NOT TESTED"), mean]);
  });

  it("the markdown lists exactly the changed criteria, each with its G status, its G2 status and its pull requests", () => {
    const text = block("scorecard-g2-changes");
    expect(idsIn(text), "criteria in the changes block").toEqual(g2Changes.map(c => c.id).sort());
    const rows = text.split("\n").map(l => l.trim()).filter(l => l.startsWith("|")).map(l => l.split("|").slice(1, -1).map(c => c.trim()));
    for (const c of g2Changes) {
      const row = rows.find(cells => cells[0] === c.id) || [];
      expect(row[1], c.id + " G status").toBe("`" + c.g + "`");
      expect(row[2], c.id + " G2 status").toBe("`" + c.g2 + "`");
      for (const n of c.prs) expect(row.join(" "), c.id + " names #" + n).toMatch(new RegExp("(?<![0-9])" + n + "(?![0-9])"));
    }
  });
});

describe("Phase G2 re-score — the criteria and the G column are pinned", () => {
  it("no criterion's description, measurement method, pass condition or severity changed since G (digest pinned)", () => {
    const now = JSON.stringify(raw.map(r => [r?.id, r?.domain, r?.description, r?.measurement_method, r?.pass_condition, r?.severity]));
    expect(sha256(now), "criteria digest: a criterion's text or severity changed; only an owner decision may update the pin").toBe(CRITERIA_DIGEST);
  });

  it("the critical and the high criteria are exactly the pinned ones", () => {
    expect(raw.filter(r => r?.severity === "حرجة").map(r => r.id), "critical criteria").toEqual(CRITICAL_IDS);
    expect(raw.filter(r => r?.severity === "عالية").map(r => r.id), "high criteria").toEqual(HIGH_IDS);
  });

  it("the G status column is the one merged in G (digest pinned)", () => {
    const now = JSON.stringify(raw.map(r => [r?.id, gStatus[r?.id]]));
    expect(sha256(now), "G status digest: the G column was rewritten").toBe(G_STATUS_DIGEST);
  });
});

describe("Phase G2 re-score — evidence lives in committed files", () => {
  it("no committed scorecard, plan or evidence file points to a temporary session path (/tmp/)", () => {
    for (const rel of [DATA_FILE, MD_FILE, PLAN_FILE, EVIDENCE_FILE]) {
      const text = read(rel);
      expect(text.length, rel + " exists").toBeGreaterThan(0);
      for (const bad of SESSION_PATHS) expect(text.includes(bad), rel + " contains " + bad).toBe(false);
    }
  });

  it("every evidence string citing the committed evidence file names a section that file has", () => {
    const evidence = read(EVIDENCE_FILE);
    const sections = new Set([...evidence.matchAll(/^#{2,3} (\d+(?:\.\d+)?)\.? /gm)].map(m => m[1]));
    const citing = [...raw.map(r => [r?.id, r?.evidence]), ...g2Changes.map(c => ["change " + c?.id, c?.evidence])]
      .filter(([, ev]) => typeof ev === "string" && ev.includes(EVIDENCE_FILE));
    expect(citing.length, "rows citing " + EVIDENCE_FILE).toBeGreaterThan(0);
    for (const [id, ev] of citing) {
      const cited = [...ev.slice(ev.indexOf(EVIDENCE_FILE)).matchAll(/§(\d+(?:\.\d+)?)/g)].map(m => m[1]);
      expect(cited.length, id + " names a section of " + EVIDENCE_FILE).toBeGreaterThan(0);
      for (const sec of cited) expect(sections.has(sec), id + " cites §" + sec + " which " + EVIDENCE_FILE + " has").toBe(true);
    }
  });
});

const CITED_FILE = /`([^`\s]+?\.(?:md|json|js|mjs|cjs|ts|tsx|jsx|yml|yaml|css|html|sh|txt|log|tsv|py|cs|csv))(?::[\d,-]+)?`/g;
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "coverage"]);
const repoFileNames = () => {
  const names = new Set();
  const walk = dir => {
    for (const name of fs.readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue;
      const full = path.join(dir, name);
      let st; try { st = fs.statSync(full); } catch { continue; }
      if (st.isDirectory()) walk(full); else names.add(name);
    }
  };
  walk(ROOT);
  return names;
};

describe("Phase G2 re-score — every cited file exists in the repository", () => {
  it("each file cited in code marks in the scorecard, its markdown, the plan and the evidence file exists at the head", () => {
    const names = repoFileNames();
    const texts = [
      ...raw.flatMap(r => ["evidence", "improvement_needed", "fix_reference"].map(k => [r?.id + " " + k, r?.[k]])),
      ...g2Changes.map(c => ["change " + c?.id, c?.evidence]),
      [MD_FILE, md], [PLAN_FILE, read(PLAN_FILE)], [EVIDENCE_FILE, read(EVIDENCE_FILE)]
    ].filter(([, t]) => typeof t === "string");
    const missing = [];
    for (const [where, text] of texts) {
      for (const m of text.matchAll(CITED_FILE)) {
        const cited = m[1];
        const ok = cited.includes("/") ? !path.isAbsolute(cited) && fs.existsSync(path.join(ROOT, cited)) : names.has(cited);
        if (!ok) missing.push(where + ": " + cited);
      }
    }
    expect(missing, "files cited but absent from the repository (cite a merged pull request or a committed file instead)").toEqual([]);
  });
});

#!/usr/bin/env node
// BGR8 — «بجروتي+»: mutation proof for the production MEASURE of a report (PRIVACY invariant of the operational logs, AGENTS.md §9;
// design record docs/enterprise-bagrut-bgr-plan.md §22, runbook docs/operations-bagrut-pilot.md §7). What is mutated: that every report
// served leaves one `bagrut.report.measured` line with the right counts and flags, that the line never carries an id, a name or a grade,
// that nothing is measured without a report, and that a failing logger never changes the answer. Each mutant plants ONE defect and runs
// the phase's test files. Same engine and rules as scripts/mutate-bgr7.mjs (byte-for-byte, hash-verified restore). The killing test
// reported for a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr8.mjs            # the whole campaign
//   node scripts/mutate-bgr8.mjs BGR8-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-pilot-bgr8.test.js", "api/tests/bagrut-reports-bgr7.test.js"];
const ROUTE = "api/src/functions/bagrut-reports.js";
const OWNER = "api/src/functions/owner-bagrut.js";
const REPORT = "api/src/lib/bagrut/report.js";
const one = (id, what, file, find, replace) => ({ id: "BGR8-M" + id, what, edits: [{ file, find, replace }] });
const ROUTE_MEASURE = "    logReportMeasure(obs, { via: scope.via, exported: exporting, cards: cards && !exporting, classes: read.classIds.length, report });\n";
const OWNER_MEASURE = '      logReportMeasure(obs, { via: "owner", classes: homerooms.length, report });\n';

export const MUTANTS = [
  // Every report served is measured, with the right counts and flags.
  one(1, "the coordinator's and the homeroom teacher's reports are not measured", ROUTE, ROUTE_MEASURE, ""),
  one(2, "the owner's reading is not measured", OWNER, OWNER_MEASURE, ""),
  one(3, "the export is not told apart from a report", ROUTE, "exported: exporting, cards:", "exported: false, cards:"),
  one(4, "a report with the cards is not told apart", REPORT, "cards: cards === true,", "cards: false,"),
  one(5, "the classes measured are the scope's, not the classes read (`onlyClass`)", ROUTE, "classes: read.classIds.length, report });", "classes: scope.classIds.length, report });"),
  one(6, "the owner's reading is labelled as the coordinator's", OWNER, '{ via: "owner", classes:', '{ via: "layer", classes:'),
  one(7, "no duration is measured", REPORT, 'durationMs: typeof obs.durationMs === "function" ? obs.durationMs() : null', "durationMs: null"),
  one(8, "the measure is logged as a warning", REPORT, '    obs.logInfo("bagrut.report.measured", {', '    (obs.logWarn || obs.logInfo)("bagrut.report.measured", {'),
  // The line never carries an id, a name or a grade.
  one(9, "the line lists the students it counted", REPORT, "students: Number(report.totals && report.totals.students) || 0,", "students: report.students.map(s => s.studentId),"),
  // (A first M10 — the route passing `classIds` beside the counts — was EQUIVALENT: the line is built field by field from a fixed list, so
  // an extra argument never reaches it. This one changes what a field holds.)
  { id: "BGR8-M10", what: "the line names the classes read instead of counting them", edits: [
    { file: ROUTE, find: "classes: read.classIds.length, report });", replace: "classes: read.classIds, report });" },
    { file: REPORT, find: "classes: Number(classes) || 0,", replace: "classes," }] },
  one(11, "the line carries the counts by status", REPORT, "exams: Array.isArray(report.exams) ? report.exams.length : 0,", "exams: Array.isArray(report.exams) ? report.exams.length : 0, byStatus: report.totals.byStatus,"),
  { id: "BGR8-M12", what: "the route passes the whole cohort to the line", edits: [
    { file: REPORT, find: "      via: String(via || \"\"), export:", replace: "      via: String(via || \"\"), cohort: arguments[1].cohort, export:" },
    { file: ROUTE, find: "classes: read.classIds.length, report });", replace: "classes: read.classIds.length, cohort, report });" }] },
  // Nothing is measured without a report; a failing logger changes nothing.
  one(13, "a cohort without rules is measured as an empty report", ROUTE, "    if (!rules) return reply(200, { ok: true, via: scope.via, ruleSetId: null, cohort, report: null });",
    "    if (!rules) { logReportMeasure(obs, { via: scope.via, classes: read.classIds.length, report: { totals: { students: 0 }, exams: [] } }); return reply(200, { ok: true, via: scope.via, ruleSetId: null, cohort, report: null }); }"),
  one(14, "a refused `onlyClass` is measured", ROUTE, "    if (onlyClass && !scope.classIds.includes(onlyClass)) return NOT_FOUND();",
    "    if (onlyClass && !scope.classIds.includes(onlyClass)) { logReportMeasure(obs, { via: scope.via, classes: 0, report: { totals: { students: 0 }, exams: [] } }); return NOT_FOUND(); }"),
  one(15, "a failing logger breaks the report", REPORT, "  } catch { /* a log line never changes a report */ }", "  } finally { /* a log line never changes a report */ }"),
  // (A first M16 — the guard for a missing logger removed — was EQUIVALENT: the same call then throws inside the try, which swallows it.
  // This one pins the event's name, which the runbook's queries and alert read.)
  one(16, "the measure is logged under another name", REPORT, '    obs.logInfo("bagrut.report.measured", {', '    obs.logInfo("bagrut.report", {')
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};

// Importing this module (to read MUTANTS) runs nothing; the campaign runs only as a script.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
  process.on("exit", restoreAll);

  const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
  const results = [];
  for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
    for (const e of m.edits) if (!originals.has(e.file)) { const buf = readFileSync(path.join(root, e.file)); originals.set(e.file, { buf, hash: sha(buf) }); }
    // Apply every edit to the ORIGINAL text of its file (several edits on one file are applied in sequence).
    const next = new Map();
    let invalid = "";
    for (const e of m.edits) {
      const source = next.get(e.file) ?? originals.get(e.file).buf.toString("utf8");
      const count = source.split(e.find).length - 1;
      if (count !== 1) { invalid = "INVALID (find matched " + count + "× in " + e.file + ")"; break; }
      next.set(e.file, source.replace(e.find, e.replace));
    }
    if (invalid) { results.push({ ...m, verdict: invalid }); console.log(m.id + " " + invalid); continue; }
    let verdict, killer = "";
    try {
      for (const [file, text] of next) writeFileSync(path.join(root, file), text);
      const run = spawnSync("npx", ["vitest", "run", ...TESTS], { cwd: root, encoding: "utf8", timeout: 600000 });
      if (run.error && run.error.code === "ETIMEDOUT") verdict = "TIMEOUT";
      else if (run.status === 0) verdict = "SURVIVED";
      else {
        const out = (run.stdout || "") + (run.stderr || "");
        const failed = [...new Set([...out.matchAll(/FAIL\s+(\S+)\s+>\s+([^\n]+)/g)].map(f => f[1] + " > " + f[2].trim()))];
        verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
        killer = failed.join("\n               ");
      }
    } finally {
      for (const file of next.keys()) {
        const { buf, hash } = originals.get(file);
        writeFileSync(path.join(root, file), buf);
        if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exit(3); }
      }
    }
    results.push({ ...m, verdict, killer });
    console.log(m.id + " " + verdict + " — " + m.what + (killer ? "\n    killed by: " + killer : ""));
  }
  const git = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
  const status = git.stdout.trim();
  console.log("\nBGR8 measure: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

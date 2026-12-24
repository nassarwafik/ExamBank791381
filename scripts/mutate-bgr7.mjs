#!/usr/bin/env node
// BGR7 — «بجروتي+»: mutation proof for the reports (AUTHORITY, PRIVACY and GRADING invariants, AGENTS.md §9; design record
// docs/enterprise-bagrut-bgr-plan.md §21). What is mutated: who reads which class (the capability, the scope, `onlyClass`), the
// coordinator's export (layer only, a second factor of the last ten minutes, recorded BEFORE anything is read, never answered when it
// cannot be recorded), what a report carries (never the staff note, the identity number outside the export, a stored field spread in),
// that every row is the engine's and the counts are counts of those rows, the bounded parallel reads, the owner's reading (a recent
// step-up, no identity number), and what the screens write (a missing grade is never a zero; the export asks the code; the owner's
// report is read only when asked). Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as
// scripts/mutate-trial.mjs (byte-for-byte, hash-verified restore). The killing test reported for a mutant is EVERY failed test of its
// run, not the first one.
//
//   node scripts/mutate-bgr7.mjs            # the whole campaign
//   node scripts/mutate-bgr7.mjs BGR7-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-reports-bgr7.test.js", "api/tests/bagrut-records-bgr3.test.js", "api/tests/bagrut-scope-bgr2.test.js", "src/bagrutScreens/bagrut.reports.bgr7.test.tsx",
  "src/bagrutScreens/bagrutReportView.bgr7.test.ts", "src/owner/OwnerBagrutReport.bgr7.test.tsx"];
const ROUTE = "api/src/functions/bagrut-reports.js";
const OWNER = "api/src/functions/owner-bagrut.js";
const REPORT = "api/src/lib/bagrut/report.js";
const RECORDS = "api/src/lib/bagrut/records.js";
const SCOPE = "api/src/lib/bagrut/scope.js";
const CAPS = "api/src/lib/access/route-capabilities.js";
const TAB = "src/bagrutScreens/BagrutReports.tsx";
const VIEW = "src/bagrutScreens/bagrutReportView.ts";
const OWNER_SCREEN = "src/owner/OwnerBagrut.tsx";
const OWNER_REPORT = "src/owner/OwnerBagrutReport.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR7-M" + id, what, edits: [{ file, find, replace }] });
const AUDIT_CATCH = '      catch { return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة." } }; }';
const OWNER_ROSTER = "await readScopeRoster(container, await ownerCohortClasses(container, cohort, deps), deps)";
const OWNER_REPORT_CALL = "scopeReport({ compiled: rules.compiled, settings, homerooms, today: iso.slice(0, 10) })";

export const MUTANTS = [
  // Who reads which class.
  one(1, "the reports ask no capability (the earlier presets read them in the enforce mode)", ROUTE, "    if (capabilityDenial) return capabilityDenial;\n", ""),
  one(2, "the reports ask a capability every earlier preset holds", CAPS, '"bagrut-reports.js": { GET: "bagrut.reports.view", export: "bagrut.reports.view"', '"bagrut-reports.js": { GET: "bagrut.grades.view", export: "bagrut.grades.view"'),
  one(3, "`onlyClass` outside the scope is not refused", ROUTE, "    if (onlyClass && !scope.classIds.includes(onlyClass)) return NOT_FOUND();\n", ""),
  one(4, "`onlyClass` is ignored (the whole scope is read)", ROUTE, "    const read = onlyClass ? { ...scope, classIds: [onlyClass] } : scope;", "    const read = scope;"),
  one(5, "a homeroom the cohort lists counts without its pointer", SCOPE, "  return ids.filter((_, i) => current[i] === true);", "  return ids;"),
  one(6, "a student of another class is listed in each class of the scope", SCOPE, "      if (room === c && student &&", "      if (student &&"),
  one(7, "the class's student list is believed without the student's own document", SCOPE, ' && String(student.userId || "") === id && isStudentInClass(student, c.classId)) students.push', ") students.push"),
  // The coordinator's export.
  one(8, "the export takes the scope from the request (a homeroom teacher exports her class)", ROUTE, '      wanted = { cohortId, scope: "layer" };', '      wanted = { cohortId, scope: String(body.scope || "layer"), classId: String(body.classId || "") };'),
  one(9, "the export needs only the 4-hour factor, not one of the last ten minutes", ROUTE, ", ...(exporting ? { window: SENSITIVE_WINDOW_MS } : {}) });", " });"),
  one(10, "an export that cannot be recorded happens anyway", ROUTE, AUDIT_CATCH, "      catch { /* not recorded */ }"),
  one(11, "the export is not recorded", ROUTE, "    if (exporting) {\n      // Recorded before", "    if (false) {\n      // Recorded before"),
  { id: "BGR7-M12", what: "the export is recorded AFTER the students are read (an audit failure leaves the numbers read)", edits: [
    { file: ROUTE, find: "    const settings = await readSettings(container, cohortId, deps);\n    const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, read, deps, { identity: exporting }));\n", replace: "" },
    { file: ROUTE, find: "    if (exporting) {\n      // Recorded before", replace: "    const settings = await readSettings(container, cohortId, deps);\n    const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, read, deps, { identity: exporting }));\n    if (exporting) {\n      // Recorded before" }] },
  // What a report carries.
  { id: "BGR7-M13", what: "every report carries the identity numbers", edits: [
    { file: ROUTE, find: "readScopeRoster(container, read, deps, { identity: exporting })", replace: "readScopeRoster(container, read, deps, { identity: true })" },
    { file: ROUTE, find: "{ identity: exporting, cards: cards && !exporting, holds: principal }", replace: "{ identity: true, cards: cards && !exporting, holds: principal }" }] },
  one(14, "the export carries the students' cards", ROUTE, "cards: cards && !exporting, holds: principal }", "cards: cards || exporting, holds: principal }"),
  one(15, "any value of `cards` adds the cards", ROUTE, '      cards = q.get("cards") === "1";', '      cards = Boolean(q.get("cards"));'),
  one(16, "a report row carries the staff note", REPORT, "        grades, schoolItemsOpen:", "        staffNote: record.staffNote, grades, schoolItemsOpen:"),
  one(17, "a report row spreads the stored record", REPORT, "        grades, schoolItemsOpen:", "        ...record, grades, schoolItemsOpen:"),
  one(18, "the roster view with the identity number is used for every list", SCOPE, "  const view = identity === true ? bagrutStudentCardView : bagrutStudentView;", "  const view = bagrutStudentCardView;"),
  // Every row is the engine's; the counts are counts of the rows.
  one(19, "the disagreement of the estimate is never raised", REPORT, "estimateDisagrees: engine.estimateDisagrees(record.estimate ?? null, status),", "estimateDisagrees: false,"),
  one(20, "the classes are not counted", REPORT, "      count(klass.byStatus, status); count(totals.byStatus, status);", "      count(totals.byStatus, status);"),
  one(21, "a subject's students are not counted", REPORT, "        entry.taking += 1;\n", ""),
  one(22, "a subject is counted under one standing whatever it is", REPORT, "        count(entry.byStanding, subject.standing);", '        count(entry.byStanding, "passed");'),
  one(23, "a recorded grade outside the plan is left out of the grades sheet", REPORT, "  walk(card.others);\n", ""),
  one(24, "the grades sheet lists every questionnaire of the rules", REPORT, "c.rules.questionnaires.filter(q => usedQuestionnaires.has(q.key))", "c.rules.questionnaires"),
  one(25, "the magen of a coming exam is dropped", REPORT, "students.push({ studentId: s.userId, magen: exam.magen,", "students.push({ studentId: s.userId, magen: null,"),
  one(26, "«today» is a fixed day, not the server's", ROUTE, "    const today = new Date(nowMs).toISOString().slice(0, 10);", '    const today = "2026-12-02";'),
  one(27, "the records of a roster are given to the wrong students", RECORDS, "  students.forEach((s, i) => { s.record = read[i].record; });", "  students.forEach((s, i) => { s.record = read[(i + 1) % read.length].record; });"),
  one(28, "a layer's records are read without a bound", RECORDS, "storage.mapConcurrent(students, storage.getReadConcurrency(),", "storage.mapConcurrent(students, students.length || 1,"),
  one(29, "a storage error is answered as «no report»", ROUTE, '    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE"', '    return { status: 200, headers: NO_STORE, jsonBody: { ok: true, report: null, code: "BAGRUT_UNAVAILABLE"'),
  one(30, "the answer may be cached", ROUTE, "const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });", "const reply = (status, body) => ({ status, headers: {}, jsonBody: body });"),
  // The owner's reading.
  one(31, "the owner's report needs no recent step-up", OWNER, "      const denial = stepUpDenial(session, nowMs);\n      if (denial) return denial;\n      const q = request.query", "      const q = request.query"),
  one(32, "the owner's report of a cohort that does not exist is not refused", OWNER, "      const cohort = await readCohort(container, cohortId, deps);\n      if (!cohort) return COHORT_NOT_FOUND();\n", "      const cohort = (await readCohort(container, cohortId, deps)) || { cohortId, label: \"\", graduationYear: 0, homerooms: [], coordinators: [] };\n"),
  { id: "BGR7-M33", what: "the owner's report carries the identity numbers on its rows", edits: [
    { file: OWNER, find: OWNER_ROSTER + ");", replace: OWNER_ROSTER.slice(0, -1) + ", { identity: true }));" },
    { file: OWNER, find: OWNER_REPORT_CALL, replace: OWNER_REPORT_CALL.slice(0, -1) + ", { identity: true })" }] },
  one(34, "the owner's report carries the students' cards", OWNER, OWNER_REPORT_CALL, OWNER_REPORT_CALL.slice(0, -1) + ", { cards: true })"),
  one(35, "the owner's report counts a homeroom without its pointer", SCOPE, '  return { via: "owner", cohort, classIds: await currentHomerooms(container, cohort, deps) };', '  return { via: "owner", cohort, classIds: cohort.homerooms.map(h => h.classId) };'),
  // The screens.
  one(36, "the export is sent without the second-factor retry", TAB, "const exported = await run(() => bagrutApi.exportReport(token, scopeRef.cohortId));", "const exported = await bagrutApi.exportReport(token, scopeRef.cohortId);"),
  one(37, "the export is offered to the homeroom teacher", TAB, "        {layer && (\n          <button", "        {true && (\n          <button"),
  one(38, "the layer's printed cards are the whole layer, not the chosen class", TAB, "...(layer ? { onlyClass: cardsClass } : {})", "...{}"),
  one(39, "«يحتاج متابعة» lists the eligible too", VIEW, '  return report.students.filter(s => s.status !== "eligible").sort(', "  return report.students.slice().sort("),
  one(40, "an unknown status is hidden (no words)", VIEW, 'const UNKNOWN = "غير محدَّدة";', 'const UNKNOWN = "";'),
  one(41, "a missing grade is written as a zero", VIEW, '  return (grade.missingReason && MISSING[grade.missingReason]) || "لم يُمتحن";', "  return 0;"),
  one(42, "a questionnaire with nothing recorded is a zero", VIEW, '  if (!grade) return "";', "  if (!grade) return 0;"),
  one(43, "the identity column is added when the numbers came, asked or not", VIEW, "  const id = identity && report.students.some(", "  const id = report.students.some("),
  one(44, "the print carries the identity numbers", VIEW, "summarySection(report), followUpSection(report, false), examsSection(report, false)", "summarySection(report), followUpSection(report, true), examsSection(report, true)"),
  one(45, "a subject still open is written as its final", VIEW, ' && (subject.standing === "passed" || subject.standing === "failed") ? subject.final', " ? subject.final"),
  one(46, "the owner's report is read before the owner asks", OWNER_SCREEN, "      {reading && (\n        <Suspense", "      {true && (\n        <Suspense"),
  one(47, "the owner's second factor is not asked (the refusal is only an error)", OWNER_REPORT, '      if (r.code === "STEP_UP_REQUIRED") { setStepUp(true); return; }\n', ""),
  one(48, "a 401 does not sign the owner out", OWNER_REPORT, "      if (r.status === 401) { onSignedOut(); return; }\n", "")
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};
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
console.log("\nBGR7 reports: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

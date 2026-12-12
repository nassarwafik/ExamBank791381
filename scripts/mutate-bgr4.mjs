#!/usr/bin/env node
// BGR4 — «بجروتي+»: mutation proof for the Excel import — the reading of a workbook (what is a grade, what is reported and never
// imported silently), the matching by identity number, and the resumable, idempotent application (GRADING, DURABILITY and
// AUTHORITY invariants, AGENTS.md §9; design record docs/enterprise-bagrut-bgr-plan.md §6, §18). Each mutant plants ONE defect and
// runs the phase's three test files. Same engine and rules as scripts/mutate-trial.mjs (byte-for-byte, hash-verified restore).
//
// The workbook reading is mutated in its TypeScript source; the API reads its compiled copy, so each such mutant also rebuilds the
// shared output before the tests and the restore rebuilds it again (the drift guard is not among the tests: a mutant must be killed
// by a test of behaviour).
//
//   node scripts/mutate-bgr4.mjs            # the whole campaign
//   node scripts/mutate-bgr4.mjs BGR4-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrut/import/workbook.bgr4.test.ts", "src/reports/xlsxReadWorkbook.bgr4.test.ts", "api/tests/bagrut-import-bgr4.test.js"];
const WORKBOOK = "src/bagrut/import/workbook.ts";
const READER = "src/reports/xlsxRead.ts";
const IMPORT = "api/src/lib/bagrut/import.js";
const RECORDS = "api/src/lib/bagrut/records.js";
const ROUTE = "api/src/functions/bagrut-import.js";
const one = (id, what, file, find, replace) => ({ id: "BGR4-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // What is a grade, and what is only reported.
  one(1, "a blank cell is imported as a zero", WORKBOOK, "        if (!cell) continue;\n        const q = col.role.questionnaire;", "        const q = col.role.questionnaire;\n        if (!cell) { values[q] = { status: \"graded\", exam: 0 }; continue; }"),
  one(2, "a grade above 100 is imported", WORKBOOK, '          else if (cell.v < 0 || cell.v > 100) refuse("gradeOutOfRange");\n', ""),
  one(3, "a grade that is not an integer is imported", WORKBOOK, '          if (!Number.isInteger(cell.v)) refuse("gradeNotAnInteger");\n          else if (cell.v < 0', "          if (cell.v < 0"),
  one(4, "«חסם» is not a status (the cell is refused as unknown text)", WORKBOOK, 'Object.freeze({ "חסם": "blocked", "חשד": "suspected" })', 'Object.freeze({ "חשד": "suspected" })'),
  one(5, "a computed final column is imported as if it were a questionnaire", WORKBOOK, "      if (isFormulaColumn(col)) return { kind: \"final\", subjectId: null };\n", ""),
  one(6, "a column is matched by its position when its header is unknown", WORKBOOK, "      return { kind: \"unknown\", hasValues: dataRows.some(r => cells[col + r] !== undefined) };", "      return { kind: \"questionnaire\", questionnaire: c.rules.questionnaires[0].key };"),
  one(7, "a final reading another subject's column is not reported", WORKBOOK, '        if (parsed.terms.some(t => !weightOf.has(t.col))) { cross.push(ref); reason(ref, "crossSubjectReference"); }\n', ""),
  one(8, "a broken reference is not reported", WORKBOOK, '        if (parsed.kind === "broken") { broken.push(ref); reason(ref, "brokenReference"); continue; }', '        if (parsed.kind === "broken") continue;'),
  one(9, "formula weights that are not the rules' are not reported", WORKBOOK, "{ weights.push(ref); reason(ref, \"formulaWeightsDiffer\"); }", "{ /* not reported */ }"),
  one(10, "a blank treated as zero by a formula is not reported", WORKBOOK, '        if (read.some(x => x === undefined)) { blanks.push(ref); reason(ref, "blankTreatedAsZero"); }\n', ""),
  one(11, "a title naming another class is not reported", WORKBOOK, "    if (titleText !== null && !textKey(titleText).startsWith(textKey(sheet.name))) finding(", "    if (false) finding("),
  one(12, "a final that differs from the engine's is not listed", WORKBOOK, "        if (result.state === \"final\" && result.final === shown) continue;", "        if (result.state === \"final\") continue;"),
  one(13, "the header row is assumed to be the first row", WORKBOOK, "    const headerRow = header.row;", "    const headerRow = 1;"),
  // (A first M14 read the weight with Math.floor(Number(weight) * 1000). It SURVIVED and is EQUIVALENT: for every weight from 0.001 to
  // 0.999 with up to three decimals — checked exhaustively — that product floors to the same integer. It was replaced by this one.)
  one(14, "a formula weight with more than three decimals is silently cut", WORKBOOK, "    if (fraction.length > 3 && /[1-9]/.test(fraction.slice(3))) return { kind: \"unrecognised\" };\n", ""),
  one(15, "a client's grid is not checked before it is read", WORKBOOK, "      if (!at || at.row < 1 || at.row > GRID_LIMITS.rows || columnNumber(at.col) > GRID_LIMITS.columns || ++total > GRID_LIMITS.cells) return [\"GRID_BOUNDS\"];\n", ""),
  // The reader.
  one(16, "a shared formula is not moved for the cells that use it", READER, "cell.f = shiftFormula(master.text, at[0] - master.at[0], at[1] - master.at[1]);", "cell.f = master.text;"),
  one(17, "only the first sheet is read", READER, "  for (const { name, path } of paths) {\n    const xml = await readPart(b, entries, path);", "  for (const { name, path } of paths.slice(0, 1)) {\n    const xml = await readPart(b, entries, path);"),
  one(18, "an error cell is read as empty", READER, '      if (type === "e") { if (raw) cell.e = raw; }', '      if (type === "e") { /* dropped */ }'),
  // Identity, and what is stored.
  one(19, "an account outside the cohort is matched (its existence is disclosed, and it would be written)", IMPORT, "      const found = userId ? await readScopeStudent(container, scope, userId, deps) : null;", "      const found = userId ? { classId } : null;"),
  one(20, "the same identity twice in the file is imported", IMPORT, '    else if (count.get(identity) > 1) out.state = "duplicateIdentity";\n', ""),
  one(21, "a student of another homeroom than the sheet's is imported without acceptance", IMPORT, '        out.state = found.classId === classId ? "ready" : "otherClass";', '        out.state = "ready";'),
  one(22, "a sheet nobody mapped is imported into a class", IMPORT, "    if (typeof classId === \"string\" && scope.classIds.includes(classId)) classOfSheet.set(sheet.name, classId);", "    classOfSheet.set(sheet.name, typeof classId === \"string\" && scope.classIds.includes(classId) ? classId : scope.classIds[0]);"),
  one(23, "the batch stores the identity number", IMPORT, "    rows: rows.map(r => ({ key: r.key, state: r.state, ...(r.userId ? { userId: r.userId, values: r.values, estimate: r.estimate } : {}) })),", "    rows: rows.map((r, i) => ({ key: r.key, state: r.state, identity: identities[i], ...(r.userId ? { userId: r.userId, values: r.values, estimate: r.estimate } : {}) })),"),
  one(24, "a preview writes the student's record", IMPORT, "        const plan = planRow(record, row.values, row.estimate, new Set());", "        const plan = planRow(record, row.values, row.estimate, new Set());\n        if (plan.ops.length) await saveStudent(container, plan.ops, { cohortId, studentId: userId, expectedRev: record.rev, actor: ctx.actor, actorName: \"\", source: \"import:preview\", nowMs: ctx.nowMs, compiled, deps });"),
  // Applying.
  one(25, "a report other than the one the coordinator saw is applied", IMPORT, '  if (batch.reportDigest !== input.reportDigest) throw new ImportError(409, "BAGRUT_IMPORT_REPORT_CHANGED");\n', ""),
  // (M26, M27: anchored on the application's own lines — BGR41's approval and BGR42's revert have lines of the same text.)
  one(26, "a batch is applied under rules that changed after its preview", IMPORT, '  if (batch.reportDigest !== input.reportDigest) throw new ImportError(409, "BAGRUT_IMPORT_REPORT_CHANGED");\n  if (batch.ruleSetId !== ctx.ruleSetId) throw new ImportError(409, "BAGRUT_IMPORT_RULES_CHANGED");\n', '  if (batch.reportDigest !== input.reportDigest) throw new ImportError(409, "BAGRUT_IMPORT_REPORT_CHANGED");\n'),
  one(27, "the application goes on when its audit record cannot be written", IMPORT, 'matched: eligible } }); }\n    catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }', 'matched: eligible } }); }\n    catch { /* ignored */ }'),
  one(28, "a manual entry is overwritten by a disagreeing workbook value", IMPORT, "{ conflicts.push(questionnaire); if (!accepted.has(questionnaire)) continue; }", "{ conflicts.push(questionnaire); }"),
  one(29, "a value already imported is imported again (a second change)", IMPORT, "    if (workbook && workbook.deleted !== true && same(workbook)) continue;                       // already imported\n", ""),
  one(30, "a student already applied is applied again on resume", IMPORT, "    if (done) { summary[done.gone ? \"skipped\" : done.changed ? \"applied\" : \"unchanged\"]++; changes += done.changed; continue; }\n", ""),
  one(31, "the ledger is not written after each student (a resume starts over)", IMPORT, "    batch = await storage.mutateJsonWithRetry(container, name, current => ({ ...current, applied: { ...current.applied, [row.userId]: entry } }));", "    batch = { ...batch, applied: { ...batch.applied, [row.userId]: entry } };"),
  one(32, "a student who left the scope after the preview is still written", IMPORT, "    if (!(await readScopeStudent(container, scope, row.userId, deps))) {\n      summary.skipped++;", "    if (false) {\n      summary.skipped++;"),
  one(33, "the workbook's value is a new attempt each time (no fixed id)", RECORDS, "    const index = attempts.findIndex(a => a.attemptId === WORKBOOK_ATTEMPT_ID);", "    const index = -1;"),
  one(34, "the content hash depends on the order the keys arrived in", IMPORT, 'return "{" + Object.keys(value).sort().map(', 'return "{" + Object.keys(value).map('),
  // The role.
  one(35, "applying needs no recent second factor", ROUTE, '...(action === "apply" ? { window: SENSITIVE_WINDOW_MS } : {}) });', "});"),
  one(36, "a homeroom teacher can import", ROUTE, 'const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, {', 'const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(body.scope || "layer"), classId: String(body.classId || "") }, {')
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
    if ([...next.keys()].includes(WORKBOOK)) spawnSync("node", ["scripts/build-shared-finalization.mjs"], { cwd: root, encoding: "utf8" });   // the API reads the compiled copy
    const run = spawnSync("npx", ["vitest", "run", ...TESTS], { cwd: root, encoding: "utf8", timeout: 600000 });
    if (run.error && run.error.code === "ETIMEDOUT") verdict = "TIMEOUT";
    else if (run.status === 0) verdict = "SURVIVED";
    else {
      const out = (run.stdout || "") + (run.stderr || "");
      const failed = out.match(/FAIL\s+(\S+)\s+>\s+([^\n]+)/);
      verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
      killer = failed ? failed[1] + " > " + failed[2].trim() : "";
    }
  } finally {
    for (const file of next.keys()) {
      const { buf, hash } = originals.get(file);
      writeFileSync(path.join(root, file), buf);
      if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exit(3); }
    }
    if ([...next.keys()].includes(WORKBOOK)) spawnSync("node", ["scripts/build-shared-finalization.mjs"], { cwd: root, encoding: "utf8" });   // the compiled copy back from the restored source
  }
  results.push({ ...m, verdict, killer });
  console.log(m.id + " " + verdict + " — " + m.what + (killer ? "\n    killed by: " + killer : ""));
}
const git = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
const status = git.stdout.trim();
console.log("\nBGR4 import: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

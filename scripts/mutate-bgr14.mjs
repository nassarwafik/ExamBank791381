#!/usr/bin/env node
// BGR14 — «بجروتي+»: mutation proof for the CORRECTED QUESTIONNAIRES (design record docs/enterprise-bagrut-bgr-plan.md §28): the seed's
// Computer Science and project weights from the school's table, the workbook import telling apart two levels that share questionnaires,
// and which subjects a student's grades make his. These decide a subject's final and which record a grade is read into (AGENTS.md §9:
// grading data). Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as scripts/mutate-bgr13.mjs
// (byte-for-byte, hash-verified restore). The killing test reported for a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr14.mjs             # the whole campaign
//   node scripts/mutate-bgr14.mjs BGR14-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.track.bgr14.test.tsx", "src/bagrutScreens/bagrut.scenario.bgr14.test.tsx", "src/bagrut/import/workbook.bgr14.test.ts", "src/bagrut/import/workbook.bgr4.test.ts", "src/bagrut/engine/engine.bgr1.test.ts", "src/bagrutScreens/bagrut.subjects.bgr12.test.tsx", "src/bagrutScreens/bagrut.sheet.bgr13.test.tsx"];
const SEED = "src/bagrut/seedRuleSet.ts";
const WORKBOOK = "src/bagrut/import/workbook.ts";
const VIEW = "src/bagrutScreens/bagrutView.ts";
// The API's report is computed by the generated engine (scripts/build-shared-finalization.mjs): the whole-class scenario is proven
// against THAT copy, so these mutants are planted in it (the engine's own tests prove the TypeScript source).
const CLASS_SUBJECTS = "src/bagrutScreens/BagrutClassSubjects.tsx";
const API_GRADES = "api/src/lib/shared-finalization/bagrut/engine/grades.js";
const API_CERTIFICATE = "api/src/lib/shared-finalization/bagrut/engine/certificate.js";
const one = (id, what, file, find, replace) => ({ id: "BGR14-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // The school's table.
  one(1, "Computer Science 5 is built on the 3-unit grade again (60 % + 40 %)", SEED, '["cs.ext", 300], ["cs.alt", 300], ["cs.ext5", 400]', '["subject:cs", 600], ["cs.ext5", 400]'),
  one(2, "Computer Science 5 weighs 899373 at 40 % and 899371 at 20 %", SEED, '["cs.ext", 300], ["cs.alt", 300], ["cs.ext5", 400]', '["cs.ext", 200], ["cs.alt", 400], ["cs.ext5", 400]'),
  one(3, "the Computer Science project keeps the old magen 50 %", SEED, '"project", "883589", "899589"), 300)', '"project", "883589", "899589"), 500)'),
  one(4, "the Computer Science project keeps the old main number 899589", SEED, 'withMain("883589", subject("cs.project"', 'withMain("899589", subject("cs.project"'),
  one(5, "the ICT project has no magen", SEED, 'm(q("ict.project", "פרוייקט מערכות תקשוב - 5 יח\\"ל", "project", "794589"), 300),', 'q("ict.project", "פרוייקט מערכות תקשוב - 5 יח\\"ל", "project", "794589"),'),
  one(6, "the older number is shown first for 899371 (the code a table shows is the first one)", SEED, '"external", "899371", "899381"), 300)', '"external", "899381", "899371"), 300)'),
  // The workbook import: two levels sharing questionnaires.
  one(7, "a tie in the vote is never settled: the 3-unit final column is unknown", WORKBOOK, "    if (ranked.length === 1 || ranked[0][1] > ranked[1][1]) return ranked[0][0];\n    const tied", "    if (ranked.length === 1 || ranked[0][1] > ranked[1][1]) return ranked[0][0];\n    if (ranked.length) return null;\n    const tied"),
  one(8, "a tie is settled without checking the formula read ALL of the level's questionnaires (a guess)", WORKBOOK, "      .filter(id => { const own = questionnairesOfSubject.get(id) || []; return own.length > 0 && own.every(q => read.has(q)); });", ";"),
  one(9, "a tie is never settled by the reading of every referenced column", WORKBOOK, "      finalSubject.set(col.col, decide(votes, read));", "      finalSubject.set(col.col, decide(votes, new Set()));"),
  // Which subjects a student's grades make his.
  one(10, "a grade of a questionnaire a planned level waits for adds the other level (Computer Science 3 for a student of 5)", VIEW, "return questionnairesOf(c, subjectId).some(key => !covered.has(key) && liveAttempts(record, key).length > 0);", "return questionnairesOf(c, subjectId).some(key => liveAttempts(record, key).length > 0);"),
  one(11, "a planned subject explains EVERY grade: a grade of 899271 for a student of Computer Science 3 is hidden", VIEW, "return questionnairesOf(c, subjectId).some(key => !covered.has(key) && liveAttempts(record, key).length > 0);", "return record.plan.subjects.length === 0 && questionnairesOf(c, subjectId).some(key => liveAttempts(record, key).length > 0);"),
  // The whole trial class against the independent calculation (bagrut.scenario.bgr14.test.tsx).
  one(12, "a retake counts the FIRST attempt, not the highest", API_GRADES, "reading.milli > counted.milli", "false"),
  one(13, "the magen is ignored: the exam alone is the questionnaire grade", API_GRADES, "const milli = (rules_1.PERMILLE - ratioPermille) * exam + ratioPermille * magen;", "const milli = rules_1.PERMILLE * exam;"),
  one(14, "a final is rounded down, not half up", API_GRADES, "const shifted = numerator + denominator / 2;", "const shifted = numerator;"),
  one(15, "a subject with a component missing gets a final anyway (the missing part a zero)", API_GRADES, 'missing.length ? "incomplete" : "final";', '"final";'),
  one(16, "a passed subject earns no units", API_CERTIFICATE, "groupEarned = Math.max(groupEarned, units);", "groupEarned = Math.max(groupEarned, 0);"),
  // BGR14.1 — the ready track, and «مسار الصف».
  one(17, "the ready track has no History requirement (a failed History leaves «eligible» again)", SEED, '      { slotId: "history", labels: { he: "היסטוריה", ar: "التاريخ" }, anyOf: ["history"] },\n', ""),
  one(18, "the major accepts Computer Science 3 (a 3-unit subject)", SEED, 'anyOf: ["physics", "biology", "cs5",', 'anyOf: ["physics", "biology", "cs", "cs5",'),
  one(19, "«مسار الصف» is never sent: each student keeps his own track", VIEW, "const track = trackId === undefined ? st.record.plan.trackId : trackId;", "const track = st.record.plan.trackId;"),
  one(20, "«مسار الصف» reaches only the students without a track", VIEW, "const track = trackId === undefined ? st.record.plan.trackId : trackId;", "const track = trackId === undefined || st.record.plan.trackId ? st.record.plan.trackId : trackId;"),
  one(21, "after the save the class track stays chosen (a second save would send it again)", CLASS_SUBJECTS, "if (!bad.length && results.length) { setChanges({}); setTrack(undefined); }", "if (!bad.length && results.length) { setChanges({}); }")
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
  console.log("\nBGR14 corrected questionnaires: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

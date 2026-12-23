#!/usr/bin/env node
// BGR13 — «بجروتي+»: mutation proof for the CLASS GRADE SHEET (design record docs/enterprise-bagrut-bgr-plan.md §27): the overview opened
// into every subject's components for the whole class, a subject built on a lower level showing that level's questionnaires, and which
// student's cells are open. These decide which grade is typed into which student's record (AGENTS.md §9: grading data written). Each
// mutant plants ONE defect and runs the phase's test files. Same engine and rules as scripts/mutate-bgr12.mjs (byte-for-byte,
// hash-verified restore). The killing test reported for a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr13.mjs             # the whole campaign
//   node scripts/mutate-bgr13.mjs BGR13-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.sheet.bgr13.test.tsx", "src/bagrutScreens/bagrut.subjects.bgr10.test.tsx", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx"];
const VIEW = "src/bagrutScreens/bagrutView.ts";
const TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const CARD = "src/bagrutScreens/BagrutStudentCard.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR13-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // Every component of the grade has a cell.
  one(1, "a subject built on a lower level shows only that level's final: its questionnaires get no cell", VIEW, "return [...sheetColumns(c, col.subjectId, seen).map(inner => ({ ...inner, via: inner.via || col.subjectId })), col];", "return [col];"),
  one(2, "the lower level's questionnaires are not marked as the lower level's (their weight read as the subject's)", VIEW, "via: inner.via || col.subjectId", "via: inner.via"),
  // Which student's cells are open.
  one(3, "a student who does not learn the subject gets inputs in the sheet", TABLE, "if (!entryTakes(compiled, s.record, id)) return", "if (false && !entryTakes(compiled, s.record, id)) return"),
  one(4, "a student with no subject chosen yet gets no cell", VIEW, "record.plan.subjects.length === 0 || studentTakes(c, record, subjectId)", "studentTakes(c, record, subjectId)"),
  // BGR14: «built on» generalised — a grade a planned subject already waits for never adds another subject (the code it mutates now).
  one(5, "a grade of the lower level makes it a subject of its own (its cells twice, its units counted)", VIEW, "return questionnairesOf(c, subjectId).some(key => !covered.has(key) && liveAttempts(record, key).length > 0);", "return questionnairesOf(c, subjectId).some(key => liveAttempts(record, key).length > 0);"),
  one(6, "the class's subjects ignore what a student learns", VIEW, "const used = c.rules.subjects.filter(s => students.some(st => studentTakes(c, st.record, s.subjectId))).map(s => s.subjectId);", "const used = c.rules.subjects.filter(s => students.some(st => st.record.plan.subjects.includes(s.subjectId) || questionnairesOf(c, s.subjectId).some(key => liveAttempts(st.record, key).length > 0))).map(s => s.subjectId);"),
  one(7, "what a planned subject waits for stops at its own questionnaires: a level it is built on is not found", VIEW, "const covered = new Set(record.plan.subjects.flatMap(planned => questionnairesOf(c, planned)));", "const covered = new Set(record.plan.subjects.flatMap(planned => entryColumns(c, planned).flatMap(col => (col.kind === \"questionnaire\" ? [col.key] : []))));"),
  // Moving through the sheet.
  one(8, "Shift+Enter goes down, not up", TABLE, "same[same.indexOf(input) + (e.shiftKey || e.key === \"ArrowUp\" ? -1 : 1)]", "same[same.indexOf(input) + 1]"),
  one(9, "Enter goes to the next input of any column", TABLE, "const same = Array.from(document.querySelectorAll<HTMLInputElement>(\"input.eb-bg-input[data-col]\")).filter(i => i.dataset.col === col);", "const same = Array.from(document.querySelectorAll<HTMLInputElement>(\"input.eb-bg-input[data-col]\"));"),
  // The card holds the lower level's questionnaires.
  one(10, "the card of a level built on another (Arabic 5 on Arabic 3) has no row for the lower level's questionnaires", CARD, "{sheetColumns(compiled, subjectId).map(col => {", "{sheetColumns(compiled, subjectId).filter(col => !col.via).map(col => {"),
  // The sheet is the overview's.
  one(11, "the sheet's cells are not the subject entry's drafts: a cell typed in the sheet is lost when it is closed", TABLE, "  const [sheet, setSheet] = useState(true);", "  const [sheet, setSheetState] = useState(true);\n  const setSheet = (on: boolean) => { if (!on) onDrafts({}); setSheetState(on); };")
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
  console.log("\nBGR13 class grade sheet: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

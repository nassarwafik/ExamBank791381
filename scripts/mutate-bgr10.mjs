#!/usr/bin/env node
// BGR10 — «بجروتي+»: mutation proof for the subjects in the school's layout and the subjects of a class (GRADING and AUTHORITY
// invariants, AGENTS.md §9 and §10; design record docs/enterprise-bagrut-bgr-plan.md §24). What is mutated: that a LISTED questionnaire
// is refused when unknown, repeated or also counted (in the browser's engine AND in the server's generated copy), that a main number is
// checked; that an EMPTY share lists a questionnaire instead of losing it, an EMPTY magen is «no magen», and the typed numbers are
// written; that a class choice changes only the subjects the user touched, keeps the track, and keeps a refused student's choice on the
// screen; that a subject's entry lists the students who learn it and shows the numbers; that a questionnaire shared by two subjects
// shows what is typed under one at once under the other, without overwriting what is being typed. Each mutant plants ONE defect and runs the phase's
// test files. Same engine and rules as scripts/mutate-bgr9.mjs (byte-for-byte, hash-verified restore). The killing test reported for a
// mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr10.mjs             # the whole campaign
//   node scripts/mutate-bgr10.mjs BGR10-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrut/engine/rules.bgr10.test.ts", "api/tests/bagrut-subjects-bgr10.test.js", "src/bagrutScreens/bagrut.subjects.bgr10.test.tsx"];
const ENGINE = "src/bagrut/engine/rules.ts";
const SERVER = "api/src/lib/shared-finalization/bagrut/engine/rules.js";
const EDITOR = "src/bagrutScreens/BagrutSubjectRules.tsx";
const CLASS = "src/bagrutScreens/BagrutClassSubjects.tsx";
const VIEW = "src/bagrutScreens/bagrutView.ts";
const TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR10-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // The rules: a listed questionnaire is never ambiguous; a main number is a number.
  one(1, "the engine accepts any main number", ENGINE, "if (s.mainCode !== undefined && !(typeof s.mainCode === \"string\" && CODE_RE.test(s.mainCode)))", "if (false)"),
  one(2, "the engine accepts a listed questionnaire that does not exist", ENGINE, "if (typeof key !== \"string\" || !questionnaires.has(key)) err(", "if (typeof key !== \"string\") err("),
  one(3, "the engine accepts a questionnaire both listed and counted", ENGINE, "else if (counted.has(key)) err(\"LISTED_AND_COUNTED\"", "else if (false) err(\"LISTED_AND_COUNTED\""),
  one(4, "the engine accepts a questionnaire listed twice", ENGINE, " || new Set(s.listed).size !== s.listed.length) err(\"LISTED\"", ") err(\"LISTED\""),
  one(5, "the SERVER accepts any main number", SERVER, "err(\"MAIN_CODE\", p + \".mainCode\");", "void 0;"),
  one(6, "the SERVER accepts a questionnaire both listed and counted", SERVER, "err(\"LISTED_AND_COUNTED\", p + \".listed[\" + j + \"]\");", "void 0;"),
  // The editor: an EMPTY field does not enter the grade, and is not lost.
  one(7, "an emptied share removes the questionnaire instead of listing it", EDITOR, "counted || (cur.listed || []).includes(key) ? [...listed, key] : listed", "listed"),
  one(8, "an emptied magen keeps the old magen", EDITOR, "magen: v === null || v === 0 ? null : { ...(x.magen || {}), ratioPermille: v }", "magen: v === null || v === 0 ? x.magen : { ...(x.magen || {}), ratioPermille: v }"),
  one(9, "the typed main number is not written", EDITOR, "else if (CODE_RE.test(v)) setSubject(s.subjectId, x => withMainCode(x, v));", "else if (CODE_RE.test(v)) setSubject(s.subjectId, x => withMainCode(x, null));"),
  one(10, "the typed sub number is not written", EDITOR, "codes: [v, ...x.codes.slice(1).filter(c => c !== v)]", "codes: x.codes"),
  one(11, "a typed share is not written", EDITOR, "c.questionnaire === key ? { ...c, weightPermille: value } : c)) : [...cur.components,", "c.questionnaire === key ? c : c)) : [...cur.components,"),
  // The class's subjects: only what was touched changes; the track stays; a refused student keeps the choice on screen.
  one(12, "an untouched subject is dropped from every student", VIEW, "? touched[id] : current.includes(id)))", "? touched[id] : false))"),
  one(13, "the class choice is ignored", VIEW, "? touched[id] : current.includes(id)))", "? current.includes(id) : current.includes(id)))"),
  // Re-aimed in BGR14.1: the save moved to bagrutView.classSaveItems (BGR12); these find the screen's code as it stands.
  one(14, "the class choice clears the student's track", CLASS, "classSaveItems(compiled, students, changes, track)", "classSaveItems(compiled, students, changes, null)"),
  one(15, "a refused student's choice is cleared from the screen", CLASS, "if (!bad.length && results.length) { setChanges({}); setTrack(undefined); }", "if (results.length) { setChanges({}); setTrack(undefined); }"),
  // The table follows each student's subjects and shows the numbers.
  one(16, "a subject's entry lists every student of the class", TABLE, "compiled && entry && !everyone ? students.filter(", "compiled && entry && false ? students.filter("),
  one(17, "the numbers are not shown beside the names", TABLE, "(code ? <span className=\"eb-bg-code\" dir=\"ltr\">{code}</span> : null)", "(null)"),
  one(18, "the view offers every subject of the rules, not the class's", TABLE, "{compiled && subjects.map(id => <option key={id}", "{compiled && compiled.rules.subjects.map(x => x.subjectId).map(id => <option key={id}"),
  // A questionnaire shared by two subjects shows the same number, magen and name under both; what is typed is never overwritten.
  one(19, "a stored change is not shown in another subject's table", EDITOR, "  if (value !== seen) { setSeen(value); if (!same(text, value)) setText(value); }", "  void seen; void setSeen;"),
  one(20, "the input being typed in is overwritten by the stored value", EDITOR, "if (!same(text, value)) setText(value); }", "setText(value); }")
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
  console.log("\nBGR10 subjects: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

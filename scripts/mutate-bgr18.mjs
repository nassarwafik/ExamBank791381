#!/usr/bin/env node
// BGR18 — «بجروتي+»: mutation proof for a class's grades from a JSON file (design record docs/enterprise-bagrut-bgr-plan.md §32). The
// file decides which student and which questionnaire a grade lands on (AGENTS.md §9: grading — a grade on the wrong student, the wrong
// questionnaire or a subject the student does not learn must never be put in the sheet). Each mutant plants ONE defect in
// src/bagrutScreens/bagrutJsonGrades.ts and runs the phase's test file. Same engine and rules as scripts/mutate-bgr17.mjs
// (byte-for-byte, hash-verified restore).
//
//   node scripts/mutate-bgr18.mjs             # the whole campaign
//   node scripts/mutate-bgr18.mjs BGR18-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.json.bgr18.test.tsx"];
const FILE = "src/bagrutScreens/bagrutJsonGrades.ts";
const one = (id, what, find, replace) => ({ id: "BGR18-M" + id, what, edits: [{ file: FILE, find, replace }] });

export const MUTANTS = [
  one(1, "a questionnaire of a subject the student does not learn is put in the sheet", "const mine = known.filter(k => open.has(k));", "const mine = known;"),
  one(2, "a name is matched only as written (no hamza / space folding)", "byName.get(foldName(entry.name || \"\"))", "byName.get(entry.name || \"\")"),
  one(3, "a name two students share goes to the first of them", "named && named.length === 1 ? named[0] : null", "named && named.length >= 1 ? named[0] : null"),
  one(4, "a value that is not a grade 0–100 or a status word is put in the sheet", "if (exam && exam.kind === \"invalid\") { issues.push({ kind: \"valueInvalid\", ...at, value: String(value.exam) }); continue; }", ""),
  one(5, "a magen is put where the questionnaire has none", "if (magen && magen.kind === \"grade\" && !c.questionnaire.get(key)?.magen) { issues.push({ kind: \"magenNotAllowed\", ...at }); continue; }", ""),
  one(6, "a cell the file names twice is applied", "if ((times.get(key) || 0) > 1)", "if ((times.get(key) || 0) > 2)"),
  one(7, "a questionnaire with several attempts is put in the sheet", "if (!cell.editable) { issues.push({ kind: \"severalAttempts\", ...at }); continue; }", ""),
  one(8, "a value already stored becomes a draft (and a typed cell is not taken back)", "if (text === shown) { delete next[k]; unchanged++; return; }", ""),
  one(9, "a student named twice in the file is applied twice", "if (seenStudents.has(student.userId)) { issues.push({ kind: \"studentTwice\", student: student.displayName }); continue; }", ""),
  one(10, "a magen beside a status word is put in the sheet", "if (magen && magen.kind === \"grade\" && exam && exam.kind === \"status\") { issues.push({ kind: \"magenWithStatus\", ...at }); continue; }", ""),
  one(11, "a number two questionnaires of the student share goes to the first", "mine.length > 1 ? \"questionnaireAmbiguous\" as const", "mine.length > 9 ? \"questionnaireAmbiguous\" as const"),
  one(12, "a file of another format is read", "if (format !== undefined && format !== GRADES_JSON_FORMAT)", "if (false)"),
  one(13, "a file over the size limit is read", "if (text.length > GRADES_JSON_MAX_BYTES)", "if (false)"),
  one(14, "an unknown id falls back to the first student of the class", "const student = entry.id ? byId.get(entry.id) || null", "const student = entry.id ? byId.get(entry.id) || classStudents[0] || null")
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
  console.log("\nBGR18 JSON grades: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

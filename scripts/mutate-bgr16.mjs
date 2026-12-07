#!/usr/bin/env node
// BGR16 — «بجروتي+»: mutation proof for THE PHYSICS FINAL IN ITS PARTS (design record docs/enterprise-bagrut-bgr-plan.md §30): the
// seed's physics weights, numbers and names as the owner's table gives them, and the class sheet heading a column by the part its
// questionnaire's name names. Weights decide a grade (AGENTS.md §9: grading); the heads decide which cell a grade is typed into.
// Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as scripts/mutate-bgr15.mjs (byte-for-byte,
// hash-verified restore). The killing test reported for a mutant is EVERY failed test of its run.
//
//   node scripts/mutate-bgr16.mjs             # the whole campaign
//   node scripts/mutate-bgr16.mjs BGR16-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.physics.bgr16.test.tsx", "src/bagrutScreens/bagrut.entry.bgr15.test.tsx"];
const SEED = "src/bagrut/seedRuleSet.ts";
const VIEW = "src/bagrutScreens/bagrutView.ts";
const TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR16-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // The seed: the owner's weights, numbers and names.
  // (a sum other than 100 % is refused when the rules compile, so each weight mutant moves weight between two parts)
  { id: "BGR16-M1", what: "the lab weighs 10 % and electricity 30 %", edits: [
    { file: SEED, find: '["physics.lab", 150]', replace: '["physics.lab", 100]' },
    { file: SEED, find: '["physics.electricity", 250]', replace: '["physics.electricity", 300]' }] },
  { id: "BGR16-M2", what: "mechanics and electricity swap their weights (25 % / 30 %)", edits: [
    { file: SEED, find: '["physics.mechanics", 300]', replace: '["physics.mechanics", 250]' },
    { file: SEED, find: '["physics.electricity", 250]', replace: '["physics.electricity", 300]' }] },
  one(3, "the research lab's number is shown first again", SEED, '"lab", "36376", "36386"', '"lab", "36386", "36376"'),
  one(4, "the school assessment keeps its old name", SEED, '"פיזיקה קרינה וחומר או חלופה מאושרת (הערכה בית ספרית)"', '"פיזיקה (הערכה חלופית)"'),
  // The part a questionnaire's name names.
  one(5, "the subject's words are not taken off", VIEW, "  while (i < words.length && i < own.length && words[i] === own[i]) i++;\n", ""),
  one(6, "the «(…)» note is kept", VIEW, 'questionnaire.replace(/\\s*\\([^)]*\\)\\s*/g, " ")', "questionnaire"),
  one(7, "the units note is kept", VIEW, '.replace(/-?\\s*\\d+\\s*יח"ל/g, "")', ""),
  one(8, "a dash at either end is kept", VIEW, '.replace(/^[\\s\\-–]+|[\\s\\-–]+$/g, "")', ""),
  one(9, "a name left with a number only heads the column by that number", VIEW, "return /^[\\d\\s'\"]*$/.test(left) ? \"\" : left;", "return left;"),
  one(10, "the sheet heads every column by its kind, never by its part", TABLE, "part(col) || KIND_SHORT[kindOf(col)]", "KIND_SHORT[kindOf(col)]")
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
  console.log("\nBGR16 physics in its parts: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

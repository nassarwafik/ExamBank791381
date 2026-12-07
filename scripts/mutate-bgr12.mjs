#!/usr/bin/env node
// BGR12 — «بجروتي+»: mutation proof for the SUBJECTS OF A CLASS (design record docs/enterprise-bagrut-bgr-plan.md §26): a subject for
// some students only, one level per student of a subject learnt at several levels, and the Computer Science levels of the seed. These
// helpers decide what is WRITTEN to every student's plan (AGENTS.md §9: authority of the data saved). Each mutant plants ONE defect and
// runs the phase's test files. Same engine and rules as scripts/mutate-bgr8.mjs (byte-for-byte, hash-verified restore). The killing
// test reported for a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr12.mjs             # the whole campaign
//   node scripts/mutate-bgr12.mjs BGR12-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.subjects.bgr12.test.tsx", "src/bagrutScreens/bagrut.subjects.bgr10.test.tsx"];
const VIEW = "src/bagrutScreens/bagrutView.ts";
const SCREEN = "src/bagrutScreens/BagrutClassSubjects.tsx";
const SEED = "src/bagrut/seedRuleSet.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR12-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // Levels are found from the main numbers, never guessed.
  one(1, "the level family ignores how the main number ends: a project (899589) becomes a level of Computer Science", VIEW, 'const key = m[1] + "-" + m[3];', "const key = m[1];"),
  one(2, "two subjects with the same main number are taken as two levels", VIEW, "if (list.length < 2 || new Set(list.map(x => x.level)).size !== list.length) continue;", "if (list.length < 2) continue;"),
  one(3, "the levels are not ordered from the fewest units", VIEW, "const members = [...list].sort((a, b) => a.level - b.level).map(x => x.subjectId);", "const members = list.map(x => x.subjectId).reverse();"),
  // One level per student.
  one(4, "taking a level keeps the student's other levels", VIEW, "if (on && family) for (const other of family.members) if (other !== subjectId) mine[other] = false;", ""),
  one(5, "choosing a level for the class gives every level", VIEW, "for (const member of family.members) mine[member] = member === subjectId;", "for (const member of family.members) mine[member] = member === subjectId || mine[member] === true;"),
  // Only what changes is written, with the student's own track and revision.
  one(6, "every student is saved, changed or not", VIEW, "    return same ? [] : [{ studentId: st.userId, expectedRev: st.record.rev, ops: [{ kind: \"plan.set\" as const, trackId: st.record.plan.trackId,", "    return [{ studentId: st.userId, expectedRev: st.record.rev, ops: [{ kind: \"plan.set\" as const, trackId: st.record.plan.trackId,"),
  one(7, "the save drops the student's track", VIEW, "ops: [{ kind: \"plan.set\" as const, trackId: st.record.plan.trackId, subjects: after,", "ops: [{ kind: \"plan.set\" as const, trackId: null, subjects: after,"),
  one(8, "a student's changes reach every student («اختيار الطلاب» gives the subject to all)", SCREEN, "onChange={() => change(changeSubject(changes, [st.userId], openSubject, !on, families))} />", "onChange={() => change(changeSubject(changes, ids, openSubject, !on, families))} />"),
  one(9, "a student's level is given to the whole class", SCREEN, "change(changeLevel(changes, [st.userId], openFamily, e.target.value === NONE ? null : e.target.value));", "change(changeLevel(changes, ids, openFamily, e.target.value === NONE ? null : e.target.value));"),
  one(10, "a refused student's choice is forgotten after the save", SCREEN, "    if (!bad.length && results.length) setChanges({});", "    if (results.length) setChanges({});"),
  one(11, "«—» keeps the level the student had", SCREEN, "change(changeLevel(changes, [st.userId], openFamily, e.target.value === NONE ? null : e.target.value));", "{ if (e.target.value !== NONE) change(changeLevel(changes, [st.userId], openFamily, e.target.value)); }"),
  // The seed's Computer Science levels.
  // BGR14: Computer Science 5 is 899371 30 % + 899373 30 % + 899271 40 % (the school's corrected table).
  one(12, "Computer Science at 5 units weighs 899371 at 40 % and 899271 at 30 %", SEED, '["cs.ext", 300], ["cs.alt", 300], ["cs.ext5", 400]', '["cs.ext", 400], ["cs.alt", 300], ["cs.ext5", 300]'),
  one(13, "Computer Science at 3 units is counted as 5 units", SEED, 'subject("cs", "מדעי המחשב 3 יח\\"ל", 3,', 'subject("cs", "מדעי המחשב 3 יח\\"ל", 5,')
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
  console.log("\nBGR12 class subjects: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

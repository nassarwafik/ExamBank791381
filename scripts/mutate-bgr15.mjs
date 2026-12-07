#!/usr/bin/env node
// BGR15 — «بجروتي+»: mutation proof for the SIMPLER GRADE ENTRY (design record docs/enterprise-bagrut-bgr-plan.md §29): the class opening
// on the sheet, the short column heads (the full name, number and weight kept as title and accessible name), the hidden magen cells
// that never drop a stored or typed magen, and the subject buttons. A hidden cell must never lose a grade typed into it (AGENTS.md §9:
// grading data written). Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as
// scripts/mutate-bgr13.mjs (byte-for-byte, hash-verified restore). The killing test reported for a mutant is EVERY failed test of its run.
//
//   node scripts/mutate-bgr15.mjs             # the whole campaign
//   node scripts/mutate-bgr15.mjs BGR15-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.entry.bgr15.test.tsx", "src/bagrutScreens/bagrut.sheet.bgr13.test.tsx", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx"];
const TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR15-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // The class opens on the sheet.
  one(1, "the class opens on the read-only overview", TABLE, "  const [sheet, setSheet] = useState(true);", "  const [sheet, setSheet] = useState(false);"),
  // The magen cells: hidden by default, never dropped.
  one(2, "the magen cells are shown by default", TABLE, "  const [magen, setMagen] = useState(false);", "  const [magen, setMagen] = useState(true);"),
  one(3, "a hidden stored or typed magen is not shown anywhere", TABLE, ": col.hasMagen && (typedMagen ? drafts[magenKey] : cell.magenShown) ? (", ": false ? ("),
  one(4, "an invalid typed magen is hidden with the others", TABLE, "{col.hasMagen && (magen || invalid.has(magenKey)) ? (", "{col.hasMagen && magen ? ("),
  one(5, "hiding the magen cells drops the magens typed", TABLE, "onChange={e => setMagen(e.target.checked)}", "onChange={e => { if (!e.target.checked) onDrafts(Object.fromEntries(Object.entries(drafts).filter(([k]) => !k.endsWith(\"|magen\")))); setMagen(e.target.checked); }}"),
  one(6, "the magen switch is offered where no subject has a magen", TABLE, "        {magenInView && (", "        {compiled && ("),
  // The short heads.
  one(7, "two questionnaires of a kind are not numbered", TABLE, "const short = same.length > 1 ? word + \" \" + (same.indexOf(col) + 1) : word;", "const short = word;"),
  one(8, "the numbering counts every questionnaire of the subject, not those of the same kind", TABLE, "x.kind === \"questionnaire\" && kindOf(x) === kindOf(col)", "x.kind === \"questionnaire\""),
  one(9, "the title loses the questionnaire number", TABLE, "const title = [name, code, ", "const title = [name, "),
  one(10, "a screen reader hears the short word instead of the full name", TABLE, "<span aria-hidden=\"true\">{short}</span>", "<span>{short}</span>"),
  // The subject buttons.
  one(11, "a subject button changes nothing", TABLE, "const shown = only !== null && subjects.includes(only) ? [only] : subjects;", "const shown = subjects;"),
  one(12, "a class of one subject still gets subject buttons", TABLE, "{subjects.length > 1 && (", "{subjects.length > 0 && ("),
  one(13, "the sheet's rows follow every subject while one is shown", TABLE, "                  {shown.map(id => {\n                    const columns = sheetColumns(compiled, id);", "                  {subjects.map(id => {\n                    const columns = sheetColumns(compiled, id);")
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
  console.log("\nBGR15 simpler grade entry: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

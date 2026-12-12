#!/usr/bin/env node
// BGR21 — «بجروتي+»: mutation proof for the import applied in SLICES (DURABILITY and AUTHORITY invariants, AGENTS.md §9 and §10; design
// record docs/enterprise-bagrut-bgr-plan.md §35). What is mutated: that a slice stops at its count and at its time budget, before a
// student; that a batch is «applied» only when nothing remains; that a student still changing under the import is counted as remaining;
// that the ledger is written while the slice runs and when it fails; that the browser asks again only while lines remain and the last
// slice made progress; and that a save's change documents are written a bounded number at a time with every written one voided on a
// failure. Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as scripts/mutate-bgr9.mjs
// (byte-for-byte, hash-verified restore). The killing test reported for a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr21.mjs             # the whole campaign
//   node scripts/mutate-bgr21.mjs BGR21-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-import-slices-bgr21.test.js", "api/tests/bagrut-import-bgr4.test.js", "api/tests/bagrut-records-bgr3.test.js", "src/bagrutScreens/bagrut.screens.bgr5.test.tsx"];
const LIB = "api/src/lib/bagrut/import.js";
const RECORDS = "api/src/lib/bagrut/records.js";
const UI = "src/bagrutScreens/BagrutImport.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR21-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // A slice stops before a student, at its count and at its time budget.
  one(1, "a slice ignores its student count", LIB, "if (worked >= maxStudents || clock() - startedAt >= budgetMs)", "if (clock() - startedAt >= budgetMs)"),
  one(2, "a slice ignores its time budget", LIB, "if (worked >= maxStudents || clock() - startedAt >= budgetMs)", "if (worked >= maxStudents)"),
  one(3, "the time budget is never read again after the start (one clock reading)", LIB, "clock() - startedAt >= budgetMs) { remaining++;", "startedAt - startedAt >= budgetMs) { remaining++;"),
  // «applied» only when nothing remains; a student still changing is remaining.
  one(4, "the batch is marked applied while lines remain", LIB, "pending === 0 && remaining === 0) batch =", "pending === 0) batch ="),
  one(5, "a student still changing under the import is not counted as remaining", LIB, "summary.skipped++; pending++; remaining++; continue;", "summary.skipped++; pending++; continue;"),
  one(6, "the answer says nothing remains", LIB, "students: summary, changes, remaining, progressed };", "students: summary, changes, remaining: 0, progressed };"),
  // The ledger is written while the slice runs, and when it fails.
  one(7, "the ledger is written only at the end of the slice", LIB, "      if (Object.keys(ledger).length >= LEDGER_FLUSH_EVERY) await flush();\n", ""),
  one(8, "a failed slice does not write its ledger", LIB, "    try { await flush(); } catch { /* the first failure is the one reported */ }\n", ""),
  // The browser asks again only while lines remain and progress is made.
  one(9, "the screen asks once and stops", UI, "r.status !== \"applied\" && r.remaining > 0 && r.progressed > 0 && slice < MAX_SLICES", "false"),
  one(10, "the screen does not refresh what it shows after a failed slice that wrote", UI, "      if (wrote) { setNonce(n => n + 1); onChanged(); }", "      void wrote;"),
  // A save's change documents: bounded, and every written one voided on a failure.
  one(11, "the change documents are written all at once, and a failure is reported before the writes in flight finish", RECORDS,
    "await storage.mapConcurrent(docs, storage.getReadConcurrency(), async d => {", "await Promise.all(docs.map(async d => {"),
  one(12, "the change documents are written one at a time", RECORDS, "await storage.mapConcurrent(docs, storage.getReadConcurrency(), async d => {", "await storage.mapConcurrent(docs, 1, async d => {")
];
// M11 changes the call's shape: the closing parenthesis of mapConcurrent(…) becomes the one of Promise.all(docs.map(…)).
MUTANTS[10].edits.push({ file: RECORDS, find: "written.push(d); });", replace: "written.push(d); }));" });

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
  console.log("\nBGR21 slices: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

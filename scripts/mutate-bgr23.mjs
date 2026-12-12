#!/usr/bin/env node
// BGR23 — «بجروتي+»: mutation proof for the school's calendar day and the unsaved-grades guard (design record
// docs/enterprise-bagrut-bgr-plan.md §37). What is mutated: that «today» — which decides which exams are still ahead — is the school's
// day (Asia/Jerusalem) in the helper and in each of the three routes that use it (the staff's reports, the owner's report, the
// student's card); and that closing the tab asks first exactly while a typed grade is unsaved. Each mutant plants ONE defect and runs
// the phase's test files. Same engine and rules as scripts/mutate-bgr22.mjs (byte-for-byte, hash-verified restore).
//
//   node scripts/mutate-bgr23.mjs             # the whole campaign
//   node scripts/mutate-bgr23.mjs BGR23-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-reports-bgr7.test.js", "api/tests/student-bagrut-bgr6.test.js", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx"];
const UTC_DAY = "new Date(nowMs).toISOString().slice(0, 10)";
const one = (id, what, file, find, replace) => ({ id: "BGR23-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the helper answers the UTC day", "api/src/lib/bagrut/clock.js", "const schoolToday = nowMs => todayLocal(nowMs);", "const schoolToday = nowMs => " + UTC_DAY + ";"),
  one(2, "the staff's reports use the UTC day", "api/src/functions/bagrut-reports.js", "const today = schoolToday(nowMs);", "const today = " + UTC_DAY + ";"),
  one(3, "the student's card uses the UTC day", "api/src/functions/student-bagrut.js", "today: schoolToday(nowMs) });", "today: " + UTC_DAY + " });"),
  one(4, "the owner's report uses the UTC day", "api/src/functions/owner-bagrut.js", "today: schoolToday(nowMs) });", "today: " + UTC_DAY + " });"),
  one(5, "closing the tab never asks", "src/bagrutScreens/BagrutPage.tsx", "    window.addEventListener(\"beforeunload\", warn);\n", ""),
  one(6, "closing the tab always asks, even with nothing typed or after the save", "src/bagrutScreens/BagrutPage.tsx", "const unsaved = Object.keys(drafts).length > 0;", "const unsaved = true;"),
  one(7, "the guard sets the legacy return value only (no preventDefault)", "src/bagrutScreens/BagrutPage.tsx", "const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = \"\"; };", "const warn = (e: BeforeUnloadEvent) => { e.returnValue = \"\"; };")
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
  console.log("\nBGR23 school day and unsaved grades: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

#!/usr/bin/env node
// BGR25 — «بجروتي+»: mutation proof for the module's first screen on a large platform (AUTHORITY and reliability invariants, AGENTS.md
// §9 and §10; design record docs/enterprise-bagrut-bgr-plan.md §39). What is mutated: that the homerooms are asked a bounded number at a
// time; that the class decides before the pointer is read; that each answer lands under its own cohort; that a storage error is never
// a shorter list; and that the measure counts what it says. Same engine and rules as scripts/mutate-bgr22.mjs.
//
//   node scripts/mutate-bgr25.mjs             # the whole campaign
//   node scripts/mutate-bgr25.mjs BGR25-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-scope-boot-bgr25.test.js", "api/tests/bagrut-scope-bgr2.test.js"];
const LIB = "api/src/lib/bagrut/scope.js";
const one = (id, what, file, find, replace) => ({ id: "BGR25-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the homerooms are asked one after another again", LIB, "const owned = await storage.mapConcurrent(checks, storage.getReadConcurrency(),", "const owned = await storage.mapConcurrent(checks, 1,"),
  one(2, "the pointer is read before the class decides (for every homeroom)", LIB,
    "return ownsClassroom(classroom, classId, account) && await isHomeroomOf(container, cohort, classId, deps) ?", "return await isHomeroomOf(container, cohort, classId, deps) && ownsClassroom(classroom, classId, account) ?"),
  one(3, "an answer lands under the wrong cohort (the index restarts in every cohort)", LIB, "if (owned[at]) entry.homerooms.push(owned[at]);", "if (owned[i]) entry.homerooms.push(owned[i]);"),
  one(4, "a class that cannot be read is skipped instead of failing the answer", LIB,
    "const classroom = await dl(container, CLASS_PREFIX + classId + \".json\");\n    return ownsClassroom", "const classroom = await dl(container, CLASS_PREFIX + classId + \".json\").catch(() => null);\n    return ownsClassroom"),
  one(5, "the measure counts the cohorts as homerooms", LIB, "measure: { cohorts: cohorts.length, homerooms: checks.length }", "measure: { cohorts: cohorts.length, homerooms: cohorts.length }"),
  one(6, "the second factor's state is never read for a coordinator", LIB, "const mfa = cohorts.some(cohort => isCoordinatorOf(cohort, account)) ? await readTeacherMfa(container, account, deps) : null;", "const mfa = null;")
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
  console.log("\nBGR25 first screen: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

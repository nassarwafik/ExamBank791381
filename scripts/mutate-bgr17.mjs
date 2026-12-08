#!/usr/bin/env node
// BGR17 — «بجروتي+»: mutation proof for «מורשת ודת» as a requirement of the ready track (design record
// docs/enterprise-bagrut-bgr-plan.md §31). A requirement decides whether a certificate is reachable (AGENTS.md §9: grading). Each mutant
// plants ONE defect in the seed — the source and the API's generated copy, which the class pages read — and runs the phase's test
// files. Same engine and rules as scripts/mutate-bgr16.mjs (byte-for-byte, hash-verified restore).
//
//   node scripts/mutate-bgr17.mjs             # the whole campaign
//   node scripts/mutate-bgr17.mjs BGR17-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrut.track.bgr14.test.tsx", "src/bagrut/engine/engine.bgr1.test.ts", "src/bagrutScreens/bagrut.scenario.bgr14.test.tsx"];
const SEED = "src/bagrut/seedRuleSet.ts";
const API_SEED = "api/src/lib/shared-finalization/bagrut/seedRuleSet.js";
const SLOT = '{ slotId: "heritage", labels: { he: "מורשת ודת", ar: "التراث والدين" }, anyOf: ["heritage"] },';
const both = (id, what, find, replace) => ({ id: "BGR17-M" + id, what, edits: [{ file: SEED, find, replace }, { file: API_SEED, find, replace }] });

export const MUTANTS = [
  both(1, "the ready track has no «מורשת ודת» requirement", SLOT, ""),
  both(2, "the requirement is met by Civics", 'anyOf: ["heritage"] }', 'anyOf: ["heritage", "civics"] }'),
  both(3, "the requirement asks for History instead of «מורשת ודת»", 'slotId: "heritage", labels: { he: "מורשת ודת", ar: "التراث والدين" }, anyOf: ["heritage"] }', 'slotId: "heritage", labels: { he: "מורשת ודת", ar: "التراث والدين" }, anyOf: ["history"] }')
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
  console.log("\nBGR17 heritage requirement: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

#!/usr/bin/env node
// BGR9 — «بجروتي+»: mutation proof for the owner's «حذف الطبقة» (AUTHORITY and DURABILITY invariants, AGENTS.md §9 and §10; design record
// docs/enterprise-bagrut-bgr-plan.md §23). What is mutated: that only an EMPTY layer is deleted, only with its name typed again and a
// recent step-up, after the owner audit is written; that the layer is hidden from every reader before anything is erased; that only
// its working documents are erased — never its change log, never another layer's pointer; and that an unfinished deletion is listed
// and finished. Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as scripts/mutate-bgr8.mjs
// (byte-for-byte, hash-verified restore). The killing test reported for a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr9.mjs            # the whole campaign
//   node scripts/mutate-bgr9.mjs BGR9-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-cohort-delete-bgr9.test.js", "src/owner/OwnerBagrut.bgr5.test.tsx"];
const ROUTE = "api/src/functions/owner-bagrut.js";
const LIB = "api/src/lib/bagrut/cohort-delete.js";
const UI = "src/owner/OwnerBagrut.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR9-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // Only an EMPTY layer, named again, with a recent step-up, audited first.
  one(1, "the route deletes a layer that still has a homeroom or a coordinator", ROUTE,
    "      if (!deleting && (cohort.homerooms.length || cohort.coordinators.length)) return NOT_EMPTY();\n", ""),
  one(2, "the mark accepts a layer that still has a homeroom or a coordinator (the race)", LIB,
    "    if (current.homerooms.length || current.coordinators.length) throw new CohortDeleteError(\"BAGRUT_COHORT_NOT_EMPTY\");\n", ""),
  one(3, "the layer's name is not asked", ROUTE, "      if (normalizeCohortLabel(body.confirmLabel) !== cohort.label) return bad(", "      if (false) return bad("),
  one(4, "a coordinator still listed does not block the deletion", ROUTE, "(cohort.homerooms.length || cohort.coordinators.length)) return NOT_EMPTY();", "(cohort.homerooms.length)) return NOT_EMPTY();"),
  { id: "BGR9-M5", what: "the deletion is not recorded in the owner audit before it happens", edits: [
    { file: ROUTE, find: "      return await recordOwnerChange(container, { actor, action: \"owner.bagrut.cohort-deleted\"", replace: "      return await (async (_c, _e, f) => f())(container, { actor, action: \"owner.bagrut.cohort-deleted\"" }] },
  // The layer is hidden before anything is erased; a layer in use is never erased.
  one(6, "the layer is erased without being marked first", ROUTE, "        try { await markDeleting(container, cohortId, { iso, actor }); } catch (e) {", "        try { void markDeleting; } catch (e) {"),
  one(7, "the eraser does not check the mark", LIB, "  if (!isDeletingCohort(marked, id)) throw new CohortDeleteError(\"COHORT_NOT_MARKED\");", "  if (false) throw new CohortDeleteError(\"COHORT_NOT_MARKED\");"),
  one(8, "the mark leaves the layer active (readable) while it is erased", LIB, "    return { ...current, status: DELETING, deletingAt: iso,", "    return { ...current, deletingAt: iso,"),
  // Only the working documents are erased: never the change log, never another layer's pointer, never a class or a student.
  one(9, "the whole data folder of the layer is erased, its change log with it", LIB,
    "const erasableFolders = cohortId => [dataPrefix(cohortId) + \"students/\",", "const erasableFolders = cohortId => [dataPrefix(cohortId),"),
  one(10, "every homeroom pointer is removed, another layer's too", LIB, "    if (pointer && pointer.cohortId === id) { await storage.deleteBlob(container, name); erased.pointers++; }",
    "    if (pointer) { await storage.deleteBlob(container, name); erased.pointers++; }"),
  one(11, "the student records are not erased", LIB, "[dataPrefix(cohortId) + \"students/\", dataPrefix(cohortId) + \"rulesets/\"", "[dataPrefix(cohortId) + \"rulesets/\""),
  one(12, "the settings are not erased", LIB, "  if (await storage.downloadJsonOrNull(container, settings)) { await storage.deleteBlob(container, settings); erased.settings = 1; }\n", ""),
  one(13, "a pointer naming the layer is left behind", LIB, "  for (const name of await storage.listBlobNames(container, HOMEROOM_PREFIX)) {", "  for (const name of []) {"),
  one(14, "the cohort document is erased FIRST (an interrupted deletion leaves orphans no one lists)", LIB,
    "  const [students, ruleSets, imports] = erasableFolders(id);", "  await storage.deleteBlob(container, cohortDocName(id));\n  const [students, ruleSets, imports] = erasableFolders(id);"),
  // An unfinished deletion is listed and finished.
  one(15, "an unfinished deletion is not listed to the owner", ROUTE, "unfinished: await listUnfinishedDeletions(container) });", "unfinished: [] });"),
  one(16, "an unfinished deletion cannot be finished", ROUTE, "      const found = await readCohortForDeletion(container, cohortId);", "      const found = await readCohortForDeletion(container, cohortId).then(f => (f && f.deleting ? null : f));"),
  // The console reflects the server.
  one(17, "the console sends the deletion without the typed name matching", UI, "if (!busy && typed.trim() === cohort.label) { onDelete(", "if (!busy) { onDelete("),
  one(18, "the console offers the deletion of a layer in use", UI, "disabled={busy || !empty} onClick={() => { setTyped(\"\"); setDeleting(true); }}", "disabled={busy} onClick={() => { setTyped(\"\"); setDeleting(true); }}")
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
  console.log("\nBGR9 delete: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

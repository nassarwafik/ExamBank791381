#!/usr/bin/env node
// DR1 (docs/enterprise-dr1-restore-verifier.md §5) — mutation proof for the restore verifier, its inventory and the inventory guard's
// scanner. Each mutant plants ONE deliberate defect (a skipped prefix, a comparison of names only, revision ordering ignored, a missing
// document treated as equal, exit 0 on loss, a write into an input, a production refusal dropped …), runs the focused Vitest files, and
// is KILLED only if a test FAILED because of it (read from Vitest's JSON report, scripts/lib/bagrut-mutation-runner.mjs `vitest`); a
// timeout is TIMEOUT, a run whose suite did not run is ERROR — neither is a kill (AGENTS.md §9). Every mutated file is restored
// byte-for-byte and sha256-verified after each mutant, also on error or interrupt; `git status` is reported at the end.
//
//   node scripts/mutate-dr1.mjs [ids] [--ledger <file.json>]     ids = comma-separated mutant ids to re-run in isolation
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vitest } from "./lib/bagrut-mutation-runner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["scripts/restore-verify.dr1.test.mjs", "scripts/storage-inventory.dr1.test.mjs"];
const V = "scripts/lib/restore-verify/verify.mjs";
const INV = "scripts/lib/restore-verify/inventory.mjs";
const SCAN = "scripts/lib/restore-verify/scan.mjs";
const CLI = "scripts/restore-verify.mjs";

export const MUTANTS = [
  { id: "DR1-M1", what: "a source-of-truth prefix (submissions) is silently skipped", edits: [{ file: V, find: "if (entry && ignoredSet.has(entry)) {", replace: "if (entry && (ignoredSet.has(entry) || entry.pattern === \"platform/submissions/\")) {" }] },
  { id: "DR1-M2", what: "only the document names are compared (any two present documents are «identical»)", edits: [{ file: V, find: "    if (bo.equals(br)) {", replace: "    if (true) {" }] },
  { id: "DR1-M3", what: "revision ordering is ignored (a lower revision / draftRevision is not older)", edits: [{ file: V, find: "for (const k of [\"revision\", \"rev\", \"draftRevision\"]) { const a = num(orig[k]), b = num(rest[k]); if (a !== null && (b === null || b < a)) out.push(prefix + k); }", replace: "for (const k of [\"revision\", \"rev\", \"draftRevision\"]) { const a = num(orig[k]), b = num(rest[k]); if (false && a !== null && (b === null || b < a)) out.push(prefix + k); }" }] },
  { id: "DR1-M4", what: "a document missing from the restore is treated as equal", edits: [{ file: V, find: "    if (inO && !inR) { missing.push({ key, entry, hash: sha256(await readFile(so.files.get(key))) }); continue; }", replace: "    if (inO && !inR) { continue; }" }] },
  { id: "DR1-M5", what: "the exit code is 0 even on loss", edits: [{ file: V, find: "export const exitCodeFor = report => (report && report.ok ? EXIT.NO_LOSS : EXIT.LOSS);", replace: "export const exitCodeFor = report => (report ? EXIT.NO_LOSS : EXIT.LOSS);" }] },
  { id: "DR1-M6", what: "the verifier writes into its restored input", edits: [{ file: V, find: "  const [so, sr] = await Promise.all([listSnapshot(originalReal), listSnapshot(restoredReal)]);", replace: "  const [so, sr] = await Promise.all([listSnapshot(originalReal), listSnapshot(restoredReal)]);\n  await (await import(\"node:fs/promises\")).writeFile(path.join(restoredReal, \"bank\", \"verified.json\"), \"{}\");" }] },
  { id: "DR1-M7", what: "the report claims ok while it holds findings", edits: [{ file: V, find: "    ok: findings.length === 0,", replace: "    ok: findings.every(f => f.type !== \"missing\"),", } ] },
  { id: "DR1-M8", what: "a document unknown to the inventory is accepted silently", edits: [{ file: V, find: "    if (!entry) {\n", replace: "    if (!entry) { continue;\n" }] },
  { id: "DR1-M9", what: "a missing audit record is reported as an ordinary missing document (no audit gap)", edits: [{ file: V, find: "m.entry.kind === \"audit\" ? \"auditGap\" : \"missing\"", replace: "\"missing\"" }] },
  { id: "DR1-M10", what: "a document restored under another name is not recognised as misplaced", edits: [{ file: V, find: "    if (twin) { moved.add(twin);", replace: "    if (false) { moved.add(twin);" }] },
  { id: "DR1-M11", what: "a truncated (unparseable) restored document is treated as equal", edits: [{ file: V, find: "try { jr = JSON.parse(br.toString(\"utf8\")); } catch { findings.push(finding([\"corrupt\"], key, entry, { originalBytes: bo.length, restoredBytes: br.length })); continue; }", replace: "try { jr = JSON.parse(br.toString(\"utf8\")); } catch { counts.identical++; continue; }" }] },
  { id: "DR1-M12", what: "a changed mark inside a submission is not flagged", edits: [{ file: V, find: "|| MARK_KEYS.has(lastKey(p)))) types.add(\"markChanged\");", replace: "|| false)) types.add(\"markChanged\");" }] },
  { id: "DR1-M13", what: "fewer attempts in the restore (from before the submission) is not older", edits: [{ file: V, find: "  if (ra.length < oa.length) older.push(\"attempts.length\");\n", replace: "" }] },
  { id: "DR1-M14", what: "a coding target's revision is not compared", edits: [{ file: V, find: "    for (const q of Object.keys(ot)) older.push(", replace: "    for (const q of []) older.push(" }] },
  { id: "DR1-M15", what: "a production snapshot is accepted without the owner's acknowledgement", edits: [{ file: V, find: "    if (env[PRODUCTION_ACK_ENV] !== PRODUCTION_ACK_VALUE) return { code: \"PRODUCTION_SNAPSHOT_REFUSED\"", replace: "    if (false) return { code: \"PRODUCTION_SNAPSHOT_REFUSED\"" }] },
  { id: "DR1-M16", what: "a snapshot with an undeclared environment is accepted", edits: [{ file: V, find: "  if (!SAFE_ENVIRONMENTS.includes(manifest.environment)) return", replace: "  if (false) return" }] },
  { id: "DR1-M17", what: "a storage URL or connection string is accepted as an input", edits: [{ file: V, find: "    if (REMOTE.some(re => re.test(value))) return", replace: "    if (false) return" }] },
  { id: "DR1-M18", what: "a real storage account in the process environment is accepted", edits: [{ file: V, find: "  if (typeof cs === \"string\" && cs.trim() && !DEV_STORAGE.test(cs)", replace: "  if (false && typeof cs === \"string\" && cs.trim() && !DEV_STORAGE.test(cs)" }] },
  { id: "DR1-M19", what: "a source-of-truth prefix may be ignored", edits: [{ file: V, find: "      if (entry.class === \"sourceOfTruth\") throw", replace: "      if (false) throw" }] },
  { id: "DR1-M20", what: "a gradebook difference is not categorised as one", edits: [{ file: V, find: "  if (entry.kind === \"gradebook\") types.add(\"gradebookDiff\");\n", replace: "" }] },
  { id: "DR1-M21", what: "canonical JSON keeps key order (a re-serialized document becomes a «difference»)", edits: [{ file: V, find: "Object.keys(value).sort().map(", replace: "Object.keys(value).map(" }] },
  { id: "DR1-M22", what: "the same directory as both inputs is accepted", edits: [{ file: V, find: "  if (out.original === out.restored) throw new Refusal(\"SAME_INPUT\"", replace: "  if (false) throw new Refusal(\"SAME_INPUT\"" }] },
  { id: "DR1-M23", what: "an extra classified document in the restore is not reported", edits: [{ file: V, find: "  for (const x of extra) if (!moved.has(x)) findings.push(", replace: "  for (const x of extra) if (!moved.has(x) && x.unclassified) findings.push(" }] },
  { id: "DR1-M24", what: "a stray folder at the snapshot root (not a container) is ignored", edits: [{ file: V, find: "    for (const key of s.stray) findings.push(", replace: "    for (const key of []) findings.push(" }] },
  { id: "DR1-M25", what: "classify picks the LEAST specific entry (bagrut changes stop being audit)", edits: [{ file: INV, find: "if (!best || entry.pattern.length > best.pattern.length) best = entry;", replace: "if (!best || entry.pattern.length < best.pattern.length) best = entry;" }] },
  { id: "DR1-M26", what: "the scanner no longer resolves CONST + \"text\" concatenations", edits: [{ file: SCAN, find: "  for (const m of text.matchAll(CONCAT)) if (consts.has(m[1])) out.add(consts.get(m[1]) + m[2]);", replace: "" }] },
  { id: "DR1-M27", what: "the guard treats any folder fragment as classified", edits: [{ file: SCAN, find: "    if (fragment.endsWith(\"/\") && entry.pattern.startsWith(fragment)) return true;", replace: "    if (fragment.endsWith(\"/\")) return true;" }] },
  { id: "DR1-M28", what: "the CLI writes its report inside an input", edits: [{ file: CLI, find: "  for (const input of inputs) if (inside(target, await realpath(input))) throw new Refusal(\"OUT_INSIDE_INPUT\"", replace: "  for (const input of inputs) if (false && inside(target, await realpath(input))) throw new Refusal(\"OUT_INSIDE_INPUT\"" }] },
  { id: "DR1-M29", what: "the CLI exits 0 whatever the report says", edits: [{ file: CLI, find: "    return exitCodeFor(report);", replace: "    return 0;" }] },
  { id: "DR1-M30", what: "a time field going backwards (draftSavedAt / updatedAt) is not older", edits: [{ file: V, find: "for (const k of [\"updatedAt\", \"draftSavedAt\", \"submittedAt\"]) { const a = time(orig[k]), b = time(rest[k]); if (a !== null && (b === null || b < a))", replace: "for (const k of [\"updatedAt\", \"draftSavedAt\", \"submittedAt\"]) { const a = time(orig[k]), b = time(rest[k]); if (false)" }] },
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};

// Run only when executed (`node scripts/mutate-dr1.mjs`); importing the module (to read MUTANTS) plants nothing.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
  process.on("exit", restoreAll);
  const args = process.argv.slice(2), li = args.indexOf("--ledger"), ledgerPath = li >= 0 ? args[li + 1] : null;
  const idsArg = args.find((a, i) => !a.startsWith("--") && (li < 0 || i !== li + 1));
  const only = idsArg ? new Set(idsArg.split(",")) : null;
  const before = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout.trim();
  if (!only) {
    const baseline = vitest(TESTS, root);
    if (baseline.status !== 0) { console.error("DR1: BASELINE RED — the campaign proves nothing on a failing suite.\n" + baseline.tail); process.exit(4); }
  }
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
    if (invalid) { results.push({ id: m.id, what: m.what, verdict: invalid, killedBy: [] }); console.log(m.id + " " + invalid); continue; }
    let verdict = "ERROR (suite did not run)", killedBy = [];
    try {
      for (const [file, text] of next) writeFileSync(path.join(root, file), text);
      const r = vitest(TESTS, root);
      if (r.timedOut) verdict = "TIMEOUT";
      else if (r.status === 0) verdict = "SURVIVED";
      else if (r.testsFailed) { verdict = "KILLED"; killedBy = r.failed; }
    } finally {
      for (const file of next.keys()) {
        const { buf, hash } = originals.get(file);
        writeFileSync(path.join(root, file), buf);
        if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exit(3); }
      }
    }
    results.push({ id: m.id, what: m.what, verdict, killedBy });
    console.log(m.id + " " + verdict + " — " + m.what + (killedBy.length ? "\n    killed by: " + killedBy.slice(0, 3).join("\n               ") : ""));
  }
  const after = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout.trim();
  const hashes = Object.fromEntries([...originals].map(([file]) => [file, sha(readFileSync(path.join(root, file)))]));
  const killed = results.filter(r => r.verdict === "KILLED").length;
  console.log("\nDR1: " + killed + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status " + (after === before ? "unchanged" : "CHANGED:\n" + after));
  if (ledgerPath) writeFileSync(ledgerPath, JSON.stringify({ campaign: "dr1", tests: TESTS, baseline: only ? "not run (chosen mutants)" : "green", restoredHashes: hashes, gitStatusUnchanged: after === before, results }, null, 2) + "\n");
  if (killed !== results.length || after !== before) process.exitCode = 1;
}

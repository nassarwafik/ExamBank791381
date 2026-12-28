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
const TESTS = ["scripts/restore-verify.dr1.test.mjs", "scripts/storage-inventory.dr1.test.mjs", "scripts/storage-written-names.dr1.test.mjs"];
const V = "scripts/lib/restore-verify/verify.mjs";
const INV = "scripts/lib/restore-verify/inventory.mjs";
const SCAN = "scripts/lib/restore-verify/scan.mjs";
const CLI = "scripts/restore-verify.mjs";
const WN = "scripts/lib/restore-verify/written-names.mjs";
const MC = "api/tests/fixtures/memory-container.js";
const GS = "scripts/test-setup/storage-names-guard.mjs";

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
  { id: "DR1-M27", what: "the guard treats any folder holding an entry as classified again (the parent-folder list ignored)", edits: [{ file: SCAN, find: "    if (parent && entry.pattern.startsWith(fragment)) return true;", replace: "    if (fragment.endsWith(\"/\") && entry.pattern.startsWith(fragment)) return true;" }] },
  { id: "DR1-M28", what: "the CLI writes its report inside an input", edits: [{ file: CLI, find: "  for (const input of inputs) if (inside(target, input)) throw new Refusal(\"OUT_INSIDE_INPUT\"", replace: "  for (const input of inputs) if (false && inside(target, input)) throw new Refusal(\"OUT_INSIDE_INPUT\"" }] },
  { id: "DR1-M29", what: "the CLI exits 0 whatever the report says", edits: [{ file: CLI, find: "    return exitCodeFor(report);", replace: "    return 0;" }] },
  { id: "DR1-M30", what: "a time field going backwards (draftSavedAt / updatedAt) is not older", edits: [{ file: V, find: "for (const k of [\"updatedAt\", \"draftSavedAt\", \"submittedAt\"]) { const a = time(orig[k]), b = time(rest[k]); if (a !== null && (b === null || b < a))", replace: "for (const k of [\"updatedAt\", \"draftSavedAt\", \"submittedAt\"]) { const a = time(orig[k]), b = time(rest[k]); if (false)" }] },
  // Review Fix 1 — the properties the independent review found unproven (its RV4–RV17), the lossless comparison, the summary's escaping,
  // the explicit parent folders and the new scanner rules, and the dynamic guard over the names the API tests write.
  { id: "DR1-M31", what: "a link inside a snapshot is read as a file (followed)", edits: [{ file: V, find: "else if (x.isFile()) files.set(", replace: "else if (x.isFile() || x.isSymbolicLink()) files.set(" }] },
  { id: "DR1-M32", what: "a link or device inside a snapshot is silently skipped", edits: [{ file: V, find: "else unsupported.push(container + \"/\" + r);   // a link or a device: never followed", replace: "else {}" }] },
  { id: "DR1-M33", what: "a link at the snapshot root is ignored", edits: [{ file: V, find: "{ (d.isSymbolicLink() ? unsupported : stray).push(d.name); continue; }", replace: "{ if (!d.isSymbolicLink()) stray.push(d.name); continue; }" }] },
  { id: "DR1-M34", what: "an input that is itself a link is accepted", edits: [{ file: V, find: "    if (st.isSymbolicLink()) throw new Refusal(\"INPUT_IS_LINK\", side);", replace: "" }] },
  { id: "DR1-M35", what: "an unparseable ORIGINAL document counts as identical", edits: [{ file: V, find: "try { jo = JSON.parse(bo.toString(\"utf8\")); } catch { findings.push(finding([\"corruptOriginal\"], key, entry)); continue; }", replace: "try { jo = JSON.parse(bo.toString(\"utf8\")); } catch { counts.identical++; continue; }" }] },
  { id: "DR1-M36", what: "the development-storage exemption is no longer anchored", edits: [{ file: V, find: "const DEV_STORAGE = /^\\s*UseDevelopmentStorage=true;?\\s*$/i;", replace: "const DEV_STORAGE = /UseDevelopmentStorage=true/i;" }] },
  { id: "DR1-M37", what: "the CLI does not resolve a linked report folder", edits: [{ file: CLI, find: "try { parent = await realpath(path.dirname(abs)); }", replace: "try { parent = path.dirname(abs); }" }] },
  { id: "DR1-M38", what: "the misplaced pairing ignores content (any extra pairs with any missing)", edits: [{ file: V, find: "const twin = (extraByHash.get(m.hash) || []).find(x => !moved.has(x));", replace: "const twin = extra.find(x => !moved.has(x));" }] },
  { id: "DR1-M39", what: "equal-once-parsed is «formatting only» again (the exact comparison skipped)", edits: [{ file: V, find: "      if (xo.text === xr.text) { counts.identical++;", replace: "      if (true) { counts.identical++;" }] },
  { id: "DR1-M40", what: "the exact canonical form rounds numbers like JSON.parse", edits: [{ file: V, find: "    return exactNumber(m[0]);", replace: "    return JSON.stringify(Number(m[0]));" }] },
  { id: "DR1-M41", what: "the exact canonical form drops a repeated key", edits: [{ file: V, find: "      for (;;) { ws(); const k = str(); ws(); i++; members.push([k, value()]); ws(); if (s[i++] === \"}\") break; }", replace: "      for (;;) { ws(); const k = str(); ws(); i++; const v = value(); const at = members.findIndex(([x]) => x === k); if (at >= 0) members.splice(at, 1); members.push([k, v]); ws(); if (s[i++] === \"}\") break; }" }] },
  { id: "DR1-M42", what: "a blob name is printed raw in the Arabic summary", edits: [{ file: V, find: "(unsafeInName(c.charCodeAt(0)) ? ", replace: "(false ? " }] },
  { id: "DR1-M43", what: "the CLI checks the report path before the inputs (a missing input with --out exits 3)", edits: [{ file: CLI, find: "    const { originalReal, restoredReal } = await resolveInputs({ original: opts.original, restored: opts.restored, env });\n    const target = opts.out ? await checkOut(opts.out, [originalReal, restoredReal]) : null;", replace: "    const target = opts.out ? await checkOut(opts.out, [await realpath(opts.original), await realpath(opts.restored)]) : null;" }] },
  { id: "DR1-M44", what: "project exam forms (student answers) demoted to operational (ignorable)", edits: [{ file: INV, find: "e(\"bank\", \"platform/project-exam-forms/\", \"json\", SOT, \"critical\"", replace: "e(\"bank\", \"platform/project-exam-forms/\", \"json\", OPS, \"critical\"" }] },
  { id: "DR1-M45", what: "users demoted to operational", edits: [{ file: INV, find: "e(\"bank\", \"platform/users/\", \"json\", SOT, \"high\"", replace: "e(\"bank\", \"platform/users/\", \"json\", OPS, \"high\"" }] },
  { id: "DR1-M46", what: "the assistant's school consent demoted to operational", edits: [{ file: INV, find: "e(\"bank\", \"platform/assistant/school-consent/\", \"json\", SOT, \"high\"", replace: "e(\"bank\", \"platform/assistant/school-consent/\", \"json\", OPS, \"high\"" }] },
  { id: "DR1-M47", what: "the questions index is regenerable again (ignorable without a rebuild tool)", edits: [{ file: INV, find: "e(\"bank\", \"index/questions-index.json\", \"json\", SOT, \"high\"", replace: "e(\"bank\", \"index/questions-index.json\", \"json\", REGEN, \"high\"" }] },
  { id: "DR1-M48", what: "a regenerable entry may be critical (an operational project-progress)", edits: [{ file: INV, find: "e(\"bank\", \"platform/project-progress/\", \"json\", SOT, \"critical\"", replace: "e(\"bank\", \"platform/project-progress/\", \"json\", REGEN, \"critical\"" }] },
  { id: "DR1-M49", what: "the scanner no longer joins adjacent literals (\"platform/\" + \"x/\" escapes)", edits: [{ file: SCAN, find: "  for (let prev = \"\"; prev !== text;) {", replace: "  for (let prev = text; prev !== text;) {" }] },
  { id: "DR1-M50", what: "the scanner drops the head of a concatenation (\"ledger/\" + id escapes)", edits: [{ file: SCAN, find: "  for (const m of text.matchAll(CONCAT_HEAD)) out.add(m[1]);", replace: "" }] },
  { id: "DR1-M51", what: "the scanner cuts a stored file name to its folder again (index/new.json escapes)", edits: [{ file: SCAN, find: "  for (const m of text.matchAll(STORED_FILE)) out.add(m[1]);", replace: "" }] },
  { id: "DR1-M52", what: "the scanner ignores lower-case prefix variables and prefix properties", edits: [{ file: SCAN, find: "  for (const m of text.matchAll(CAMEL_CONST)) out.add(m[2]);\n  for (const m of text.matchAll(PREFIX_PROP)) out.add(m[1]);", replace: "" }] },
  { id: "DR1-M53", what: "the dynamic guard counts the whole-container entry (every written name «classified»)", edits: [{ file: WN, find: "inventory.some(entry => entry.pattern !== \"\" && patternRegex(entry.pattern).test(String(name)))", replace: "inventory.some(entry => patternRegex(entry.pattern).test(String(name)))" }] },
  { id: "DR1-M54", what: "the test double no longer records what the code under test writes", edits: [{ file: MC, find: "          recordWrittenName(name);\n", replace: "" }] },
  { id: "DR1-M55", what: "the dynamic guard's teardown never fails the run", edits: [{ file: GS, find: "    if (unknown.length) throw new Error(", replace: "    if (false) throw new Error(" }] },
  { id: "DR1-M57", what: "the double records a name a test uploads by itself (not only what the API code writes)", edits: [{ file: MC, find: "  if (!dir || !calledFromApiSource()) return;", replace: "  if (!dir) return;" }] },
  { id: "DR1-M56", what: "the scanner's rule 1 reads only double-quoted \"platform/\" text (the review's RV1)", edits: [{ file: SCAN, find: "const PLATFORM_TEXT = /[\"'`](platform", replace: "const PLATFORM_TEXT = /[\"](platform" }] },
  // Review Fix 2: the report's place against the inputs' REAL paths (the re-review's N24, N25), and no silent pass of the live guard
  { id: "DR1-M58", what: "the report's place is checked against the raw input paths, not their real ones (re-review N24)", edits: [{ file: CLI, find: "await checkOut(opts.out, [originalReal, restoredReal])", replace: "await checkOut(opts.out, [opts.original, opts.restored])" }] },
  { id: "DR1-M59", what: "the report's place is checked before the inputs, against path.resolve of the raw paths (re-review N25)", edits: [{ file: CLI, find: "    const { originalReal, restoredReal } = await resolveInputs({ original: opts.original, restored: opts.restored, env });\n    const target = opts.out ? await checkOut(opts.out, [originalReal, restoredReal]) : null;", replace: "    const target = opts.out ? await checkOut(opts.out, [opts.original, opts.restored].map(p => path.resolve(p))) : null;\n    const { originalReal, restoredReal } = await resolveInputs({ original: opts.original, restored: opts.restored, env });" }] },
  { id: "DR1-M60", what: "the live guard passes when its recording proves nothing (the vacuous pass)", edits: [{ file: GS, find: "    if (problem) throw new Error(", replace: "    if (false) throw new Error(" }] },
  { id: "DR1-M61", what: "the sentinel test is never seen as passed", edits: [{ file: GS, find: "task.result?.state === \"pass\")", replace: "task.result?.state === \"passed\")" }] },
  { id: "DR1-M62", what: "the whole-suite floor is gone", edits: [{ file: WN, find: "  if (filesRun >= FULL_RUN_FILES && names.length < FULL_RUN_MIN_NAMES) {", replace: "  if (false) {" }] },
  { id: "DR1-M63", what: "an unreadable run is taken as «nothing to ask» (silent pass after a Vitest change)", edits: [{ file: GS, find: "  if (!Array.isArray(files)) throw new Error(", replace: "  if (!Array.isArray(files)) return { filesRun: 0, sentinelPassed: false }; if (false) throw new Error(" }] },
  { id: "DR1-M64", what: "any recorded name satisfies the sentinel (not its own name)", edits: [{ file: WN, find: "if (sentinelPassed && !names.includes(LIVE_SENTINEL.name)) {", replace: "if (sentinelPassed && names.length === 0) {" }] },
  { id: "DR1-M65", what: "the sentinel's file is matched anywhere in a path, not as the repository file", edits: [{ file: GS, find: ".endsWith(\"/\" + LIVE_SENTINEL.file)", replace: ".includes(LIVE_SENTINEL.file)" }] },
  // Review Fix 3: only files in which a test ran count towards the floor; a recording that cannot be read is never «no names»
  { id: "DR1-M66", what: "the teardown swallows an error while reading the recording (no names) — the re-review's R5", edits: [{ file: GS, find: "    try { result = checkRecordedNames(dir); } finally {", replace: "    try { result = checkRecordedNames(dir); } catch { result = { names: [], unknown: [] }; } finally {" }] },
  { id: "DR1-M67", what: "every collected file counts towards the floor (a whole-suite -t run fails again)", edits: [{ file: GS, find: "filesRun: files.filter(ran).length", replace: "filesRun: files.length" }] },
  { id: "DR1-M68", what: "a skipped or todo test makes its file count as run", edits: [{ file: GS, find: "(task.result?.state === \"pass\" || task.result?.state === \"fail\")", replace: "Boolean(task.result)" }] },
  { id: "DR1-M69", what: "a file whose tests failed does not count as run", edits: [{ file: GS, find: " || task.result?.state === \"fail\"))", replace: "))" }] },
  { id: "DR1-M70", what: "tests inside a describe are not seen (only a file's top level)", edits: [{ file: GS, find: " || (task.tasks || []).some(ran);", replace: ";" }] },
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

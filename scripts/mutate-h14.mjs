#!/usr/bin/env node
// H1-4 (docs/enterprise-h1-4-index-reads.md §9) — mutation proof of the teacher reads on the member index (AGENTS.md §9), built like
// mutate-h13.mjs:
//
//   H14-F*  a FALLBACK condition removed (one per mutant), or weakened: maintenance off, not settled, `complete` accepted for `settled`,
//           a repair from before this phase, maintenance once off (and its margin), quarantined / missing / malformed entry, a storage
//           error on the state, an entry or a document, a key that is not canonical, no tenant or a tenant the index cannot name;
//   H14-T*  the teacher-classes lookup: «@unowned» not resolved;
//   H14-D*  a read's own per-document check skipped on the index path;
//   H14-P*  a read's own population dropped from its shadow proof (moved-out, archived);
//   H14-R*  one race field dropped from the projection a race is decided on (one mutant per field);
//   H14-S*  the shadow: a failure leaking into the response, a difference not recorded, every difference taken for a race, a race when
//           only SOME differing documents changed, a race decided on the whole document (an unrelated field), the time budget ignored,
//           a persistent fault's signal writes not throttled;
//   H14-W*  the teacher-wide student listing (no classId) wired to the index;
//   H14-M*  the setting: the mode parse inverted;
//   H14-U*  the unmaintained-write record: not recorded, its failure swallowed, its deadline ignored, the mark moved back.
// Review Fix 1 added H14-F16 (the margin measured from the repair's end), H14-S4..S7 and H14-U4 (the reviewer's RV14-5, RV14-3, RV14-8).
// Follow-up FU1 added H14-R1..R9: each field of RACE_FIELDS dropped on its own (the re-review's L-a; RV14-11 is H14-R3).
//
// Each mutant plants ONE defect (a `find` that must match its file exactly once, else INVALID), runs the H1-4 suites, and is KILLED only
// if a test FAILED (Vitest's JSON report through scripts/lib/bagrut-mutation-runner.mjs `vitest`); a timeout is TIMEOUT and a run whose
// suite did not run is ERROR — neither is a kill. Every mutated file is restored byte-for-byte and its SHA-256 verified after each mutant,
// also on error or interrupt; `git status` is compared before and after; a crash backup (keyed by this checkout's real path, with a
// manifest of each original's SHA-256 and the campaign's process id) is restored by the next invocation (`--restore` does only that).
//
//   node scripts/mutate-h14.mjs [ids] [--ledger <file.json>] [--restore]     ids = comma-separated mutant ids to re-run in isolation
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vitest } from "./lib/bagrut-mutation-runner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
export const TESTS = ["api/tests/member-index-reads-h14.test.js", "api/tests/member-index-reads-off-h14.test.js", "api/tests/member-index-reads-owner-h14.test.js", "api/tests/read-cost-member-index-h14.test.js"];
const READS = "api/src/lib/member-index-reads.js";
const LIB = "api/src/lib/member-index.js";
const STUDENTS = "api/src/functions/manage-students.js";
const RESULTS = "api/src/functions/assignment-results.js";
const ITEMS = "api/src/functions/assignment-item-analysis.js";

const m = (id, what, file, find, replace) => ({ id, what, edits: [{ file, find, replace }] });
/** One mutant per field of RACE_FIELDS[key]: that field dropped from the projection a race is decided on. */
function raceFieldMutants(key, fields, prefix, first) {
  const list = f => "  " + key + ": Object.freeze([" + f.map(x => JSON.stringify(x)).join(", ") + "])";
  return fields.map((field, i) => m(prefix + (first + i), "the race field " + key + "." + field + " dropped (a change in it alone is no race)", READS, list(fields), list(fields.filter(x => x !== field))));
}
export const MUTANTS = [
  // ---- the fallback conditions (one per mutant)
  m("H14-F1", "a fallback condition removed: maintenance OFF now", READS, '  if (!maintenance) return "maintenanceOff";\n', ""),
  m("H14-F2", "a fallback condition removed: a repair that is not settled (nor complete)", READS, '  if (!isPlainObject(last) || last.settled !== true || last.complete !== true) return "notSettled";', '  if (!isPlainObject(last)) return "notSettled";'),
  m("H14-F3", "complete accepted instead of settled", READS, '  if (!isPlainObject(last) || last.settled !== true || last.complete !== true) return "notSettled";', '  if (!isPlainObject(last) || last.complete !== true) return "notSettled";'),
  m("H14-F4", "a fallback condition removed: a repair from before this phase (no scanStartedAt)", READS, '  if (!Number.isFinite(last.scanStartedAt)) return "repairPredatesReads";\n', ""),
  m("H14-F5", "a fallback condition removed: maintenance was once off (an unmaintained write after the repair)", READS, '    if (last.scanStartedAt < mark.lastAt + MI.UNMAINTAINED_MARGIN_MS) return "maintenanceWasOff";\n', ""),
  m("H14-F16", "the margin measured from the repair's END instead of its scan start", READS, "    if (last.scanStartedAt < mark.lastAt", "    if (last.at < mark.lastAt"),
  m("H14-F6", "the unmaintained-write margin dropped (a repair that began just after the record is trusted)", READS, "    if (last.scanStartedAt < mark.lastAt + MI.UNMAINTAINED_MARGIN_MS) return", "    if (last.scanStartedAt < mark.lastAt) return"),
  m("H14-F7", "a fallback condition removed: a quarantined entry", READS, '    if (state && isPlainObject(state.quarantine) && state.quarantine[name]) fail("quarantined");\n', ""),
  m("H14-F8", "a fallback condition removed: a missing entry is read as empty", READS, '    if (value === null || value === undefined) { fail("entryMissing"); continue; }', "    if (value === null || value === undefined) continue;"),
  m("H14-F9", "a fallback condition removed: a malformed entry is read as empty", READS, '    try { parsed = MI.parseEntry(spec, key, value); } catch { fail("entryMalformed");', "    try { parsed = MI.parseEntry(spec, key, value); } catch {"),
  m("H14-F10", "a fallback condition removed: a storage error on an entry is ignored", READS, "    if (error) { fail(error); out.views.push(", "    if (error) { out.views.push("),
  m("H14-F11", "a fallback condition removed: a state that cannot be read (or is malformed) is ignored", READS, '  try { state = await loadState(container); } catch (e) { fail(e instanceof Fallback ? e.reason : "stateUnavailable"); }', "  try { state = await loadState(container); } catch { state = null; }"),
  m("H14-F12", "a fallback condition removed: a storage error on a member document gives an empty answer", READS, '  } catch (e) { fail("storageError"); out.docsError = errorCode(e); }', "  } catch (e) { out.docs = []; }"),
  m("H14-F13", "a fallback condition removed: a key that is not canonical", READS, '    if (!isKey(key)) { fail("nonCanonicalKey"); out.views.push(', "    if (!isKey(key)) { out.views.push("),
  m("H14-F14", "a fallback condition removed: no tenant (single mode) reads the unowned classes only", READS, '  if (!tenant) return { reason: "singleTenant" };', "  if (!tenant) return { keys: [MI.UNOWNED_KEY] };"),
  m("H14-F15", "a fallback condition removed: a tenant id the index cannot name", READS, '  if (!MI.isTeacherAccountKey(tenant)) return { reason: "nonCanonicalTenant" };\n', ""),
  // ---- the teacher-classes lookup
  m("H14-T1", "@unowned not resolved: the classes without an owner are never read for the teacher who sees them", READS, "  if (legacy === tenant || (legacy === null && !CONSOLE_ACCOUNT_RE.test(tenant))) keys.push(MI.UNOWNED_KEY);\n", ""),
  // ---- the read's own per-document checks
  m("H14-D1", "a per-document check skipped: the item analysis takes every document the index names", ITEMS, "memberIndexReads.classUserDocs(c,{read:memberIndexReads.READS.ITEM_ANALYSIS,classIds:[String(a.classId||\"\")],populations:[\"membership\"],fullScan:()=>ls(c,UP),deps,obs})).filter(x=>isStudentInClass(x,a.classId));", "memberIndexReads.classUserDocs(c,{read:memberIndexReads.READS.ITEM_ANALYSIS,classIds:[String(a.classId||\"\")],populations:[\"membership\"],fullScan:()=>ls(c,UP),deps,obs})).filter(x=>!memberIndexReads.isOff(deps)||isStudentInClass(x,a.classId));"),
  m("H14-D2", "a per-document check skipped: the gradebook lists every document the index names (archived, moved out)", RESULTS, "   const users=scopedStudent?[scopedStudent]:allUsers.filter(x=>isStudentInClass(x,a.classId)),out=[];", "   const users=scopedStudent?[scopedStudent]:allUsers.filter(x=>!memberIndexReads.isOff(deps)||isStudentInClass(x,a.classId)),out=[];"),
  // ---- the populations of the shadow proof
  m("H14-P1", "the moved-out population dropped from the gradebook's proof", RESULTS, 'populations:["membership","movedOut"]', 'populations:["membership"]'),
  m("H14-P2", "the archived population dropped from the roster-with-archived proof", STUDENTS, 'populations: [includeArchived ? "rosterWithArchived" : "membership"]', 'populations: ["membership"]'),
  // ---- the shadow
  m("H14-S1", "a shadow failure leaks into the response", READS, "  } catch (e) {\n    try {\n      force = forceFor(s, read + \":throw\", nowOf(deps));", "  } catch (e) {\n    throw e;\n    try {\n      force = forceFor(s, read + \":throw\", nowOf(deps));"),
  m("H14-S2", "a shadow difference is not recorded as a violation", READS, '    if (trusted && verdict === "different") {', "    if (false) {"),
  m("H14-S3", "every shadow difference is taken for a race", READS, "  return result.suspects.every((id, i) => changed(now[i], full.get(id)) || (idx.has(id) && changed(now[i], idx.get(id))));", "  return true;"),
  m("H14-S4", "a race when SOME (not every) differing document changed", READS, "  return result.suspects.every((id, i) =>", "  return result.suspects.some((id, i) =>"),
  m("H14-S5", "a race decided on the whole document (a change to an unrelated field makes a race)", READS, "  const changed = (a, b) => JSON.stringify(project(a, fields)) !== JSON.stringify(project(b, fields));", "  const changed = (a, b) => JSON.stringify(a === undefined ? null : a) !== JSON.stringify(b === undefined ? null : b);"),
  m("H14-S6", "the shadow's time budget ignored (the response waits for the shadow)", READS, "  return Promise.race([run, timeout]).finally(() => clearTimeout(timer));", "  return run.finally(() => clearTimeout(timer));"),
  m("H14-S7", "a persistent fault's signal writes not throttled (every violation writes the signal)", READS, "  if (Number.isFinite(last) && at >= last && at - last < FLUSH_INTERVAL_MS) return false;\n", ""),
  // ---- one race field dropped (follow-up FU1, the re-review's L-a): a change in that field alone is then a difference, not a race
  ...raceFieldMutants("userId", ["userId", "role", "archived", "classId", "sharedClasses", "transferHistory", "sharedHistory"], "H14-R", 1),
  ...raceFieldMutants("classId", ["classId", "ownerId"], "H14-R", 8),
  // ---- the teacher-wide listing
  m("H14-W1", "listStudents wired to the index with no classId", STUDENTS, "  const viaIndex = !!classId && !memberIndexReads.isOff(opts.readDeps || {});", "  const viaIndex = !memberIndexReads.isOff(opts.readDeps || {});"),
  // ---- the setting
  m("H14-M1", "the mode parse inverted (off only when the setting says off)", LIB, '  return raw === "on" ? "on" : raw === "shadow" ? "shadow" : "off";', '  return raw === "off" ? "off" : raw === "shadow" ? "shadow" : "on";'),
  // ---- the unmaintained-write record
  m("H14-U1", "an unmaintained write is not recorded", LIB, "  if (readsModeOf(deps) === \"off\") return null;\n  const { coveredAt } = await recordUnmaintained(container, deps);", "  if (readsModeOf(deps) !== \"never\") return null;\n  const { coveredAt } = await recordUnmaintained(container, deps);"),
  m("H14-U2", "a failed unmaintained-write record is swallowed (the write goes on)", LIB, "  const { coveredAt } = await recordUnmaintained(container, deps);", "  const { coveredAt } = await recordUnmaintained(container, deps).catch(() => ({ coveredAt: nowOf(deps) }));"),
  m("H14-U3", "the unmaintained write's deadline is ignored", LIB, "  return () => { if (nowOf(deps) - coveredAt >= WRITER_DEADLINE_MS) throw", "  return () => { if (false) throw"),
  m("H14-U4", "the unmaintained mark moved back (a later record with an earlier time overwrites it)", LIB, "    s.unmaintained = { lastAt: Math.max(prev, at) };", "    s.unmaintained = { lastAt: at };")
];

const originals = new Map();
const MANIFEST = "manifest.json";
const backupName = file => file.replace(/[\\/]/g, "__");
const MUTATED_FILES = [...new Set(MUTANTS.flatMap(m => m.edits.map(e => e.file)))];
/** The backup folder of ONE checkout: keyed by the SHA-256 of its root's real path, never shared between worktrees. */
export function backupDirFor(checkoutRoot, base = tmpdir()) {
  return path.join(base, "h14-member-index-reads-mutation-backup-" + sha(Buffer.from(realpathSync(checkoutRoot), "utf8")).slice(0, 24));
}
/** The SHA-256 of every text the campaign can leave in `file`: its original and each mutant of it. */
function knownHashes(file, original) {
  const hashes = new Set([sha(Buffer.from(original, "utf8"))]);
  for (const m of MUTANTS) {
    let text = original, planted = false;
    for (const e of m.edits.filter(x => x.file === file)) { if (text.split(e.find).length - 1 !== 1) { planted = false; break; } text = text.replace(e.find, () => e.replace); planted = true; }
    if (planted) hashes.add(sha(Buffer.from(text, "utf8")));
  }
  return hashes;
}
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === "EPERM"; } };
/** Writes the backup of `files` (relative path → Buffer) for `checkoutRoot`, with its manifest. */
export function writeBackup(checkoutRoot, dir, files, pid = process.pid) {
  mkdirSync(dir, { recursive: true });
  const manifest = { root: realpathSync(checkoutRoot), pid, files: {} };
  for (const [file, buf] of files) { writeFileSync(path.join(dir, backupName(file)), buf); manifest.files[file] = { copy: backupName(file), sha256: sha(buf) }; }
  writeFileSync(path.join(dir, MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
}
/**
 * Restores the files an interrupted campaign left mutated in `checkoutRoot`, from `dir`. Returns { restored } or { refused: reason };
 * a refusal writes nothing and keeps the folder, so an operator can inspect it.
 */
export function restoreFromBackup(checkoutRoot, dir) {
  if (!existsSync(dir)) return { restored: 0 };
  let manifest;
  try { manifest = JSON.parse(readFileSync(path.join(dir, MANIFEST), "utf8")); } catch { return { refused: "the backup folder has no readable manifest" }; }
  if (!manifest || manifest.root !== realpathSync(checkoutRoot)) return { refused: "the backup belongs to another checkout (" + JSON.stringify(manifest && manifest.root) + ")" };
  if (Number.isInteger(manifest.pid) && manifest.pid !== process.pid && alive(manifest.pid)) return { refused: "its campaign (process " + manifest.pid + ") is still running" };
  const files = manifest.files && typeof manifest.files === "object" ? Object.entries(manifest.files) : [];
  const known = new Set([MANIFEST, ...files.map(([, f]) => f && f.copy)]);
  const stray = readdirSync(dir).filter(name => !known.has(name));
  if (stray.length) return { refused: "unknown file(s) in the backup folder: " + stray.join(", ") };
  const plan = [];
  for (const [file, entry] of files) {
    if (!MUTATED_FILES.includes(file) || !entry || entry.copy !== backupName(file)) return { refused: "the manifest names a file the campaign never mutates: " + file };
    const copy = readFileSync(path.join(dir, entry.copy));
    if (sha(copy) !== entry.sha256) return { refused: "the backup of " + file + " does not have its recorded SHA-256" };
    const target = path.join(checkoutRoot, file);
    const current = existsSync(target) ? readFileSync(target) : null;
    if (current === null || !knownHashes(file, copy.toString("utf8")).has(sha(current))) return { refused: file + " is neither its backed-up original nor one of the campaign's mutants of it" };
    plan.push([target, copy, entry.sha256]);
  }
  let restored = 0;
  for (const [target, copy, hash] of plan) {
    if (sha(readFileSync(target)) !== hash) { writeFileSync(target, copy); restored++; }
    if (sha(readFileSync(target)) !== hash) return { refused: "RESTORE FAILED for " + target };
  }
  rmSync(dir, { recursive: true, force: true });
  return { restored };
}
const BACKUP = backupDirFor(root);
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
  if (process.exitCode !== 3) rmSync(BACKUP, { recursive: true, force: true });
};

// Run only when executed (`node scripts/mutate-h14.mjs`); importing the module (to read MUTANTS) plants nothing.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stale = restoreFromBackup(root, BACKUP);
  if (stale.refused) { console.error("H14: REFUSED to restore from " + BACKUP + " — " + stale.refused + ". Nothing was written; inspect the folder."); process.exit(5); }
  if (stale.restored) console.log("H14: restored " + stale.restored + " file(s) left mutated by an interrupted run (sha256 verified)");
  if (process.argv.includes("--restore")) process.exit(0);
  for (const file of MUTATED_FILES) { const buf = readFileSync(path.join(root, file)); originals.set(file, { buf, hash: sha(buf) }); }
  writeBackup(root, BACKUP, [...originals].map(([file, { buf }]) => [file, buf]));
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
  process.on("exit", restoreAll);
  const args = process.argv.slice(2), li = args.indexOf("--ledger"), ledgerPath = li >= 0 ? args[li + 1] : null;
  const idsArg = args.find((a, i) => !a.startsWith("--") && (li < 0 || i !== li + 1));
  const only = idsArg ? new Set(idsArg.split(",")) : null;
  const before = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout.trim();
  if (!only) {
    const baseline = vitest(TESTS, root);
    if (baseline.status !== 0) { console.error("H14: BASELINE RED — the campaign proves nothing on a failing suite.\n" + baseline.tail); process.exit(4); }
  }
  const results = [];
  for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
    const next = new Map();
    let invalid = "";
    for (const e of m.edits) {
      const source = next.get(e.file) ?? originals.get(e.file).buf.toString("utf8");
      const count = source.split(e.find).length - 1;
      if (count !== 1) { invalid = "INVALID (find matched " + count + "× in " + e.file + ")"; break; }
      next.set(e.file, source.replace(e.find, () => e.replace));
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
    console.log(m.id + " " + verdict + " — " + m.what + (killedBy.length ? "\n    killed by " + killedBy.length + " test(s), e.g.: " + killedBy.slice(0, 3).join("\n               ") : ""));
  }
  const after = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout.trim();
  const hashes = Object.fromEntries([...originals].map(([file]) => [file, sha(readFileSync(path.join(root, file)))]));
  const killed = results.filter(r => r.verdict === "KILLED").length;
  console.log("\nH14: " + killed + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status " + (after === before ? "unchanged" : "CHANGED:\n" + after));
  if (ledgerPath) writeFileSync(ledgerPath, JSON.stringify({ campaign: "h14", tests: TESTS, baseline: only ? "not run (chosen mutants)" : "green", restoredHashes: hashes, gitStatusUnchanged: after === before, results }, null, 2) + "\n");
  if (killed !== results.length || after !== before) process.exitCode = 1;
}

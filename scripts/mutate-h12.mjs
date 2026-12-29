#!/usr/bin/env node
// H1-2 (docs/enterprise-h1-2-index-safety-framework.md §7) — mutation proof of the index-safety framework (AGENTS.md §9).
//
//   H12-IX*  INDEX defects planted in the reference index (api/tests/helpers/index-safety/reference-index.js): a dropped member, a
//            member in the wrong class, a stale member after a move, a lost update under a race, a teacher's class missing, an entry
//            stamped with another key, an unreadable entry taken as empty, a whitespace or case key mismatch, … Each is KILLED only when
//            the comparator flags it in a scenario (a false negative or a violation after some step, or a final index that is not exact).
//   H12-C*   COMPARATOR defects planted in api/src/lib/index-safety/membership-index-comparator.js (false negatives ignored, an
//            unreadable entry read as empty, «last one wins» on a duplicated key, folded keys, …), killed by its rule tests.
//
// Each mutant plants ONE defect (a `find` that must match its file exactly once, else INVALID), runs the focused Vitest file, and is
// KILLED only if a test FAILED (read from Vitest's JSON report through scripts/lib/bagrut-mutation-runner.mjs `vitest`); a timeout is
// TIMEOUT and a run whose suite did not run is ERROR — neither is a kill. Every mutated file is restored byte-for-byte and its SHA-256
// verified after each mutant, also on error or interrupt; `git status` is compared before and after. A run that is KILLED (SIGKILL,
// a lost shell, a time limit) cannot run its handlers while a test run blocks it, so — as runner/tests/mutation/load-mutations.js
// does — every original is first copied to a BACKUP folder, and the next invocation restores from a backup left behind before
// anything else (`--restore` does only that). The folder is keyed by THIS checkout's root (a hash of its real path), and its manifest
// records the root, the campaign's process id and each original's SHA-256: a backup is restored only when it belongs to this root,
// its campaign is no longer running, each copy still has its recorded hash, and each file on disk is that original or one of the
// campaign's own mutants of it. Anything else is REFUSED, and nothing is written.
//
//   node scripts/mutate-h12.mjs [ids] [--ledger <file.json>] [--restore]     ids = comma-separated mutant ids to re-run in isolation
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vitest } from "./lib/bagrut-mutation-runner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
export const TESTS = ["api/tests/index-safety-framework-h12.test.js"];
const REF = "api/tests/helpers/index-safety/reference-index.js";
const CMP = "api/src/lib/index-safety/membership-index-comparator.js";
const ADDS = "    for (const classId of adds) await addToEntry(container, classEntryName(classId), classEntry, classId, \"memberIds\", userId);\n";
const COMMIT = "    if (after === null) await deleteBlobConditional(container, userBlob(userId), etag);\n    else await uploadJsonConditional(container, userBlob(userId), after, etag);\n";
const REMOVES = "    const deferred = [];\n    for (const classId of removes) if (!(await removeFromEntry(container, classEntryName(classId), classEntry, classId, \"memberIds\", userId))) deferred.push(classId);\n";

export const MUTANTS = [
  // ---- index defects (the comparator must catch each in a scenario)
  { id: "H12-IX1", what: "a dropped member: the add does nothing when the class has no entry yet (a new class's first member)", edits: [{ file: REF, find: "    const ids = idsOf(current, field);\n    if (ids.includes(id)) return NOOP;", replace: "    if (current === null) return NOOP;\n    const ids = idsOf(current, field);\n    if (ids.includes(id)) return NOOP;" }] },
  { id: "H12-IX2", what: "a member in the wrong class: the classes the student LEFT are added, not the ones joined", edits: [{ file: REF, find: "    const adds = will.filter(classId => !was.includes(classId));", replace: "    const adds = was.filter(classId => !will.includes(classId));" }] },
  { id: "H12-IX3", what: "a stale member after a move: the class the student left is never cleaned", edits: [{ file: REF, find: "    for (const classId of removes) if (!(await removeFromEntry(", replace: "    for (const classId of []) if (!(await removeFromEntry(" }] },
  { id: "H12-IX4", what: "a lost update under a race: the entry is written without its ETag condition", edits: [{ file: REF, find: "try { await uploadJsonConditional(container, name, next, etag); return true; }", replace: "try { await uploadJson(container, name, next); return true; }" }] },
  { id: "H12-IX5", what: "a teacher's class missing: a transfer never adds the class to the new owner", edits: [{ file: REF, find: "    await addToEntry(container, teacherEntryName(target), teacherEntry, target, \"classIds\", classId);", replace: "    if (create) await addToEntry(container, teacherEntryName(target), teacherEntry, target, \"classIds\", classId);" }] },
  { id: "H12-IX6", what: "an unreadable entry taken as empty by the WRITER (overwritten with the new id only)", edits: [{ file: REF, find: "    const { value, etag } = await downloadJsonWithEtagOrNull(container, name);\n", replace: "    let value, etag;\n    try { ({ value, etag } = await downloadJsonWithEtagOrNull(container, name)); } catch (e) { if (!(e instanceof SyntaxError)) throw e; const fresh = mutate(null); if (fresh !== NOOP) await uploadJson(container, name, fresh); return true; }\n" }] },
  { id: "H12-IX7", what: "an unreadable entry taken as empty by the READER (the loader)", edits: [{ file: REF, find: "catch { target.push({ key, name, state: \"unreadable\", reason: \"unparseable JSON\" }); continue; }", replace: "catch { doc = prefix === CLASS_INDEX ? classEntry(key, []) : teacherEntry(key, []); }" }] },
  { id: "H12-IX8", what: "a duplicated key: the new class's entry is stamped with the class the student left", edits: [{ file: REF, find: ADDS, replace: ADDS.replace("classEntry, classId,", "classEntry, was[0] || classId,") }] },
  { id: "H12-IX9", what: "a whitespace key mismatch: request input is no longer trimmed", edits: [{ file: REF, find: "const keyOf = value => String(value ?? \"\").trim();", replace: "const keyOf = value => String(value ?? \"\");" }] },
  { id: "H12-IX10", what: "a case key mismatch: entries are stored under the lower-cased class id", edits: [{ file: REF, find: "const classEntryName = classId => CLASS_INDEX + classId + \".json\";", replace: "const classEntryName = classId => CLASS_INDEX + classId.toLowerCase() + \".json\";" }] },
  { id: "H12-IX11", what: "a login-disabled student is dropped from the index (login eligibility taken for membership)", edits: [{ file: REF, find: "filter(classId => isStudentInClass(user, classId))", replace: "filter(classId => isStudentInClass(user, classId) && user.active !== false)" }] },
  { id: "H12-IX12", what: "a shared-in student is never indexed (the home class only)", edits: [{ file: REF, find: "filter(classId => isStudentInClass(user, classId))", replace: "filter(classId => require(\"../../../src/lib/class-membership.js\").isStudentClassMember(user, classId))" }] },
  { id: "H12-IX13", what: "commit before add: the user document is written before its new classes are indexed", edits: [{ file: REF, find: ADDS + COMMIT, replace: COMMIT + ADDS }] },
  { id: "H12-IX14", what: "a failed strict add is swallowed and the user document is written anyway", edits: [{ file: REF, find: ADDS, replace: ADDS.replace("userId);\n", "userId).catch(() => false);\n") }] },
  { id: "H12-IX15", what: "the per-user / per-class lock is dropped (a move back, a re-add, a transfer back race)", edits: [{ file: REF, find: "  const lease = container.getBlobClient(LOCK_PREFIX + name).getBlobLeaseClient();\n  await lease.acquireLease();\n  try { return await fn(); } finally { await lease.releaseLease(); }", replace: "  void LOCK_PREFIX; void name;\n  return fn();" }] },
  { id: "H12-IX16", what: "remove before commit: the classes the student leaves are cleaned before the user document is written", edits: [{ file: REF, find: COMMIT + REMOVES, replace: REMOVES + COMMIT }] },
  { id: "H12-IX17", what: "the repair forgets the classes without an owner (no reserved-key entry)", edits: [{ file: REF, find: "  for (const c of classes) add(teachers, teacherKeyOf(c.ownerId), c.classId);", replace: "  for (const c of classes) if (c.ownerId) add(teachers, teacherKeyOf(c.ownerId), c.classId);" }] },
  { id: "H12-IX18", what: "a transfer removes the class from the NEW owner instead of the old one", edits: [{ file: REF, find: "removeFromEntry(container, teacherEntryName(from), teacherEntry, from, \"classIds\", classId)", replace: "removeFromEntry(container, teacherEntryName(target), teacherEntry, target, \"classIds\", classId)" }] },
  { id: "H12-IX19", what: "a bulk import indexes only its first student", edits: [{ file: REF, find: "...op.students.map(s => s.userId)", replace: "...op.students.slice(0, 1).map(s => s.userId)" }] },
  // ---- comparator defects (its rule tests must catch each)
  { id: "H12-C1", what: "false negatives do not fail the verdict", edits: [{ file: CMP, find: "const ok = counts.falseNegatives === 0 && counts.violations === 0 && counts.truthIssues === 0;", replace: "const ok = counts.violations === 0 && counts.truthIssues === 0;" }] },
  { id: "H12-C2", what: "a missing member is reported as an extra one (false negative counted as a false positive)", edits: [{ file: CMP, find: "    if (missing.length) falseNegatives.push(", replace: "    if (missing.length) falsePositives.push(" }] },
  { id: "H12-C3", what: "a missing entry is taken as satisfied", edits: [{ file: CMP, find: "      if (truthSet.size) falseNegatives.push({ key, entry: \"missing\", ids: sortStrings(truthSet) });", replace: "      if (false) falseNegatives.push({ key, entry: \"missing\", ids: sortStrings(truthSet) });" }] },
  { id: "H12-C4", what: "an unreadable entry is read as an empty one", edits: [{ file: CMP, find: "    if (!entry || entry.state !== \"ok\") { violation(\"unreadable\", key, name, entry && entry.reason !== undefined ? entry.reason : \"the entry could not be read\"); untrusted.add(key); continue; }", replace: "    if (!entry || entry.state !== \"ok\") { usable.set(key, new Set()); continue; }" }] },
  { id: "H12-C5", what: "a duplicated key is accepted (last one wins)", edits: [{ file: CMP, find: "    if (list.length > 1) {", replace: "    if (false) {" }] },
  { id: "H12-C6", what: "a near-miss key (case / whitespace) is not flagged", edits: [{ file: CMP, find: "    if (near.length) violation(\"keyMismatch\"", replace: "    if (false) violation(\"keyMismatch\"" }] },
  { id: "H12-C7", what: "entry keys are trimmed before matching (a whitespace key satisfies the true one)", edits: [{ file: CMP, find: "    const key = entryKey(entry), name = entry && entry.name;", replace: "    const key = entryKey(entry).trim(), name = entry && entry.name;" }] },
  { id: "H12-C8", what: "member ids are trimmed before matching (a non-canonical id satisfies the member)", edits: [{ file: CMP, find: "    for (const id of ids) {", replace: "    for (const id of ids.map(x => x.trim())) {" }] },
  { id: "H12-C9", what: "an unreadable user document is ignored by the truth", edits: [{ file: CMP, find: "{ issue(\"unreadableUser\", name, rec && rec.unreadable !== undefined ? rec.unreadable : \"not a JSON object\"); continue; }", replace: "{ continue; }" }] },
  { id: "H12-C10", what: "orphan entries are not counted as false positives", edits: [{ file: CMP, find: "    if (indexed.size) falsePositives.push({ key, entry: \"orphan\"", replace: "    if (false) falsePositives.push({ key, entry: \"orphan\"" }] },
  { id: "H12-C11", what: "id lists are not sorted (the report depends on input order)", edits: [{ file: CMP, find: "const sortStrings = list => [...list].sort(cmp);", replace: "const sortStrings = list => [...list];" }] },
  { id: "H12-C12", what: "object keys are not sorted in the JSON", edits: [{ file: CMP, find: "Object.keys(value).sort(cmp).map(", replace: "Object.keys(value).map(" }] },
  { id: "H12-C13", what: "the truth ignores shared classes (home class only)", edits: [{ file: CMP, find: "? options.memberPredicate : isStudentInClass;", replace: "? options.memberPredicate : require(\"../class-membership\").isStudentClassMember;" }] },
  { id: "H12-C14", what: "a duplicated user identity is accepted", edits: [{ file: CMP, find: "    if (typeof userId === \"string\" && seenUsers.has(userId)) {", replace: "    if (false) {" }] },
  { id: "H12-C15", what: "ids that are not a list are read as an empty entry", edits: [{ file: CMP, find: "    if (!Array.isArray(ids)) { violation(\"malformed\", key, name, spec.idsField + \" is not a list\"); untrusted.add(key); continue; }", replace: "    if (!Array.isArray(ids)) { usable.set(key, new Set()); continue; }" }] },
  { id: "H12-C16", what: "classes without an owner are not checked in the teacher index", edits: [{ file: CMP, find: "    addTo(teacherClasses, owner === null ? UNOWNED_KEY : owner, classId);", replace: "    if (owner !== null) addTo(teacherClasses, owner, classId);" }] },
  { id: "H12-C17", what: "a repeated id is accepted silently", edits: [{ file: CMP, find: "      if (set.has(id)) { violation(\"duplicateId\", key, name, \"id \" + JSON.stringify(id) + \" appears more than once\"); continue; }", replace: "      if (set.has(id)) continue;" }] },
  { id: "H12-C18", what: "an identity that disagrees with its blob is accepted", edits: [{ file: CMP, find: "    if (userId !== rec.id) {", replace: "    if (false) {" }] },
  { id: "H12-C19", what: "an entry stored under another key than its document names is accepted", edits: [{ file: CMP, find: "    if (doc[spec.keyField] !== key) {", replace: "    if (false) {" }] },
  { id: "H12-C20", what: "truth issues do not fail the verdict", edits: [{ file: CMP, find: "const ok = counts.falseNegatives === 0 && counts.violations === 0 && counts.truthIssues === 0;", replace: "const ok = counts.falseNegatives === 0 && counts.violations === 0;" }] },
  { id: "H12-C21", what: "an unsupported entry version is accepted", edits: [{ file: CMP, find: "    if (doc.schemaVersion !== ENTRY_SCHEMA_VERSION) {", replace: "    if (false) {" }] },
  { id: "H12-C22", what: "false positives do not make the index inexact", edits: [{ file: CMP, find: "const exact = ok && counts.falsePositives === 0;", replace: "const exact = ok;" }] },
  // ---- review fix 1 (F-1, F-2): defects that a «normalising» refactor or an off-by-one would plant, and the fail-closed scan checks
  { id: "H12-C23", what: "member ids are NFKC-normalised before matching (a fullwidth id satisfies the member)", edits: [{ file: CMP, find: "    for (const id of ids) {", replace: "    for (const id of ids.map(x => x.normalize(\"NFKC\"))) {" }] },
  { id: "H12-C24", what: "zero-width and bidi marks are stripped from member ids (a marked id satisfies the member)", edits: [{ file: CMP, find: "    for (const id of ids) {", replace: "    for (const id of ids.map(x => x.replace(/[\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]/g, \"\"))) {" }] },
  { id: "H12-C25", what: "entry keys are NFKC-normalised (a fullwidth key satisfies the true one)", edits: [{ file: CMP, find: "  return entry && typeof entry.key === \"string\" ? entry.key :", replace: "  return entry && typeof entry.key === \"string\" ? entry.key.normalize(\"NFKC\") :" }] },
  { id: "H12-C26", what: "a ONE-member class with no entry is taken as empty", edits: [{ file: CMP, find: "      if (truthSet.size) falseNegatives.push(", replace: "      if (truthSet.size > 1) falseNegatives.push(" }] },
  { id: "H12-C27", what: "a non-canonical id is dropped without a violation", edits: [{ file: CMP, find: "      if (!spec.isId(id)) { violation(\"nonCanonicalId\", key, name, \"id \" + JSON.stringify(id) + \" is not canonical\"); continue; }", replace: "      if (!spec.isId(id)) continue;" }] },
  { id: "H12-C28", what: "a duplicated class identity is accepted", edits: [{ file: CMP, find: "    if (seenClasses.has(classId)) {", replace: "    if (false) {" }] },
  { id: "H12-C29", what: "the near-miss table is a plain object (prototype-named keys break it)", edits: [{ file: CMP, find: "  const truthByFold = new Map();\n  for (const key of truthMap.keys()) { const list = truthByFold.get(fold(key)) || []; list.push(key); truthByFold.set(fold(key), list); }\n  for (const key of claims.keys()) {\n    if (truthMap.has(key)) continue;\n    const near = (truthByFold.get(fold(key)) || [])", replace: "  const truthByFold = {};\n  for (const key of truthMap.keys()) { const list = truthByFold[fold(key)] || []; list.push(key); truthByFold[fold(key)] = list; }\n  for (const key of claims.keys()) {\n    if (truthMap.has(key)) continue;\n    const near = (truthByFold[fold(key)] || [])" }] },
  { id: "H12-C30", what: "users / classes that are not lists are read as an empty school", edits: [{ file: CMP, find: "  else for (const field of [\"users\", \"classes\"]) if (!Array.isArray(scan[field]))", replace: "  else for (const field of []) if (!Array.isArray(scan[field]))" }] },
  { id: "H12-C31", what: "a truth without its maps or its issue list is read as an empty truth", edits: [{ file: CMP, find: "  const truthIssues = [...malformed, ...(", replace: "  const truthIssues = [...(" }] },
  { id: "H12-C32", what: "a user record with no identity skips the identity check", edits: [{ file: CMP, find: "    if (!hasIdentity(rec)) { issue(\"missingIdentity\", name, \"the record names no identity from its blob\"); continue; }\n    if (userId !== rec.id)", replace: "    if (rec.id !== undefined && userId !== rec.id)" }] },
  { id: "H12-C33", what: "a class record with no identity skips the identity check", edits: [{ file: CMP, find: "    if (!hasIdentity(rec)) { issue(\"missingIdentity\", name, \"the record names no identity from its blob\"); continue; }\n    if (classId !== rec.id)", replace: "    if (rec.id !== undefined && classId !== rec.id)" }] },
  { id: "H12-C34", what: "a candidate index that is not a list of entries is read as an empty index", edits: [{ file: CMP, find: "  if (!Array.isArray(entries)) violation(\"indexMalformed\"", replace: "  if (false) violation(\"indexMalformed\"" }] },
  { id: "H12-C35", what: "a read's own candidate classes are ignored (only canonical membership is ever proven)", edits: [{ file: CMP, find: "typeof options.candidateClassIds === \"function\" ? options.candidateClassIds : studentClassIds;", replace: "false ? options.candidateClassIds : studentClassIds;" }] }
];

const originals = new Map();
const MANIFEST = "manifest.json";
const backupName = file => file.replace(/[\\/]/g, "__");
const MUTATED_FILES = [...new Set(MUTANTS.flatMap(m => m.edits.map(e => e.file)))];
/** The backup folder of ONE checkout: keyed by the SHA-256 of its root's real path, never shared between worktrees. */
export function backupDirFor(checkoutRoot, base = tmpdir()) {
  return path.join(base, "h12-index-safety-mutation-backup-" + sha(Buffer.from(realpathSync(checkoutRoot), "utf8")).slice(0, 24));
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

// Run only when executed (`node scripts/mutate-h12.mjs`); importing the module (to read MUTANTS) plants nothing.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stale = restoreFromBackup(root, BACKUP);
  if (stale.refused) { console.error("H12: REFUSED to restore from " + BACKUP + " — " + stale.refused + ". Nothing was written; inspect the folder."); process.exit(5); }
  if (stale.restored) console.log("H12: restored " + stale.restored + " file(s) left mutated by an interrupted run (sha256 verified)");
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
    if (baseline.status !== 0) { console.error("H12: BASELINE RED — the campaign proves nothing on a failing suite.\n" + baseline.tail); process.exit(4); }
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
  console.log("\nH12: " + killed + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status " + (after === before ? "unchanged" : "CHANGED:\n" + after));
  if (ledgerPath) writeFileSync(ledgerPath, JSON.stringify({ campaign: "h12", tests: TESTS, baseline: only ? "not run (chosen mutants)" : "green", restoredHashes: hashes, gitStatusUnchanged: after === before, results }, null, 2) + "\n");
  if (killed !== results.length || after !== before) process.exitCode = 1;
}

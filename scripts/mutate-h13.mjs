#!/usr/bin/env node
// H1-3 (docs/enterprise-h1-3-membership-index.md §10) — mutation proof of the member index (AGENTS.md §9), built like mutate-h12.mjs.
//
//   H13-M*  defects planted in the index library api/src/lib/member-index.js: a dropped member update, a skipped ETag condition, a
//           swallowed error, an inverted fallback (the switch, a malformed entry, an unreadable document), a writer token or the writer
//           deadline ignored, the quarantine wait ignored, an archived or moved-out student dropped from the population, …
//   H13-W*  a production writer UNWIRED (the plain write again, without the index's maintenance).
//   H13-R*  a defect planted in the owner route (api/src/functions/owner-member-index.js): the repair applied before its strict record.
//   H13-C*  defects planted in the comparator (api/src/lib/index-safety/membership-index-comparator.js) that the H1-2 review's
//           recommendations close: a truth whose values are not sets, an unknown option, an unproven listing, the one exclusion point
//           of untrusted keys, a candidate coerced into a key.
//
// Each mutant plants ONE defect (a `find` that must match its file exactly once, else INVALID), runs the H1-3 suites, and is KILLED
// only if a test FAILED (Vitest's JSON report through scripts/lib/bagrut-mutation-runner.mjs `vitest`); a timeout is TIMEOUT and a run
// whose suite did not run is ERROR — neither is a kill. Every mutated file is restored byte-for-byte and its SHA-256 verified after each
// mutant, also on error or interrupt; `git status` is compared before and after; a crash backup (keyed by this checkout's real path,
// with a manifest of each original's SHA-256 and the campaign's process id) is restored by the next invocation (`--restore` does only
// that), exactly as in mutate-h12.mjs.
//
//   node scripts/mutate-h13.mjs [ids] [--ledger <file.json>] [--restore]     ids = comma-separated mutant ids to re-run in isolation
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vitest } from "./lib/bagrut-mutation-runner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
export const TESTS = ["api/tests/member-index-h13.test.js", "api/tests/member-index-handlers-h13.test.js", "api/tests/membership-comparator-recs-h13.test.js", "api/tests/member-index-bagrut-h13.test.js"];
const LIB = "api/src/lib/member-index.js";
const CMP = "api/src/lib/index-safety/membership-index-comparator.js";
const STUDENTS = "api/src/functions/manage-students.js";
const ENROL = "api/src/lib/shared-enrollment.js";
const TRANSFER = "api/src/lib/teacher-transfer.js";
const BAGRUT = "api/src/functions/bagrut-build.js";
const ROUTE = "api/src/functions/owner-member-index.js";

export const MUTANTS = [
  // ---- the library
  { id: "H13-M1", what: "a dropped member update: a writer never adds the classes its document gains", edits: [{ file: LIB, find: "      await addAll(container, spec, key, after.filter(ref => !before.includes(ref)), tokens, deps);", replace: "      await addAll(container, spec, key, [], tokens, deps);" }] },
  { id: "H13-M2", what: "a skipped ETag condition on an index entry (a lost update under a race)", edits: [{ file: LIB, find: "    try { await storage.uploadJsonConditional(container, name, entryDoc(spec, key, next.ids, next.pending), etag); return true; }", replace: "    try { await storage.uploadJson(container, name, entryDoc(spec, key, next.ids, next.pending)); return true; }" }] },
  { id: "H13-M3", what: "a skipped ETag condition on the source document's commit", edits: [{ file: LIB, find: "      try { await storage.uploadJsonConditional(container, name, next, etag); committed = { before, after, next }; }", replace: "      try { await storage.uploadJson(container, name, next); committed = { before, after, next }; }" }] },
  { id: "H13-M4", what: "a skipped ETag condition on the verified remove", edits: [{ file: LIB, find: "        await storage.uploadJsonConditional(container, name, entryDoc(spec, key, cur.ids.filter(x => x !== id), livePending(cur.pending, nowMs)), etag);", replace: "        await storage.uploadJson(container, name, entryDoc(spec, key, cur.ids.filter(x => x !== id), livePending(cur.pending, nowMs)));" }] },
  { id: "H13-M5", what: "a swallowed error: a failed strict add is ignored and the document is committed anyway", edits: [{ file: LIB, find: "    await strictAdd(container, spec, ref, key, token, deps);", replace: "    await strictAdd(container, spec, ref, key, token, deps).catch(() => false);" }] },
  { id: "H13-M6", what: "a swallowed error: a user document the scan cannot read is skipped (an index of a smaller school)", edits: [{ file: LIB, find: "      throw e;                                                       // a storage error fails the scan (never a smaller school)", replace: "      return null;" }] },
  { id: "H13-M7", what: "an inverted fallback: maintenance is ON unless the setting says off", edits: [{ file: LIB, find: "  return !!env && env[MAINTENANCE_SETTING] === \"on\";", replace: "  return !!env && env[MAINTENANCE_SETTING] !== \"off\";" }] },
  { id: "H13-M8", what: "an inverted fallback: a malformed entry is read as an empty one", edits: [{ file: LIB, find: "  if (!ok) throw new MemberIndexError(\"INDEX_ENTRY_MALFORMED\"", replace: "  if (!ok) return { ids: [], pending: [], exists: false };\n  if (false) throw new MemberIndexError(\"INDEX_ENTRY_MALFORMED\"" }] },
  { id: "H13-M9", what: "an inverted fallback: a source document that cannot be read is taken as referencing nothing (the id is removed)", edits: [{ file: LIB, find: "      const doc = await storage.downloadJsonOrNull(container, sourceName(spec, id));\n", replace: "      let doc = null;\n      try { doc = await storage.downloadJsonOrNull(container, sourceName(spec, id)); } catch { doc = null; }\n" }] },
  { id: "H13-M10", what: "the writer's token is ignored by the verified remove (the stand-in for an ignored lease)", edits: [{ file: LIB, find: "      if (cur.pending.some(p => p.id === id && isLive(p, nowMs))) return \"deferred\";\n", replace: "" }] },
  { id: "H13-M11", what: "a token stamped in the future expires (a skewed clock fails open)", edits: [{ file: LIB, find: "const isLive = (p, nowMs) => nowMs - p.at < PENDING_TTL_MS;", replace: "const isLive = (p, nowMs) => Math.abs(nowMs - p.at) < PENDING_TTL_MS;" }] },
  { id: "H13-M12", what: "the writer deadline is ignored (a stalled writer commits after its token may have expired)", edits: [{ file: LIB, find: "  if (refs.length && nowOf(deps) - startedAt >= WRITER_DEADLINE_MS) throw", replace: "  if (false && refs.length && nowOf(deps) - startedAt >= WRITER_DEADLINE_MS) throw" }] },
  { id: "H13-M13", what: "the quarantine wait is ignored (a damaged entry is replaced while a writer may still be in flight)", edits: [{ file: LIB, find: "        if (scanStartedAt - seen.firstSeenAt < QUARANTINE_MS) { report.quarantine.waiting.push(name); continue; }", replace: "        if (false) { report.quarantine.waiting.push(name); continue; }" }] },
  { id: "H13-M14", what: "an archived student is dropped from the population", edits: [{ file: LIB, find: "  if (!isPlainObject(user) || user.role !== \"student\") return [];\n  const out = new Set();", replace: "  if (!isPlainObject(user) || user.role !== \"student\" || user.archived === true) return [];\n  const out = new Set();" }] },
  { id: "H13-M15", what: "a student who moved out (transferHistory) is dropped from the class it left", edits: [{ file: LIB, find: "  for (const t of Array.isArray(user.transferHistory) ? user.transferHistory : []) if (isPlainObject(t)) add(t.fromClassId);\n", replace: "" }] },
  { id: "H13-M16", what: "a student who left a shared class (sharedHistory) is dropped from it", edits: [{ file: LIB, find: "  for (const h of Array.isArray(user.sharedHistory) ? user.sharedHistory : []) if (isPlainObject(h)) add(h.classId);\n", replace: "" }] },
  { id: "H13-M17", what: "the references before a write are read AFTER the caller's function (an in-place mutator adds nothing)", edits: [{ file: LIB, find: "      const before = spec.refs(value);\n      const next = await mutateFn(value);", replace: "      const next = await mutateFn(value);\n      const before = spec.refs(value);" }] },
  { id: "H13-M18", what: "the repair replaces an entry with its scan instead of adding to it (a writer's fresh add is lost)", edits: [{ file: LIB, find: "await casEntry(container, spec, key, now => ({ ids: [...now.ids, ...missing], pending: livePending(now.pending, nowOf(deps)) }));", replace: "await casEntry(container, spec, key, now => ({ ids: [...target], pending: livePending(now.pending, nowOf(deps)) }));" }] },
  { id: "H13-M19", what: "the repair removes extra ids without the verified remove", edits: [{ file: LIB, find: "        const r = await verifiedRemove(container, spec, key, id, deps);", replace: "        const r = await casEntry(container, spec, key, now => ({ ids: now.ids.filter(x => x !== id), pending: now.pending })).then(() => \"removed\");" }] },
  { id: "H13-M20", what: "a failed commit's adds are kept for ever (no cleanup) — and a committed write's lost classes are never removed", edits: [{ file: LIB, find: "    const removable = committed ? [...committed.before, ...attempted].filter(ref => !committed.after.includes(ref)) : attempted;", replace: "    const removable = [];" }] },
  { id: "H13-M21", what: "the verified remove reads the source document BEFORE the entry (independent review RV-4)", edits: [{ file: LIB, find: "      const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);\n      if (value === null) return \"absent\";\n      const cur = parseEntry(spec, key, value);\n      if (!cur.ids.includes(id)) return \"absent\";\n      const nowMs = nowOf(deps);\n      if (cur.pending.some(p => p.id === id && isLive(p, nowMs))) return \"deferred\";\n      const doc = await storage.downloadJsonOrNull(container, sourceName(spec, id));\n", replace: "      const doc = await storage.downloadJsonOrNull(container, sourceName(spec, id));\n      const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, name);\n      if (value === null) return \"absent\";\n      const cur = parseEntry(spec, key, value);\n      if (!cur.ids.includes(id)) return \"absent\";\n      const nowMs = nowOf(deps);\n      if (cur.pending.some(p => p.id === id && isLive(p, nowMs))) return \"deferred\";\n" }] },
  { id: "H13-M22", what: "a quarantined entry is replaced without its ETag condition (independent review RV-5)", edits: [{ file: LIB, find: "          await storage.uploadJsonConditional(container, name, entryDoc(spec, key, target, []), etag);", replace: "          await storage.uploadJson(container, name, entryDoc(spec, key, target, []));" }] },
  { id: "H13-R1", what: "the owner route applies the repair BEFORE recording it (a failed audit leaves the index changed; independent review M1)", edits: [{ file: ROUTE, find: "      return await recordOwnerChange(container, ", replace: "      return await (async (c, ev, apply, o) => { const done = await apply(); await o.write(c, ev); return done; })(container, " }] },
  { id: "H13-M23", what: "a re-check owed by an earlier repair is forgotten by the next one (a too-early repair reads as settled; review L4)", edits: [{ file: LIB, find: "      const owed = s.lastRepair && Number.isFinite(s.lastRepair.recheckNotBefore) && s.lastRepair.recheckNotBefore > scanStartedAt ? s.lastRepair.recheckNotBefore : 0;", replace: "      const owed = 0;" }] },
  // ---- the production writers
  { id: "H13-W1", what: "manage-students' move is unwired (the plain write again)", edits: [{ file: STUDENTS, find: "    await memberIndex.mutateUser(container, student.userId, current => {", replace: "    await mutateJsonWithRetry(container, USER_PREFIX + student.userId + \".json\", current => {" }] },
  { id: "H13-W2", what: "shared-enrollment's enrol is unwired", edits: [{ file: ENROL, find: "        written = await memberIndex.mutateUser(container, userId, cur => {", replace: "        written = await mut(container, memberIndex.USER_PREFIX + userId + \".json\", cur => {" }] },
  { id: "H13-W3", what: "teacher-transfer's class transfer is unwired (the teacher index is not maintained)", edits: [{ file: TRANSFER, find: "  await memberIndex.mutateClass(container, classId, current => {", replace: "  await mut(container, CLASS_PREFIX + classId + \".json\", current => {" }] },
  { id: "H13-W4", what: "bagrut-build's homeroom create is unwired (independent review RV-11)", edits: [{ file: BAGRUT, find: "        const created = await memberIndex.createClass(container, classId, classDoc, () => createOnly(CLASS_PREFIX + classId + \".json\", classDoc), { deps, created: r => r !== false });", replace: "        const created = await createOnly(CLASS_PREFIX + classId + \".json\", classDoc);" }] },
  { id: "H13-W5", what: "bagrut-build's take-back of a refused homeroom is unwired (the plain conditional delete)", edits: [{ file: BAGRUT, find: "await memberIndex.deleteClass(container, classId, () => storage.deleteBlobConditional(container, CLASS_PREFIX + classId + \".json\", created), { deps })", replace: "await storage.deleteBlobConditional(container, CLASS_PREFIX + classId + \".json\", created)" }] },
  // ---- the comparator (H1-2 review recommendations and re-review rec 3)
  { id: "H13-C1", what: "a truth whose map values are not sets is read (as an empty truth)", edits: [{ file: CMP, find: "      for (const [key, value] of truth[indexName]) if (!(value instanceof Set)) malformed.push(", replace: "      for (const [key, value] of []) if (!(value instanceof Set)) malformed.push(" }] },
  { id: "H13-C2", what: "an unknown option is accepted silently", edits: [{ file: CMP, find: "  for (const key of Object.keys(opts)) if (!OPTION_NAMES.includes(key))", replace: "  for (const key of []) if (!OPTION_NAMES.includes(key))" }] },
  { id: "H13-C3", what: "an option that should be a function is replaced by the default silently", edits: [{ file: CMP, find: "  for (const key of [\"memberPredicate\", \"candidateClassIds\"]) if (opts[key] !== undefined && typeof opts[key] !== \"function\")", replace: "  for (const key of []) if (opts[key] !== undefined && typeof opts[key] !== \"function\")" }] },
  { id: "H13-C4", what: "a listing not proven complete is accepted", edits: [{ file: CMP, find: "  if (opts.requireCompleteListing === true && !(", replace: "  if (false && !(" }] },
  { id: "H13-C5", what: "an untrusted (duplicated) key keeps its usable entry (the one exclusion point deleted)", edits: [{ file: CMP, find: "  for (const key of untrusted) usable.delete(key);", replace: "  void untrusted;" }] },
  { id: "H13-C6", what: "a candidate class that is not a string is coerced into a key such as \"null\"", edits: [{ file: CMP, find: "    if (candidates.some(c => typeof c !== \"string\")) { issue(\"nonCanonicalClassId\", name, \"a candidate class is not a string\"); continue; }\n    const memberOf = [...new Set(candidates)]", replace: "    const memberOf = [...new Set(candidates.map(c => String(c)))]" }] }
];

const originals = new Map();
const MANIFEST = "manifest.json";
const backupName = file => file.replace(/[\\/]/g, "__");
const MUTATED_FILES = [...new Set(MUTANTS.flatMap(m => m.edits.map(e => e.file)))];
/** The backup folder of ONE checkout: keyed by the SHA-256 of its root's real path, never shared between worktrees. */
export function backupDirFor(checkoutRoot, base = tmpdir()) {
  return path.join(base, "h13-member-index-mutation-backup-" + sha(Buffer.from(realpathSync(checkoutRoot), "utf8")).slice(0, 24));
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

// Run only when executed (`node scripts/mutate-h13.mjs`); importing the module (to read MUTANTS) plants nothing.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stale = restoreFromBackup(root, BACKUP);
  if (stale.refused) { console.error("H13: REFUSED to restore from " + BACKUP + " — " + stale.refused + ". Nothing was written; inspect the folder."); process.exit(5); }
  if (stale.restored) console.log("H13: restored " + stale.restored + " file(s) left mutated by an interrupted run (sha256 verified)");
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
    if (baseline.status !== 0) { console.error("H13: BASELINE RED — the campaign proves nothing on a failing suite.\n" + baseline.tail); process.exit(4); }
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
  console.log("\nH13: " + killed + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status " + (after === before ? "unchanged" : "CHANGED:\n" + after));
  if (ledgerPath) writeFileSync(ledgerPath, JSON.stringify({ campaign: "h13", tests: TESTS, baseline: only ? "not run (chosen mutants)" : "green", restoredHashes: hashes, gitStatusUnchanged: after === before, results }, null, 2) + "\n");
  if (killed !== results.length || after !== before) process.exitCode = 1;
}

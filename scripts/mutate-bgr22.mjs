#!/usr/bin/env node
// BGR22 — «بجروتي+»: mutation proof for the change feed (AUTHORITY and DURABILITY invariants, AGENTS.md §9 and §10; design record
// docs/enterprise-bagrut-bgr-plan.md §36). What is mutated: that a change is «applied» exactly when the student's record lists it;
// that the feed shows only the scope's students and reads past the other classes' changes (page by page, up to its scan bound);
// that «unchanged» is answered only for a well-formed `since` that is still the newest AND settled for a minute, never for an older
// page; that a cursor the storage refuses is a 400; and that the screen's refresh sends `since`, keeps its list on «unchanged» and the
// manual refresh reads the whole first page. Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as
// scripts/mutate-bgr21.mjs (byte-for-byte, hash-verified restore). The killing test reported is EVERY failed test of its run.
//
//   node scripts/mutate-bgr22.mjs             # the whole campaign
//   node scripts/mutate-bgr22.mjs BGR22-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-feed-bgr22.test.js", "api/tests/bagrut-records-bgr3.test.js", "src/bagrutScreens/bagrut.changes.bgr22.test.tsx", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx"];
const RECORDS = "api/src/lib/bagrut/records.js";
const ROUTE = "api/src/functions/bagrut-history.js";
const UI = "src/bagrutScreens/BagrutChanges.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR22-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // «applied» is what the student's record says.
  one(1, "every change of the feed is shown applied", RECORDS, "applied: applied.get(d.studentId).has(d.key) }", "applied: true }"),
  one(2, "a change is applied when ANY record of the page lists it (the wrong student's list)", RECORDS,
    "applied: applied.get(d.studentId).has(d.key) }", "applied: [...applied.values()].some(s => s.has(d.key)) }"),
  // Only the scope's students; past the other classes' changes.
  one(3, "the feed keeps every student's change (no scope filter)", RECORDS, "if (await inScope(d.studentId)) out.push(d);", "out.push(d);"),
  one(4, "the feed reads one page only (a fixed window again)", RECORDS, "if (!next || out.length >= limit) break;", "break;"),
  one(5, "a homeroom teacher's scope is the whole layer", ROUTE, "inScope = async id => ids.has(id);", "inScope = async () => true;"),
  one(6, "the feed starts from the beginning whatever the cursor", RECORDS, "let token = after, next = null;", "let token = null, next = null;"),
  // «unchanged» only for a settled, well-formed, still-newest `since`, never with a cursor.
  one(7, "«unchanged» does not wait for the newest change to settle", ROUTE, "const sinceOk = !after && CHANGE_KEY_RE.test(since) && settled(since);", "const sinceOk = !after && CHANGE_KEY_RE.test(since);"),
  one(8, "a malformed `since` is trusted", ROUTE, "const sinceOk = !after && CHANGE_KEY_RE.test(since) && settled(since);", "const sinceOk = !after && Boolean(since) && settled(since);"),
  one(9, "«unchanged» when ANY change is newer than nothing (the newest key not compared)", ROUTE,
    "if (sinceOk && (await newestChangeKey(container, cohortId)) === since) return unchanged();", "if (sinceOk && (await newestChangeKey(container, cohortId)) !== null) return unchanged();"),
  one(10, "the scope's own newest is not compared: another class's change shows the homeroom teacher a full page", ROUTE,
    "if (sinceOk && newest === since) return unchanged();", ""),
  one(11, "a cursor the storage refuses is a 500", ROUTE, "if (e instanceof InvalidContinuationTokenError) return", "if (false) return"),
  // The screen.
  one(12, "the refresh never sends `since`", UI, "quiet && newest.current ? { since: newest.current } : {}", "{}"),
  one(13, "«unchanged» empties the list", UI, "if (!r.unchanged) { setChanges(r.changes);", "if (true) { setChanges(r.changes ?? []);"),
  one(14, "«تحديث الآن» sends `since` (a manual refresh that may read nothing)", UI, "onClick={() => void load()}>تحديث الآن", "onClick={() => void load(true)}>تحديث الآن"),
  one(15, "«عرض الأقدم» replaces the list instead of adding to it", UI,
    "return [...(list || []), ...r.changes.filter(c => !seen.has(c.key))];", "void seen; return r.changes;")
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
  console.log("\nBGR22 change feed: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

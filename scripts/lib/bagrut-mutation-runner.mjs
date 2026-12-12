// BGR27 — «بجروتي+»: the one runner of the module's mutation campaigns (scripts/mutate-bgr21.mjs … mutate-bgr26.mjs; design record
// docs/enterprise-bagrut-bgr-plan.md §41; AGENTS.md §9). Each campaign script only lists its test files and its mutants; this file:
//
//   1. runs the campaign's tests UNMUTATED first — a red baseline stops the campaign (exit 4): on a failing suite every mutant would
//      «die» and prove nothing;
//   2. plants ONE mutant at a time (a `find` that must match exactly once per file, else the mutant is INVALID), runs the tests, and
//      restores every mutated file byte-for-byte, verified by sha256, even when the run throws or is interrupted (SIGINT / SIGTERM);
//   3. a mutant is KILLED only when tests FAILED because of it; a run that timed out is TIMEOUT, a run whose suite did not run is ERROR —
//      neither is a kill;
//   4. writes a machine-readable ledger (artifacts/bagrut-mutations/<campaign>.json) and exits 1 unless every mutant was KILLED and the
//      working tree is as it was (exit 3 when a restore could not be verified).
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const RUN_TIMEOUT_MS = 600_000;

const ANSI = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g");   // colour codes
/**
 * A finished test run → { status, timedOut, testsFailed, failed: [test names], tail }. The verdict is read from vitest's JSON report,
 * never from its console text: on CI the console is coloured and a text pattern silently stops matching (BGR27 review fix: every
 * mutant read ERROR on GitHub Actions while the same mutants were KILLED locally). Without a report (the run never got that far) the
 * run is not a kill.
 */
export function readRun(run, report) {
  const out = ((run.stdout || "") + (run.stderr || "")).replace(ANSI, "");
  const timedOut = Boolean(run.error && run.error.code === "ETIMEDOUT");
  const failed = [];
  for (const file of (report && report.testResults) || []) {
    for (const a of file.assertionResults || []) if (a.status === "failed") failed.push(path.relative(REPO, file.name) + " > " + a.fullName);
  }
  const testsFailed = Boolean(report && Number(report.numFailedTests) > 0);
  return { status: run.status, timedOut, testsFailed, failed: [...new Set(failed)], tail: out.slice(-4000) };
}

/** The real test run: vitest on the campaign's files, colours off, its JSON report in a temporary folder. */
export function vitest(tests, root) {
  const dir = mkdtempSync(path.join(tmpdir(), "bagrut-mutation-"));
  const file = path.join(dir, "report.json");
  try {
    const env = { ...process.env, NO_COLOR: "1" };
    delete env.FORCE_COLOR;
    const run = spawnSync("npx", ["vitest", "run", ...tests, "--reporter=default", "--reporter=json", "--outputFile.json=" + file], { cwd: root, encoding: "utf8", timeout: RUN_TIMEOUT_MS, env, maxBuffer: 64 * 1024 * 1024 });
    let report = null;
    try { report = JSON.parse(readFileSync(file, "utf8")); } catch { report = null; }
    return readRun(run, report);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const gitStatus = root => { const r = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }); return r.status === 0 ? r.stdout.trim() : null; };

// The files a running campaign has mutated, with their original bytes: restored on exit and on a signal, whatever happened.
const pending = new Map();
function restorePending() {
  let ok = true;
  for (const [abs, { buf, hash }] of pending) { writeFileSync(abs, buf); if (sha(readFileSync(abs)) !== hash) { ok = false; console.error("RESTORE FAILED for " + abs); } }
  pending.clear();
  return ok;
}

/**
 * Runs one campaign → { code, ledger }. code: 0 every mutant KILLED and everything restored; 1 anything else; 3 a restore failed;
 * 4 a red baseline. `only` (a Set of ids) runs chosen mutants without the baseline. `root` and `run` are for the runner's own tests.
 */
export function campaign({ name, title, tests, mutants, only = null, root = REPO, run = vitest, git = gitStatus }) {
  const before = git(root);
  if (!only) {
    const baseline = run(tests, root);
    if (baseline.status !== 0) return { code: 4, ledger: { campaign: name, title, baseline: "red", tests, tail: baseline.tail || "" } };
  }
  const results = [];
  let restoreFailed = false;
  for (const m of mutants.filter(x => !only || only.has(x.id))) {
    const originals = new Map(), next = new Map();
    let invalid = "";
    for (const e of m.edits) {
      const abs = path.join(root, e.file);
      if (!originals.has(abs)) { const buf = readFileSync(abs); originals.set(abs, { buf, hash: sha(buf) }); }
      const source = next.get(abs) ?? originals.get(abs).buf.toString("utf8");
      const count = source.split(e.find).length - 1;
      if (count !== 1) { invalid = "find matched " + count + "× in " + e.file; break; }
      next.set(abs, source.replace(e.find, e.replace));
    }
    if (invalid) { results.push({ id: m.id, what: m.what, verdict: "INVALID", detail: invalid, killedBy: [] }); console.log(m.id + " INVALID (" + invalid + ")"); continue; }
    let verdict = "ERROR", killedBy = [], tail = "";
    try {
      for (const [abs, text] of next) { pending.set(abs, originals.get(abs)); writeFileSync(abs, text); }
      const r = run(tests, root);
      if (r.timedOut) verdict = "TIMEOUT";
      else if (r.status === 0) verdict = "SURVIVED";
      else if (r.testsFailed) { verdict = "KILLED"; killedBy = r.failed; }
      if (verdict === "ERROR") tail = r.tail || "";
    } finally {
      if (!restorePending()) restoreFailed = true;
    }
    results.push({ id: m.id, what: m.what, verdict, killedBy, ...(tail ? { tail } : {}) });
    if (tail) console.log("    the run without a failed test ended with:\n" + tail.split("\n").slice(-25).join("\n"));
    console.log(m.id + " " + verdict + " — " + m.what + (killedBy.length ? "\n    killed by: " + killedBy.join("\n               ") : ""));
  }
  const after = git(root);
  const restored = !restoreFailed && after === before;
  const counts = Object.fromEntries(["KILLED", "SURVIVED", "TIMEOUT", "ERROR", "INVALID"].map(v => [v, results.filter(r => r.verdict === v).length]));
  const ledger = { campaign: name, title, baseline: only ? "not run (chosen mutants)" : "green", tests, restored, counts, mutants: results };
  const code = restoreFailed ? 3 : results.every(r => r.verdict === "KILLED") && restored ? 0 : 1;
  return { code, ledger };
}

/** True when this module was started as the script (so importing a campaign to read its MUTANTS runs nothing). */
export const isMain = metaUrl => Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(metaUrl);

/** A campaign script's entry point: signals restore, the ledger is written, the exit code says the outcome. */
export function runCampaign({ name, title, tests, mutants }) {
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restorePending(); process.exit(130); });
  process.on("exit", () => { restorePending(); });
  const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
  const { code, ledger } = campaign({ name, title, tests, mutants, only });
  mkdirSync(path.join(REPO, "artifacts", "bagrut-mutations"), { recursive: true });
  writeFileSync(path.join(REPO, "artifacts", "bagrut-mutations", name + ".json"), JSON.stringify(ledger, null, 2) + "\n");
  if (code === 4) console.error(title + ": BASELINE RED — the campaign proves nothing on a failing suite.\n" + ledger.tail);
  else console.log("\n" + title + ": " + ledger.counts.KILLED + "/" + ledger.mutants.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); working tree " + (ledger.restored ? "unchanged" : "CHANGED"));
  process.exitCode = code;
}

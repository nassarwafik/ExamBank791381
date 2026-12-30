#!/usr/bin/env node
"use strict";
// LD0 — command line of the local load harness (docs/enterprise-ld0-local-load-harness.md §1).
//
//   npm run load:ld0                                   # 30, 150 and 500 users, 3 repeats, in-memory storage (the default)
//   npm run load:ld0 -- --users=30 --repeats=1 --storm-seconds=10
//   npm run load:ld0 -- --out=/some/dir --seed=other --latency=10-40 --lease=fifo
//
// The report (JSON + Arabic markdown) is written OUTSIDE the repository by default (the system temporary folder); result files are
// never committed. A non-local target (--storage=azure-blob) is refused unless the harness environment declares the owner's isolated
// environment (targets.js); a production-looking target is always refused.
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { runSuite, writeReport, loadPriceTable } = require("./suite");

const USAGE = "usage: cli.js [--users=30,150,500] [--repeats=3] [--seed=ld0] [--latency=20-80] [--lease=azure|fifo] [--class-size=30]\n" +
  "              [--storm-seconds=30] [--save-interval-seconds=10] [--teacher-interval-seconds=5] [--bell-spread-ms=0] [--submit-spread-ms=0]\n" +
  "              [--price-table=FILE] [--out=DIR] [--storage=memory|azure-blob --container=ld0-NAME]";

function parseArgs(argv) {
  const a = {};
  for (const arg of argv) {
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    if (!m) throw new TypeError("unknown argument " + arg + "\n" + USAGE);
    a[m[1]] = m[2] === undefined ? "true" : m[2];
  }
  const known = ["users", "repeats", "seed", "latency", "lease", "class-size", "storm-seconds", "save-interval-seconds", "teacher-interval-seconds", "bell-spread-ms", "submit-spread-ms", "price-table", "out", "storage", "container", "help"];
  for (const k of Object.keys(a)) if (!known.includes(k)) throw new TypeError("unknown option --" + k + "\n" + USAGE);
  const int = (k, d) => { if (a[k] === undefined) return d; const n = Number(a[k]); if (!Number.isInteger(n)) throw new TypeError("--" + k + " must be an integer"); return n; };
  let latencyMinMs, latencyMaxMs;
  if (a.latency !== undefined) { const m = /^(\d+)-(\d+)$/.exec(a.latency); if (!m) throw new TypeError("--latency must be MIN-MAX in ms, e.g. 20-80"); latencyMinMs = Number(m[1]); latencyMaxMs = Number(m[2]); }
  return {
    help: a.help === "true",
    sizes: (a.users || "30,150,500").split(",").map(s => Number(s.trim())),
    repeats: int("repeats", 3),
    out: a.out || path.join(os.tmpdir(), "ld0-results-" + new Date().toISOString().replace(/[:.]/g, "-")),
    priceTable: a["price-table"],
    storage: a.storage || "memory",
    container: a.container,
    config: {
      seed: a.seed, latencyMinMs, latencyMaxMs, lease: a.lease, classSize: int("class-size"), stormSeconds: int("storm-seconds"),
      saveIntervalSeconds: int("save-interval-seconds"), teacherIntervalSeconds: int("teacher-interval-seconds"), bellSpreadMs: int("bell-spread-ms"), submitSpreadMs: int("submit-spread-ms")
    }
  };
}

function gitHead() {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { cwd: __dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(USAGE); return; }
  console.log("LD0 — محلي — لا يُحسب نجاحًا لـ PF-11..14");
  const { report, problems } = await runSuite({
    ...o,
    priceTable: o.priceTable ? loadPriceTable(o.priceTable) : undefined,
    env: process.env,
    git: gitHead(),
    onRun: (run, repeat) => console.log("  " + run.users + " users, repeat " + repeat + ": " + Math.round(run.wallMs) + " ms, invariants " + (run.invariants.ok ? "ok" : "VIOLATED") + ", outcome " + (run.outcome.ok ? "ok" : "NOT OK") + ", findings " + run.findings.length)
  });
  const files = writeReport(report, o.out);
  console.log("report: " + files.json + "\n        " + files.md);
  const verdict = exitVerdict(report, problems);
  for (const m of verdict.messages) console.error(m);
  if (verdict.code) process.exitCode = verdict.code;
}

/** The command's exit code for a finished suite: 1 on a schema problem, a violated invariant, or (Review Fix 1, F5) a failure a student
 *  or a teacher would have SEEN after the page's own retries, or a student who never started; 0 otherwise. */
function exitVerdict(report, problems = []) {
  const messages = [];
  if (problems.length) messages.push("report schema problems:\n- " + problems.join("\n- "));
  if (report.runs.some(r => !r.invariants.ok)) messages.push("an invariant was violated: see the findings in the report");
  if (report.runs.some(r => !r.outcome || !r.outcome.ok)) messages.push("the run is not ok (an invariant, a visible failure or a student who never started): see the outcome and the findings in the report");
  return { code: messages.length ? 1 : 0, messages };
}

if (require.main === module) main().catch(e => { console.error(e && e.code ? e.message : e); process.exitCode = 2; });

module.exports = { parseArgs, exitVerdict, USAGE };

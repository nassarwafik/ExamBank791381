"use strict";
// OT1 — runner unit tests (node:test, no Docker): an OFFICIAL time-out is the program's only when the host was not stalled.
//   • a case that times out runs ONCE more in a brand-new sandbox; that observation replaces the first (a program that completes
//     within its limit once cannot have looped) — at most OFFICIAL_TIMEOUT_CONFIRMATIONS per suite;
//   • a time-out that stands, observed on a container that took longer than the stall threshold to reach the exec marker, is
//     internal-error (the API's technical outcome), never the program's time-out (AGENTS.md §10 grading safety);
//   • nothing else is ever re-run, the evidence keys are unchanged, and the job hard wall makes room for the confirmations.
// Found by RX1 (docs/development/validation-matrix.md §4.2): under a disk stall a correct C# reference read `timeout 2004 ms`.
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { resolveLanguage, officialCaseWallMs, OFFICIAL_TIMEOUT_CONFIRMATIONS, OFFICIAL_STALL_STARTUP_MS } = require("../../gateway/registry.js");
const { createDockerSandbox, OFFICIAL_EXEC_MARKER } = require("../../gateway/sandbox.js");
const { officialJobWallMs } = require("../../gateway/official.js");

const LIMITS = { timeMs: 150, memoryMb: 128, outputBytes: 17408 };
const job = stdins => ({ jobId: "cg_ot1ot1ot1ot1ot1ot1ot1ot", language: "python", languageVersion: 1, source: "print(input())", cases: stdins.map((stdin, i) => ({ token: "c" + String(i + 1).padStart(2, "0"), stdin })), limits: LIMITS });
const STALL = 100;   // the test's stall threshold (ms); the fake delays the exec marker past it to play a stalled host

/** A fake docker CLI for official runtimes. `program(stdin, attempt)` → { stdout, code, hang, markerDelayMs }; attempt counts from 1 per stdin. */
function fakeDocker(program) {
  const runs = [];
  const attempts = new Map();
  const spawnImpl = (cmd, argv) => {
    const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    let input = Buffer.alloc(0), closed = false, timer = null;
    const close = (code, sig) => { if (closed) return; closed = true; clearTimeout(timer); child.stdout.end(); child.stderr.end(); setImmediate(() => child.emit("close", code, sig)); };
    child.kill = () => close(null, "SIGKILL");
    child.stdin.on("data", d => { input = Buffer.concat([input, d]); });
    child.stdin.on("finish", () => setImmediate(() => {
      if (argv[0] !== "run") { close(0, null); return; }
      const m = /^SAOFF1 (\d{10})\n/.exec(input.toString("latin1"));
      const stdin = input.subarray(18 + Number(m[1])).toString("utf8");
      const attempt = (attempts.get(stdin) || 0) + 1; attempts.set(stdin, attempt);
      const name = argv[argv.indexOf("--name") + 1];
      runs.push({ stdin, attempt, name });
      const p = program(stdin, attempt);
      timer = setTimeout(() => {
        child.stdout.write(OFFICIAL_EXEC_MARKER);
        if (p.hang) { if (p.stdout) child.stdout.write(p.stdout); return; }
        child.stdout.write(p.stdout || "");
        close(p.code === undefined ? 0 : p.code, null);
      }, p.markerDelayMs || 0);
    }));
    return child;
  };
  return { spawnImpl, runs };
}
const sandboxWith = (fake, extra = {}) => createDockerSandbox({ spawnImpl: fake.spawnImpl, env: {}, officialWallOverrideMs: 2000, officialStallStartupMs: STALL, ...extra });
const suite = (sb, stdins) => sb.runOfficialSuite(resolveLanguage("python", 1), job(stdins), { signal: new AbortController().signal, caseConcurrency: 1 });
const byToken = r => Object.fromEntries(r.cases.map(c => [c.token, c]));

test("OT1-1 a case that timed out ONCE (a stall) completes on its confirmation run: the confirmation's evidence stands, in a fresh sandbox", async () => {
  const fake = fakeDocker((stdin, attempt) => (stdin === "slow-once\n" && attempt === 1 ? { hang: true, stdout: "partial" } : { stdout: "ok:" + stdin }));
  const r = await suite(sandboxWith(fake), ["a\n", "slow-once\n", "b\n"]);
  const by = byToken(r);
  assert.deepEqual([by.c01.status, by.c02.status, by.c03.status], ["success", "success", "success"]);
  assert.equal(by.c02.stdout, "ok:slow-once\n", "the confirmation's own output, never the stalled run's");
  const slow = fake.runs.filter(x => x.stdin === "slow-once\n");
  assert.equal(slow.length, 2);
  assert.notEqual(slow[0].name, slow[1].name, "a brand-new sandbox for the confirmation");
  assert.equal(fake.runs.length, 4, "only the timed-out case ran twice");
});

test("OT1-2 a program that really loops still reads timeout (confirmed on a healthy host) — the fix never hides a time-out", async () => {
  const fake = fakeDocker(stdin => (stdin === "loop\n" ? { hang: true } : { stdout: "ok" }));
  const r = await suite(sandboxWith(fake), ["loop\n", "x\n"]);
  assert.deepEqual(r.cases.map(c => c.status), ["timeout", "success"]);
  assert.equal(fake.runs.filter(x => x.stdin === "loop\n").length, 2);
});

test("OT1-3 a time-out that stands on a STALLED host (the container reached the exec marker late) is internal-error, never the program's time-out", async () => {
  const fake = fakeDocker(stdin => (stdin === "stalled\n" ? { hang: true, markerDelayMs: STALL + 150 } : { stdout: "ok" }));
  const r = await suite(sandboxWith(fake), ["stalled\n", "x\n"]);
  assert.deepEqual(r.cases.map(c => c.status), ["internal-error", "success"]);
  assert.equal(fake.runs.filter(x => x.stdin === "stalled\n").length, 2);
});

test("OT1-4 a slow start-up alone is not a stall verdict: the program that completes stands, and a clean confirmation's time-out stands", async () => {
  const fake = fakeDocker((stdin, attempt) => {
    if (stdin === "late-ok\n") return { stdout: "fine", markerDelayMs: STALL + 150 };                       // late start, then completes
    if (stdin === "loop\n") return attempt === 1 ? { hang: true, markerDelayMs: STALL + 150 } : { hang: true };   // stalled, then a clean loop
    return { stdout: "ok" };
  });
  const r = await suite(sandboxWith(fake), ["late-ok\n", "loop\n"]);
  assert.deepEqual(r.cases.map(c => [c.status, c.stdout]), [["success", "fine"], ["timeout", ""]]);
  assert.equal(fake.runs.filter(x => x.stdin === "late-ok\n").length, 1, "a completed case is never re-run");
});

test("OT1-5 at most the configured number of confirmations per suite; beyond it a stalled time-out is still internal-error", async () => {
  assert.equal(OFFICIAL_TIMEOUT_CONFIRMATIONS, 3);
  assert.equal(OFFICIAL_STALL_STARTUP_MS, 3000);
  const fake = fakeDocker(stdin => (stdin.startsWith("loop") ? { hang: true } : stdin === "stalled\n" ? { hang: true, markerDelayMs: STALL + 150 } : { stdout: "ok" }));
  const r = await suite(sandboxWith(fake), ["loop1\n", "loop2\n", "loop3\n", "loop4\n", "stalled\n"]);
  assert.deepEqual(r.cases.map(c => c.status), ["timeout", "timeout", "timeout", "timeout", "internal-error"]);
  assert.deepEqual(["loop1\n", "loop2\n", "loop3\n", "loop4\n", "stalled\n"].map(s => fake.runs.filter(x => x.stdin === s).length), [2, 2, 2, 1, 1]);
  const none = fakeDocker(stdin => (stdin === "slow\n" ? { hang: true } : { stdout: "ok" }));
  const r0 = await suite(sandboxWith(none, { officialTimeoutConfirmations: 0 }), ["slow\n"]);
  assert.deepEqual([r0.cases[0].status, none.runs.length], ["timeout", 1]);
});

test("OT1-6 nothing but a time-out is re-run; the evidence keys are unchanged (no start-up time leaves the Runner)", async () => {
  const fake = fakeDocker(stdin => ({ "err\n": { stdout: "boom", code: 1 }, "flood\n": { stdout: "x".repeat(40000) }, "ok\n": { stdout: "fine" } }[stdin]));
  const r = await suite(sandboxWith(fake), ["err\n", "flood\n", "ok\n"]);
  assert.deepEqual(r.cases.map(c => c.status), ["runtime-error", "output-limit", "success"]);
  assert.equal(fake.runs.length, 3);
  for (const c of r.cases) for (const k of Object.keys(c)) assert.ok(["token", "status", "stdout", "stderr", "exitCode", "durationMs"].includes(k), k);
});

test("OT1-7 the job hard wall makes room for the confirmations (so a confirmation never turns a suite into SUITE_TIMEOUT)", () => {
  const py = resolveLanguage("python", 1), cs = resolveLanguage("csharp", 1);
  const wall = (e, n) => officialJobWallMs(e, job(Array.from({ length: n }, () => "x\n")));
  assert.equal(wall(py, 4), (2 + 3) * officialCaseWallMs(py, LIMITS.timeMs) + 30000);
  assert.equal(wall(py, 1), (1 + 1) * officialCaseWallMs(py, LIMITS.timeMs) + 30000);
  assert.ok(wall(cs, 4) > wall(py, 4), "a compiled language keeps its compile allowance");
});

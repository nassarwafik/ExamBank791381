// TV — «تطوعي+»: MUTATION proof of the module's security, grading-like (hours) and authority invariants (AGENTS.md §9). Each mutation
// plants one deliberate defect (string replacement of ONE exact occurrence), runs the tests that should catch it, and is KILLED only if
// those tests fail. A run that exceeds its time is TIMEOUT (re-run once in isolation; a second timeout counts as SURVIVED). Every file is
// restored byte-for-byte afterwards (SHA-256 verified) — also when a run throws or the process is interrupted — and `git status` of the
// mutated files must be the same at the end as before the campaign (clean on a committed head). Never run it beside another test run on the same files.
//     node scripts/mutate-tv.mjs [--only=V1,V2]
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = "api/src/";
const T = {
  scope: "api/tests/volunteer-scope-tv1.test.js",
  flow: "api/tests/volunteer-flow-tv2-tv5.test.js",
  reports: "api/tests/volunteer-reports-tv6-tv8.test.js",
  screens: "src/volunteerScreens/volunteer.screens.tv9.test.tsx"
};
const MUTATIONS = [
  { id: "V1", title: "verify without a supervisor's attestation", file: API + "lib/volunteer/ledger.js",
    from: 'if (!attestation) refuse("VOLUNTEER_NOT_ATTESTED");', to: 'if (false) refuse("VOLUNTEER_NOT_ATTESTED");', tests: [T.flow] },
  { id: "V2", title: "the verifier may verify their own attestation", file: API + "lib/volunteer/ledger.js",
    from: 'if (attestation.accountId && attestation.accountId === by) refuse("VOLUNTEER_VERIFIER_ATTESTED", 403);', to: 'if (false) refuse("VOLUNTEER_VERIFIER_ATTESTED", 403);', tests: [T.flow] },
  { id: "V3", title: "count hours of a provisional placement", file: API + "lib/volunteer/ledger.js",
    from: 'if (!p || p.kind !== "Official") refuse("VOLUNTEER_PLACEMENT_PROVISIONAL");', to: 'if (!p) refuse("VOLUNTEER_PLACEMENT_PROVISIONAL");', tests: [T.flow] },
  { id: "V4", title: "any 4 digits sign (the code compare always true)", file: API + "lib/volunteer/places.js",
    from: "return a.length === 32 && a.length === b.length && crypto.timingSafeEqual(a, b);", to: "return a.length === 32 && a.length === b.length;", tests: [T.flow] },
  { id: "V5", title: "the signing lock never engages", file: API + "lib/volunteer/signature.js",
    from: "if (failures.length >= MAX_FAILURES) { locked = true;", to: "if (failures.length >= MAX_FAILURES * 100) { locked = true;", tests: [T.flow] },
  { id: "V6", title: "the ministry file is read before (without) its strict audit", file: API + "functions/volunteer-reports.js",
    from: "try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container,", to: "try { if (false) await (deps.recordAuditEventStrict || recordAuditEventStrict)(container,", tests: [T.reports, T.screens] },
  { id: "V7", title: "a non-officer opens the center scope", file: API + "lib/volunteer/scope.js",
    from: "    if (!isOfficerOf(center, account)) return notFound();", to: "    if (false) return notFound();", tests: [T.scope] },
  { id: "V8", title: "the officer needs no second factor", file: API + "lib/volunteer/scope.js",
    from: "    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();", to: "    if (false) return stepUpRequired();", tests: [T.scope, T.screens] },
  { id: "V9", title: "a teacher opens a class that is not theirs", file: API + "lib/volunteer/scope.js",
    from: 'typeof classroom.ownerId === "string" && classroom.ownerId === account);', to: 'typeof classroom.ownerId === "string");', tests: [T.scope] },
  { id: "V10", title: "a shared (non-home) class makes a student a member", file: API + "lib/volunteer/scope.js",
    from: "if (room === g && s && String(s.userId || \"\") === id && isStudentClassMember(s, g.classId)) students.push", to: "if (room === g && s && String(s.userId || \"\") === id) students.push", tests: [T.scope] },
  { id: "V11", title: "hours waiting for the school count as verified", file: API + "lib/volunteer/hours.js",
    from: 'SupervisorAttested: "school", SchoolUnderReview: "school", Verified: "verified"', to: 'SupervisorAttested: "verified", SchoolUnderReview: "school", Verified: "verified"', tests: [T.flow, T.reports] },
  { id: "V12", title: "identity numbers in the ordinary report", file: API + "functions/volunteer-reports.js",
    from: "const classes = await readRosterLedgers(container, scope, deps, { identity: ministry });", to: "const classes = await readRosterLedgers(container, scope, deps, { identity: true });", tests: [T.reports, T.screens] },
  { id: "V13", title: "a project's supervisor from another school", file: API + "functions/volunteer-projects.js",
    from: "account.schoolId === center.schoolId && account.status !== \"suspended\"", to: "account.status !== \"suspended\"", tests: [T.flow] },
  { id: "V14", title: "two centers for one school (the create-only pointer conflict ignored)", file: API + "functions/owner-volunteer.js",
    from: "try { await uploadJsonConditional(container, schoolPointerName(schoolId), { schemaVersion: 1, schoolId, centerId }, null); }", to: "try { await uploadJsonConditional(container, schoolPointerName(schoolId), { schemaVersion: 1, schoolId, centerId }, null).catch(() => null); }", tests: [T.scope] },
  { id: "V15", title: "the supervisor's code readable in the officer's list", file: API + "lib/volunteer/places.js",
    from: "  const { code, ...rest } = place;\n  return { ...rest,", to: "  const { code, ...rest } = place;\n  return { ...rest, code,", tests: [T.flow] }
];

const sha = buf => createHash("sha256").update(buf).digest("hex");
const only = (process.argv.find(a => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const chosen = only.length ? MUTATIONS.filter(m => only.includes(m.id)) : MUTATIONS;
const originals = new Map();
function restoreAll() {
  for (const [file, { bytes, hash }] of originals) {
    writeFileSync(join(ROOT, file), bytes);
    if (sha(readFileSync(join(ROOT, file))) !== hash) throw new Error("restore failed for " + file);
  }
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });

function runTests(tests, timeoutMs = 240000) {
  const r = spawnSync("npx", ["vitest", "run", ...tests], { cwd: ROOT, encoding: "utf8", timeout: timeoutMs, env: { ...process.env, CI: "1" } });
  if (r.error && r.error.code === "ETIMEDOUT") return { outcome: "TIMEOUT", detail: "" };
  const out = (r.stdout || "") + (r.stderr || "");
  const failed = (out.match(/FAIL\s+\S+.*?>.*$/gm) || []).slice(0, 2).map(l => l.replace(/\s+/g, " ").trim());
  return r.status === 0 ? { outcome: "SURVIVED", detail: "" } : { outcome: "KILLED", detail: failed.join(" | ") || "exit " + r.status };
}

const FILES = [...new Set(MUTATIONS.map(m => m.file))];
const gitStatus = () => spawnSync("git", ["status", "--porcelain", "--", ...FILES], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
const statusBefore = gitStatus();
const results = [];
try {
  for (const m of chosen) {
    const path = join(ROOT, m.file);
    const bytes = readFileSync(path);
    if (!originals.has(m.file)) originals.set(m.file, { bytes, hash: sha(bytes) });
    const text = bytes.toString("utf8");
    const count = text.split(m.from).length - 1;
    if (count !== 1) { results.push({ ...m, outcome: "INVALID", detail: "the anchor occurs " + count + " times" }); continue; }
    writeFileSync(path, text.replace(m.from, m.to));
    let r;
    try { r = runTests(m.tests); if (r.outcome === "TIMEOUT") { r = runTests(m.tests, 480000); if (r.outcome === "TIMEOUT") r = { outcome: "SURVIVED", detail: "timed out twice" }; } }
    finally { restoreAll(); }
    results.push({ ...m, ...r });
    console.log(m.id.padEnd(4), r.outcome.padEnd(8), m.title, r.detail ? "— " + r.detail : "");
  }
} finally { restoreAll(); }

const statusAfter = gitStatus(), changed = statusAfter !== statusBefore;
console.log("\n| id | planted defect | result | killed by |\n|---|---|---|---|");
for (const r of results) console.log("| " + r.id + " | " + r.title + " | " + r.outcome + " | " + (r.outcome === "KILLED" ? r.tests.map(t => "`" + t.split("/").pop() + "`").join(", ") : r.detail) + " |");
console.log("\nrestored byte-for-byte (SHA-256): yes · git status of the mutated files: " + (changed ? "CHANGED by the campaign\n" + statusAfter : statusBefore ? "unchanged (uncommitted edits made before the campaign)" : "clean"));
const bad = results.filter(r => r.outcome !== "KILLED");
process.exit(bad.length || changed ? 1 : 0);

#!/usr/bin/env node
// BGR2 — «بجروتي+»: mutation proof for the layer scope beside tenancy, the homeroom rule, the coordinator's second factor and the
// owner's set-up route (AUTHORITY and SECURITY invariants, AGENTS.md §9; design record docs/enterprise-bagrut-bgr-plan.md §4.1, §16).
// Each mutant plants ONE defect and runs the phase's two test files. Same engine and rules as scripts/mutate-trial.mjs
// (byte-for-byte, hash-verified restore after every mutant).
//
//   node scripts/mutate-bgr2.mjs            # the whole campaign
//   node scripts/mutate-bgr2.mjs BGR2-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-scope-bgr2.test.js", "api/tests/bagrut-tenancy-differential-bgr2.test.js"];
const SCOPE = "api/src/lib/bagrut/scope.js";
const COHORTS = "api/src/lib/bagrut/cohorts.js";
const MFA = "api/src/lib/identity/teacher-mfa.js";
const OWNER = "api/src/functions/owner-bagrut.js";
const PRESETS = "api/src/lib/access/presets.js";
const one = (id, what, file, find, replace) => ({ id: "BGR2-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // The scope decision (plan M1–M4, M6, M7).
  one(1, "the layer opens for an account that is not a coordinator", SCOPE, "    if (!isCoordinatorOf(cohort, account)) return notFound();\n", ""),
  one(2, "any teacher with a stamped class passes as its homeroom teacher", SCOPE, 'typeof classroom.ownerId === "string" && classroom.ownerId === account);', 'typeof classroom.ownerId === "string");'),
  one(3, "the layer opens without the second factor", SCOPE, "    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();\n", ""),
  one(4, "a step-up of one session opens every session of the account", MFA, "s && s.sidHash === hash && Number.isFinite(Number(s.atMs))", "s && Number.isFinite(Number(s.atMs))"),
  one(5, "the roster trusts the class's index instead of each student's own document", SCOPE, " && isStudentInClass(student, c.classId)) students.push(", ") students.push("),
  one(6, "a session that is not a managed one enters the module", SCOPE, 'return user && user.am === "managed" && isCoordinatorAccountId(user.sub) ? user.sub : null;', "return user && isCoordinatorAccountId(user.sub) ? user.sub : null;"),
  one(7, "the imported shared workspace (t_legacy) enters the module", SCOPE, 'return user && user.am === "managed" && isCoordinatorAccountId(user.sub) ? user.sub : null;', 'return user && user.am === "managed" && user.sub ? user.sub : null;'),
  one(8, "a storage error while reading the cohort is treated as «not found»", COHORTS, "  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, cohortDocName(id));\n  return validCohort(doc, id) ? doc : null;", "  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, cohortDocName(id)).catch(() => null);\n  return validCohort(doc, id) ? doc : null;"),
  one(9, "the homeroom pointer is ignored (a class may count in two cohorts)", COHORTS, "  return Boolean(pointer && pointer.schemaVersion === 1 && pointer.classId === classId && pointer.cohortId === cohort.cohortId);", "  return true;"),
  one(10, "the homeroom scope accepts a class that is not a homeroom of the cohort", SCOPE, "    if (!isSafeId(classId) || !(await isHomeroomOf(container, cohort, classId, deps))) return notFound();", "    if (!isSafeId(classId)) return notFound();"),
  one(11, "an expired step-up still counts", MFA, "Number(s.atMs) <= nowMs && nowMs - Number(s.atMs) < windowMs);", "Number(s.atMs) <= nowMs);"),
  one(12, "the student projection carries the whole document", SCOPE, 'return { userId: String(student.userId || ""), displayName: String(student.displayName || ""), classId };', "return { ...student, classId };"),
  one(13, "a cohort document naming a non-console coordinator is accepted", COHORTS, "  return accounts.every(isCoordinatorAccountId) && new Set(accounts).size === accounts.length;", "  return new Set(accounts).size === accounts.length;"),
  one(14, "every cohort is listed to every account", SCOPE, "    if (entry.layer || entry.homerooms.length) out.push(entry);", "    out.push(entry);"),
  one(15, "a cohort document of another id is accepted", COHORTS, "doc.schemaVersion !== 1 || doc.cohortId !== id || !isCohortId(id)", "doc.schemaVersion !== 1 || !isCohortId(id)"),
  // The coordinator's second factor.
  one(16, "a TOTP code can be used twice", MFA, "    const verified = verifyTotp(secret, code, { nowMs, lastUsedStep: last });", "    const verified = verifyTotp(secret, code, { nowMs, lastUsedStep: null });"),
  one(17, "a recovery code can be used twice", MFA, "recoveryCodes: records.map((rec, i) => (i === index ? { ...rec, usedAt: new Date(nowMs).toISOString() } : rec)), stepUps:", "recoveryCodes: records, stepUps:"),
  one(18, "enrolment does not check the owner's one-time code", MFA, "    if (!sameHash(e.codeHash, enrolmentHash(enrolmentCode))) return null;\n", ""),
  one(19, "a locked factor still accepts attempts", MFA, '      if (Number(failures.lockedUntilMs) > nowMs) throw new MfaRefused("MFA_LOCKED");\n', ""),
  one(20, "wrong codes are not counted (no lock)", MFA, "failures: count >= MAX_FAILURES ? { count: 0, lockedUntilMs: nowMs + LOCK_MS } : { count, lockedUntilMs: 0 }", "failures: { count: 0, lockedUntilMs: 0 }"),
  one(21, "an expired enrolment code is accepted", MFA, "    if (!e || !(Number(e.expiresAtMs) > nowMs)) throw new MfaRefused(\"MFA_ENROLMENT_NOT_OPEN\");", "    if (!e) throw new MfaRefused(\"MFA_ENROLMENT_NOT_OPEN\");"),
  one(22, "an enrolled account can be enrolled again with an old code", MFA, "    if (isEnrolled(current)) throw new MfaRefused(\"MFA_ALREADY_ENROLLED\");\n    const e = current.enrolment;", "    const e = current.enrolment;"),
  one(23, "the confirmation code is not verified", MFA, "    if (!verified.ok) return null;\n    recovery = generateRecoveryCodes();", "    recovery = generateRecoveryCodes();"),
  one(24, "a pending secret never expires", MFA, "    if (!p || !(nowMs - Number(p.createdAtMs) < PENDING_TTL_MS)) throw new MfaRefused(\"MFA_ENROLMENT_NOT_OPEN\");", "    if (!p) throw new MfaRefused(\"MFA_ENROLMENT_NOT_OPEN\");"),
  one(25, "the owner's reset keeps the enrolled factor", MFA, "const base = validDoc(current, accountId) && !reset ? current : emptyDoc(accountId);", "const base = validDoc(current, accountId) ? current : emptyDoc(accountId);"),
  one(26, "a secret sealed under another root secret still passes", MFA, "    const secret = openSecret(current.totp.sealed, { purpose: TOTP_PURPOSE, aad: accountId, env });\n    if (!secret) throw new MfaRefused(\"MFA_NOT_AVAILABLE\");", "    const secret = openSecret(current.totp.sealed, { purpose: TOTP_PURPOSE, aad: accountId, env }) || Buffer.alloc(20);"),
  // The owner's set-up route and the presets.
  one(27, "an owner change needs no recent step-up", OWNER, "    const denial = stepUpDenial(session, nowMs);\n    if (denial) return denial;\n", ""),
  one(28, "a class without a console teacher becomes a homeroom", OWNER, "        if (!isCoordinatorAccountId(classroom.ownerId)) return reply(409,", "        if (false) return reply(409,"),
  one(29, "a class already a homeroom of another cohort is added anyway", OWNER, "            if (!existing || existing.cohortId !== cohortId) return reply(409,", "            if (false) return reply(409,"),
  one(30, "the shared workspace account can be made a coordinator", OWNER, '      const accountId = String(body.accountId || "");\n      if (!isCoordinatorAccountId(accountId)) return bad("BAGRUT_ACCOUNT_INVALID", "معرّف الحساب غير صالح.");\n      const account = await readTeacherAccount(container, accountId);\n      if (action === "add-coordinator") {', '      const accountId = String(body.accountId || "");\n      const account = await readTeacherAccount(container, accountId);\n      if (action === "add-coordinator") {'),
  one(31, "removing a homeroom leaves its pointer (the class stays bound)", OWNER, "        if (pointer && pointer.cohortId === cohortId) await deleteBlob(container, pointerName);\n", ""),
  one(32, "the module's capability enters the teaching presets", PRESETS, 'const BAGRUT = TEACHER_CAPABILITIES.filter(c => c.startsWith("bagrut."));', "const BAGRUT = [];")
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
process.on("exit", restoreAll);

const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const results = [];
for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
  for (const e of m.edits) if (!originals.has(e.file)) { const buf = readFileSync(path.join(root, e.file)); originals.set(e.file, { buf, hash: sha(buf) }); }
  // Apply every edit to the ORIGINAL text of its file (several edits on one file are applied in sequence).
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
      const failed = out.match(/FAIL\s+(\S+)\s+>\s+([^\n]+)/);
      verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
      killer = failed ? failed[1] + " > " + failed[2].trim() : "";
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
console.log("\nBGR2 scope: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

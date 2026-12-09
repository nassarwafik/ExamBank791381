#!/usr/bin/env node
// Tadris+ OS1 — mutation proof for «تعديل الطالب» from the owner's page and the homeroom teachers' new preset versions
// (docs/enterprise-owner-student-edit-os1.md): which student the owner may edit (that class's roster only), that the edit never moves
// the student, that the new password is applied and never recorded, the QA-7 stale guard, the published presets left unchanged and
// the new versions holding exactly the student care (never the permanent deletion), and the owner's form. Same engine and rules as
// scripts/mutate-p11a.mjs: every mutated file is restored byte-for-byte (sha256 verified), a timeout is not a kill.
// OS2 — the owner's later decision to give the homeroom teacher the permanent deletion (a new version of each preset): OS2-M*.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/owner-student-edit-os1.test.js", "src/owner/OwnerStudentEdit.os1.test.tsx", "api/tests/access-registry-p3a.test.js"];
const OC = "api/src/functions/owner-classes.js";
const MS = "api/src/functions/manage-students.js";
const PRESETS = "api/src/lib/access/presets.js";
const UI = "src/owner/OwnerClassRoster.tsx";

export const MUTANTS = [
  // ── which student the owner may edit ──
  { id: "OS1-M1", what: "the owner edits a student who is not on that class's roster", edits: [{ file: OC, find: "|| !onOwnerRoster(student, { ...classroom, classId })) return STUDENT_NOT_FOUND;", replace: ") return STUDENT_NOT_FOUND;" }] },
  { id: "OS1-M2", what: "a student of the class stamped with ANOTHER teacher counts as on its roster", edits: [{ file: OC, find: "  if (String(st.classId || \"\") === classId && ownerOfStudent(st, classroom) === classroom.ownerId) return true;", replace: "  if (String(st.classId || \"\") === classId) return true;" }] },
  { id: "OS1-M3", what: "a student ADDED to the class (P11-A) is not editable from it", edits: [{ file: OC, find: "  return isStudentSharedIn(st, classId);\n}", replace: "  return false;\n}" }] },
  { id: "OS1-M4", what: "a class in the body moves the student", edits: [{ file: OC, find: "{ newClassId: String(student.classId || \"\"), actor, rec: (_c, ev) => record(ev), obs }", replace: "{ newClassId: String(body.toClassId || student.classId || \"\"), actor, rec: (_c, ev) => record(ev), obs }" }] },
  // ── the password and the records ──
  { id: "OS1-M5", what: "the new password is dropped", edits: [{ file: OC, find: "password: passwordGiven ? body.password : \"\",", replace: "password: \"\"," }] },
  { id: "OS1-M6", what: "the owner's record carries the password", edits: [{ file: OC, find: "details: { accountId, classId, passwordChanged: passwordGiven } }", replace: "details: { accountId, classId, passwordChanged: passwordGiven, password: body.password } }" }] },
  { id: "OS1-M7", what: "the stale-form guard (QA-7) is not passed on", edits: [{ file: OC, find: "...(body.expectedProfileRevision !== undefined ? { expectedProfileRevision", replace: "...(false ? { expectedProfileRevision" }] },
  { id: "OS1-M8", what: "the shared edit writes before its stale check", edits: [
    { file: MS, find: "  if (profileStale(student, body)) return { status: 409, jsonBody: { ok: false, code: \"STUDENT_STALE\", error: STUDENT_STALE } };   // QA-7 (before anything is written)\n", replace: "" },
    { file: MS, find: "    if (profileStale(cur, body)) return { status: 409, jsonBody: { ok: false, code: \"STUDENT_STALE\", error: STUDENT_STALE } };   // QA-7 (under the lock)\n", replace: "" },
    { file: MS, find: "        if (profileStale(c, body)) throw new StudentActionError(409, STUDENT_STALE, \"STUDENT_STALE\");   // QA-7 (the committing version)\n", replace: "" }
  ] },
  // ── the presets ──
  { id: "OS1-M9", what: "the OS1 homeroom version (published) holds the permanent deletion", edits: [{ file: PRESETS, find: "const HOMEROOM_STUDENT_CARE = [...STUDENT_CARE, \"students.student.import\"];", replace: "const HOMEROOM_STUDENT_CARE = [...STUDENT_CARE, \"students.student.import\", \"students.student.delete\"];" }] },
  { id: "OS1-M10", what: "the new bagrut homeroom version lacks the student care", edits: [{ file: PRESETS, find: "capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, \"bagrut.grades.view\"", replace: "capabilities: [...BAGRUT_BASE, \"bagrut.grades.view\"" }] },
  { id: "OS1-M11", what: "the PUBLISHED bagrut homeroom version 2 is changed in place", edits: [{ file: PRESETS, find: "    capabilities: [...BAGRUT_BASE, \"bagrut.grades.view\", \"bagrut.grades.edit\", \"bagrut.history.view\", \"bagrut.reports.view\"] },", replace: "    capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, \"bagrut.grades.view\", \"bagrut.grades.edit\", \"bagrut.history.view\", \"bagrut.reports.view\"] }," }] },
  { id: "OS1-M12", what: "the new volunteer homeroom version lacks the student care", edits: [{ file: PRESETS, find: "capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, \"volunteer.center.view\"", replace: "capabilities: [...BAGRUT_BASE, \"volunteer.center.view\"" }] },
  // ── OS2: the permanent deletion for the homeroom teacher ──
  { id: "OS2-M1", what: "the new homeroom versions lack the permanent deletion", edits: [{ file: PRESETS, find: "const HOMEROOM_STUDENT_CARE_WITH_DELETE = [...HOMEROOM_STUDENT_CARE, \"students.student.delete\"];", replace: "const HOMEROOM_STUDENT_CARE_WITH_DELETE = [...HOMEROOM_STUDENT_CARE];" }] },
  { id: "OS2-M2", what: "the PUBLISHED OS1 bagrut homeroom version (3) gains the deletion in place", edits: [{ file: PRESETS, find: "capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, \"bagrut.grades.view\"", replace: "capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE_WITH_DELETE, \"bagrut.grades.view\"" }] },
  { id: "OS2-M3", what: "the new volunteer homeroom version (3) lacks the deletion", edits: [{ file: PRESETS, find: "capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE_WITH_DELETE, \"volunteer.center.view\"", replace: "capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, \"volunteer.center.view\"" }] },
  { id: "OS2-M4", what: "D18 broken for the teaching presets: full-teaching v2 gains the deletion", edits: [{ file: PRESETS, find: "const NOT_IN_TEACHING_V2 = new Set([\"students.student.delete\", ...BAGRUT, ...VOLUNTEER]);", replace: "const NOT_IN_TEACHING_V2 = new Set([...BAGRUT, ...VOLUNTEER]);" }] },
  // ── the owner's form ──
  { id: "OS1-M13", what: "the form does not send the revision it opened with", edits: [{ file: UI, find: "...(typeof student.profileRevision === \"number\" ? { expectedProfileRevision", replace: "...(false ? { expectedProfileRevision" }] },
  { id: "OS1-M14", what: "the form sends an empty password (or none when typed)", edits: [{ file: UI, find: "...(password ? { password } : {}),", replace: "password: \"\"," }] },
  { id: "OS1-M15", what: "the form sends an identity that is not 9 digits", edits: [{ file: UI, find: "    if (!/^\\d{9}$/.test(identity)) {", replace: "    if (false) {" }] }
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
console.log("\nOS1 + OS2: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

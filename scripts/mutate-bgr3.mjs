#!/usr/bin/env node
// BGR3 — «بجروتي+»: mutation proof for the students' records, the change log with revert, a cohort's rules and the role of each
// route (GRADING, DURABILITY and AUTHORITY invariants, AGENTS.md §9; design record docs/enterprise-bagrut-bgr-plan.md §4.6, §17).
// Each mutant plants ONE defect and runs the phase's test file and the scope test. Same engine and rules as scripts/mutate-trial.mjs
// (byte-for-byte, hash-verified restore after every mutant).
//
//   node scripts/mutate-bgr3.mjs            # the whole campaign
//   node scripts/mutate-bgr3.mjs BGR3-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-records-bgr3.test.js", "api/tests/bagrut-scope-bgr2.test.js"];
const RECORDS = "api/src/lib/bagrut/records.js";
const RULESETS = "api/src/lib/bagrut/rulesets.js";
const SCOPE = "api/src/lib/bagrut/scope.js";
const R_RECORDS = "api/src/functions/bagrut-records.js";
const R_HISTORY = "api/src/functions/bagrut-history.js";
const R_RULES = "api/src/functions/bagrut-rules.js";
const PRESETS = "api/src/lib/access/presets.js";
const ROUTES = "api/src/lib/access/route-capabilities.js";
const one = (id, what, file, find, replace) => ({ id: "BGR3-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // «Every grade write records an audit event», before it happens.
  one(1, "a grade is written with no change document", RECORDS, "    for (const d of docs) { await (deps.writeChange || storage.uploadJsonConditional)(container, changeName(cohortId, d.key), d, null); written.push(d); }\n", ""),
  one(2, "a grade is written with no platform audit event", RECORDS, "    await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, event);\n", ""),
  one(3, "a failed record of the change does not stop the write", RECORDS, '    await voidAll("not-recorded");\n    throw new RecordError(503, "AUDIT_UNAVAILABLE", { cause: String(e && e.message || "") });', '    await voidAll("not-recorded");'),
  one(4, "a stale client revision is accepted", RECORDS, '  if (!Number.isInteger(expectedRev) || expectedRev !== record.rev) return { ok: false, code: "BAGRUT_STALE", rev: record.rev };\n', ""),
  one(5, "the record is written unconditionally (a lost update)", RECORDS, "  try { await storage.uploadJsonConditional(container, recordName(cohortId, studentId), next, etag); } catch (e) {", "  try { await storage.uploadJson(container, recordName(cohortId, studentId), next); } catch (e) {"),
  one(6, "an entry the engine cannot read is stored", RECORDS, '    // The ENGINE reads the questionnaire as it would stand: anything it cannot read with certainty is refused, never stored.\n    if (engine.readQuestionnaire(compiled, key, { [key]: attempts }).state === "invalid") throw new RecordError(400, "BAGRUT_GRADE_INVALID");\n', ""),
  one(7, "deleting a grade removes the attempt from the record", RECORDS, "      after = { ...before, deleted: true, deletedAt: ctx.iso, deletedBy: ctx.actor };", "      after = null;"),
  one(8, "a revert overwrites a value edited after the change", RECORDS, '  if (!same(current, change.after)) throw new RecordError(409, "BAGRUT_CHANGED_SINCE");\n', ""),
  one(9, "a change that never applied can be reverted", RECORDS, '  if (!record.changeKeys.includes(key)) throw new RecordError(404, "BAGRUT_CHANGE_NOT_FOUND");   // recorded, but it never applied\n', ""),
  one(10, "a change that lost the write race is not marked void", RECORDS, '    await voidAll("stale");\n', ""),
  one(11, "the platform audit event carries the grade values", RECORDS, "changes: docs.map(d => ({ changeId: d.changeId, kind: d.kind, questionnaire: d.questionnaire }))", "changes: docs"),
  one(12, "the change document does not keep the value it replaced", RECORDS, "attemptId: (after || before).attemptId, before, after };", "attemptId: (after || before).attemptId, before: null, after };"),
  one(13, "a questionnaire outside the cohort's rules is accepted", RECORDS, 'op.target === "grade")) {\n    const key = String(op.questionnaire || "");\n    if (!compiled.questionnaire.has(key)) throw new RecordError(400, "BAGRUT_QUESTIONNAIRE_UNKNOWN");\n', 'op.target === "grade")) {\n    const key = String(op.questionnaire || "");\n    if (!compiled.questionnaire.has(key)) return null;\n'),
  one(14, "a homeroom teacher's change log shows other classes", RECORDS, "    if (studentIds && !studentIds.has(d.studentId)) continue;\n", ""),
  one(15, "saving the same value again records a change", RECORDS, "      if (before && same({ status: before.status, exam: before.exam, magen: before.magen, sessionId: before.sessionId }, fields)) return null;\n", ""),
  one(16, "a change of a student who is no longer in the scope can be reverted", R_HISTORY, "    if (!change || !(await readScopeStudent(container, scope, change.studentId, deps))) return reply(404,", "    if (!change) return reply(404,"),
  // Rules are data: published sets are frozen.
  one(17, "a published rule set can be edited", RULESETS, '  if (value.state !== "draft") throw new RulesError(409, "BAGRUT_RULESET_PUBLISHED");\n', ""),
  one(18, "a rule set with unconfirmed facts is published", RULESETS, '    if (checked.unconfirmed.length) throw new RulesError(409, "BAGRUT_RULES_UNCONFIRMED", { problems: checked.unconfirmed });\n', ""),
  one(19, "a rule set with an error is stored", RULESETS, '  if (checked.errors.length) throw new RulesError(400, "BAGRUT_RULES_INVALID", { problems: checked.errors });\n  const doc = await mutateDraft(', "  const doc = await mutateDraft("),
  one(20, "a draft can be activated", RULESETS, '  if (doc.state !== "published") throw new RulesError(409, "BAGRUT_RULESET_NOT_PUBLISHED");\n', ""),
  one(21, "a stale settings revision is accepted", RULESETS, '    if (base.rev !== expectedRev) throw new RulesError(409, "BAGRUT_STALE", { rev: base.rev });\n', ""),
  one(22, "a stale draft revision is accepted", RULESETS, '  if (value.rev !== expectedRev) throw new RulesError(409, "BAGRUT_STALE", { rev: value.rev });\n', ""),
  one(23, "an exam date that is not a calendar day is accepted", RULESETS, '      if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z")) || !questionnaire', "      if (!questionnaire"),
  one(24, "an exam of a questionnaire outside the active rules is accepted", RULESETS, " || (compiled && !compiled.questionnaire.has(questionnaire))) throw new RulesError(400, \"BAGRUT_SESSIONS_INVALID\");\n      return { questionnaire, date };", ") throw new RulesError(400, \"BAGRUT_SESSIONS_INVALID\");\n      return { questionnaire, date };"),
  // The role of each route.
  one(25, "a save reaches a student outside the caller's scope", R_RECORDS, '        if (!(await readScopeStudent(container, scope, studentId, deps))) { results.push({ studentId, ok: false, code: "BAGRUT_NOT_FOUND" }); continue; }\n', ""),
  one(26, "a homeroom teacher can delete a grade", R_RECORDS, 'scope: sensitive ? "layer" : String(body.scope || "")', 'scope: String(body.scope || "")'),
  one(27, "deleting a grade needs no recent second factor", R_RECORDS, "...(sensitive ? { window: SENSITIVE_WINDOW_MS } : {}) });", "});"),
  one(28, "a save may carry a delete or a restore", R_RECORDS, 'const SAVE_OPS = new Set(["grade.set", "estimate.set", "note.set", "plan.set"]);', 'const SAVE_OPS = new Set(["grade.set", "estimate.set", "note.set", "plan.set", "grade.delete", "restore"]);'),
  one(29, "a homeroom teacher can revert a change", R_HISTORY, 'const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, { container, nowMs, deps, window: SENSITIVE_WINDOW_MS });', 'const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(body.scope || "layer"), classId: String(body.classId || "") }, { container, nowMs, deps, window: SENSITIVE_WINDOW_MS });'),
  one(30, "reverting needs no recent second factor", R_HISTORY, 'scope: "layer" }, { container, nowMs, deps, window: SENSITIVE_WINDOW_MS });', 'scope: "layer" }, { container, nowMs, deps });'),
  one(31, "a homeroom teacher can change the rules", R_RULES, 'const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, {', 'const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(body.scope || "layer"), classId: String(body.classId || "") }, {'),
  one(32, "publishing and activating need no recent second factor", R_RULES, "...(SENSITIVE.has(action) ? { window: SENSITIVE_WINDOW_MS } : {}) });", "});"),
  one(33, "a rules change goes on when its audit record cannot be written", R_RULES, '      try { await record(details); } catch { return reply(503, { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة." }); }', "      try { await record(details); } catch { /* ignored */ }"),
  one(34, "a refused rules change is left in the log as if it happened", R_RULES, "    if (notApplied) { try { await notApplied(String((e && e.code) || \"error\")); } catch { /* best effort */ } }\n", ""),
  one(35, "the list of a layer carries the identity number", SCOPE, 'return { userId: String(student.userId || ""), displayName: String(student.displayName || ""), classId };', 'return { userId: String(student.userId || ""), displayName: String(student.displayName || ""), classId, identityNumber: String(student.identityNumber || "") };'),
  one(36, "the card of a student outside the scope is served", SCOPE, "  return classId ? { student, classId } : null;", "  return { student, classId: classId || scope.classIds[0] };"),
  one(37, "the homeroom preset can delete grades", PRESETS, 'capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.history.view"] }', 'capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.grades.delete", "bagrut.history.view"] }'),
  one(38, "deleting a grade asks only the edit capability", ROUTES, '"delete-grade": "bagrut.grades.delete"', '"delete-grade": "bagrut.grades.edit"'),
  one(39, "reverting asks only the history-view capability", ROUTES, 'revert: "bagrut.history.revert", "*": "bagrut.history.revert"', 'revert: "bagrut.history.view", "*": "bagrut.history.revert"'),
  one(40, "publishing rules asks only the view capability", ROUTES, 'publish: "bagrut.rules.manage"', 'publish: "bagrut.grades.view"')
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
console.log("\nBGR3 records: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

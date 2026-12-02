#!/usr/bin/env node
// BGR1 — «بجروتي+»: mutation proof for the calculation engine (a GRADING invariant, AGENTS.md §9; design record
// docs/enterprise-bagrut-bgr-plan.md §5): a missing component is never a zero, rounding is half up, the pass mark, the retake policy,
// deleted / unreadable / exempt attempts, the magen formula, the required-grade search, the rule set's validation, the certificate
// status and the seed weights. Each mutant plants ONE defect in the TypeScript source and runs the engine's own tests (never the
// drift guard: a mutant must be killed by a test of behaviour). Same engine and rules as scripts/mutate-trial.mjs (byte-for-byte,
// hash-verified restore after every mutant).
//
//   node scripts/mutate-bgr1.mjs            # the whole campaign
//   node scripts/mutate-bgr1.mjs BGR1-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrut/engine/engine.bgr1.test.ts", "src/bagrut/engine/fixture.bgr1.test.ts"];
const GRADES = "src/bagrut/engine/grades.ts";
const REQUIRED = "src/bagrut/engine/required.ts";
const RULES = "src/bagrut/engine/rules.ts";
const CERTIFICATE = "src/bagrut/engine/certificate.ts";
const SEED = "src/bagrut/seedRuleSet.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR1-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a missing component counts as zero (the subject gets a final)", GRADES, ': missing.length ? "incomplete" : "final";', ': "final";'),
  one(2, "rounding truncates instead of half up", GRADES, "const shifted = numerator + denominator / 2;", "const shifted = numerator;"),
  one(3, "the pass mark itself fails", GRADES, "final >= c.rules.passMark", "final > c.rules.passMark"),
  one(4, "the LOWEST attempt counts", GRADES, "reading.milli > counted.milli", "reading.milli < counted.milli"),
  one(5, "a deleted attempt is read", GRADES, "    if (a.deleted === true) continue;\n", ""),
  one(6, "an exemption is treated as merely missing", GRADES, '  if (statuses.has("exempt")) return { ...base, state: "needsDecision", flags };\n', ""),
  one(7, "a grade above 100 is accepted", GRADES, "v >= 0 && v <= 100;", "v >= 0 && v <= 1000;"),
  one(8, "a magen without an exam counts as the grade", GRADES, 'return { kind: "pendingExam", magen, ratioPermille: ratio };', 'return { kind: "grade", milli: magen * MILLI };'),
  one(9, "the magen ratio is applied to the exam", GRADES, "(PERMILLE - ratioPermille) * exam + ratioPermille * magen", "ratioPermille * exam + (PERMILLE - ratioPermille) * magen"),
  one(10, "the per-session magen ratio is ignored", GRADES, "  if (sessionId && bySession && Object.prototype.hasOwnProperty.call(bySession, sessionId)) return bySession[sessionId];\n", ""),
  one(11, "questionnaire rounding is ignored", GRADES, 'return c.rules.questionnaireRounding === "halfUp" ? roundHalfUp(milli, MILLI) * MILLI : milli;', "return milli;"),
  one(12, "an assumed grade replaces a recorded one", GRADES, "  if (counted) return { ...base, state: \"counted\"", "  if (counted && assumed === undefined) return { ...base, state: \"counted\""),
  one(13, "a built-on subject takes the UNROUNDED final", GRADES, "gradeMilli: source.final * MILLI, assumed: source.hypothetical", "gradeMilli: source.weightedSoFarMicro / PERMILLE, assumed: source.hypothetical"),
  one(14, "an unreadable attempt is silently skipped", GRADES, '    if (reading.kind === "invalid") return { ...base, state: "invalid", flags: [] };\n', '    if (reading.kind === "invalid") continue;\n'),
  one(15, "the «latest» retake policy is ignored", GRADES, 'c.rules.retakePolicy === "latest" || ', ""),
  one(16, "a value typed next to a non-graded status is accepted", GRADES, '  if (exam !== null) return { kind: "invalid" };\n', ""),
  one(17, "with a recorded magen the assumed grade is not combined with it", GRADES, "const milli = pending ? combineExamAndMagen(c, assumed, pending.magen, pending.ratioPermille) : assumed * MILLI;", "const milli = assumed * MILLI;"),
  one(18, "the required-grade search skips 0 («guaranteed» is lost)", REQUIRED, "for (let x = 0; x <= 100; x++) {", "for (let x = 1; x <= 100; x++) {"),
  one(19, "the required grade must EXCEED the target", REQUIRED, "if (finalWith(x) >= target) return", "if (finalWith(x) > target) return"),
  one(20, "the required-grade search stops at 99", REQUIRED, "for (let x = 0; x <= 100; x++) {", "for (let x = 0; x < 100; x++) {"),
  one(21, "the default target is not the rule set's pass mark", REQUIRED, "options.target ?? c.rules.passMark", "options.target ?? 50"),
  one(22, "the unknown is reported as the grade although the magen is recorded", REQUIRED, 'variable: part.pendingMagen ? "exam" : "grade"', 'variable: "grade"'),
  one(23, "a finished subject reports the target as reached", REQUIRED, "reached: base.final >= target", "reached: true"),
  one(24, "weights that do not add up are accepted", RULES, '    if (sum !== PERMILLE) err("WEIGHTS_SUM", p + ".components");\n', ""),
  one(25, "a rule set with errors still compiles", RULES, "  if (errors.length) throw new RuleSetError(errors);\n", ""),
  one(26, "a cycle between subjects is accepted", RULES, '    if (cyclic(id)) err("SUBJECT_CYCLE", "subjects." + id);\n', ""),
  one(27, "an unknown questionnaire in a subject is accepted", RULES, '      if (byQuestionnaire && !(typeof c.questionnaire === "string" && questionnaires.has(c.questionnaire))) err("UNKNOWN_QUESTIONNAIRE", cp + ".questionnaire");\n', ""),
  one(28, "a failed requirement is not «impossible»", CERTIFICATE, 'reasons.some(r => r.kind === "slotUnreachable") ? "impossible"', 'false ? "impossible"'),
  one(29, "two levels of one requirement both count their units", CERTIFICATE, 'if (s.standing === "passed") groupEarned = Math.max(groupEarned, units);', 'if (s.standing === "passed") groupEarned += units;'),
  one(30, "the school-assessed items are not required", CERTIFICATE, '  for (const item of eligibility.schoolItems) if (!plan.schoolItemsDone.includes(item.itemId)) reasons.push({ kind: "schoolItemMissing", itemId: item.itemId });\n', ""),
  one(31, "units the rule set does not state count as zero, silently", CERTIFICATE, 'if (units === null) { reasons.push({ kind: "unitsUnknown", subjectId: s.subjectId }); continue; }', "if (units === null) continue;"),
  one(32, "a suspected component is not a risk", CERTIFICATE, 'part.flags.includes("blocked") || part.flags.includes("suspected")', 'part.flags.includes("blocked")'),
  one(33, "eligible although something is missing", CERTIFICATE, ': !reasons.length ? "eligible"', ': true ? "eligible"'),
  one(34, "an exemption or an unreadable record does not stop the status", CERTIFICATE, ': reasons.some(r => UNDECIDED.has(r.kind)) ? "needs_decision"', ': false ? "needs_decision"'),
  one(35, "a requirement nobody took is not reported", CERTIFICATE, 'if (!taken.length) { reasons.push({ kind: "slotNotChosen", slotId: slot.slotId }); continue; }', "if (!taken.length) continue;"),
  one(36, "a disagreeing manual estimate raises no flag", CERTIFICATE, "return !CONSISTENT[estimate].includes(status);", "return false;"),
  one(37, "the seed's History weights are not the owner's 35 / 35 / 30", SEED, '["history.ext1", 350], ["history.ext2", 350], ["history.alt", 300]', '["history.ext1", 1], ["history.ext2", 699], ["history.alt", 300]'),
  one(38, "the seed's pass mark is not 55", SEED, "  passMark: 55,", "  passMark: 56,"),
  one(39, "a seed weight of a subject outside the owner's decisions drifts (Mathematics 5 units)", SEED, '["math.35581", 600], ["math.35582", 400]', '["math.35581", 400], ["math.35582", 600]')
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
console.log("\nBGR1 engine: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

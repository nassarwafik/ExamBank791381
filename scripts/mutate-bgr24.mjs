#!/usr/bin/env node
// BGR24 — «بجروتي+»: mutation proof for the activation impact preview (AUTHORITY invariants, AGENTS.md §9 and §10; design record
// docs/enterprise-bagrut-bgr-plan.md §38). What is mutated: that each student's status is computed under BOTH sets and only a
// difference is listed and counted; that a deleted attempt, a known questionnaire, a known subject or track and a dated exam of a
// known questionnaire are not reported; that the preview is a READING (never recorded, never an activation) of a candidate that
// compiles; and that the screen reads the effect before its confirmation and still lets the coordinator decide when it cannot.
// Each mutant plants ONE defect and runs the phase's test files. Same engine and rules as scripts/mutate-bgr22.mjs.
//
//   node scripts/mutate-bgr24.mjs             # the whole campaign
//   node scripts/mutate-bgr24.mjs BGR24-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/bagrut-impact-bgr24.test.js", "src/bagrutScreens/bagrut.screens.bgr5.test.tsx"];
const LIB = "api/src/lib/bagrut/impact.js";
const ROUTE = "api/src/functions/bagrut-rules.js";
const UI = "src/bagrutScreens/BagrutRules.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR24-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // Both sets, and only a difference.
  one(1, "the status «before» is read under the candidate too (nothing ever changes)", LIB,
    "const from = current ? studentResults(current, record).certificate.status : null;", "const from = studentResults(candidate, record).certificate.status;"),
  one(2, "the students whose status is the SAME are listed", LIB, "if (from !== to) {", "if (from === to) {"),
  one(3, "a transition is counted backwards", LIB, "countBy(pairs, from + \">\" + to);", "countBy(pairs, to + \">\" + from);"),
  one(4, "the students behind the counts are cut to one", LIB, "if (changed.length < MAX_CHANGED)", "if (changed.length < 1)"),
  // What the candidate does not know — and only that.
  one(5, "a deleted attempt is counted as a grade that would not count", LIB, "if (liveAttempt(attempts) && !candidate.questionnaire.has(key))", "if (!candidate.questionnaire.has(key))"),
  one(6, "the questionnaires the candidate KNOWS are reported", LIB, "if (liveAttempt(attempts) && !candidate.questionnaire.has(key))", "if (liveAttempt(attempts) && candidate.questionnaire.has(key))"),
  one(7, "the subjects the candidate KNOWS are reported", LIB, "if (!candidate.subject.has(subjectId)) countBy(subjects", "if (candidate.subject.has(subjectId)) countBy(subjects"),
  one(8, "an unknown track is never reported", LIB, "&& !candidate.track.has(record.plan.trackId)) countBy(tracks", "&& false) countBy(tracks"),
  one(9, "the exam dates of known questionnaires are reported", LIB, "if (!candidate.questionnaire.has(exam.questionnaire)) exams.push", "if (candidate.questionnaire.has(exam.questionnaire)) exams.push"),
  // A reading of a candidate that compiles.
  one(10, "the preview is handled as a write: recorded, then the set is ACTIVATED", ROUTE, "if (action === \"impact\") {", "if (action === \"impact\" && false) {"),
  one(11, "a candidate that does not compile is a 503 instead of the 400", ROUTE,
    "try { candidate = engine.compileRuleSet(doc.rules); } catch { return reply(400, { ok: false, code: \"BAGRUT_RULES_INVALID\", error: MESSAGES.BAGRUT_RULES_INVALID }); }", "candidate = engine.compileRuleSet(doc.rules);"),
  // The screen.
  one(12, "the confirmation never reads the effect", UI, "try { effect = impactText((await run(() => bagrutApi.impact(token, cohortId, set.ruleSetId))).impact); } catch (e) {", "try { effect = \"\"; } catch (e) {"),
  one(13, "an effect that cannot be read stops the activation", UI, "effect = \"تعذّر حساب أثر التفعيل على الطلاب.\";", "throw e;")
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
  console.log("\nBGR24 activation impact: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}

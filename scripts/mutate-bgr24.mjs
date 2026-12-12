#!/usr/bin/env node
// BGR24 — «بجروتي+»: mutation proof for the activation impact preview (AUTHORITY invariants, AGENTS.md §9 and §10; design record
// docs/enterprise-bagrut-bgr-plan.md §38). What is mutated: that each student's status is computed under BOTH sets and only a
// difference is listed and counted; that a deleted attempt, a known questionnaire, a known subject or track and a dated exam of a
// known questionnaire are not reported; that the preview is a READING (never recorded, never an activation) of a candidate that
// compiles; and that the screen reads the effect before its confirmation and still lets the coordinator decide when it cannot.
// Each mutant plants ONE defect and runs the phase's test files.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr24.mjs             # the whole campaign
//   node scripts/mutate-bgr24.mjs BGR24-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";   // BGR27: baseline first, sha256 restore, ledger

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

if (isMain(import.meta.url)) runCampaign({ name: "bgr24", title: "BGR24 activation impact", tests: TESTS, mutants: MUTANTS });

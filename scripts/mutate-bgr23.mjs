#!/usr/bin/env node
// BGR23 — «بجروتي+»: mutation proof for the school's calendar day and the unsaved-grades guard (design record
// docs/enterprise-bagrut-bgr-plan.md §37). What is mutated: that «today» — which decides which exams are still ahead — is the school's
// day (Asia/Jerusalem) in the helper and in each of the three routes that use it (the staff's reports, the owner's report, the
// student's card); and that closing the tab asks first exactly while a typed grade is unsaved. Each mutant plants ONE defect and runs
// the phase's test files.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr23.mjs             # the whole campaign
//   node scripts/mutate-bgr23.mjs BGR23-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";   // BGR27: baseline first, sha256 restore, ledger

const TESTS = ["api/tests/bagrut-reports-bgr7.test.js", "api/tests/student-bagrut-bgr6.test.js", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx"];
const UTC_DAY = "new Date(nowMs).toISOString().slice(0, 10)";
const one = (id, what, file, find, replace) => ({ id: "BGR23-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the helper answers the UTC day", "api/src/lib/bagrut/clock.js", "const schoolToday = nowMs => todayLocal(nowMs);", "const schoolToday = nowMs => " + UTC_DAY + ";"),
  one(2, "the staff's reports use the UTC day", "api/src/functions/bagrut-reports.js", "const today = schoolToday(nowMs);", "const today = " + UTC_DAY + ";"),
  one(3, "the student's card uses the UTC day", "api/src/functions/student-bagrut.js", "today: schoolToday(nowMs) });", "today: " + UTC_DAY + " });"),
  one(4, "the owner's report uses the UTC day", "api/src/functions/owner-bagrut.js", "today: schoolToday(nowMs) });", "today: " + UTC_DAY + " });"),
  one(5, "closing the tab never asks", "src/bagrutScreens/BagrutPage.tsx", "    window.addEventListener(\"beforeunload\", warn);\n", ""),
  one(6, "closing the tab always asks, even with nothing typed or after the save", "src/bagrutScreens/BagrutPage.tsx", "const unsaved = Object.keys(drafts).length > 0;", "const unsaved = true;"),
  one(7, "the guard sets the legacy return value only (no preventDefault)", "src/bagrutScreens/BagrutPage.tsx", "const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = \"\"; };", "const warn = (e: BeforeUnloadEvent) => { e.returnValue = \"\"; };")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr23", title: "BGR23 school day and unsaved grades", tests: TESTS, mutants: MUTANTS });

#!/usr/bin/env node
// BGR21 — «بجروتي+»: mutation proof for the import applied in SLICES (DURABILITY and AUTHORITY invariants, AGENTS.md §9 and §10; design
// record docs/enterprise-bagrut-bgr-plan.md §35). What is mutated: that a slice stops at its count and at its time budget, before a
// student; that a batch is «applied» only when nothing remains; that a student still changing under the import is counted as remaining;
// that the ledger is written while the slice runs and when it fails; that the browser asks again only while lines remain and the last
// slice made progress; and that a save's change documents are written a bounded number at a time with every written one voided on a
// failure. Each mutant plants ONE defect and runs the phase's test files.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr21.mjs             # the whole campaign
//   node scripts/mutate-bgr21.mjs BGR21-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";   // BGR27: baseline first, sha256 restore, ledger

const TESTS = ["api/tests/bagrut-import-slices-bgr21.test.js", "api/tests/bagrut-import-bgr4.test.js", "api/tests/bagrut-records-bgr3.test.js", "src/bagrutScreens/bagrut.screens.bgr5.test.tsx"];
const LIB = "api/src/lib/bagrut/import.js";
const RECORDS = "api/src/lib/bagrut/records.js";
const UI = "src/bagrutScreens/BagrutImport.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR21-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // A slice stops before a student, at its count and at its time budget.
  one(1, "a slice ignores its student count", LIB, "if (worked >= maxStudents || clock() - startedAt >= budgetMs)", "if (clock() - startedAt >= budgetMs)"),
  one(2, "a slice ignores its time budget", LIB, "if (worked >= maxStudents || clock() - startedAt >= budgetMs)", "if (worked >= maxStudents)"),
  one(3, "the time budget is never read again after the start (one clock reading)", LIB, "clock() - startedAt >= budgetMs) { remaining++;", "startedAt - startedAt >= budgetMs) { remaining++;"),
  // «applied» only when nothing remains; a student still changing is remaining.
  one(4, "the batch is marked applied while lines remain", LIB, "pending === 0 && remaining === 0) batch =", "pending === 0) batch ="),
  one(5, "a student still changing under the import is not counted as remaining", LIB, "summary.skipped++; pending++; remaining++; continue;", "summary.skipped++; pending++; continue;"),
  one(6, "the answer says nothing remains", LIB, "students: summary, changes, remaining, progressed };", "students: summary, changes, remaining: 0, progressed };"),
  // The ledger is written while the slice runs, and when it fails.
  one(7, "the ledger is written only at the end of the slice", LIB, "      if (Object.keys(ledger).length >= LEDGER_FLUSH_EVERY) await flush();\n", ""),
  one(8, "a failed slice does not write its ledger", LIB, "    try { await flush(); } catch { /* the first failure is the one reported */ }\n", ""),
  // The browser asks again only while lines remain and progress is made.
  one(9, "the screen asks once and stops", UI, "r.status !== \"applied\" && r.remaining > 0 && r.progressed > 0 && slice < MAX_SLICES", "false"),
  one(10, "the screen does not refresh what it shows after a failed slice that wrote", UI, "      if (wrote) { setNonce(n => n + 1); onChanged(); }", "      void wrote;"),
  // A save's change documents: bounded, and every written one voided on a failure.
  one(11, "the change documents are written all at once, and a failure is reported before the writes in flight finish", RECORDS,
    "await storage.mapConcurrent(docs, storage.getReadConcurrency(), async d => {", "await Promise.all(docs.map(async d => {"),
  one(12, "the change documents are written one at a time", RECORDS, "await storage.mapConcurrent(docs, storage.getReadConcurrency(), async d => {", "await storage.mapConcurrent(docs, 1, async d => {")
];
// M11 changes the call's shape: the closing parenthesis of mapConcurrent(…) becomes the one of Promise.all(docs.map(…)).
MUTANTS[10].edits.push({ file: RECORDS, find: "written.push(d); });", replace: "written.push(d); }));" });

if (isMain(import.meta.url)) runCampaign({ name: "bgr21", title: "BGR21 slices", tests: TESTS, mutants: MUTANTS });

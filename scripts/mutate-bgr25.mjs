#!/usr/bin/env node
// BGR25 — «بجروتي+»: mutation proof for the module's first screen on a large platform (AUTHORITY and reliability invariants, AGENTS.md
// §9 and §10; design record docs/enterprise-bagrut-bgr-plan.md §39). What is mutated: that the homerooms are asked a bounded number at a
// time; that the class decides before the pointer is read; that each answer lands under its own cohort; that a storage error is never
// a shorter list; and that the measure counts what it says.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr25.mjs             # the whole campaign
//   node scripts/mutate-bgr25.mjs BGR25-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";   // BGR27: baseline first, sha256 restore, ledger

const TESTS = ["api/tests/bagrut-scope-boot-bgr25.test.js", "api/tests/bagrut-scope-bgr2.test.js"];
const LIB = "api/src/lib/bagrut/scope.js";
const one = (id, what, file, find, replace) => ({ id: "BGR25-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the homerooms are asked one after another again", LIB, "const owned = await storage.mapConcurrent(checks, storage.getReadConcurrency(),", "const owned = await storage.mapConcurrent(checks, 1,"),
  one(2, "the pointer is read before the class decides (for every homeroom)", LIB,
    "return ownsClassroom(classroom, classId, account) && await isHomeroomOf(container, cohort, classId, deps) ?", "return await isHomeroomOf(container, cohort, classId, deps) && ownsClassroom(classroom, classId, account) ?"),
  one(3, "an answer lands under the wrong cohort (the index restarts in every cohort)", LIB, "if (owned[at]) entry.homerooms.push(owned[at]);", "if (owned[i]) entry.homerooms.push(owned[i]);"),
  one(4, "a class that cannot be read is skipped instead of failing the answer", LIB,
    "const classroom = await dl(container, CLASS_PREFIX + classId + \".json\");\n    return ownsClassroom", "const classroom = await dl(container, CLASS_PREFIX + classId + \".json\").catch(() => null);\n    return ownsClassroom"),
  one(5, "the measure counts the cohorts as homerooms", LIB, "measure: { cohorts: cohorts.length, homerooms: checks.length }", "measure: { cohorts: cohorts.length, homerooms: cohorts.length }"),
  one(6, "the second factor's state is never read for a coordinator", LIB, "const mfa = cohorts.some(cohort => isCoordinatorOf(cohort, account) || isPrincipalOf(cohort, account) || subjectTeacherOf(cohort, account)) ? await readTeacherMfa(container, account, deps) : null;", "const mfa = null;")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr25", title: "BGR25 first screen", tests: TESTS, mutants: MUTANTS });

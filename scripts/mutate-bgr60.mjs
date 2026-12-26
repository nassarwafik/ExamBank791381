#!/usr/bin/env node
// BGR60 — «بجروتي+»: mutation proof for the final review's server changes (design record docs/enterprise-bagrut-bgr-plan.md §71). What is
// mutated: that a list of students never says who entered a grade; that a class saved together stays bounded, keeps every answer in its
// place and the order of one student's saves.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr60.mjs             # the whole campaign
//   node scripts/mutate-bgr60.mjs BGR60-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-review-bgr60.test.js", "src/bagrutScreens/bagrut.review.bgr60.test.tsx"];
const TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const ROUTE = "api/src/functions/bagrut-records.js", RECORDS = "api/src/lib/bagrut/records.js", SUBJECT = "api/src/lib/bagrut/subject-scope.js";
const one = (id, what, file, find, replace) => ({ id: "BGR60-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a list says who entered each grade", ROUTE, "s.record = { ...seen, grades: listedGrades(seen.grades) };", "s.record = seen;"),
  one(2, "a subject teacher reads who entered a grade", SUBJECT, "grades: listedGrades(grades) }", "grades }"),
  one(3, "the listed attempt keeps everything stored", RECORDS, "const listedAttempt = a => ({ attemptId", "const listedAttempt = a => ({ ...a, attemptId"),
  one(4, "the listed attempt loses its grade", RECORDS, "exam: a.exam ?? null, magen: a.magen ?? null, sessionId: a.sessionId ?? null });", "exam: null, magen: a.magen ?? null, sessionId: a.sessionId ?? null });"),
  one(5, "the student's card loses who entered a grade", ROUTE, "record: visibleRecord(record), results", "record: { ...visibleRecord(record), grades: listedGrades(visibleRecord(record).grades) }, results"),
  one(6, "a class is saved without a bound", ROUTE, "mapConcurrent(students, SAVES_AT_ONCE,", "mapConcurrent(students, students.length,"),
  one(7, "a class is saved one student after another", ROUTE, "mapConcurrent(students, SAVES_AT_ONCE,", "mapConcurrent(students, 1,"),
  one(8, "two saves of one student race", ROUTE, "(turns.get(studentId) || Promise.resolve()).then(run)", "run()"),
  one(9, "a refused student stops the class", ROUTE, "        return { studentId, ok: false, code: e.code };\n      }", "        throw e;\n      }"),
  one(10, "a student outside the scope is saved", ROUTE, 'if (!found) return { studentId, ok: false, code: "BAGRUT_NOT_FOUND" };', ""),
  one(11, "a log that is down is a refused student, and the rest go on", ROUTE, "if (!(e instanceof RecordError) || e.status >= 500) throw e;\n        return", "if (!(e instanceof RecordError)) throw e;\n        return"),
  one(12, "a save that failed lets the same student's next one run", ROUTE, "turns.set(studentId, next); return next;", "turns.set(studentId, next.catch(() => {})); return next;"),
  one(13, "a student in two classes is sent twice", TABLE, "return [...each.values()].map(s =>", "return homerooms.flatMap(h => h.students).map(s =>")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr60", title: "BGR60 the final review", tests: TESTS, mutants: MUTANTS });

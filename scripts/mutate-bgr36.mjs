#!/usr/bin/env node
// BGR36 — «بجروتي+»: mutation proof for the subject teacher (design record docs/enterprise-bagrut-bgr-plan.md §50). What is mutated: the
// scope authority (only the records route asks for it; a subject teacher of THAT layer; his second factor; an archived layer not written),
// what he reads (his questionnaires, through the subjects his are made of; his grades only, deleted attempts left out; no card), what he
// writes (every op a grade of his), the owner's assignment (known subjects, the cohort's list understood, archived, deletion, removal) and
// the screens (his entry, no roster read, a grade 0–100). The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr36.mjs             # the whole campaign
//   node scripts/mutate-bgr36.mjs BGR36-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-subject-bgr36.test.js", "src/bagrutScreens/bagrut.subject.bgr36.test.tsx", "src/bagrutScreens/bagrutSubject.bgr36.test.ts"];
const SCOPE = "api/src/lib/bagrut/scope.js", LIB = "api/src/lib/bagrut/subject-scope.js", ROUTE = "api/src/functions/bagrut-records.js", OWNER = "api/src/functions/owner-bagrut.js";
const one = (id, what, file, find, replace) => ({ id: "BGR36-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "any route reads the subject scope", SCOPE, "if (request.scope === \"subject\" && subjects === true) {", "if (request.scope === \"subject\") {"),
  one(2, "any account of the module teaches every subject", SCOPE, "    if (!entry) return notFound();\n", "    if (!entry) return { ok: true, via: \"subject\", account, cohort, classIds: await currentHomerooms(container, cohort, deps), subjectIds: [] };\n"),
  one(3, "no second factor for him", SCOPE, "    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();\n    return writable(cohort, { ok: true, via: \"subject\"", "    return writable(cohort, { ok: true, via: \"subject\""),
  one(4, "an archived layer takes his grade", SCOPE, "subjectIds: [...entry.subjectIds] }, write);", "subjectIds: [...entry.subjectIds] }, false);"),
  one(5, "a subject made of another one gives only its own questionnaires", LIB, "      else if (typeof part.fromSubject === \"string\") walk(part.fromSubject);\n", ""),
  one(6, "he reads every grade of the record", LIB, "  return { rev: record.rev, grades: listedGrades(grades) };", "  return { rev: record.rev, grades: record.grades };"),
  one(7, "he reads the deleted attempts", LIB, ".filter(a => a && a.deleted !== true)", ".filter(a => a)"),
  one(8, "the route sends him the whole record", ROUTE, "        for (const room of homerooms) for (const s of room.students) s.record = subjectRecord(s.record, keys);\n", ""),
  one(9, "he opens a student's card", ROUTE, "        if (studentId) return reply(404, { ok: false, code: \"BAGRUT_NOT_FOUND\", error: \"غير موجود.\" });\n        const keys", "        const keys"),
  one(10, "one op of his makes the others his", LIB, "ops.length > 0 && ops.every(op =>", "ops.length > 0 && ops.some(op =>"),
  one(11, "his ops are not checked", ROUTE, "if (keys && !subjectOpsAllowed(ops, keys)) throw", "if (false) throw"),
  one(12, "any op naming his questionnaire is his", LIB, "op && op.kind === \"grade.set\" && keys.has(", "op && keys.has("),
  one(13, "a subject the rules do not know is assigned", OWNER, "if (!subjectIds.every(id => rules.compiled.subject.has(id))) return bad(", "if (false) return bad("),
  one(14, "a subject-teachers list is trusted however it is", "api/src/lib/bagrut/cohorts.js", "  return doc.subjectTeachers.every(x => validSubjectIds(x.subjectIds));", "  return true;"),
  { id: "BGR36-M15", what: "a layer with a subject teacher is deleted", edits: [
    { file: OWNER, find: "principalsOf(cohort).length || subjectTeachersOf(cohort).length)) return NOT_EMPTY();", replace: "principalsOf(cohort).length)) return NOT_EMPTY();" },
    { file: "api/src/lib/bagrut/cohort-delete.js", find: "principalsOf(current).length || subjectTeachersOf(current).length)", replace: "principalsOf(current).length)" }] },
  one(16, "removal keeps him", OWNER, "subjectTeachers: subjectTeachersOf(c).filter(x => x.accountId !== accountId), updatedAt", "subjectTeachers: subjectTeachersOf(c), updatedAt"),
  one(17, "an archived layer takes a subject teacher", OWNER, " || action === \"add-subject-teacher\") && cohort.status", ") && cohort.status"),
  one(18, "his entry is not listed", SCOPE, "    if (teaching) entry.subjects =", "    if (false) entry.subjects ="),
  one(19, "his page reads the roster and the rules", "src/bagrutScreens/BagrutPage.tsx", "if (!cohortId || gated || scope === \"principal\" || scope === \"subject\") {", "if (!cohortId || gated || scope === \"principal\") {"),
  one(20, "a grade above 100 is sent", "src/bagrutScreens/bagrutSubjectGrade.ts", "n >= 0 && n <= 100 ? n : null", "n >= 0 ? n : null")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr36", title: "BGR36 subject teacher", tests: TESTS, mutants: MUTANTS });

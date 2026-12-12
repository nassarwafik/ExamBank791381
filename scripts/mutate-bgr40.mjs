#!/usr/bin/env node
// BGR40 — «بجروتي+»: mutation proof for the owner's copy of a layer (design record docs/enterprise-bagrut-bgr-plan.md §54). What is
// mutated: the copy's guards (a recent step-up, the owner audit BEFORE it is served, a valid layer id), what it must never carry (the
// staff note, the interventions, an identity number), what it must carry (another layer's record refused, an unreadable record listed,
// the rule sets), the audit's counts, and the card's download. The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr40.mjs             # the whole campaign
//   node scripts/mutate-bgr40.mjs BGR40-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-export-bgr40.test.js", "src/owner/OwnerBagrut.export.bgr40.test.tsx"];
const LIB = "api/src/lib/bagrut/export.js", OWNER = "api/src/functions/owner-bagrut.js";
const one = (id, what, file, find, replace) => ({ id: "BGR40-M" + id, what, edits: [{ file, find, replace }] });
const SERVED = "a layer being deleted is absent.\n";

export const MUTANTS = [
  one(1, "served without a recent step-up", OWNER, SERVED + "      const denial = stepUpDenial(session, nowMs);\n      if (denial) return denial;\n", SERVED),
  one(2, "served without the owner audit", OWNER, "async () => reply(200, { ok: true, export: copy }), { write });", "async () => reply(200, { ok: true, export: copy }), { write: async () => {} });"),
  one(3, "an invalid layer id is not refused", OWNER, "      if (!isCohortId(cohortId)) return bad(\"BAGRUT_COHORT_INVALID\", \"معرّف الطبقة غير صالح.\");\n      const cohort = await readCohort(container, cohortId, deps);\n      if (!cohort) return COHORT_NOT_FOUND();\n      const copy", "      const cohort = await readCohort(container, cohortId, deps);\n      if (!cohort) return COHORT_NOT_FOUND();\n      const copy"),
  one(4, "the staff note is in the copy", LIB, "estimate: doc.estimate ?? null, updatedAt", "estimate: doc.estimate ?? null, staffNote: doc.staffNote, updatedAt"),
  one(5, "the interventions are in the copy", LIB, "estimate: doc.estimate ?? null, updatedAt", "estimate: doc.estimate ?? null, interventions: doc.interventions, updatedAt"),
  one(6, "the identity number is in the copy", LIB, "displayName: displayNameOf(users[i], id), rev", "displayName: displayNameOf(users[i], id), identityNumber: users[i] && users[i].identityNumber, rev"),
  one(7, "another layer's record is taken as this layer's", LIB, " && doc.cohortId === cohortId && ", " && "),
  one(8, "an unreadable record is silently dropped", LIB, "{ unreadable.push(\"students/\" + id); return; }", "{ return; }"),
  one(9, "the rule sets are left out", LIB, "const ruleSets = await kept(\"rulesets\"),", "const ruleSets = [],"),
  one(10, "the audit counts the unreadable records as students", OWNER, "{ students: copy.students.length,", "{ students: copy.students.length + copy.unreadable.length,"),
  one(11, "the card saves no file", "src/owner/OwnerBagrut.tsx", "    saveJson(d.export, \"بجروتي - \" + label + \" - \" + d.export.exportedAt.slice(0, 10) + \".json\");\n", "")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr40", title: "BGR40 owner copy of a layer", tests: TESTS, mutants: MUTANTS });

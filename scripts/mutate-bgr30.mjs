#!/usr/bin/env node
// BGR30 — «بجروتي+»: mutation proof for an ARCHIVED layer (design record docs/enterprise-bagrut-bgr-plan.md §44). What is mutated: the
// one refusal every teacher write passes through, each route's claim that it writes, that a status the code does not know is no cohort
// (fail closed), the owner's archive / restore and its single audit record, that an archived layer takes no new homeroom or coordinator,
// the entry's flag, and the two screens that reflect it. The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr30.mjs             # the whole campaign
//   node scripts/mutate-bgr30.mjs BGR30-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-archive-bgr30.test.js", "src/owner/OwnerBagrut.bgr30.test.tsx"];
const SCOPE = "api/src/lib/bagrut/scope.js";
const OWNER = "api/src/functions/owner-bagrut.js";
const one = (id, what, file, find, replace) => ({ id: "BGR30-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the archived refusal is never given", SCOPE, "(write && cohort.status !== \"active\" ? archived() : scope)", "(scope)"),
  one(2, "saving and deleting grades no longer count as a write", "api/src/functions/bagrut-records.js", "...(sensitive ? { window: SENSITIVE_WINDOW_MS } : {}), write: true, subjects: !sensitive });", "...(sensitive ? { window: SENSITIVE_WINDOW_MS } : {}), subjects: !sensitive });"),
  one(3, "reverting a change no longer counts as a write", "api/src/functions/bagrut-history.js", "window: SENSITIVE_WINDOW_MS, write: true });", "window: SENSITIVE_WINDOW_MS });"),
  one(4, "the rules' writes no longer count as writes", "api/src/functions/bagrut-rules.js", "write: action !== \"impact\" });", "write: false });"),
  one(5, "the import no longer counts as a write", "api/src/functions/bagrut-import.js", "write: method === \"POST\" });", "write: false });"),
  one(6, "a status the code does not know is read as a cohort", "api/src/lib/bagrut/cohorts.js", "|| !COHORT_STATUSES.includes(doc.status)) return false;", ") return false;"),
  one(7, "a repeated archive is recorded again", OWNER, "if (cohort.status === to) return reply(200, { ok: true, cohortId, status: to, changed: false });", "if (false) return reply(200, { ok: true, cohortId, status: to, changed: false });"),
  one(8, "restoring does not restore", OWNER, "const to = action === \"archive\" ? \"archived\" : \"active\";", "const to = \"archived\";"),
  one(9, "an archived layer takes a new homeroom or coordinator", OWNER, "if ((action === \"add-homeroom\" || action === \"add-coordinator\" || action === \"add-principal\" || action === \"add-subject-teacher\") && cohort.status !== \"active\")", "if (false)"),
  one(10, "the entry does not say the layer is archived", SCOPE, "...(cohort.status !== \"active\" ? { archived: true } : {})", "...({})"),
  one(11, "the owner's card still offers «add» on an archived layer", "src/owner/OwnerBagrut.tsx", "{!archived && (\n      <form className=\"eb-owner-actions\" aria-label={\"إضافة صف تربوي", "{true && (\n      <form className=\"eb-owner-actions\" aria-label={\"إضافة صف تربوي"),
  one(12, "the teacher's page does not say the layer is read only", "src/bagrutScreens/BagrutPage.tsx", "{door.archived && <p className=\"eb-bg-warning\" role=\"status\">هذه الطبقة مؤرشفة: تُقرأ فقط", "{false && <p className=\"eb-bg-warning\" role=\"status\">هذه الطبقة مؤرشفة: تُقرأ فقط")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr30", title: "BGR30 archived layer", tests: TESTS, mutants: MUTANTS });

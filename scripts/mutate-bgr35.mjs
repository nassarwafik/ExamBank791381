#!/usr/bin/env node
// BGR35 — «بجروتي+»: mutation proof for the layer's principal (design record docs/enterprise-bagrut-bgr-plan.md §49). What is mutated: the
// scope authority (only the counts-only reading asks for it; a principal of THAT layer; his own second factor), the counts-only answer
// (a whitelist; no class or card), the cohort's principals (a list understood or the cohort unreadable), the owner's assignment (the bound,
// an archived layer, deletion while one is listed, removal) and the screens (his entry, no roster read, his route, no snapshot button).
// The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr35.mjs             # the whole campaign
//   node scripts/mutate-bgr35.mjs BGR35-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-principal-bgr35.test.js", "src/bagrutScreens/bagrut.principal.bgr35.test.tsx", "src/bagrutScreens/bagrutRoute.bgr35.test.ts"];
const SCOPE = "api/src/lib/bagrut/scope.js", REPORTS = "api/src/functions/bagrut-reports.js", OWNER = "api/src/functions/owner-bagrut.js";
const one = (id, what, file, find, replace) => ({ id: "BGR35-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "any route reads the principal's scope", SCOPE, "if (request.scope === \"principal\" && summary === true && write !== true) {", "if (request.scope === \"principal\") {"),
  one(2, "any account of the module is a principal", SCOPE, "    if (!isPrincipalOf(cohort, account)) return notFound();\n", ""),
  one(3, "no second factor for the principal", SCOPE, "    if (!hasStepUp(mfa, user.sid, nowMs, window)) return stepUpRequired();\n    return { ok: true, via: \"principal\"", "    return { ok: true, via: \"principal\""),
  one(4, "his entry is not listed", SCOPE, "    if (isPrincipalOf(cohort, account)) entry.principal = { steppedUp: hasStepUp(mfa, user.sid, nowMs) };", "    "),
  one(5, "the principal gets the whole report", REPORTS, "summary: suppressSummary(summaryOf(report)) });", "summary: report });"),
  one(6, "the counts carry the students", "api/src/lib/bagrut/report.js", "    passMark: report.passMark, today: report.today,\n    totals:", "    passMark: report.passMark, today: report.today, students: report.students,\n    totals:"),
  one(7, "one class or the cards are given to him", REPORTS, "    if (principal && (onlyClass || cards)) return NOT_FOUND();\n", ""),
  one(8, "a principals list is trusted however it is", "api/src/lib/bagrut/cohorts.js", "    if (!principals.every(isCoordinatorAccountId) || new Set(principals).size !== principals.length) return false;\n", ""),
  one(9, "no bound on the principals", OWNER, "listed.length >= MAX_PRINCIPALS) return", "false) return"),
  one(10, "an archived layer takes a principal", OWNER, " || action === \"add-principal\" || action === \"add-subject-teacher\") && cohort.status", " || action === \"add-subject-teacher\") && cohort.status"),
  { id: "BGR35-M11", what: "a layer with a principal is deleted", edits: [
    { file: OWNER, find: "cohort.coordinators.length || principalsOf(cohort).length ||", replace: "cohort.coordinators.length ||" },
    { file: "api/src/lib/bagrut/cohort-delete.js", find: "current.coordinators.length || principalsOf(current).length ||", replace: "current.coordinators.length ||" }] },
  one(12, "removal keeps him", OWNER, "principals: principalsOf(c).filter(x => x.accountId !== accountId), updatedAt", "principals: principalsOf(c), updatedAt"),
  one(13, "his page reads the roster and the rules", "src/bagrutScreens/BagrutPage.tsx", "if (!cohortId || gated || scope === \"principal\" || scope === \"subject\") {", "if (!cohortId || gated || scope === \"subject\") {"),
  one(14, "his route takes a tab or a card", "src/bagrutScreens/bagrutRoute.ts", "parts.length === 2 ? { cohortId, scope: \"principal\" } : null", "{ cohortId, scope: \"principal\" }"),
  one(15, "his trend offers the snapshot", "src/bagrutScreens/BagrutTrend.tsx", "{layer && !archived && <button", "{wholeLayer && !archived && <button")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr35", title: "BGR35 principal", tests: TESTS, mutants: MUTANTS });

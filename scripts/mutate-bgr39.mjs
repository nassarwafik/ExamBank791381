#!/usr/bin/env node
// BGR39 — «بجروتي+»: mutation proof for small-count suppression in the principal's reading (design record
// docs/enterprise-bagrut-bgr-plan.md §53). What is mutated: which groups are small, the complementary suppression, the totals, the
// subjects, the trend (totals only), the route (the principal only, the coordinator unchanged) and the page («—» and its note).
// The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr39.mjs             # the whole campaign
//   node scripts/mutate-bgr39.mjs BGR39-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-small-counts-bgr39.test.js", "api/tests/bagrut-principal-bgr35.test.js", "src/bagrutScreens/bagrut.smallcounts.bgr39.test.tsx"];
const LIB = "api/src/lib/bagrut/small-counts.js", ROUTE = "api/src/functions/bagrut-reports.js", UI = "src/bagrutScreens/BagrutSummary.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR39-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a group of four is shown", LIB, "const small = (n, k) => n > 0 && n < k;", "const small = (n, k) => n > 0 && n < k - 1;"),
  one(2, "no complementary suppression", LIB, "    if (hidden.size >= 2 && total() >= k) break;\n", "    break;\n"),
  one(3, "the complement stops at two groups, whatever their size", LIB, "if (hidden.size >= 2 && total() >= k) break;", "if (hidden.size >= 2) break;"),
  one(4, "an empty group is hidden", LIB, "const small = (n, k) => n > 0 && n < k;", "const small = (n, k) => n < k;"),
  one(5, "the totals of a small layer are shown", LIB, "const totalsHidden = small(summary.totals.people ?? summary.totals.students, k);", "const totalsHidden = false;"),
  one(6, "a subject of few students shows its standings", LIB, "subjects: summary.subjects.map(({ people, ...x }) => (small(people ?? x.taking, k) ?", "subjects: summary.subjects.map(({ people, ...x }) => (false ?"),
  one(7, "the trend keeps the class rows", LIB, "...(hide ? { suppressed: true } : {}) }, classes: [] };", "...(hide ? { suppressed: true } : {}) }, classes: d.classes };"),
  one(8, "the trend of a small layer is shown", LIB, "const hide = small(Number(d.totals && d.totals.students) || 0, k);", "const hide = false;"),
  one(9, "the principal's summary is not suppressed", ROUTE, "summary: suppressSummary(summaryOf(report)) }", "summary: summaryOf(report) }"),
  one(10, "the principal's trend is not suppressed", ROUTE, "days: principal ? suppressTrendDays(days) : days,", "days,"),
  one(11, "the coordinator's trend is suppressed too", ROUTE, "days: principal ? suppressTrendDays(days) : days,", "days: suppressTrendDays(days),"),
  one(12, "a hidden count is shown as 0", UI, "(bag ? bag[key] ?? 0 : \"—\")", "(bag ? bag[key] ?? 0 : 0)"),
  one(13, "the page does not say why", UI, "{hiddenAny && <p className=\"eb-muted\" role=\"note\">", "{false && <p className=\"eb-muted\" role=\"note\">")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr39", title: "BGR39 small-count suppression", tests: TESTS, mutants: MUTANTS });

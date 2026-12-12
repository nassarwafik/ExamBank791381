#!/usr/bin/env node
// BGR31 — «بجروتي+»: mutation proof for the layer over time (design record docs/enterprise-bagrut-bgr-plan.md §45). What is mutated:
// that taking a snapshot is a write (an archived layer takes none) and the coordinator's alone, that it keeps counts only, that a
// homeroom teacher reads her class only (in a total too), that a document not understood is never shown, that the trend is oldest first,
// that a layer without rules takes none, that deleting a layer erases its snapshots, and the screen's button on an archived layer.
// The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr31.mjs             # the whole campaign
//   node scripts/mutate-bgr31.mjs BGR31-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-snapshots-bgr31.test.js", "src/bagrutScreens/bagrut.trend.bgr31.test.tsx"];
const ROUTE = "api/src/functions/bagrut-reports.js";
const LIB = "api/src/lib/bagrut/snapshots.js";
const one = (id, what, file, find, replace) => ({ id: "BGR31-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "taking a snapshot is not a write (an archived layer takes one)", ROUTE, "write: snapshotting, summary: !exporting && !snapshotting });", "write: false, summary: !exporting && !snapshotting });"),
  one(2, "a snapshot is asked of the scope the query names, not of the layer", ROUTE, "if (exporting || snapshotting) {", "if (exporting) {"),
  one(3, "a homeroom teacher reads the whole layer's trend", ROUTE, "scope.via === \"layer\" ? null : scope.classIds", "null"),
  one(4, "a layer without rules answers a snapshot as if taken", ROUTE, "return snapshotting ? reply(409,", "return false ? reply(409,"),
  one(5, "a snapshot keeps the class names", LIB, "classes: report.classes.map(k => ({ classId: k.classId, students", "classes: report.classes.map(k => ({ name: k.name, classId: k.classId, students"),
  one(6, "a homeroom total sums every class", LIB, "const classes = doc.classes.filter(k => classIds.includes(k.classId));", "const classes = doc.classes;"),
  one(7, "a snapshot whose day is not its name is shown", LIB, "doc.cohortId === cohortId && doc.day === day &&", "doc.cohortId === cohortId &&"),
  one(8, "counts that are not counts are shown", LIB, "DAY_RE.test(doc.day) && validCounts(doc.totals)", "DAY_RE.test(doc.day)"),
  one(9, "the trend is newest first", LIB, ".sort().slice(-MAX_SNAPSHOTS);", ".sort().reverse().slice(-MAX_SNAPSHOTS);"),
  one(10, "deleting the layer keeps its snapshots", "api/src/lib/bagrut/cohort-delete.js", "[snapshots, \"snapshots\"]]) {", "]) {"),
  one(11, "the screen offers «احفظ لقطة اليوم» on an archived layer", "src/bagrutScreens/BagrutTrend.tsx", "{layer && !archived && <button", "{layer && <button"),
  one(12, "the folded section asks the server before it is opened", "src/bagrutScreens/BagrutTrend.tsx", "    if (!open) return;\n    let live = true;", "    let live = true;")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr31", title: "BGR31 layer over time", tests: TESTS, mutants: MUTANTS });

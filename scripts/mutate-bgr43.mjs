#!/usr/bin/env node
// BGR43 — «بجروتي+»: mutation proof for «متابعة الصف» in one section per status (design record docs/enterprise-bagrut-bgr-plan.md §57,
// owner request 2026-12-13). What is mutated: the owner's order (the eligible first), a student without a computed status shown (never
// dropped), the order inside a section, empty sections left out, and the screen drawing the sections. The engine is
// scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr43.mjs             # the whole campaign
//   node scripts/mutate-bgr43.mjs BGR43-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrut.classsections.bgr43.test.tsx", "src/bagrutScreens/bagrutView.bgr5.test.ts"];
const VIEW = "src/bagrutScreens/bagrutView.ts", UI = "src/bagrutScreens/BagrutDashboard.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR43-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the eligible are not shown (the old «يحتاج متابعة»)", VIEW, "SECTION_ORDER: CertificateStatus[] = [\"eligible\", \"at_risk\",", "SECTION_ORDER: CertificateStatus[] = [\"at_risk\","),
  one(2, "the sections in the old urgency order", VIEW, "[\"eligible\", \"at_risk\", \"needs_decision\", \"missing\", \"impossible\"];", "[\"impossible\", \"at_risk\", \"needs_decision\", \"missing\", \"eligible\"];"),
  one(3, "a student without a computed status is dropped", VIEW, "    { status: null, rows: rows.filter(r => !known.has(r.status)).sort(order) }]", "    { status: null, rows: [] as DashboardRow[] }]"),
  one(4, "inside a section the name only (the highest required grade not first)", VIEW, "const order = (a: DashboardRow, b: DashboardRow) => (b.highestRequired ?? -1) - (a.highestRequired ?? -1) || ", "const order = (a: DashboardRow, b: DashboardRow) => "),
  one(5, "empty sections are drawn", VIEW, ".filter(section => section.rows.length > 0);", ";"),
  one(6, "the screen draws no section", UI, "{compiled && !found && sections.map(", "{false && sections.map(")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr43", title: "BGR43 class sections", tests: TESTS, mutants: MUTANTS });

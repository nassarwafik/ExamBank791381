#!/usr/bin/env node
// BGR34 — «بجروتي+»: mutation proof for the interventions (design record docs/enterprise-bagrut-bgr-plan.md §48). What is mutated: the
// fixed types, real days and a follow-up not before the day; that no free text is kept; the bound; that «done» keeps the intervention
// and is not repeated; that a record that is not understood is unreadable; that a report never carries them; and the screens (the folded
// form, the due follow-ups: open ones whose day has come). The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr34.mjs             # the whole campaign
//   node scripts/mutate-bgr34.mjs BGR34-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-interventions-bgr34.test.js", "src/bagrutScreens/bagrut.interventions.bgr34.test.tsx", "src/bagrutScreens/bagrutInterventions.bgr34.test.ts"];
const LIB = "api/src/lib/bagrut/records.js";
const one = (id, what, file, find, replace) => ({ id: "BGR34-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "any type is accepted", LIB, "if (!INTERVENTION_TYPES.includes(type) || !validDay(date)", "if (!validDay(date)"),
  one(2, "any day is accepted", LIB, "|| !validDay(date) || (followUp !== null", "|| (followUp !== null"),
  one(3, "a follow-up before the day is accepted", LIB, "(!validDay(followUp) || followUp < date))) throw", "(!validDay(followUp)))) throw"),
  one(4, "whatever the request carries is kept (free text)", LIB, "createdAt: ctx.iso, createdBy: ctx.actor };\n    record.interventions = [...list, after];", "createdAt: ctx.iso, createdBy: ctx.actor, ...op };\n    record.interventions = [...list, after];"),
  one(5, "a record keeps any number", LIB, "if (list.length >= MAX_INTERVENTIONS) throw", "if (false) throw"),
  one(6, "«done» removes the intervention", LIB, "closedBy: ctx.actor, outcome };\n    record.interventions = list.map((x, i) => (i === index ? after : x));", "closedBy: ctx.actor, outcome };\n    record.interventions = list.filter((x, i) => i !== index);"),
  one(7, "«done» is recorded again", LIB, "    if (before.status === \"done\") return null;\n", ""),
  one(8, "a record whose interventions are not a list is read", LIB, " && (doc.interventions === undefined || Array.isArray(doc.interventions))", ""),
  one(9, "a report carries them", "api/src/lib/bagrut/report.js", "estimate: record.estimate ?? null, estimateDisagrees", "estimate: record.estimate ?? null, interventions: record.interventions, estimateDisagrees"),
  one(10, "the folded section renders its form before it is opened", "src/bagrutScreens/BagrutInterventions.tsx", "      {open && (\n        <>", "      {true && (\n        <>"),
  one(11, "a follow-up not yet due is listed", "src/bagrutScreens/bagrutInterventions.ts", "iv.followUp && iv.followUp <= today", "iv.followUp"),
  one(12, "a done intervention is listed as due", "src/bagrutScreens/bagrutInterventions.ts", "if (iv.status === \"open\" && iv.followUp", "if (iv.followUp")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr34", title: "BGR34 interventions", tests: TESTS, mutants: MUTANTS });

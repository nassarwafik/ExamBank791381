#!/usr/bin/env node
// BGR38 — «بجروتي+»: mutation proof for the owner's retention period (design record docs/enterprise-bagrut-bgr-plan.md §52). What is
// mutated: when a layer is due (archived only, the archive day plus the period, not a moment before, an archive date not understood),
// the period read strictly (a stored one not understood marks nothing), the owner's setting (1–15 years or none, a stale revision, a
// repeat not recorded) and the card (the label, the save). The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr38.mjs             # the whole campaign
//   node scripts/mutate-bgr38.mjs BGR38-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-retention-bgr38.test.js", "src/owner/OwnerBagrut.retention.bgr38.test.tsx"];
const LIB = "api/src/lib/bagrut/retention.js", OWNER = "api/src/functions/owner-bagrut.js";
const one = (id, what, file, find, replace) => ({ id: "BGR38-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "an active layer is due too", LIB, " || cohort.status !== \"archived\" || ", " || "),
  one(2, "due a moment before its day", LIB, "nowMs >= Date.parse(at);", "nowMs > Date.parse(at) - 1000;"),
  one(3, "due only after its day", LIB, "nowMs >= Date.parse(at);", "nowMs > Date.parse(at);"),
  one(4, "the period counts one year less", LIB, "at.getUTCFullYear() + keepYears", "at.getUTCFullYear() + keepYears - 1"),
  one(5, "a stored period not understood reads as none", LIB, "return validRetention(doc) ? { rev: doc.rev, keepYears: doc.keepYears } : null;", "return validRetention(doc) ? { rev: doc.rev, keepYears: doc.keepYears } : { rev: 0, keepYears: null };"),
  one(6, "a period beyond 15 years is accepted", LIB, " && v >= MIN_YEARS && v <= MAX_YEARS", " && v >= MIN_YEARS"),
  one(7, "a stale revision is accepted", OWNER, "if (current.rev !== body.expectedRev) return", "if (false) return"),
  one(8, "a repeated period is recorded and written again", OWNER, "      if (current.keepYears === keepYears) return reply(200, { ok: true, retention: current, changed: false });", ""),
  one(9, "an archive date not understood is not caught", LIB, "  if (Number.isNaN(at.getTime())) return null;\n", ""),
  one(10, "a stored period not understood still marks layers due", OWNER, "retentionDue: kept ? retention.isDue(cohort, kept.keepYears, nowMs) : false", "retentionDue: retention.isDue(cohort, kept ? kept.keepYears : 1, nowMs)"),
  one(11, "the card labels a layer that is not due", "src/owner/OwnerBagrut.tsx", "{archived && cohort.retentionDue && <span", "{archived && <span"),
  one(12, "the period is saved unchanged", "src/owner/OwnerBagrutRetention.tsx", "disabled={busy || value === current}>حفظ المدة", "disabled={busy}>حفظ المدة")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr38", title: "BGR38 retention period", tests: TESTS, mutants: MUTANTS });

#!/usr/bin/env node
// BGR33 — «بجروتي+»: mutation proof for «جديد منذ زيارتك» (design record docs/enterprise-bagrut-bgr-plan.md §47). What is mutated: that
// what the device kept is validated on read, that a student counts only when its revision moved, that the first visit shows nothing,
// that every reading is remembered (her own saves are not «new»), that the scopes are kept apart, and that opening the log hides the line.
// The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr33.mjs             # the whole campaign
//   node scripts/mutate-bgr33.mjs BGR33-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrutSeen.bgr33.test.ts", "src/bagrutScreens/bagrut.fresh.bgr33.test.tsx"];
const SEEN = "src/bagrutScreens/bagrutSeen.ts";
const PAGE = "src/bagrutScreens/BagrutPage.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR33-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a stored value is trusted whatever it is", SEEN, "if (!ID.test(id) || typeof rev !== \"number\" || !Number.isInteger(rev) || rev < 0) return null;", ""),
  one(2, "a student counts whether or not its record moved", SEEN, "filter(id => now[id] > (before[id] ?? 0))", "filter(id => now[id] >= (before[id] ?? 0))"),
  one(3, "the first visit counts every student", PAGE, "setFresh(before ? { scopeKey: key, students: changedSince(before, now) } : null);", "setFresh({ scopeKey: key, students: changedSince(before || {}, now) });"),
  one(4, "only the first reading is remembered (her own saves become «new»)", PAGE, "    }\n    writeSeen(scopeRef, now);\n  }, [scopeRef]);", "      writeSeen(scopeRef, now);\n    }\n  }, [scopeRef]);"),
  one(5, "the layer and a class share what was seen", SEEN, "(ref.scope === \"layer\" ? \"layer\" : \"class:\" + (ref.classId || \"\"))", "\"scope\""),
  one(6, "opening the log keeps the line", PAGE, "onClick={() => { setFresh(null); setTab(\"changes\"); }}", "onClick={() => { setTab(\"changes\"); }}"),
  one(7, "a map larger than the bound is trusted", SEEN, "if (entries.length > MAX_SEEN) return null;", "")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr33", title: "BGR33 new since your visit", tests: TESTS, mutants: MUTANTS });

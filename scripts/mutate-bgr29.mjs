#!/usr/bin/env node
// BGR29 — «بجروتي+»: mutation proof for «ماذا لو؟» (design record docs/enterprise-bagrut-bgr-plan.md §43). What is mutated: that an
// assumption is one MORE attempt (never a replacement), that the student's record is never changed by asking, that the recorded school
// grade is kept, that what the engine cannot read is refused (never guessed), that the number of assumptions is bounded, that a changed
// subject is listed, that the choices follow the student's subjects, and that the screen refuses a grade outside 0–100.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr29.mjs             # the whole campaign
//   node scripts/mutate-bgr29.mjs BGR29-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrutWhatIf.bgr29.test.ts", "src/bagrutScreens/bagrut.whatif.bgr29.test.tsx"];
const PURE = "src/bagrutScreens/bagrutWhatIf.ts";
const ENGINE = "src/bagrut/engine/assumed.ts";   // BGR50: the assumption moved into the shared engine
const VIEW = "src/bagrutScreens/BagrutWhatIf.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR29-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "an assumption replaces the recorded attempts", ENGINE, "const next = [...(before || []), attempt];", "const next = [attempt];"),
  one(2, "asking changes the student's record (its grades are used, not a copy)", ENGINE, "= { ...recorded };", "= recorded as never;"),
  one(3, "the recorded school grade is dropped", ENGINE, "(isGrade(a.magen) ? a.magen : kept ? kept.magen : null)", "(isGrade(a.magen) ? a.magen : null)"),
  one(4, "a magen nobody gave is guessed as zero", ENGINE, "if (rule.magen && magen === null && !whole) { refused.push(a.questionnaire); return; }", "if (false) { refused.push(a.questionnaire); return; }"),
  // M5 («a grade outside 0–100 is assumed») was shown EQUIVALENT and left out: the engine reads such an attempt «invalid» and the next
  // check refuses it (null, undefined, NaN, 80.5 and "80" were tried). Design record §43.4.
  one(6, "the number of assumptions is not bounded", ENGINE, "assumptions.slice(0, MAX_ASSUMPTIONS).forEach", "assumptions.forEach"),
  one(7, "a subject whose final changes is not listed", PURE, "return !b || b.result.final !== s.result.final || b.standing !== s.standing;", "return !b;"),
  one(8, "the choices ignore the student's subjects", PURE, "    if (!entryTakes(c, record, subject.subjectId)) continue;\n", ""),
  one(9, "a recorded magen still asks for an assumed one", PURE, "Boolean(c.questionnaire.get(key)?.magen) && recordedMagen(record.grades as StudentGrades, key) === null", "Boolean(c.questionnaire.get(key)?.magen)"),
  one(10, "the screen accepts a grade outside 0–100", VIEW, "if (g.kind !== \"grade\") { setProblem(", "if (false) { setProblem("),
  one(11, "the folded section renders its form before it is opened", VIEW, "{!open ? null : choices.length === 0", "{choices.length === 0")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr29", title: "BGR29 what if", tests: TESTS, mutants: MUTANTS });

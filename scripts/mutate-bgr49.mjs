#!/usr/bin/env node
// BGR49 — «بجروتي+»: mutation proof for the early warning (design record docs/enterprise-bagrut-bgr-plan.md §62): each rule warns at its
// threshold and not beside it, what is not recorded is never a warning, the exam ahead is the one the student waits for, and a number on
// the screen is what its button shows. Files are restored byte for byte. Sequential.
//
//   node scripts/mutate-bgr49.mjs              # the whole campaign, with a baseline run
//   node scripts/mutate-bgr49.mjs BGR49-M1    # one mutant (no baseline run)
import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrut.warnings.bgr49.test.tsx"];
const RULES = "src/bagrutScreens/bagrutWarnings.ts", UI = "src/bagrutScreens/BagrutWarnings.tsx", PAGE = "src/bagrutScreens/BagrutPage.tsx", ROUTE = "src/bagrutScreens/bagrutRoute.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR49-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "74 warns too", RULES, "HIGH_REQUIRED = 75", "HIGH_REQUIRED = 74"),
  one(2, "75 does not warn", RULES, "HIGH_REQUIRED = 75", "HIGH_REQUIRED = 76"),
  one(3, "the rule set's own threshold is not read", RULES, "c.rules.eligibility.atRiskRequiredGrade ?? HIGH_REQUIRED", "HIGH_REQUIRED"),
  one(4, "a student with nothing recorded is warned of", RULES, " && reads.some(r => r.read.state === \"counted\" || r.read.pendingMagen)", ""),
  one(5, "a magen alone is no record", RULES, "r.read.state === \"counted\" || r.read.pendingMagen)", "r.read.state === \"counted\")"),
  one(6, "a drop of 19 warns", RULES, "MAGEN_DROP = 20", "MAGEN_DROP = 19"),
  one(7, "a drop of 20 does not", RULES, "counted.magen - counted.exam >= MAGEN_DROP", "counted.magen - counted.exam > MAGEN_DROP"),
  one(8, "the drop is read from the first attempt, not the one that counts", RULES, ".find(a => a.attemptId === read.attemptId)", "[0]"),
  one(9, "a magen at the pass mark warns", RULES, "read.pendingMagen.magen < c.rules.passMark", "read.pendingMagen.magen <= c.rules.passMark"),
  one(10, "an absence is said though a grade came after it", RULES, "if (read.state === \"missing\" && read.missingReason && read.missingReason in FLAG_TEXT)", "if (liveAttempts(student.record, key).some(a => a.status in FLAG_TEXT))"),
  one(11, "a failed final is not said", RULES, "if (standing === \"failed\") add(", "if (false) add("),
  one(12, "a pass out of reach is not said", RULES, "if (standing === \"unreachable\") add(", "if (false) add("),
  one(13, "a passed subject still warns", RULES, " && !passed(id) &&", " &&"),
  one(14, "the level left open warns though another passed", RULES, "f.members.includes(id) && f.members.some(", "false && f.members.some("),
  one(15, "a level passed outside his plan silences him", RULES, "plan.subjects.includes(other) && passed(other)", "(passed(other) || !plan.subjects.includes(other))"),
  one(16, "a record the engine cannot read warns", RULES, " && results[id].standing !== \"invalid\"", ""),
  one(17, "a shared questionnaire is said twice", RULES, "if (!out.some(x => x.key === w.key)) out.push(w);", "out.push(w);"),
  one(18, "the exam of a graded questionnaire is the one ahead", RULES, "waiting.length ? waiting : reads.map(r => r.key)", "reads.map(r => r.key)"),
  one(19, "a failed final names no exam", RULES, "waiting.length ? waiting : reads.map(r => r.key)", "waiting"),
  one(20, "an exam that passed is ahead", RULES, ".filter(e => e.days >= 0)", ""),
  one(21, "today's exam is not ahead", RULES, ".filter(e => e.days >= 0)", ".filter(e => e.days > 0)"),
  one(22, "31 days are urgent", RULES, "URGENT_DAYS = 30", "URGENT_DAYS = 31"),
  one(23, "30 days are not", RULES, "exam.days <= URGENT_DAYS", "exam.days < URGENT_DAYS"),
  one(24, "the urgent are not first", RULES, "    : (a.urgent?.days ?? Infinity) - (b.urgent?.days ?? Infinity));", "    : 0);"),
  one(25, "the lower grade needed comes first", RULES, "b.warnings[0].required - a.warnings[0].required", "a.warnings[0].required - b.warnings[0].required"),
  one(26, "the light rule comes first", RULES, "WARNING_RULES.indexOf(a.warnings[0].rule) - WARNING_RULES.indexOf(b.warnings[0].rule)", "WARNING_RULES.indexOf(b.warnings[0].rule) - WARNING_RULES.indexOf(a.warnings[0].rule)"),
  one(27, "a closed intervention counts as open", RULES, ".filter(iv => iv.status === \"open\")", ""),
  one(28, "an absence is missing data", RULES, "read.state !== \"missing\" || read.missingReason !== \"not_taken\" ||", "read.state !== \"missing\" ||"),
  one(29, "a magen is nothing recorded", RULES, " || read.pendingMagen !== null;", ";"),
  one(30, "a recorded absence is said to be a result not typed", RULES, " && read.missingReason === \"not_taken\") waits", ") waits"),
  one(31, "an exam of today is said to have passed", RULES, "daysBetween(today, d) < 0", "daysBetween(today, d) <= 0"),
  one(32, "the first of the days that passed, not the last", RULES, "daysBetween(today, d) < 0).pop()", "daysBetween(today, d) < 0).shift()"),
  one(33, "«no open intervention» is not applied", RULES, " && (!f.alone || w.open.length === 0)", ""),
  one(34, "a rule shows everyone", RULES, "(!f.rule || w.warnings.some(x => x.rule === f.rule))", "true"),
  one(35, "a rule's number leaves «no open intervention» out", UI, "shownWarned(warned, { ...filter, rule: id }).length", "shownWarned(warned, { ...filter, rule: id, alone: false }).length"),
  one(36, "the class is not applied", UI, "useMemo(() => rowsOf(homerooms, classId)", "useMemo(() => rowsOf(homerooms, \"\")"),
  one(37, "a card opened and closed loses the choice", PAGE, "filter={warned} onFilter={setWarned}", "filter={NO_WARNING_FILTER} onFilter={setWarned}"),
  one(38, "another scope opens with the choice of the one before", PAGE, " setWarned(NO_WARNING_FILTER);", ""),
  one(39, "the tab has no address", ROUTE, "\"tasks\", \"warnings\", \"table\",", "\"tasks\", \"table\","),
  one(40, "«no open intervention» is said of one who has it", UI, "item.open.length ? \"تدخّل مفتوح: \"", "!item.open.length ? \"تدخّل مفتوح: \""),
  one(41, "a second major is silenced like a level", RULES, "const families = levelFamilies(c);", "const families = [...levelFamilies(c), ...(c.track.get(plan.trackId || \"\")?.slots || []).map(s => ({ members: s.anyOf }))];"),
  one(42, "two exams of one name have no number", RULES, "(code ? \" \" + code : \"\")", "\"\""),
  one(43, "the keyboard is lost with «عرض كل الإنذارات»", UI, " allButton.current?.focus();", ""),
  one(44, "«100 يومًا»", "src/bagrutScreens/examDays.ts", "days % 100 >= 11 ? \" يومًا\" : \" يوم\"", "\" يومًا\"")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr49", title: "BGR49 the early warning", tests: TESTS, mutants: MUTANTS });

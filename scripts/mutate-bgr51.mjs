#!/usr/bin/env node
// BGR51 — «بجروتي+»: mutation proof for the simulator (design record docs/enterprise-bagrut-bgr-plan.md §66). What is mutated: that the route is
// the shortest, with the lowest grades, and holds by the engine's answer; that what no exam solves is said; that a scenario's plan and grades
// are its own; that nothing is written; that the printed sheet says it is unofficial; and the screen's own promises.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr51.mjs             # the whole campaign
//   node scripts/mutate-bgr51.mjs BGR51-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrutShortestRoute.bgr51.test.ts", "src/bagrutScreens/bagrutScenarios.bgr51.test.ts", "src/bagrutScreens/bagrut.whatif.bgr29.test.tsx"];
const ROUTE = "src/bagrutScreens/bagrutShortestRoute.ts", SCEN = "src/bagrutScreens/bagrutScenarios.ts", VIEW = "src/bagrutScreens/BagrutWhatIf.tsx", PURE = "src/bagrutScreens/bagrutWhatIf.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR51-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the grade asked for is one too low", ROUTE, "else low = mid + 1; }", "else low = mid + 1; }\n      low = Math.max(0, low - 1);"),
  one(2, "the grade asked for is one too high", ROUTE, "return { subjectId, grade: low,", "return { subjectId, grade: Math.min(100, low + 1),"),
  one(3, "more retakes than needed", ROUTE, "for (let size = 0; size <=", "for (let size = Math.min(1, again.length); size <="),
  one(4, "the first retake found, not the one that asks least", ROUTE, "if (found && (!best || found.grade < best.grade))", "if (found && !best)"),
  { id: "BGR51-M5", what: "an exemption is an exam to sit", edits: [
    { file: ROUTE, find: 'if (now.state === "invalid" || now.state === "needsDecision") return null;', replace: 'if (now.state === "invalid") return null;' },
    { file: ROUTE, find: '.state === "missing");\n  const passes', replace: '.state !== "counted");\n  const passes' }] },
  one(6, "any way to a requirement, not the one with fewer exams", ROUTE, "if (price[0] > bestCost[0] || (price[0] === bestCost[0] && price[1] >= bestCost[1])) return;", "if (best !== options) return;"),
  one(7, "with as many exams, any grades", ROUTE, "(price[0] === bestCost[0] && price[1] >= bestCost[1])", "price[0] === bestCost[0]"),
  one(8, "two levels of a requirement count twice", ROUTE, "slots.find(slot => slot.anyOf.includes(id))?.slotId ?? ", ""),
  one(9, "the units are not looked at", ROUTE, "return units.reduce((a, b) => a + b, 0) >= Math.min(all.units.earned, all.units.min) &&", "return"),
  one(10, "the 5-unit subjects are not looked at", ROUTE, " && units.filter(u => u >= 5).length >= Math.min(all.fiveUnitSubjects.earned, all.fiveUnitSubjects.min);", ";"),
  one(11, "an exam that completes another subject is not counted for it", ROUTE, "options.filter(o => o.exams.every(key => (need.get(key) ?? -1) >= o.grade)).map(o => o.subjectId)", "options.filter(o => need.size === -1 && o).map(o => o.subjectId)"),
  one(12, "a route cut short is called the shortest", ROUTE, "apart && steps < maxSteps", "apart"),
  one(13, "the search has no bound", ROUTE, "if (steps >= maxSteps) return;", ""),
  one(14, "what no exam solves is hidden", ROUTE, "exams, remaining, shortest", "exams, remaining: [], shortest"),
  one(15, "what is left is not told apart from a full route", ROUTE, 'remaining.length ? "partial" : "exams"', '"exams"'),
  one(16, "a missing school grade is taken as 0", ROUTE, "(alone ? { magen: exam } : {})", "(alone ? { magen: 0 } : {})"),
  one(17, "an assumed grade is said to be on record", SCEN, 'retake: real.state === "counted", now: real.gradeMilli, missingReason: real.missingReason, ', ""),
  one(18, "a complete certificate still gets a search", ROUTE, 'if (!today.reasons.length) return { kind: "done"', 'if (today.reasons.length === -1) return { kind: "done"'),
  one(19, "a missing exam is left out of the route", ROUTE, "const exams = [...missing, ...retakes];", "const exams = [...missing.slice(1), ...retakes];"),
  one(20, "the scenario's plan is not used for its route", SCEN, "shortestRoute(c, s.plan ?? record.plan,", "shortestRoute(c, record.plan,"),
  one(21, "the scenario's plan is not used in the comparison", SCEN, "...scenarios.map(s => certificateStatus(c, s.plan ?? record.plan,", "...scenarios.map(s => certificateStatus(c, record.plan,"),
  one(22, "the first column is the first scenario, not the record", SCEN, "[certificateStatus(c, record.plan, record.grades), ...", "[certificateStatus(c, record.plan, assumedGrades(c, record, scenarios[0].assumptions).grades), ..."),
  one(23, "the student's own plan is another plan", SCEN, "return same ? null :", "return"),
  one(24, "the school requirements are lost with another plan", SCEN, "{ ...own, trackId: next.trackId, subjects }", "{ trackId: next.trackId, subjects, schoolItemsDone: [] }"),
  one(25, "trying the route keeps the old assumption beside the new", SCEN, "s.assumptions.filter(a => !keys.has(a.questionnaire))", "s.assumptions"),
  one(26, "trying the route goes past the bound in silence", SCEN, "return assumptions.length > MAX_ASSUMPTIONS ? null :", "return"),
  one(27, "the assumed school grade is dropped when the route is tried", SCEN, "...(magenOf(e) !== null ? { magen: magenOf(e) } : {})", ""),
  one(28, "«any grade» reads as no exam", SCEN, 'e.grade === 0 ? "أي علامة تكفي، لكن يلزم أن يتقدّم إليه" : ', ""),
  one(29, "a blocked questionnaire is not said", SCEN, 'e.missingReason === "blocked" ? ', 'e.missingReason === "absent" ? '),
  one(30, "the sheet does not say it is unofficial", SCEN, "ورقة غير رسمية للنقاش مع الطالب: ", ""),
  one(31, "a subject outside a plan is «not complete»", SCEN, 'return !mine ? "ليست في الخطة"', "return !mine ? STANDING_LABEL.open"),
  one(32, "a change in one scenario changes them all", VIEW, "scenarios.map((s, i) => (i === current ? next : s))", "scenarios.map(() => next)"),
  one(33, "a new scenario starts empty", VIEW, "setScenarios([...scenarios, scenario]);", "setScenarios([...scenarios, EMPTY_SCENARIO]);"),
  one(34, "a fourth scenario", VIEW, "{scenarios.length < MAX_SCENARIOS && !isEmpty(scenario) && ", "{!isEmpty(scenario) && "),
  one(35, "deleting removes the first scenario", VIEW, "scenarios.filter((_, i) => i !== current)", "scenarios.slice(1)"),
  one(36, "a print that failed says nothing", VIEW, '? "" : "تعذّرت الطباعة في هذا المتصفح."', '? "" : ""'),
  one(37, "the route is worked out before it is asked for", VIEW, "useState(false);\n  const scenario", "useState(true);\n  const scenario"),
  one(38, "two levels of one subject in a scenario", VIEW, "...plan.subjects.filter(id => !f.members.includes(id)), ", "...plan.subjects, "),
  one(39, "the assumed result ignores the scenario's plan", PURE, "const after = certificateStatus(c, plan, grades);", "const after = certificateStatus(c, record.plan, grades);"),
  one(40, "two questionnaires of one name cannot be told apart", SCEN, "name + \" \" + code : name", "name : name"),
  // the findings of the independent review of aa8b4bdc (§66.5)
  one(41, "a school grade the scenario assumed is lost when the route is tried", SCEN, "?.magen ?? null);", "?.magen === -1 ? 0 : null);"),
  one(42, "a school requirement recorded meanwhile is not in the scenario", VIEW, "useMemo(() => upToDate(compiled, record, kept), [compiled, record, kept])", "kept"),
  one(43, "the assumed grade is not said", SCEN, "assumed: replaced ? replaced.exam : null", "assumed: null"),
  one(44, "the exam's grade is not told apart from the questionnaire's", SCEN, 'e.magen !== null && e.grade > 0 ? ', "e.magen === -1 ? "),
  one(45, "two subjects with one paper to retake: called the shortest", ROUTE, "checked && apart && ", "checked && "),
  one(46, "a subject that needs many retakes is given up", ROUTE, "if (found) return found; }", "if (found && size < 0) return found; }"),
  one(47, "… and is called the shortest", ROUTE, "option(byGain.slice(0, size), false)", "option(byGain.slice(0, size), true)"),
  one(48, "a 4-unit subject counts as a 5-unit one", ROUTE, "units.filter(u => u >= 5)", "units.filter(u => u >= 4)"),
  one(49, "a requirement that waits for a decision asks for another exam", ROUTE, "asked.has(slot.slotId) && ", "!slot.anyOf.some(id => passed.has(id)) && "),
  one(50, "an unfinished plan's route is said to be all he needs", SCEN, "PLAN_OPEN.has(x.kind)", "x.kind === null"),
  one(51, "the sheet leaves out that it is no recommendation", SCEN, 'meta: [["عن أقصر طريق", ROUTE_NOTE]]', "meta: []"),
  one(52, "the screen leaves it out", VIEW, "{ROUTE_NOTE}</p>", "</p>"),
  one(53, "an assumption without effect is not said", VIEW, "{outside.length > 0 && ", "{outside.length < 0 && "),
  one(54, "… nor on the sheet", SCEN, "!choices.has(a.questionnaire) ? ", "choices.size < 0 ? "),
  one(55, "a refused assumption is printed as counted", SCEN, "(refused.includes(a.questionnaire) ? ", "(refused.length < 0 ? "),
  one(56, "the papers offered are those of the student's own plan", VIEW, "scenario.plan ? { ...record, plan: scenario.plan } : record), [", "record), ["),
  one(57, "the route on the screen is that of an earlier scenario", VIEW, "[compiled, record, scenario, open, routeOpen]", "[compiled, record, open, routeOpen]"),
  one(58, "too many grades to try are dropped in silence", VIEW, "if (next) setScenario(next); else setFailed(", "if (next) setScenario(next); else if (!route) setFailed("),
  one(59, "the focus is lost with the button", VIEW, "?? fold.current)?.focus();", "?? fold.current)?.blur();")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr51", title: "BGR51 simulator", tests: TESTS, mutants: MUTANTS });

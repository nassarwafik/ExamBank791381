#!/usr/bin/env node
// BGR47 — «بجروتي+»: mutation proof for the dashboard (design record docs/enterprise-bagrut-bgr-plan.md §61): a share never says all or
// nobody when it is not so, a student counts once under a reason, a pressed number shows exactly its students, and a follow-up that is
// due is never hidden by a search or by a page left open. Files are restored byte for byte. Sequential.
//
//   node scripts/mutate-bgr47.mjs              # the whole campaign, with a baseline run
//   node scripts/mutate-bgr47.mjs BGR47-M1    # one mutant (no baseline run)
import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrut.dashboard.bgr47.test.tsx"];
const VIEW = "src/bagrutScreens/bagrutDashboardView.ts", UI = "src/bagrutScreens/BagrutDashboard.tsx", PAGE = "src/bagrutScreens/BagrutPage.tsx", DAY = "src/bagrutScreens/useSchoolDay.ts";
const ENGINE = "src/bagrut/engine/holds.ts", ROWS = "src/bagrutScreens/bagrutView.ts", DUE = "src/bagrutScreens/bagrutInterventions.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR47-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "one of 300 is «0%»", VIEW, "if (count > 0 && percent === 0)", "if (false)"),
  one(2, "299 of 300 is «100%»", VIEW, "count < total && percent === 100 ? 99 : percent", "percent"),
  one(3, "a student held by two reasons is «only» of each", VIEW, "if (mine.length === 1 && checked(row)", "if (checked(row)"),
  one(4, "the same units are said twice", ENGINE, "    r.earned + brings >= r.min ? [] : ", "    "),
  one(5, "units he cannot reach are said to wait for exams", ENGINE, "r.reachable + brings - opens < r.min ? hold(", "false ? hold("),
  one(6, "a 5-unit subject still open is said twice", ENGINE, "if (best >= 5 && has(group) < 5) fives++;", ""),
  one(7, "the rare reasons come first", VIEW, "b.students.length - a.students.length", "a.students.length - b.students.length"),
  one(8, "«only» shows everyone the reason holds", VIEW, "pick.only ? hold.only : hold.students", "hold.students"),
  one(9, "a student without a status is not in his card", VIEW, "(r.status ?? \"unknown\") === pick.status", "r.status === pick.status"),
  one(10, "an unreachable requirement is said to wait for exams", ENGINE, "case \"slotUnreachable\": return hold(r.kind, slotLabels(c, r.slotId, track));", "case \"slotUnreachable\": return hold(r.kind, slotLabels(c, r.slotId, track), true);"),
  one(11, "a due follow-up is hidden while searching", UI, "{due.length > 0 && (", "{due.length > 0 && !found && ("),
  one(12, "the day is the one the page was opened on", DAY, "    const timer = window.setInterval(read, 60_000);", "    const timer = 0;"),
  one(13, "a computer that wakes keeps yesterday", DAY, "    document.addEventListener(\"visibilitychange\", read);\n", ""),
  one(14, "a choice nobody answers to leaves its name on the page", UI, "pick: picked.length ? wanted.pick : null }", "pick: wanted.pick }"),
  one(15, "the search is held to the pressed class", UI, "everyone.filter(", "rows.filter("),
  one(16, "the class's cell shows the layer", UI, ": show({ classId, pick: p })", ": show({ classId: null, pick: p })"),
  one(17, "zeros without active rules", UI, "const columns = compiled ? STATUS_ORDER : [];", "const columns = STATUS_ORDER;"),
  one(18, "students without a status are not counted", UI, "{compiled && unknown > 0 && card(", "{false && card("),
  one(19, "pressing again does not take the choice off", UI, "(samePick(filter.pick, p) ? back({ ...filter, pick: null }) : show({ ...filter, pick: p }))", "show({ ...filter, pick: p })"),
  one(20, "the focus is lost with «عرض كل الطلاب»", UI, "setFilter(next); allButton.current?.focus();", "setFilter(next);"),
  one(21, "a card opened and closed loses the choice", PAGE, " filter={shown} onFilter={setShown}", ""),
  one(23, "as many students: by the alphabet, not the engine's order", VIEW, "b.students.length - a.students.length", "b.students.length - a.students.length || a.key.localeCompare(b.key)"),
  one(24, "a major not chosen is also «5 units short»", ENGINE, "if (r.kind === \"slotNotChosen\") one(", "if (false) one("),
  one(25, "a failed major is also «5 units short»", ENGINE, "one(r.subjectIds);", "void 0;"),
  one(26, "an exemption is also «units short»", ENGINE, "\"subjectInvalid\") add(r.subjectId);", "\"subjectInvalid\") void 0;"),
  one(27, "without a track the units are judged", ENGINE, "if (r.kind === \"trackNotChosen\" || ", "if ("),
  one(28, "without a track «nothing else holds him» is said", VIEW, "mine.length === 1 && checked(row)", "mine.length === 1"),
  one(29, "a requirement has the name another track gives its id", ENGINE, "[...c.rules.tracks].sort((a, b) => Number(b.trackId === trackId) - Number(a.trackId === trackId))", "c.rules.tracks"),
  one(30, "a student in two classes counts twice", ROWS, "  return [...seen.values()];", "  return rows;"),
  one(31, "his follow-up is listed twice", DUE, " && !out.some(d => d.studentId === s.userId && d.intervention.interventionId === iv.interventionId)", ""),
  one(32, "a class that is gone widens its choice to the layer", UI, "wanted.classId && !room ? NO_FILTER : ", ""),
  one(33, "a dropped choice comes back later", UI, "if (dropped) setFilter(", "if (false) setFilter("),
  one(34, "a class's cell pressed again stays", UI, "filter.classId === classId && samePick(filter.pick, p) ? back(NO_FILTER) : ", ""),
  one(35, "«كل الطلاب» leaves the search", UI, "const back = (next: DashboardFilter) => { setSearch(\"\"); ", "const back = (next: DashboardFilter) => { "),
  one(36, "the keyboard stays above", UI, " list.current?.focus({ preventScroll: true });", ""),
  one(37, "another scope opens with the choice of the one before", PAGE, " setShown(NO_FILTER);", ""),
  one(38, "a subject in two requirements brings its units twice", ENGINE, "    if (ids.length) add(ids.reduce((a, b) => (more(b) > more(a) ? b : a)));", "    if (ids.length) gain.set(String(gain.size), unitsOf(ids.reduce((a, b) => (more(b) > more(a) ? b : a))));"),
  one(22, "what waits for exams is not told apart", UI, "holds={holds.filter(h => !h.waiting)}", "holds={holds}")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr47", title: "BGR47 the dashboard", tests: TESTS, mutants: MUTANTS });

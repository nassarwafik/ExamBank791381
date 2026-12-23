#!/usr/bin/env node
// BGR47 — «بجروتي+»: mutation proof for the dashboard (design record docs/enterprise-bagrut-bgr-plan.md §61): a share never says all or
// nobody when it is not so, a student counts once under a reason, a pressed number shows exactly its students, and a follow-up that is
// due is never hidden by a search or by a page left open. Files are restored byte for byte. Sequential.
//
//   node scripts/mutate-bgr47.mjs              # the whole campaign, with a baseline run
//   node scripts/mutate-bgr47.mjs BGR47-M1    # one mutant (no baseline run)
import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrut.dashboard.bgr47.test.tsx"];
const VIEW = "src/bagrutScreens/bagrutDashboardView.ts", UI = "src/bagrutScreens/BagrutDashboard.tsx", PAGE = "src/bagrutScreens/BagrutPage.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR47-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "one of 300 is «0%»", VIEW, "if (count > 0 && percent === 0)", "if (false)"),
  one(2, "299 of 300 is «100%»", VIEW, "count < total && percent === 100 ? 99 : percent", "percent"),
  one(3, "a student held by two reasons is «only» of each", VIEW, "if (mine.length === 1 && ", "if ("),
  one(4, "the same units are said twice", VIEW, "return r.earned + open.reduce((a, b) => a + b, 0) >= r.min ? [] : ", "return "),
  one(5, "units he cannot reach are said to wait for exams", VIEW, "if (r.reachable < r.min) return [{ key: \"unitsPlan\"", "if (false) return [{ key: \"unitsPlan\""),
  one(6, "a 5-unit subject still open is said twice", VIEW, "return r.earned + open.filter(u => u >= 5).length >= r.min ? [] : ", "return "),
  one(7, "the rare reasons come first", VIEW, "b.students.length - a.students.length", "a.students.length - b.students.length"),
  one(8, "«only» shows everyone the reason holds", VIEW, "pick.only ? hold.only : hold.students", "hold.students"),
  one(9, "a student without a status is not in his card", VIEW, "(r.status ?? \"unknown\") === pick.status", "r.status === pick.status"),
  one(10, "an unreachable requirement is said to wait for exams", VIEW, "لا يُبلَغ النجاح بالعلامات المسجَّلة\" }]", "لا يُبلَغ النجاح بالعلامات المسجَّلة\", waiting: true }]"),
  one(11, "a due follow-up is hidden while searching", UI, "{due.length > 0 && (", "{due.length > 0 && !found && ("),
  one(12, "the day is the one the page was opened on", UI, "    const timer = window.setInterval(read, 60_000);", "    const timer = 0;"),
  one(13, "a computer that wakes keeps yesterday", UI, "    document.addEventListener(\"visibilitychange\", read);\n", ""),
  one(14, "a choice nobody answers to leaves its name on the page", UI, "pick: picked.length ? wanted.pick : null", "pick: wanted.pick"),
  one(15, "the search is held to the pressed class", UI, "everyone.filter(", "rows.filter("),
  one(16, "the class's cell shows the layer", UI, "show({ classId: h.classId, pick: { status: s } })", "show({ classId: null, pick: { status: s } })"),
  one(17, "zeros without active rules", UI, "const columns = compiled ? STATUS_ORDER : [];", "const columns = STATUS_ORDER;"),
  one(18, "students without a status are not counted", UI, "{compiled && unknown > 0 && card(", "{false && card("),
  one(19, "pressing again does not take the choice off", UI, "samePick(filter.pick, p) ? null : p", "p"),
  one(20, "the focus is lost with «عرض كل الطلاب»", UI, "setFilter({ ...filter, pick: null }); allButton.current?.focus();", "setFilter({ ...filter, pick: null });"),
  one(21, "a card opened and closed loses the choice", PAGE, " filter={shown} onFilter={setShown}", ""),
  one(23, "as many students: by the alphabet, not the engine's order", VIEW, "b.students.length - a.students.length", "b.students.length - a.students.length || a.key.localeCompare(b.key)"),
  one(22, "what waits for exams is not told apart", UI, "holds={holds.filter(h => !h.waiting)}", "holds={holds}")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr47", title: "BGR47 the dashboard", tests: TESTS, mutants: MUTANTS });

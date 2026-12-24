#!/usr/bin/env node
// BGR53 / BGR55 — «بجروتي+»: mutation proof for the principal's page, the week's snapshot and the printed sheets (design record
// docs/enterprise-bagrut-bgr-plan.md §67). What is mutated: what the principal may read (no group of fewer than five named), the comparison
// with an earlier snapshot, when a snapshot is kept by itself, and what each sheet says.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr53.mjs             # the whole campaign
//   node scripts/mutate-bgr53.mjs BGR53-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-principal-bgr53.test.js", "src/bagrutScreens/bagrut.principal.bgr53.test.tsx"];
const SMALL = "api/src/lib/bagrut/small-counts.js", REPORT = "api/src/lib/bagrut/report.js", SNAP = "api/src/lib/bagrut/snapshots.js", ROUTE = "api/src/functions/bagrut-reports.js";
const VIEW = "src/bagrutScreens/bagrutReportView.ts", PAGE = "src/bagrutScreens/BagrutSummary.tsx", TAB = "src/bagrutScreens/BagrutReports.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR53-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a reason of four students is named", SMALL, "h.students >= k && !small(h.apart", "h.students >= k - 1 && !small(h.apart"),
  one(2, "that there are other reasons is not said", SMALL, "moreHolds: !totalsHidden && !summary.holds.every(named)", "moreHolds: false"),
  one(3, "an exam nobody of a shown subject lacks is listed", SMALL, "!totalsHidden && e.students > 0", "!totalsHidden"),
  one(4, "how many of a few lack an exam", SMALL, "students: e.students >= k ? e.students : null", "students: e.students"),
  one(5, "the size behind the suppression is sent", SMALL, "summary.holds.filter(named).map(({ apart: _apart, ...h }) => h)", "summary.holds.filter(named)"),
  one(6, "the reasons in the order they were met", REPORT, ".sort((a, b) => b.students.size - a.students.size)", ""),
  one(7, "a student in two classes is held back twice", REPORT, "holds.get(key).students.add(s.userId);", "holds.get(key).students.add(room.classId + s.userId);"),
  one(8, "the coordinator's report carries the counts too", ROUTE, "holds: principal });", "holds: true });"),
  one(9, "yesterday's snapshot is the comparison", SNAP, "(await snapshotDays(container, cohortId, today)).filter(d => d <= addDays(today, -WEEK))", "(await snapshotDays(container, cohortId, today)).filter(d => d < today)"),
  one(10, "the oldest snapshot is the comparison", SNAP, ".slice(-3).reverse();", ".slice(-3);"),
  one(11, "an unreadable snapshot is compared with", SNAP, "docs.findIndex((doc, n) => validSnapshot(doc, cohortId, days[n]))", "docs.length - 1 < 0 ? -1 : 0"),
  one(12, "a small layer's earlier totals are shown", ROUTE, "before ? suppressTrendDays([before]) : []", "before ? [before] : []"),
  one(13, "a snapshot is due every day", SNAP, "days[days.length - 1] <= addDays(today, -WEEK);", "days[days.length - 1] < today;"),
  one(14, "… and never again after the first", SNAP, "days[days.length - 1] <= addDays(today, -WEEK);", "days[days.length - 1] < addDays(today, -WEEK * 100);"),
  one(15, "the server keeps the week's without asking whether it is due", ROUTE, "if (weekly && !(await weekDue(container, cohortId, today)))", "if (weekly && !cohortId)"),
  one(16, "the button too waits for the week", ROUTE, "weekly = snapshotting && body.weekly === true;", "weekly = snapshotting;"),
  one(17, "an archived layer is offered a snapshot", ROUTE, " && scope.cohort.status === \"active\"", ""),
  one(18, "reading one class offers the layer's snapshot", ROUTE, "!exporting && !onlyClass && !cards", "!exporting && !cards"),
  one(19, "a homeroom teacher is offered one", ROUTE, "scope.via === \"layer\" && scope.cohort", "scope.cohort"),
  one(20, "the lowest class first", VIEW, "b.eligible / b.students - a.eligible / a.students", "a.eligible / a.students - b.eligible / b.students"),
  one(21, "an empty class has a share", VIEW, "eligible === null || !c.students ? []", "eligible === null ? []"),
  one(22, "a fall is said to be a rise", VIEW, "(change > 0 ? \"ارتفعت", "(change !== 0 ? \"ارتفعت"),
  one(23, "a hidden count is printed as 0", VIEW, "shareText(by[k], total) + \")\" : \"\") : \"—\");", "shareText(by[k], total) + \")\" : \"\") : 0);"),
  one(24, "a hidden subject is printed as 0", VIEW, "(x.byStanding ? x.byStanding[k] ?? 0 : \"—\")", "(x.byStanding ? x.byStanding[k] ?? 0 : 0)"),
  one(25, "the sheet leaves out that there are other reasons", VIEW, "...(s.moreHolds ? ", "...(s.moreHolds && !min ? "),
  one(26, "the class meeting has the whole layer", VIEW, "...followUpRows(report).filter(s => s.classId === classId)", "...followUpRows(report)"),
  one(27, "the eligible are left out of the meeting", VIEW, ", ...mine.filter(s => s.status === \"eligible\")].map(", "].map("),
  one(28, "nowhere to write", VIEW, "next(s.studentId), WRITE]", "next(s.studentId), \"\"]"),
  one(29, "the subject report shows another subject's exam", VIEW, "y.studentId === id && y.subjects.some(z => z.subjectId === subjectId)", "y.studentId === id"),
  one(30, "who passed comes first", VIEW, "order(a.own.standing) - order(b.own.standing)", "order(b.own.standing) - order(a.own.standing)"),
  one(31, "a standing the screen does not know comes last", VIEW, "return i < 0 ? 0 : i;", "return i < 0 ? 99 : i;"),
  one(32, "the page does not say that there are other reasons", PAGE, "{s.moreHolds && <p", "{s.moreHolds && min === 0 && <p"),
  one(33, "the bar is not the share", PAGE, "(c.eligible / c.students) * 100", "(c.eligible / s.totals.students) * 100"),
  one(34, "what waits for the exams is not told apart", PAGE, "s.holds.filter(h => h.waiting === waiting)", "s.holds.filter(() => !waiting)"),
  one(35, "a print that failed says nothing", PAGE, "setPrintFailed(!printReport(", "setPrintFailed(!!printReport("),
  one(36, "the week's snapshot is asked for at every refresh", TAB, "if (!due || weekAsked.current === due) return;", "if (!answer) return;"),
  one(37, "the week's snapshot is not asked for", TAB, "bagrutApi.keepWeek(token, due).then(", "Promise.resolve({ snapshot: null as { day: string } | null }).then("),
  one(38, "a snapshot kept by itself is not said", TAB, "{weekKept && ", "{weekKept === \"-\" && "),
  one(39, "the homeroom teacher has the subject report", TAB, "{layer && report.subjects.length > 0 && (", "{report.subjects.length > 0 && ("),
  one(40, "a meeting without a class chosen", TAB, "disabled={Boolean(busy) || !cardsClass} onClick={() => void act(\"meeting\"", "disabled={Boolean(busy)} onClick={() => void act(\"meeting\""),
  // the independent review's findings
  one(41, "a requirement tells of the subject of a few in it", SMALL, " && !small(h.apart || 0, k);", ";"),
  one(42, "a small layer says whether there is a reason", SMALL, "moreHolds: !totalsHidden && ", "moreHolds: "),
  one(43, "an exam counts the students of a subject of a few", REPORT, "e.students.filter(x => x.subjects.some(y => !few(y.subjectId)))", "e.students"),
  one(44, "a student in two classes lacks an exam twice", REPORT, "students: new Set(e.students.filter(x => x.subjects.some(y => !few(y.subjectId))).map(x => x.studentId)).size", "students: e.students.filter(x => x.subjects.some(y => !few(y.subjectId))).length"),
  one(45, "only the first of the requirements of one name is looked at", REPORT, "slots.set(t.name, (slots.get(t.name) || []).concat(t.anyOf));", "slots.set(t.name, slots.get(t.name) || t.anyOf);"),
  one(46, "only the open requirement is looked at", REPORT, "h.kind !== \"slotOpen\" && h.kind !== \"slotUnreachable\"", "h.kind !== \"slotOpen\""),
  one(47, "what waits for the exams is not sent", REPORT, "waiting: h.waiting === true, students: h.students.size", "waiting: false, students: h.students.size"),
  one(48, "a listing that fails takes the coordinator's report down", ROUTE, "await optional(weekDue(container, cohortId, today), false)", "await weekDue(container, cohortId, today)"),
  one(49, "… and the principal's page", ROUTE, "await optional(weekBefore(container, cohortId, today), null)", "await weekBefore(container, cohortId, today)"),
  one(50, "a day that has not come stops the week's snapshot", SNAP, "DAY_RE.test(d) && d <= today", "DAY_RE.test(d)"),
  one(51, "an empty layer is offered a snapshot", ROUTE, " && report.totals.students > 0 && ", " && "),
  one(52, "an empty layer keeps one by itself", ROUTE, "if (weekly && !report.totals.students)", "if (weekly && report.totals.students < 0)"),
  one(53, "a change under one point is «no change»", VIEW, "change === 0 ? \"لم", "diff === 0 ? \"لم"),
  one(54, "a standing the screen does not know is in no column", VIEW, "const other = taking.some(", "const other = false && taking.some("),
  one(55, "a status the screen does not know lacks nothing", VIEW, "s.status === \"eligible\" ? \"لا ينقصه", "s.status ? \"لا ينقصه"),
  one(56, "a subject's threshold is of rows, not students", SMALL, "small(people ?? x.taking, k)", "small(x.taking, k)"),
  one(57, "the totals' threshold is of rows, not students", SMALL, "summary.totals.people ?? summary.totals.students", "summary.totals.students")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr53", title: "BGR53 the principal and the reports", tests: TESTS, mutants: MUTANTS });

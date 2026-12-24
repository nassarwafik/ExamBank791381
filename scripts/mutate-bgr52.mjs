#!/usr/bin/env node
// BGR52 — «بجروتي+»: mutation proof for tasks and alerts (design record docs/enterprise-bagrut-bgr-plan.md §64). What is mutated: who may be
// given a task and who may change one; the fixed lists; whose numbers are counted, of which day, and that they name nobody; the exams ahead;
// and the screen's own promises (an outcome is asked for, a list that is not known is never said to be empty).
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr52.mjs             # the whole campaign
//   node scripts/mutate-bgr52.mjs BGR52-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-tasks-bgr52.test.js", "src/bagrutScreens/bagrutTasks.bgr52.test.ts", "src/bagrutScreens/bagrut.tasks.bgr52.test.tsx"];
const REC = "api/src/lib/bagrut/records.js", LIB = "api/src/lib/bagrut/tasks.js", SCOPE = "api/src/lib/bagrut/scope.js", SAVE = "api/src/functions/bagrut-records.js", ROUTE = "api/src/functions/bagrut-tasks.js";
const PURE = "src/bagrutScreens/bagrutTasks.ts", TAB = "src/bagrutScreens/BagrutTasks.tsx", PARTS = "src/bagrutScreens/BagrutTaskParts.tsx", CARD = "src/bagrutScreens/BagrutInterventions.tsx", ENTRY = "src/bagrutScreens/bagrutEntry.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR52-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a task is given to anybody", REC, "if (wanted !== current && wanted !== ctx.actor && !(Array.isArray(ctx.assignable) && ctx.assignable.includes(wanted))) throw", "if (typeof wanted !== \"string\") throw"),
  one(2, "a homeroom teacher gives tasks to others", SAVE, "if (!layer || !ops.some(", "if (!ops.some("),
  one(3, "anybody of the layer may hold a task of any student", LIB, "s.coordinator || classIds.some(id => s.classIds.includes(id))).map", "s.coordinator || s.classIds.length > 0).map"),
  one(4, "a task given to another needs no day", REC, "if (assignee !== ctx.actor && followUp === null) throw", "if (assignee === \"\" && followUp === null) throw"),
  one(5, "a given task loses its day on a change", REC, "if (assignee !== ctx.actor && followUp === null && (op", "if (assignee === \"\" && followUp === null && (op"),
  one(6, "a homeroom teacher changes the coordinator's task", REC, "before.createdBy === ctx.actor && responsibleOf(before) === ctx.actor", "responsibleOf(before) === ctx.actor"),
  one(7, "every caller manages tasks", SAVE, "manageTasks: layer,", "manageTasks: true,"),
  one(8, "a finished task is changed", REC, 'if (before.status !== "open") throw', 'if (before.status === "") throw'),
  one(9, "any priority is kept", REC, "if (!TASK_PRIORITIES.includes(wanted)) throw", "if (!wanted) throw"),
  one(10, "any outcome is kept", REC, "if (outcome !== null && !TASK_OUTCOMES.includes(outcome)) throw", "if (outcome === \"\") throw"),
  one(11, "whatever an update carries is kept", REC, "const after = { ...before, followUp, assignee, priority:", "const after = { ...before, ...op, kind: undefined, followUp, assignee, priority:"),
  one(12, "an update may set a day before the task's own", REC, "(!validDay(followUp) || followUp < before.date)", "(!validDay(followUp))"),
  one(13, "a task recorded before this phase is nobody's", REC, 'String(iv.assignee || iv.createdBy || "")', 'String(iv.assignee || "")'),
  one(14, "the same again is written again", REC, 'after.priority === (before.priority || "normal")) return null;', 'after.priority === "") return null;'),
  one(15, "a suspended account is offered", LIB, 'accounts[i].status !== "suspended" && ', ""),
  one(16, "everybody's tasks are counted", LIB, "if (isDue(iv, today) && responsibleOf(iv) === account)", "if (isDue(iv, today))"),
  one(17, "today's task is not due yet", LIB, "iv.followUp <= today;", "iv.followUp < today;"),
  one(18, "a finished task is counted", LIB, 'iv.status === "open" && typeof iv.followUp', "typeof iv.followUp"),
  one(19, "an exam of the eighth day is counted", LIB, "until: addDays(today, EXAM_ALERT_DAYS)", "until: addDays(today, EXAM_ALERT_DAYS + 1)"),
  one(20, "today's exam is over", LIB, "e.date >= today && (until", "e.date > today && (until"),
  one(21, "a task held by two of his scopes counts twice", LIB, "return { due: due.size, reviews: reviews.size, exams: exams.size, scopes: out };", "return { due: out.reduce((n, s) => n + s.due, 0), reviews: reviews.size, exams: exams.size, scopes: out };"),
  one(22, "an archived layer alerts", SCOPE, "if (entry.archived || (!entry.layer", "if ((!entry.layer"),
  one(23, "a view resolves no scope", ROUTE, "if (!scope.ok) return scope.response;", "if (!scope.ok && scope.never) return scope.response;"),
  one(24, "a failed read is «no tasks»", ROUTE, "return { status: 503,", "return { status: 200,"),
  one(25, "any method is answered", ROUTE, 'request.method !== "GET"', 'request.method === "NONE"'),
  one(26, "the UTC day decides", ROUTE, "const today = schoolToday(nowMs)", "const today = new Date(nowMs).toISOString().slice(0, 10)"),
  one(27, "a class's exams are those of the whole layer", LIB, "read.homerooms.filter(h => scope.classIds.includes(h.classId))", "read.homerooms"),
  one(30, "a student in two classes has each task twice", PURE, "return seen.has(id) ? false : Boolean(seen.add(id));", "return Boolean(seen.add(id));"),
  one(31, "the high priority is not first", PURE, "high(a) - high(b) || ", ""),
  one(32, "a task that ended without an outcome is hidden", PURE, "by[task.outcome] += 1; else unsaid += 1;", "by[task.outcome] += 1;"),
  one(33, "a homeroom teacher is offered to edit any task of hers", PURE, 'me !== "" && iv.createdBy === me && ', 'me !== "" && '),
  one(34, "without the names it says there are no tasks", TAB, 'const shown: TaskFilter = !answer ? "all" :', 'const shown: TaskFilter = !answer ? "mine" :'),
  one(35, "an archived layer offers to change", TAB, "{!archived && (editing", "{(editing"),
  one(36, "a refused save is said to be saved", TAB, "if (r && r.ok) { setNotice(", "if (r) { setNotice("),
  one(37, "«أُنجز» closes without asking", PARTS, "onClick={() => setAsking(true)}", 'onClick={() => onClose("improved")}'),
  one(38, "the other class's teacher is offered", TAB, "staff={layer && answer ? staffOf(staff, r.classIds) : null}", "staff={layer && answer ? staff : null}"),
  // the findings of the independent review of 42eb64ba (§64.6)
  one(45, "only the student's first class counts", SCOPE, "classId: classIds[0], classIds }", "classId: classIds[0], classIds: [classIds[0]] }"),
  one(46, "an ended trial is offered", LIB, " && !trialEnded(accounts[i], nowMs)", ""),
  one(47, "a class that is not the teacher's counts", LIB, 'if (typeof owner !== "string" || !ownsClassroom(rooms[i], classId, owner)) return;', 'if (typeof owner !== "string") return;'),
  one(48, "a student in two classes waits twice", LIB, "    if (counted.has(s.userId)) continue;   // a student in two classes of the layer waits once\n", ""),
  one(49, "an edit sends every field as it was opened", PARTS, "useState<TaskEdit>({})", "useState<TaskEdit>({ assignee: responsibleOf(task), followUp: task.followUp || \"\", priority: task.priority || \"normal\" })"),
  one(50, "the tab has no way through the second factor", TAB, "(await run(() => bagrutApi.save(token, scopeRef, [{ studentId: row.studentId, expectedRev: row.rev, ops: [op] }])))", "(await bagrutApi.save(token, scopeRef, [{ studentId: row.studentId, expectedRev: row.rev, ops: [op] }]))"),
  one(51, "finishing a task closes another's edit", TAB, 'if (op.kind === "intervention.update") setEditing("")', 'setEditing("")'),
  one(52, "a refused task clears the form", CARD, "return;   // refused: what was typed stays", "setType(\"\");   // refused: what was typed stays"),
  one(53, "a responsible chosen before the names failed is still sent", CARD, "(layer && answer && assignee) || me", "assignee || me"),
  one(54, "the log hides who holds the task", "src/bagrutScreens/BagrutChanges.tsx", "changeValueText(c, c.after, staffName)", "changeValueText(c, c.after)"),
  one(55, "the log offers a revert the server refuses", "src/bagrutScreens/BagrutChanges.tsx", "c.applied && revertible(c.kind) && ", "c.applied && "),
  one(56, "a task saved on the card leaves the button's number", "src/bagrutScreens/BagrutStudentCard.tsx", 'if (ops.some(op => op.kind.startsWith("intervention."))) onTasksChanged?.();', ""),
  one(57, "a new session inherits the number", ENTRY, "answer && answer.token === token ?", "answer ?"),
  one(58, "a page left open never asks again", ENTRY, "const timer = setInterval(again, 60_000);", "const timer = 0;"),
  one(39, "the card gives a task to another without a day", CARD, 'if (to !== me && !followUp) {', 'if (to === "" && !followUp) {'),
  one(40, "the button's number is not asked for again after a change", "src/bagrutScreens/BagrutPage.tsx", "await reload(); onTasksChanged?.();", "await reload();"),
  one(41, "a failure clears the number", ENTRY, "if (live && j && Array.isArray(j.scopes)) setAnswer(", "if (live && !j) setAnswer(null); else if (live && j && Array.isArray(j.scopes)) setAnswer("),
  one(42, "the numbers are asked for by an account outside the module", ENTRY, "if (!enabled || !token) return;\n    let live = true;\n    const asked", "if (!token) return;\n    let live = true;\n    const asked"),
  one(43, "the shell shows a zero", "src/shell/TeacherAppShell.tsx", "alertsTotal(bagrutAlerts) > 0", "alertsTotal(bagrutAlerts) >= 0"),
  one(44, "on a phone the number is nowhere at sight", "src/shell/TeacherAppShell.tsx", "{bagrutNumber && <span className=\"eb-bottom-badge\"", "{bagrutNumber && drawerOpen && <span className=\"eb-bottom-badge\"")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr52", title: "BGR52 tasks and alerts", tests: TESTS, mutants: MUTANTS });

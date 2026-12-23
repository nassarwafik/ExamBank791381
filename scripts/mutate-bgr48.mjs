#!/usr/bin/env node
// BGR48 — «بجروتي+»: mutation proof for the grade table used like a sheet (design record docs/enterprise-bagrut-bgr-plan.md §60): a pasted
// grade never lands on the wrong student or questionnaire, a saved cell never comes back by undo, a student with something unsaved is
// never hidden. Each mutant removes one guarantee; a test must fail for it. Files are restored byte for byte. Sequential.
//
//   node scripts/mutate-bgr48.mjs              # the whole campaign, with a baseline run
//   node scripts/mutate-bgr48.mjs BGR48-M1    # chosen mutants (no baseline run)
import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["src/bagrutScreens/bagrutGrid.bgr48.test.ts", "src/bagrutScreens/bagrut.grid.bgr48.test.tsx"];
const GRID = "src/bagrutScreens/bagrutGrid.ts", TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR48-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a paste with a problem is applied in part", GRID, "  if (out.problems.length) return { ...out, cells: 0, replaced: 0, unchanged: 0, magens: [], sample: [] };\n", ""),
  one(2, "a block wider than the subject goes on", GRID, "  if (at.column + width > columns.length) {", "  if (false) {"),
  one(3, "rows past the last student are dropped in silence", GRID, "if (!s && r.some(Boolean)) {", "if (false) {"),
  one(4, "names are never recognised", GRID, "  const byName = hasNames(block);", "  const byName = false;"),
  one(5, "a status word in the first column is taken for a name", GRID, "parseCell(x).kind === \"invalid\" && /", "/"),
  one(6, "two students of one name: the first gets the grade", GRID, "        : same.length > 1 ?", "        : same.length > 9 ?"),
  one(7, "a name written twice gets a grade", GRID, "(times.get(foldName(r[0])) || 0) > 1 ?", "false ?"),
  one(8, "by name, a subject the student does not learn is filled", GRID, "        : !at.open(same[0]) ?", "        : false ?"),
  one(9, "by position, a subject the student does not learn is filled", GRID, "      if (!at.open(s)) {", "      if (false) {"),
  one(10, "a computed final takes a pasted value in silence", GRID, "if (col.kind !== \"questionnaire\") { out.problems.push(where + \": يُحسب ولا يُكتب\"); continue; }", "if (col.kind !== \"questionnaire\") continue;"),
  one(11, "a value that is not a grade is skipped in silence", GRID, "\" ولا كلمة حالة\" : \"\")); continue; }", "\" ولا كلمة حالة\" : \"\")); out.problems.pop(); continue; }"),
  one(12, "a status word is pasted as a magen", GRID, " || (at.field === \"magen\" && read.kind !== \"grade\")", ""),
  one(13, "a magen where the questionnaire has none", GRID, "      if (at.field === \"magen\" && !col.hasMagen) {", "      if (false) {"),
  one(14, "a questionnaire with several attempts is written over", GRID, "      if (!cell.editable) { (byName", "      if (false) { (byName"),
  one(15, "a magen goes into the grade", GRID, "draftKey(s.userId, col.key, at.field)", "draftKey(s.userId, col.key)"),
  one(16, "replacing a stored grade is not counted", GRID, "      if (shown) out.replaced++;\n", ""),
  one(17, "the paste starts at the first student", GRID, "at.rows[start + i]", "at.rows[i]"),
  one(18, "an empty pasted cell moves the next ones up", GRID, "  while (rows.length && rows[rows.length - 1].every(x => !x)) rows.pop();", "  for (let i = rows.length - 1; i >= 0; i--) if (rows[i].every(x => !x)) rows.splice(i, 1);"),
  one(19, "undo applies to drafts it does not lead to", GRID, "(steps.at === now ? steps : NO_STEPS)", "steps"),
  one(20, "a new change keeps the way forward", GRID, ".slice(-STEPS_MAX), future: [] };", ".slice(-STEPS_MAX), future: steps.future };"),
  one(21, "a status word counts as missing", GRID, "return cell.editable && !cell.shown; }", "return cell.editable && parseCell(cell.shown).kind !== \"grade\"; }"),
  one(22, "a student with no final comes first", GRID, "result.final === null ? Infinity", "result.final === null ? -Infinity"),
  one(23, "the arrow leaves from inside a number", GRID, "  if (from !== to) return false;\n", "  return true;\n"),
  one(24, "an Arabic word is read left to right", GRID, "  const rtl = /[\\u0590-\\u08ff]/.test(value);", "  const rtl = false;"),
  one(25, "a paste goes by the class's order, not the screen's", TABLE, "rows: visible, studentId", "rows: students, studentId"),
  one(26, "one typed value is taken from the browser", TABLE, "busy || !isBlock(text)) return;", "busy) return;"),
  one(27, "«الناقص فقط» hides what is not saved", TABLE, "...pending.map(x => x.student.userId), ", ""),
  one(28, "every letter typed is a step", TABLE, "typing.current === key && steps.at === drafts)", "false)"),
  one(29, "coming back to a cell joins the step before", TABLE, "data-cell={examKey} onFocus={() => { typing.current = null; }}", "data-cell={examKey}"),
  one(30, "Ctrl+Z does nothing on an Arabic keyboard", TABLE, "e.code === \"KeyZ\" ? \"z\"", "false ? \"z\""),
  one(31, "a save that fails whole takes the steps", TABLE, "    if (saved.size) onDrafts(now =>", "    onDrafts(now =>"),
  one(32, "the finals of several subjects are an order", GRID, " && subjectIds.length === 1) {", ") {"),
  one(33, "the left arrow goes right", TABLE, "e.key === \"ArrowLeft\" ? 1 : -1", "e.key === \"ArrowLeft\" ? -1 : 1"),
  one(34, "a report stays after what it tells was undone", TABLE, "    setFromJson(null); setPasted(null);   // what", "    // what"),
  one(35, "undo by the keyboard does not show the cell", TABLE, "    if (focus) Array", "    if (false) Array"),
  one(36, "«تجاهل غير المحفوظ» cannot be undone", TABLE, "onClick={() => { replaceDrafts({});", "onClick={() => { onDrafts({});"),
  one(37, "the whole class's cells refuse a paste they can be typed in", TABLE, "open: s => (entry && everyone) || entryTakes(", "open: s => entryTakes("),
  one(38, "a status word erases a magen in silence", GRID, " out.magens.push(where + \": مجين \" + cell.magenShown);", " void 0;"),
  one(39, "headings that contradict the columns are thrown away", GRID, "if (x ? !known.includes(foldName(x)) : over && width > 1)", "if (false)"),
  one(40, "a column with values and no heading passes", GRID, " : over && width > 1)", " : false)"),
  one(41, "a magen beside its grade goes to the next questionnaire", GRID, "  if (magen) out.problems.push(", "  if (false) out.problems.push("),
  one(42, "a list's own numbers pass for grades", GRID, "if (run.length > 1 &&", "if (false &&"),
  one(43, "rows are followed while a filter hides students", GRID, "    if (at.filtered && block.length > 1) {", "    if (false) {"),
  one(44, "a magen beside a stored «absent» is pasted and blocks the save", GRID, "    if (invalid.length) out.problems.push(", "    if (false) out.problems.push("),
  one(45, "another word of the stored status is a change", GRID, " === read.status;", " === read.status && false;"),
  one(46, "an appeal's own grade is a change", GRID, " || now.status === \"appeal\")", ")"),
  one(47, "a row goes away while it is typed in", TABLE, "...held, ...pending", "...pending"),
  one(48, "«الناقص فقط» hides a refused student", TABLE, "...pending.map(x => x.student.userId), ...Object.keys(refused)]", "...pending.map(x => x.student.userId)]"),
  one(49, "undo in another subject says nothing", TABLE, "    setNotice((back ?", "    if (false) setNotice((back ?"),
  one(50, "undo crosses to another class", TABLE, "setClassId(e.target.value); setSteps(NO_STEPS);", "setClassId(e.target.value);"),
  one(51, "undo while a save runs", TABLE, "    if (busy || !to ||", "    if (!to ||"),
  one(52, "typing back to what it was is a step", GRID, "if (joined && before && !changedKeys(before, next).length) return", "if (false) return"),
  one(54, "a class column with gaps is followed over students who are not shown", GRID, "    if (at.partial && ", "    if (false && "),
  one(55, "the table does not say that students are not shown", TABLE, "partial: rows.length < students.length", "partial: false"),
  one(56, "a cleared cell joins the cell before", TABLE, "after.past.length < steps.past.length ? null : key", "key"),
  one(57, "a line under the students is read as headings", GRID, "if (!rowOf.some(Boolean) && !at.students", "if (!at.students"),
  one(58, "a column the first student has nothing in is not named", GRID, "      if (!out.sample.some(x => x.name === name(col))) out", "      if (touched.length === 1) out"),
  one(59, "a second table with other columns is read as the first", GRID, "      if (values[i].some((x, j) => x && columns.some(", "      if (false && values[i].some((x, j) => x && columns.some("),
  one(60, "nothing says that students are not on the screen", GRID, "partial: !byName && at.partial && block.length > 1", "partial: false"),
  one(53, "the cell shows a magen its status word will erase", TABLE, "{erased && !typedMagen ?", "{false ?")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr48", title: "BGR48 the grade table used like a sheet", tests: TESTS, mutants: MUTANTS });

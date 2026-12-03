#!/usr/bin/env node
// BGR5 — «بجروتي+»: mutation proof for the teacher's and the owner's screens (GRADING and AUTHORITY invariants as they reach the screen,
// AGENTS.md §9; design record docs/enterprise-bagrut-bgr-plan.md §19). The server decides everything — proven in BGR2–BGR4 — so what
// is mutated here is what the SCREEN adds: what a typed cell means (never a zero, never a silent overwrite), what each role is offered,
// the second factor on the screen, and what the browser keeps. Each mutant plants ONE defect and runs the phase's test files. Same
// engine and rules as scripts/mutate-trial.mjs (byte-for-byte, hash-verified restore). The killing test reported for a mutant is EVERY
// failed test of its run, not the first one: a test that fails for another reason must be visible, not hidden behind a «KILLED».
//
//   node scripts/mutate-bgr5.mjs            # the whole campaign
//   node scripts/mutate-bgr5.mjs BGR5-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = [
  "src/bagrutScreens/bagrutView.bgr5.test.ts", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx", "src/bagrutScreens/bagrut.screens.bgr5.test.tsx",
  "src/shell/TeacherAppShell.bgr5.test.tsx", "src/shell/teacherNav.test.ts", "src/owner/OwnerBagrut.bgr5.test.tsx"
];
const VIEW = "src/bagrutScreens/bagrutView.ts";
const TABLE = "src/bagrutScreens/BagrutClassTable.tsx";
const CLIENT = "src/bagrutScreens/bagrutApi.ts";
const PAGE = "src/bagrutScreens/BagrutPage.tsx";
const CHANGES = "src/bagrutScreens/BagrutChanges.tsx";
const RETRY = "src/bagrutScreens/useSecondFactorRetry.tsx";
const CARD = "src/bagrutScreens/BagrutStudentCard.tsx";
const IMPORT = "src/bagrutScreens/BagrutImport.tsx";
const ENTRY = "src/bagrutScreens/bagrutEntry.ts";
const SHELL = "src/shell/TeacherAppShell.tsx";
const OWNER = "src/owner/OwnerBagrut.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR5-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // What a typed cell means.
  one(1, "an empty cell is read as a zero", VIEW, '  if (!t) return { kind: "empty" };', '  if (!t) return { kind: "grade", value: 0 };'),
  one(2, "a grade above 100 is accepted", VIEW, 'return isGrade(value) ? { kind: "grade", value } : { kind: "invalid" }; }', 'return { kind: "grade", value }; }'),
  one(3, "a text the screen cannot read becomes a zero", VIEW, '? { kind: "status", status: STATUS_WORDS[t] } : { kind: "invalid" };', '? { kind: "status", status: STATUS_WORDS[t] } : { kind: "grade", value: 0 };'),
  one(4, "a refused cell still sends its questionnaire", VIEW, "    if (invalid.includes(examKey) || invalid.includes(magenKey)) continue;\n", ""),
  one(5, "a questionnaire with several attempts is edited from the table", VIEW, "  if (live.length > 1) {\n    const read =", "  if (live.length > 99) {\n    const read ="),
  one(6, "a deleted attempt still counts as the questionnaire's attempt", VIEW, "(record.grades[key] || []).filter(a => a.deleted !== true);", "(record.grades[key] || []);"),
  one(7, "a status word keeps the old grade beside it", VIEW, 'else if (exam.kind === "status") { next.status = exam.status; next.exam = null; next.magen = null; }', 'else if (exam.kind === "status") { next.status = exam.status; }'),
  one(8, "a number over an existing attempt becomes a second attempt", VIEW, 'ops.push({ kind: "grade.set", questionnaire: key, ...(now ? { attemptId: now.attemptId } : {}), ...next });', 'ops.push({ kind: "grade.set", questionnaire: key, ...next });'),
  one(9, "a magen is accepted beside a blocking status", VIEW, '      if (next.status !== "graded" && next.status !== "appeal" && next.status !== "not_taken") { invalid.push(magenKey); continue; }\n', ""),
  one(10, "a magen is accepted where the rule has none", VIEW, ' || (magen.kind === "grade" && !rule.magen)) invalid.push(magenKey);', ") invalid.push(magenKey);"),
  // The class table's save.
  { id: "BGR5-M11", what: "the table saves while a cell is unreadable", edits: [
    { file: TABLE, find: "    if (busy || !changed.length || invalid.size) return;", replace: "    if (busy || !changed.length) return;" },
    { file: TABLE, find: "disabled={busy || !cells || invalid.size > 0} onClick={() => void save()}", replace: "disabled={busy || !cells} onClick={() => void save()}" }] },
  one(12, "a refused student's typed cells are dropped", TABLE, '.filter(([key, text]) => !(saved.has(key.split("|")[0]) && drafts[key] === text))', ".filter(() => false)"),
  one(13, "a refused student is not named", TABLE, 'setRefused(Object.fromEntries(results.filter(r => !r.ok).map(', 'setRefused(Object.fromEntries(results.filter(() => false).map('),
  // The second factor on the screen.
  one(14, "a wrong code signs the teacher out", CLIENT, '  if (response.status === 401 && code !== "MFA_CODE_REJECTED") {', "  if (response.status === 401) {"),
  one(15, "the server's «fresh factor needed» is treated as a plain failure", CLIENT, 'e.status === 403 && e.code === "BAGRUT_STEP_UP_REQUIRED";', 'e.status === 403 && e.code === "BAGRUT_STEP_UP";'),
  one(16, "records are requested before the factor was passed", PAGE, "const gated = Boolean(door && (door.needsFactor || factorNeeded));", "const gated = Boolean(door && factorNeeded);"),
  one(17, "a cancelled second-factor dialog still sends the action again", RETRY, "      if (!ok) throw new SecondFactorCancelled();\n", ""),
  // What each role is offered.
  one(18, "a homeroom teacher gets the coordinator's tabs and tools", PAGE, '  const layer = door.scope === "layer";', "  const layer = true;"),
  one(19, "the revert button is offered to everyone", CHANGES, "{canRevert && <td>{c.applied && <button", "{<td>{c.applied && <button"),
  one(20, "the delete button is offered to everyone", CARD, '{canDelete && <button type="button" className="eb-bg-link is-danger"', '{<button type="button" className="eb-bg-link is-danger"'),
  // «At once, with her name and the time».
  one(21, "the open feed is never refreshed", CHANGES, "useAutoRefresh(load, { intervalMs: REFRESH_MS, enabled: !busy });", "useAutoRefresh(load, { intervalMs: REFRESH_MS, enabled: false });"),
  one(22, "the feed shows the account's id instead of the name", CHANGES, '<td><bdi>{c.actorName || "—"}</bdi></td>', "<td><bdi>{c.actor}</bdi></td>"),
  one(23, "the feed shows the time the page was read, not the change's", CHANGES, '<td><bdi dir="ltr">{whenText(c.at)}</bdi></td>', '<td><bdi dir="ltr">{whenText(new Date().toISOString())}</bdi></td>'),
  // The card and the import.
  one(24, "an unreadable attempt grade is sent to the server", CARD, '    if ((graded && exam.kind !== "grade") || (!graded && exam.kind !== "empty") || (magen.kind !== "empty" && magen.kind !== "grade")) {', "    if (false) {"),
  one(25, "every line of another class is accepted without a tick", IMPORT, "acceptOtherClass: acceptRows, acceptConflicts: acceptCells }));", "acceptOtherClass: preview.report.rows.map(r => r.key), acceptConflicts: acceptCells }));"),
  one(26, "every conflict with a manual entry is accepted without a tick", IMPORT, "acceptOtherClass: acceptRows, acceptConflicts: acceptCells }));", 'acceptOtherClass: acceptRows, acceptConflicts: preview.report.rows.flatMap(r => r.conflicts.map(q => r.key + ":" + q)).concat(["x"]) }));'),
  // The shell.
  one(27, "«بجروتي+» is in the sidebar of an account without a scope", SHELL, "          {bagrut && section(\"bagrut\", BAGRUT_SECTION_LABEL, [navButton(BAGRUT_NAV)])}", "          {section(\"bagrut\", BAGRUT_SECTION_LABEL, [navButton(BAGRUT_NAV)])}"),
  one(28, "«بجروتي+» is in the quick search of an account without a scope", SHELL, "navAllowed(id, access) && (id !== BAGRUT_NAV || bagrut))", "navAllowed(id, access))"),
  one(29, "an account with no cohort is shown the destination", ENTRY, "Array.isArray(j.cohorts) && j.cohorts.length > 0) });", "Array.isArray(j.cohorts)) });"),
  one(30, "another session inherits the previous answer", ENTRY, "answer && answer.token === token && answer.shown);", "answer && answer.shown);"),
  // The owner's section.
  one(31, "the enrolment code stays on screen after it was handed over", OWNER, 'onClick={() => setIssued(null)}>سلّمتُ الرمز، أخفِه</button>', 'onClick={() => undefined}>سلّمتُ الرمز، أخفِه</button>'),
  one(32, "«إلغاء» still removes", OWNER, '<button type="button" className="eb-owner-secondary" onClick={() => setPending(null)}>إلغاء</button>', '<button type="button" className="eb-owner-secondary" onClick={confirmPending}>إلغاء</button>'),
  one(33, "the owner's step-up refusal is shown as an error instead of asked", OWNER, '    if (r.code === "STEP_UP_REQUIRED") { setStepUp({ retry: () => send(call, onOk) }); return; }\n', ""),
  one(34, "the imported workspace account is offered as a coordinator", OWNER, "setTeachers(t.data.teachers.filter(x => CONSOLE_ACCOUNT.test(x.accountId)));", "setTeachers(t.data.teachers);"),
  one(35, "an archived class is offered as a homeroom", OWNER, 'setClasses(r.data.classes.filter(k => k.status === "active"));', "setClasses(r.data.classes);"),
  // What was typed and not saved, between a save and the next reading (added after the first run — record §19.5).
  one(36, "reading the card again replaces a plan she changed and did not save", CARD, '      if (settled.current.has("plan")) setPlanDraft(null);', "      setPlanDraft(null);"),
  one(37, "reading the card again replaces a staff note she typed and did not save", CARD, '      if (settled.current.has("note")) setNoteDraft(null);', "      setNoteDraft(null);"),
  one(38, "the card's next save is sent with the revision it was read at, not the one her last save answered", CARD, '        if (typeof r.rev === "number") setRev(r.rev);\n', ""),
  one(39, "a saved cell shows its old grade and can be typed over before the class is read again", TABLE, "    if (results.length) await onSaved();", "    if (results.length) void onSaved();"),
  one(40, "a cell corrected while the class was being read again is dropped with the saved ones", TABLE, ' && drafts[key] === text))', "))")
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
process.on("exit", restoreAll);

const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const results = [];
for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
  for (const e of m.edits) if (!originals.has(e.file)) { const buf = readFileSync(path.join(root, e.file)); originals.set(e.file, { buf, hash: sha(buf) }); }
  // Apply every edit to the ORIGINAL text of its file (several edits on one file are applied in sequence).
  const next = new Map();
  let invalid = "";
  for (const e of m.edits) {
    const source = next.get(e.file) ?? originals.get(e.file).buf.toString("utf8");
    const count = source.split(e.find).length - 1;
    if (count !== 1) { invalid = "INVALID (find matched " + count + "× in " + e.file + ")"; break; }
    next.set(e.file, source.replace(e.find, e.replace));
  }
  if (invalid) { results.push({ ...m, verdict: invalid }); console.log(m.id + " " + invalid); continue; }
  let verdict, killer = "";
  try {
    for (const [file, text] of next) writeFileSync(path.join(root, file), text);
    const run = spawnSync("npx", ["vitest", "run", ...TESTS], { cwd: root, encoding: "utf8", timeout: 600000 });
    if (run.error && run.error.code === "ETIMEDOUT") verdict = "TIMEOUT";
    else if (run.status === 0) verdict = "SURVIVED";
    else {
      const out = (run.stdout || "") + (run.stderr || "");
      const failed = [...new Set([...out.matchAll(/FAIL\s+(\S+)\s+>\s+([^\n]+)/g)].map(f => f[1] + " > " + f[2].trim()))];
      verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
      killer = failed.join("\n               ");
    }
  } finally {
    for (const file of next.keys()) {
      const { buf, hash } = originals.get(file);
      writeFileSync(path.join(root, file), buf);
      if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exit(3); }
    }
  }
  results.push({ ...m, verdict, killer });
  console.log(m.id + " " + verdict + " — " + m.what + (killer ? "\n    killed by: " + killer : ""));
}
const git = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
const status = git.stdout.trim();
console.log("\nBGR5 screens: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

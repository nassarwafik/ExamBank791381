#!/usr/bin/env node
// Phase PN1 — mutation proof for the student's project notices (docs/enterprise-project-notices-pn1.md, "Mutation proof"): a reminder,
// the hand-in notice and the congratulation are each sent once (the create-only marker, the teacher's hour, the school's week, one
// congratulation per standing approval); the weekly reminder runs only in the school's afternoon window, only for open classes whose
// form is open and only for students who can sign in; no mark reaches a reminder (the event, the stored event, the message); the
// bell, the push and the automatic message re-check the class, the project and the student; and a notice never fails the action.
// Same engine and rules as scripts/mutate-p11b.mjs (AGENTS.md §9): one mutant at a time, every mutated file restored byte-for-byte
// (sha256 verified, also on SIGINT / SIGTERM), a timeout is not a kill; the verdict is read from vitest's JSON report, never from
// its console text (the BGR27 lesson, scripts/lib/bagrut-mutation-runner.mjs).
//     node scripts/mutate-pn1.mjs [PN1-R1,PN1-W2]
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/project-notices-pn1.test.js", "src/projects/projectNotices.pn1.test.tsx", "api/tests/assignment-push-d4.test.js"];
const N = "api/src/lib/project-tracker/project-notices.js";
const C = "api/src/lib/notification-center.js";
const E = "api/src/lib/notification-events.js";
const P = "api/src/lib/event-push.js";
const T = "api/src/functions/project-tracker.js";
const S = "api/src/functions/student-project-exam-form.js";

export const MUTANTS = [
  { id: "PN1-R1", what: "a taken marker counts as reserved (every retry sends again)", edits: [{ file: N, find: "if (isConcurrencyConflict(e)) return false;", replace: "if (isConcurrencyConflict(e)) return true;" }] },
  { id: "PN1-R2", what: "a reminder ignores its marker", edits: [{ file: N, find: "if (!(await reserveOnce(container, key, nowMs, deps))) return { status: \"already\" };\n    const classId", replace: "await reserveOnce(container, key, nowMs, deps).catch(() => false);\n    const classId" }] },
  { id: "PN1-R3", what: "the teacher's key changes every minute instead of every hour", edits: [{ file: N, find: "new Date(nowMs).toISOString().slice(0, 13);", replace: "new Date(nowMs).toISOString().slice(0, 16);" }] },
  { id: "PN1-R4", what: "the weekly key changes every day instead of every week", edits: [{ file: N, find: "const weekStart = new Date(local - Math.max(0, day) * 86400000).toISOString().slice(0, 10);", replace: "const weekStart = new Date(local).toISOString().slice(0, 10); void day;" }] },
  { id: "PN1-R5", what: "the congratulation ignores its marker", edits: [{ file: N, find: "if (!(await reserveOnce(container, key, nowMs, deps))) return { status: \"already\" };\n    const state", replace: "await reserveOnce(container, key, nowMs, deps).catch(() => false);\n    const state" }] },
  { id: "PN1-R6", what: "the congratulation key drops the approval time (a new approval after a take-back sends nothing)", edits: [{ file: N, find: "\"completed|\" + projectCode + \"|\" + classroom.classId + \"|\" + studentId + \"|\" + String(approvedAt || now);", replace: "\"completed|\" + projectCode + \"|\" + classroom.classId + \"|\" + studentId;" }] },
  { id: "PN1-R7", what: "the bell event loses its dedupe key", edits: [{ file: N, find: "type: \"project_reminder\", dedupeKey: key,", replace: "type: \"project_reminder\"," }] },
  { id: "PN1-W1", what: "the weekly sweep runs at any hour", edits: [{ file: N, find: "if (!inWeeklyWindow(nowMs)) { out.skipped = true; return out; }", replace: "if (false) { out.skipped = true; return out; }" }] },
  { id: "PN1-W2", what: "the window's end hour is included (off by one)", edits: [{ file: N, find: "return h >= WEEKLY_WINDOW.fromHour && h < WEEKLY_WINDOW.toHour;", replace: "return h >= WEEKLY_WINDOW.fromHour && h <= WEEKLY_WINDOW.toHour;" }] },
  { id: "PN1-W3", what: "the window's start hour is excluded (off by one)", edits: [{ file: N, find: "return h >= WEEKLY_WINDOW.fromHour && h < WEEKLY_WINDOW.toHour;", replace: "return h > WEEKLY_WINDOW.fromHour && h < WEEKLY_WINDOW.toHour;" }] },
  { id: "PN1-W4", what: "the window is read in UTC, not the school's time zone", edits: [{ file: N, find: "timeZone: SCHOOL_TIME_ZONE, year", replace: "timeZone: \"UTC\", year" }] },
  { id: "PN1-W5", what: "a class whose form is closed is reminded too", edits: [{ file: N, find: "if (!form || form.state !== \"open\") continue;", replace: "if (!form) continue;" }] },
  { id: "PN1-W6", what: "the sweep reminds login-disabled students", edits: [{ file: N, find: ".filter(u => u && u.role === \"student\" && u.active !== false);", replace: ".filter(u => u && u.role === \"student\");" }] },
  { id: "PN1-W7", what: "the sweep visits archived classes", edits: [{ file: N, find: "isSafeId(String(c.classId || \"\")) && normalizeClassStatus(c) === \"active\");", replace: "isSafeId(String(c.classId || \"\")));" }] },
  { id: "PN1-P1", what: "the reminder event carries the project's mark", edits: [{ file: N, find: "data: { projectCode, classId, source, ...content } }", replace: "data: { projectCode, classId, source, ...content, grade: projectGradeOf(state, now) } }" }] },
  { id: "PN1-P2", what: "the stored reminder keeps a mark field", edits: [{ file: E, find: "answered: cleanInt(s.answered), total: cleanInt(s.total), tracks };", replace: "answered: cleanInt(s.answered), total: cleanInt(s.total), tracks, grade: cleanScore(s.grade) };" }] },
  { id: "PN1-P3", what: "the reminder message states the project's mark", edits: [{ file: N, find: "reminderMessage(state.definition.title, content, source)", replace: "reminderMessage(state.definition.title, content, source) + \"\\nعلامتك في المشروع: \" + projectGradeOf(state, now)" }] },
  { id: "PN1-P4", what: "the congratulation stays after the approval is taken back", edits: [{ file: C, find: "if (!answers || answers.status !== \"approved\") return null;", replace: "void answers;" }] },
  { id: "PN1-P5", what: "the hand-in notice is never sent", edits: [{ file: S, find: "await (deps.notifyFormSubmitted || notices.notifyFormSubmitted)(container, { projectCode, classroom, studentId, submittedAt: r.body.submittedAt, nowMs: Date.parse(now) }, deps, obs);", replace: "void 0;" }] },
  { id: "PN1-A1", what: "a class that does not serve the student's project still reminds", edits: [{ file: N, find: "return !!served && String(served.classId) === String(classId);", replace: "return true;" }] },
  { id: "PN1-A2", what: "a listed id outside the class is reminded", edits: [{ file: N, find: "docs.forEach(u => { if (u && u.role === \"student\" && isStudentInClass(u, classId)) students.push(u); else out.notMember++; });", replace: "docs.forEach(u => { if (u && u.role === \"student\") students.push(u); else out.notMember++; });" }] },
  { id: "PN1-A3", what: "the message is written where the teacher offers no messaging", edits: [{ file: N, find: "{ classroom })).messages === true; }", replace: "{ classroom })).messages !== null; }" }] },
  { id: "PN1-A4", what: "the route accepts any number of ids", edits: [{ file: T, find: "ids.length > notices.MAX_TEACHER_BATCH ||", replace: "false ||" }] },
  { id: "PN1-A5", what: "the bell shows a project notice of a class the student left", edits: [{ file: C, find: "if (!open || !classHasProject(open.classroom, ev.projectCode)) return null;", replace: "if (false) return null;" }] },
  { id: "PN1-A6", what: "a push goes out for an archived class", edits: [{ file: P, find: "if (!classroom || normalizeClassStatus(classroom) === \"archived\" || !classHasProject(classroom, projectCode)) return { status: \"hidden\" };", replace: "if (!classroom) return { status: \"hidden\" };" }] },
  { id: "PN1-A7", what: "an archived class still gets the automatic message", edits: [{ file: N, find: "if (normalizeClassStatus(classroom) === \"archived\" || student.active === false) return null;", replace: "if (student.active === false) return null;" }] },
  { id: "PN1-N1", what: "a student with nothing left is reminded anyway", edits: [{ file: N, find: "if (!stagesLeft && !formNeedsWork(formState)) return null;", replace: "if (false) return null;" }] },
  { id: "PN1-N2", what: "the link leads to the stages even while the form needs work", edits: [{ file: N, find: "const reminderTarget = c => (formNeedsWork(c.formState) ? \"form\" : \"stages\");", replace: "const reminderTarget = c => (c.formState === \"returned\" ? \"form\" : \"stages\");" }] },
  { id: "PN1-F1", what: "the bell shows every approval's congratulation (no approval-time check)", edits: [{ file: C, find: "if (ev.approvedAt && ev.approvedAt !== String(answers.approvedAt || \"\")) return null;", replace: "void 0;" }] },
  { id: "PN1-F2", what: "the congratulation does not record its approval time", edits: [{ file: N, find: "...facts, approvedAt: String(approvedAt || \"\") } }", replace: "...facts } }" }] },
  { id: "PN1-F3", what: "the stored event drops the approval time", edits: [{ file: E, find: "remaining: cleanInt(s.remaining), approvedAt: cleanIso(s.approvedAt) };", replace: "remaining: cleanInt(s.remaining) };" }] },
  { id: "PN1-S1", what: "a failed congratulation fails the approval", edits: [{ file: N, find: "try { obs?.logWarn?.(\"project.notice.completed_failed\"", replace: "throw e; try { obs?.logWarn?.(\"project.notice.completed_failed\"" }] }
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

const work = mkdtempSync(path.join(tmpdir(), "mutate-pn1-"));
/** One vitest run → { verdict, failed: [test names] }, read from the JSON report. */
function runTests() {
  const report = path.join(work, "report.json");
  rmSync(report, { force: true });
  const run = spawnSync("npx", ["vitest", "run", ...TESTS, "--reporter=json", "--outputFile=" + report], { cwd: root, encoding: "utf8", timeout: 600000 });
  if (run.error && run.error.code === "ETIMEDOUT") return { verdict: "TIMEOUT", failed: [] };
  let json = null;
  try { json = JSON.parse(readFileSync(report, "utf8")); } catch { return { verdict: "ERROR (no report)", failed: [] }; }
  const failed = [];
  for (const f of json.testResults || []) for (const a of f.assertionResults || []) if (a.status === "failed") failed.push(path.relative(root, f.name) + " > " + a.fullName);
  if (failed.length) return { verdict: "KILLED", failed };
  if ((json.numFailedTestSuites || 0) > 0) return { verdict: "ERROR (suite did not run)", failed: [] };
  return { verdict: run.status === 0 ? "SURVIVED" : "ERROR (exit " + run.status + ")", failed: [] };
}

const base = runTests();
if (base.verdict !== "SURVIVED") { console.error("baseline is not green (" + base.verdict + "): " + base.failed.join("; ")); rmSync(work, { recursive: true, force: true }); process.exit(4); }
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const results = [];
for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
  for (const e of m.edits) if (!originals.has(e.file)) { const buf = readFileSync(path.join(root, e.file)); originals.set(e.file, { buf, hash: sha(buf) }); }
  const next = new Map();
  let invalid = "";
  for (const e of m.edits) {
    const source = next.get(e.file) ?? originals.get(e.file).buf.toString("utf8");
    const count = source.split(e.find).length - 1;
    if (count !== 1) { invalid = "INVALID (find matched " + count + "× in " + e.file + ")"; break; }
    next.set(e.file, source.replace(e.find, e.replace));
  }
  if (invalid) { results.push({ ...m, verdict: invalid }); console.log(m.id + " " + invalid); continue; }
  let r;
  try {
    for (const [file, text] of next) writeFileSync(path.join(root, file), text);
    r = runTests();
    if (r.verdict === "TIMEOUT") { const again = runTests(); r = again.verdict === "TIMEOUT" ? { verdict: "TIMEOUT (twice)", failed: [] } : again; }
  } finally {
    for (const file of next.keys()) {
      const { buf, hash } = originals.get(file);
      writeFileSync(path.join(root, file), buf);
      if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exit(3); }
    }
  }
  results.push({ ...m, verdict: r.verdict, killer: r.failed[0] || "" });
  console.log(m.id + " " + r.verdict + " — " + m.what + (r.failed[0] ? "\n    killed by: " + r.failed[0] : ""));
}
rmSync(work, { recursive: true, force: true });
const git = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
const status = git.stdout.trim();
console.log("\nPN1: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

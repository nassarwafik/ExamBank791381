#!/usr/bin/env node
// BGR6 — «بجروتي+»: mutation proof for the student's own card (AUTHORITY and GRADING invariants, AGENTS.md §9; design record
// docs/enterprise-bagrut-bgr-plan.md §20). What is mutated: who the route believes the student is (the plan's mutant M5 — «the student
// route takes the identifier from the request»), who has a card at all, what the fixed projection carries (never the manual estimate,
// the staff note or who entered a grade), that every number is the engine's and equals the coordinator's, and what the screen writes
// (a missing component is never a zero; another session's card is never shown). Each mutant plants ONE defect and runs the phase's
// test files. Same engine and rules as scripts/mutate-trial.mjs (byte-for-byte, hash-verified restore). The killing test reported for
// a mutant is EVERY failed test of its run, not the first one.
//
//   node scripts/mutate-bgr6.mjs            # the whole campaign
//   node scripts/mutate-bgr6.mjs BGR6-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/student-bagrut-bgr6.test.js", "src/student/StudentBagrut.bgr6.test.tsx", "src/student/studentBagrutView.bgr6.test.ts"];
const ROUTE = "api/src/functions/student-bagrut.js";
const SCOPE = "api/src/lib/bagrut/scope.js";
const VIEW = "api/src/lib/bagrut/student-card.js";
const TEXT = "src/student/studentBagrutView.ts";
const HOOK = "src/student/useStudentBagrut.ts";
const PAGE = "src/student/StudentBagrut.tsx";
const PORTAL = "src/StudentPortal.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR6-M" + id, what, edits: [{ file, find, replace }] });
const OWN_DOCUMENT = '    if (!studentId || String(student.userId || "") !== studentId) return reply(200, { ok: true, card: null });';
const SUBJECT_ID = '    const studentId = String(session.user.sub || "");';

export const MUTANTS = [
  // Who the route believes the student is (R8; the plan's M5).
  { id: "BGR6-M1", what: "the student route takes the identifier from the request (plan M5)", edits: [
    { file: ROUTE, find: SUBJECT_ID, replace: '    const studentId = String(new URL(request.url).searchParams.get("studentId") || session.user.sub || "");' },
    { file: ROUTE, find: OWN_DOCUMENT, replace: "" }] },
  one(2, "a request parameter overrides the session's subject (the record of the named student is refused only by luck)", ROUTE, SUBJECT_ID, '    const studentId = String(new URL(request.url).searchParams.get("studentId") || session.user.sub || "");'),
  one(3, "a session whose document is another student's is served", ROUTE, OWN_DOCUMENT, ""),
  one(4, "the stateless token check replaces the hardened session (an archived account or a revoked session gets in)", ROUTE,
    'const { requireActiveStudentSession } = require("../lib/student-auth");',
    'const { requireStudentAuth } = require("../lib/student-auth");\nconst requireActiveStudentSession = async (request, deps) => { const a = requireStudentAuth(request); if (!a.ok) return a; const container = deps.getContainer(); return { ok: true, user: a.user, container, student: (await require("../lib/platform-storage").downloadJsonOrNull(container, "platform/users/" + a.user.sub + ".json")) || {} }; };'),
  one(5, "a method other than GET is served", ROUTE, '    if (String(request.method || "GET").toUpperCase() !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });\n', ""),
  one(6, "a storage error is answered as «no card»", ROUTE, "    return unavailable();\n  }\n}", "    return reply(200, { ok: true, card: null });\n  }\n}"),
  one(7, "the answer may be cached", ROUTE, 'const NO_STORE = { "Cache-Control": "no-store", "Pragma": "no-cache" };', "const NO_STORE = {};"),
  one(8, "a cohort without an active rule set answers with an error instead of «nothing yet»", ROUTE, "    if (!rules) return reply(200, { ok: true, card: null });", "    if (!rules) return unavailable();"),
  one(9, "the identity number rides on the card", ROUTE, "className: place.className, ...card } });", "className: place.className, identityNumber: student.identityNumber, ...card } });"),
  one(10, "«ahead» is decided by a fixed day instead of the server's clock", ROUTE, "today: new Date(nowMs).toISOString().slice(0, 10) });", 'today: "2026-12-02" });'),
  // Who has a card at all.
  one(11, "a pointer alone grants a card (the cohort need not list the class)", SCOPE, "    if (!cohort || !(await isHomeroomOf(container, cohort, classId, deps))) continue;\n    const classroom", "    if (!cohort) continue;\n    const classroom"),
  one(12, "a homeroom whose class document is gone still gives a card", SCOPE, '    if (!classroom || String(classroom.classId || "") !== classId) continue;\n    return { cohort, classId, className: String(classroom.name || "") };', '    return { cohort, classId, className: String((classroom && classroom.name) || "") };'),
  one(13, "a document whose user id is not a safe identifier is given a card", SCOPE, 'if (!student || typeof student !== "object" || !isSafeId(String(student.userId || ""))) return null;', 'if (!student || typeof student !== "object") return null;'),
  one(14, "a student archived out of the home class keeps that class's card", SCOPE, "    if (!isSafeId(classId) || !isStudentInClass(student, classId)) continue;", "    if (!isSafeId(classId)) continue;"),
  one(15, "an unsafe class identifier reaches a storage path", SCOPE, "    if (!isSafeId(classId) || !isStudentInClass(student, classId)) continue;", "    if (!isStudentInClass(student, classId)) continue;"),
  one(16, "the walk over a student's classes is unbounded", SCOPE, "studentClassIds(student).slice(0, MAX_STUDENT_CLASSES)", "studentClassIds(student)"),
  // What the fixed projection carries (R9).
  one(17, "the manual estimate rides on the card", VIEW, "    passMark: c.rules.passMark, track,", "    passMark: c.rules.passMark, track, estimate: record.estimate ?? null,"),
  one(18, "the staff note rides on the card", VIEW, "    passMark: c.rules.passMark, track,", '    passMark: c.rules.passMark, track, note: String(record.staffNote || ""),'),
  one(19, "the «estimate disagrees» flag of the staff's view rides on the certificate", VIEW, "      status: certificate.status, reasons:", "      status: certificate.status, differs: engine.estimateDisagrees(record.estimate ?? null, certificate.status), reasons:"),
  one(20, "who entered a grade rides on the attempt", VIEW, '      status: String(a.status || ""), exam:', '      by: a.enteredBy, status: String(a.status || ""), exam:'),
  one(21, "a stored attempt is spread into the answer", VIEW, '      status: String(a.status || ""), exam:', '      ...a, status: String(a.status || ""), exam:'),
  one(22, "a deleted attempt is shown", VIEW, '    if (!a || typeof a !== "object" || a.deleted === true) continue;', '    if (!a || typeof a !== "object") continue;'),
  one(23, "a stored exam session is spread into the answer", VIEW, "    exams.push({ date: exam.date,", "    exams.push({ ...exam, date: exam.date,"),
  one(24, "the stored plan rides on the card", VIEW, "    subjects, others,", "    subjects, others, plan,"),
  // Every number is the engine's, and the coordinator's.
  one(25, "a missing component is answered as a zero", VIEW, 'gradeMilli: read.state === "counted" ? read.gradeMilli : null,', 'gradeMilli: read.state === "counted" ? read.gradeMilli : 0,'),
  one(26, "the required grade is one less than the engine's", VIEW, '{ kind: "required", grade: required.grade, remaining', '{ kind: "required", grade: required.grade - 1, remaining'),
  one(27, "«impossible» is answered as «guaranteed»", VIEW, 'if (required.kind === "impossible") return { kind: "impossible", bestFinal: required.bestFinal,', 'if (required.kind === "impossible") return { kind: "guaranteed", bestFinal: required.bestFinal,'),
  one(28, "an undecided subject (an exemption) is answered as an unreadable one", VIEW, 'return { kind: required.kind === "invalid" ? "invalid" : "needsDecision" };', 'return { kind: "invalid" };'),
  one(29, "every attempt is marked as the one that counts", VIEW, 'counted: read.state === "counted" && read.attemptId === a.attemptId', "counted: true"),
  one(30, "a grade outside the planned subjects is hidden from the student", VIEW, "    .map(q => questionnaireView(c, q.key, engine.readQuestionnaire(c, q.key, grades), null, grades, sessionLabel));", "    .map(q => questionnaireView(c, q.key, engine.readQuestionnaire(c, q.key, grades), null, grades, sessionLabel)).slice(0, 0);"),
  one(31, "an exam already behind is listed as ahead", VIEW, '    if (!open || typeof exam.date !== "string" || exam.date < today) continue;', '    if (!open || typeof exam.date !== "string") continue;'),
  one(32, "today's exam is not listed", VIEW, "|| exam.date < today) continue;", "|| exam.date <= today) continue;"),
  one(33, "an exam of a questionnaire already graded is listed", VIEW, '    else if (part.state === "missing" && !out.has(part.key)) out.set(part.key, part.pendingMagen);', "    else if (!out.has(part.key)) out.set(part.key, part.pendingMagen);"),
  one(34, "the questionnaires of the subject another subject is built on are not followed for exams", VIEW, '    if (part.kind === "subject") missingQuestionnaires(part.components, out);\n    else if', '    if (part.kind === "subject") continue;\n    else if'),
  one(35, "the exams are listed in the order of the sessions, not by date", VIEW, "  exams.sort((a, b) => a.date.localeCompare(b.date) || a.questionnaire.localeCompare(b.questionnaire));\n", ""),
  one(36, "the subjects are listed in the order of the plan, not of the rule set", VIEW, "const subjects = [...certificate.subjects].sort((a, b) => order.get(a.subjectId) - order.get(b.subjectId)).map(s => {", "const subjects = [...certificate.subjects].map(s => {"),
  one(37, "a school item not done is answered as done", VIEW, "done: plan.schoolItemsDone.includes(item.itemId) }))", "done: true }))"),
  // What the screen writes.
  one(38, "a missing component is written «0»", TEXT, '  return (c.missingReason && MISSING[c.missingReason]) || "لم تُمتحن بعد";', '  return "0";'),
  one(39, "a status borrows the number beside it", TEXT, '  if (a.status === "graded" || a.status === "appeal") {', '  if (a.status === "graded" || a.status === "appeal" || typeof a.exam === "number") {'),
  one(40, "a grade is rounded on the screen", TEXT, '  return rest ? whole + "." + String(rest).padStart(3, "0").replace(/0+$/, "") : String(whole);', "  return String(Math.round(milli / 1000));"),
  one(41, "an unknown certificate status is shown as «eligible»", TEXT, "? CERTIFICATE[status] : UNKNOWN_STATUS);", "? CERTIFICATE[status] : CERTIFICATE.eligible);"),
  one(42, "a subject whose final is missing is given a final line", TEXT, '  if (subject.state === "final" && subject.final !== null) return', '  if (subject.state === "final") return'),
  one(43, "an answer that is not «ok» is taken for a card", TEXT, '  if (!answer || typeof answer !== "object" || (answer as { ok?: unknown }).ok !== true) return undefined;', '  if (!answer || typeof answer !== "object") return undefined;'),
  one(44, "another route's answer is taken for a card", TEXT, "  return shaped ? (card as StudentBagrutCard) : undefined;", "  return card as StudentBagrutCard;"),
  one(45, "a failed subject is said to have passed", TEXT, 'failed: { label: "راسب", tone: "danger" }', 'failed: { label: "ناجح", tone: "success" }'),
  one(46, "the last session's card is shown in a new session", HOOK, "  const mine = load && load.token === token ? load : null;", "  const mine = load;"),
  one(47, "a failed re-read empties the card", HOOK, "{ token, card: prev && prev.token === token ? prev.card : null, stale: Boolean(prev && prev.token === token && prev.card) }", "{ token, card: null, stale: false }"),
  one(48, "a failed re-read is not said: the old card looks current", HOOK, "stale: Boolean(prev && prev.token === token && prev.card) }", "stale: false }"),
  one(49, "an answer that arrives late replaces a newer one", HOOK, "      if (cancelled) return;\n", ""),
  one(50, "opening the page does not read the card again", PORTAL, "onOpen={() => { bagrut.reload(); setBagrutOpen(true);", "onOpen={() => { setBagrutOpen(true);"),
  one(51, "a new session inherits the page the last one left open", PORTAL, "  if (bagrutOpen && !bagrut.card) setBagrutOpen(false);\n", ""),
  one(52, "the card is drawn inside «علاماتي»'s view without its own page (the entry opens nothing)", PORTAL, "  if (bagrutOpen && bagrut.card) return <StudentBagrutPage", "  if (false && bagrut.card) return <StudentBagrutPage"),
  one(53, "a retake's counted attempt is not marked", PAGE, "          {a.counted && item.attempts.length > 1 && <span", "          {false && <span"),
  one(54, "the required grade of a coming exam is not shown", PAGE, ": {examAskText(s.required)}{e.magen", ": {e.magen")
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
console.log("\nBGR6 student card: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

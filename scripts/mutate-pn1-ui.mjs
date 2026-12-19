#!/usr/bin/env node
// Phase PN1 — mutation proof for the INTERFACE of the student's project notices (docs/enterprise-project-notices-pn1.md, "Mutation
// proof — the interface"): how the bell reads a notice and where it leads, its wording (a reminder with no mark, the student's own
// marks after the hand-in), the automatic message's tag and button, the routing from a notice or a link to the project or its form,
// the project panel's landing on the form, and the teacher's «ذكّر الطلاب» / «ذكّر بالمشروع». Same engine as scripts/mutate-pn1.mjs
// (AGENTS.md §9): one mutant at a time, every mutated file restored byte-for-byte (sha256 verified, also on SIGINT / SIGTERM), a
// timeout is not a kill, the verdict read from vitest's JSON report.
//     node scripts/mutate-pn1-ui.mjs [PN1UI-B1,PN1UI-T3]
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = [
  "src/projects/projectNotices.pn1.test.tsx", "src/projects/StudentProjectPanel.drill.12d.test.tsx", "src/notifications", "src/messages",
  "src/StudentPortal.projectDrill.12d.test.tsx", "src/StudentPortal.messages.test.tsx",
  "src/projects/ProjectStudentCards.form.test.tsx", "src/projects/ProjectStudentCards.p5.test.tsx", "src/projects/ProjectWorkspace.ux6.test.tsx",
  "src/projects/ProjectStudentDetail.8c.test.tsx"
];
const NC = "src/notifications/notificationsClient.ts";
const PR = "src/notifications/notificationPresentation.ts";
const MC = "src/messages/messagesClient.ts";
const MP = "src/messages/MessageParts.tsx";
const SM = "src/messages/StudentMessagesPage.tsx";
const SP = "src/StudentPortal.tsx";
const PN = "src/projects/StudentProjectPanel.tsx";
const SC = "src/projects/ProjectStudentCards.tsx";
const SV = "src/projects/studentCardsView.ts";
const SD = "src/projects/ProjectStudentDetail.tsx";
const API = "src/projects/api.ts";

export const MUTANTS = [
  { id: "PN1UI-B1", what: "a malformed project code is accepted", edits: [{ file: NC, find: "if (!/^[A-Za-z0-9_-]{1,128}$/.test(projectCode)) return null;", replace: "if (!projectCode) return null;" }] },
  { id: "PN1UI-B2", what: "an unknown form state is kept", edits: [{ file: NC, find: "const formState = (FORM_STATES.has(str(o.formState)) ? str(o.formState) : \"none\") as ProjectFormState;", replace: "const formState = str(o.formState) as ProjectFormState;" }] },
  { id: "PN1UI-B3", what: "an unknown source reads as the teacher's", edits: [{ file: NC, find: "source: o.source === \"teacher\" ? \"teacher\" : \"weekly\"", replace: "source: o.source === \"weekly\" ? \"weekly\" : \"teacher\"" }] },
  { id: "PN1UI-B4", what: "the hand-in's mark is not validated", edits: [{ file: NC, find: "...project, grade: mark(o.grade), remaining", replace: "...project, grade: o.grade as number, remaining" }] },
  { id: "PN1UI-B5", what: "the congratulation's form mark is not validated", edits: [{ file: NC, find: "formMark: mark(o.formMark),", replace: "formMark: o.formMark as number," }] },
  { id: "PN1UI-B6", what: "a negative mark is kept", edits: [{ file: NC, find: "const mark = (v: unknown) => (typeof v === \"number\" && Number.isFinite(v) && v >= 0 ? v : null);", replace: "const mark = (v: unknown) => (typeof v === \"number\" && Number.isFinite(v) ? v : null);" }] },
  { id: "PN1UI-B7", what: "a track's non-text titles are kept", edits: [{ file: NC, find: "titles: Array.isArray(x.titles) ? x.titles.filter((v): v is string => typeof v === \"string\") : []", replace: "titles: Array.isArray(x.titles) ? (x.titles as string[]) : []" }] },
  { id: "PN1UI-B8", what: "a track without an id is kept", edits: [{ file: NC, find: "return str(x.trackId) ? [{", replace: "return true ? [{" }] },
  { id: "PN1UI-B9", what: "a returned form leads to the project, not the form", edits: [{ file: NC, find: " || item.formState === \"returned\") ? \"form\" : \"project\";", replace: ") ? \"form\" : \"project\";" }] },
  { id: "PN1UI-B11", what: "the congratulation is not a project notice", edits: [{ file: NC, find: "item.type === \"project_form_submitted\" || item.type === \"project_completed\";", replace: "item.type === \"project_form_submitted\";" }] },
  { id: "PN1UI-W1", what: "a finished track is listed as «بقيت 0 مراحل»", edits: [{ file: PR, find: "for (const t of item.tracks) if (t.missing > 0) parts.push", replace: "for (const t of item.tracks) if (t.missing >= 0) parts.push" }] },
  { id: "PN1UI-W2", what: "the weekly and teacher titles are swapped", edits: [{ file: PR, find: "title: item.source === \"teacher\" ? \"تذكير من المعلم بمشروعك\" : \"تذكير بمشروعك\"", replace: "title: item.source !== \"teacher\" ? \"تذكير من المعلم بمشروعك\" : \"تذكير بمشروعك\"" }] },
  { id: "PN1UI-W3", what: "the draft line swaps answered and total", edits: [{ file: PR, find: "\"الاستمارة: أجبت عن \" + answered + \" من \" + total", replace: "\"الاستمارة: أجبت عن \" + total + \" من \" + answered" }] },
  { id: "PN1UI-W4", what: "a returned form says nothing", edits: [{ file: PR, find: "case \"returned\": return \"أُعيدت الاستمارة إليك للتعديل\";", replace: "case \"returned\": return \"\";" }] },
  { id: "PN1UI-W5", what: "a form not started says nothing", edits: [{ file: PR, find: "case \"not_started\": return \"لم تبدأ الاستمارة بعد\";", replace: "case \"not_started\": return \"\";" }] },
  { id: "PN1UI-W6", what: "two stages read «2 مراحل»", edits: [{ file: PR, find: "  if (n === 2) return \"مرحلتان\";\n  return n <= 10 ? n + \" مراحل\" : n + \" مرحلة\";", replace: "  return n <= 10 ? n + \" مراحل\" : n + \" مرحلة\";" }] },
  { id: "PN1UI-W7", what: "a missing hand-in mark shows as a mark", edits: [{ file: PR, find: "    case \"project_form_submitted\": {\n      const grade = typeof item.grade === \"number\" ?", replace: "    case \"project_form_submitted\": {\n      const grade = item.grade !== undefined ?" }] },
  { id: "PN1UI-W8", what: "the congratulation drops the form's mark", edits: [{ file: PR, find: "form ? \"علامة الاستمارة \" + form : \"\"", replace: "\"\"" }] },
  { id: "PN1UI-W9", what: "the congratulation drops what is left", edits: [{ file: PR, find: "item.remaining > 0 ? \"بقيت لك \" + stagesWord(item.remaining) : \"\"", replace: "\"\"" }] },
  { id: "PN1UI-W10", what: "the congratulation carries no mark badge", edits: [{ file: PR, find: "...(grade || form ? { grade: grade || form } : {})", replace: "...({})" }] },
  { id: "PN1UI-M1", what: "every link reads «افتح المشروع»", edits: [{ file: MC, find: "return link.target === \"form\" ? \"افتح الاستمارة\" : \"افتح المشروع\";", replace: "return \"افتح المشروع\";" }] },
  { id: "PN1UI-M2", what: "a malformed project code makes a button", edits: [{ file: MC, find: "const code = typeof o.projectCode === \"string\" && /^[A-Za-z0-9_-]{1,128}$/.test(o.projectCode) ? o.projectCode : \"\";", replace: "const code = typeof o.projectCode === \"string\" ? o.projectCode : \"\";" }] },
  { id: "PN1UI-M3", what: "an unknown target makes a button", edits: [{ file: MC, find: "const target = o.target === \"form\" || o.target === \"stages\" || o.target === \"project\" ? o.target : null;", replace: "const target = typeof o.target === \"string\" ? (o.target as ProjectLinkTarget) : null;" }] },
  { id: "PN1UI-M4", what: "the button shows where the page gives no handler", edits: [{ file: MP, find: "{!m.deleted && !isEditing && onProjectLink && (() => {", replace: "{!m.deleted && !isEditing && (() => {" }] },
  { id: "PN1UI-M5", what: "a deleted message keeps its button", edits: [{ file: MP, find: "{!m.deleted && !isEditing && onProjectLink && (() => {", replace: "{!isEditing && onProjectLink && (() => {" }] },
  { id: "PN1UI-M6", what: "an automatic message has no «رسالة تلقائية» tag", edits: [{ file: MP, find: "{m.automated && !m.deleted && <span className=\"eb-msg-automated\"", replace: "{false && <span className=\"eb-msg-automated\"" }] },
  { id: "PN1UI-M7", what: "a deleted message keeps the tag", edits: [{ file: MP, find: "{m.automated && !m.deleted && <span className=\"eb-msg-automated\"", replace: "{m.automated && <span className=\"eb-msg-automated\"" }] },
  { id: "PN1UI-M8", what: "the student's messages page drops the link handler", edits: [{ file: SM, find: "                onProjectLink={onOpenProject}\n", replace: "" }] },
  { id: "PN1UI-R1", what: "a project notice ignores where it leads", edits: [{ file: SP, find: "routeProject(item.projectCode, projectNoticeTarget(item)); return; }", replace: "routeProject(item.projectCode); return; }" }] },
  { id: "PN1UI-R2", what: "a message's form link opens the project", edits: [{ file: SP, find: "routeProject(link.projectCode, link.target === \"form\" ? \"form\" : \"project\");", replace: "routeProject(link.projectCode, \"project\");" }] },
  { id: "PN1UI-R3", what: "the drill drops its target", edits: [{ file: SP, find: "setProjectDrill({ seq: ++projectDrillSeq.current, projectCode, ...(target ? { target } : {}) });", replace: "setProjectDrill({ seq: ++projectDrillSeq.current, projectCode });" }] },
  { id: "PN1UI-R4", what: "a message link leaves the messages page open", edits: [{ file: SP, find: "onOpenProject={link => { setMessagesOpen(false);", replace: "onOpenProject={link => {" }] },
  { id: "PN1UI-N1", what: "every drill opens the form", edits: [{ file: PN, find: "form: hit && drill.target === \"form\"", replace: "form: hit" }] },
  { id: "PN1UI-N2", what: "the form never opens from a link", edits: [{ file: PN, find: "useState(() => openForm && !!project.examForm)", replace: "useState(() => false && openForm && !!project.examForm)" }] },
  { id: "PN1UI-N34", what: "neither «back» nor opening a card clears the landing on the form", edits: [{ file: PN, find: "onBack={projects.length > 1 ? () => { setLanding(l => ({ ...l, form: false })); setOpenCode(\"\"); } : null}", replace: "onBack={projects.length > 1 ? () => { setOpenCode(\"\"); } : null}" }, { file: PN, find: "onOpen={() => { setListOnlyFor(null); setLanding(l => ({ ...l, form: false }));", replace: "onOpen={() => { setListOnlyFor(null);" }] },
  { id: "PN1UI-T1", what: "the whole class is sent as a list", edits: [{ file: SC, find: "if (ok) await remind(whole ? null : visible.map(c => c.studentId));", replace: "if (ok) await remind(visible.map(c => c.studentId));" }] },
  { id: "PN1UI-T2", what: "a filtered list reminds the whole class", edits: [{ file: SC, find: "if (ok) await remind(whole ? null : visible.map(c => c.studentId));", replace: "if (ok) await remind(null);" }] },
  { id: "PN1UI-T3", what: "a cancelled confirmation still sends", edits: [{ file: SC, find: "if (ok) await remind(whole ?", replace: "if (ok || !ok) await remind(whole ?" }] },
  { id: "PN1UI-T4", what: "batches larger than the server accepts", edits: [{ file: SC, find: "const REMIND_BATCH = 200;", replace: "const REMIND_BATCH = 1000;" }] },
  { id: "PN1UI-T5", what: "a read-only class offers «ذكّر الطلاب»", edits: [{ file: SC, find: "{!readOnly && visible.length > 0 && (", replace: "{visible.length > 0 && (" }] },
  { id: "PN1UI-T6", what: "a total failure reads as success", edits: [{ file: SC, find: "tone: total.failed && !total.sent ? \"error\" : \"ok\"", replace: "tone: \"ok\"" }] },
  { id: "PN1UI-T7", what: "the summary drops the students already reminded", edits: [{ file: SV, find: "  if (r.alreadySent) parts.push", replace: "  if (false) parts.push" }] },
  { id: "PN1UI-T8", what: "the summary drops the failures", edits: [{ file: SV, find: "  if (r.failed) parts.push(\"تعذر الإرسال إلى \"", replace: "  if (false) parts.push(\"تعذر الإرسال إلى \"" }] },
  { id: "PN1UI-T9", what: "the profile offers «ذكّر بالمشروع» in a read-only class", edits: [{ file: SD, find: "{detail && !detail.readOnly && <button type=\"button\" className=\"eb-button is-small eb-student-remind\"", replace: "{detail && <button type=\"button\" className=\"eb-button is-small eb-student-remind\"" }] },
  { id: "PN1UI-T10", what: "the profile reminds the whole class", edits: [{ file: SD, find: "remindStudents(token, projectCode, classId, [studentId])", replace: "remindStudents(token, projectCode, classId, null)" }] },
  { id: "PN1UI-T11", what: "the profile says «sent» whatever happened", edits: [{ file: SD, find: "setNotice(r.sent ? \"أُرسل التذكير", replace: "setNotice(true ? \"أُرسل التذكير" }] },
  { id: "PN1UI-T12", what: "the profile says «nothing left» when the send failed", edits: [{ file: SD, find: ": r.nothing ? \"لا ينقص هذا الطالب شيء: أنهى المراحل وسلّم الاستمارة.\"\n            : \"تعذر إرسال التذكير.\");", replace: ": \"لا ينقص هذا الطالب شيء: أنهى المراحل وسلّم الاستمارة.\");" }] },
  { id: "PN1UI-T13", what: "the request always carries a list", edits: [{ file: API, find: "...(studentIds ? { studentIds } : {})", replace: "studentIds" }] }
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

// Mutants shown EQUIVALENT (AGENTS.md §9: a survivor is strengthened or shown equivalent) — listed, never run:
//   B10: only a reminder carries a form state (the server never sends one with a hand-in or a congratulation, and the client reads
//        it as "none" otherwise), so a congratulation or a hand-in leads to the project with or without the type check.
//   N3, N4: every way out of a project to another one clears the landing twice — «العودة إلى المشاريع» and the card's «افتح» — so
//        dropping either one alone changes nothing; both dropped together is PN1UI-N34, which is run and killed.
//   N5: the landing's code is the opened project's code whenever the landing is on the form (set together by the link, cleared by
//        both ways out), so comparing them adds no case a test can reach; it stays as a guard against a third way in.
export const EQUIVALENT = [
  { id: "PN1UI-B10", what: "a congratulation leads to the form", edits: [{ file: NC, find: "return item.type === \"project_reminder\" && (item.formState", replace: "return (item.formState" }] },
  { id: "PN1UI-N3", what: "«back» keeps the landing on the form", edits: [{ file: PN, find: "onBack={projects.length > 1 ? () => { setLanding(l => ({ ...l, form: false })); setOpenCode(\"\"); } : null}", replace: "onBack={projects.length > 1 ? () => { setOpenCode(\"\"); } : null}" }] },
  { id: "PN1UI-N4", what: "opening a card keeps the landing on the form", edits: [{ file: PN, find: "onOpen={() => { setListOnlyFor(null); setLanding(l => ({ ...l, form: false }));", replace: "onOpen={() => { setListOnlyFor(null);" }] },
  { id: "PN1UI-N5", what: "the form opens in another project than the link's", edits: [{ file: PN, find: "openForm={landing.form && landing.code === open.projectCode}", replace: "openForm={landing.form}" }] },
];

const work = mkdtempSync(path.join(tmpdir(), "mutate-pn1-ui-"));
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
console.log("\nPN1 interface: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;

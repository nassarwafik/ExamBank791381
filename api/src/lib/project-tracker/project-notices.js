// Phase PN1 — the student's PROJECT notices (owner decisions 2026-12-18, docs/enterprise-project-notices-pn1.md):
//
//   reminder      «تذكير بمشروعك»: where the student stands — the project's progress, what is left in each track (the book first),
//                 and the exam form (not started / A of N answered / returned for an edit / closed), with a link to go on working.
//                 Sent (1) automatically once a week to every member of a class whose form is OPEN and who still has work left, by the
//                 hourly reminder sweep (functions/assignment-reminder-sweep.js), and (2) by the teacher's «ذكّر» on the project page
//                 (project-tracker action `students.remind`), for one student or for every student with work left.
//   submitted     «سلّمت استمارتك»: after the student hands the form in (the marks are released then: marks-release.js). Bell only.
//   completed     «مبارك! أنهيت مشروعك»: after the teacher APPROVES the form — the form's mark and the project's mark.
//
// Each notice is (a) a personal event of the student's bell (notification-events.js: push included) and, for a reminder and the
// congratulation, (b) an AUTOMATIC message in the student's conversation with the teacher of the class (message-store.js), marked
// `automated: true` with a `projectLink` the student's page turns into a button. The message is written only where that teacher
// offers messaging (access/student-services.js) and the class is open; otherwise the bell carries it alone.
//
// SECONDARY, like every notification: called after the authoritative write committed, never throws, never fails or rolls back the
// educational action. EXACTLY ONCE: a create-only marker (If-None-Match:*) named by a SHA-256 of the notice's key reserves it BEFORE
// anything is sent — the week for the automatic reminder, the hour for the teacher's (a second click in the same hour sends nothing),
// the approval time for the congratulation — and the bell event carries the same key as its dedupeKey. A retried request or a
// replayed sweep finds the marker and sends nothing.
//
// PRIVACY: a notice carries the student's OWN facts only (their progress, their stage titles, their own marks once released). A mark
// is never sent before the form is handed in: a reminder carries no mark at all, and `submitted` / `completed` exist only after the
// hand-in (the same rule as the project page).
const crypto = require("crypto");
const { downloadJsonOrNull, listJson, uploadJsonConditional, isConcurrencyConflict, mapConcurrent, getReadConcurrency } = require("../platform-storage");
const { recordEventSafely } = require("../notification-events");
const { createMessage, directPrefix, sharedDirectPrefix, isSafeId } = require("../message-store");
const { studentServices } = require("../access/student-services");
const { resolveTeacherDisplayName } = require("../teacher-profile");
const { legacyDataOwner } = require("../teacher-tenancy");
const { normalizeClassStatus } = require("../class-lifecycle");
const { isStudentInClass } = require("../class-membership");
const { getProjectDefinition, getStorageNamespace, isSupportedProject } = require("./registry");
const { getSupportedClassProgramCodes } = require("./class-programs");
const { resolveStudentProjectClasses } = require("./student-project-classes");
const { workingDefinition, resolveStoredClass } = require("./service");
const { progressDocIsMeaningful } = require("../project-794589-migration");
const { studentFormSummary, loadClassForm } = require("./exam-form-service");
const performance = require("./performance");
const { buildProjectEvaluation } = require("./evaluation");
const core = require("./core");

const CLASS_PREFIX = "platform/classes/", USER_PREFIX = "platform/users/";
const MARKER_PREFIX = "platform/reminders/projects/";
const FORM_STATES = Object.freeze(["none", "not_started", "draft", "returned", "closed", "handed_in"]);
const SOURCES = Object.freeze(["weekly", "teacher"]);
const MAX_TRACKS = 4, MAX_TITLES = 5;
// The automatic reminder: once a week, in the afternoon of the school's day (owner decision: weekly). The hourly sweep sends it at
// its first run inside the window of a week that has not had it yet — on Sunday afternoon for a class whose form stays open.
const SCHOOL_TIME_ZONE = "Asia/Jerusalem";
const WEEKLY_WINDOW = Object.freeze({ fromHour: 16, toHour: 20 });
const MAX_TEACHER_BATCH = 200;

// ── pure: what a student still has to do ─────────────────────────────────────────────────────────────────────────────

/** The state of the form for a reminder, from exam-form-service.studentFormSummary (null = no form opened for the class). */
function formStateOf(form) {
  if (!form) return "none";
  if (form.status === "submitted" || form.status === "approved") return "handed_in";
  if (form.state !== "open") return "closed";
  if (form.status === "returned") return "returned";
  return form.started ? "draft" : "not_started";
}
const formNeedsWork = state => state === "not_started" || state === "draft" || state === "returned";

/** Per track: its progress and the stages still to do (active, required, not approved — in the class's own order). */
function trackGaps(definition, workDef, progress, summary) {
  const stages = Array.isArray(workDef && workDef.stages) ? workDef.stages : [];
  const out = [];
  for (const t of (definition.tracks || []).slice(0, MAX_TRACKS)) {
    const left = stages
      .filter(s => s && s.active === true && s.required === true && s.track === t.trackId && core.stageStatus(progress, s.stageId) !== "approved")
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    out.push({
      trackId: t.trackId, title: String(t.title || ""), progress: Math.round(Number(summary.trackProgress[t.trackId]) || 0),
      missing: left.length, titles: left.slice(0, MAX_TITLES).map(s => String(s.title || s.stageId))
    });
  }
  return out;
}

/**
 * PURE — the reminder of one student, or null when there is nothing to remind (every required stage approved and the form handed
 * in, or no form to hand in). `form` is the student's form summary (null: no form opened for the class).
 */
function reminderContent({ definition, workDef, progress, summary, form }) {
  const formState = formStateOf(form);
  const tracks = trackGaps(definition, workDef, progress, summary);
  const stagesLeft = tracks.reduce((n, t) => n + t.missing, 0);
  if (!stagesLeft && !formNeedsWork(formState)) return null;
  return {
    overallProgress: Math.round(Number(summary.overallProgress) || 0), formState,
    answered: form ? Number(form.answered) || 0 : 0, total: form ? Number(form.total) || 0 : 0,
    tracks
  };
}

// ── pure: the Arabic texts ───────────────────────────────────────────────────────────────────────────────────────────

/** «سؤال واحد» · «سؤالان» · «3 أسئلة» · «11 سؤالًا». */
function questionsWord(n) {
  if (n === 1) return "سؤال واحد";
  if (n === 2) return "سؤالان";
  return n >= 3 && n <= 10 ? n + " أسئلة" : n + " سؤالًا";
}
/** «مرحلة واحدة» · «مرحلتان» · «3 مراحل» · «11 مرحلة». */
function stagesWord(n) {
  if (n === 1) return "مرحلة واحدة";
  if (n === 2) return "مرحلتان";
  return n >= 3 && n <= 10 ? n + " مراحل" : n + " مرحلة";
}
const fmt = n => String(Math.round(Number(n) * 100) / 100);

function formLine(c) {
  switch (c.formState) {
    case "not_started": return "الاستمارة: لم تبدأ تعبئتها بعد" + (c.total ? " (فيها " + questionsWord(c.total) + ")" : "") + ". علامتك في المشروع لا تظهر لك قبل أن تعبّئ الاستمارة وتسلّمها.";
    case "draft": return "الاستمارة: أجبت عن " + c.answered + " من " + c.total + (c.total ? " (" + Math.round((c.answered / c.total) * 100) + "%)" : "") + ". أكمل الإجابة وسلّم الاستمارة لتظهر لك علامتك في المشروع.";
    case "returned": return "الاستمارة: أعادها المعلم إليك للتعديل. عدّلها وسلّمها من جديد.";
    case "closed": return "الاستمارة: لم تسلّمها، وأغلقها المعلم حاليًا. راجع معلمك.";
    case "handed_in": return "الاستمارة: سلّمتها. أحسنت!";
    default: return "";
  }
}

/** The link the message carries: the form while it needs work, else the stages of the project. */
const reminderTarget = c => (formNeedsWork(c.formState) ? "form" : "stages");

/** The reminder message (plain text; the button is the message's `projectLink`). */
function reminderMessage(projectTitle, c, source) {
  const lines = [(source === "teacher" ? "تذكير من معلمك بمشروعك «" : "تذكير أسبوعي بمشروعك «") + projectTitle + "»", "تقدّمك في المشروع حتى الآن: " + c.overallProgress + "%."];
  for (const t of c.tracks) {
    if (!t.missing) { lines.push(t.title + ": أنجزته كاملًا (" + t.progress + "%)."); continue; }
    lines.push(t.title + ": أنجزت " + t.progress + "%، وبقيت لك " + stagesWord(t.missing) + ":");
    for (const title of t.titles) lines.push("- " + title);
    if (t.missing > t.titles.length) lines.push("- وغيرها (" + stagesWord(t.missing - t.titles.length) + " أخرى).");
  }
  const f = formLine(c);
  if (f) lines.push(f);
  lines.push(reminderTarget(c) === "form" ? "اضغط «افتح الاستمارة» تحت هذه الرسالة لتكمل عملك." : "اضغط «افتح المشروع» تحت هذه الرسالة لتكمل المراحل الباقية.");
  return lines.join("\n");
}

/** The congratulation message. `grade` is the project's mark (null when the teacher has not marked any stage). */
function completedMessage(projectTitle, { formMark, formOutOf, grade, remaining }) {
  const lines = ["مبارك! 🎉 اعتمد معلمك استمارة مشروعك «" + projectTitle + "»" + (remaining ? "." : "، وبهذا أنهيت العمل في المشروع.")];
  if (typeof formMark === "number" && typeof formOutOf === "number") lines.push("علامة الاستمارة: " + fmt(formMark) + " من " + fmt(formOutOf) + ".");
  if (typeof grade === "number") lines.push("علامتك النهائية في المشروع: " + fmt(grade) + " من 100.");
  if (remaining) lines.push("بقيت لك " + stagesWord(remaining) + " في المشروع: أكملها ليكتمل مشروعك.");
  lines.push("اضغط «افتح المشروع» تحت هذه الرسالة لترى علاماتك.");
  return lines.join("\n");
}

// ── storage-side helpers ─────────────────────────────────────────────────────────────────────────────────────────────

const markerName = key => MARKER_PREFIX + crypto.createHash("sha256").update("project-notice|" + key).digest("hex") + ".json";

/** Reserve a notice once: true when THIS call reserved it, false when it was already sent (or reserved). Storage errors reject. */
async function reserveOnce(container, key, nowMs, deps = {}) {
  try {
    await (deps.uploadJsonConditional || uploadJsonConditional)(container, markerName(key), { schemaVersion: 1, kind: "project-notice", reservedAt: new Date(nowMs).toISOString() });
    return true;
  } catch (e) {
    if (isConcurrencyConflict(e)) return false;
    throw e;
  }
}

/** One student's project as the student's own page computes it (the same loader steps as student-projects.js), with the form. */
async function studentProjectState(container, projectCode, classroom, studentId, now, deps = {}) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const classId = String(classroom.classId || "");
  const definition = getProjectDefinition(projectCode);
  const ns = getStorageNamespace(projectCode);
  const [storedSnapshot, storedProgress] = await Promise.all([dl(container, ns.configName(classId)), dl(container, ns.progressName(classId, studentId))]);
  const resolved = resolveStoredClass(projectCode, classroom, storedSnapshot, now, progressDocIsMeaningful(storedProgress));
  const progress = storedProgress && resolved.view ? resolved.view(storedProgress) : storedProgress;
  const workDef = workingDefinition(projectCode, resolved.snapshot);
  const summary = core.buildStudentSummary(workDef, progress, now);
  const form = await (deps.studentFormSummary || studentFormSummary)(container, projectCode, classId, studentId);
  return { definition, workDef, progress, summary, form };
}

/** The project's mark for the congratulation: null while the teacher has marked no stage (a 0 that is nobody's mark is never sent). */
function projectGradeOf(state, now) {
  const evaluation = buildProjectEvaluation(state.workDef, state.progress);
  if (!evaluation || !evaluation.gradedStages) return null;
  return performance.buildProjectPerformanceSummary(state.workDef, state.progress, now, state.summary).grade;
}

/**
 * The conversation the automatic message goes to, or null (no message: the class is archived, the student cannot receive one, or
 * the class's teacher offers no messaging). The home class → the student's home conversation; a class the student SHARES → that
 * class's conversation (P11-B). The sender is the class's teacher (their name, `automated: true`).
 */
async function conversationFor(container, student, classroom, deps = {}, env = process.env) {
  const studentId = String(student.userId || "");
  const classId = String(classroom.classId || "");
  if (!isSafeId(studentId) || !isSafeId(classId)) return null;
  if (normalizeClassStatus(classroom) === "archived" || student.active === false) return null;
  const home = String(student.classId || "") === classId && student.archived !== true;
  if (!home && !isStudentInClass(student, classId)) return null;
  const subject = { ...student };
  if (!home) { delete subject.ownerId; if (typeof classroom.ownerId === "string" && classroom.ownerId) subject.ownerId = classroom.ownerId; }
  let offered = false;
  try { offered = (await (deps.studentServices || studentServices)(container, subject, deps, env, { classroom })).messages === true; }
  catch { offered = false; }                                                             // undecidable → no message (the bell still works)
  if (!offered) return null;
  const teacherId = (typeof subject.ownerId === "string" && subject.ownerId) || (typeof classroom.ownerId === "string" && classroom.ownerId) || legacyDataOwner(env) || "";
  return home
    ? { streamPrefix: directPrefix(studentId), studentId, sharedClassId: "", classId, teacherId }
    : { streamPrefix: sharedDirectPrefix(classId, studentId), studentId, sharedClassId: classId, classId, teacherId };
}

/** Publish ONE automatic message (no rate-limit token: the marker already bounds it). Never throws; → true when published. */
async function publishAutomatic(container, conv, body, projectLink, deps = {}, obs = null) {
  try {
    const senderDisplayName = conv.teacherId ? await (deps.resolveTeacherDisplayName || resolveTeacherDisplayName)(container, conv.teacherId, deps) : "المعلم";
    await createMessage(container, conv.streamPrefix, (messageId, createdAt) => ({
      schemaVersion: 1, messageId, kind: "direct", studentId: conv.studentId,
      ...(conv.sharedClassId ? { sharedClassId: conv.sharedClassId } : {}),
      senderRole: "teacher", senderId: conv.teacherId, senderDisplayName: String(senderDisplayName || "المعلم"),
      body, createdAt, classIdAtSend: conv.classId, automated: true, projectLink
    }), deps);
    return true;
  } catch (e) {
    try { obs?.logWarn?.("project.notice.message_failed", { errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* best effort */ }
    return false;
  }
}

/** Whether `classId` is the class that serves `projectCode` to this student (a student in two classes running it follows one). */
async function servesStudent(container, student, projectCode, classId, deps = {}) {
  const { servedBy } = await (deps.resolveStudentProjectClasses || resolveStudentProjectClasses)(container, student);
  const served = servedBy.get(projectCode);
  return !!served && String(served.classId) === String(classId);
}

// ── the notices ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Remind ONE student. `key` is the once-only key of this reminder (week or hour). Never throws for the student's own data:
 * → { status: "sent" | "nothing" | "already" | "not_served" | "failed", message?: boolean }
 */
async function remindStudent(container, { projectCode, classroom, student, source, key, nowMs }, deps = {}, obs = null) {
  try {
    if (!SOURCES.includes(source) || !isSupportedProject(projectCode)) return { status: "failed" };
    const studentId = String(student.userId || "");
    if (!isSafeId(studentId)) return { status: "failed" };
    if (!(await servesStudent(container, student, projectCode, classroom.classId, deps))) return { status: "not_served" };
    const now = new Date(nowMs).toISOString();
    const state = await studentProjectState(container, projectCode, classroom, studentId, now, deps);
    const content = reminderContent(state);
    if (!content) return { status: "nothing" };
    if (!(await reserveOnce(container, key, nowMs, deps))) return { status: "already" };
    const classId = String(classroom.classId);
    const rec = deps.recordEventSafely || recordEventSafely;
    const ev = await rec(container, { scope: "student", studentId, type: "project_reminder", dedupeKey: key, data: { projectCode, classId, source, ...content } }, deps, obs);
    const conv = await conversationFor(container, student, classroom, deps);
    const message = conv ? await publishAutomatic(container, conv, reminderMessage(state.definition.title, content, source), { projectCode, target: reminderTarget(content) }, deps, obs) : false;
    return { status: ev && (ev.recorded || ev.duplicate) ? "sent" : message ? "sent" : "failed", message };
  } catch (e) {
    try { obs?.logWarn?.("project.notice.reminder_failed", { errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* best effort */ }
    return { status: "failed" };
  }
}

/** The local date and hour of `nowMs` in the school's time zone, and the Sunday that starts its week (YYYY-MM-DD). */
function schoolClock(nowMs) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: SCHOOL_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" })
    .formatToParts(new Date(nowMs)).map(p => [p.type, p.value]));
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  const weekStart = new Date(local - Math.max(0, day) * 86400000).toISOString().slice(0, 10);
  return { hour: Number(parts.hour) % 24, weekStart };
}
const inWeeklyWindow = nowMs => { const h = schoolClock(nowMs).hour; return h >= WEEKLY_WINDOW.fromHour && h < WEEKLY_WINDOW.toHour; };
const weeklyKey = (projectCode, classId, studentId, nowMs) => "weekly|" + projectCode + "|" + classId + "|" + studentId + "|" + schoolClock(nowMs).weekStart;
const teacherKey = (projectCode, classId, studentId, nowMs) => "teacher|" + projectCode + "|" + classId + "|" + studentId + "|" + new Date(nowMs).toISOString().slice(0, 13);

/**
 * The automatic weekly reminder, one bounded pass (run by the hourly reminder sweep). Outside the afternoon window it reads nothing.
 * Classes: open, running a project whose form the teacher has OPENED for the class (the project is live then). Students: members,
 * not login-disabled. A listing failure throws (the sweep answers 503 and the next run retries); one student's failure is counted.
 */
async function runProjectReminderSweep(container, { nowMs = Date.now(), deps = {}, obs = null, maxReminders = 500 } = {}) {
  const out = { classes: 0, considered: 0, reminded: 0, alreadySent: 0, nothing: 0, failed: 0, truncated: false, skipped: false };
  if (!inWeeklyWindow(nowMs)) { out.skipped = true; return out; }
  const ls = deps.listJson || listJson;
  const classes = (await ls(container, CLASS_PREFIX)).filter(c => c && isSafeId(String(c.classId || "")) && normalizeClassStatus(c) === "active");
  let users = null;
  for (const classroom of classes) {
    for (const projectCode of getSupportedClassProgramCodes(classroom)) {
      const form = await (deps.loadClassForm || loadClassForm)(container, projectCode, String(classroom.classId)).catch(() => undefined);
      if (form === undefined) { out.failed++; continue; }
      if (!form || form.state !== "open") continue;
      out.classes++;
      if (!users) users = (await ls(container, USER_PREFIX)).filter(u => u && u.role === "student" && u.active !== false);
      const members = users.filter(u => isStudentInClass(u, classroom.classId));
      for (const u of members) {
        out.considered++;
        if (out.reminded >= maxReminders) { out.truncated = true; continue; }
        const r = await remindStudent(container, { projectCode, classroom, student: u, source: "weekly", key: weeklyKey(projectCode, classroom.classId, u.userId, nowMs), nowMs }, deps, obs);
        if (r.status === "sent") out.reminded++;
        else if (r.status === "already") out.alreadySent++;
        else if (r.status === "failed") out.failed++;
        else out.nothing++;
      }
    }
  }
  return out;
}

/**
 * The teacher's «ذكّر» — `studentIds` (members of the class) or, when absent, every member. The route has checked the teacher's
 * capability, tenancy, the class and the project. → { sent, nothing, alreadySent, notMember, failed, messages }
 */
async function remindClassStudents(container, { projectCode, classroom, studentIds, nowMs = Date.now() }, deps = {}, obs = null) {
  const out = { sent: 0, nothing: 0, alreadySent: 0, notMember: 0, failed: 0, messages: 0 };
  const classId = String(classroom.classId);
  let students;
  if (Array.isArray(studentIds)) {
    const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
    const ids = [...new Set(studentIds.map(id => String(id || "").trim()))];
    const docs = await mapConcurrent(ids, getReadConcurrency(), id => (isSafeId(id) ? dl(container, USER_PREFIX + id + ".json").catch(() => null) : null));
    students = [];
    docs.forEach(u => { if (u && u.role === "student" && isStudentInClass(u, classId)) students.push(u); else out.notMember++; });
  } else {
    students = (await (deps.listJson || listJson)(container, USER_PREFIX)).filter(u => u && u.role === "student" && isStudentInClass(u, classId));
  }
  const results = await mapConcurrent(students, 4, u => remindStudent(container, { projectCode, classroom, student: u, source: "teacher", key: teacherKey(projectCode, classId, u.userId, nowMs), nowMs }, deps, obs));
  for (const r of results) {
    if (r.status === "sent") { out.sent++; if (r.message) out.messages++; }
    else if (r.status === "already") out.alreadySent++;
    else if (r.status === "failed") out.failed++;
    else out.nothing++;
  }
  return out;
}

/** After the student handed the form in (a committed submit): «سلّمت استمارتك», with the project's mark now released. Never throws. */
async function notifyFormSubmitted(container, { projectCode, classroom, studentId, submittedAt, nowMs = Date.now() }, deps = {}, obs = null) {
  try {
    const now = new Date(nowMs).toISOString();
    const state = await studentProjectState(container, projectCode, classroom, studentId, now, deps);
    const key = "submitted|" + projectCode + "|" + classroom.classId + "|" + studentId + "|" + String(submittedAt || now);
    return await (deps.recordEventSafely || recordEventSafely)(container, { scope: "student", studentId, type: "project_form_submitted", dedupeKey: key,
      data: { projectCode, classId: String(classroom.classId), grade: projectGradeOf(state, now), remaining: trackGaps(state.definition, state.workDef, state.progress, state.summary).reduce((n, t) => n + t.missing, 0) } }, deps, obs);
  } catch (e) {
    try { obs?.logWarn?.("project.notice.submitted_failed", { errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* best effort */ }
    return { recorded: false, failed: true };
  }
}

/** After the teacher APPROVED the form (a committed approval): the congratulation, in the bell and the conversation. Never throws. */
async function notifyProjectCompleted(container, { projectCode, classroom, studentId, result, approvedAt, nowMs = Date.now() }, deps = {}, obs = null) {
  try {
    const now = new Date(nowMs).toISOString();
    const key = "completed|" + projectCode + "|" + classroom.classId + "|" + studentId + "|" + String(approvedAt || now);
    if (!(await reserveOnce(container, key, nowMs, deps))) return { status: "already" };
    const state = await studentProjectState(container, projectCode, classroom, studentId, now, deps);
    const remaining = trackGaps(state.definition, state.workDef, state.progress, state.summary).reduce((n, t) => n + t.missing, 0);
    const facts = {
      formMark: result && typeof result.mark === "number" ? result.mark : null, formOutOf: result && typeof result.outOf === "number" ? result.outOf : null,
      grade: projectGradeOf(state, now), remaining
    };
    const ev = await (deps.recordEventSafely || recordEventSafely)(container, { scope: "student", studentId, type: "project_completed", dedupeKey: key, data: { projectCode, classId: String(classroom.classId), ...facts, approvedAt: String(approvedAt || "") } }, deps, obs);
    const student = await (deps.downloadJsonOrNull || downloadJsonOrNull)(container, USER_PREFIX + studentId + ".json");
    const conv = student ? await conversationFor(container, student, classroom, deps) : null;
    const message = conv ? await publishAutomatic(container, conv, completedMessage(state.definition.title, facts), { projectCode, target: "project" }, deps, obs) : false;
    return { status: ev && (ev.recorded || ev.duplicate) ? "sent" : "failed", message };
  } catch (e) {
    try { obs?.logWarn?.("project.notice.completed_failed", { errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* best effort */ }
    return { status: "failed" };
  }
}

module.exports = {
  FORM_STATES, SOURCES, MARKER_PREFIX, MAX_TEACHER_BATCH, WEEKLY_WINDOW, SCHOOL_TIME_ZONE,
  formStateOf, trackGaps, reminderContent, reminderMessage, reminderTarget, completedMessage, questionsWord, stagesWord,
  markerName, schoolClock, inWeeklyWindow, weeklyKey, teacherKey,
  conversationFor, remindStudent, runProjectReminderSweep, remindClassStudents, notifyFormSubmitted, notifyProjectCompleted
};

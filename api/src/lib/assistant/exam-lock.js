"use strict";
// H7-2 (docs/enterprise-h7-ai-educational-assistant.md §4 row 1, §7; design record docs/enterprise-assistant-exam-lock-h72.md) — the
// student assistant's EXAM LOCK: given a student and the server's stored state, decide whether the assistant must be CLOSED for that
// student right now. It FAILS CLOSED: the assistant is open only when this module can positively show that the student has no live
// attempt and that no exam-type assignment of any class of theirs has its window open.
//
// What it is NOT: it is not a route, it calls no provider, it decides no capability and no per-class activation (H7-3), and it never
// writes. It does not import platform-storage: the caller passes the READ functions (downloadJsonOrNull, listJson, mapConcurrent,
// getReadConcurrency — the very seams the student dashboard takes), and the class index reader below gets a write function that
// always refuses, so its best-effort index reconcile can never write either (a cold index is then served by its legacy scan).
// It never reads the access mode: the lock applies in legacy, observe and enforce alike. For the project exam form it uses only the
// project registry's pure helpers (which projects a class runs, which ship a form, where a class form is stored) and reads each
// class form with the caller's reader — never exam-form-service.js, which writes.
//
// The decision (first match wins in this order of precedence, but every class and every assignment is read before deciding):
//   1. LIVE_ATTEMPT       a published assignment of an open class of the student has an active attempt of this student (started,
//                         draft, paused, or past its duration but not yet finalized) and the assignment's hard close (the student's
//                         effective due date, with a per-student extension and a late window) has not passed — ANY assignment type;
//   2. OPEN_EXAM_WINDOW   an EXAM-TYPE published assignment of an open class has its window open now for this student, started or not,
//                         submitted or not (owner decision D3, 2026-12-26): open from openAt (or from publication, without one) until
//                         the hard close. An exam-type assignment WITHOUT a window end (no due date) never locks the class: it locks
//                         only a student with a live attempt on it, through rule 1 (owner decision D2, 2026-12-26);
//      N4 (owner decision, 2026-12-26): the class's window ends at the LAST personal extension among the class's students, not at the
//                         class's own hard close. A student whose own window closed (submitted or not) stays locked while any classmate's
//                         extension (dueAtOverride, plus the late window) on that exam is still open: those students may be mid-exam. The
//                         extensions live on each student's submission document only, so for an exam-type assignment with a class due
//                         date whose class window has closed for this student, every submission under platform/submissions/<id>/ is read
//                         with the caller's listJson (server-side only; only dueAtOverride is used; nothing of it leaves this module). An
//                         unreadable or malformed one locks (DOCUMENT_CORRUPT, WINDOW_INVALID). An exam without a class due date keeps D2;
//   3. OPEN_PROJECT_EXAM_FORM  an open class of the student runs a project whose exam form («استمارة امتحان المشروع») the teacher has
//                         opened for that class (owner decision D1, 2026-12-26). A student writes a draft or submits only while the class
//                         form is "open" (project-tracker/exam-form-service.js writeStudentForm), so an open form covers every
//                         resumable draft; like an exam window it locks the class whether this student submitted or not;
//   4. an UNKNOWN STATE   (see UNKNOWN_STATE_REASONS) — any doubt locks;
//   otherwise             unlocked (NO_EXAM_ACTIVITY).
// Both window ends carry a guard band of CLOCK_MARGIN_MS (the student tokens' clock-skew tolerance): the lock starts that much
// before openAt and ends that much after the hard close, so a server clock that differs slightly from the one that stamped the
// documents never opens the assistant inside a window.
//
// EXAM-TYPE (the repository has no single notion; any one of these signals counts — the conservative reading, docs §3):
//   • the teacher's type label «اختبار» or «اختبار قصير» (assignmentType "exam" / "quiz", lib/assignment-type.js);
//   • the activity context the platform already uses to keep tools out of exams resolves to "exam" (examActivityContext: the
//     assignment's server-stamped activityContext, else the exam cover's activityType);
//   • a timed assignment (durationMinutes > 0, lib/assignment-availability.js isTimedAssignment);
//   • the strict attempt policy (leaving the page ends the attempt, attemptPolicyOf === "strict").
// An open window of any other assignment (homework, practice, untyped and untimed) does NOT lock without a live attempt: the plan's
// §4 row 1 locks on «محاولة حية أو واجب من نوع الامتحان نافذته مفتوحة»; the similarity check of H7-3 covers open homework.
//
// The result is one of a fixed set of frozen objects { locked, code, reason }: it never carries a title, a question, an answer, an id
// or anything of another student, so it is safe to log and to return.
const { loadPublishedAssignmentsForClasses } = require("../class-assignment-index");
const { normalizeAssignmentStatus } = require("../assignment-lifecycle");
const { ASSIGNMENT_TYPES } = require("../assignment-type");
const { getAssignmentAvailability, activeAttemptOf, isTimedAssignment, attemptPolicyOf, toMs } = require("../assignment-availability");
const { normalizeLatePolicy } = require("../late-policy");
const { normalizeClassStatus } = require("../class-lifecycle");
const { examActivityContext } = require("../shared-finalization/assessmentActivityPolicy");
const { getSupportedClassProgramCodes } = require("../project-tracker/class-programs");
const { getExamFormTemplate, getStorageNamespace } = require("../project-tracker/registry");

const LOCK_CODE = "ASSISTANT_EXAM_LOCK";
/** Definite locks: the state was read in full and shows exam activity. */
const DEFINITE_REASONS = Object.freeze(["LIVE_ATTEMPT", "OPEN_EXAM_WINDOW", "OPEN_PROJECT_EXAM_FORM"]);
/** Unknown-state locks (fail closed), in the order of precedence among themselves. */
const UNKNOWN_STATE_REASONS = Object.freeze([
  "CLOCK_UNTRUSTED",            // the server time is not a plausible instant, or a server-stamped time in storage is ahead of it
  "IDENTITY_UNKNOWN",           // no student document, not role "student", or an unsafe user id
  "MEMBERSHIP_UNKNOWN",         // a malformed home class id or shared-class list, or no class at all
  "STORAGE_TIMEOUT",            // the reads did not finish within the deadline
  "STORAGE_ERROR",              // a read failed (including an unparsable document), a reader is missing, or the evaluation threw
  "PARTIAL_READ",               // the class index reader or the submission reads did not answer for every class / assignment
  "EXTENSION_SCAN_LIMIT",       // N4 would have to read the submissions of more than MAX_EXTENSION_CANDIDATES closed exams, counted
                                //   across ALL the student's open classes together, over the whole school year (L1, RF1 L3)
  "CLASS_UNREADABLE",           // a class document that exists but is not a document
  "PROJECT_FORM_UNKNOWN",       // a project exam form of the class that exists but is not a document, or is neither open nor closed
  "DOCUMENT_CORRUPT",           // an assignment with an unsafe id, a submission that is not a document, a malformed active attempt
  "ASSIGNMENT_TYPE_UNKNOWN",    // a stored type label or activity context outside the known values
  "ASSIGNMENT_VERSION_UNKNOWN", // a schema or attempt-model version this module does not know
  "WINDOW_INVALID"              // a window date or extension that is present but unparsable, or a malformed late policy
]);
const UNLOCKED_REASON = "NO_EXAM_ACTIVITY";
const LOCK_REASONS = Object.freeze([...DEFINITE_REASONS, ...UNKNOWN_STATE_REASONS]);

const RESULTS = Object.freeze(Object.fromEntries(LOCK_REASONS.map(reason => [reason, Object.freeze({ locked: true, code: LOCK_CODE, reason })])));
const UNLOCKED = Object.freeze({ locked: false, code: null, reason: UNLOCKED_REASON });
const lockedFor = reason => RESULTS[reason] || RESULTS.STORAGE_ERROR;

/** The guard band on each window end and the tolerance for server stamps ahead of now: the student tokens' CLOCK_SKEW_SECONDS. */
const CLOCK_MARGIN_MS = 120 * 1000;
/** A server time outside [MIN, MAX) is not trusted (a clock reset to the epoch, a garbage value). */
const MIN_TRUSTED_NOW_MS = Date.UTC(2025, 0, 1);
const MAX_TRUSTED_NOW_MS = Date.UTC(2100, 0, 1);
/** The deadline of all reads of one decision (ms); a slower storage locks with STORAGE_TIMEOUT. */
const DEFAULT_TIMEOUT_MS = 5000;
/**
 * L1 (H7-3b, docs/enterprise-assistant-route-h73.md §13) — the most closed exams whose classmates' extensions one decision reads (N4).
 * The count is over ALL the student's open classes together (home and shared), and it grows over the school year: every dated
 * exam-type assignment whose window has closed is a candidate, quizzes included, in any of the student's classes (RF1 L3). A student
 * in two classes with 9 closed exams each is above the bound.
 * Each costs one listing and one download per stored submission. Measured with a simulated 30 ms per storage operation and a class of 35:
 * 16 candidates take about 0.6 s with the platform's read concurrency, and at most about 2.2 s if the storage served only 8 operations at
 * a time, inside the 5 s deadline with room for the other reads. Above the bound the decision locks (EXTENSION_SCAN_LIMIT) WITHOUT
 * listing any submission: never a partial scan that could miss an open extension.
 */
const MAX_EXTENSION_CANDIDATES = 16;

/** Known stored versions: assignment schemaVersion (absent, 1, 2) and attemptModelVersion (absent / 0 legacy, 1, 2 B2A, 3 Phase 7A). */
const KNOWN_ASSIGNMENT_SCHEMA_VERSIONS = Object.freeze([1, 2]);
const MAX_ATTEMPT_MODEL_VERSION = 3;
/** The teacher's labels that name an exam: «اختبار» and «اختبار قصير». */
const EXAM_TYPE_LABELS = Object.freeze(["exam", "quiz"]);
const ACTIVITY_CONTEXTS = Object.freeze(["training", "exam"]);
/** The two states a stored class form has (exam-form-service.js openClassForm / closeClassForm). */
const PROJECT_FORM_STATES = Object.freeze(["open", "closed"]);

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const isSafeId = v => typeof v === "string" && SAFE_ID.test(v);
const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);
const absent = v => v === undefined || v === null || v === "";
const CLASS_PREFIX = "platform/classes/";
const SUBMISSION_PREFIX = "platform/submissions/";

/** The class index reader may try a best-effort reconcile write; the lock never writes, so that write is always refused. */
const refuseWrite = async () => { throw new Error("The assistant exam lock never writes."); };

class LockReason extends Error {
  constructor(reason) { super(reason); this.lockReason = reason; }
}
const fail = reason => { throw new LockReason(reason); };
const TIMEOUT = Symbol("exam-lock-timeout");

function withDeadline(promise, ms) {
  let timer = null;
  const deadline = new Promise(resolve => { timer = setTimeout(() => resolve(TIMEOUT), ms); if (timer && typeof timer.unref === "function") timer.unref(); });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

/** The plausibility of the server's own time. */
function trustedNow(nowMs) {
  return typeof nowMs === "number" && Number.isFinite(nowMs) && nowMs >= MIN_TRUSTED_NOW_MS && nowMs < MAX_TRUSTED_NOW_MS;
}

/**
 * The home class id as the student routes read it (lib/student-class-access.js: String(student.classId || "")): a falsy value is no
 * home class; a string, or a number (a document written by hand or by an old import), is String(value). Anything else — a boolean,
 * an object — and any id that is not a safe id is MEMBERSHIP_UNKNOWN: the lock never accepts more than the routes can reach.
 */
function homeClassId(raw) {
  if (!raw) return "";
  if (typeof raw !== "string" && typeof raw !== "number") fail("MEMBERSHIP_UNKNOWN");
  const id = String(raw);
  if (!isSafeId(id)) fail("MEMBERSHIP_UNKNOWN");
  return id;
}

/**
 * The classes of the student, strictly: the home class (student.classId) and the shared ones (student.sharedClasses, P11-A). A list
 * the module cannot read in full is MEMBERSHIP_UNKNOWN — never silently narrowed (lib/class-membership.js sharedClassEntries skips a
 * malformed entry; here it locks). A repeated entry, or the home class listed again, is harmless and counted once.
 */
function studentClasses(student) {
  if (!isDoc(student) || student.role !== "student" || !isSafeId(student.userId)) fail("IDENTITY_UNKNOWN");
  const homeId = homeClassId(student.classId);
  const shared = student.sharedClasses;
  if (shared !== undefined && shared !== null && !Array.isArray(shared)) fail("MEMBERSHIP_UNKNOWN");
  const ids = [];
  if (homeId) ids.push(homeId);
  for (const entry of Array.isArray(shared) ? shared : []) {
    if (!isDoc(entry) || !isSafeId(entry.classId)) fail("MEMBERSHIP_UNKNOWN");
    if (!ids.includes(entry.classId)) ids.push(entry.classId);
  }
  if (!ids.length) fail("MEMBERSHIP_UNKNOWN");
  return { homeId, ids };
}

/**
 * The classes whose assignments the student can take now — the same rule as the dashboard and lib/student-class-access.js: the home
 * class unless archived (a missing home document still serves its assignments), a shared class only while its document exists and is
 * not archived. A class document that exists but is not a document is CLASS_UNREADABLE.
 */
function openClasses(classes, docs) {
  const open = [];
  classes.ids.forEach((id, i) => {
    const doc = docs[i];
    if (doc === null || doc === undefined) { if (id === classes.homeId) open.push({ classId: id, doc: null }); return; }
    if (!isDoc(doc)) fail("CLASS_UNREADABLE");
    if (normalizeClassStatus(doc) !== "archived") open.push({ classId: id, doc });
  });
  return open;
}

/**
 * The project exam forms to read: for every open class with a document, each project it runs (the repository's one rule,
 * getSupportedClassProgramCodes: programCodes, else the legacy programCode) that ships a form. A class without a document runs no
 * project (the student project routes serve none from it). Every such class counts, not only the first that serves a code: a
 * superset of what the student can open.
 */
function formsToRead(open) {
  const out = [];
  for (const { classId, doc } of open) {
    if (!doc) continue;
    for (const code of getSupportedClassProgramCodes(doc)) if (getExamFormTemplate(code)) out.push(getStorageNamespace(code).examFormClassName(classId));
  }
  return out;
}

/** The verdict of one stored class form: a lock reason or null (closed, or never opened). */
function formVerdict(form) {
  if (form === null || form === undefined) return null;
  if (!isDoc(form) || !PROJECT_FORM_STATES.includes(form.state)) return "PROJECT_FORM_UNKNOWN";
  return form.state === "open" ? "OPEN_PROJECT_EXAM_FORM" : null;
}

/** A server-stamped instant (never a teacher's input) later than now by more than the margin: the clocks disagree. */
function stampAhead(value, nowMs) {
  const t = toMs(value);
  return !!t && t > nowMs + CLOCK_MARGIN_MS;
}

/** Whether the assignment is EXAM-TYPE (see the header). Its type and context are validated by the caller first. */
function isExamType(assignment) {
  if (EXAM_TYPE_LABELS.includes(assignment.assignmentType)) return true;
  const explicit = ACTIVITY_CONTEXTS.includes(assignment.activityContext) ? assignment.activityContext : undefined;
  if (examActivityContext(assignment.examSnapshot, explicit) === "exam") return true;
  if (isTimedAssignment(assignment)) return true;
  return attemptPolicyOf(assignment) === "strict";
}

/** A present window value that does not parse to an instant (an absent one is "no constraint", as everywhere in the repository). */
const badInstant = v => !absent(v) && !toMs(v);

/**
 * The verdict of ONE published assignment of an open class for this student: a lock reason or null. `submission` is the student's own
 * submission document (null when there is none).
 */
function assignmentVerdict(assignment, submission, nowMs) {
  const a = assignment;
  if (!isDoc(a) || !isSafeId(a.assignmentId)) return "DOCUMENT_CORRUPT";
  if (!absent(a.schemaVersion) && !KNOWN_ASSIGNMENT_SCHEMA_VERSIONS.includes(a.schemaVersion)) return "ASSIGNMENT_VERSION_UNKNOWN";
  if (!absent(a.attemptModelVersion)) {
    const v = a.attemptModelVersion;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > MAX_ATTEMPT_MODEL_VERSION) return "ASSIGNMENT_VERSION_UNKNOWN";
  }
  if (!absent(a.assignmentType) && !ASSIGNMENT_TYPES.includes(a.assignmentType)) return "ASSIGNMENT_TYPE_UNKNOWN";
  if (!absent(a.activityContext) && !ACTIVITY_CONTEXTS.includes(a.activityContext)) return "ASSIGNMENT_TYPE_UNKNOWN";
  if (submission !== null && submission !== undefined && !isDoc(submission)) return "DOCUMENT_CORRUPT";
  const sub = submission || null;
  const rawActive = sub ? sub.activeAttempt : null;
  if (rawActive !== undefined && rawActive !== null && (!isDoc(rawActive) || !toMs(rawActive.startedAt))) return "DOCUMENT_CORRUPT";
  const active = activeAttemptOf(sub);
  if (stampAhead(a.createdAt, nowMs) || stampAhead(a.updatedAt, nowMs) || stampAhead(a.publishedAt, nowMs)) return "CLOCK_UNTRUSTED";
  if (sub && stampAhead(sub.updatedAt, nowMs)) return "CLOCK_UNTRUSTED";
  if (active && (stampAhead(active.startedAt, nowMs) || stampAhead(active.lastSavedAt, nowMs))) return "CLOCK_UNTRUSTED";
  const exam = isExamType(a);
  if (!exam && !active) return null;   // a non-exam assignment without a live attempt: its window never locks (plan §4 row 1)
  if (badInstant(a.openAt) || badInstant(a.dueAt) || badInstant(sub && sub.dueAtOverride)) return "WINDOW_INVALID";
  if (a.latePolicy !== undefined && a.latePolicy !== null && !normalizeLatePolicy(a.latePolicy)) return "WINDOW_INVALID";
  // The student's own window: openAt, and the hard close = the later of the due date and the student's extension, plus a late window.
  const av = getAssignmentAvailability(a, sub, nowMs);
  const closed = !!av.closeMs && nowMs > av.closeMs + CLOCK_MARGIN_MS;
  if (active && !closed) return "LIVE_ATTEMPT";
  const opened = !av.openMs || nowMs >= av.openMs - CLOCK_MARGIN_MS;
  // D2: without a window end (no due date for this student) the window never locks the class; a live attempt did above.
  if (exam && av.closeMs && opened && !closed) return "OPEN_EXAM_WINDOW";
  return null;
}

/**
 * N4 — whether this assignment's class window must be checked against the classmates' personal extensions: an EXAM-TYPE assignment
 * with a CLASS due date (D2: an undated exam never locks the class), whose window has opened, and whose window has closed for this
 * student (otherwise assignmentVerdict already locks). Called only for an assignment whose own verdict is null, so it is validated.
 */
function extensionCandidate(assignment, submission, nowMs) {
  if (!isExamType(assignment)) return false;
  const classWindow = getAssignmentAvailability(assignment, null, nowMs);
  if (!classWindow.closeMs) return false;
  if (classWindow.openMs && nowMs < classWindow.openMs - CLOCK_MARGIN_MS) return false;
  const own = getAssignmentAvailability(assignment, submission || null, nowMs);
  return !!own.closeMs && nowMs > own.closeMs + CLOCK_MARGIN_MS;
}

/**
 * N4 — the verdict of the classmates' extensions on one candidate exam: OPEN_EXAM_WINDOW while the latest personal close (each
 * student's dueAtOverride, extension-only, plus the late window) has not passed beyond the guard band; a lock reason for anything
 * the module cannot read with certainty; null otherwise. `submissions` is every submission document stored for the assignment.
 */
function extensionVerdict(assignment, submissions, nowMs) {
  if (!Array.isArray(submissions)) return "PARTIAL_READ";
  let open = false;
  for (const s of submissions) {
    if (!isDoc(s)) return "DOCUMENT_CORRUPT";
    if (badInstant(s.dueAtOverride)) return "WINDOW_INVALID";
    if (absent(s.dueAtOverride)) continue;
    const close = getAssignmentAvailability(assignment, s, nowMs).closeMs;
    if (close && nowMs <= close + CLOCK_MARGIN_MS) open = true;
  }
  return open ? "OPEN_EXAM_WINDOW" : null;
}

/** The reason that the decision reports when several assignments lock: definite first, then the unknown states in their order. */
function strongest(reasons) {
  for (const r of LOCK_REASONS) if (reasons.has(r)) return r;
  return null;
}

/**
 * Decide the exam lock for one student.
 *
 *   input  { container, student, nowMs }   student: the document requireActiveStudentSession loaded (never a body value);
 *                                          nowMs: the server's time (Date.now() when omitted)
 *   deps   { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency }   the platform-storage READ functions (required);
 *                                                                               listJson also lists an exam's submissions (N4): a
 *                                                                               caller may pass an ETag-verified reader with the same
 *                                                                               (container, prefix) → documents contract
 *          { timeoutMs }                                                          optional deadline (default DEFAULT_TIMEOUT_MS)
 *          { loadPublishedAssignmentsForClasses }                                 test seam only
 *
 * → a frozen { locked: true, code: "ASSISTANT_EXAM_LOCK", reason } or { locked: false, code: null, reason: "NO_EXAM_ACTIVITY" }.
 * Never throws and never writes.
 */
async function decideAssistantExamLock(input, deps) {
  try {
    const { container, student } = isDoc(input) ? input : {};
    const nowMs = isDoc(input) && input.nowMs !== undefined ? input.nowMs : Date.now();
    if (!trustedNow(nowMs)) return lockedFor("CLOCK_UNTRUSTED");
    const classes = studentClasses(student);
    const d = isDoc(deps) ? deps : {};
    const dl = d.downloadJsonOrNull, ls = d.listJson, mc = d.mapConcurrent, rc = d.getReadConcurrency;
    const load = d.loadPublishedAssignmentsForClasses || loadPublishedAssignmentsForClasses;
    if (typeof dl !== "function" || typeof ls !== "function" || typeof mc !== "function" || typeof rc !== "function" || typeof load !== "function") return lockedFor("STORAGE_ERROR");
    const timeoutMs = Number.isFinite(d.timeoutMs) && d.timeoutMs > 0 ? d.timeoutMs : DEFAULT_TIMEOUT_MS;

    const reads = (async () => {
      const limit = rc();
      const classDocs = await mc(classes.ids, limit, id => dl(container, CLASS_PREFIX + id + ".json"));
      if (!Array.isArray(classDocs) || classDocs.length !== classes.ids.length) fail("PARTIAL_READ");
      const openList = openClasses(classes, classDocs);
      const open = openList.map(c => c.classId);
      const formNames = formsToRead(openList);
      const forms = await mc(formNames, limit, name => dl(container, name));
      if (!Array.isArray(forms) || forms.length !== formNames.length) fail("PARTIAL_READ");
      if (!open.length) return { open, selected: [], own: [], candidates: [], extensions: [], forms };
      // The repository's per-class published-assignment reader (index or legacy scan; every document re-validated), read-only.
      const idx = await load(container, open, { downloadJsonOrNull: dl, listJson: ls, mapConcurrent: mc, getReadConcurrency: rc, mutateJsonWithRetry: refuseWrite }, null);
      const byClass = idx && idx.byClass instanceof Map ? idx.byClass : null;
      if (!byClass) fail("PARTIAL_READ");
      const selected = [], seen = new Set();
      for (const id of open) {
        const list = byClass.get(id);
        if (!Array.isArray(list)) fail("PARTIAL_READ");
        for (const a of list) {
          if (!isDoc(a) || normalizeAssignmentStatus(a) !== "published" || String(a.classId || "") !== id) continue;   // the reader's own rule, kept
          if (!isSafeId(a.assignmentId)) fail("DOCUMENT_CORRUPT");
          if (seen.has(a.assignmentId)) continue;
          seen.add(a.assignmentId);
          selected.push(a);
        }
      }
      const submissions = await mc(selected, limit, a => dl(container, SUBMISSION_PREFIX + a.assignmentId + "/" + student.userId + ".json"));
      if (!Array.isArray(submissions) || submissions.length !== selected.length) fail("PARTIAL_READ");
      const own = selected.map((a, i) => assignmentVerdict(a, submissions[i], nowMs));
      // N4 — the classmates' extensions, for each exam whose class window closed for this student. Skipped when an own window or a
      // live attempt already locks: the extensions can then only add OPEN_EXAM_WINDOW or a lower-ranked reason, never change the answer.
      const settled = own.includes("LIVE_ATTEMPT") || own.includes("OPEN_EXAM_WINDOW");
      const candidates = settled ? [] : selected.filter((a, i) => own[i] === null && extensionCandidate(a, submissions[i], nowMs));
      if (candidates.length > MAX_EXTENSION_CANDIDATES) fail("EXTENSION_SCAN_LIMIT");
      const extensions = await mc(candidates, limit, a => ls(container, SUBMISSION_PREFIX + a.assignmentId + "/"));
      if (!Array.isArray(extensions) || extensions.length !== candidates.length) fail("PARTIAL_READ");
      return { open, selected, own, candidates, extensions, forms };
    })();

    const state = await withDeadline(reads, timeoutMs);
    if (state === TIMEOUT) return lockedFor("STORAGE_TIMEOUT");
    const reasons = new Set();
    for (const r of state.own || []) if (r) reasons.add(r);
    (state.candidates || []).forEach((a, i) => { const r = extensionVerdict(a, state.extensions[i], nowMs); if (r) reasons.add(r); });
    for (const form of state.forms) { const r = formVerdict(form); if (r) reasons.add(r); }
    const reason = strongest(reasons);
    return reason ? lockedFor(reason) : UNLOCKED;
  } catch (e) {
    return lockedFor(e instanceof LockReason ? e.lockReason : "STORAGE_ERROR");
  }
}

module.exports = {
  LOCK_CODE, LOCK_REASONS, DEFINITE_REASONS, UNKNOWN_STATE_REASONS, UNLOCKED_REASON, CLOCK_MARGIN_MS, DEFAULT_TIMEOUT_MS, MAX_EXTENSION_CANDIDATES,
  MIN_TRUSTED_NOW_MS, MAX_TRUSTED_NOW_MS, EXAM_TYPE_LABELS,
  decideAssistantExamLock, assignmentVerdict, isExamType, formVerdict, extensionCandidate, extensionVerdict,
  // H7-3b-2: the similarity check reads the student's classes by the same rules (it throws LockReason; the caller maps it)
  studentClasses, openClasses
};

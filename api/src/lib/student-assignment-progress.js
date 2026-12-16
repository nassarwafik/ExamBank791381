// Roster polish R4 — the «الواجبات» column of the class roster: how many of the assignments DUE from one student in one class they
// handed in. Owner decisions 2026-12-16 (the recommended rule of the counting proposal, all seven accepted):
//
//   an assignment of the class counts only when it is
//     1. of this class and PUBLISHED now (drafts and archived assignments never count — decision 1);
//     2. open to students (no openAt, or openAt in the past: a scheduled one never counts);
//     3. not «تدريب» (activity context "training" — decision 6);
//     4. not excused for this student in the class gradebook (decision 5);
//   and then
//     due        — its effective due date for this student (the later of the class date and the student's own extension) has passed,
//                  OR the student handed it in early; an assignment without a due date is due only once handed in (decision 2);
//     submitted  — due AND at least one completed attempt (late, timed out, awaiting review all count: handing in, not the mark);
//     missing    — due − submitted; `inLateWindow` of them can still be handed in (decision 3), the earliest until `lateUntil`;
//     openNow    — counted, not handed in, not yet due (shown in the tooltip, never in the ratio).
//   A shared student (P11-A) is not asked for what fell due before the owner added them to the class (`joinedAt`); nor is a home
//   student for what fell due before the later of their move into the class (R5, decision 4: `classJoinedAt`) and their account's
//   creation (R6: a student created mid-year). A record with neither date is asked for every assignment of the class: an unknown date
//   changes nothing, and nothing is migrated. Work handed in is counted whatever its date.
//
// PURE and read-only: it never reads storage, never writes, never sees a mark, and decides nothing about grading. FAIL CLOSED: an
// assignment whose submission document could not be read is left out of every count and sets `incomplete` — a storage fault never
// shows as «فاتَه».
const { normalizeAssignmentStatus } = require("./assignment-lifecycle");
const { getAssignmentAvailability } = require("./assignment-availability");
const { examActivityContext } = require("./shared-finalization/assessmentActivityPolicy");

const toMs = v => { const t = Date.parse(String(v || "")); return Number.isFinite(t) ? t : 0; };
const hasSubmitted = s => !!s && Array.isArray(s.attempts) && s.attempts.length > 0;

function isTraining(assignment) {
  const explicit = assignment.activityContext === "training" || assignment.activityContext === "exam" ? assignment.activityContext : undefined;
  return examActivityContext(assignment.examSnapshot, explicit) === "training";
}

/**
 * One student's progress in one class.
 *   classId      — the listed class
 *   assignments  — the class's assignment documents (re-checked here: published, same class)
 *   submissions  — Map<assignmentId, submission document> of THIS student (absent = never opened it)
 *   unreadable   — Set<assignmentId> whose submission document exists but could not be read
 *   excused      — Set<assignmentId> the teacher excused this student from (class gradebook)
 *   joinedAt     — ISO time the student was added to the class, or "" when unknown (every assignment counts)
 *   nowMs        — the instant to judge "due" at
 * → { due, submitted, missing, inLateWindow, lateUntil, openNow, incomplete }
 */
function deriveStudentAssignmentProgress({ classId, assignments, submissions, unreadable, excused, joinedAt, nowMs }) {
  const out = { due: 0, submitted: 0, missing: 0, inLateWindow: 0, lateUntil: "", openNow: 0, incomplete: false };
  const subs = submissions instanceof Map ? submissions : new Map();
  const bad = unreadable instanceof Set ? unreadable : new Set();
  const skip = excused instanceof Set ? excused : new Set();
  const joinedMs = toMs(joinedAt);
  let lateUntilMs = 0;
  for (const a of Array.isArray(assignments) ? assignments : []) {
    if (!a || typeof a !== "object" || !a.assignmentId) continue;
    const id = String(a.assignmentId);
    if (String(a.classId || "") !== String(classId || "") || normalizeAssignmentStatus(a) !== "published") continue;
    if (isTraining(a) || skip.has(id)) continue;
    if (bad.has(id)) { out.incomplete = true; continue; }
    const submission = subs.get(id) || null;
    const availability = getAssignmentAvailability(a, submission, nowMs);
    if (availability.isBeforeOpen) continue;
    const handedIn = hasSubmitted(submission);
    const duePassed = availability.dueMs > 0 && availability.dueMs < nowMs;
    if (!handedIn && duePassed && joinedMs && availability.dueMs < joinedMs) continue;   // fell due before the student joined
    if (handedIn) { out.due += 1; out.submitted += 1; continue; }
    if (!duePassed) { out.openNow += 1; continue; }
    out.due += 1;
    out.missing += 1;
    if (availability.inLateWindow) {
      out.inLateWindow += 1;
      if (!lateUntilMs || availability.closeMs < lateUntilMs) lateUntilMs = availability.closeMs;
    }
  }
  if (lateUntilMs) out.lateUntil = new Date(lateUntilMs).toISOString();
  return out;
}

/**
 * The assignments the teacher excused each student from, read off the class gradebook's scheme and entries documents.
 *   scheme  — platform/gradebooks/<classId>/scheme.json value (or null: no gradebook)
 *   entries — platform/gradebooks/<classId>/entries.json value (or null)
 * → Map<studentId, Set<assignmentId>>
 */
function excusedAssignments(scheme, entries) {
  const out = new Map();
  const cells = entries && typeof entries === "object" && entries.cells && typeof entries.cells === "object" ? entries.cells : null;
  const categories = scheme && typeof scheme === "object" && Array.isArray(scheme.categories) ? scheme.categories : [];
  if (!cells) return out;
  for (const category of categories) {
    for (const item of Array.isArray(category && category.items) ? category.items : []) {
      const source = item && item.source;
      if (!source || source.kind !== "assignment" || !source.assignmentId) continue;
      const row = cells[item.itemId];
      if (!row || typeof row !== "object") continue;
      for (const [studentId, cell] of Object.entries(row)) {
        if (!cell || cell.decision !== "excused") continue;
        if (!out.has(studentId)) out.set(studentId, new Set());
        out.get(studentId).add(String(source.assignmentId));
      }
    }
  }
  return out;
}

module.exports = { deriveStudentAssignmentProgress, excusedAssignments };

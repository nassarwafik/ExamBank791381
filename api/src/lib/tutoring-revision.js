// Tadris+ TU2 — «إرجاع للتعديل» (return for revision) in a tutoring class. docs/enterprise-individual-tutoring-tu-plan.md §3.3, §8.
//
// The teacher returns SOME questions of a student's latest completed attempt. The student gets ONE extra attempt (a revision attempt)
// that starts with all of their previous answers; only the returned questions can change. Owner decisions TU-D2..TU-D5:
//   TU-D2  a question that was NOT returned keeps its submitted answer, ENFORCED HERE on every save and every completion (whatever the
//          device sends, the server writes the stored answer back; an answer that was absent stays absent);
//   TU-D3  the grade of a question that was not returned is carried: the attempt is graded normally (same snapshot, same answer ⇒ the
//          same automatic grade; a coding question is graded again by the official path, never shortcut), then the teacher's MANUAL
//          decisions on the non-returned questions (manualOverrides of that question and of its composite parts) are copied onto the
//          new attempt, and the ONE canonical rebuild (attempt-grade-rebuild.js) recomputes the totals. A returned question is graded
//          fresh and goes to the teacher again: nothing of it is carried. Anything uncertain fails toward teacher review, never a zero;
//   TU-D4  the comments of the returned questions (and the overall note) are shown to the student as soon as the work is returned,
//          even before results are released — the marks stay governed by the results release;
//   TU-D5  a return does not use one of the assignment's attempts: it grants this student exactly one more; at most 5 rounds.
//
// Scope limits of TU2 (fail closed, refused before anything is written):
//   - an exam with a parametricNumeric question (top level or a composite part): its numbers are generated from the attempt number,
//     so a new attempt would show — and grade — different numbers under a locked answer;
//   - a legacy attempt model (< 2): attempts there can start lazily from a save, without the explicit start this flow hooks into.
//
// Storage (on the submission document, additive):
//   revisionRequest  { round, fromAttempt, questionIds[], requestedAt, requestedBy, reviewRevision, dueAt? }   the one OPEN request
//   revisionHistory  [ { ...request, closedAt, closedByAttempt } ]                                            closed requests, oldest first
//   activeAttempt / attempts[]: revisionOf (the attempt it revises), revisionRound, revisionQuestionIds         on the revision attempt
//
// Every function here is pure (no storage, no clock unless given); the routes own auth, locks, CAS and audit.
const { flattenQuestions } = require("./exam-structure");
const { rebuildAttemptGrades } = require("./attempt-grade-rebuild");
const { COMPOSITE_CHILD_SEPARATOR } = require("./shared-finalization/compositeModel");
const { attemptModelVersion } = require("./assignment-availability");
const { seedAttemptOf } = require("./assignment-grading");

const MAX_ROUNDS = 5;
const SAFE_QID = /^[A-Za-z0-9._:-]{1,128}$/;
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function refusal(status, code, error) { const e = new Error(error); e.httpStatus = status; e.code = code; return e; }

/** True when any node of the exam is a parametricNumeric question or part (deep scan: fail closed on any nesting). */
function hasParametric(exam) {
  const seen = new Set();
  const walk = v => {
    if (!v || typeof v !== "object" || seen.has(v)) return false;
    seen.add(v);
    if (!Array.isArray(v) && (v.presentationType === "parametricNumeric" || v.type === "parametricNumeric")) return true;
    for (const x of Array.isArray(v) ? v : Object.values(v)) if (walk(x)) return true;
    return false;
  };
  return walk(exam);
}

/** Why this assignment cannot use «إرجاع للتعديل», or null. */
function unsupportedReason(assignment) {
  if (attemptModelVersion(assignment) < 2) return refusal(409, "REVISION_UNSUPPORTED_ASSIGNMENT", "هذا الواجب من نموذج محاولات قديم ولا يدعم الإرجاع للتعديل. أنشئ واجبًا جديدًا.");
  return null;
}

const requestShapeOk = r => isObj(r) && Number.isInteger(r.round) && r.round >= 1 && Number.isInteger(r.fromAttempt) && r.fromAttempt >= 1
  && Array.isArray(r.questionIds) && r.questionIds.length > 0 && r.questionIds.every(id => typeof id === "string" && SAFE_QID.test(id));

/** The OPEN request of a submission, or null. A malformed stored request is null for reading (the student sees no revision). */
function openRequest(doc) {
  const r = doc && doc.revisionRequest;
  return requestShapeOk(r) && !r.closedAt ? r : null;
}

const roundsUsed = doc => (Array.isArray(doc && doc.revisionHistory) ? doc.revisionHistory.length : 0) + (doc && doc.revisionRequest ? 1 : 0);

/** The top-level question ids of the published exam. */
const examQuestionIds = exam => flattenQuestions(exam).map(x => x.questionId);

/** The top-level question an override key belongs to: the key itself, or the composite parent of a «<id>::part::<partId>» key. */
function overrideOwner(key, topIds) {
  if (topIds.has(key)) return key;
  const i = key.indexOf(COMPOSITE_CHILD_SEPARATOR);
  if (i > 0) { const parent = key.slice(0, i); if (topIds.has(parent)) return parent; }
  return null;
}

/** Every coding target of the attempt is settled: complete / reviewRequired, or decided by a teacher mark. Missing → settled. */
function codingSettled(attempt, isTerminalState, overrideScoreOf) {
  const t = attempt && isObj(attempt.codingGrading) && isObj(attempt.codingGrading.targets) ? attempt.codingGrading.targets : null;
  if (!t) return true;
  for (const [key, x] of Object.entries(t)) {
    if (!isObj(x)) return false;
    if (isTerminalState(x.state)) continue;
    if (overrideScoreOf(attempt, key) !== null) continue;
    return false;
  }
  return true;
}

/**
 * Validates a return and writes it onto the submission document (in place). Throws a refusal (httpStatus + code) and writes nothing
 * when any condition fails; returns { doc, unchanged } — `unchanged` when the SAME request is already open (an idempotent repeat).
 *   { assignment, doc, attemptNumber, questionIds, expectedReviewRevision, dueAt (ISO or ""), actor, nowMs, availability, coding }
 * `availability(doc)` → the attempt state of that document (assignment-availability attemptState, bound by the caller);
 * `coding` = { isTerminalState, overrideScoreOf } from coding/official-grading.js.
 */
function applyReturn({ assignment, doc, attemptNumber, questionIds, expectedReviewRevision, dueAt, actor, nowMs, availability, coding }) {
  const bad = unsupportedReason(assignment);
  if (bad) throw bad;
  if (!doc) throw refusal(404, "SUBMISSION_NOT_FOUND", "التسليم غير موجود.");
  const attempts = Array.isArray(doc.attempts) ? doc.attempts : [];
  const last = attempts.length ? attempts[attempts.length - 1] : null;
  if (!Array.isArray(questionIds) || !questionIds.length) throw refusal(400, "REVISION_QUESTIONS_REQUIRED", "اختر سؤالًا واحدًا على الأقل لإرجاعه للتعديل.");
  const ids = [...new Set(questionIds.map(String))];
  if (ids.length !== questionIds.length) throw refusal(400, "REVISION_QUESTIONS_INVALID", "قائمة الأسئلة غير صالحة.");
  const exam = examQuestionIds(assignment.examSnapshot), examSet = new Set(exam);
  if (!ids.every(id => SAFE_QID.test(id) && examSet.has(id))) throw refusal(400, "REVISION_QUESTIONS_INVALID", "سؤال ليس من هذا الواجب.");
  const ordered = exam.filter(id => ids.includes(id));   // canonical: exam order

  const open = openRequest(doc);
  if (open) {
    if (open.fromAttempt === attemptNumber && open.questionIds.length === ordered.length && open.questionIds.every((x, i) => x === ordered[i])) return { doc, unchanged: true };
    throw refusal(409, "REVISION_ALREADY_OPEN", "أُرجعت هذه المهمة للتعديل من قبل، والطالب لم يسلّم التعديل بعد.");
  }
  if (doc.revisionRequest && !open && !doc.revisionRequest.closedAt) throw refusal(409, "REVISION_STATE_INVALID", "سجل الإرجاع لهذا الطالب غير سليم. لم يُكتب شيء؛ راجع الدعم.");
  if (doc.activeAttempt) throw refusal(409, "ATTEMPT_ACTIVE", "لدى الطالب محاولة جارية الآن. انتظر حتى يسلّمها.");
  if (!last || Number(last.attemptNumber) !== attemptNumber) throw refusal(409, "REVISION_NOT_LATEST", "يمكن إرجاع آخر محاولة مسلّمة فقط. حدّث الصفحة.");
  const rev = Number(last.reviewRevision);
  const current = Number.isInteger(rev) && rev >= 0 ? rev : 0;
  if (typeof expectedReviewRevision !== "number" || !Number.isInteger(expectedReviewRevision) || expectedReviewRevision !== current) throw refusal(409, "REVIEW_STALE", "تغيّر تصحيح هذه المحاولة بعد فتحك لها. حدّث الصفحة ثم أعد المحاولة.");
  if (!codingSettled(last, coding.isTerminalState, coding.overrideScoreOf)) throw refusal(409, "REVISION_CODING_PENDING", "ما زال تصحيح سؤال برمجة في هذه المحاولة جاريًا. انتظر حتى ينتهي.");
  if (roundsUsed(doc) >= MAX_ROUNDS) throw refusal(409, "REVISION_LIMIT", "بلغت هذه المهمة الحد الأقصى لجولات التعديل (" + MAX_ROUNDS + ").");

  const now = new Date(nowMs).toISOString();
  const next = clone(doc);
  if (dueAt) {
    const ms = Date.parse(dueAt);
    if (!Number.isFinite(ms) || ms <= nowMs) throw refusal(400, "REVISION_DEADLINE_INVALID", "يجب أن يكون موعد التعديل في المستقبل.");
    const prev = Date.parse(next.dueAtOverride || "");
    if (!Number.isFinite(prev) || ms > prev) next.dueAtOverride = new Date(ms).toISOString();   // never shortens a personal deadline
  }
  next.allowedAttempts = Math.max(Number(next.allowedAttempts) || 0, attempts.length + 1);
  const st = availability(next);
  if (st.availability !== "open" || !(st.attemptsUsed < st.allowedAttempts)) {
    throw refusal(409, st.availability === "scheduled" ? "REVISION_NOT_OPEN" : "REVISION_DEADLINE_REQUIRED", st.availability === "scheduled" ? "لم يُفتح هذا الواجب بعد." : "انتهى موعد هذا الواجب. حدّد موعدًا جديدًا للتعديل.");
  }
  next.revisionRequest = { round: roundsUsed(doc) + 1, fromAttempt: attemptNumber, questionIds: ordered, requestedAt: now, requestedBy: String(actor || ""), reviewRevision: current, ...(next.dueAtOverride && dueAt ? { dueAt: next.dueAtOverride } : {}) };
  next.updatedAt = now;
  return { doc: next, unchanged: false };
}

/** The attempt the open request revises, when the NEXT attempt to start is the revision attempt; else null. */
function revisionStartOf(doc) {
  const r = openRequest(doc);
  if (!r || doc.activeAttempt) return null;
  const attempts = Array.isArray(doc.attempts) ? doc.attempts : [];
  if (attempts.length !== r.fromAttempt) return null;
  const prev = attempts[attempts.length - 1];
  return prev && Number(prev.attemptNumber) === r.fromAttempt ? { request: r, prev } : null;
}

/** Marks a freshly created active attempt as the revision attempt and seeds the draft with all previous answers (in place). */
function startRevisionAttempt(doc, activeAttempt) {
  const s = revisionStartOf({ ...doc, activeAttempt: null });
  if (!s) return false;
  activeAttempt.revisionOf = s.request.fromAttempt;
  activeAttempt.revisionRound = s.request.round;
  activeAttempt.revisionQuestionIds = [...s.request.questionIds];
  // TU9 (owner option A) — the revision shows and is graded on the numbers of the ORIGINAL attempt (inherited across rounds). A previous
  // attempt whose own seed is untrustworthy gives 0, which seedAttemptOf rejects: its parametric questions then fail closed to the teacher.
  const seed = seedAttemptOf(s.prev);
  activeAttempt.parametricSeedAttempt = seed === null ? 0 : seed;
  doc.draftAnswers = clone(isObj(s.prev.answers) ? s.prev.answers : {});
  doc.draftSavedAt = "";
  return true;
}

/** The revision context of an active (or just-completed) attempt: { prev, returned:Set } or null for an ordinary attempt. */
function revisionContextOf(doc, attempt) {
  if (!attempt || !Number.isInteger(attempt.revisionOf) || !Array.isArray(attempt.revisionQuestionIds)) return null;
  const prev = (Array.isArray(doc && doc.attempts) ? doc.attempts : []).find(x => Number(x.attemptNumber) === attempt.revisionOf);
  if (!prev) return { broken: true };
  return { prev, returned: new Set(attempt.revisionQuestionIds.map(String)) };
}

/**
 * TU-D2 — the answers of a revision attempt: the device's answers for the RETURNED questions only; every other question gets its
 * stored previous answer back (or none, if it had none). An ordinary attempt's answers pass through unchanged. A revision attempt
 * whose previous attempt is missing (corrupt data) cannot be locked: its answers pass through as sent, so nothing is ever graded as
 * an unanswered zero, and finishRevisionAttempt flags the attempt (`revisionIntegrity`) for the teacher.
 */
function lockAnswers(doc, attempt, answers) {
  const ctx = revisionContextOf(doc, attempt);
  if (!ctx || ctx.broken) return answers;
  const src = isObj(answers) ? answers : {};
  const out = {};
  for (const id of Object.keys(src)) if (ctx.returned.has(id)) out[id] = src[id];
  const prevAnswers = isObj(ctx.prev.answers) ? ctx.prev.answers : {};
  for (const id of Object.keys(prevAnswers)) if (!ctx.returned.has(id)) out[id] = clone(prevAnswers[id]);
  return out;
}

/**
 * TU-D3 — after the revision attempt is graded normally: stamps the revision fields, copies the teacher's manual decisions on the
 * NON-returned questions from the previous attempt (only for a question whose stored answer is byte-identical — always true when the
 * lock held; a mismatch is left to the teacher), and rebuilds the totals with the one canonical rebuild. Mutates `attempt`.
 */
function finishRevisionAttempt(doc, active, attempt) {
  if (!active || !Number.isInteger(active.revisionOf)) return attempt;
  attempt.revisionOf = active.revisionOf;
  attempt.revisionRound = active.revisionRound;
  attempt.revisionQuestionIds = Array.isArray(active.revisionQuestionIds) ? [...active.revisionQuestionIds] : [];
  if (hasOwn(active, "parametricSeedAttempt")) attempt.parametricSeedAttempt = active.parametricSeedAttempt;   // TU9 — the review regenerates the same numbers
  const ctx = revisionContextOf(doc, attempt);
  if (!ctx) return attempt;
  if (ctx.broken) { attempt.revisionIntegrity = "previousAttemptMissing"; return attempt; }   // graded as sent; nothing carried
  const topIds = new Set((Array.isArray(attempt.questionGrades) ? attempt.questionGrades : []).filter(isObj).map(g => String(g.questionId || "")));
  const prevOverrides = isObj(ctx.prev.manualOverrides) ? ctx.prev.manualOverrides : {};
  const prevAnswers = isObj(ctx.prev.answers) ? ctx.prev.answers : {}, nowAnswers = isObj(attempt.answers) ? attempt.answers : {};
  const same = id => JSON.stringify(hasOwn(prevAnswers, id) ? prevAnswers[id] : null) === JSON.stringify(hasOwn(nowAnswers, id) ? nowAnswers[id] : null);
  const carried = {};
  for (const [key, value] of Object.entries(prevOverrides)) {
    const owner = overrideOwner(key, topIds);
    if (!owner || ctx.returned.has(owner) || !same(owner) || !isObj(value)) continue;
    carried[key] = { ...clone(value), carriedFrom: ctx.prev.attemptNumber };
  }
  attempt.manualOverrides = { ...(isObj(attempt.manualOverrides) ? attempt.manualOverrides : {}), ...carried };
  if (Object.keys(carried).length) rebuildAttemptGrades(attempt);
  return attempt;
}

/** Closes the open request once its revision attempt is completed (in place). Idempotent. */
function closeRequest(doc, attempt, now) {
  const r = openRequest(doc);
  if (!r || !attempt || attempt.revisionOf !== r.fromAttempt) return;
  doc.revisionHistory = [...(Array.isArray(doc.revisionHistory) ? doc.revisionHistory : []), { ...r, closedAt: now, closedByAttempt: attempt.attemptNumber }];
  delete doc.revisionRequest;
}

/**
 * TU-D4 — what the student sees of an open revision: the round, the returned questions, and the teacher's comments on THOSE questions
 * (and their composite parts) plus the overall note — never a mark, never a comment on a question that was not returned. Null when
 * there is no open request (or the attempt it names is gone).
 */
function studentRevisionView(doc) {
  const r = openRequest(doc);
  if (!r) return null;
  const prev = (Array.isArray(doc.attempts) ? doc.attempts : []).find(x => Number(x.attemptNumber) === r.fromAttempt);
  if (!prev) return null;
  const returned = new Set(r.questionIds), comments = {};
  const o = isObj(prev.manualOverrides) ? prev.manualOverrides : {};
  // ownership against EVERY question of the attempt, then only the returned ones are shown (a kept question's note is not part of it)
  const topIds = new Set([...r.questionIds, ...(Array.isArray(prev.questionGrades) ? prev.questionGrades : []).filter(isObj).map(g => String(g.questionId || ""))]);
  for (const [key, v] of Object.entries(o)) {
    const owner = overrideOwner(key, topIds);
    const text = isObj(v) ? String(v.comment || "").trim() : "";
    if (owner && returned.has(owner) && text) comments[key] = text;
  }
  const active = doc.activeAttempt && doc.activeAttempt.revisionOf === r.fromAttempt;
  // TU5 — the display numbers of the returned questions, from the graded attempt itself: the result page shows the banner before the
  // exam's questions are loaded, so it cannot number them on its own. A question the attempt does not number is left out (never guessed).
  const numberOf = new Map((Array.isArray(prev.questionGrades) ? prev.questionGrades : []).filter(isObj).map(g => [String(g.questionId || ""), Number(g.questionNumber)]));
  const questionNumbers = r.questionIds.map(id => numberOf.get(id)).filter(n => Number.isInteger(n) && n > 0);
  return { round: r.round, fromAttempt: r.fromAttempt, questionIds: [...r.questionIds], questionNumbers, comments, feedback: String(prev.teacherFeedback || "").trim(), ...(r.dueAt ? { dueAt: r.dueAt } : {}), started: !!active };
}

/** The teacher's view of a submission's revision state (for the review page). */
function teacherRevisionView(doc) {
  const r = openRequest(doc);
  return {
    open: r ? { round: r.round, fromAttempt: r.fromAttempt, questionIds: [...r.questionIds], requestedAt: r.requestedAt, ...(r.dueAt ? { dueAt: r.dueAt } : {}) } : null,
    roundsUsed: roundsUsed(doc), maxRounds: MAX_ROUNDS
  };
}

module.exports = {
  MAX_ROUNDS, hasParametric, unsupportedReason, openRequest, applyReturn, revisionStartOf, startRevisionAttempt, revisionContextOf,
  lockAnswers, finishRevisionAttempt, closeRequest, studentRevisionView, teacherRevisionView, overrideOwner
};

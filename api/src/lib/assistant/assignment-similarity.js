"use strict";
// H7-3b-2 (docs/enterprise-h7-ai-educational-assistant.md §4 row 1, item 2; design record docs/enterprise-assistant-similarity-h73c.md)
// — the SIMILARITY CHECK: is the student's question a close match of the text of a question, or of the solution, of an assignment that
// is OPEN for this student right now, in any of their classes? A match closes the assistant for that question: the route refuses
// (ASSISTANT_SIMILAR_TO_ASSIGNMENT) before retrieval and before the provider, and says nothing of which assignment matched.
//
// WHICH ASSIGNMENTS: the student's classes as the exam lock reads them (exam-lock.js studentClasses / openClasses: the home class unless
// archived, a shared class while its document exists and is not archived); each class's PUBLISHED assignments through the repository's
// per-class reader (class-assignment-index.js, the very reader the lock uses, read-only); and of those, the ones whose window is open
// for this student now — opened (openAt, minus the clock margin) and not closed (the student's own hard close: the due date or their
// extension, plus the late window, plus the margin). An undated assignment stays open while it is published. ANY type counts
// (homework, practice, exam): the exam lock closes the assistant for an open exam anyway. Assignments of other classes are never read.
// The student's own submission is read only for an assignment whose CLASS window has closed (their extension may keep it open).
//
// READ COST: the same documents the exam lock reads (class documents, the class reader's index or scan, the student's own submissions),
// never more; the route passes one request-scoped read cache to both, so in the route this check adds no storage operation at all
// (docs §4, a fixed-count test). It never writes: the class reader gets a write function that always refuses.
//
// FAILS CLOSED: an unreadable or malformed class list, assignment, question structure, window or submission, a storage error or the
// read deadline, more assignment text than MAX_TEXT_CHARS, or text nested deeper than MAX_DEPTH → { open: false, code:
// "ASSISTANT_UNAVAILABLE", reason } (503 in the route, the reason counted and logged as a code) — never "no match".
//
// RF1 (docs/enterprise-assistant-similarity-h73c.md §13):
//   • B1 — a question's SOLUTION side is compared by the solution rule of similarity-text.js (no exact rule; the question must hold most
//     of the solution; a short solution is never compared), so a refusal never confirms a guess of an answer key;
//   • M1 — what the student never sees is not compared and does not count towards the bound: hidden tests, comparators, grading modes
//     and policies, patterns, ids and weights (NEVER_SHOWN_KEYS). MAX_TEXT_CHARS is derived from the code limits (see there);
//   • L1 — text deeper than MAX_DEPTH fails closed (TEXT_DEPTH) instead of being left out.
//
// The result is a frozen { open, code, reason } — and, for a refusal, `basis`: fixed codes only (which side matched; whether an
// undated or a practice assignment matched; whether ONLY such assignments did), for the pilot's counters (owner decision 2026-12-27:
// undated and practice assignments stay compared during the pilot, decided afterwards on data). Never an assignment id, title, text or
// count of matches.
const { loadPublishedAssignmentsForClasses } = require("../class-assignment-index");
const { normalizeAssignmentStatus } = require("../assignment-lifecycle");
const { getAssignmentAvailability, toMs } = require("../assignment-availability");
const { normalizeLatePolicy } = require("../late-policy");
const { studentClasses, openClasses, CLOCK_MARGIN_MS, MIN_TRUSTED_NOW_MS, MAX_TRUSTED_NOW_MS } = require("./exam-lock");
const { prepareQuestion, prepareUnit, prepareSolutionUnit, unitMatches } = require("./similarity-text");

const SIMILAR_CODE = "ASSISTANT_SIMILAR_TO_ASSIGNMENT";
const UNKNOWN_CODE = "ASSISTANT_UNAVAILABLE";
const UNKNOWN_REASONS = Object.freeze([
  "CLOCK_UNTRUSTED", "IDENTITY_UNKNOWN", "MEMBERSHIP_UNKNOWN", "STORAGE_TIMEOUT", "STORAGE_ERROR", "PARTIAL_READ", "CLASS_UNREADABLE",
  "DOCUMENT_CORRUPT", "WINDOW_INVALID", "TEXT_LIMIT", "TEXT_DEPTH"
]);
/** The codes a refusal's `basis` may hold. */
const SIMILAR_BASIS = Object.freeze(["SIMILAR_STEM", "SIMILAR_SOLUTION", "SIMILAR_UNDATED", "SIMILAR_PRACTICE", "SIMILAR_ONLY_UNDATED_OR_PRACTICE"]);
const RESULTS = Object.freeze({
  NO_MATCH: Object.freeze({ open: true, code: null, reason: "NO_MATCH" }),
  SIMILAR: Object.freeze({ open: false, code: SIMILAR_CODE, reason: "SIMILAR_TO_OPEN_ASSIGNMENT" }),
  ...Object.fromEntries(UNKNOWN_REASONS.map(r => [r, Object.freeze({ open: false, code: UNKNOWN_CODE, reason: r })]))
});
const unknown = reason => RESULTS[reason] || RESULTS.STORAGE_ERROR;
const similar = basis => Object.freeze({ ...RESULTS.SIMILAR, basis: Object.freeze(basis.filter(b => SIMILAR_BASIS.includes(b))) });

/** The deadline of all reads of one decision (ms), as the exam lock's. */
const DEFAULT_TIMEOUT_MS = 5000;
/**
 * The most assignment text one decision compares (characters, all open assignments together, NEVER_SHOWN_KEYS excluded); above it:
 * fail closed (TEXT_LIMIT, counted and logged). RF1 (M1) — derived from the code limits, not guessed: the largest text a student can
 * be shown in one coding question is its starter code plus, on the solution side, its reference solutions, each at most
 * CODE_SOURCE_MAX_BYTES (65 536 bytes, so at most as many characters) in each of the CODING_LANGUAGES (3): 2 × 3 × 65 536 = 393 216.
 * The bound holds TWO such questions at their legal maximum and 213 568 characters of other text besides (a bank question is at most
 * 5 000 characters of text and 12 options of 500; a manual instruction at most 5 000) — far above any assignment in the repository's
 * data. The decision's CPU at the bound is measured in the record (§13.3).
 */
const MAX_TEXT_CHARS = 1000000;
/**
 * How deep the text of one question node is walked (parts inside parts …). RF1 (L1): deeper text FAILS CLOSED (TEXT_DEPTH), never left
 * out. The deepest question structure in the repository's data is 6 levels; a composite question's group → part → rich table cell is 9.
 */
const MAX_DEPTH = 16;
/**
 * RF1 (M1, B1) — keys whose values the student never sees and that decide no wording: not compared, not walked, not counted (hidden
 * tests and their input and expected output, the comparator, the grading mode and policies, grading patterns, ids, weights).
 */
const NEVER_SHOWN_KEYS = new Set(["hiddenTests", "comparator", "gradingMode", "compileErrorPolicy", "scoringPolicy", "pattern", "patterns", "regex", "regexes", "acceptedPatterns", "gradingPattern", "id", "ids", "testId", "questionId", "weight", "weights"]);

/** The keys whose strings are the task as the student sees it (the question, its options and parts, its code). */
const STEM_KEYS = new Set(["text", "prompt", "stem", "question", "instructions", "content", "code", "label", "title", "template", "starterCode", "caption", "options", "choices", "items"]);
/** The keys whose strings are the solution side (answer keys, model answers, explanations, reference solutions, hints, notes). */
const SOLUTION_KEYS = new Set(["answer", "answers", "explanation", "rationale", "solution", "solutions", "modelAnswer", "referenceSolutions", "referenceSolution", "expectedAnswer", "expectedOutput", "correctText", "answerKey", "hint", "hints", "teacherNote", "feedback", "workedSolution"]);

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const isSafeId = v => typeof v === "string" && SAFE_ID.test(v);
const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);
const absent = v => v === undefined || v === null || v === "";
const badInstant = v => !absent(v) && !toMs(v);
const CLASS_PREFIX = "platform/classes/";
const SUBMISSION_PREFIX = "platform/submissions/";
const refuseWrite = async () => { throw new Error("The assistant similarity check never writes."); };

class Unknown extends Error { constructor(reason) { super(reason); this.reason = reason; } }
const fail = reason => { throw new Unknown(reason); };
const TIMEOUT = Symbol("similarity-timeout");
function withDeadline(promise, ms) {
  let timer = null;
  const deadline = new Promise(resolve => { timer = setTimeout(() => resolve(TIMEOUT), ms); if (timer && typeof timer.unref === "function") timer.unref(); });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

/**
 * The questions of an exam snapshot, in both stored shapes (sections[].questions, or the legacy flat questions). An ABSENT snapshot has
 * no question for the student to see, so nothing to compare; a snapshot that is present but malformed → corrupt (fail closed).
 */
function questionsOf(snapshot) {
  if (snapshot === undefined || snapshot === null) return [];
  if (!isDoc(snapshot)) fail("DOCUMENT_CORRUPT");
  const out = [];
  if (snapshot.sections !== undefined && snapshot.sections !== null) {
    if (!Array.isArray(snapshot.sections)) fail("DOCUMENT_CORRUPT");
    for (const s of snapshot.sections) {
      if (!isDoc(s) || (s.questions !== undefined && !Array.isArray(s.questions))) fail("DOCUMENT_CORRUPT");
      for (const q of s.questions || []) out.push(q);
    }
  }
  if (snapshot.questions !== undefined && snapshot.questions !== null) {
    if (!Array.isArray(snapshot.questions)) fail("DOCUMENT_CORRUPT");
    if (!Array.isArray(snapshot.sections)) for (const q of snapshot.questions) out.push(q);   // a structured exam's stray flat list is not shown
  }
  for (const q of out) if (!isDoc(q)) fail("DOCUMENT_CORRUPT");
  return out;
}

/**
 * The two texts of one question: what the student sees (stem) and the solution side. Strings only; other keys are ignored;
 * NEVER_SHOWN_KEYS are not walked. A string, list or object deeper than MAX_DEPTH → TEXT_DEPTH (fail closed).
 */
function textsOfQuestion(question) {
  const stem = [], solution = [];
  const walk = (value, key, inSolution, depth) => {
    if (depth > MAX_DEPTH && (typeof value === "string" || Array.isArray(value) || isDoc(value))) fail("TEXT_DEPTH");
    if (typeof value === "string") { if (inSolution) solution.push(value); else if (STEM_KEYS.has(key)) stem.push(value); return; }
    if (Array.isArray(value)) { for (const v of value) walk(v, key, inSolution, depth + 1); return; }
    if (isDoc(value)) for (const [k, v] of Object.entries(value)) if (!NEVER_SHOWN_KEYS.has(k)) walk(v, k, inSolution || SOLUTION_KEYS.has(k), depth + 1);
  };
  walk(question, "", false, 0);
  return { stem: stem.join("\n"), solution: solution.join("\n") };
}

/** The units of one assignment: its instructions, then each question's stem and solution (empty texts left out) → [{ side, text }]. */
function unitsOfAssignment(assignment) {
  const units = [];
  if (typeof assignment.instructions === "string" && assignment.instructions.trim()) units.push({ side: "stem", text: assignment.instructions });
  for (const q of questionsOf(assignment.examSnapshot)) {
    const { stem, solution } = textsOfQuestion(q);
    if (stem.trim()) units.push({ side: "stem", text: stem });
    if (solution.trim()) units.push({ side: "solution", text: solution });
  }
  return units;
}
/** A unit prepared for its side: the stem rules, or the solution rule (RF1, B1). */
const prepareUnitOf = unit => (unit.side === "solution" ? prepareSolutionUnit(unit.text) : prepareUnit(unit.text));

/** The class window of a published assignment (no student) and whether it has closed now. Invalid window values → WINDOW_INVALID. */
function classWindowClosed(a, nowMs) {
  if (badInstant(a.openAt) || badInstant(a.dueAt)) fail("WINDOW_INVALID");
  if (a.latePolicy !== undefined && a.latePolicy !== null && !normalizeLatePolicy(a.latePolicy)) fail("WINDOW_INVALID");
  const w = getAssignmentAvailability(a, null, nowMs);
  return !!w.closeMs && nowMs > w.closeMs + CLOCK_MARGIN_MS;
}

/** Whether a published assignment is open for this student now (their own submission given when it was read). */
function openForStudent(a, submission, nowMs) {
  if (submission !== null && submission !== undefined && !isDoc(submission)) fail("DOCUMENT_CORRUPT");
  if (badInstant(submission && submission.dueAtOverride)) fail("WINDOW_INVALID");
  const av = getAssignmentAvailability(a, submission || null, nowMs);
  const opened = !av.openMs || nowMs >= av.openMs - CLOCK_MARGIN_MS;
  const closed = !!av.closeMs && nowMs > av.closeMs + CLOCK_MARGIN_MS;
  return opened && !closed;
}

/**
 * Decide the similarity check for one question.
 *   input  { container, student, question, nowMs }   student: the session's own document (never a body value)
 *   deps   { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency }   READ functions (required); { timeoutMs } optional
 *          { loadPublishedAssignmentsForClasses }                                 test seam only
 * → a frozen { open, code, reason }. Never throws and never writes.
 */
async function decideAssignmentSimilarity(input, deps) {
  try {
    const { container, student, question } = isDoc(input) ? input : {};
    const nowMs = isDoc(input) && input.nowMs !== undefined ? input.nowMs : Date.now();
    if (typeof nowMs !== "number" || !Number.isFinite(nowMs) || nowMs < MIN_TRUSTED_NOW_MS || nowMs >= MAX_TRUSTED_NOW_MS) return unknown("CLOCK_UNTRUSTED");
    if (typeof question !== "string") return unknown("STORAGE_ERROR");
    let classes;
    try { classes = studentClasses(student); } catch (e) { return unknown(e && e.lockReason === "IDENTITY_UNKNOWN" ? "IDENTITY_UNKNOWN" : "MEMBERSHIP_UNKNOWN"); }
    const d = isDoc(deps) ? deps : {};
    const dl = d.downloadJsonOrNull, ls = d.listJson, mc = d.mapConcurrent, rc = d.getReadConcurrency;
    const load = d.loadPublishedAssignmentsForClasses || loadPublishedAssignmentsForClasses;
    if (typeof dl !== "function" || typeof ls !== "function" || typeof mc !== "function" || typeof rc !== "function" || typeof load !== "function") return unknown("STORAGE_ERROR");
    const timeoutMs = Number.isFinite(d.timeoutMs) && d.timeoutMs > 0 ? d.timeoutMs : DEFAULT_TIMEOUT_MS;

    const reads = (async () => {
      const limit = rc();
      const classDocs = await mc(classes.ids, limit, id => dl(container, CLASS_PREFIX + id + ".json"));
      if (!Array.isArray(classDocs) || classDocs.length !== classes.ids.length) fail("PARTIAL_READ");
      let open;
      try { open = openClasses(classes, classDocs).map(c => c.classId); } catch (e) { fail(e && e.lockReason === "CLASS_UNREADABLE" ? "CLASS_UNREADABLE" : "STORAGE_ERROR"); }
      if (!open.length) return [];
      const idx = await load(container, open, { downloadJsonOrNull: dl, listJson: ls, mapConcurrent: mc, getReadConcurrency: rc, mutateJsonWithRetry: refuseWrite }, null);
      const byClass = idx && idx.byClass instanceof Map ? idx.byClass : null;
      if (!byClass) fail("PARTIAL_READ");
      const published = [], seen = new Set();
      for (const id of open) {
        const list = byClass.get(id);
        if (!Array.isArray(list)) fail("PARTIAL_READ");
        for (const a of list) {
          if (!isDoc(a) || normalizeAssignmentStatus(a) !== "published" || String(a.classId || "") !== id) continue;   // the reader's own rule, kept
          if (!isSafeId(a.assignmentId)) fail("DOCUMENT_CORRUPT");
          if (seen.has(a.assignmentId)) continue;
          seen.add(a.assignmentId);
          published.push(a);
        }
      }
      // the student's own submission, only where the class window has closed (an extension may keep it open for them)
      const closedForClass = published.map(a => classWindowClosed(a, nowMs));
      const toRead = published.filter((a, i) => closedForClass[i]);
      const subs = await mc(toRead, limit, a => dl(container, SUBMISSION_PREFIX + a.assignmentId + "/" + student.userId + ".json"));
      if (!Array.isArray(subs) || subs.length !== toRead.length) fail("PARTIAL_READ");
      const subOf = new Map(toRead.map((a, i) => [a.assignmentId, subs[i]]));
      return published.filter((a, i) => (closedForClass[i] ? openForStudent(a, subOf.get(a.assignmentId), nowMs) : openForStudent(a, null, nowMs)));
    })();

    const openAssignments = await withDeadline(reads, timeoutMs);
    if (openAssignments === TIMEOUT) return unknown("STORAGE_TIMEOUT");
    const prepared = [];
    let chars = 0;
    for (const a of openAssignments) {
      const units = [];
      for (const unit of unitsOfAssignment(a)) {
        chars += unit.text.length;
        if (chars > MAX_TEXT_CHARS) return unknown("TEXT_LIMIT");
        units.push(prepareUnitOf(unit));
      }
      prepared.push({ undated: absent(a.dueAt), practice: a.assignmentType === "practice", units });
    }
    // every assignment is decided (no early exit), so the basis can say whether ONLY undated or practice assignments matched
    const q = prepareQuestion(question);
    let matched = false, stemHit = false, undated = false, practice = false, onlySoft = true;
    for (const p of prepared) {
      let hitStem = false, hitSolution = false;
      for (const u of p.units) if (unitMatches(q, u)) { if (u.side === "solution") hitSolution = true; else hitStem = true; }
      if (!hitStem && !hitSolution) continue;
      matched = true;
      if (hitStem) stemHit = true;
      if (p.undated) undated = true;
      if (p.practice) practice = true;
      if (!p.undated && !p.practice) onlySoft = false;
    }
    if (!matched) return RESULTS.NO_MATCH;
    return similar([stemHit ? "SIMILAR_STEM" : "SIMILAR_SOLUTION", ...(undated ? ["SIMILAR_UNDATED"] : []), ...(practice ? ["SIMILAR_PRACTICE"] : []), ...(onlySoft ? ["SIMILAR_ONLY_UNDATED_OR_PRACTICE"] : [])]);
  } catch (e) {
    return unknown(e instanceof Unknown ? e.reason : "STORAGE_ERROR");
  }
}

module.exports = {
  SIMILAR_CODE, UNKNOWN_CODE, UNKNOWN_REASONS, SIMILAR_BASIS, RESULTS, DEFAULT_TIMEOUT_MS, MAX_TEXT_CHARS, MAX_DEPTH, STEM_KEYS, SOLUTION_KEYS,
  NEVER_SHOWN_KEYS, decideAssignmentSimilarity, unitsOfAssignment, prepareUnitOf, textsOfQuestion, questionsOf, openForStudent
};

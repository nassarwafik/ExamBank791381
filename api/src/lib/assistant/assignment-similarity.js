"use strict";
// H7-3b-2 (docs/enterprise-h7-ai-educational-assistant.md §4 row 1, item 2; design record docs/enterprise-assistant-similarity-h73c.md)
// — the SIMILARITY CHECK: is the student's question a close match of the text of a question of an assignment that is OPEN for this
// student right now, in any of their classes? A match closes the assistant for that question: the route refuses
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
// read deadline, more assignment text than MAX_TEXT_CHARS (before or after normalization), or text nested deeper than MAX_DEPTH → { open: false, code:
// "ASSISTANT_UNAVAILABLE", reason } (503 in the route, the reason counted and logged as a code) — never "no match".
//
// RF1 and RF2 (docs/enterprise-assistant-similarity-h73c.md §13, §14):
//   • ONLY THE QUESTION SIDE IS READ (RF2, owner decision 2026-12-28): the text the student is shown — the assignment's instructions and
//     each question's text, options, parts, labels and code. Answer keys of every shape (text, blanks, tables, matching, labels), model
//     answers, explanations, reference solutions, hints, notes and feedback are never read at all (KEY_SIDE_KEYS, and every key the
//     student sanitizer's secret-key policy names, secret-key-policy.js): a refusal can say nothing about them;
//   • what the student never sees and what decides no wording is not read either (NEVER_SHOWN_KEYS: hidden tests, comparators,
//     grading modes and policies, patterns, ids, weights);
//   • the bound holds on the text as read and after normalization (RF2, L1: NFKC can expand a character up to 18 times);
//   • text deeper than MAX_DEPTH fails closed (TEXT_DEPTH) instead of being left out.
//
// The result is a frozen { open, code, reason } — and, for a refusal, `basis`: fixed codes only (whether an undated or a practice
// assignment matched; whether ONLY such assignments did), for the pilot's counters (owner decision 2026-12-27: undated and practice
// assignments stay compared during the pilot, decided afterwards on data). Never an assignment id, title, text or count of matches.
const { loadPublishedAssignmentsForClasses } = require("../class-assignment-index");
const { normalizeAssignmentStatus } = require("../assignment-lifecycle");
const { getAssignmentAvailability, toMs } = require("../assignment-availability");
const { normalizeLatePolicy } = require("../late-policy");
const { studentClasses, openClasses, CLOCK_MARGIN_MS, MIN_TRUSTED_NOW_MS, MAX_TRUSTED_NOW_MS } = require("./exam-lock");
const { prepareQuestion, prepareUnit, unitMatches, normalizedLengthWithin } = require("./similarity-text");
const { isSecretConfigKey } = require("../secret-key-policy");

const SIMILAR_CODE = "ASSISTANT_SIMILAR_TO_ASSIGNMENT";
const UNKNOWN_CODE = "ASSISTANT_UNAVAILABLE";
const UNKNOWN_REASONS = Object.freeze([
  "CLOCK_UNTRUSTED", "IDENTITY_UNKNOWN", "MEMBERSHIP_UNKNOWN", "STORAGE_TIMEOUT", "STORAGE_ERROR", "PARTIAL_READ", "CLASS_UNREADABLE",
  "DOCUMENT_CORRUPT", "WINDOW_INVALID", "TEXT_LIMIT", "TEXT_DEPTH"
]);
/** The codes a refusal's `basis` may hold (none, for a match of a dated assignment that is not practice). */
const SIMILAR_BASIS = Object.freeze(["SIMILAR_UNDATED", "SIMILAR_PRACTICE", "SIMILAR_ONLY_UNDATED_OR_PRACTICE"]);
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
 * The most assignment text one decision compares (characters, all open assignments together, only what is read): above it, as read OR
 * after normalization, fail closed (TEXT_LIMIT, counted and logged). The code limits a bank question to 5 000 characters of text and 12
 * options of 500, and a manual instruction to 5 000, but sets no limit on a whole exam snapshot, so no bound across every open
 * assignment can be derived from them: this one holds about 90 bank questions at their largest, far above any assignment in the
 * repository's data, at a CPU cost measured in the record (§13.2, §14). (A coding question's starter code is stored by language and is
 * not read, see the record.)
 */
const MAX_TEXT_CHARS = 1000000;
/**
 * How deep the text of one question node is walked (parts inside parts …). RF1 (L1): deeper text FAILS CLOSED (TEXT_DEPTH), never left
 * out. The deepest question structure in the repository's data is 6 levels; a composite question's group → part → rich table cell is 9.
 */
const MAX_DEPTH = 16;
/**
 * Keys whose values the student never sees and that decide no wording: not read, not counted (hidden tests and their input and expected
 * output, the comparator, the grading mode and policies, grading patterns, ids, weights).
 */
const NEVER_SHOWN_KEYS = new Set(["hiddenTests", "comparator", "gradingMode", "compileErrorPolicy", "scoringPolicy", "pattern", "patterns", "regex", "regexes", "acceptedPatterns", "gradingPattern", "id", "ids", "testId", "questionId", "weight", "weights"]);
/**
 * RF2 — the key side, NEVER read (owner decision 2026-12-28): the answer object and every answer key, solution, explanation, hint, note
 * and feedback, by name — besides every key the student sanitizer's secret-key policy names (isSecretConfigKey: the answer, correct,
 * solution, hint, teacher, scoring, grading, rationale, explanation, expected and rubric families, case and separators ignored).
 */
const KEY_SIDE_KEYS = new Set(["answer", "answers", "explanation", "rationale", "solution", "solutions", "modelAnswer", "referenceSolutions", "referenceSolution", "expectedAnswer", "expectedOutput", "correctText", "answerKey", "hint", "hints", "teacherNote", "feedback", "workedSolution", "accepted", "targetState", "solutionReplay", "codingGrading", "gradingKey", "answerHash", "rubric", "rubricAwards", "aiInstruction", "history", "redoStack"]);
const notRead = key => NEVER_SHOWN_KEYS.has(key) || KEY_SIDE_KEYS.has(key) || isSecretConfigKey(key);

/** The keys whose strings are the task as the student sees it (the question, its options and parts, its code). */
const STEM_KEYS = new Set(["text", "prompt", "stem", "question", "instructions", "content", "code", "label", "title", "template", "starterCode", "caption", "options", "choices", "items"]);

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
 * The text of one question as the student sees it: the strings under STEM_KEYS. A key that notRead names is not walked at all, so no
 * answer key or solution is ever read. A string, list or object deeper than MAX_DEPTH → TEXT_DEPTH (fail closed).
 */
function stemOfQuestion(question) {
  const stem = [];
  const walk = (value, key, depth) => {
    if (depth > MAX_DEPTH && (typeof value === "string" || Array.isArray(value) || isDoc(value))) fail("TEXT_DEPTH");
    if (typeof value === "string") { if (STEM_KEYS.has(key)) stem.push(value); return; }
    if (Array.isArray(value)) { for (const v of value) walk(v, key, depth + 1); return; }
    if (isDoc(value)) for (const [k, v] of Object.entries(value)) if (!notRead(k)) walk(v, k, depth + 1);
  };
  walk(question, "", 0);
  return stem.join("\n");
}

/** The compared texts of one assignment: its instructions, then each question's text (empty texts left out). */
function unitTextsOfAssignment(assignment) {
  const units = [];
  if (typeof assignment.instructions === "string" && assignment.instructions.trim()) units.push(assignment.instructions);
  for (const q of questionsOf(assignment.examSnapshot)) {
    const stem = stemOfQuestion(q);
    if (stem.trim()) units.push(stem);
  }
  return units;
}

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
    let chars = 0, normalized = 0;
    for (const a of openAssignments) {
      const units = [];
      for (const text of unitTextsOfAssignment(a)) {
        chars += text.length;
        if (chars > MAX_TEXT_CHARS) return unknown("TEXT_LIMIT");
        normalized += normalizedLengthWithin(text, MAX_TEXT_CHARS - normalized);   // RF2 (L1): bounded work, however NFKC expands it
        if (normalized > MAX_TEXT_CHARS) return unknown("TEXT_LIMIT");
        units.push(prepareUnit(text));
      }
      prepared.push({ undated: absent(a.dueAt), practice: a.assignmentType === "practice", units });
    }
    // every assignment is decided (no early exit), so the basis can say whether ONLY undated or practice assignments matched
    const q = prepareQuestion(question);
    let matched = false, undated = false, practice = false, onlySoft = true;
    for (const p of prepared) {
      if (!p.units.some(u => unitMatches(q, u))) continue;
      matched = true;
      if (p.undated) undated = true;
      if (p.practice) practice = true;
      if (!p.undated && !p.practice) onlySoft = false;
    }
    if (!matched) return RESULTS.NO_MATCH;
    return similar([...(undated ? ["SIMILAR_UNDATED"] : []), ...(practice ? ["SIMILAR_PRACTICE"] : []), ...(onlySoft ? ["SIMILAR_ONLY_UNDATED_OR_PRACTICE"] : [])]);
  } catch (e) {
    return unknown(e instanceof Unknown ? e.reason : "STORAGE_ERROR");
  }
}

module.exports = {
  SIMILAR_CODE, UNKNOWN_CODE, UNKNOWN_REASONS, SIMILAR_BASIS, RESULTS, DEFAULT_TIMEOUT_MS, MAX_TEXT_CHARS, MAX_DEPTH, STEM_KEYS,
  NEVER_SHOWN_KEYS, KEY_SIDE_KEYS, notRead, decideAssignmentSimilarity, unitTextsOfAssignment, stemOfQuestion, questionsOf, openForStudent
};

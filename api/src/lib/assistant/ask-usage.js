"use strict";
// H7-3b (docs/enterprise-assistant-route-h73.md §13; owner decision H7-ق3) — the student assistant keeps COUNTS ONLY: no question, no
// answer, no passage text, no student and no class. One document per UTC month:
//
//   platform/assistant/usage/<YYYY-MM>.json
//   { schemaVersion: 1, month, outcomes: { <OUTCOME>: n }, sources: { "<course>/<module>/<lesson>/<page>/<block>": n }, sourcesOther: n }
//
// `outcomes` counts each request's result by a fixed code (OUTCOMES: an answer, «لم أجد هذا في كتابك», or the refusal code); `sources`
// counts the book places an answer cited (ids of the book only, never a title or a text), bounded at MAX_SOURCE_KEYS distinct places —
// a cited place past the bound is counted in `sourcesOther`. Written with the platform's compare-and-set helper (mutateJsonWithRetry),
// so parallel requests never under-count. The route calls it best-effort: a failure here never changes the student's answer.
const storage = require("../platform-storage");

const USAGE_PREFIX = "platform/assistant/usage/";
const OUTCOMES = Object.freeze([
  "ANSWERED", "ASSISTANT_NO_SOURCE", "ASSISTANT_EXAM_LOCK", "ASSISTANT_DISABLED", "ASSISTANT_CONSENT_MISSING", "ASSISTANT_BOOK_UNAVAILABLE",
  "ASSISTANT_LIMIT", "ASSISTANT_MONTHLY_CAP", "ASSISTANT_UNAVAILABLE", "ASSISTANT_PROVIDER_ERROR",
  // H7-3b-2: a question refused by the similarity check, and a similarity state that could not be read (503); never which assignment
  "ASSISTANT_SIMILAR_TO_ASSIGNMENT", "ASSISTANT_SIMILARITY_UNKNOWN",
  // H7-3b-2b: an answer withheld by an output check (it echoed the fixed instructions); the student got «لم أجد هذا في كتابك»
  "ASSISTANT_ANSWER_WITHHELD"
]);
/**
 * H7-3b-2 RF1 — the REASON codes counted beside an outcome (owner decision 2026-12-27: the similarity check's refusal and 503 reasons
 * are counted as codes, so the pilot shows how often undated or practice assignments, the text bound or a corrupt document close the
 * assistant). Fixed codes only: the similarity bases and SIMILARITY_ + each unknown reason of assignment-similarity.js (a test keeps the
 * two lists equal). Never an assignment id or a text.
 */
const REASONS = Object.freeze([
  "SIMILAR_STEM", "SIMILAR_SOLUTION", "SIMILAR_UNDATED", "SIMILAR_PRACTICE", "SIMILAR_ONLY_UNDATED_OR_PRACTICE",
  "SIMILARITY_CLOCK_UNTRUSTED", "SIMILARITY_IDENTITY_UNKNOWN", "SIMILARITY_MEMBERSHIP_UNKNOWN", "SIMILARITY_STORAGE_TIMEOUT", "SIMILARITY_STORAGE_ERROR",
  "SIMILARITY_PARTIAL_READ", "SIMILARITY_CLASS_UNREADABLE", "SIMILARITY_DOCUMENT_CORRUPT", "SIMILARITY_WINDOW_INVALID", "SIMILARITY_TEXT_LIMIT", "SIMILARITY_TEXT_DEPTH"
]);
const MAX_SOURCE_KEYS = 2000;
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);
const usageDocName = month => USAGE_PREFIX + month + ".json";
const isCount = v => Number.isSafeInteger(v) && v >= 0;

/** The book place of a cited passage as a counter key, or null when any part is not a safe id. */
function sourceKey(place) {
  if (!isDoc(place)) return null;
  const parts = [place.courseId, place.moduleId, place.lessonId, place.pageId, place.blockId];
  return parts.every(p => typeof p === "string" && SAFE_ID.test(p)) ? parts.join("/") : null;
}

/** The stored counters, kept only where each value is a count (anything else starts again from zero: counters, not records). */
function countersOf(current, month) {
  const out = { schemaVersion: 1, month, outcomes: {}, reasons: {}, sources: {}, sourcesOther: 0 };
  if (!isDoc(current) || current.month !== month) return out;
  if (isDoc(current.outcomes)) for (const k of OUTCOMES) if (isCount(current.outcomes[k])) out.outcomes[k] = current.outcomes[k];
  if (isDoc(current.reasons)) for (const k of REASONS) if (isCount(current.reasons[k])) out.reasons[k] = current.reasons[k];
  if (isDoc(current.sources)) for (const [k, v] of Object.entries(current.sources)) if (isCount(v) && Object.keys(out.sources).length < MAX_SOURCE_KEYS) out.sources[k] = v;
  if (isCount(current.sourcesOther)) out.sourcesOther = current.sourcesOther;
  return out;
}

/**
 * Counts one request: its outcome (one of OUTCOMES), its reason codes (each one of REASONS, RF1) and, for an answer, the places it
 * cited. Rejects on a storage failure or an unknown code.
 * input { month: "YYYY-MM", outcome, reasons?: [code], sources?: [{ courseId, moduleId, lessonId, pageId, blockId }] }
 */
async function recordAskOutcome(container, { month, outcome, reasons = [], sources = [] }, deps = {}) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month)) || !OUTCOMES.includes(outcome)) throw new Error("assistant usage: invalid record");
  if (!Array.isArray(reasons) || !reasons.every(r => REASONS.includes(r))) throw new Error("assistant usage: invalid record");
  const reasonKeys = [...new Set(reasons)];
  const keys = [...new Set((Array.isArray(sources) ? sources : []).map(sourceKey).filter(Boolean))];
  const mut = deps.mutateJsonWithRetry || storage.mutateJsonWithRetry;
  await mut(container, usageDocName(month), current => {
    const c = countersOf(current, month);
    c.outcomes[outcome] = (c.outcomes[outcome] || 0) + 1;
    for (const r of reasonKeys) c.reasons[r] = (c.reasons[r] || 0) + 1;
    for (const k of keys) {
      if (Object.prototype.hasOwnProperty.call(c.sources, k) || Object.keys(c.sources).length < MAX_SOURCE_KEYS) c.sources[k] = (c.sources[k] || 0) + 1;
      else c.sourcesOther += 1;
    }
    return c;
  });
}

module.exports = { USAGE_PREFIX, OUTCOMES, REASONS, MAX_SOURCE_KEYS, usageDocName, sourceKey, recordAskOutcome };

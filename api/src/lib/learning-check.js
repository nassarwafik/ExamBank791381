// Phase L.6b — the CHECK INDEX: the answer material of every in-page exercise of the learning book, which never reaches the
// browser (the served module bodies carry `serverCheck: true` instead). Generated data, read-only:
// api/src/data/learning-check/<courseId>.json, written by scripts/build-learning-content.mjs from the authored content and pinned
// by src/learning/content/contentData.sync.test.ts:
//
//   { schemaVersion: 1, courseId, pages: { "<pageId>": { moduleId, activities: { "<blockId>": {
//       key,                                           // the same key shape as the study index (evaluateStudyResponse)
//       study,                                         // true when the block is a study activity (it is then in the study index)
//       feedback: { correct?, incorrect?, hints?, explanation? },
//       reveal?,                                       // true: REVEAL mode (791381s Phase 2) — see checkResponse
//       afterQuestions?,                               // true: judged for a student only after the page's questions (BGB3 RF3)
//       afterPages? } } } } }                          // with afterQuestions: the earlier pages of the lesson it waits for too (RF4)
// A network lab's key is { kind: "network-lab", topology, checks } (791381s Phase 8B): judged by learning-lab.js.
// A «صمّم الآلة» key is { kind: "automaton-design", rules, reference } (AUTO-A3): judged by learning-automaton-design.js.
// AUTO-A10 — a push-down / Turing machine «صمّم الآلة» key is { kind: "machine-design", rules, reference }: judged on every word up to a
// length by learning-machine-design.js (agreement up to that length, or the shortest word on which the machines certainly disagree).
// «ابنِ الشبكة» — a build-the-network key is { kind: "network-build", rules, reference, checks }: judged by learning-network-build.js on the
// network the learner built (per-check booleans, like a network lab; a broken key is unavailable).
//
// The API judges every answer here and returns the verdict with ONLY the feedback that answer earns: a right answer gets the right
// message and the explanation, a wrong one gets the wrong message and the hint ladder. Study points stay with the study index.
// BGB-A1 — a «صمّم الآلة» exercise in REVEAL mode answers every JUDGED machine with the reference machine (`reveal`) and the explanation.
// A REVEAL block answers every well-formed response with the right answer (`reveal`) and the explanation, right or wrong — the
// owner's «الخطأ بالأحمر والصحيح بالأخضر مع شرح بسيط». Nothing is revealed for a malformed response or one of another kind, so the
// key never leaves without an answer of that question.
const { evaluateStudyResponse, structuredKeyMap } = require("./learning-study");
const { evaluateNetworkLab } = require("./learning-lab");
const { evaluateAutomatonDesign } = require("./learning-automaton-design");
const { evaluateMachineDesign } = require("./learning-machine-design");
const { evaluateNetworkBuild } = require("./learning-network-build");

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const cleanId = v => (typeof v === "string" ? v.trim() : "");
const INDEX_CACHE = new Map();

/** The check index of a course, or null when the course has none. Cached per process. */
function loadCheckIndex(courseId) {
  const id = cleanId(courseId);
  if (!ID.test(id)) return null;
  if (INDEX_CACHE.has(id)) return INDEX_CACHE.get(id);
  let index = null;
  try { index = require("../data/learning-check/" + id + ".json"); } catch { index = null; }
  if (!index || index.schemaVersion !== 1 || index.courseId !== id || !index.pages || typeof index.pages !== "object") index = null;
  INDEX_CACHE.set(id, index);
  return index;
}

/** One checkable block of one page → { moduleId, key, study, feedback }, or null (unknown page / block, or not checkable). */
/** BGB3 RF4 — the earlier pages an `afterQuestions` exercise waits for: page ids only (a malformed list waits for none of them). */
function afterPagesOf(entry) {
  return Array.isArray(entry.afterPages) ? entry.afterPages.filter(p => typeof p === "string" && p.trim() !== "") : [];
}

function findCheckActivity(index, pageId, activityId) {
  const p = cleanId(pageId), a = cleanId(activityId);
  const page = index && ID.test(p) ? index.pages[p] : null;
  if (!page || typeof page !== "object" || !page.activities || typeof page.activities !== "object" || !ID.test(a)) return null;
  const entry = Object.prototype.hasOwnProperty.call(page.activities, a) ? page.activities[a] : null;
  if (!entry || typeof entry !== "object" || !entry.key || typeof entry.key.kind !== "string") return null;
  const fb = entry.feedback && typeof entry.feedback === "object" ? entry.feedback : {};
  const shown = typeof entry.shown === "string" && entry.shown.trim() ? entry.shown : undefined;   // BGB1 — a reveal shortInput's answer as written
  // BGB3 RF3 — `afterQuestions`: a student's check is judged only once the page's study questions are settled (learning-study.js)
  return { moduleId: cleanId(page.moduleId), key: entry.key, study: entry.study === true, feedback: fb, reveal: entry.reveal === true, ...(shown ? { shown } : {}), ...(entry.afterQuestions === true ? { afterQuestions: true, afterPages: afterPagesOf(entry) } : {}) };
}

const text = v => (typeof v === "string" && v.trim() ? v : undefined);
const isPlainObject = v => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * The server's verdict on one answer → { correct, feedback, cells? }. `feedback` carries only what this answer earns (right:
 * message + explanation; wrong: message + hints); `cells` (a practice-table) says, for every answered cell the key knows, whether
 * that choice is right. A malformed or mismatched response is simply wrong. Pure.
 */
function checkResponse(activity, response) {
  // 791381s Phase 8B — a NETWORK LAB is judged by the simulator (learning-lab.js): per-check booleans, never a reveal. A judge
  // that cannot run (broken topology / key) answers `unavailable` — the API turns it into a retryable error and writes nothing.
  let lab = null;
  if (activity.key && activity.key.kind === "network-lab") {
    lab = evaluateNetworkLab(activity.key, response);
    if (lab.status !== "judged") return { unavailable: true };
  }
  // «ابنِ الشبكة» — judged like a lab (per-check booleans), on the network the learner built; `issue` says why a network could not count.
  if (activity.key && activity.key.kind === "network-build") {
    lab = evaluateNetworkBuild(activity.key, response);
    if (lab.status !== "judged") return { unavailable: true };
  }
  // AUTO-A3 — a «صمّم الآلة» exercise is judged by language equivalence with the reference machine: a broken key is `unavailable`
  // (retryable, nothing written); a wrong machine carries the broken public rule (`issue`) or the shortest separating word.
  let design = null;
  if (activity.key && activity.key.kind === "automaton-design") {
    design = evaluateAutomatonDesign(activity.key, response);
    if (design.status !== "judged") return { unavailable: true };
  }
  if (activity.key && activity.key.kind === "machine-design") {
    design = evaluateMachineDesign(activity.key, response);
    if (design.status !== "judged") return { unavailable: true };
  }
  const correct = lab ? lab.correct === true : design ? design.correct === true : evaluateStudyResponse(activity.key, response);
  const fb = activity.feedback || {};
  const feedback = {};
  const message = text(correct ? fb.correct : fb.incorrect);
  if (message) feedback.message = message;
  // BGB-A1 — a «صمّم الآلة» machine that could not even be read (`malformed`) is no answer of the exercise: nothing is revealed for it.
  const unread = design && !design.correct && design.issue && design.issue.code === "malformed";
  const reveal = activity.reveal === true && !unread ? revealOf(activity.key, response, activity.shown) : null;
  if ((correct || reveal) && text(fb.explanation)) feedback.explanation = fb.explanation;
  if (!correct && !reveal && Array.isArray(fb.hints)) { const hints = fb.hints.filter(h => text(h)); if (hints.length) feedback.hints = hints; }
  const out = { correct, feedback };
  if (reveal) out.reveal = reveal;
  if (activity.key.kind === "practice-table") {
    const expected = activity.key.cells && typeof activity.key.cells === "object" ? activity.key.cells : {};
    const choices = response && typeof response === "object" && response.choices && typeof response.choices === "object" && !Array.isArray(response.choices) ? response.choices : {};
    const cells = {};
    for (const [cell, value] of Object.entries(choices)) {
      if (Object.prototype.hasOwnProperty.call(expected, cell) && typeof value === "string" && value !== "") cells[cell] = value === expected[cell];
    }
    out.cells = cells;
  }
  const parts = lab ? lab.parts : design ? null : partsOf(activity.key, response);
  if (parts) out.parts = parts;
  if (lab && !correct && lab.issue) out.issue = lab.issue;   // «ابنِ الشبكة» — the network itself could not be judged as built
  if (design && !correct) {
    if (design.issue) out.issue = design.issue;
    if (design.counterexample) out.counterexample = design.counterexample;
    if (design.nohalt) out.nohalt = design.nohalt;   // AUTO-A10 — a Turing machine that did not halt where the reference did
  }
  if (design && correct && design.agreesUpTo) out.agreesUpTo = design.agreesUpTo;   // AUTO-A10 — «agrees up to length N», never «proved»
  return out;
}

/**
 * 791381s Phase 3 — the per-part verdict of a structured answer (for learning; the whole answer is still right only when every
 * part is): wordBank / matching / classify → { part: choice === expected } for each answered part the key knows; ordering →
 * { itemId: in its right position }. Null for other kinds or a response of another kind. Says right/wrong only, never the key.
 */
function partsOf(key, response) {
  if (!key || !response || typeof response !== "object" || response.kind !== key.kind) return null;
  if (key.kind === "ordering") {
    if (!Array.isArray(response.order) || !Array.isArray(key.order)) return null;
    const out = {};
    response.order.forEach((id, i) => { if (typeof id === "string" && key.order.includes(id)) out[id] = key.order[i] === id; });
    return out;
  }
  const expected = structuredKeyMap(key);
  const choices = response.choices && typeof response.choices === "object" && !Array.isArray(response.choices) ? response.choices : null;
  if (!expected || !choices) return null;
  const out = {};
  for (const [part, value] of Object.entries(choices)) {
    if (Object.prototype.hasOwnProperty.call(expected, part) && typeof value === "string" && value !== "") out[part] = value === expected[part];
  }
  return out;
}

/**
 * The right answer of a REVEAL block, returned only for a well-formed response OF THE SAME KIND (an answer to this question):
 * multipleChoice → { kind, optionIds }, trueFalse → { kind, answer }; the structured kinds (Phase 3) → wordBank { answers },
 * matching { pairs }, ordering { order }, classify { assign } — for a response of the same kind that answers every part. Anything
 * else → null. Pure. A shortInput (BGB1) reveals `shown` — the authored answer as written, kept beside the key in the check index
 * (the key itself is normalised, which is not the text to show) — for a non-empty answer; without `shown` it reveals nothing.
 */
function revealOf(key, response, shown) {
  if (!key || !response || typeof response !== "object" || response.kind !== key.kind) return null;
  switch (key.kind) {
    case "shortInput":
      return typeof response.text === "string" && response.text.trim() !== "" && typeof shown === "string" && shown.trim() !== "" ? { kind: "shortInput", answer: shown } : null;
    case "multipleChoice":
      return typeof response.optionId === "string" && response.optionId !== "" && Array.isArray(key.correct) ? { kind: "multipleChoice", optionIds: [...key.correct] } : null;
    case "trueFalse":
      return typeof response.value === "boolean" && typeof key.answer === "boolean" ? { kind: "trueFalse", answer: key.answer } : null;
    case "wordBank":
    case "matching":
    case "classify": {
      const expected = structuredKeyMap(key);
      const choices = response.choices && typeof response.choices === "object" && !Array.isArray(response.choices) ? response.choices : null;
      if (!expected || !choices || !Object.keys(expected).every(part => typeof choices[part] === "string" && choices[part] !== "")) return null;
      const field = key.kind === "wordBank" ? "answers" : key.kind === "matching" ? "pairs" : "assign";
      return { kind: key.kind, [field]: { ...expected } };
    }
    case "ordering":
      return Array.isArray(response.order) && Array.isArray(key.order) && response.order.length === key.order.length
        && key.order.every(id => response.order.includes(id)) ? { kind: "ordering", order: [...key.order] } : null;
    case "automaton-design":
    case "machine-design":
      return isPlainObject(response.machine) ? designReveal(key) : null;
    default:
      return null;
  }
}

/**
 * BGB-A1 (docs/enterprise-bagrut-exam-book-899271b.md) — the right answer of a REVEAL «صمّم الآلة» exercise: the reference machine, whole,
 * in the automaton-trace shape the book's reader draws (the kind and the input alphabet from the task's rules; ⏊ for a push-down
 * automaton; ∆, and ├ when the task has it, for a Turing machine). Only the judged machine's reply carries it — checkResponse reaches
 * here after the judge ran — and only for a response that sent a machine. A key whose reference is not a machine → null (nothing shown).
 */
function designReveal(key) {
  const rules = isPlainObject(key.rules) ? key.rules : null;
  const ref = isPlainObject(key.reference) ? key.reference : null;
  if (!rules || !ref || typeof rules.machine !== "string" || !Array.isArray(rules.alphabet) || !Array.isArray(ref.states) || !Array.isArray(ref.transitions)) return null;
  const extra = rules.machine === "PDA" ? { bottom: "⏊" } : rules.machine === "TM" ? { blank: "∆", ...(rules.leftEnd === true ? { leftEnd: "├" } : {}) } : {};
  const machine = { kind: rules.machine, states: [...ref.states], alphabet: [...rules.alphabet], start: ref.start, accept: Array.isArray(ref.accept) ? [...ref.accept] : [], transitions: JSON.parse(JSON.stringify(ref.transitions)), ...extra };
  return { kind: key.kind, machine };
}

module.exports = { loadCheckIndex, findCheckActivity, checkResponse, revealOf };

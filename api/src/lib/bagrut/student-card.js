const engine = require("../shared-finalization/bagrut/engine/index.js");

// BGR6 — «بجروتي+»: what a STUDENT may see of their own Bagrut record (docs/enterprise-bagrut-bgr-plan.md §7, §8, §20).
//
// ONE fixed projection, built here and nowhere else, FIELD BY FIELD: nothing stored is ever spread into the answer, so a field added
// to a record later cannot reach a student by itself. What it never carries (requirement R9):
//   · the homeroom teacher's manual estimate — nor anything computed from it (the «estimate disagrees» flag of the staff's view)
//   · the staff note
//   · who entered, imported or deleted a grade, when, or from where; a deleted attempt; the change log; the record's revision
//   · the identity number, or anything else of the student's account
//
// Every number is the ENGINE's answer for the cohort's active rule set — the same functions, on the same record, as the coordinator's
// card (lib/bagrut/records.js studentResults → engine.certificateStatus): a final, a standing and a required grade cannot differ
// between the two. Nothing in this file is arithmetic; it only chooses the fields and attaches the rule set's names.

const labelsOf = labels => {
  const he = String((labels && labels.he) || "");
  return labels && typeof labels.ar === "string" && labels.ar ? { he, ar: labels.ar } : { he };
};
const gradeOrNull = v => (typeof v === "number" && Number.isInteger(v) ? v : null);

/** The lowest grade still needed, as the engine found it: its kind and its one number. Never the questionnaires' internals. */
function requiredView(required) {
  if (required.kind === "required") return { kind: "required", grade: required.grade, remaining: required.unknowns.length };
  if (required.kind === "impossible") return { kind: "impossible", bestFinal: required.bestFinal, remaining: required.unknowns.length };
  if (required.kind === "guaranteed") return { kind: "guaranteed", remaining: required.unknowns.length };
  if (required.kind === "complete") return { kind: "complete", final: required.final, reached: required.reached };
  return { kind: required.kind === "invalid" ? "invalid" : "needsDecision" };
}

/** The attempts of a questionnaire that are on the card (not a deleted one), as recorded. */
const liveAttempts = (grades, key) => (Array.isArray(grades[key]) ? grades[key] : []).filter(a => a && typeof a === "object" && a.deleted !== true);

/** One questionnaire of the student: the engine's reading, and the student's own attempts — status, grades and session only. */
function questionnaireView(c, key, read, weightPermille, grades, sessionLabel) {
  const rule = c.questionnaire.get(key);
  const attempts = [];
  for (const a of liveAttempts(grades, key)) {
    attempts.push({
      status: String(a.status || ""), exam: gradeOrNull(a.exam), magen: gradeOrNull(a.magen),
      session: sessionLabel(a.sessionId), counted: read.state === "counted" && read.attemptId === a.attemptId
    });
  }
  return {
    kind: "questionnaire", key, labels: labelsOf(rule.labels), codes: rule.codes.map(String), weightPermille,
    state: read.state, gradeMilli: read.state === "counted" ? read.gradeMilli : null, flags: [...read.flags], missingReason: read.missingReason,
    pendingMagen: read.pendingMagen ? read.pendingMagen.magen : null, attempts
  };
}

/** A subject's components as the engine read them; a component that is another subject's final carries that subject's own components. */
function componentViews(c, result, grades, sessionLabel, seen) {
  return result.components.map(part => {
    if (part.ref.startsWith("q:")) {
      const key = part.ref.slice(2);
      seen.add(key);
      return questionnaireView(c, key, part, part.weightPermille, grades, sessionLabel);
    }
    const subjectId = part.ref.slice(2);
    const source = engine.subjectResult(c, subjectId, grades);
    return {
      kind: "subject", subjectId, labels: labelsOf(c.subject.get(subjectId).labels), weightPermille: part.weightPermille,
      state: part.state, final: source.state === "final" ? source.final : null, missingReason: part.missingReason,
      components: componentViews(c, source, grades, sessionLabel, seen)
    };
  });
}

/** Every questionnaire without a countable grade under a list of components, with the magen already recorded for it (or null). */
function missingQuestionnaires(components, out = new Map()) {
  for (const part of components) {
    if (part.kind === "subject") missingQuestionnaires(part.components, out);
    else if (part.state === "missing" && !out.has(part.key)) out.set(part.key, part.pendingMagen);
  }
  return out;
}

function reasonView(c, reason) {
  const out = { kind: String(reason.kind) };
  if (typeof reason.subjectId === "string" && c.subject.has(reason.subjectId)) out.subject = labelsOf(c.subject.get(reason.subjectId).labels);
  if (typeof reason.slotId === "string") {
    for (const track of c.rules.tracks) for (const slot of track.slots) if (slot.slotId === reason.slotId && !out.slot) out.slot = labelsOf(slot.labels);
  }
  if (typeof reason.itemId === "string") {
    const item = c.rules.eligibility.schoolItems.find(i => i.itemId === reason.itemId);
    if (item) out.item = labelsOf(item.labels);
  }
  for (const k of ["earned", "reachable", "min"]) if (Number.isInteger(reason[k])) out[k] = reason[k];
  return out;
}

/**
 * BGR50 — the student's exam grades by the day they were taken, oldest first (docs/enterprise-bagrut-bgr-plan.md §63). A grade's day is that of
 * ITS OWN questionnaire in the session it was recorded in — never another paper's day, nor that of another session of the same name. A grade
 * whose day the school did not record, or recorded twice, has no date here and comes last: its place in time is never guessed.
 */
function timelineView(sessions, subjects, others, grades) {
  const papers = new Map();
  const walk = part => { if (part.kind === "subject") part.components.forEach(walk); else if (!papers.has(part.key)) papers.set(part.key, part); };
  for (const s of subjects) s.components.forEach(walk);
  others.forEach(walk);
  const dayOf = (sessionId, key) => {
    const session = sessionId ? sessions.find(s => s.sessionId === sessionId) : null;
    const days = new Set((session && Array.isArray(session.exams) ? session.exams : []).filter(e => e.questionnaire === key && typeof e.date === "string" && e.date).map(e => e.date));
    return days.size === 1 ? days.values().next().value : null;
  };
  const groups = new Map();
  for (const paper of papers.values()) {
    const recorded = liveAttempts(grades, paper.key);   // the card's attempts, one for one: only these know their session
    paper.attempts.forEach((a, i) => {
      if (a.exam === null) return;
      const sessionId = typeof recorded[i].sessionId === "string" ? recorded[i].sessionId : "", date = dayOf(sessionId, paper.key), id = JSON.stringify([a.session && sessionId, date]);
      if (!groups.has(id)) groups.set(id, { session: a.session, date, grades: [] });
      groups.get(id).grades.push({ key: paper.key, labels: paper.labels, codes: paper.codes, status: a.status, exam: a.exam, magen: a.magen, counted: a.counted });
    });
  }
  return [...groups.values()].sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : 0));
}

/**
 * The student's card. `compiled` — the cohort's active rules; `settings` — its exam sessions; `record` — the student's own record;
 * `today` — the school's calendar day (YYYY-MM-DD, Asia/Jerusalem — lib/bagrut/clock.js, BGR23): an exam dated today or later is still ahead.
 */
function studentCardView({ compiled: c, settings, record, today }) {
  const grades = record.grades, plan = record.plan;
  const sessions = Array.isArray(settings.sessions) ? settings.sessions : [];
  const labelBySession = new Map(sessions.map(s => [s.sessionId, String(s.label || "")]));
  const sessionLabel = id => (typeof id === "string" && labelBySession.has(id) ? labelBySession.get(id) : "");

  const certificate = engine.certificateStatus(c, plan, grades);
  const order = new Map(c.rules.subjects.map((s, i) => [s.subjectId, i]));
  const seen = new Set();
  const subjects = [...certificate.subjects].sort((a, b) => order.get(a.subjectId) - order.get(b.subjectId)).map(s => {
    const rule = c.subject.get(s.subjectId);
    return {
      subjectId: s.subjectId, labels: labelsOf(rule.labels), units: rule.units ?? null, standing: s.standing, state: s.result.state,
      final: s.result.final, passed: s.result.passed, coveredWeightPermille: s.result.coveredWeightPermille,
      required: requiredView(s.required), components: componentViews(c, s.result, grades, sessionLabel, seen)
    };
  });

  // A grade recorded for a questionnaire that none of the planned subjects counts is still the student's grade: it is listed, unweighed.
  const others = c.rules.questionnaires.filter(q => !seen.has(q.key) && Array.isArray(grades[q.key]) && grades[q.key].some(a => a && a.deleted !== true))
    .map(q => questionnaireView(c, q.key, engine.readQuestionnaire(c, q.key, grades), null, grades, sessionLabel));

  // The exams still ahead: a dated exam of a questionnaire the student has no countable grade in, with what each subject asks of it.
  const waiting = new Map();
  for (const s of subjects) for (const [key, magen] of missingQuestionnaires(s.components)) {
    if (!waiting.has(key)) waiting.set(key, { magen, subjects: [] });
    waiting.get(key).subjects.push({ subjectId: s.subjectId, labels: s.labels, required: s.required });
  }
  const exams = [];
  for (const session of sessions) for (const exam of Array.isArray(session.exams) ? session.exams : []) {
    const open = waiting.get(exam.questionnaire);
    if (!open || typeof exam.date !== "string" || exam.date < today) continue;
    const rule = c.questionnaire.get(exam.questionnaire);
    exams.push({ date: exam.date, session: String(session.label || ""), questionnaire: exam.questionnaire, labels: labelsOf(rule.labels), codes: rule.codes.map(String), magen: open.magen, subjects: open.subjects });
  }
  exams.sort((a, b) => a.date.localeCompare(b.date) || a.questionnaire.localeCompare(b.questionnaire));

  const track = typeof plan.trackId === "string" && c.track.has(plan.trackId) ? { trackId: plan.trackId, labels: labelsOf(c.track.get(plan.trackId).labels) } : null;
  return {
    passMark: c.rules.passMark, track,
    certificate: {
      status: certificate.status, reasons: certificate.reasons.map(r => reasonView(c, r)),
      units: { earned: certificate.units.earned, reachable: certificate.units.reachable, min: certificate.units.min },
      fiveUnitSubjects: { earned: certificate.fiveUnitSubjects.earned, reachable: certificate.fiveUnitSubjects.reachable, min: certificate.fiveUnitSubjects.min }
    },
    subjects, others,
    schoolItems: c.rules.eligibility.schoolItems.map(item => ({ itemId: item.itemId, labels: labelsOf(item.labels), done: plan.schoolItemsDone.includes(item.itemId) })),
    exams, timeline: timelineView(sessions, subjects, others, grades)
  };
}

module.exports = { studentCardView };

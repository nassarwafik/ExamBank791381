const engine = require("../shared-finalization/bagrut/engine/index.js");
const { studentCardView } = require("./student-card");
const { MIN_GROUP, small } = require("./small-counts");

// BGR7 — «بجروتي+»: the REPORT of a scope — a layer, or one homeroom class (docs/enterprise-bagrut-bgr-plan.md §8, §21).
//
// One answer holds what the staff's reports, the print and the export are drawn from, so the three can never disagree:
//   · every student of the scope with the certificate status, its reasons, the units, and each planned subject's standing, final and
//     required grade; the grade that counts in each questionnaire (for the grades sheet);
//   · the counts by status — for the scope and per class — and per subject by standing;
//   · the exams still ahead, each with the students who have no countable grade in its questionnaire and what their subject asks.
//
// Every number is the ENGINE's: a student's part of the report is built from the very projection the student's own card is built
// from (lib/bagrut/student-card.js → engine.certificateStatus), so a report, a printed card and the student's screen cannot differ.
// Nothing here is arithmetic on grades: the only numbers made in this file are COUNTS of students.
//
// What a report carries beyond the student's own card: the manual estimate and whether it disagrees with the computed status (the
// staff's own fields). What it never carries: the staff note, who entered a grade, a deleted attempt — and the identity number, unless
// the route was asked for it and allowed it (the layer coordinator's export; the route decides, records it, and passes it in).

const STATUSES = ["eligible", "missing", "at_risk", "impossible", "needs_decision"];
const STANDINGS = ["passed", "failed", "open", "unreachable", "needsDecision", "invalid"];
const zeros = keys => Object.fromEntries(keys.map(k => [k, 0]));
const count = (bag, key) => { bag[Object.prototype.hasOwnProperty.call(bag, key) ? key : "other"] += 1; };

const labelsOf = labels => (labels && typeof labels.ar === "string" && labels.ar ? { he: String(labels.he || ""), ar: labels.ar } : { he: String((labels && labels.he) || "") });

/** The grade that counts in each questionnaire of a card (planned subjects first, then the other recorded ones). */
function countedGrades(card) {
  const out = {};
  const walk = parts => {
    for (const part of parts) {
      if (part.kind === "subject") walk(part.components);
      else if (!Object.prototype.hasOwnProperty.call(out, part.key)) out[part.key] = { state: part.state, gradeMilli: part.gradeMilli, missingReason: part.missingReason };
    }
  };
  for (const subject of card.subjects) walk(subject.components);
  walk(card.others);
  return out;
}

/**
 * `compiled` — the cohort's active rules; `settings` — its exam sessions; `homerooms` — the scope's roster with each student's
 * `record` (lib/bagrut/records.js readRosterRecords); `today` — the school's calendar day (YYYY-MM-DD, Asia/Jerusalem — lib/bagrut/clock.js, BGR23).
 * `options.cards` adds each student's own card (what the student sees: the printed card is that and nothing more);
 * `options.identity` puts each student's identity number on the row — the roster then carries it (readScopeRoster with `identity`);
 * the ROUTE decides whether that is allowed, and records it, before it asks for it.
 * `options.holds` (BGR53, the principal's reading) counts how many students each reason holds back (src/bagrut/engine/holds.ts).
 */
function scopeReport({ compiled: c, settings, homerooms, today }, options = {}) {
  const totals = { students: 0, byStatus: { ...zeros(STATUSES), other: 0 } };
  const classes = [], students = [];
  const bySubject = new Map(), usedQuestionnaires = new Set(), examIndex = new Map(), holds = new Map();

  for (const room of homerooms) {
    const klass = { classId: room.classId, name: room.name, students: 0, byStatus: { ...zeros(STATUSES), other: 0 } };
    for (const s of room.students) {
      const record = s.record;
      const card = studentCardView({ compiled: c, settings, record, today });
      const status = card.certificate.status;
      const grades = countedGrades(card);
      for (const key of Object.keys(grades)) usedQuestionnaires.add(key);
      for (const subject of card.subjects) {
        if (!bySubject.has(subject.subjectId)) bySubject.set(subject.subjectId, { taking: 0, byStanding: { ...zeros(STANDINGS), other: 0 } });
        const entry = bySubject.get(subject.subjectId);
        entry.taking += 1;
        count(entry.byStanding, subject.standing);
      }
      for (const exam of card.exams) {
        const id = exam.date + "|" + exam.questionnaire;
        if (!examIndex.has(id)) examIndex.set(id, { date: exam.date, session: exam.session, questionnaire: exam.questionnaire, labels: exam.labels, codes: exam.codes, students: [] });
        examIndex.get(id).students.push({ studentId: s.userId, magen: exam.magen, subjects: exam.subjects.map(x => ({ subjectId: x.subjectId, required: x.required })) });
      }
      const row = {
        studentId: s.userId, displayName: s.displayName, classId: room.classId, track: card.track,
        status, reasons: card.certificate.reasons, units: card.certificate.units, fiveUnitSubjects: card.certificate.fiveUnitSubjects,
        estimate: record.estimate ?? null, estimateDisagrees: engine.estimateDisagrees(record.estimate ?? null, status),
        subjects: card.subjects.map(x => ({ subjectId: x.subjectId, standing: x.standing, final: x.final, required: x.required })),
        grades, schoolItemsOpen: card.schoolItems.filter(i => !i.done).map(i => i.itemId)
      };
      if (options.holds) {
        const certificate = engine.certificateStatus(c, record.plan, record.grades);
        const standings = new Map(certificate.subjects.map(x => [x.subjectId, x.standing]));
        for (const h of engine.holdReasons(c, { plan: record.plan, reasons: certificate.reasons, standings })) {
          const key = engine.holdKey(h);
          if (!holds.has(key)) holds.set(key, { kind: h.kind, labels: h.labels ? labelsOf(h.labels) : null, waiting: h.waiting, students: new Set() });
          holds.get(key).students.add(s.userId);   // a student in two classes is held back once
        }
      }
      if (options.identity === true) row.identityNumber = String(s.identityNumber || "");
      if (options.cards) row.card = card;
      students.push(row);
      klass.students += 1; totals.students += 1;
      count(klass.byStatus, status); count(totals.byStatus, status);
    }
    classes.push(klass);
  }

  const exams = [...examIndex.values()].sort((a, b) => a.date.localeCompare(b.date) || a.questionnaire.localeCompare(b.questionnaire));
  return {
    passMark: c.rules.passMark, today, totals, classes, students,
    subjects: c.rules.subjects.filter(s => bySubject.has(s.subjectId)).map(s => ({ subjectId: s.subjectId, labels: labelsOf(s.labels), units: s.units ?? null, ...bySubject.get(s.subjectId) })),
    questionnaires: c.rules.questionnaires.filter(q => usedQuestionnaires.has(q.key)).map(q => ({ key: q.key, labels: labelsOf(q.labels), codes: q.codes.map(String) })),
    schoolItems: c.rules.eligibility.schoolItems.map(i => ({ itemId: i.itemId, labels: labelsOf(i.labels) })),
    exams, ...(options.holds ? { slots: c.rules.tracks.flatMap(t => t.slots.map(x => ({ name: x.labels.ar || x.labels.he, anyOf: x.anyOf }))), holds: Array.from(holds.values()).sort((a, b) => b.students.size - a.students.size) } : {})
  };
}

/**
 * BGR35 — the PRINCIPAL's reading of a layer (design record §49): COUNTS ONLY, built here and nowhere else, as a whitelist of the
 * report — the totals by status, each class's count by status, each subject's count by standing. BGR53 (§67): how many students each
 * reason holds back, and each exam ahead with how many still lack a grade in it. Both are of distinct students. A requirement or an exam
 * may join a small subject to large ones whose counts are shown, and the difference would tell of the small one: so an exam counts only
 * its students of subjects taken by MIN_GROUP or more, and a requirement says how many take the small ones in it (`apart`, for the
 * suppression; it never leaves the server). `people`: the distinct students of the totals and of a subject (a student in two classes is
 * on two rows), for the suppression too. Never a student: no id, no name, no grade, no student's own reasons, no estimate, no card and no identity number.
 */
function summaryOf(report) {
  const byStatus = bag => Object.fromEntries(Object.entries(bag || {}).map(([k, v]) => [k, Number(v) || 0]));
  const takers = new Map(), slots = new Map();
  for (const s of report.students) for (const x of s.subjects) takers.set(x.subjectId, (takers.get(x.subjectId) || new Set()).add(s.studentId));
  const people = subjectId => (takers.get(subjectId) || new Set()).size;
  const few = subjectId => small(people(subjectId), MIN_GROUP);
  for (const t of (report.slots || [])) slots.set(t.name, (slots.get(t.name) || []).concat(t.anyOf));
  const apart = h => {
    if (h.kind !== "slotOpen" && h.kind !== "slotUnreachable") return 0;
    return new Set((slots.get(h.labels.ar || h.labels.he) || []).filter(few).flatMap(id => Array.from(takers.get(id)))).size;
  };
  return {
    passMark: report.passMark, today: report.today,
    totals: { students: Number(report.totals.students) || 0, byStatus: byStatus(report.totals.byStatus), people: new Set(report.students.map(s => s.studentId)).size },
    classes: report.classes.map(c => ({ classId: c.classId, name: c.name, students: Number(c.students) || 0, byStatus: byStatus(c.byStatus) })),
    subjects: report.subjects.map(x => ({ subjectId: x.subjectId, labels: x.labels, units: x.units, taking: Number(x.taking) || 0, byStanding: byStatus(x.byStanding), people: people(x.subjectId) })),
    holds: (report.holds || []).map(h => ({ kind: h.kind, labels: h.labels, waiting: h.waiting === true, students: h.students.size, apart: apart(h) })),
    exams: report.exams.map(e => ({
      date: e.date, session: e.session, questionnaire: e.questionnaire, labels: e.labels, codes: e.codes,
      students: new Set(e.students.filter(x => x.subjects.some(y => !few(y.subjectId))).map(x => x.studentId)).size
    }))
  };
}

/**
 * BGR8 — the production MEASURE of a report (docs/operations-bagrut-pilot.md §7, design record §22): one operational log line per report
 * served, so the owner can read in Application Insights how long a whole layer takes on the real storage, by its size. Counts and a
 * duration only: no cohort, class or student id, no name, no number, no grade (lib/observability.js redacts by key name besides).
 * Logging never changes the answer: a missing or failing logger is ignored.
 */
function logReportMeasure(obs, { via, exported = false, cards = false, classes, report }) {
  try {
    if (!obs || typeof obs.logInfo !== "function" || !report) return;
    obs.logInfo("bagrut.report.measured", {
      via: String(via || ""), export: exported === true, cards: cards === true,
      classes: Number(classes) || 0, students: Number(report.totals && report.totals.students) || 0, exams: Array.isArray(report.exams) ? report.exams.length : 0,
      durationMs: typeof obs.durationMs === "function" ? obs.durationMs() : null
    });
  } catch { /* a log line never changes a report */ }
}

module.exports = { scopeReport, summaryOf, logReportMeasure, STATUSES, STANDINGS };

// BGR24 — «بجروتي+»: what activating a rule set would do to the layer, BEFORE it is activated (docs/enterprise-bagrut-bgr-plan.md §38).
// Pure: the students' records (as readRosterRecords gives them), the active rules (or none) and the candidate rules in, counts out.
// Nothing is written and no grade changes: activating changes only which published set the results are computed with (§4.5).
//
//   students      how many students of the layer were read
//   transitions   [{ from, to, count }] — the certificate status under the active rules (null while the cohort has none) and under the
//                 candidate, for every pair that differs, most first
//   changed       [{ studentId, classId, from, to }] — the students behind them (at most MAX_CHANGED; `changedTotal` counts them all)
//   orphanGrades  [{ questionnaire, students }] — questionnaires with a live (not deleted) attempt that the candidate does not know: the
//                 attempt stays recorded, but nothing is computed from it under the candidate
//   unknownPlans  { subjects: [{ subjectId, students }], tracks: [{ trackId, students }] } — what students' plans name that the candidate lacks
//   exams         [{ sessionId, questionnaire, date }] — exam dates set for a questionnaire the candidate does not know
const { studentResults } = require("./records");

const MAX_CHANGED = 200;

const countBy = (map, key) => map.set(key, (map.get(key) || 0) + 1);
const sortedCounts = (map, name) => [...map].map(([key, students]) => ({ [name]: key, students })).sort((a, b) => b.students - a.students || String(a[name]).localeCompare(String(b[name])));
const liveAttempt = attempts => Array.isArray(attempts) && attempts.some(a => a && !a.deleted);

function activationImpact({ current, candidate, homerooms, settings }) {
  const pairs = new Map(), changed = [];
  const orphan = new Map(), subjects = new Map(), tracks = new Map();
  let students = 0;
  for (const room of homerooms) for (const s of room.students) {
    students++;
    const record = s.record;
    const from = current ? studentResults(current, record).certificate.status : null;
    const to = studentResults(candidate, record).certificate.status;
    if (from !== to) {
      countBy(pairs, from + ">" + to);
      if (changed.length < MAX_CHANGED) changed.push({ studentId: s.userId, classId: room.classId, from, to });
    }
    for (const [key, attempts] of Object.entries(record.grades || {})) if (liveAttempt(attempts) && !candidate.questionnaire.has(key)) countBy(orphan, key);
    for (const subjectId of new Set(record.plan.subjects)) if (!candidate.subject.has(subjectId)) countBy(subjects, String(subjectId));
    if (record.plan.trackId !== null && record.plan.trackId !== undefined && !candidate.track.has(record.plan.trackId)) countBy(tracks, String(record.plan.trackId));
  }
  const transitions = [...pairs].map(([pair, count]) => { const [from, to] = pair.split(">"); return { from: from === "null" ? null : from, to, count }; })
    .sort((a, b) => b.count - a.count || String(a.from).localeCompare(String(b.from)) || a.to.localeCompare(b.to));
  const exams = [];
  for (const session of Array.isArray(settings.sessions) ? settings.sessions : []) for (const exam of Array.isArray(session.exams) ? session.exams : []) {
    if (!candidate.questionnaire.has(exam.questionnaire)) exams.push({ sessionId: session.sessionId, questionnaire: exam.questionnaire, date: exam.date });
  }
  const changedTotal = transitions.reduce((n, t) => n + t.count, 0);
  return {
    students, transitions, changed, changedTotal,
    orphanGrades: sortedCounts(orphan, "questionnaire"),
    unknownPlans: { subjects: sortedCounts(subjects, "subjectId"), tracks: sortedCounts(tracks, "trackId") },
    exams
  };
}

module.exports = { activationImpact, MAX_CHANGED };

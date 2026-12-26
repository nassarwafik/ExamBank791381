// BGR36 — «بجروتي+»: what a SUBJECT TEACHER of a layer reads and writes (docs/enterprise-bagrut-bgr-plan.md §50). The scope authority
// (lib/bagrut/scope.js, `subjects`) decides WHO; this file decides WHAT, and the records route (functions/bagrut-records.js) uses nothing
// else for him:
//   · his questionnaires: those of his subjects in the cohort's ACTIVE rules, a subject's own and those of the subjects it is made of
//     (a subject the rules do not know gives none — never «all»);
//   · what he reads of a student's record: the revision and the grades of those questionnaires — never the plan, the estimate, the staff
//     note, the interventions, another subject's grade or the engine's results (a certificate status is the whole record's);
//   · what he writes: `grade.set` of those questionnaires only. Anything else in a student's ops refuses the whole student.
const { listedGrades } = require("./records");

/** The questionnaire keys of `subjectIds` in the compiled rules (cycle-safe). → Set. */
function subjectQuestionnaires(compiled, subjectIds) {
  const keys = new Set(), seen = new Set();
  const walk = subjectId => {
    if (seen.has(subjectId)) return;
    seen.add(subjectId);
    const subject = compiled && compiled.subject.get(subjectId);
    if (!subject) return;
    for (const part of subject.components) {
      if (typeof part.questionnaire === "string") { if (compiled.questionnaire.has(part.questionnaire)) keys.add(part.questionnaire); }
      else if (typeof part.fromSubject === "string") walk(part.fromSubject);
    }
  };
  for (const id of subjectIds || []) walk(id);
  return keys;
}

/** A student's record as the subject teacher reads it: the revision and his questionnaires' grades (deleted attempts left out). */
function subjectRecord(record, keys) {
  const grades = {};
  for (const key of keys) {
    const list = Array.isArray(record.grades && record.grades[key]) ? record.grades[key].filter(a => a && a.deleted !== true) : [];
    if (list.length) grades[key] = list;
  }
  return { rev: record.rev, grades: listedGrades(grades) };   // BGR60: whoever entered a grade, and when, is not his to read
}

/** Whether every op is a grade of one of his questionnaires. */
const subjectOpsAllowed = (ops, keys) => Array.isArray(ops) && ops.length > 0 && ops.every(op => op && op.kind === "grade.set" && keys.has(String(op.questionnaire || "")));

const labelsOf = labels => (labels && typeof labels.ar === "string" && labels.ar ? { he: String(labels.he || ""), ar: labels.ar } : { he: String((labels && labels.he) || "") });

/** The names his sheet shows: his subjects the rules know, and his questionnaires in the rules' order. */
function subjectCatalog(compiled, subjectIds, keys) {
  if (!compiled) return { subjects: [], questionnaires: [] };
  return {
    subjects: compiled.rules.subjects.filter(s => subjectIds.includes(s.subjectId)).map(s => ({ subjectId: s.subjectId, labels: labelsOf(s.labels), units: s.units ?? null })),
    questionnaires: compiled.rules.questionnaires.filter(q => keys.has(q.key)).map(q => ({ key: q.key, labels: labelsOf(q.labels), codes: q.codes.map(String) }))
  };
}

module.exports = { subjectQuestionnaires, subjectRecord, subjectOpsAllowed, subjectCatalog };

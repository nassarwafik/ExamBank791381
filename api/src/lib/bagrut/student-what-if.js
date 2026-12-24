const engine = require("../shared-finalization/bagrut/engine/index.js");
const { studentCardView } = require("./student-card");

// BGR50 — «بجروتي+»: the student's «ماذا لو؟» (docs/enterprise-bagrut-bgr-plan.md §63): what the ENGINE would say of this student's own
// record if the student had the grades assumed in the request. The same projection as the student's card (student-card.js), so nothing the
// card withholds can appear here (requirement R9). Pure: it reads the record it is given and returns an answer; nothing is written.

/** The request's assumptions, or null when they are not a list of 1..12 different questionnaires with a whole grade 0..100 each. */
function readAssumptions(body) {
  const list = body && typeof body === "object" && !Array.isArray(body) ? body.assume : null;
  if (!Array.isArray(list) || list.length < 1 || list.length > engine.MAX_ASSUMPTIONS) return null;
  const seen = new Set(), out = [];
  for (const a of list) {
    const questionnaire = a && typeof a.questionnaire === "string" ? a.questionnaire : "";
    if (!questionnaire || questionnaire.length > 64 || seen.has(questionnaire) || !engine.isGrade(a.grade)) return null;
    seen.add(questionnaire);
    out.push({ questionnaire, exam: a.grade });
  }
  return out;
}

/** The questionnaires of the student's own subjects an assumption makes sense for: graded (a retake) or without a grade yet. An exemption
 *  or an unreadable record waits for the staff: nothing is assumed over it. */
function assumable(components, out = new Set()) {
  for (const part of components) {
    if (part.kind === "subject") assumable(part.components, out);
    else if (part.state === "counted" || part.state === "missing") out.add(part.key);
  }
  return out;
}

const summary = card => ({ certificate: card.certificate, subjects: card.subjects.map(s => ({ subjectId: s.subjectId, labels: s.labels, final: s.final, standing: s.standing, required: s.required })) });

/** { before, after, refused }: the student's standing now and with the assumptions, both read from the same record at the same moment. */
function studentWhatIf({ compiled, settings, record, today }, assumptions) {
  const now = studentCardView({ compiled, settings, record, today });
  const own = now.subjects.reduce((set, s) => assumable(s.components, set), new Set());
  const asked = assumptions.filter(a => own.has(a.questionnaire));
  const { grades, refused } = engine.assumedGrades(compiled, record.grades, asked, true);
  const then = studentCardView({ compiled, settings, record: { grades, plan: record.plan }, today });
  return { before: summary(now), after: summary(then), refused: [...assumptions.filter(a => !own.has(a.questionnaire)).map(a => a.questionnaire), ...refused] };
}

module.exports = { readAssumptions, studentWhatIf };

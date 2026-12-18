// Owner decision (2026-12-18) — a project's marks reach the student only once they have handed in the project's exam form.
// While the teacher has opened the form for the class and the student has not handed it in yet, the student's project view
// carries no mark: no project grade or rank (`performance`), no evaluation (`evaluation`), no stage score and (owner decision,
// same day) no teacher's note on a stage, which can carry a mark. Progress and stage statuses stay visible: the student still
// works through the project.
//
//   no form opened for the class (or the project ships none) → released (nothing to hand in: the view is unchanged)
//   the form handed in: submitted, returned for an edit, approved → released (every mark and every scored part)
//   not handed in yet (draft), even when the teacher has closed the form → withheld
//   the form's state cannot be read                                  → withheld (fail closed: never a mark by accident)
//
// PURE: the route reads the form summary (exam-form-service.studentFormSummary) and applies this to its own response. It
// changes nothing stored: the teacher's marks, the gradebook and the Strength (progress-based) are untouched.

const HANDED_IN = new Set(["submitted", "returned", "approved"]);

/**
 * Whether the student may see the project's marks.
 * @param {{ summary: object | null, unreadable?: boolean }} form the form summary read for this student, or the read's failure
 */
function marksReleased(form) {
  if (!form || form.unreadable) return false;
  if (form.summary === null || form.summary === undefined) return true;           // no form to hand in
  return HANDED_IN.has(String(form.summary.status || ""));
}

/** The stage entries without their scores and the teacher's notes (status and approval stay as stored). */
function withoutScores(stages) {
  const out = {};
  for (const [stageId, entry] of Object.entries(stages || {})) {
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const rest = { ...entry };
      delete rest.score;
      delete rest.note;
      out[stageId] = rest;
    } else out[stageId] = entry;
  }
  return out;
}

/** The student's project entry with every mark withheld, and `marksWithheld: true` so the page can say why. */
function withholdMarks(project) {
  return { ...project, performance: null, evaluation: null, progress: withoutScores(project.progress), marksWithheld: true };
}

module.exports = { HANDED_IN, marksReleased, withholdMarks, withoutScores };

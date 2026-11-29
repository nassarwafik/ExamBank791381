const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const { requireActiveStudentSession } = require("../lib/student-auth");
const { getContainer, downloadJsonOrNull, mutateJsonWithRetry, StorageConflictError } = require("../lib/platform-storage");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { readLibraryItem, deepFreeze } = require("../lib/exam-library-store");
const { sanitizeExamForStudent } = require("../lib/student-exam-sanitize");
const { hydrateBankAssets } = require("../lib/bank-asset-hydrate");
const { gradeExam } = require("../lib/assignment-grading");
const { listLearningTrainings, findLearningTraining, trainingAllowedForClass } = require("../lib/learning-training-registry");
const { practiceDocName, normalizePracticeDoc, trainingEntry, applyTrainingResult } = require("../lib/learning-practice");
const { isLearningPracticeItem, trainingMaxStrengthPoints } = require("../lib/student-strength");
const { teacherAllowedCourses, classAllowedCourses } = require("../lib/access/course-access");   // Tadris+ P5-A
const { listLearningCourses } = require("../lib/learning-materials-registry");
const { trainingReleases } = require("../lib/learning-training-registry");
const { classCanSeeLearningModule } = require("../lib/class-learning-materials");
const { loadPublishedAssignmentsForClasses } = require("../lib/class-assignment-index");   // Tadris+ O5
const { studentClassIds, sharedClassEntries } = require("../lib/class-membership");   // Tadris+ P11-A fix
const { studentClasses, offersCourse } = require("../lib/student-classes");   // Tadris+ P11-C
const { authorize } = require("../lib/access/authorize");                                  // Tadris+ O5

// Learning Practice API — the SAFE delivery of the book's 36 Learning-Practice items (the T-series trainings T01–T30
// and the F-series final exams for training F01–F06 — all real Exam Library items) and their server-side grading.
// Self-study only: NO assignment record, no due date, no gradebook entry, no attempt limit, no medal. Routes (one function):
//   GET  /api/learning-training                     → the trainings for the caller (student: gated, with best results)
//   GET  /api/learning-training/{trainingId}        → the SANITIZED exam (no answer keys, no hints) — student gated
//   POST /api/learning-training/{trainingId}/submit → server grading; student results persisted as BEST-score
//
// Strength: EVERY canonical item (T01–T30 and F01–F06) feeds Unified Strength with the same ceiling — maxPoints 40,
// bestPoints = round(bestPercentage × 40 / 100) (student-strength.js). One id = one bucket: the Training Library and
// the Learning-Materials Reader open the same item through these same routes, so a best result improved in either
// place is the ONE best result the Student Portal's Strength reflects (never two buckets, never 40 + 40).
//
// Actors: a builder (teacher) token → may review/solve any training regardless of class publication, nothing is
// persisted; otherwise an active student session → the PERSISTED student.classId (never the token's) → current
// class → lifecycle → PR #117 publication gate (course assigned + required module published). The browser never
// sends scores, percentages or points: everything is graded and derived here.
const CLASS_PREFIX = "platform/classes/";
const CONFLICT_MESSAGE = "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
const ARCHIVED = { status: 403, jsonBody: { ok: false, error: "هذا الصف مؤرشف وانتهت السنة الدراسية." } };
const UNAVAILABLE = { status: 403, jsonBody: { ok: false, error: "هذا التدريب غير متاح لصفك بعد. سيصبح متاحًا عند نشر الجزء المرتبط به." } };

/** Teacher (builder token) or active student (persisted document); 401 otherwise. */
async function resolveActor(request, deps) {
  const builder = (await requireTeacherSession(request, deps));
  if (builder.ok) {
    const capabilityDenial = await requireCapability(builder, "learning-training.js", "*", deps);   // Tadris+ P3-B
    if (capabilityDenial) return { kind: "denied", response: capabilityDenial };
    return { kind: "teacher", user: builder.user, container: deps.container || (deps.getContainer || getContainer)() };
  }
  const sess = await (deps.requireActiveStudentSession || requireActiveStudentSession)(request, deps);
  if (!sess.ok) return { kind: "denied", response: sess.response };
  return { kind: "student", user: sess.user, student: sess.student, container: sess.container };
}

// Phase L.7 — the student form of an item is computed once per process. The library item is read once and shared (frozen, from
// the store); hydrating its bank images returns the SAME snapshot when it has none (every Learning-Practice item today), and
// then the sanitized exam depends on nothing but that snapshot: it is kept beside it (a WeakMap keyed by the snapshot itself,
// frozen) instead of being cloned and sanitized on every request. A snapshot WITH bank images is hydrated and sanitized on every
// request as before, because its image URLs are short-lived signed credentials minted at delivery time.
const { projectSolutionReplay } = require("../lib/shared-finalization/solutionReplay");
/** Phase SIM-2 — the review row's moving solution (the shared strict projection; an invalid stored value adds nothing). */
const solutionReplayRow = (q, questionId) => { const r = q && q.solutionReplay !== undefined ? projectSolutionReplay(q.solutionReplay, questionId) : null; return r ? { solutionReplay: r } : {}; };
const STUDENT_EXAMS = new WeakMap();
// Phase SIM-1 — book self-study practice is the TRAINING activity context (a sandbox activity may run live; see assessmentActivityPolicy).
const TRAINING = Object.freeze({ activityContext: "training" });
function studentExam(snapshot) {
  const hydrated = hydrateBankAssets(snapshot);
  if (hydrated !== snapshot) return sanitizeExamForStudent(hydrated, TRAINING);
  let exam = STUDENT_EXAMS.get(snapshot);
  if (!exam) { exam = deepFreeze(sanitizeExamForStudent(snapshot, TRAINING)); STUDENT_EXAMS.set(snapshot, exam); }
  return exam;
}

/** Public training metadata (never the exam). */
function trainingMeta(t, extra = {}) {
  return { trainingId: t.trainingId, order: t.order, label: t.label, requiredModuleId: t.requiredModuleId, courseId: t.courseId, strengthEligible: isLearningPracticeItem(t.trainingId), ...extra };
}
function bestOf(entry, trainingId) {
  return { bestPercentage: entry.bestPercentage, bestPoints: entry.bestPoints, maxPoints: trainingMaxStrengthPoints(trainingId), attempts: entry.attempts, lastCompletedAt: entry.lastCompletedAt };
}
/** `best` is exposed ONLY once the student has attempted the training (attempts > 0): a never-attempted training has
 *  no best result — a real 0% attempt does (bestPercentage 0, attempts ≥ 1). Teacher context has no entry at all. */
function bestIfAttempted(entry, trainingId) {
  return entry && Number(entry.attempts) > 0 ? { best: bestOf(entry, trainingId) } : {};
}

/**
 * Tadris+ O16 (docs/enterprise-security-review-p9b3.md) — the key revealed after a submission. Only a non-negative whole number, or
 * its digits as a string (as before), is a key: `Number(null)`, `Number("")`, `Number(false)` are 0 and `Number(true)` is 1, so the
 * old `Number.isInteger(Number(v))` showed a missing key as option 0 (and hid the item's own answer text). Anything else → null.
 * The post-submit review only: grading (gradeExam) does not read this.
 */
function keyIndex(value) {
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : null;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

/**
 * Tadris+ O5 (docs/enterprise-training-keys-o5.md; security review O5, option (a)) — why the post-submit review must be withheld,
 * or null when it may be shown as before:
 *   "assignment" — a student whose PERSISTED class has a PUBLISHED official homework built from this very library item (the same
 *                  item would give the homework's keys); closed / archived homework, another item or another class → null;
 *   "keys"       — a managed teacher whose account, while access is enforced, does not include «رؤية مفاتيح الإجابة»
 *                  (examLibrary.item.viewKeys), like the exam bank; legacy / observe → authorize allows, as for every capability.
 * Failure withholds (access fails closed). Only the review is affected: grading, points and the best score are unchanged.
 */
async function reviewWithheldReason(actor, trainingId, deps, obs) {
  if (actor.kind === "teacher") {
    if (!actor.user || actor.user.am !== "managed") return null;
    try {
      const decision = await (deps.authorizeCapability || authorize)(actor.user, "examLibrary.item.viewKeys", { ...deps, container: actor.container }, obs);
      return decision && decision.allowed ? null : "keys";
    } catch { return "keys"; }
  }
  // Tadris+ P11-A fix — EVERY class of the student: the home class and the classes the owner added the student to (they solve
  // those classes' assignments too, P11-A). Reading the home class only revealed the keys of a shared class's open homework.
  const classIds = studentClassIds(actor.student);
  if (!classIds.length) return null;
  try {
    const { byClass } = await (deps.loadPublishedAssignmentsForClasses || loadPublishedAssignmentsForClasses)(actor.container, classIds, deps, obs);
    const open = classIds.flatMap(classId => byClass.get(classId) || []);
    return open.some(a => a && a.source && a.source.kind === "library" && String(a.source.itemId || "") === trainingId) ? "assignment" : null;
  } catch { return "assignment"; }
}

async function handler(request, deps = {}, obs = null) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const mut = deps.mutateJsonWithRetry || mutateJsonWithRetry;
  const readItem = deps.readLibraryItem || readLibraryItem;
  const grade = deps.gradeExam || gradeExam;
  try {
    const actor = await resolveActor(request, deps);
    if (actor.kind === "denied") return actor.response;
    const trainingId = String(request.params?.trainingId || "").trim();
    const action = String(request.params?.action || "").trim().toLowerCase();
    const method = String(request.method || "GET").toUpperCase();

    // Student context: persisted class → lifecycle → the gate + the practice summary (ONE read each).
    // Tadris+ P11-C — `gateClasses`: the student's OPEN classes, home first (one class for a student who shares none — exactly the
    // class the route always used). A training is released through a COURSE, and a course is served by the first class that offers it
    // (lib/student-classes.js, the rule of every learning route).
    let practiceDoc = null, gateClasses = [];
    if (actor.kind === "student") {
      if (sharedClassEntries(actor.student).length) {
        const classes = await studentClasses(actor.student, name => dl(actor.container, name));
        if (!classes.open.length && classes.home.archived) return ARCHIVED;
        gateClasses = classes.open.map(c => c.classroom);
      } else {
        const classId = String(actor.student?.classId || "").trim();
        const classroom = classId ? await dl(actor.container, CLASS_PREFIX + classId + ".json") : null;
        if (classroom && normalizeClassStatus(classroom) === "archived") return ARCHIVED;
        gateClasses = [classroom];
      }
      practiceDoc = normalizePracticeDoc(await dl(actor.container, practiceDocName(actor.student.userId)));
    }
    // Tadris+ P5-A — a training is available only through a release point whose COURSE may be used now (published, within the
    // teacher's entitlement — for a student, their class's teacher's); for a student that point must also be released to the class.
    const courseIds = listLearningCourses().map(c => c.courseId);
    const okCourses = actor.kind === "teacher" ? await teacherAllowedCourses(actor.container, actor.user, courseIds, deps) : [];
    const gates = [];
    for (const classroom of gateClasses) gates.push({ classroom, ok: await classAllowedCourses(actor.container, classroom, courseIds, deps) });
    const servingGate = courseId => (gates.length === 1 ? gates[0] : gates.find(g => offersCourse(courseId)(g.classroom)));
    const releasedTo = (g, t, r) => !!g && trainingAllowedForClass(g.classroom, t) && g.ok.includes(r.courseId) && classCanSeeLearningModule(g.classroom, r.courseId, r.requiredModuleId);
    const allowed = t => (actor.kind === "teacher"
      ? trainingReleases(t).some(r => okCourses.includes(r.courseId))
      : trainingReleases(t).some(r => releasedTo(servingGate(r.courseId), t, r)));

    // ── list ──
    if (!trainingId) {
      if (method !== "GET") return { status: 405, jsonBody: { ok: false, error: "Method not allowed." } };
      const trainings = listLearningTrainings().map(t => {
        const available = allowed(t);
        // Disclosure rule: a training's TITLE is shown only when it is available to this caller.
        if (!available) return trainingMeta(t, { available: false });
        const entry = actor.kind === "student" ? trainingEntry(practiceDoc, t.trainingId) : null;
        return trainingMeta(t, { available: true, title: t.title, ...bestIfAttempted(entry, t.trainingId) });
      });
      return { status: 200, jsonBody: { ok: true, actor: actor.kind, trainings } };
    }

    const training = findLearningTraining(trainingId);
    if (!training) return { status: 404, jsonBody: { ok: false, error: "التدريب غير موجود." } };
    if (!allowed(training)) return UNAVAILABLE;
    const item = readItem(training.trainingId);
    if (!item || !item.examSnapshot) return { status: 404, jsonBody: { ok: false, error: "التدريب غير موجود في المكتبة." } };

    // ── item ──
    if (method === "GET" && !action) {
      const questionCount = Array.isArray(item.examSnapshot.questions) ? item.examSnapshot.questions.length : Number(item.questionCount || 0);
      const entry = actor.kind === "student" ? trainingEntry(practiceDoc, training.trainingId) : null;
      return { status: 200, jsonBody: { ok: true, actor: actor.kind, training: trainingMeta(training, { title: training.title, questionCount, totalMarks: Number(item.examSnapshot.totalMarks || item.totalMarks || 0), maxPoints: trainingMaxStrengthPoints(training.trainingId) }), exam: studentExam(item.examSnapshot), ...bestIfAttempted(entry, training.trainingId) } };
    }

    // ── submit ──
    if (method === "POST" && action === "submit") {
      let body = {};
      try { body = await request.json(); } catch { body = {}; }
      // ONLY the answers map is read; any client-supplied score / percentage / points / correctCount is ignored.
      const answers = body && typeof body.answers === "object" && body.answers && !Array.isArray(body.answers) ? body.answers : {};
      const graded = grade(item.examSnapshot, answers);
      const questions = Array.isArray(item.examSnapshot.questions) ? item.examSnapshot.questions : [];
      const review = graded.questions.map(g => {
        const q = questions.find(x => String(x.examQuestionId || x.id || "") === String(g.questionId)) || {};
        const chosen = answers[g.questionId];
        const correctOptionIndex = keyIndex(q.answer?.correctOptionIndex);   // O16: a missing / malformed key is never option 0
        return {
          questionId: g.questionId,
          questionNumber: g.questionNumber,
          correct: g.correct === true,
          // A question the grader could not auto-grade (e.g. an open question of a final exam): its marks are
          // counted in the total by the SAME grader as everywhere else; the browser only labels it.
          manualReview: g.manualReview === true,
          chosenIndex: chosen && chosen.kind === "choice" && Number.isInteger(Number(chosen.index)) ? Number(chosen.index) : null,
          // Post-submission reveal for self-study: the key and the item's own explanation (never before submit).
          correctOptionIndex,
          // Non-choice keys (matching / table pairs) are revealed as the item's own answer text — after submit only.
          correctText: correctOptionIndex === null && typeof q.answer?.text === "string" ? q.answer.text : "",
          hint: String(q.hint || ""),
          // Phase SIM-2 — «شاهد الحل يتحرك»: the question's moving solution, after submit only and withheld with the review (O5).
          ...solutionReplayRow(q, g.questionId)
        };
      });
      const percentage = Math.round(Number(graded.percentage) || 0);
      // Tadris+ O5 — score only: no key, hint or per-question correctness (retries would reveal the key by elimination).
      const withheld = await reviewWithheldReason(actor, training.trainingId, deps, obs);
      const result = { correctCount: graded.questions.filter(q => q.correct).length, questionCount: graded.questions.length, score: graded.score, totalMarks: graded.totalMarks, percentage, review: withheld ? [] : review, ...(withheld ? { reviewWithheld: withheld } : {}) };
      if (actor.kind === "teacher") return { status: 200, jsonBody: { ok: true, actor: "teacher", persisted: false, result } };

      const now = new Date().toISOString();
      let outcome = null;
      try {
        await mut(actor.container, practiceDocName(actor.student.userId), current => {
          // Max-merge against the FRESHEST document on every CAS attempt: an overlapping submission can never
          // downgrade the best, and a duplicate never double-awards.
          outcome = applyTrainingResult(current, training.trainingId, percentage, now);
          return outcome.doc;
        });
      } catch (e) {
        if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        throw e;
      }
      return { status: 200, jsonBody: { ok: true, actor: "student", persisted: true, result, practice: { ...bestOf(outcome.after, training.trainingId), improved: outcome.improved, pointsGained: outcome.pointsGained, earnedPoints: outcome.after.bestPoints } } };
    }

    return { status: 405, jsonBody: { ok: false, error: "Unsupported learning-training request." } };
  } catch (e) {
    obs?.logError("learning.training.error", e);
    return { status: 500, jsonBody: { ok: false, error: "تعذر تحميل التدريب حاليًا." } };
  }
}

app.http("learningTraining", { methods: ["GET", "POST"], authLevel: "anonymous", route: "learning-training/{trainingId?}/{action?}", handler: withObservability("learning-training", handler) });

module.exports = { handler, studentExam };   // studentExam: the self-study projection (pinned by the SIM-1 tests)

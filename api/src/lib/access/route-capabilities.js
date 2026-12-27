// Tadris+ P3-B — the capability every teacher route and action needs (blueprint §4.4 rule 5: «كل مسار، وكل action داخل المسارات
// متعددة الأفعال، يصرح بقدرته. مسار بلا تصريح يُسقط CI»). This map is the ONE declaration; each route asks it with its own file name
// and key at its dispatch point (requireCapability). api/tests/route-capabilities-p3b.test.js fails when a teacher route is missing
// here, when a route does not ask, or when a capability is unknown / owner-only.
//
// Keys: "GET" / "POST" for single-purpose methods, the action name for multi-action routes, and "*" for any other action of that
// route (the route then answers its own 400 for an action it does not know). A list means "any one of these".
//
// Exempt teacher routes (no capability): the teacher's own session (platform-session, teacher-session-end, qr-login-approve, session-devices), their own profile
// (teacher-profile) and a content-free diagnostic report (client-error-report).

const GOV_ANY = ["examGovernance.exam.author", "examGovernance.exam.review", "examGovernance.exam.approve", "examGovernance.exam.publish"];

const ROUTE_CAPABILITIES = Object.freeze({
  // Classes and students (owner decision D18: the owner creates classes; a removed student is archived).
  "manage-classrooms.js": {
    GET: "classes.class.view", create: "classes.class.create", update: "classes.class.manage", archive: "classes.class.manage",
    unarchive: "classes.class.manage", graduateandarchive: "classes.class.manage",
    // Tadris+ P10-J (O10, owner decision §19.47) — enrolling a class in a project is the PROJECTS capability, not course assignment.
    setprograms: "projects.tracker.manage", setprogram: "projects.tracker.manage", setlearningcoursemodules: "learning.module.release", setlearningcoursereleases: "learning.module.release", setlearningcoursetools: "learning.module.release", setlearningtracecolumns: "learning.module.release", removelearningcourse: "learning.course.assign",
    reconcileroster: "students.student.edit",
    setclasstype: "classes.class.manage",   // Tadris+ TU1: regular ↔ tutoring is managing the class (no new capability)
    setlabmode: "classes.class.manage",   // Tadris+ O4: «وضع مختبر المدرسة» is a class setting (no new capability)
    setassistant: "learning.assistant.use",   // H7-3a: the student assistant's class switch — a PAID service, the owner's own grant
    "*": "classes.class.manage"
  },
  "manage-students.js": {
    GET: "students.student.view", create: "students.student.create", previewimport: "students.student.import", bulkimport: "students.student.import",
    update: "students.student.edit", resetpassword: "students.credential.reset", toggleactive: "students.student.edit",
    archive: "students.student.archive", unarchive: "students.student.restore", delete: "students.student.delete",
    unenroll: "students.student.archive",   // Tadris+ P11-A: removing a shared student from the teacher's class
    "bulk:activate": "students.student.edit", "bulk:deactivate": "students.student.edit", "bulk:archive": "students.student.archive",
    "bulk:unarchive": "students.student.restore", "bulk:move": "students.student.move", "bulk:resetpasswords": "students.credential.reset",
    "bulk:delete": "students.student.delete", "*": "students.student.edit"
  },
  // Tadris+ TU1 — the lessons of a tutoring class are class organisation: reading them is viewing the class, every change is managing
  // it (no new capability, so no teacher loses or gains anything by this phase).
  "manage-tutoring-lessons.js": { GET: "classes.class.view", create: "classes.class.manage", update: "classes.class.manage", setstatus: "classes.class.manage",
    linkassignment: "classes.class.manage", unlinkassignment: "classes.class.manage", cancelseriesfrom: "classes.class.manage", shiftseriesfrom: "classes.class.manage", "*": "classes.class.manage" },
  // Tadris+ TU4 — one student's path through the lessons, with the marks of each attempt: seeing assignments (read only).
  "tutoring-timeline.js": { GET: "assignments.assignment.view", "*": "assignments.assignment.view" },
  "student-profile-photo.js": { GET: "students.student.view", "*": "students.student.edit" },
  "teacher-achievement-feed.js": { GET: "students.student.view", "*": "students.student.edit" },
  "teacher-today.js": { "*": "classes.class.view" },

  // Learning.
  "learning-materials-catalog.js": { "*": "learning.course.view" },
  "learning-content.js": { "*": "learning.course.view" },
  "learning-study.js": { "*": "learning.course.view" },
  "learning-training.js": { "*": "learning.course.view" },
  "learning-exam-item.js": { "*": "learning.course.view" },
  "learning-run.js": { "*": "learning.course.view" },   // 899371 P8 — «جرّب الكود»: a teacher previewing a course may run its programs
  "student-tool-run.js": { "*": "learning.course.view" },   // T14 — «محرر C#» of the book tool bar: a teacher previewing a course may run code (books only)
  "learning-trace.js": { "*": "learning.course.view" },
  "learning-solve.js": { "*": "learning.course.view" },   // 899371 P14 — «حلّ وافحص»: a teacher previewing a course may run, check and see solutions   // 899371 P13 — «شاهد التنفيذ»: a teacher previewing a course sees every trace
  "learning-class-progress.js": { "*": "learning.progress.view" },
  // AUTO-I1 — «آلة من صورة»: the book's automata lab reads a machine from a picture (a paid provider call; the owner's own switch).
  "automaton-image.js": { "*": "learning.automatonImage.use" },

  // Exam library, question bank, imports.
  "exam-library.js": { "*": "examLibrary.item.view" },
  // Tadris+ P6-F — «إرسال إلى بنك المنصة»: sending one's own saved exam to the owner is a use of what the teacher may save.
  "library-submissions.js": { "*": "examBuilder.exam.save" },
  "bank-summary.js": { "*": "examBank.collection.view" },
  "bank-questions.js": { GET: "examBank.collection.view", create: "examBank.question.create", update: "examBank.question.edit", "*": "examBank.question.edit" },
  "bank-question-select.js": { "*": "examBank.question.select" },
  "question-bank-action.js": { "*": "examBank.question.edit" },
  "bank-import-action.js": { "*": "examBank.import.use" },
  "import-upload.js": { "*": "examBank.import.use" },
  "import-fetch-url.js": { "*": "examBank.import.use" },
  "import-analyze.js": { "*": "examBank.import.use" },

  // Exam builder.
  "generate-exam.js": { "*": "examBuilder.exam.create" },
  "exam-question-availability.js": { "*": "examBuilder.exam.edit" },
  "manage-saved-exams.js": { GET: "examBuilder.exam.edit", load: "examBuilder.exam.edit", "*": "examBuilder.exam.save" },
  "save-exam-artifact.js": { "*": "examBuilder.exam.save" },
  "manage-templates.js": { GET: "examBuilder.exam.edit", load: "examBuilder.exam.edit", "*": "examBuilder.exam.save" },
  "assessment-presets.js": { list: "examBuilder.exam.edit", load: "examBuilder.exam.edit", "*": "examBuilder.exam.save" },
  "simulators.js": { "*": "examBuilder.exam.edit" },
  "mesh-assets.js": { "*": "examBuilder.exam.edit" },
  "ai-exam-composer.js": { "*": "examBuilder.ai.use" },
  "ai-question-author.js": { "*": "examBuilder.ai.use" },
  "ai-scenario-author.js": { "*": "examBuilder.ai.use" },
  "analyze-global-exam-instruction.js": { "*": "examBuilder.ai.use" },
  "interpret-exam-request.js": { "*": "examBuilder.ai.use" },
  "exam-quality-fix.js": { "*": "examBuilder.ai.use" },
  "structured-exam-ai-fix.js": { "*": "examBuilder.ai.use" },
  "question-ai-action.js": { "*": "examBuilder.ai.use" },
  "generate-question-image.js": { "*": "examBuilder.ai.use" },

  // Exam governance (the existing 14A/14B roles still decide WHO may act; this is the coarse "is the module on" layer).
  "exam-governance.js": {
    directory: GOV_ANY, status: GOV_ANY, revisions: GOV_ANY, revision: GOV_ANY, events: GOV_ANY, decisions: GOV_ANY, decision: GOV_ANY, published: GOV_ANY,
    enable: "examGovernance.exam.author", "create-revision": "examGovernance.exam.author", "submit-review": "examGovernance.exam.author",
    "return-to-draft": "examGovernance.exam.author", "complete-review": "examGovernance.exam.review", "request-changes": "examGovernance.exam.review",
    "withdraw-review": "examGovernance.exam.review", approve: "examGovernance.exam.approve", "reject-approval": "examGovernance.exam.approve",
    publish: "examGovernance.exam.publish", "reject-publication": "examGovernance.exam.publish", "*": GOV_ANY
  },
  "governance-inbox.js": { "*": GOV_ANY },

  // Assignments, grading, results.
  "manage-assignments.js": {
    GET: "assignments.assignment.view", create: ["assignments.assignment.create", "assignments.ready.assign"], deleteimpact: "assignments.assignment.view",
    setmaxattempts: "assignments.schedule.set", setstatus: "assignments.schedule.set", updatetiming: "assignments.schedule.set", setlatepolicy: "assignments.schedule.set",
    updatedetails: "assignments.content.edit", setresultsrelease: "assignments.results.release", releaseresults: "assignments.results.release", setsolutionreplays: "assignments.results.release",
    archive: "assignments.schedule.set", restore: "assignments.schedule.set", delete: "assignments.assignment.create", purge: "assignments.assignment.create",
    "*": "assignments.assignment.create"
  },
  "assignment-progress.js": { "*": "assignments.assignment.view" },
  // Assignment templates P5 — the teacher's own templates serve only the create form: reading, saving and deleting them is creating
  // assignments (the same two capabilities as manage-assignments create; no new capability, so no teacher gains or loses anything).
  "assignment-templates.js": { "*": ["assignments.assignment.create", "assignments.ready.assign"] },
  "assignment-item-analysis.js": { "*": "assignments.assignment.view" },
  "assignment-results.js": { GET: "assignments.assignment.view", "*": "assignments.schedule.set" },
  // Class gradebook GB2 (owner decision O1, 2026-11-18): the assignment capabilities, no new ones — reading the gradebook is seeing
  // assignments; changing the scheme, the manual marks and the excused / zero decisions is grading. Project columns additionally need
  // projects.tracker.view, checked inside the route (withheld otherwise). GB6 (owner decisions 2026-11-18): approving and reopening a
  // part or the final mark is publishing results to students — assignments.results.release.
  "class-gradebook.js": { GET: "assignments.assignment.view", "scheme.save": "assignments.grading.grade", "entries.save": "assignments.grading.grade",
    "part.approve": "assignments.results.release", "part.reopen": "assignments.results.release", "final.approve": "assignments.results.release", "final.reopen": "assignments.results.release",
    "*": "assignments.grading.grade" },
  // GB10 (owner decisions 2026-11-22): the AI proposal of a scheme needs BOTH capabilities — grading (changing the scheme, O1) and AI
  // authoring (the owner's switch for AI). The route asks "*" then "ai.use", one after the other (a list here would mean «any of»).
  "gradebook-scheme-ai.js": { "*": "assignments.grading.grade", "ai.use": "examBuilder.ai.use" },
  "assignment-review.js": { "*": "assignments.grading.grade" },
  "coding-grading.js": { "*": "assignments.grading.grade" },
  "coding-grading-recovery.js": { "*": "assignments.grading.grade" },

  // Games.
  "game-live-challenge.js": { "*": "games.challenge.create" },
  "game-live-session.js": { "*": "games.session.run" },
  "game-number-conversion-preview.js": { "*": "games.catalog.view" },

  // Messages, reports, projects, audit.
  "messages.js": {
    GET: "messages.inbox.read", markDirectRead: "messages.inbox.read", sendDirect: "messages.direct.send", sendAnnouncement: "messages.announcement.send",
    editMessage: ["messages.direct.send", "messages.announcement.send"], deleteMessage: ["messages.direct.send", "messages.announcement.send"],
    "*": "messages.direct.send"
  },
  "reports.js": { "*": "reports.widget.view" },
  "teacher-analytics.js": { "*": "reports.widget.view" },
  "teacher-analytics-ai.js": { "*": "reports.ai.use" },
  "project-tracker.js": { GET: "projects.tracker.view", "*": "projects.tracker.manage" },
  "audit-history.js": { "*": "audit.self.view" },

  // BGR2 — «بجروتي+»: what the caller may open, and the layer coordinator's own second factor. The capability is the coarse «is the
  // module on for this account» layer; WHO may read WHICH students is the module's scope (lib/bagrut/scope.js), in every mode.
  "bagrut-scope.js": { GET: "bagrut.grades.view", "*": "bagrut.grades.view" },
  "bagrut-mfa.js": { GET: "bagrut.grades.view", "enrol-start": "bagrut.grades.view", "enrol-confirm": "bagrut.grades.view", stepup: "bagrut.grades.view", "*": "bagrut.grades.view" },
  // BGR3 — the records, the change log and the rules. Deleting a grade, reverting a change and every rules action are the layer
  // coordinator's: the capability says the tool is on for the account, the scope (with a recent second factor) says it is his.
  "bagrut-records.js": { GET: "bagrut.grades.view", save: "bagrut.grades.edit", "delete-grade": "bagrut.grades.delete", "*": "bagrut.grades.edit" },
  "bagrut-history.js": { GET: "bagrut.history.view", revert: "bagrut.history.revert", "*": "bagrut.history.revert" },
  // BGR52 — the caller's own numbers, who may be given a task, and the exams ahead (read only; a task is an operation of the records).
  "bagrut-tasks.js": { GET: "bagrut.grades.view", "*": "bagrut.grades.view" },
  // BGR57 — the students' review requests: whoever may correct a grade answers one.
  "bagrut-reviews.js": { GET: "bagrut.grades.view", answer: "bagrut.grades.edit", "*": "bagrut.grades.edit" },
  // BGR58 — learning materials for what a student misses: whoever may correct a grade sends one.
  "bagrut-materials.js": { GET: "bagrut.grades.view", send: "bagrut.grades.edit", withdraw: "bagrut.grades.edit", "*": "bagrut.grades.edit" },
  // BGR4 — the Excel import: the report of a workbook, then applying it.
  "bagrut-import.js": { GET: "bagrut.import.use", preview: "bagrut.import.use", apply: "bagrut.import.use", approve: "bagrut.import.use", cancel: "bagrut.import.use", revert: "bagrut.import.use", "revert-approve": "bagrut.import.use", "revert-cancel": "bagrut.import.use", "*": "bagrut.import.use" },
  // BGR7 — the reports: reading one, and the layer coordinator's export with identity numbers (the scope and a fresh factor decide that).
  "bagrut-reports.js": { GET: "bagrut.reports.view", export: "bagrut.reports.view", snapshot: "bagrut.reports.view", "*": "bagrut.reports.view" },
  // BGR44 — building the layer: the coordinator's own capability. The grant itself is the owner's switch on the layer (bagrut-build.js).
  "bagrut-build.js": { GET: "bagrut.rules.manage",
    "reinvite-teacher": "bagrut.rules.manage", "cancel-class": "bagrut.rules.manage", "request-class": "bagrut.rules.manage", "cancel-class-request": "bagrut.rules.manage", "move-student": "bagrut.rules.manage", "rename-student": "bagrut.rules.manage",
    "create-teacher": "bagrut.rules.manage", "create-class": "bagrut.rules.manage", "update-class": "bagrut.rules.manage", "add-student": "bagrut.rules.manage", "preview-import": "bagrut.rules.manage", "import-students": "bagrut.rules.manage", "enroll-students": "bagrut.rules.manage", "unenroll-student": "bagrut.rules.manage", "set-subject-teacher": "bagrut.rules.manage", "remove-subject-teacher": "bagrut.rules.manage", "*": "bagrut.rules.manage" },
  "bagrut-rules.js": { GET: "bagrut.grades.view", "draft-create": "bagrut.rules.manage", "draft-save": "bagrut.rules.manage", publish: "bagrut.rules.manage", activate: "bagrut.rules.manage", approve: "bagrut.rules.manage", cancel: "bagrut.rules.manage", "sessions-save": "bagrut.rules.manage", impact: "bagrut.rules.manage", "*": "bagrut.rules.manage" },

  // TV1–TV8 — «تطوعي+» (docs/enterprise-volunteer-tv-plan.md §5.2, §6). As for «بجروتي+», the capability is the coarse «is the tool on
  // for this account» layer; WHICH center, class, project and student a teacher reaches is the module's scope (lib/volunteer/scope.js):
  // the center's officer with a recent second factor, the homeroom teacher (owner of a listed class), or the project's supervisor.
  "volunteer-scope.js": { GET: "volunteer.center.view", "*": "volunteer.center.view" },
  "volunteer-mfa.js": { GET: "volunteer.center.view", "enrol-start": "volunteer.center.view", "enrol-confirm": "volunteer.center.view", stepup: "volunteer.center.view", "*": "volunteer.center.view" },
  "volunteer-places.js": { GET: "volunteer.center.view", "save-org": "volunteer.places.manage", "save-place": "volunteer.places.manage", "place-step": "volunteer.places.manage",
    check: "volunteer.places.manage", "issue-code": "volunteer.places.manage", settings: "volunteer.places.manage", requirement: "volunteer.places.manage", "*": "volunteer.places.manage" },
  "volunteer-applications.js": { GET: "volunteer.applications.decide", decide: "volunteer.applications.decide", check: "volunteer.applications.decide", confirm: "volunteer.applications.decide", end: "volunteer.applications.decide", "*": "volunteer.applications.decide" },
  "volunteer-sessions.js": { GET: "volunteer.center.view", step: "volunteer.sessions.verify", "bulk-verify": "volunteer.sessions.verify", attest: "volunteer.sessions.attest", "*": "volunteer.sessions.verify" },
  "volunteer-policy.js": { GET: "volunteer.center.view", "draft-create": "volunteer.policy.manage", "draft-save": "volunteer.policy.manage", "draft-discard": "volunteer.policy.manage", publish: "volunteer.policy.manage", "*": "volunteer.policy.manage" },
  "volunteer-projects.js": { GET: "volunteer.center.view", create: "volunteer.policy.manage", update: "volunteer.policy.manage", "add-members": "volunteer.policy.manage", "remove-member": "volunteer.policy.manage", close: "volunteer.policy.manage", "*": "volunteer.policy.manage" },
  "volunteer-evaluations.js": { GET: "volunteer.center.view", "evaluate-reflection": "volunteer.reflections.evaluate", "*": "volunteer.reflections.evaluate" },
  // The ministry report carries identity numbers: its own capability, the officer's scope with a fresh second factor, a strict audit first.
  "volunteer-reports.js": { GET: "volunteer.reports.view", ministry: "volunteer.reports.ministry", "*": "volunteer.reports.view" }
});

const EXEMPT = Object.freeze({
  "platform-session.js": "the teacher's own session probe",
  "teacher-session-end.js": "the teacher's own sign-out",
  "qr-login-approve.js": "the caller approving a sign-in of ANOTHER device as themselves (QR-1; only the verified session identity is bound)",
  "session-devices.js": "the caller's OWN signed-in devices («الأجهزة المرتبطة», QR-3): list / end one of the verified subject's own sessions",
  "teacher-profile.js": "the teacher's own display name / avatar / photo",
  "school-logo.js": "the logo of the caller's own school (P4-C, presentation only)",
  "client-error-report.js": "a content-free diagnostic report (one log line, nothing stored is read)"
});

/** The capability (or any-of list) a route needs for `key`, falling back to the route's "*". Throws for an undeclared route. */
function capabilityFor(file, key) {
  const route = ROUTE_CAPABILITIES[file];
  if (!route) throw new Error("No capability declared for route " + file);
  const v = Object.prototype.hasOwnProperty.call(route, key) ? route[key] : route["*"];
  if (!v) throw new Error("No capability declared for " + file + " / " + key);
  return v;
}

module.exports = { ROUTE_CAPABILITIES, EXEMPT, capabilityFor };

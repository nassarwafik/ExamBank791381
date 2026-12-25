// Phase 21G.0 — the tenancy registry: EVERY teacher-authenticated endpoint (a module that calls requireBuilderAuth) is classified
// exactly once, and an endpoint that holds teacher data carries the evidence of its tenancy guard. A new endpoint added without a
// decision, or a guard removed from a scoped one, fails here — tenancy can never be forgotten silently.
//
//   classScoped   data bound to a class (students, assignments, submissions, messages, projects, reports …): the class decides
//   teacherOwned  content the teacher authors (saved exams, templates, presets, simulators, assets, bank questions, imports …)
//   sharedByDesign platform content every teacher reads (the official library, the governance workflow, course content)
//   operator      platform-wide maintenance tools that rewrite shared state. Tadris+ P1-B: they call requireOperator (owner-only
//                 once an owner exists, owner decision D9) and never requireBuilderAuth directly
//   noData        stateless helpers (AI drafting, parsing, previews): nothing stored is read or returned
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const FUNCTIONS = join(__dirname, "..", "src", "functions");
const TENANT = /tenantOf\(/;
const REGISTRY = {
  classScoped: {
    "manage-classrooms.js": TENANT, "manage-students.js": TENANT, "manage-assignments.js": TENANT, "assignment-results.js": TENANT,
    "assignment-review.js": TENANT, "assignment-item-analysis.js": TENANT, "coding-grading.js": TENANT, "coding-grading-recovery.js": TENANT,
    "reports.js": TENANT, "teacher-today.js": TENANT, "teacher-achievement-feed.js": TENANT, "messages.js": TENANT, "project-tracker.js": TENANT,
    "game-live-session.js": TENANT, "teacher-analytics.js": TENANT, "teacher-analytics-ai.js": TENANT,
    "student-profile-photo.js": TENANT, "assignment-progress.js": TENANT,
    // Class gradebook GB2 — every read and write resolves the class through canAccessDocument(classroom, tenantOf(auth.user)).
    "class-gradebook.js": TENANT,
    // GB10 — the AI proposal reads the class through canAccessDocument(classroom, tenantOf(auth.user)) before any source or provider call.
    "gradebook-scheme-ai.js": /canAccessDocument\(classroom, tenantOf\(auth\.user\)\)/,
    "learning-class-progress.js": /canAccessDocument\(classroom, tenantOf\(auth\.user\)\)/,
    // Tadris+ TU1 — the lessons of a tutoring class: the class decides, read once per request before any lesson is read or written.
    "manage-tutoring-lessons.js": /canAccessDocument\(classroom, tenant\)/,
    // Tadris+ TU4 — the timeline: the class decides (read before any lesson, assignment or submission), then the student must be of that class.
    "tutoring-timeline.js": /canAccessDocument\(classroom, tenantOf\(auth\.user\)\)/
  },
  teacherOwned: {
    "manage-saved-exams.js": /examOwnerOf\(/, "save-exam-artifact.js": /examOwnerOf\([\s\S]*tenantOf\(|tenantOf\([\s\S]*examOwnerOf\(/,
    "manage-templates.js": TENANT, "assessment-presets.js": /ownerId = String\(auth\.user\.sub\)/, "assignment-templates.js": /ownerId = String\(auth\.user\.sub\)/, "simulators.js": /ownerHashOf\(auth\.user\.sub\)/,
    "mesh-assets.js": /ownerHashOf\(auth\.user\.sub\)/, "teacher-profile.js": /profileDocName\(sub\)/, "game-live-challenge.js": /teacherId = String\(sess\.user/,
    "audit-history.js": TENANT, "bank-questions.js": TENANT, "bank-question-select.js": TENANT, "question-bank-action.js": TENANT,
    "generate-exam.js": TENANT, "bank-summary.js": TENANT, "bank-import-action.js": TENANT, "exam-question-availability.js": TENANT,
    "import-upload.js": TENANT, "import-fetch-url.js": TENANT, "import-analyze.js": TENANT,
    // Tadris+ P6-F — «إرسال إلى بنك المنصة»: the account is the verified session subject; only that account's own saved exam is sent
    // (lib/library-submissions.js sendableExam: its stored owner must equal it) and only its own submissions are listed / withdrawn.
    "library-submissions.js": /const teacherId = auth\.user && auth\.user\.am === "managed" && isTeacherAccountId\(auth\.user\.sub\) \? auth\.user\.sub[\s\S]*r\.teacherId === teacherId[\s\S]*r\.teacherId !== teacherId/
  },
  sharedByDesign: ["exam-library.js", "exam-governance.js", "governance-inbox.js", "learning-content.js", "learning-materials-catalog.js", "learning-study.js", "learning-training.js",
    // 791381s Phase 8C-1 — the learning book's advanced exam items: platform course content (a private store under api/data),
    // read-only for teachers (preview), practice for students; nothing stored per teacher is read or written.
    "learning-exam-item.js",
    // 899371 P8 — «جرّب الكود»: runs a book program of a platform course in the isolated runner; nothing stored per teacher is read,
    // and the only write is the caller's own rate-limit bucket (keyed by the verified session subject).
    "learning-run.js",
    // T14 — «محرر C#» of the student tool bar: runs the caller's own code in the isolated runner (a teacher: books only, as
    // «جرّب الكود»); nothing stored per teacher is read, and the only write is the caller's own rate-limit bucket.
    "student-tool-run.js",
    // 899371 P13 — «شاهد التنفيذ»: the recorded traces of a platform course (a private store under api/data); it reads only the
    // caller's class and the caller's OWN study record (keyed by the verified session subject) and writes nothing.
    "learning-trace.js",
    // 899371 P14 — «حلّ وافحص»: platform course questions (a private store under api/data) run in the isolated runner; it reads only the
    // caller's class; the only writes are the caller's own rate-limit buckets (keyed by the verified session subject).
    "learning-solve.js"],
  // Tadris+ P2-A2 — a teacher ends their OWN session (the verified token subject and session id; nothing else is read or written).
  // platform-session describes the caller's OWN session (role, display name, expiry) and reads only that account.
  ownSession: { "teacher-session-end.js": /revokeTeacherSession\(container, auth\.user\.sub, auth\.user\.sid/, "platform-session.js": /await requireTeacherSession\(request, \{ requireBuilderAuth: \(\) => \(\{ ok: false \}\)/,
    // Tadris+ P4-C — the logo of the caller's OWN school (resolved from the verified session; no parameter selects a school).
    "school-logo.js": /schoolForTeacher\(containerOf\(\), teacher\.user, deps\)/,
    // Tadris+ QR-1 — the caller approves a sign-in of another device AS THEMSELVES: the identity bound to the pairing is the verified
    // session subject (approverOf), never a value from the request body.
    "qr-login-approve.js": /approval: \{ role: "teacher", subject: String\(auth\.user\.sub\), sid: String\(auth\.user\.sid\)/,
    // Tadris+ QR-3 — «الأجهزة المرتبطة»: the account is the verified session subject (ownerOf); a body `id` only picks among its sessions.
    "session-devices.js": /role: "teacher", subject: String\(auth\.user\.sub\), currentHash: teacherSessionHash\(String\(auth\.user\.sid\)\)/ },
  // BGR2 — «بجروتي+»: a scope of its own BESIDE tenancy (docs/enterprise-bagrut-bgr-plan.md §4.1). bagrut-scope reads students only
  // through the module's ONE scope authority; bagrut-mfa touches only the caller's own second factor (the verified session subject).
  bagrutScoped: { "bagrut-scope.js": /await resolveBagrutScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeRoster\(container, scope,/,
    "bagrut-mfa.js": /const account = bagrutAccountOf\(auth\.user\);\s*if \(!account \|\| account !== String\(auth\.user\.sub\)\) return reply\(403/,
    // BGR3 — every read and every write resolves the scope first, and a student is taken only through readScopeStudent / the scope's roster.
    "bagrut-records.js": /await resolveBagrutScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeStudent\(container, scope,[\s\S]*await resolveBagrutScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;/,
    "bagrut-history.js": /await resolveBagrutScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeRoster\(container, scope,[\s\S]*scope: "layer" \}, \{ container, nowMs, deps, window: SENSITIVE_WINDOW_MS, write: true \}\);\s*if \(!scope\.ok\) return scope\.response;/,
    // BGR52 — the caller's own NUMBERS come from his own scopes only (listAlertScopes); both views resolve the scope before anything is read.
    "bagrut-tasks.js": /const mine = await listAlertScopes\(auth\.user,[^\n]*\n\s*if \(!mine\.ok\) return mine\.response;[\s\S]*await resolveBagrutScope\(auth\.user,[^\n]*\n\s*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeRoster\(container, scope,/,
    // BGR57 — the review requests: the scope before a request or a student is read; an answer only for a student of the scope.
    "bagrut-reviews.js": /await resolveBagrutScope\(auth\.user,[^\n]*\n\s*if \(!scope\.ok\) return scope\.response;\s*const homerooms = await readScopeRoster\(container, scope,[\s\S]*await resolveBagrutScope\(auth\.user,[^\n]*write: true \}\);\s*if \(!scope\.ok\) return scope\.response;\s*if \(!\(await readScopeStudent\(container, scope, studentId,/,
    // BGR58 — the learning materials: one scope for the reading and both writes (a write asks for an active layer), then a student of it, before anything is read.
    "bagrut-materials.js": /await resolveBagrutScope\(auth\.user,[^\n]*write: !reading \}\);\s*if \(!scope\.ok\) return scope\.response;\s*const found = await readScopeStudent\(container, scope, studentId, deps\);\s*if \(!found\) return refuse\(404,/,
    // BGR4 — the import resolves the LAYER scope before it reads the workbook or a student.
    "bagrut-import.js": /scope: "layer" \}, \{ container, nowMs, deps[\s\S]*if \(!scope\.ok\) return scope\.response;/,
    // BGR7 — the reports: the scope before a student is read; the export is the layer's, with a fresh second factor.
    "bagrut-reports.js": /wanted = \{ cohortId, scope: "layer" \};[\s\S]*await resolveBagrutScope\(auth\.user, wanted, \{ container, nowMs, deps, \.\.\.\(exporting \? \{ window: SENSITIVE_WINDOW_MS \} : \{\}\), write: snapshotting, summary: !exporting && !snapshotting \}\);\s*if \(!scope\.ok\) return scope\.response;\s*const principal = scope\.via === \"principal\";[^\n]*\n\s*if \(principal && \(onlyClass \|\| cards\)\) return NOT_FOUND\(\);[\s\S]*readScopeRoster\(container, read,/,
    // BGR44 — building the layer: the LAYER scope, then the owner's switch, before a class, an account or a student is read.
    "bagrut-build.js": /scope: "layer" \}, \{ container, nowMs, deps,[^\n]*write: true \}\);\s*if \(!scope\.ok\) return scope\.response;\s*if \(!coordinatorBuild\(scope\.cohort\)\) return buildOff\(\);[\s\S]*if \(!scope\.classIds\.includes\(classId\)\) return null;/,
    "bagrut-rules.js": /await resolveBagrutScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*scope: "layer" \}, \{ container, nowMs, deps,[\s\S]*if \(!scope\.ok\) return scope\.response;/ },
  // TV1–TV8 — «تطوعي+»: a scope of its own BESIDE tenancy (docs/enterprise-volunteer-tv-plan.md §5.1). Every route resolves the
  // module's ONE scope authority and returns its refusal before anything is read; students only through the scope (readScopeRoster,
  // readScopeStudent, readRosterLedgers). volunteer-mfa touches only the caller's own second factor. The extra test below also asks
  // that EVERY resolveVolunteerScope call is followed by its refusal.
  volunteerScoped: {
    "volunteer-scope.js": /await resolveVolunteerScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeRoster\(container, scope,/,
    "volunteer-mfa.js": /const account = volunteerAccountOf\(auth\.user\);\s*if \(!account \|\| account !== String\(auth\.user\.sub\)\) return reply\(403/,
    "volunteer-places.js": /await resolveVolunteerScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*scope: "center" \}, \{ container, nowMs, deps \}\);\s*if \(!scope\.ok\) return scope\.response;/,
    "volunteer-applications.js": /scope: "center" \}, \{ container, nowMs, deps \}\);\s*if \(!scope\.ok\) return scope\.response;[\s\S]*readRosterLedgers\(container, scope,[\s\S]*readScopeStudent\(container, scope, studentId,/,
    "volunteer-sessions.js": /await resolveVolunteerScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeStudent\(container, scope, studentId,[\s\S]*readRosterLedgers\(container, scope,/,
    "volunteer-policy.js": /await resolveVolunteerScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*scope: "center" \}, \{ container, nowMs, deps,[\s\S]*if \(!scope\.ok\) return scope\.response;/,
    "volunteer-projects.js": /await resolveVolunteerScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*scope: "center" \}, \{ container, nowMs, deps \}\);\s*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeStudent\(container, scope, id,/,
    "volunteer-evaluations.js": /await resolveVolunteerScope\(auth\.user,[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readRosterLedgers\(container, scope,[\s\S]*scope: "class", classId:[\s\S]*if \(!scope\.ok\) return scope\.response;[\s\S]*readScopeStudent\(container, scope, studentId,/,
    "volunteer-reports.js": /wanted = \{ centerId: String\(body\.centerId \|\| ""\), scope: "center" \};[\s\S]*await resolveVolunteerScope\(auth\.user, wanted, \{ container, nowMs, deps, \.\.\.\(ministry \? \{ window: SENSITIVE_WINDOW_MS \} : \{\}\) \}\);\s*if \(!scope\.ok\) return scope\.response;[\s\S]*recordAuditEventStrict\)[\s\S]*readRosterLedgers\(container, scope, deps, \{ identity: ministry \}\)/
  },
  operator: ["assignment-index-control.js", "build-bank-2025.js", "classify-bank-batch.js", "classify-question-preview.js", "import-html-exam.js", "inspect-html.js", "storage-status.js"],
  noData: ["ai-exam-composer.js", "ai-question-author.js", "ai-scenario-author.js", "analyze-global-exam-instruction.js", "exam-quality-fix.js",
    "game-number-conversion-preview.js", "generate-question-image.js", "interpret-exam-request.js", "question-ai-action.js",
    "structured-exam-ai-fix.js",
    // AUTO-I1 — «آلة من صورة»: the picture in the request is read by the provider and answered as a draft; no stored document is read or written.
    "automaton-image.js",
    // D3 — client error / CSP reports: a teacher or student session sends a content-free report that becomes one log line; nothing stored is read.
    "client-error-report.js"]
};
const classified = () => [...Object.keys(REGISTRY.classScoped), ...Object.keys(REGISTRY.teacherOwned), ...REGISTRY.sharedByDesign, ...Object.keys(REGISTRY.ownSession), ...Object.keys(REGISTRY.bagrutScoped), ...Object.keys(REGISTRY.volunteerScoped), ...REGISTRY.operator, ...REGISTRY.noData];
const source = file => readFileSync(join(FUNCTIONS, file), "utf8");

describe("21G.0 tenancy registry", () => {
  it("every teacher-authenticated endpoint is classified exactly once", () => {
    const teacherEndpoints = readdirSync(FUNCTIONS).filter(f => f.endsWith(".js") && /requireBuilderAuth|requireOperator|requireTeacherSession/.test(source(f))).sort();
    const all = classified();
    expect(all.length).toBe(new Set(all).size);
    expect([...all].sort()).toEqual(teacherEndpoints);
  });
  it("every class-scoped and teacher-owned endpoint carries its tenancy guard", () => {
    for (const [file, evidence] of [...Object.entries(REGISTRY.classScoped), ...Object.entries(REGISTRY.teacherOwned), ...Object.entries(REGISTRY.ownSession), ...Object.entries(REGISTRY.bagrutScoped), ...Object.entries(REGISTRY.volunteerScoped)]) {
      expect({ file, guarded: evidence.test(source(file)) }).toEqual({ file, guarded: true });
    }
  });
  it("TV: every volunteer scope resolution is followed at once by its refusal", () => {
    for (const file of Object.keys(REGISTRY.volunteerScoped).filter(f => f !== "volunteer-mfa.js")) {
      const src = source(file);
      const calls = (src.match(/await resolveVolunteerScope\(/g) || []).length;
      const guarded = (src.match(/await resolveVolunteerScope\([^;]*\);\s*if \(!scope\.ok\) return scope\.response;/g) || []).length;
      expect({ file, calls: calls > 0, guarded: guarded === calls }).toEqual({ file, calls: true, guarded: true });
    }
  });
  it("P1-B: every operator tool is gated by requireOperator, never by requireBuilderAuth directly; no other endpoint uses the gate", () => {
    for (const file of REGISTRY.operator) {
      const src = source(file);
      expect({ file, gated: /await (requireOperator|authFn)\(request/.test(src) && /require\("\.\.\/lib\/identity\/operator-gate"\)/.test(src) }).toEqual({ file, gated: true });
      expect({ file, teacherAuth: /requireBuilderAuth/.test(src) }).toEqual({ file, teacherAuth: false });
    }
    const users = readdirSync(FUNCTIONS).filter(f => f.endsWith(".js") && /requireOperator/.test(source(f))).sort();
    expect(users).toEqual([...REGISTRY.operator].sort());
  });
  it("P2-A1: the seam is the ONE teacher-session authority and delegates to requireBuilderAuth (honouring the deps injection)", () => {
    const seam = readFileSync(join(__dirname, "..", "src", "lib", "teacher-session.js"), "utf8");
    expect(seam).toMatch(/require\("\.\/builder-auth"\)/);
    expect(seam).toMatch(/\(deps\.requireBuilderAuth \|\| requireBuilderAuth\)\(request\)/);
  });
  it("P2-A1: every teacher endpoint awaits requireTeacherSession (operator tools: requireOperator); none calls requireBuilderAuth itself", () => {
    const code = file => source(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    for (const file of classified()) {
      const src = code(file);
      expect({ file, directCall: /requireBuilderAuth\s*\)?\s*\(/.test(src) }).toEqual({ file, directCall: false });
      if (REGISTRY.operator.includes(file)) continue;
      expect({ file, awaitsSeam: /await (requireTeacherSession|authFn)\(request/.test(src) && /require\("\.\.\/lib\/teacher-session"\)/.test(src) }).toEqual({ file, awaitsSeam: true });
    }
  });
  it("stateless endpoints read no stored teacher data", () => {
    const storage = /listJson\(|downloadJson[A-Za-z]*\(|mutateJson[A-Za-z]*\(|listBlobsFlat\(/;
    for (const file of REGISTRY.noData) expect({ file, reads: storage.test(source(file)) }).toEqual({ file, reads: false });
  });
});

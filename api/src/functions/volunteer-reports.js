const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEventStrict } = require("../lib/audit-log");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const { resolveVolunteerScope, readScopeStudent, NO_STORE } = require("../lib/volunteer/scope");
const { readRosterLedgers } = require("../lib/volunteer/roster");
const { readSettings } = require("../lib/volunteer/settings");
const { readActivePolicy } = require("../lib/volunteer/policy");
const { listPlaces } = require("../lib/volunteer/places");
const { readLedger, latestEvaluation, latestReflection } = require("../lib/volunteer/ledger");
const { summarizeHours } = require("../lib/volunteer/hours");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal } = require("../lib/volunteer/route-kit");

// TV8 — «تطوعي+»: the reports (docs/enterprise-volunteer-tv-plan.md §5.9). Route: /api/volunteer-reports/{action?}
//
//   GET  ?centerId=&scope=center|class[&classId=]            → { rows, counts } — each student of the scope: the hours by category, whether
//                                                               the grade's mandatory hours are complete, the waiting work, the newest
//                                                               evaluations' bands. No identity number.
//   GET  … &studentId=                                        → { sheet } — one student's printable sheet: verified sessions, placements,
//                                                               evaluations and the reflection, the same hours computation.
//   POST ministry { centerId }                                → the center's rows WITH the identity numbers (owner decision ق4). The OFFICER
//                                                               only, a second factor of the last 10 minutes, recorded in the audit log
//                                                               BEFORE a student is read: cannot be recorded → 503, no data.
// Every number is lib/volunteer/hours.js summarizeHours: the student's tab, these reports and the ministry file show ONE number.

function studentRow(s, c, policy, placeName) {
  const l = s.ledger, summary = summarizeHours(l.sessions, policy, c.gradeLevel);
  const band = e => (e && e.result ? e.result.band : null);
  const active = l.placements.filter(p => p.status === "Active");
  return {
    studentId: s.userId, studentName: s.displayName, classId: c.classId, className: c.name, gradeLevel: c.gradeLevel,
    ...(s.identityNumber !== undefined ? { identityNumber: s.identityNumber } : {}),
    summary,
    placements: active.map(p => ({ placementId: p.placementId, placeName: placeName.get(p.placeId) || "", kind: p.kind })),
    waiting: {
      student: l.sessions.filter(x => x.status === "Draft" || x.status === "NeedsCorrection").length,
      supervisor: l.sessions.filter(x => x.status === "Submitted").length,
      school: l.sessions.filter(x => x.status === "SupervisorAttested" || x.status === "SchoolUnderReview").length,
      applications: l.applications.filter(a => a.status === "Submitted" || a.status === "NeedsInformation").length
    },
    evaluations: { supervisor: band(latestEvaluation(l, "supervisor")), project: band(latestEvaluation(l, "project")), reflectionEval: band(latestEvaluation(l, "reflectionEval")) },
    reflected: Boolean(latestReflection(l))
  };
}

function countsOf(rows) {
  return {
    students: rows.length,
    complete: rows.filter(r => r.summary.mandatoryComplete).length,
    excellence: rows.filter(r => r.summary.excellence === true).length,
    withoutPlacement: rows.filter(r => !r.placements.length).length,
    waitingSchool: rows.reduce((n, r) => n + r.waiting.school, 0),
    waitingApplications: rows.reduce((n, r) => n + r.waiting.applications, 0),
    verifiedHours: Math.round(rows.reduce((n, r) => n + r.summary.totals.verifiedHours, 0) * 10) / 10
  };
}

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-reports.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const ministry = method === "POST" && action === "ministry";
    if (!ministry && !(method === "GET" && !action)) return refused(404, "NOT_FOUND");
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();

    let wanted, studentId = "";
    if (ministry) {
      const body = await bodyOf(request);
      wanted = { centerId: String(body.centerId || ""), scope: "center" };
    } else {
      const q = queryOf(request);
      wanted = { centerId: String(q.get("centerId") || ""), scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "") };
      studentId = String(q.get("studentId") || "");
      // A project's supervisor reads the project's own lists (volunteer-sessions, volunteer-evaluations), never a report of hours.
      if (wanted.scope === "project") return refused(404, "VOLUNTEER_NOT_FOUND");
    }
    const scope = await resolveVolunteerScope(auth.user, wanted, { container, nowMs, deps, ...(ministry ? { window: SENSITIVE_WINDOW_MS } : {}) });
    if (!scope.ok) return scope.response;
    const centerId = scope.center.centerId;
    const center = { centerId, label: scope.center.label, year: scope.center.year };

    if (ministry) {
      // Recorded before a student is read: who took the center's identity numbers out, and when. No value in the event.
      try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: scope.account, action: "volunteer.report.ministry", targetType: "volunteer-center", targetId: centerId, targetLabel: scope.center.label, details: { classes: scope.classes.length, identity: true } }); }
      catch { return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة." } }; }
    }
    const settings = await readSettings(container, centerId, deps);
    const policy = await readActivePolicy(container, centerId, settings, deps);
    const placeName = new Map((await listPlaces(container, centerId, deps)).map(p => [p.placeId, p.name]));

    if (studentId) {
      const member = await readScopeStudent(container, scope, studentId, deps);
      if (!member) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
      const ledger = await readLedger(container, centerId, studentId, deps);
      const summary = summarizeHours(ledger.sessions, policy, member.gradeLevel);
      const sheet = {
        studentId, studentName: String(member.student.displayName || ""), classId: member.classId, gradeLevel: member.gradeLevel, summary,
        sessions: ledger.sessions.filter(s => s.status === "Verified").map(s => ({ sessionId: s.sessionId, kind: s.kind, placeName: placeName.get(s.placeId) || "", categoryCode: s.categoryCode, date: s.date, start: s.start, end: s.end, minutes: s.minutes, description: s.description }))
          .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)),
        placements: ledger.placements.map(p => ({ placementId: p.placementId, placeName: placeName.get(p.placeId) || "", kind: p.kind, status: p.status, startedOn: p.startedOn || "", endedOn: p.endedOn || "" })),
        evaluations: { supervisor: latestEvaluation(ledger, "supervisor"), project: latestEvaluation(ledger, "project"), reflectionEval: latestEvaluation(ledger, "reflectionEval") },
        reflection: latestReflection(ledger)
      };
      return reply(200, { ok: true, via: scope.via, center, policyVersion: policy ? policy.version : null, sheet });
    }

    const classes = await readRosterLedgers(container, scope, deps, { identity: ministry });
    const rows = [];
    for (const c of classes) for (const s of c.students) rows.push(studentRow(s, c, policy, placeName));
    try { obs?.logInfo?.("volunteer.report.measured", { via: scope.via, ministry, classes: classes.length, students: rows.length }); } catch { /* a log line never changes a report */ }
    return reply(200, { ok: true, via: scope.via, center, policy: policy ? { version: policy.version, categories: policy.categories, requirements: policy.requirements } : null, counts: countsOf(rows), rows });
  } catch (e) {
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.reports.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerReports", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-reports/{action?}", handler: withObservability("volunteer-reports", handler) });
module.exports = { handler };

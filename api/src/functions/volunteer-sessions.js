const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { resolveVolunteerScope, readScopeStudent } = require("../lib/volunteer/scope");
const { readRosterLedgers } = require("../lib/volunteer/roster");
const { listPlaces } = require("../lib/volunteer/places");
const { readLedger, mutateLedger, stepSession, attestSession, findSession } = require("../lib/volunteer/ledger");
const { attestationHints } = require("../lib/volunteer/signature");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal, Refusal } = require("../lib/volunteer/route-kit");

// TV5 — «تطوعي+»: the sessions, as the school sees them (docs/enterprise-volunteer-tv-plan.md §5.5.3, §5.6, §6). Route: /api/volunteer-sessions/{action?}
//
//   GET  ?centerId=&scope=center|class|project[&classId=|&projectId=]   → { sessions } of the scope's students (a project: its sessions only)
//   GET  … &studentId=                                                   → one student's sessions and placements; for the OFFICER also each
//                                                                          place's supervisor name and phone and the hints («يستحق اتصالًا»)
//   POST step        { centerId, studentId, sessionId, version, step: hold | verify | reject | return, note }   the OFFICER
//   POST bulk-verify { centerId, items: [{ studentId, sessionId, version }] }   each through the SAME verify; one refusal stops no other
//   POST attest      { centerId, projectId, studentId, sessionId, version }      the PROJECT'S SUPERVISOR, from their account
//
// Only Verified counts, only the officer verifies, the verifier never verifies an attestation of their own account, and a place session
// needs an official placement (lib/volunteer/ledger.js stepSession). The hints are the officer's only: never in a student's answer.
const MAX_BULK = 100;

function sessionRow(s, who, placeName, officer, all) {
  const current = s.attestations.find(a => a.revisionNo === s.revisionNo) || null;
  return {
    ...who, sessionId: s.sessionId, kind: s.kind, placeId: s.placeId || "", placeName: placeName || "", projectId: s.projectId || "", categoryCode: s.categoryCode,
    date: s.date, start: s.start, end: s.end, minutes: s.minutes, description: s.description, status: s.status, version: s.version, revisionNo: s.revisionNo,
    attestation: current ? { method: current.method, supervisorName: current.supervisorName || "", at: current.at, drawn: Boolean(current.drawing) } : null,
    ...(officer ? { hints: attestationHints(s, current, all) } : {}), updatedAt: s.updatedAt
  };
}

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-sessions.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();
    const audit = deps.recordAuditEvent || recordAuditEvent;

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const q = queryOf(request);
      const scope = await resolveVolunteerScope(auth.user, { centerId: String(q.get("centerId") || ""), scope: String(q.get("scope") || ""), classId: String(q.get("classId") || ""), projectId: String(q.get("projectId") || "") }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const centerId = scope.center.centerId, officer = scope.via === "center";
      const places = await listPlaces(container, centerId, deps);
      const placeById = new Map(places.map(p => [p.placeId, p]));
      const inScope = s => scope.via !== "project" || (s.kind === "project" && s.projectId === scope.project.projectId);
      const studentId = String(q.get("studentId") || "");
      if (studentId) {
        const member = await readScopeStudent(container, scope, studentId, deps);
        if (!member) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
        const ledger = await readLedger(container, centerId, studentId, deps);
        const who = { studentId, studentName: String(member.student.displayName || ""), classId: member.classId, gradeLevel: member.gradeLevel };
        const sessions = ledger.sessions.filter(inScope).map(s => {
          const row = sessionRow(s, who, (placeById.get(s.placeId) || {}).name, officer, ledger.sessions);
          // The officer compares the drawing and the written name with the place's supervisor, and calls when in doubt (ADR 0019).
          if (officer) {
            const place = placeById.get(s.placeId);
            row.attestations = s.attestations.map(a => ({ ...a, current: a.revisionNo === s.revisionNo }));
            row.revisions = s.revisions;
            row.events = s.events;
            row.placeSupervisor = place ? { name: place.supervisorName, phone: place.supervisorPhone, hasCode: Boolean(place.code && place.code.hash) } : null;
          }
          return row;
        });
        const placements = scope.via === "project" ? [] : ledger.placements.map(p => ({ ...p, placeName: (placeById.get(p.placeId) || {}).name || "" }));
        return reply(200, { ok: true, via: scope.via, student: who, sessions, placements });
      }
      const classes = await readRosterLedgers(container, scope, deps);
      const sessions = [];
      for (const c of classes) for (const s of c.students) {
        const who = { studentId: s.userId, studentName: s.displayName, classId: c.classId, className: c.name, gradeLevel: c.gradeLevel };
        for (const x of s.ledger.sessions) if (inScope(x) && x.status !== "Draft") sessions.push(sessionRow(x, who, (placeById.get(x.placeId) || {}).name, officer, s.ledger.sessions));
      }
      sessions.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return reply(200, { ok: true, via: scope.via, sessions });
    }
    if (method !== "POST") return refused(404, "NOT_FOUND");
    const body = await bodyOf(request);
    const centerId = String(body.centerId || "");

    if (action === "attest") {
      const scope = await resolveVolunteerScope(auth.user, { centerId, scope: "project", projectId: String(body.projectId || "") }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const studentId = String(body.studentId || "");
      if (!(await readScopeStudent(container, scope, studentId, deps))) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
      const out = await mutateLedger(container, centerId, studentId, l => {
        const s = findSession(l, String(body.sessionId || ""));
        if (s.kind !== "project" || s.projectId !== scope.project.projectId) throw new Refusal("VOLUNTEER_SESSION_NOT_FOUND", 404);
        return attestSession(l, { sessionId: s.sessionId, version: Number(body.version), method: "project", accountId: scope.account, at, by: scope.account });
      });
      await audit(container, { actor: scope.account, action: "volunteer.session.project-attested", targetType: "student", targetId: studentId, details: { centerId, sessionId: out.sessionId, projectId: scope.project.projectId } });
      return reply(200, { ok: true, session: { sessionId: out.sessionId, status: out.status, version: out.version } });
    }

    const scope = await resolveVolunteerScope(auth.user, { centerId, scope: "center" }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const verifyOne = async ({ studentId, sessionId, version, step, note }) => {
      if (!(await readScopeStudent(container, scope, String(studentId || ""), deps))) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
      const out = await mutateLedger(container, centerId, String(studentId), l => stepSession(l, { sessionId: String(sessionId || ""), version: Number(version), step, actor: "officer", note, at, by: scope.account }));
      await audit(container, { actor: scope.account, action: "volunteer.session." + step, targetType: "student", targetId: String(studentId), details: { centerId, sessionId: out.sessionId, minutes: out.minutes } });
      return reply(200, { ok: true, session: { sessionId: out.sessionId, status: out.status, version: out.version } });
    };

    if (action === "step") return await verifyOne({ studentId: body.studentId, sessionId: body.sessionId, version: body.version, step: String(body.step || ""), note: body.note });

    if (action === "bulk-verify") {
      const items = Array.isArray(body.items) ? body.items.slice(0, MAX_BULK + 1) : [];
      if (!items.length || items.length > MAX_BULK) return refused(400, "VOLUNTEER_INPUT_INVALID");
      const results = [];
      for (const item of items) {
        let r;
        try { r = await verifyOne({ studentId: item && item.studentId, sessionId: item && item.sessionId, version: item && item.version, step: "verify" }); } catch (e) { r = answerRefusal(e); if (!r) throw e; }
        results.push({ studentId: String((item && item.studentId) || ""), sessionId: String((item && item.sessionId) || ""), ok: r.status === 200, code: r.jsonBody.code || "", error: r.jsonBody.error || "" });
      }
      return reply(200, { ok: true, results, verified: results.filter(r => r.ok).length });
    }

    return refused(404, "NOT_FOUND");
  } catch (e) {
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.sessions.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerSessions", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-sessions/{action?}", handler: withObservability("volunteer-sessions", handler) });
module.exports = { handler };

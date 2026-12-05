const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { resolveVolunteerScope, readScopeStudent } = require("../lib/volunteer/scope");
const { readRosterLedgers } = require("../lib/volunteer/roster");
const { readSettings, missingRequirements } = require("../lib/volunteer/settings");
const { readPlace, listPlaces, placementKind, CHECK_METHODS } = require("../lib/volunteer/places");
const { readLedger, mutateLedger, decideApplication, checkApplication, confirmPlacement, endPlacement, findApplication, findPlacement } = require("../lib/volunteer/ledger");
const { reserveSeat, releaseSeat } = require("../lib/volunteer/placements");
const { todayLocal } = require("../lib/volunteer/time");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal, Refusal } = require("../lib/volunteer/route-kit");

// TV3 — «تطوعي+»: the officer decides the students' applications and manages placements (docs/enterprise-volunteer-tv-plan.md §5.5.2, §6).
// Route: /api/volunteer-applications/{action?}. Every request is the OFFICER's: scope=center with a recent second factor.
//
//   GET  ?centerId=                                    → { applications: [...], placements: [...] } of every student of the center
//   POST decide   { centerId, studentId, applicationId, decision: approve | reject | request-info, note }
//                 approve: every active application requirement checked; a seat reserved at the place (409 place-full); an Official
//                 placement at an approved place, Provisional under the policy, otherwise 409 place-not-approved
//   POST check    { centerId, studentId, applicationId, requirementId, method, note, revoke? }
//   POST confirm  { centerId, studentId, placementId }  Provisional → Official, only once the place is approved
//   POST end      { centerId, studentId, placementId, reason }
// The student is taken only through the scope (readScopeStudent): «not yours» is the same 404 as «does not exist».
const END_REASONS = new Set(["StudentLeft", "Completed", "SchoolDecision", "Other"]);

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-applications.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();
    const audit = deps.recordAuditEvent || recordAuditEvent;
    const body = method === "POST" ? await bodyOf(request) : {};
    const centerId = method === "GET" ? String(queryOf(request).get("centerId") || "") : String(body.centerId || "");
    const scope = await resolveVolunteerScope(auth.user, { centerId, scope: "center" }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const by = scope.account;

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const [classes, places, settings] = [await readRosterLedgers(container, scope, deps), await listPlaces(container, centerId, deps), await readSettings(container, centerId, deps)];
      const placeName = new Map(places.map(p => [p.placeId, p.name]));
      const applications = [], placements = [];
      for (const c of classes) for (const s of c.students) {
        const who = { studentId: s.userId, studentName: s.displayName, classId: c.classId, className: c.name, gradeLevel: c.gradeLevel };
        for (const a of s.ledger.applications) applications.push({ ...who, ...a, placeName: placeName.get(a.placeId) || "", missing: missingRequirements(settings, "application", a.checks) });
        for (const p of s.ledger.placements) placements.push({ ...who, ...p, placeName: placeName.get(p.placeId) || "" });
      }
      applications.sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
      return reply(200, { ok: true, applications, placements, requirements: settings.requirements.filter(r => r.appliesTo === "application"), checkMethods: CHECK_METHODS });
    }
    if (method !== "POST") return refused(404, "NOT_FOUND");
    const studentId = String(body.studentId || "");
    const member = await readScopeStudent(container, scope, studentId, deps);
    if (!member) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
    const event = (name, details) => audit(container, { actor: by, action: "volunteer." + name, targetType: "student", targetId: studentId, details: { centerId, ...details } });

    if (action === "decide") {
      const decision = String(body.decision || ""), applicationId = String(body.applicationId || "");
      if (decision !== "approve") {
        const out = await mutateLedger(container, centerId, studentId, l => decideApplication(l, { applicationId, decision, note: body.note, at, by }));
        await event("application-" + (decision === "reject" ? "rejected" : "info-requested"), { applicationId });
        return reply(200, { ok: true, application: out.application });
      }
      // Approve: the application's place and requirements are read from the ledger as it is now, the seat is reserved, then the decision
      // and the placement are written in ONE ledger write; a refused ledger write releases the seat again.
      const current = findApplication(await readLedger(container, centerId, studentId, deps), applicationId);
      const settings = await readSettings(container, centerId, deps);
      const missing = missingRequirements(settings, "application", current.checks);
      if (missing.length) return refused(409, "VOLUNTEER_REQUIREMENTS_MISSING", { missing });
      const place = await readPlace(container, centerId, current.placeId, deps);
      const kind = place ? placementKind(place, settings) : null;
      if (!kind) return refused(409, "VOLUNTEER_PLACE_NOT_APPROVED");
      await reserveSeat(container, centerId, place.placeId, studentId, at);
      let out;
      try {
        out = await mutateLedger(container, centerId, studentId, l => {
          const a = findApplication(l, applicationId);
          if (a.placeId !== place.placeId) throw new Refusal("VOLUNTEER_STALE");
          return decideApplication(l, { applicationId, decision, note: body.note, placement: { kind, startedOn: todayLocal(nowMs) }, missing: missingRequirements(settings, "application", a.checks), at, by });
        });
      } catch (e) {
        if (!place.seats.includes(studentId)) await releaseSeat(container, centerId, place.placeId, studentId, at);
        throw e;
      }
      await event("application-approved", { applicationId, placeId: place.placeId, kind });
      return reply(200, { ok: true, application: out.application, placement: out.placement });
    }

    if (action === "check") {
      const settings = await readSettings(container, centerId, deps);
      const requirementId = String(body.requirementId || "");
      if (!settings.requirements.some(r => r.requirementId === requirementId && r.appliesTo === "application")) return refused(400, "VOLUNTEER_REQUIREMENT_INVALID");
      const methodKey = Object.prototype.hasOwnProperty.call(CHECK_METHODS, body.method) ? body.method : "other";
      await mutateLedger(container, centerId, studentId, l => checkApplication(l, { applicationId: String(body.applicationId || ""), requirementId, method: methodKey, note: body.note, revoke: body.revoke === true, at, by }));
      await event(body.revoke === true ? "application-check-revoked" : "application-checked", { applicationId: String(body.applicationId || ""), requirementId });
      return reply(200, { ok: true });
    }

    if (action === "confirm") {
      const placementId = String(body.placementId || "");
      const p = findPlacement(await readLedger(container, centerId, studentId, deps), placementId);
      const place = await readPlace(container, centerId, p.placeId, deps);
      if (!place || place.status !== "Approved") return refused(409, "VOLUNTEER_PLACE_NOT_APPROVED");
      const out = await mutateLedger(container, centerId, studentId, l => confirmPlacement(l, { placementId, at, by }));
      await event("placement-confirmed", { placementId });
      return reply(200, { ok: true, placement: out });
    }

    if (action === "end") {
      const placementId = String(body.placementId || ""), reason = END_REASONS.has(body.reason) ? body.reason : "Other";
      const out = await mutateLedger(container, centerId, studentId, l => endPlacement(l, { placementId, reason, endedOn: todayLocal(nowMs), at, by }));
      await releaseSeat(container, centerId, out.placeId, studentId, at);
      await event("placement-ended", { placementId, reason });
      return reply(200, { ok: true, placement: out });
    }

    return refused(404, "NOT_FOUND");
  } catch (e) {
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.applications.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerApplications", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-applications/{action?}", handler: withObservability("volunteer-applications", handler) });
module.exports = { handler };

// TV6 — «تطوعي+»: the student's own volunteering, the «تطوعي» tab of the student portal (docs/enterprise-volunteer-tv-plan.md §5.6,
// §5.11, owner decisions ق1 and ق15). Route: /api/student-volunteer/{action?}
//
//   GET                                 → { center: null } for a student whose home class is in no center (the tab is not shown), or
//                                         { center, className, gradeLevel, policy, summary, nextStep, places, applications, placements,
//                                           sessions, projects, forms, evaluations, reflection }
//   POST apply              { placeId, note }
//   POST application-step   { applicationId, step: withdraw | respond, note }
//   POST session-create     { placementId | projectId, content: { date, start, end, categoryCode, description }, idemKey, submit }
//   POST session-edit       { sessionId, version, content, submit }
//   POST session-step       { sessionId, version, step: submit | cancel }
//   POST sign               { sessionId, version, code, supervisorName, drawing }       the place's supervisor, ON THIS PHONE (ق1)
//   POST supervisor-evaluate{ placementId, code, supervisorName, answers }             the supervisor's evaluation, fixed by the same code
//   POST reflect            { answers }
//   POST self-evaluate      { projectId, answers }
//
// THE STUDENT NAMES ONLY THEIR OWN THINGS. The student is the verified subject of the hardened student session; the center is found
// from that student's HOME class by the module's one scope authority (resolveStudentVolunteer); every id the body names (a place, an
// application, a session, a project) is looked up INSIDE that center and that student's own ledger. A teacher's or an owner's token is
// not a student token: 401. A storage error is a 503, never «no center».
//
// THE CODE. Five wrong codes within an hour lock signing for THIS student at THIS place for an hour (429); a wrong code is recorded
// before the refusal is answered. The code is compared in constant time with its HMAC; it is never stored, logged or returned.
const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireActiveStudentSession } = require("../lib/student-auth");
const { recordAuditEvent } = require("../lib/audit-log");
const { resolveStudentVolunteer } = require("../lib/volunteer/scope");
const { readSettings } = require("../lib/volunteer/settings");
const { readActivePolicy } = require("../lib/volunteer/policy");
const { readActiveForm, checkAnswers, evaluationResult, MAX_REFLECTION_ANSWER } = require("../lib/volunteer/forms");
const { listPlaces, listOrgs, readPlace, studentPlaceView, placementKind, codeMatches, normalizeCode } = require("../lib/volunteer/places");
const { listProjects, readProject, isActiveMember } = require("../lib/volunteer/projects");
const ledgerLib = require("../lib/volunteer/ledger");
const { summarizeHours, nextStep } = require("../lib/volunteer/hours");
const { readLock, recordFailure, parseDrawing } = require("../lib/volunteer/signature");
const { reply, refused, unavailable, bodyOf, answerRefusal, Refusal } = require("../lib/volunteer/route-kit");

const { readLedger, mutateLedger } = ledgerLib;

/** A session as the student sees it: never the hints, never the other attestations' details, never the officer's events' authors. */
function studentSessionView(s, placeName) {
  const current = s.attestations.find(a => a.revisionNo === s.revisionNo) || null;
  const lastNote = [...s.events].reverse().find(e => e.note);
  return {
    sessionId: s.sessionId, kind: s.kind, placementId: s.placementId || "", placeId: s.placeId || "", placeName: placeName || "", projectId: s.projectId || "",
    categoryCode: s.categoryCode, date: s.date, start: s.start, end: s.end, minutes: s.minutes, description: s.description,
    status: s.status, version: s.version, revisionNo: s.revisionNo,
    attested: Boolean(current), supervisorName: current && current.supervisorName ? current.supervisorName : "",
    note: lastNote ? lastNote.note : "", updatedAt: s.updatedAt
  };
}
const evaluationView = e => (e ? { evaluationId: e.evaluationId, kind: e.kind, formVersion: e.formVersion, answers: e.answers, result: e.result || null, at: e.at, ...(e.projectId ? { projectId: e.projectId } : {}), ...(e.placementId ? { placementId: e.placementId } : {}) } : null);

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const session = await (deps.requireActiveStudentSession || requireActiveStudentSession)(request, deps);
    if (!session.ok) return { ...session.response, headers: { ...(session.response.headers || {}), "Cache-Control": "no-store" } };
    const container = deps.container || session.container, student = session.student;
    const studentId = String(session.user.sub || "");
    if (!studentId || String(student.userId || "") !== studentId) return reply(200, { ok: true, center: null });
    const home = await resolveStudentVolunteer(student, { container, deps });
    if (!home) return method === "GET" && !action ? reply(200, { ok: true, center: null }) : refused(404, "NOT_FOUND");
    const centerId = home.center.centerId, grade = home.gradeLevel, year = home.center.year;
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();
    const by = studentId;
    const audit = deps.recordAuditEvent || recordAuditEvent;
    const settings = await readSettings(container, centerId, deps);

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const [policy, places, orgs, projects, ledger] = [await readActivePolicy(container, centerId, settings, deps), await listPlaces(container, centerId, deps), await listOrgs(container, centerId, deps), await listProjects(container, centerId, deps), await readLedger(container, centerId, studentId, deps)];
      const forms = {};
      for (const kind of ["supervisor", "project", "reflection"]) forms[kind] = await readActiveForm(container, centerId, settings, kind, deps);
      const orgById = new Map(orgs.map(o => [o.orgId, o]));
      const placeById = new Map(places.map(p => [p.placeId, p]));
      const summary = summarizeHours(ledger.sessions, policy, grade);
      const mine = projects.filter(p => isActiveMember(p, studentId));
      // The places a student may apply to: open to the grade, and either approved or (under the center's policy) still in review.
      const open = places.filter(p => placementKind(p, settings) && p.minGrade <= grade).map(p => studentPlaceView(p, orgById.get(p.orgId)));
      const placements = [];
      for (const p of ledger.placements) {
        const place = placeById.get(p.placeId);
        const lock = p.status === "Active" ? await readLock(container, centerId, studentId, p.placeId, nowMs, deps) : { locked: false, lockedUntil: "" };
        placements.push({ placementId: p.placementId, placeId: p.placeId, placeName: place ? place.name : "", kind: p.kind, status: p.status, startedOn: p.startedOn || "", endedOn: p.endedOn || "", hasCode: Boolean(place && place.code && place.code.hash), signingLockedUntil: lock.lockedUntil });
      }
      return reply(200, {
        ok: true,
        center: { label: home.center.label, year }, className: home.className, gradeLevel: grade,
        policy: policy ? { version: policy.version, categories: policy.categories, requirements: policy.requirements.filter(r => r.gradeLevel === grade) } : null,
        summary, nextStep: nextStep({ policy, ledger, summary, reflectionForm: forms.reflection }),
        places: open,
        applications: ledger.applications.map(a => ({ applicationId: a.applicationId, placeId: a.placeId, placeName: (placeById.get(a.placeId) || {}).name || "", status: a.status, note: a.note, decisionNote: ([...a.events].reverse().find(e => e.note) || {}).note || "", createdAt: a.createdAt })),
        placements,
        sessions: ledger.sessions.map(s => studentSessionView(s, (placeById.get(s.placeId) || {}).name)).sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start)),
        projects: mine.map(p => ({ projectId: p.projectId, title: p.title, description: p.description, status: p.status })),
        forms,
        evaluations: {
          supervisor: evaluationView(ledgerLib.latestEvaluation(ledger, "supervisor")),
          project: mine.map(p => evaluationView(ledgerLib.latestEvaluation(ledger, "project", e => e.projectId === p.projectId))).filter(Boolean),
          reflectionEval: evaluationView(ledgerLib.latestEvaluation(ledger, "reflectionEval"))
        },
        reflection: ledgerLib.latestReflection(ledger)
      });
    }
    if (method !== "POST") return refused(404, "NOT_FOUND");
    const body = await bodyOf(request);
    const event = (name, details) => audit(container, { actor: "student:" + studentId, action: "volunteer.student." + name, targetType: "student", targetId: studentId, details: { centerId, ...details } });

    if (action === "apply") {
      const place = await readPlace(container, centerId, String(body.placeId || ""), deps);
      if (!place || !placementKind(place, settings)) return refused(409, "VOLUNTEER_PLACE_CLOSED");
      if (place.minGrade > grade) return refused(409, "VOLUNTEER_GRADE_TOO_LOW");
      if (place.seats.length >= place.capacity) return refused(409, "VOLUNTEER_PLACE_FULL");
      const out = await mutateLedger(container, centerId, studentId, l => ledgerLib.applyFor(l, { placeId: place.placeId, yearLabel: year.label, note: body.note, at, by }));
      await event("applied", { applicationId: out.applicationId, placeId: place.placeId });
      return reply(200, { ok: true, application: out });
    }
    if (action === "application-step") {
      const step = String(body.step || "");
      const out = await mutateLedger(container, centerId, studentId, l => ledgerLib.studentApplicationStep(l, { applicationId: String(body.applicationId || ""), step, note: body.note, at, by }));
      await event("application-" + step, { applicationId: out.applicationId });
      return reply(200, { ok: true, application: out });
    }

    if (action === "session-create" || action === "session-edit") {
      const policy = await readActivePolicy(container, centerId, settings, deps);
      if (!policy) return refused(409, "VOLUNTEER_NO_POLICY");
      const submit = body.submit === true;
      if (action === "session-create") {
        let target;
        if (body.projectId) {
          const project = await readProject(container, centerId, String(body.projectId), deps);
          if (!project || !isActiveMember(project, studentId)) return refused(404, "VOLUNTEER_PROJECT_NOT_FOUND");
          if (project.status !== "active") return refused(409, "VOLUNTEER_PROJECT_CLOSED");
          target = { kind: "project", project };
        } else {
          const ledger = await readLedger(container, centerId, studentId, deps);
          const placement = ledger.placements.find(p => p.placementId === String(body.placementId || "") && p.status === "Active");
          if (!placement) return refused(409, "VOLUNTEER_NO_ACTIVE_PLACEMENT");
          target = { kind: "place", placement };
        }
        const content = ledgerLib.normalizeSessionContent(body.content, { policy, year, nowMs, kind: target.kind });
        const out = await mutateLedger(container, centerId, studentId, l => ledgerLib.createSession(l, { target, content, idemKey: body.idemKey, submit, at, by }));
        if (!out.replay) await event("session-created", { sessionId: out.session.sessionId, submitted: submit });
        return reply(out.replay ? 200 : 201, { ok: true, replay: out.replay, session: studentSessionView(out.session, "") });
      }
      const current = ledgerLib.findSession(await readLedger(container, centerId, studentId, deps), String(body.sessionId || ""));
      const content = ledgerLib.normalizeSessionContent(body.content, { policy, year, nowMs, kind: current.kind });
      const out = await mutateLedger(container, centerId, studentId, l => ledgerLib.editSession(l, { sessionId: current.sessionId, version: Number(body.version), content, submit, at, by }));
      await event("session-edited", { sessionId: out.sessionId, revisionNo: out.revisionNo, submitted: submit });
      return reply(200, { ok: true, session: studentSessionView(out, "") });
    }
    if (action === "session-step") {
      const step = String(body.step || "");
      const out = await mutateLedger(container, centerId, studentId, l => ledgerLib.stepSession(l, { sessionId: String(body.sessionId || ""), version: Number(body.version), step, actor: "student", note: "", at, by }));
      await event("session-" + step, { sessionId: out.sessionId });
      return reply(200, { ok: true, session: studentSessionView(out, "") });
    }

    // The supervisor's code, typed on this phone: the place comes from the student's own session or placement, never from the body.
    const checkCode = async placeId => {
      const place = await readPlace(container, centerId, placeId, deps);
      if (!place) throw new Refusal("VOLUNTEER_PLACE_NOT_FOUND", 404);
      if (!place.code || !place.code.hash) throw new Refusal("VOLUNTEER_NO_CODE");
      const lock = await readLock(container, centerId, studentId, placeId, nowMs, deps);
      if (lock.locked) throw new Refusal("VOLUNTEER_SIGNING_LOCKED", 429);
      if (!normalizeCode(body.code)) throw new Refusal("VOLUNTEER_CODE_REQUIRED", 400);
      if (!codeMatches(place, centerId, body.code, deps.env || process.env)) {
        const failure = await recordFailure(container, centerId, studentId, placeId, nowMs);
        if (failure.justLocked) await audit(container, { actor: "student:" + studentId, action: "volunteer.signing.locked", targetType: "student", targetId: studentId, details: { centerId, placeId } });
        throw new Refusal(failure.locked ? "VOLUNTEER_SIGNING_LOCKED" : "VOLUNTEER_WRONG_CODE", failure.locked ? 429 : 403);
      }
      return place;
    };

    if (action === "sign") {
      const s = ledgerLib.findSession(await readLedger(container, centerId, studentId, deps), String(body.sessionId || ""));
      if (s.kind !== "place") return refused(409, "VOLUNTEER_NOT_SIGNABLE");
      const drawing = parseDrawing(body.drawing);
      if (drawing === null) return refused(400, "VOLUNTEER_DRAWING_INVALID");
      if (!String(body.supervisorName || "").trim()) return refused(400, "VOLUNTEER_SUPERVISOR_NAME");
      if (s.status !== "Submitted") return refused(409, "VOLUNTEER_SESSION_STATE");
      await checkCode(s.placeId);
      const out = await mutateLedger(container, centerId, studentId, l => {
        const x = ledgerLib.findSession(l, s.sessionId);
        if (x.placeId !== s.placeId) throw new Refusal("VOLUNTEER_STALE");
        return ledgerLib.attestSession(l, { sessionId: s.sessionId, version: Number(body.version), method: "code", supervisorName: body.supervisorName, drawing, at, by });
      });
      await event("session-signed", { sessionId: out.sessionId, placeId: s.placeId, drawn: Boolean(drawing) });
      return reply(200, { ok: true, session: studentSessionView(out, "") });
    }

    const evaluate = async (kind, extra, check) => {
      const form = await readActiveForm(container, centerId, settings, kind, deps);
      if (!form) throw new Refusal("VOLUNTEER_NO_FORM");
      const checked = checkAnswers(form, body.answers, kind === "reflection" ? MAX_REFLECTION_ANSWER : undefined);
      if (!checked.ok) return refused(400, "VOLUNTEER_ANSWERS_INVALID", { fields: checked.fields });
      if (check) await check();
      const record = { formId: form.formId, formVersion: form.version, answers: checked.answers, ...extra };
      const out = await mutateLedger(container, centerId, studentId, l => (kind === "reflection" ? ledgerLib.addReflection(l, record, at) : ledgerLib.addEvaluation(l, { kind, result: evaluationResult(form, checked.answers), ...record }, at)));
      await event(kind + "-saved", { id: out.evaluationId || out.reflectionId });
      return reply(200, { ok: true, saved: kind === "reflection" ? out : evaluationView(out) });
    };

    if (action === "supervisor-evaluate") {
      const ledger = await readLedger(container, centerId, studentId, deps);
      const placement = ledger.placements.find(p => p.placementId === String(body.placementId || ""));
      if (!placement) return refused(404, "VOLUNTEER_PLACEMENT_NOT_FOUND");
      const name = String(body.supervisorName || "").trim().slice(0, 80);
      if (!name) return refused(400, "VOLUNTEER_SUPERVISOR_NAME");
      return await evaluate("supervisor", { placementId: placement.placementId, placeId: placement.placeId, method: "code", supervisorName: name, by }, () => checkCode(placement.placeId));
    }
    if (action === "reflect") return await evaluate("reflection", { by });
    if (action === "self-evaluate") {
      const project = await readProject(container, centerId, String(body.projectId || ""), deps);
      if (!project || !isActiveMember(project, studentId)) return refused(404, "VOLUNTEER_PROJECT_NOT_FOUND");
      return await evaluate("project", { projectId: project.projectId, method: "self", by });
    }
    return refused(404, "NOT_FOUND");
  } catch (e) {
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logWarn?.("student.volunteer.unavailable", { reason: e && e.code ? String(e.code) : "error", action });
    return unavailable();
  }
}

app.http("studentVolunteer", { methods: ["GET", "POST"], authLevel: "anonymous", route: "student-volunteer/{action?}", handler: withObservability("student-volunteer", handler) });
module.exports = { handler };

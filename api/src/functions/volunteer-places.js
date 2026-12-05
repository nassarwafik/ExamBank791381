const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer, uploadJsonConditional } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { resolveVolunteerScope } = require("../lib/volunteer/scope");
const { readSettings, mutateSettings, newRequirementId, isRequirementId, normalizeRequirementTitle, missingRequirements, MAX_REQUIREMENTS } = require("../lib/volunteer/settings");
const {
  CATEGORIES, CHECK_METHODS, MAX_CHECKS, isOrgId, isPlaceId, orgDocName, placeDocName, newOrgId, newPlaceId, newCheckId, normalizeOrg, normalizePlace, readOrg, readPlace,
  listOrgs, listPlaces, mutatePlace, withStatus, PlaceRefused, codeHash, newCode, staffPlaceView, studentPlaceView
} = require("../lib/volunteer/places");
const { endPlacementsAt } = require("../lib/volunteer/placements");
const { todayLocal } = require("../lib/volunteer/time");
const storage = require("../lib/platform-storage");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal } = require("../lib/volunteer/route-kit");

// TV2 — «تطوعي+»: organizations, places, their requirements and the supervisor's code (docs/enterprise-volunteer-tv-plan.md §5.5.1, §5.6, §6).
// Route: /api/volunteer-places/{action?}
//
//   GET  ?centerId=&scope=center                       → { orgs, places (staff view: no code hash), requirements, allowProvisional, categories }
//   GET  ?centerId=&scope=class&classId=               → { places } as a student would see them (no contact, no phone): the homeroom teacher
//   POST save-org        { centerId, orgId?, ...fields }            create or edit an organization
//   POST save-place      { centerId, placeId?, orgId, ...fields }   create (status Submitted) or edit a place
//   POST place-step      { centerId, placeId, to, note }            a step of the place's path; Rejected / Suspended end its placements
//   POST check           { centerId, placeId, requirementId, method, note, revoke? }
//   POST issue-code      { centerId, placeId }                       → { code } shown ONCE (only a keyed hash is stored)
//   POST settings        { centerId, allowProvisional }
//   POST requirement     { centerId, requirementId?, appliesTo, title, active }
// Every POST is the OFFICER's (scope=center, a recent second factor) — the scope decides, in every access mode.

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-places.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();
    const audit = deps.recordAuditEvent || recordAuditEvent;

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const q = queryOf(request);
      const scope = await resolveVolunteerScope(auth.user, { centerId: String(q.get("centerId") || ""), scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "") }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const centerId = scope.center.centerId;
      const [orgs, places] = [await listOrgs(container, centerId, deps), await listPlaces(container, centerId, deps)];
      const orgOf = new Map(orgs.map(o => [o.orgId, o]));
      if (scope.via !== "center") return reply(200, { ok: true, places: places.filter(p => p.status === "Approved").map(p => studentPlaceView(p, orgOf.get(p.orgId))) });
      const settings = await readSettings(container, centerId, deps);
      return reply(200, { ok: true, orgs, places: places.map(p => staffPlaceView(p, orgOf.get(p.orgId))), requirements: settings.requirements, allowProvisional: settings.allowProvisional, categories: CATEGORIES, checkMethods: CHECK_METHODS });
    }
    if (method !== "POST") return refused(404, "NOT_FOUND");
    const body = await bodyOf(request);
    const scope = await resolveVolunteerScope(auth.user, { centerId: String(body.centerId || ""), scope: "center" }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const centerId = scope.center.centerId, by = scope.account;
    const event = (name, targetType, targetId, details = {}) => audit(container, { actor: by, action: "volunteer." + name, targetType, targetId, details: { centerId, ...details } });

    if (action === "save-org") {
      const n = normalizeOrg(body);
      if (!n.ok) return refused(400, n.code);
      if (body.orgId) {
        if (!isOrgId(String(body.orgId))) return refused(404, "VOLUNTEER_ORG_NOT_FOUND");
        const orgId = String(body.orgId);
        await storage.mutateJsonWithRetry(container, orgDocName(centerId, orgId), cur => {
          if (!cur || cur.orgId !== orgId) throw new PlaceRefused("VOLUNTEER_ORG_NOT_FOUND", 404);
          return { ...cur, ...n.value, updatedAt: at };
        });
        await event("org-updated", "volunteer-org", orgId);
        return reply(200, { ok: true, orgId });
      }
      const orgId = newOrgId();
      await uploadJsonConditional(container, orgDocName(centerId, orgId), { schemaVersion: 1, orgId, ...n.value, createdAt: at, createdBy: by, updatedAt: at }, null);
      await event("org-created", "volunteer-org", orgId);
      return reply(201, { ok: true, orgId });
    }

    if (action === "save-place") {
      const n = normalizePlace(body);
      if (!n.ok) return refused(400, n.code);
      const orgId = String(body.orgId || "");
      if (!(await readOrg(container, centerId, orgId, deps))) return refused(404, "VOLUNTEER_ORG_NOT_FOUND");
      if (body.placeId) {
        const placeId = String(body.placeId);
        if (!isPlaceId(placeId)) return refused(404, "VOLUNTEER_PLACE_NOT_FOUND");
        await mutatePlace(container, centerId, placeId, p => {
          if (n.value.capacity < p.seats.length) throw new PlaceRefused("VOLUNTEER_CAPACITY_INVALID", 400);
          return { ...p, ...n.value, orgId, updatedAt: at };
        });
        await event("place-updated", "volunteer-place", placeId);
        return reply(200, { ok: true, placeId });
      }
      const placeId = newPlaceId();
      const place = { schemaVersion: 1, placeId, orgId, ...n.value, status: "Submitted", checks: [], events: [{ at, by, to: "Submitted" }], seats: [], code: null, createdAt: at, createdBy: by, updatedAt: at };
      await uploadJsonConditional(container, placeDocName(centerId, placeId), place, null);
      await event("place-created", "volunteer-place", placeId);
      return reply(201, { ok: true, placeId });
    }

    if (action === "place-step") {
      const placeId = String(body.placeId || ""), to = String(body.to || ""), note = String(body.note || "");
      if (!isPlaceId(placeId)) return refused(404, "VOLUNTEER_PLACE_NOT_FOUND");
      if ((to === "Rejected" || to === "NeedsInformation" || to === "Suspended") && !note.trim()) return refused(400, "VOLUNTEER_NOTE_REQUIRED");
      const settings = await readSettings(container, centerId, deps);
      const place = await mutatePlace(container, centerId, placeId, p => {
        if (to === "Approved") {
          const missing = missingRequirements(settings, "place", p.checks);
          if (missing.length) throw Object.assign(new PlaceRefused("VOLUNTEER_REQUIREMENTS_MISSING"), { missing });
        }
        return withStatus(p, to, { at, by, note });
      });
      let ended = 0;
      if (to === "Rejected" || to === "Suspended") ended = await endPlacementsAt(container, centerId, place, to === "Rejected" ? "PlaceRejected" : "PlaceSuspended", { at, by, endedOn: todayLocal(nowMs) });
      await event("place-" + to.toLowerCase(), "volunteer-place", placeId, { ended });
      return reply(200, { ok: true, placeId, status: to, ended });
    }

    if (action === "check") {
      const placeId = String(body.placeId || ""), requirementId = String(body.requirementId || "");
      if (!isPlaceId(placeId)) return refused(404, "VOLUNTEER_PLACE_NOT_FOUND");
      const settings = await readSettings(container, centerId, deps);
      if (!settings.requirements.some(r => r.requirementId === requirementId && r.appliesTo === "place")) return refused(400, "VOLUNTEER_REQUIREMENT_INVALID");
      const methodKey = Object.prototype.hasOwnProperty.call(CHECK_METHODS, body.method) ? body.method : "other";
      await mutatePlace(container, centerId, placeId, p => {
        if (body.revoke === true) return { ...p, checks: p.checks.map(c => (c.requirementId === requirementId && !c.revokedAt ? { ...c, revokedAt: at, revokedBy: by } : c)), updatedAt: at };
        if (p.checks.some(c => c.requirementId === requirementId && !c.revokedAt)) throw new PlaceRefused("VOLUNTEER_ALREADY_CHECKED");
        if (p.checks.length >= MAX_CHECKS) throw new PlaceRefused("VOLUNTEER_REQUIREMENT_INVALID", 400);
        return { ...p, checks: [...p.checks, { checkId: newCheckId(), requirementId, method: methodKey, note: String(body.note || "").slice(0, 300), at, by }], updatedAt: at };
      });
      await event(body.revoke === true ? "place-check-revoked" : "place-checked", "volunteer-place", placeId, { requirementId });
      return reply(200, { ok: true, placeId });
    }

    if (action === "issue-code") {
      // ق1 / ADR 0029: four digits made here, shown ONCE to the officer; only the keyed hash is stored; a new code ends the old one at once.
      const placeId = String(body.placeId || "");
      if (!(await readPlace(container, centerId, placeId, deps))) return refused(404, "VOLUNTEER_PLACE_NOT_FOUND");
      const code = newCode();
      let version = 0;
      const place = await mutatePlace(container, centerId, placeId, p => {
        version = ((p.code && p.code.version) || 0) + 1;
        return { ...p, code: { hash: codeHash(centerId, placeId, code, deps.env || process.env), issuedAt: at, issuedBy: by, version }, updatedAt: at };
      });
      await event("place-code-issued", "volunteer-place", placeId, { version });   // never the code
      return reply(200, { ok: true, placeId, code, placeName: place.name, version });
    }

    if (action === "settings") {
      if (typeof body.allowProvisional !== "boolean") return refused(400, "VOLUNTEER_INPUT_INVALID");
      await mutateSettings(container, centerId, s => ({ ...s, allowProvisional: body.allowProvisional, updatedAt: at }));
      await event("settings-changed", "volunteer-center", centerId, { allowProvisional: body.allowProvisional });
      return reply(200, { ok: true, allowProvisional: body.allowProvisional });
    }

    if (action === "requirement") {
      const title = normalizeRequirementTitle(body.title), appliesTo = body.appliesTo === "application" ? "application" : body.appliesTo === "place" ? "place" : "";
      if (!title || !appliesTo) return refused(400, "VOLUNTEER_REQUIREMENT_INVALID");
      const requirementId = body.requirementId ? String(body.requirementId) : newRequirementId();
      if (!isRequirementId(requirementId)) return refused(400, "VOLUNTEER_REQUIREMENT_INVALID");
      await mutateSettings(container, centerId, s => {
        const exists = s.requirements.some(r => r.requirementId === requirementId);
        if (body.requirementId && !exists) throw new PlaceRefused("VOLUNTEER_REQUIREMENT_INVALID", 404);
        if (!exists && s.requirements.length >= MAX_REQUIREMENTS) throw new PlaceRefused("VOLUNTEER_REQUIREMENT_INVALID", 409);
        const requirements = exists
          ? s.requirements.map(r => (r.requirementId === requirementId ? { ...r, title, active: body.active !== false } : r))
          : [...s.requirements, { requirementId, appliesTo, title, active: body.active !== false, createdAt: at, createdBy: by }];
        return { ...s, requirements, updatedAt: at };
      });
      await event("requirement-saved", "volunteer-center", centerId, { requirementId, appliesTo });
      return reply(200, { ok: true, requirementId });
    }

    return refused(404, "NOT_FOUND");
  } catch (e) {
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.places.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerPlaces", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-places/{action?}", handler: withObservability("volunteer-places", handler) });
module.exports = { handler };

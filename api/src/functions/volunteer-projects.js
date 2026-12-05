const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer, uploadJsonConditional } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { readTeacherAccount, listTeacherAccounts } = require("../lib/identity/teacher-accounts");
const { resolveVolunteerScope, readScopeStudent, readScopeRoster } = require("../lib/volunteer/scope");
const { isOfficerAccountId } = require("../lib/volunteer/centers");
const { MAX_MEMBERS, projectDocName, newProjectId, listProjects, normalizeProjectInput, mutateProject, readProject } = require("../lib/volunteer/projects");
const { reply, refused, unavailable, queryOf, bodyOf, answerRefusal, Refusal } = require("../lib/volunteer/route-kit");

// TV7 — «تطوعي+»: group projects (docs/enterprise-volunteer-tv-plan.md §5.5.4). Route: /api/volunteer-projects/{action?}
//
//   GET  ?centerId=&scope=center                     → { projects } with their members' names, and { supervisors }: the console
//                                                       teachers of the center's school who may supervise a project (the officer)
//   GET  ?centerId=&scope=project&projectId=         → { project } with its members (the project's supervisor)
//   POST create         { centerId, title, description, supervisorId }
//   POST update         { centerId, projectId, title, description, supervisorId }
//   POST add-members    { centerId, projectId, studentIds }   students of the center's classes only
//   POST remove-member  { centerId, projectId, studentId }    kept with removedAt (history is never deleted)
//   POST close          { centerId, projectId }               a closed project keeps its sessions, accepts no new ones
// The supervisor is an active console teacher account OF THE CENTER'S SCHOOL and never an officer of the center (who attests is not
// who verifies).

/** A console teacher account of the center's school, not suspended: who may supervise one of its projects. */
const eligibleSupervisor = (account, center) => Boolean(account && isOfficerAccountId(String(account.accountId || "")) && account.schoolId === center.schoolId && account.status !== "suspended");

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-projects.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const at = new Date(nowMs).toISOString();
    const audit = deps.recordAuditEvent || recordAuditEvent;

    if (method === "GET") {
      if (action) return refused(404, "NOT_FOUND");
      const q = queryOf(request);
      const scope = await resolveVolunteerScope(auth.user, { centerId: String(q.get("centerId") || ""), scope: String(q.get("scope") || ""), projectId: String(q.get("projectId") || "") }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      if (scope.via === "class") return refused(404, "NOT_FOUND");
      const roster = await readScopeRoster(container, scope.via === "center" ? scope : scope, deps);
      const nameOf = new Map(roster.flatMap(c => c.students.map(s => [s.userId, { name: s.displayName, className: c.name }])));
      const view = async p => {
        const sup = await readTeacherAccount(container, p.supervisorId);
        return { ...p, supervisorName: String((sup && sup.displayName) || ""), members: p.members.map(m => ({ ...m, studentName: (nameOf.get(m.userId) || {}).name || "", className: (nameOf.get(m.userId) || {}).className || "" })) };
      };
      if (scope.via === "project") return reply(200, { ok: true, project: await view(scope.project) });
      const projects = [];
      for (const p of await listProjects(container, scope.center.centerId, deps)) projects.push(await view(p));
      const officers = new Set(scope.center.officers.map(o => o.accountId));
      const supervisors = (await listTeacherAccounts(container)).filter(a => eligibleSupervisor(a, scope.center) && !officers.has(a.accountId))
        .map(a => ({ accountId: a.accountId, displayName: String(a.displayName || a.username || "") })).sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
      return reply(200, { ok: true, projects, supervisors });
    }
    if (method !== "POST") return refused(404, "NOT_FOUND");
    const body = await bodyOf(request);
    const scope = await resolveVolunteerScope(auth.user, { centerId: String(body.centerId || ""), scope: "center" }, { container, nowMs, deps });
    if (!scope.ok) return scope.response;
    const centerId = scope.center.centerId, by = scope.account;
    const event = (name, projectId, details = {}) => audit(container, { actor: by, action: "volunteer.project." + name, targetType: "volunteer-project", targetId: projectId, details: { centerId, ...details } });
    const checkSupervisor = async id => {
      if (!isOfficerAccountId(id) || scope.center.officers.some(o => o.accountId === id) || !eligibleSupervisor(await readTeacherAccount(container, id), scope.center)) throw new Refusal("VOLUNTEER_SUPERVISOR_INVALID", 400);
    };

    if (action === "create" || action === "update") {
      const n = normalizeProjectInput(body);
      if (!n.title) return refused(400, "VOLUNTEER_INPUT_INVALID");
      const supervisorId = String(body.supervisorId || "");
      await checkSupervisor(supervisorId);
      if (action === "create") {
        const projectId = newProjectId();
        await uploadJsonConditional(container, projectDocName(centerId, projectId), { schemaVersion: 1, projectId, ...n, yearLabel: scope.center.year.label, supervisorId, status: "active", members: [], createdAt: at, createdBy: by, updatedAt: at }, null);
        await event("created", projectId, { supervisorId });
        return reply(201, { ok: true, projectId });
      }
      const projectId = String(body.projectId || "");
      await mutateProject(container, centerId, projectId, p => ({ ...p, ...n, supervisorId, updatedAt: at }));
      await event("updated", projectId, { supervisorId });
      return reply(200, { ok: true, projectId });
    }

    const projectId = String(body.projectId || "");
    if (!(await readProject(container, centerId, projectId, deps))) return refused(404, "VOLUNTEER_PROJECT_NOT_FOUND");

    if (action === "add-members") {
      const ids = [...new Set((Array.isArray(body.studentIds) ? body.studentIds : []).map(String))].slice(0, MAX_MEMBERS);
      if (!ids.length) return refused(400, "VOLUNTEER_INPUT_INVALID");
      for (const id of ids) if (!(await readScopeStudent(container, scope, id, deps))) return refused(404, "VOLUNTEER_STUDENT_NOT_IN_CENTER");
      await mutateProject(container, centerId, projectId, p => {
        if (p.status !== "active") throw new Refusal("VOLUNTEER_PROJECT_CLOSED");
        const members = [...p.members];
        for (const id of ids) {
          const i = members.findIndex(m => m.userId === id && !m.removedAt);
          if (i < 0) members.push({ userId: id, addedAt: at, addedBy: by });
        }
        if (members.filter(m => !m.removedAt).length > MAX_MEMBERS) throw new Refusal("VOLUNTEER_INPUT_INVALID", 400);
        return { ...p, members, updatedAt: at };
      });
      await event("members-added", projectId, { count: ids.length });
      return reply(200, { ok: true, projectId });
    }
    if (action === "remove-member") {
      const studentId = String(body.studentId || "");
      await mutateProject(container, centerId, projectId, p => ({ ...p, members: p.members.map(m => (m.userId === studentId && !m.removedAt ? { ...m, removedAt: at, removedBy: by } : m)), updatedAt: at }));
      await event("member-removed", projectId, { studentId });
      return reply(200, { ok: true, projectId });
    }
    if (action === "close") {
      await mutateProject(container, centerId, projectId, p => ({ ...p, status: "closed", closedAt: at, closedBy: by, updatedAt: at }));
      await event("closed", projectId);
      return reply(200, { ok: true, projectId });
    }
    return refused(404, "NOT_FOUND");
  } catch (e) {
    if (e && e.code === "PROJECT_NOT_FOUND") return refused(404, "VOLUNTEER_PROJECT_NOT_FOUND");
    const answer = answerRefusal(e);
    if (answer) return answer;
    obs?.logError?.("volunteer.projects.error", e, { action });
    return unavailable();
  }
}

app.http("volunteerProjects", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-projects/{action?}", handler: withObservability("volunteer-projects", handler) });
module.exports = { handler };

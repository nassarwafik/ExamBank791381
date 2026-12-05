const crypto = require("crypto");
const storage = require("../platform-storage");
const { isSafeId, cleanText } = require("../roster-input");
const { centerDataPrefix, isOfficerAccountId } = require("./centers");

// TV7 — «تطوعي+»: GROUP PROJECTS (docs/enterprise-volunteer-tv-plan.md §5.5.4; ADR 0010 of the standalone app).
//
//   platform/volunteer/data/<centerId>/projects/<vg_16hex>.json
//   { schemaVersion: 1, projectId, title, description, yearLabel, supervisorId (a console teacher account), status: "active" | "closed",
//     members: [{ userId, addedAt, addedBy, removedAt?, removedBy? }], createdAt, createdBy, updatedAt }
//
// The supervisor is a teacher of Tadris+ who attests the members' project sessions from their own account. The officer, who verifies,
// creates the project and is never offered as its supervisor (the person who attests is not the person who verifies). A removed member
// is kept with `removedAt` (history is never deleted). A closed project keeps its sessions and accepts no new ones.

const PROJECT_ID_RE = /^vg_[a-f0-9]{16}$/;
const MAX_MEMBERS = 60, MAX_TITLE = 120, MAX_DESCRIPTION = 600;
const isProjectId = id => typeof id === "string" && PROJECT_ID_RE.test(id);
const projectDocName = (centerId, projectId) => { if (!isProjectId(projectId)) throw new Error("Invalid project id."); return centerDataPrefix(centerId) + "projects/" + projectId + ".json"; };
const projectsPrefix = centerId => centerDataPrefix(centerId) + "projects/";
const newProjectId = () => "vg_" + crypto.randomBytes(8).toString("hex");

function validProject(doc, projectId) {
  if (!doc || typeof doc !== "object" || doc.schemaVersion !== 1 || doc.projectId !== projectId || !isProjectId(projectId)) return false;
  if (typeof doc.title !== "string" || !doc.title || !["active", "closed"].includes(doc.status) || !isOfficerAccountId(doc.supervisorId)) return false;
  return Array.isArray(doc.members) && doc.members.every(m => m && isSafeId(m.userId));
}
async function readProject(container, centerId, projectId, deps = {}) {
  if (!isProjectId(projectId)) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, projectDocName(centerId, projectId));
  return validProject(doc, projectId) ? doc : null;
}
async function listProjects(container, centerId, deps = {}) {
  const docs = await (deps.listJson || storage.listJson)(container, projectsPrefix(centerId));
  return docs.filter(d => d && validProject(d, d.projectId)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}
const activeMemberIds = project => project.members.filter(m => !m.removedAt).map(m => m.userId);
const isActiveMember = (project, userId) => project.members.some(m => m.userId === userId && !m.removedAt);

function normalizeProjectInput(input) {
  const title = cleanText(input && input.title).slice(0, MAX_TITLE);
  const description = cleanText(input && input.description).slice(0, MAX_DESCRIPTION);
  return { title, description };
}

function mutateProject(container, centerId, projectId, mutate) {
  return storage.mutateJsonWithRetry(container, projectDocName(centerId, projectId), current => {
    if (!validProject(current, projectId)) { const e = new Error("PROJECT_NOT_FOUND"); e.code = "PROJECT_NOT_FOUND"; throw e; }
    return mutate(current);
  });
}

module.exports = { PROJECT_ID_RE, MAX_MEMBERS, isProjectId, projectDocName, projectsPrefix, newProjectId, validProject, readProject, listProjects, activeMemberIds, isActiveMember, normalizeProjectInput, mutateProject };

const storage = require("../platform-storage");
const { isSafeId } = require("../roster-input");
const { dataPrefix, settingsName } = require("./rulesets");

// BGR40 — «بجروتي+»: the OWNER downloads a COPY of a layer before deleting it (docs/enterprise-bagrut-bgr-plan.md §54; route
// functions/owner-bagrut.js «GET export»: owner session, recent step-up, recorded in the owner audit BEFORE it is served).
//
// The copy holds what the deletion would ERASE and a person can read again later (cohort-delete.js erasableFolders):
//   { schema: "tadris.bagrut.export/1", exportedAt, cohort: { cohortId, label, graduationYear, schoolId, status, archivedAt },
//     settings, ruleSets: [<rule set document> …], snapshots: [<snapshot document> …],
//     reviews: [<a student's review requests document, BGR57> …], materials: [<the learning materials sent to a student, BGR58> …],
//     students: [{ studentId, displayName, rev, plan, grades, estimate, updatedAt }], unreadable: [<"students/s101" …>] }
// NEVER in it: an identity number, a sign-in code or a password (only the student's display name is read from the student document),
// the staff note and the interventions log (never in an owner report either, BGR7 / BGR34), and the import batches (the raw rows of an
// imported file; what they changed is in the records and the change log). The change log is not in it: the deletion keeps it (D17).
// A document this code cannot read is never silently dropped: its name inside the layer's folder is listed under `unreadable`.
// Nothing here writes or deletes.

const EXPORT_SCHEMA = "tadris.bagrut.export/1";
const USER_PREFIX = "platform/users/";

/** The documents directly in `folder` (never a deeper name), in name order. */
async function folderDocs(container, folder) {
  const names = (await storage.listBlobNames(container, folder))
    .filter(n => n.startsWith(folder) && n.endsWith(".json") && !n.slice(folder.length).includes("/")).sort();
  const docs = await storage.downloadManyJson(container, names);
  return names.map((name, i) => ({ id: name.slice(folder.length, -".json".length), doc: docs[i] }));
}

/** A stored student record of this layer, understood with certainty; null otherwise. */
function readableRecord(doc, cohortId, studentId) {
  return Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.cohortId === cohortId && doc.studentId === studentId
    && Number.isInteger(doc.rev) && doc.plan && typeof doc.plan === "object" && doc.grades && typeof doc.grades === "object" && !Array.isArray(doc.grades));
}

/** The student's display name — the only field read from the student document. */
const displayNameOf = (user, studentId) => (user && user.role === "student" && String(user.userId || "") === studentId && typeof user.displayName === "string" ? user.displayName : "");

async function buildCohortExport(container, cohort, { nowMs }) {
  const cohortId = cohort.cohortId;
  const students = [], unreadable = [];
  const records = [];
  for (const x of await folderDocs(container, dataPrefix(cohortId) + "students/")) {
    if (isSafeId(x.id)) records.push(x); else unreadable.push("students/" + x.id);
  }
  const users = await storage.mapConcurrent(records, storage.getReadConcurrency(), x => storage.downloadJsonOrNull(container, USER_PREFIX + x.id + ".json"));
  records.forEach(({ id, doc }, i) => {
    if (!readableRecord(doc, cohortId, id)) { unreadable.push("students/" + id); return; }
    students.push({ studentId: id, displayName: displayNameOf(users[i], id), rev: doc.rev, plan: doc.plan, grades: doc.grades, estimate: doc.estimate ?? null, updatedAt: doc.updatedAt || null });
  });
  const kept = async folder => {
    const out = [];
    for (const { id, doc } of await folderDocs(container, dataPrefix(cohortId) + folder + "/")) {
      if (doc && typeof doc === "object" && !Array.isArray(doc)) out.push(doc); else unreadable.push(folder + "/" + id);
    }
    return out;
  };
  const ruleSets = await kept("rulesets"), snapshots = await kept("snapshots"), reviews = await kept("reviews"), materials = await kept("materials");
  const settings = await storage.downloadJsonOrNull(container, settingsName(cohortId));
  return {
    schema: EXPORT_SCHEMA, exportedAt: new Date(nowMs).toISOString(),
    cohort: { cohortId, label: cohort.label, graduationYear: cohort.graduationYear, schoolId: cohort.schoolId || null, status: cohort.status, archivedAt: cohort.archivedAt || null },
    settings: settings || null, ruleSets, snapshots, reviews, materials, students, unreadable
  };
}

module.exports = { EXPORT_SCHEMA, buildCohortExport };

const storage = require("../platform-storage");
const { COHORT_PREFIX, HOMEROOM_PREFIX, cohortDocName, isCohortId, validCohort, principalsOf, subjectTeachersOf } = require("./cohorts");
const { dataPrefix, settingsName } = require("./rulesets");
const { importsPrefix } = require("./import");

// BGR9 — «بجروتي+»: the OWNER deletes an EMPTY layer (docs/enterprise-bagrut-bgr-plan.md §23; route functions/owner-bagrut.js
// «delete-cohort»: owner session, recent step-up, the layer's name typed again, recorded in the owner audit BEFORE it happens).
//
// A layer can be deleted only when it has NO homeroom class and NO coordinator: nobody but the owner can then reach it. The deletion is
// done in three steps, each of them safe to repeat:
//   1. MARK — the cohort document turns to status "deleting" (a conditional write, refused if a homeroom or a coordinator came back).
//      Every reader of the module treats a cohort that is not "active" as ABSENT (cohorts.js validCohort): from this instant no route
//      reads or writes the layer, and nothing can be added to it.
//   2. ERASE — the layer's working documents: its student records, its rule sets, its settings, its import batches, and any homeroom
//      pointer that still names it. Each folder is listed and each name checked against the folder before it is deleted.
//   3. The cohort document LAST. Until then the layer is listed to the owner as «لم يكتمل حذفها», and the same request finishes it.
//
// KEPT, always: the layer's CHANGE documents and their «void» marks (the change log of every grade — audit records, D17: 400 days,
// never deleted by the platform; api/tests/audit-retention-p9b3.test.js) and the owner audit. The ERASED folders are listed below, by
// the helpers of the modules that own them; the change log has no helper here, so no name of it can reach a delete.
// No class, student or teacher-account document is touched: the students stay in their classes, the teachers keep their accounts.

const DELETING = "deleting";
class CohortDeleteError extends Error { constructor(code) { super(code); this.code = code; } }

/** The folders of a layer's WORKING documents, the only ones the deletion lists (the change log is not among them). */
// BGR57: … and the students' review requests; their audit events stay. BGR58: … and the learning materials sent to them.
// BGR31: the layer's kept snapshots (counts only) go with it.
const erasableFolders = cohortId => [dataPrefix(cohortId) + "students/", dataPrefix(cohortId) + "rulesets/", importsPrefix(cohortId), dataPrefix(cohortId) + "snapshots/", dataPrefix(cohortId) + "reviews/", dataPrefix(cohortId) + "materials/"];

/** A cohort whose deletion started and did not finish: the same shape as a cohort, status "deleting". */
const isDeletingCohort = (doc, id) => Boolean(doc && doc.status === DELETING && validCohort({ ...doc, status: "active" }, id));

/** { cohort, deleting } for an active cohort or one whose deletion did not finish; null otherwise (absent, or not understood). */
async function readCohortForDeletion(container, id) {
  if (!isCohortId(id)) return null;
  const doc = await storage.downloadJsonOrNull(container, cohortDocName(id));
  if (validCohort(doc, id)) return { cohort: doc, deleting: false };
  return isDeletingCohort(doc, id) ? { cohort: doc, deleting: true } : null;
}

/** The layers whose deletion did not finish (the owner sees them and finishes them). */
async function listUnfinishedDeletions(container) {
  const docs = await storage.listJson(container, COHORT_PREFIX);
  return docs.filter(d => d && isDeletingCohort(d, d.cohortId)).map(d => ({ cohortId: d.cohortId, label: d.label, graduationYear: d.graduationYear }))
    .sort((a, b) => a.graduationYear - b.graduationYear || a.cohortId.localeCompare(b.cohortId));
}

/** Step 1 — refused (BAGRUT_COHORT_NOT_EMPTY) when a homeroom, a coordinator or (BGR35) a principal is listed; a cohort already marked stays marked. */
async function markDeleting(container, id, { iso, actor }) {
  return storage.mutateJsonWithRetry(container, cohortDocName(id), current => {
    if (isDeletingCohort(current, id)) return current;
    if (!validCohort(current, id)) throw new CohortDeleteError("COHORT_NOT_FOUND");
    if (current.homerooms.length || current.coordinators.length || principalsOf(current).length || subjectTeachersOf(current).length) throw new CohortDeleteError("BAGRUT_COHORT_NOT_EMPTY");
    return { ...current, status: DELETING, deletingAt: iso, deletingBy: actor, updatedAt: iso };
  });
}

/** Steps 2 and 3. → the counts erased. Repeatable: a document already gone is simply not found again. */
async function eraseCohort(container, id) {
  if (!isCohortId(id)) throw new CohortDeleteError("COHORT_NOT_FOUND");
  const marked = await storage.downloadJsonOrNull(container, cohortDocName(id));
  if (!marked) throw new CohortDeleteError("COHORT_NOT_FOUND");                          // finished meanwhile by another request
  if (!isDeletingCohort(marked, id)) throw new CohortDeleteError("COHORT_NOT_MARKED");   // never erase a layer that is still in use
  const [students, ruleSets, imports, snapshots, reviews, materials] = erasableFolders(id);
  const erased = { students: 0, ruleSets: 0, imports: 0, snapshots: 0, reviews: 0, materials: 0, settings: 0, pointers: 0 };
  for (const [folder, key] of [[students, "students"], [ruleSets, "ruleSets"], [imports, "imports"], [snapshots, "snapshots"], [reviews, "reviews"], [materials, "materials"]]) {
    for (const name of await storage.listBlobNames(container, folder)) {
      if (!name.startsWith(folder) || name.slice(folder.length).includes("/")) continue;   // only the folder's own documents
      await storage.deleteBlob(container, name);
      erased[key]++;
    }
  }
  const settings = settingsName(id);
  if (await storage.downloadJsonOrNull(container, settings)) { await storage.deleteBlob(container, settings); erased.settings = 1; }
  for (const name of await storage.listBlobNames(container, HOMEROOM_PREFIX)) {
    const pointer = await storage.downloadJsonOrNull(container, name);
    if (pointer && pointer.cohortId === id) { await storage.deleteBlob(container, name); erased.pointers++; }
  }
  await storage.deleteBlob(container, cohortDocName(id));
  return erased;
}

module.exports = { CohortDeleteError, DELETING, erasableFolders, isDeletingCohort, readCohortForDeletion, listUnfinishedDeletions, markDeleting, eraseCohort };

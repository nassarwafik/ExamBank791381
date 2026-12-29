// Phase S.2 — READ COST of «الصفوف والطلاب» (roster, classes list, student profile, pending-grading guard) without a new
// authority. Each of these reads still lists and reads the AUTHORITATIVE documents — the user documents decide membership
// (class-membership), the class documents the list, the assignment and submission documents the profile and the guard. The
// roster index (classroom.studentIds) and the class-assignment index are NOT used for any of them: the first is a display
// count that never decides membership, the second covers published assignments only (an assignment archived after its
// publication can still hold work awaiting the teacher, which the guard must see).
//
// What changes is the DOWNLOAD cost: one shared ETag-verified document cache (etag-doc-cache, 21H.4). A document is reused
// only when the listing reports the same ETag RIGHT NOW, so any change by any writer is downloaded again and nothing can be
// stale; a hit is a fresh parsed object. A teacher moving between classes, opening profiles or refreshing the page no longer
// re-downloads every user / class / assignment / submission document that did not change. The listings are still made on
// every request.
// Phase R-3 — the Reports Center (api/src/functions/reports.js) reads its users / classes / assignments / submissions listings
// through the same cache, under the same rule (authoritative documents, ETag-verified reuse, listings on every request).
// Phase H1-1 (PF-06) — so do assignment results (and its reminders), assignment progress and item analysis, through listJsonCached
// below (docs/enterprise-h1-1-teacher-reads-cache.md). Membership is still decided by class-membership on the user documents.
const { createDocCache, loadJsonDocs, loadJsonEntries, listEntries } = require("./etag-doc-cache");

const CLASSES_STUDENTS_DOC_CACHE = createDocCache();

/** The documents under `prefix`, in listing order (listJson's contract), through the shared cache. */
async function loadDocs(container, prefix) {
  return (await loadJsonDocs(container, prefix, CLASSES_STUDENTS_DOC_CACHE)).docs;
}

/**
 * Phase H1-1 (PF-06) — listJson's EXACT contract through the shared cache: the documents under `prefix` in listing order, a stored
 * falsy value skipped as listJson skips it. For the teacher reads that used the plain listJson (assignment results and reminders,
 * assignment progress, item analysis, the roster's published-assignment scan): the listing still runs on every call and decides
 * what is read; a kept copy is reused only when that listing reports its ETag right now; a failing listing or download fails the
 * call as before (no kept copy is served in its place).
 */
async function listJsonCached(container, prefix) {
  return (await loadDocs(container, prefix)).filter(value => value);
}

/** The documents of the given listing entries ({ name, etag }), aligned with them (null when deleted meanwhile). */
async function loadEntries(container, entries) {
  return (await loadJsonEntries(container, entries, CLASSES_STUDENTS_DOC_CACHE)).docs;
}

module.exports = { CLASSES_STUDENTS_DOC_CACHE, loadDocs, listJsonCached, loadEntries, listEntries };

const storage = require("../platform-storage");
const { BAGRUT_PREFIX, isCohortId } = require("./cohorts");

// BGR31 — «بجروتي+»: the layer's state on a school day, KEPT, so a trend can be read (docs/enterprise-bagrut-bgr-plan.md §45).
//
//   platform/bagrut/data/<cohortId>/snapshots/<YYYY-MM-DD>.json
//   { schemaVersion: 1, cohortId, day, takenAt, takenBy, ruleSetId,
//     totals: { students, byStatus: { eligible, missing, at_risk, impossible, needs_decision, other } },
//     classes: [{ classId, students, byStatus }] }
//
// COUNTS ONLY: no student id, no name, no grade, no identity number, no class name (the scope's names are read live). The day is the
// SCHOOL's (lib/bagrut/clock.js); one snapshot per day — taking it again the same day replaces it with the state of that moment.
// The layer coordinator takes it (an archived layer takes none: it is a write); the layer reads every class, a homeroom teacher her
// class only. Erased with the layer (lib/bagrut/cohort-delete.js). A document that is not understood is left out of the trend and
// counted, never guessed.
const STATUS_KEYS = ["eligible", "missing", "at_risk", "impossible", "needs_decision", "other"];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SNAPSHOTS = 400;

const snapshotsPrefix = cohortId => { if (!isCohortId(cohortId)) throw new Error("Invalid cohort id."); return BAGRUT_PREFIX + "data/" + cohortId + "/snapshots/"; };
const snapshotName = (cohortId, day) => { if (!DAY_RE.test(String(day))) throw new Error("Invalid day."); return snapshotsPrefix(cohortId) + day + ".json"; };

const count = v => Number.isInteger(v) && v >= 0;
const counts = byStatus => Object.fromEntries(STATUS_KEYS.map(k => [k, count(byStatus && byStatus[k]) ? byStatus[k] : 0]));
const validCounts = row => Boolean(row) && count(row.students) && Boolean(row.byStatus) && STATUS_KEYS.every(k => count(row.byStatus[k]));

/** The snapshot of a layer report (lib/bagrut/report.js scopeReport): its counts, nothing else. */
function snapshotOf(report, { cohortId, day, iso, actor, ruleSetId }) {
  return {
    schemaVersion: 1, cohortId, day, takenAt: iso, takenBy: actor, ruleSetId: ruleSetId || null,
    totals: { students: report.totals.students, byStatus: counts(report.totals.byStatus) },
    classes: report.classes.map(k => ({ classId: k.classId, students: k.students, byStatus: counts(k.byStatus) }))
  };
}

function validSnapshot(doc, cohortId, day) {
  return Boolean(doc) && doc.schemaVersion === 1 && doc.cohortId === cohortId && doc.day === day && DAY_RE.test(doc.day) && validCounts(doc.totals)
    && Array.isArray(doc.classes) && doc.classes.every(k => k && typeof k.classId === "string" && validCounts(k));
}

async function saveSnapshot(container, snapshot) {
  await storage.uploadJson(container, snapshotName(snapshot.cohortId, snapshot.day), snapshot);
}

/**
 * The trend, oldest day first (the last MAX_SNAPSHOTS days kept). `classIds`: null — the layer (totals and every class); a list — those
 * classes only, and the totals are THEIR sum (a homeroom teacher never reads another class's numbers, not even inside a total).
 */
async function readTrend(container, cohortId, classIds = null) {
  const prefix = snapshotsPrefix(cohortId);
  const names = (await storage.listBlobNames(container, prefix))
    .filter(n => n.startsWith(prefix) && DAY_RE.test(n.slice(prefix.length, -".json".length)) && n.endsWith(".json"))
    .sort().slice(-MAX_SNAPSHOTS);
  const docs = await storage.downloadManyJson(container, names);
  const days = [];
  let unreadable = 0;
  docs.forEach((doc, i) => {
    const day = names[i].slice(prefix.length, -".json".length);
    if (!validSnapshot(doc, cohortId, day)) { unreadable++; return; }
    if (classIds === null) { days.push({ day, takenAt: String(doc.takenAt || ""), totals: doc.totals, classes: doc.classes }); return; }
    const classes = doc.classes.filter(k => classIds.includes(k.classId));
    if (!classes.length) return;   // the class was not in the layer that day
    const totals = { students: 0, byStatus: counts({}) };
    for (const k of classes) { totals.students += k.students; for (const s of STATUS_KEYS) totals.byStatus[s] += k.byStatus[s]; }
    days.push({ day, takenAt: String(doc.takenAt || ""), totals, classes });
  });
  return { days, unreadable };
}

module.exports = { STATUS_KEYS, MAX_SNAPSHOTS, snapshotsPrefix, snapshotName, snapshotOf, validSnapshot, saveSnapshot, readTrend };

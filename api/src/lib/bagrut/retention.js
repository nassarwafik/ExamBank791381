const storage = require("../platform-storage");
const { BAGRUT_PREFIX } = require("./cohorts");

// BGR38 — «بجروتي+»: how long the OWNER keeps an archived layer before it is DUE for deletion (docs/enterprise-bagrut-bgr-plan.md §52,
// the §46.5 owner-decision item). A tool for the owner, nothing more:
//
//   platform/bagrut/retention.json   { schemaVersion: 1, rev, keepYears: 1..15 | null, updatedAt, updatedBy }
//
//   - absent, or keepYears null: no layer is ever «due» (the default);
//   - a layer is due when it is ARCHIVED and `keepYears` years have passed since its archivedAt. «Due» is a label on the owner's card:
//     NOTHING here deletes anything, and nothing runs on a schedule. The owner deletes a due layer himself, through the existing
//     deletion (functions/owner-bagrut.js «delete-cohort», BGR9: an empty layer, its name typed again, recorded before it happens),
//     which keeps the layer's change log and the owner audit (AGENTS.md §10: no deletion of old data without the owner's approval;
//     audit records at least 400 days, never deleted automatically).
//   - a document this code cannot read is reported as such, and no layer is then due (the safe side: a label never appears by error).

const RETENTION_NAME = BAGRUT_PREFIX + "retention.json";
const MIN_YEARS = 1, MAX_YEARS = 15;

class RetentionError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

const validKeepYears = v => v === null || (Number.isInteger(v) && v >= MIN_YEARS && v <= MAX_YEARS);
const validRetention = doc => Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && Number.isInteger(doc.rev) && doc.rev >= 0 && validKeepYears(doc.keepYears));

/** → { rev, keepYears } (the default { rev: 0, keepYears: null } while never set), or null when the stored document is not understood. */
async function readRetention(container, deps = {}) {
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, RETENTION_NAME);
  if (doc === null || doc === undefined) return { rev: 0, keepYears: null };
  return validRetention(doc) ? { rev: doc.rev, keepYears: doc.keepYears } : null;
}

/** The moment an archived layer becomes due (ISO), or null: not archived, no period, or an archive date this code cannot read. */
function dueAt(cohort, keepYears) {
  if (keepYears === null || keepYears === undefined || cohort.status !== "archived" || typeof cohort.archivedAt !== "string") return null;
  const at = new Date(cohort.archivedAt);
  if (Number.isNaN(at.getTime())) return null;
  at.setUTCFullYear(at.getUTCFullYear() + keepYears);
  return at.toISOString();
}
const isDue = (cohort, keepYears, nowMs) => { const at = dueAt(cohort, keepYears); return at !== null && nowMs >= Date.parse(at); };

/** The owner sets the period (compare-and-set on `expectedRev`). Writes the retention document only. */
async function setRetention(container, { keepYears, expectedRev, actor, nowMs }) {
  if (!validKeepYears(keepYears)) throw new RetentionError(400, "BAGRUT_RETENTION_INVALID");
  return storage.mutateJsonWithRetry(container, RETENTION_NAME, current => {
    const base = current === null || current === undefined ? { schemaVersion: 1, rev: 0, keepYears: null } : current;
    if (!validRetention(base)) throw new RetentionError(503, "BAGRUT_RETENTION_UNREADABLE");
    if (base.rev !== expectedRev) throw new RetentionError(409, "BAGRUT_STALE");
    return { schemaVersion: 1, rev: base.rev + 1, keepYears, updatedAt: new Date(nowMs).toISOString(), updatedBy: actor };
  });
}

module.exports = { RETENTION_NAME, MIN_YEARS, MAX_YEARS, RetentionError, validKeepYears, readRetention, dueAt, isDue, setRetention };

// B4 (docs/enterprise-student-device-data-b4.md) — the name of a learner's visited marks, for the Learning Reader's first load
// (visitedPages.ts). No import and no hashing here, and nothing else imports this module, so the Reader's first-load graph carries
// no digest code (its gzip budget): the opaque owner is computed by the page that opens the Reader (deviceData.ts → StudentReader).
// deviceData.ts writes the same name for the sign-out and the housekeeping; a test pins the two equal.

export const VISITED_PREFIX = "eb.learning.visited.v2:";

/**
 * The visited marks of ONE learner (opaque owner, the reader's scope) in one course ("" without either). The course is in clear:
 * the value lists that course's page ids in clear anyway (§2 of the record: not encryption), so a digest of it would hide nothing.
 */
export const visitedKey = (owner: string, courseId: string): string => (owner && courseId ? VISITED_PREFIX + owner + ":" + courseId : "");

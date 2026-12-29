// PR-15 — DRY-RUN INVENTORY of identity left behind by students deleted BEFORE PR-15 (docs/enterprise-pr15-deleted-student-data.md §6).
// READ ONLY: it lists and reads, and never writes, deletes or creates a record. It counts, for students whose user document no longer
// exists, the documents that the PR-15 removal would change (the same rules: deleted-student-identity.js), and returns COUNTS ONLY —
// never a name, an identity number or a student id. Applying the removal to that existing data is a separate decision of the owner
// (AGENTS.md §10: no automatic storage migration); nothing here applies it.
const { listBlobNames, downloadJsonOrNull } = require("./platform-storage");
const { RECORD_PREFIX, withoutSubmissionIdentity, withoutSessionIdentity, withoutFeedIdentity } = require("./deleted-student-identity");

const USER_PREFIX = "platform/users/";
const SUBMISSION_PREFIX = "platform/submissions/";
const FEED_PREFIX = "platform/feed/";
const LIVE_SESSION_PREFIX = "platform/games/live-challenge-sessions/";
const NOW = "1970-01-01T00:00:00.000Z";   // the clean rules need a time; nothing is written, so any fixed value does
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);

async function inventoryDeletedStudentIdentity(container, deps = {}) {
  const list = deps.listBlobNames || listBlobNames, dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const read = async name => { try { return { doc: await dl(container, name) }; } catch (e) { if (e instanceof SyntaxError) return { unreadable: true }; throw e; } };
  const existing = new Set((await list(container, USER_PREFIX)).map(n => n.slice(USER_PREFIX.length, -".json".length)));
  const orphans = new Set();
  const out = {
    users: existing.size,
    pendingRemovalRecords: (await list(container, RECORD_PREFIX)).length,
    submissions: { ofDeletedStudents: 0, withIdentity: 0, alreadyRemoved: 0, unreadable: 0 },
    feedPosts: { ofDeletedStudents: 0, withIdentity: 0, alreadyRemoved: 0, unreadable: 0 },
    liveSessions: { scanned: 0, withDeletedStudentName: 0, entriesWithName: 0, unreadable: 0 },
    deletedStudentsWithLeftovers: 0
  };
  for (const name of (await list(container, SUBMISSION_PREFIX)).sort()) {
    const parts = name.slice(SUBMISSION_PREFIX.length).split("/");
    if (parts.length !== 2 || !parts[1].endsWith(".json")) continue;
    const studentId = parts[1].slice(0, -".json".length);
    if (existing.has(studentId)) continue;
    out.submissions.ofDeletedStudents++;
    const r = await read(name);
    if (r.unreadable) { out.submissions.unreadable++; continue; }
    if (withoutSubmissionIdentity(r.doc, studentId, NOW)) { out.submissions.withIdentity++; orphans.add(studentId); }
    else if (isObject(r.doc)) out.submissions.alreadyRemoved++;
  }
  for (const name of (await list(container, FEED_PREFIX)).sort()) {
    if (name.slice(FEED_PREFIX.length).split("/").length !== 2) continue;
    const r = await read(name);
    if (r.unreadable) { out.feedPosts.unreadable++; continue; }
    const studentId = isObject(r.doc) ? String(r.doc.studentId || "") : "";
    if (!studentId || existing.has(studentId)) continue;
    out.feedPosts.ofDeletedStudents++;
    if (withoutFeedIdentity(r.doc, studentId, NOW)) { out.feedPosts.withIdentity++; orphans.add(studentId); }
    else out.feedPosts.alreadyRemoved++;
  }
  for (const name of (await list(container, LIVE_SESSION_PREFIX)).sort()) {
    if (name.slice(LIVE_SESSION_PREFIX.length).split("/").length !== 1) continue;
    out.liveSessions.scanned++;
    const r = await read(name);
    if (r.unreadable) { out.liveSessions.unreadable++; continue; }
    const players = isObject(r.doc) && Array.isArray(r.doc.participants) ? r.doc.participants : [];
    let named = 0;
    for (const p of players) {
      const studentId = isObject(p) ? String(p.studentId || "") : "";
      if (!studentId || existing.has(studentId)) continue;
      if (withoutSessionIdentity({ participants: [p] }, studentId)) { named++; orphans.add(studentId); }
    }
    if (named) { out.liveSessions.withDeletedStudentName++; out.liveSessions.entriesWithName += named; }
  }
  out.deletedStudentsWithLeftovers = orphans.size;
  return out;
}

module.exports = { inventoryDeletedStudentIdentity };

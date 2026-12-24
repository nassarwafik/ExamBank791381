// Phase 6D — NON-MESSAGE student notification events (the unified bell's second source; messages are NOT here).
//
// Direct messages and class announcements keep their own canonical storage (message-store.js) and their own Phase 5D
// read markers (message-read-state.js) — they are never copied into this store, so a message has exactly ONE unread
// authority. This store holds only events that have no other stream: an assignment was published, a deadline was
// extended, a module was published, a teacher reviewed / reacted / wrote a note.
//
// STORAGE — append-only, one blob per event, immutable but for one mark (`withdrawn: true`, BGR58: what it announced was taken back; the
// blob and its position stay, it is only shown no more), TWO narrow scopes (never a fan-out of one class event into N
// student blobs):
//   platform/notifications/class/<classId>/<eventId>.json      one event for a whole class (read by its current members)
//   platform/notifications/student/<studentId>/<eventId>.json  one event for ONE student only
//   platform/notifications/read-state/<studentId>.json         that student's event read state (see READ STATE)
// An event id is a SEQUENCED publication position of its stream, exactly like a message (message-store.createMessage):
// the create-only write (If-None-Match:"*") of the blob for position p is the commit AND the ordering authority, so a
// later-published event always has a larger position, and a forged id from another stream never validates (the id's
// digest is bound to the stream prefix).
//
// EVENT DOCUMENT — { schemaVersion, eventId, type, scope, createdAt (server), dedupeKey, ...safe fields of the type }.
// Only routing/presentation metadata: assignment id/title, course/module ids (titles are resolved from the registry at
// read time), achievement postId + reaction, a truncated teacher-note preview, the student's OWN review flags and
// percentage. Never exam questions, answers, tokens, another student's data or internal paths.
//
// RECORDING IS SECONDARY. Producers call recordEventSafely AFTER their authoritative mutation committed and only when
// that commit really changed student-facing state. A storage failure here is logged (type + scope only) and swallowed:
// it can never roll back or fail the educational action. IDEMPOTENCY: each producer derives a deterministic dedupeKey
// from the committed transition (e.g. the assignment id + the committed updatedAt); before publishing, the newest
// DEDUPE_WINDOW events of the stream are checked for that key, so a retried event write (e.g. an ambiguous network
// failure after the create) never publishes the same transition twice. A no-op request (nothing changed) never reaches
// the store at all.
//
// READ STATE — per student, per stream: { through, read[] } of stream POSITIONS. position <= through → read; a
// position listed in read[] → read; everything else → unread. Acknowledging event p adds exactly p (never a newer or an
// older unread event); contiguous read positions directly above `through` are compacted into it. A GET never writes.
const { PUSH_EVENT_TYPES, pushForEvent } = require("./event-push");
const { notifyWithTimeout } = require("./push-notify");
const crypto = require("crypto");
const { downloadManyJson, downloadJsonOrNull, mutateJsonWithRetry, getReadConcurrency } = require("./platform-storage");
const { isSafeId, createMessage, messagePosition } = require("./message-store");
const { listStreamIds } = require("./message-read-state");

const EVENT_PREFIX = "platform/notifications/";
const EVENT_TYPES = Object.freeze([
  "assignment_published", "assignment_deadline_extended", "assignment_reopened", "assignment_retry_granted",
  "attempt_time_extended", "learning_module_published", "assignment_reviewed", "teacher_reaction", "teacher_note",
  "assignment_reminder",   // Phase 21G.7 — the teacher's «تذكير» to a student who has not submitted yet (personal)
  "assignment_returned",   // Tadris+ TU3 — «أُرجعت مهمتك للتعديل» (tutoring class, personal)
  "lesson_reminder",       // Tadris+ TU7 — «حصتك بعد قليل», about an hour before a planned lesson (tutoring class, personal)
  "lesson_changed",        // Tadris+ TU11 — «أُلغيت حصة» / «تغيّر موعد حصة» (and, for a series, «و n حصص بعدها»), personal
  // Phase PN1 — the student's project notices (lib/project-tracker/project-notices.js), personal
  "project_reminder",      // «تذكير بمشروعك»: progress, what is left per track, the exam form (weekly, or the teacher's «ذكّر»)
  "project_form_submitted",// «سلّمت استمارتك»: the form handed in, the project's mark released
  "project_completed",     // «مبارك! أنهيت مشروعك»: the teacher approved the form — the form's mark and the project's mark
  "bagrut_material"        // BGR58 — «مادة لامتحانك»: the teacher sent a learning material for a Bagrut paper (personal, inside the platform only)
]);
// Which scope each type may be stored in (a class-wide deadline extension is class scope; a per-student one is personal).
const TYPE_SCOPES = Object.freeze({
  assignment_published: ["class"],
  assignment_deadline_extended: ["class", "student"],
  assignment_reopened: ["student"],
  assignment_retry_granted: ["student"],
  attempt_time_extended: ["student"],
  learning_module_published: ["class"],
  assignment_reviewed: ["student"],
  teacher_reaction: ["student"],
  teacher_note: ["student"],
  assignment_reminder: ["student"],
  assignment_returned: ["student"],
  lesson_reminder: ["student"],
  lesson_changed: ["student"],
  project_reminder: ["student"],
  project_form_submitted: ["student"],
  project_completed: ["student"],
  bagrut_material: ["student"]
});
const REACTION_IDS = Object.freeze(["heart", "clap", "cheer", "fire"]);
const DEDUPE_WINDOW = 20;
const NOTE_PREVIEW_LENGTH = 120;
const TITLE_LENGTH = 200;
const MAX_READ_SET = 500;
const MAX_CLASS_STATES = 20;

// Control characters (C0 + DEL) become spaces; whitespace collapses; never cuts a surrogate pair.
const isControl = ch => { const c = ch.codePointAt(0); return c < 32 || c === 127; };
const cleanText = (value, max) => {
  const chars = Array.from(Array.from(String(value == null ? "" : value)).map(ch => (isControl(ch) ? " " : ch)).join("").replace(/\s+/g, " ").trim());
  return chars.length > max ? chars.slice(0, max - 1).join("").trimEnd() + "…" : chars.join("");
};
const cleanIso = value => { const t = Date.parse(String(value || "")); return Number.isFinite(t) ? new Date(t).toISOString() : ""; };
const cleanInt = value => { const n = Number(value); return Number.isInteger(n) && n >= 0 ? n : 0; };
// RF1 — an ABSENT mark (null / undefined / "") stays null: Number(null) is 0, and a withheld or missing mark must never read as «0».
const cleanScore = value => { if (value === null || value === undefined || value === "") return null; const n = Number(value); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };

function classEventPrefix(classId) {
  if (!isSafeId(classId)) throw new Error("Unsafe class id.");
  return EVENT_PREFIX + "class/" + classId + "/";
}
function studentEventPrefix(studentId) {
  if (!isSafeId(studentId)) throw new Error("Unsafe student id.");
  return EVENT_PREFIX + "student/" + studentId + "/";
}
function eventReadStateName(studentId) {
  if (!isSafeId(studentId)) throw new Error("Unsafe student id.");
  return EVENT_PREFIX + "read-state/" + studentId + ".json";
}

/**
 * The type's SAFE fields, from a producer's input or a stored document (the same whitelist both ways). Returns null
 * for an unknown type or a missing required reference — such a document is never stored and never projected.
 */
function eventFields(type, src) {
  const s = src && typeof src === "object" ? src : {};
  const assignment = () => {
    const assignmentId = String(s.assignmentId || "");
    return isSafeId(assignmentId) ? { assignmentId, assignmentTitle: cleanText(s.assignmentTitle, TITLE_LENGTH) } : null;
  };
  switch (type) {
    case "assignment_published":
    case "assignment_retry_granted":
    case "assignment_returned":
      return assignment();
    case "assignment_deadline_extended":
    case "assignment_reopened":
    case "assignment_reminder": {
      const a = assignment();
      return a && { ...a, dueAt: cleanIso(s.dueAt) };
    }
    case "attempt_time_extended": {
      const a = assignment();
      return a && { ...a, attemptNumber: cleanInt(s.attemptNumber) };
    }
    case "assignment_reviewed": {
      const a = assignment();
      if (!a) return null;
      const pct = Number(s.percentage);
      return { ...a, attemptNumber: cleanInt(s.attemptNumber), becameFinal: s.becameFinal === true, scoreChanged: s.scoreChanged === true, feedbackChanged: s.feedbackChanged === true, finalized: s.finalized === true, percentage: Number.isFinite(pct) && s.finalized === true ? Math.round(pct * 100) / 100 : null, ...(s.automatic === true ? { automatic: true } : {}),
        // FEATURE-004 — the UPDATED grade («أصبحت علامتك 89/100») rides the same idempotent event when the grade changed or became
        // final; a feedback-only review carries no score. Sanitised numbers only; never another student's data.
        score: (s.scoreChanged === true || s.becameFinal === true) ? cleanScore(s.score) : null, totalMarks: cleanScore(s.totalMarks) };
    }
    case "learning_module_published": {
      const courseId = String(s.courseId || ""), moduleId = String(s.moduleId || "");
      return isSafeId(courseId) && isSafeId(moduleId) ? { courseId, moduleId } : null;
    }
    case "teacher_reaction": {
      const postId = String(s.postId || ""), reaction = String(s.reaction || "");
      return isSafeId(postId) && REACTION_IDS.includes(reaction) ? { postId, reaction } : null;
    }
    case "teacher_note": {
      const postId = String(s.postId || ""), notePreview = cleanText(s.notePreview, NOTE_PREVIEW_LENGTH);
      return isSafeId(postId) && notePreview ? { postId, notePreview } : null;
    }
    case "lesson_reminder": {
      // Tadris+ TU7 — identifiers and the time it was sent for; the bell shows the CURRENT lesson (title, time), re-read at projection.
      const classId = String(s.classId || ""), lessonId = String(s.lessonId || "");
      return isSafeId(classId) && isSafeId(lessonId) ? { classId, lessonId, scheduledAt: cleanIso(s.scheduledAt) } : null;
    }
    case "lesson_changed": {
      // Tadris+ TU11 — what changed (cancelled | moved), the lesson (the first one for a series) and the NEW time for a move; `count` is
      // how many later lessons of the series changed with it (0 for one lesson). The bell re-reads the lesson at projection.
      const classId = String(s.classId || ""), lessonId = String(s.lessonId || ""), change = String(s.change || "");
      const count = Number.isInteger(s.count) && s.count >= 0 && s.count <= 15 ? s.count : 0;
      return isSafeId(classId) && isSafeId(lessonId) && (change === "cancelled" || change === "moved") ? { classId, lessonId, change, scheduledAt: cleanIso(s.scheduledAt), count } : null;
    }
    case "project_reminder":
    case "project_form_submitted":
    case "project_completed":
      return projectFields(type, s);
    case "bagrut_material": {
      // BGR58 — identifiers only (never the teacher's line): the title, and whether it is still open to the student, are read at projection.
      const classId = String(s.classId || ""), courseId = String(s.courseId || ""), moduleIds = (Array.isArray(s.moduleIds) ? s.moduleIds : []).map(String);
      return isSafeId(classId) && isSafeId(courseId) && moduleIds.length <= 100 && moduleIds.every(isSafeId) ? { classId, courseId, moduleIds } : null;
    }
    default:
      return null;
  }
}

// Phase PN1 — the project notices: identifiers, the student's OWN numbers and the titles of the stages still to do (the class's own
// stage titles). Never another student's data, never an answer or a key. A mark exists only on the two notices sent after the
// hand-in (submitted / completed); a reminder carries none.
const PROJECT_FORM_STATES = ["none", "not_started", "draft", "returned", "closed", "handed_in"];
const cleanPct = value => { const n = Number(value); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0; };
function projectFields(type, s) {
  const projectCode = String(s.projectCode || ""), classId = String(s.classId || "");
  if (!isSafeId(projectCode) || !isSafeId(classId)) return null;
  const base = { projectCode, classId };
  if (type === "project_reminder") {
    const formState = PROJECT_FORM_STATES.includes(s.formState) ? s.formState : "none";
    const tracks = (Array.isArray(s.tracks) ? s.tracks : []).slice(0, 4).filter(t => t && isSafeId(String(t.trackId || ""))).map(t => ({
      trackId: String(t.trackId), title: cleanText(t.title, 60), progress: cleanPct(t.progress), missing: cleanInt(t.missing),
      titles: (Array.isArray(t.titles) ? t.titles : []).slice(0, 5).map(x => cleanText(x, TITLE_LENGTH)).filter(Boolean)
    }));
    return { ...base, source: s.source === "teacher" ? "teacher" : "weekly", overallProgress: cleanPct(s.overallProgress), formState, answered: cleanInt(s.answered), total: cleanInt(s.total), tracks };
  }
  if (type === "project_form_submitted") return { ...base, grade: cleanScore(s.grade), remaining: cleanInt(s.remaining) };
  // The approval it congratulates (PN1 mutation follow-up): the bell shows it only while THAT approval stands.
  return { ...base, formMark: cleanScore(s.formMark), formOutOf: cleanScore(s.formOutOf), grade: cleanScore(s.grade), remaining: cleanInt(s.remaining), approvedAt: cleanIso(s.approvedAt) };
}

/** A stored event document, validated for THIS stream (`scope`, and the id it is stored under); else null. */
function normalizeStoredEvent(doc, scope, eventId) {
  if (!doc || typeof doc !== "object") return null;
  const type = String(doc.type || "");
  if (!EVENT_TYPES.includes(type) || doc.scope !== scope || !TYPE_SCOPES[type].includes(scope)) return null;
  if (String(doc.eventId || "") !== eventId || doc.withdrawn === true) return null;   // BGR58: taken back (withdrawEventSafely)
  const fields = eventFields(type, doc);
  if (!fields) return null;
  return { eventId, type, scope, createdAt: cleanIso(doc.createdAt), ...fields };
}

/** Stable hash of a dedupe key (the stored key never carries raw ids beyond what the event already holds). */
function dedupeHash(key) { return crypto.createHash("sha256").update("notification-dedupe\n" + String(key)).digest("hex").slice(0, 32); }

/**
 * Publish ONE event. `target` = { scope: "class", classId } | { scope: "student", studentId }. `dedupeKey` identifies the
 * committed transition. Returns { recorded: boolean, eventId?, duplicate? }. Throws on storage failure (use
 * recordEventSafely from producers).
 */
async function recordEvent(container, { scope, classId, studentId, type, dedupeKey, data }, deps = {}) {
  if (!EVENT_TYPES.includes(type) || !TYPE_SCOPES[type].includes(scope)) throw new Error("Invalid notification event type/scope.");
  const prefix = scope === "class" ? classEventPrefix(String(classId || "")) : studentEventPrefix(String(studentId || ""));
  const fields = eventFields(type, data);
  if (!fields) throw new Error("Invalid notification event data.");
  const key = dedupeHash(String(dedupeKey || ""));
  if (!dedupeKey) throw new Error("Missing notification dedupe key.");
  // Idempotency: the same committed transition already published (a retried write) → nothing new.
  const many = deps.downloadManyJson || downloadManyJson;
  const recent = (await listStreamIds(container, prefix, deps)).reverse().slice(0, DEDUPE_WINDOW);
  if (recent.length) {
    const docs = await many(container, recent.map(id => prefix + id + ".json"), getReadConcurrency());
    if (docs.some(d => d && d.dedupeKey === key)) return { recorded: false, duplicate: true };
  }
  const doc = await createMessage(container, prefix, (eventId, createdAt) => ({ schemaVersion: 1, eventId, type, scope, createdAt, dedupeKey: key, ...fields }), deps);
  return { recorded: true, eventId: doc.eventId };
}

/**
 * The producers' entry point: never throws, never fails the caller's educational action. A failure is logged with the
 * event type and scope only (no ids, titles, notes or answers).
 */
async function recordEventSafely(container, event, deps = {}, obs = null) {
  const rec = deps.recordNotificationEvent || recordEvent;
  try {
    const result = await rec(container, event, deps);
    // D4 (item 8) — a NEWLY recorded assignment event also reaches the student's device (generic text, visibility re-checked,
    // bounded in time, never thrown; push off → no I/O). A duplicate (already recorded) never pushes twice.
    if (result && result.recorded && PUSH_EVENT_TYPES.includes(event && event.type)) {
      const push = deps.pushForEvent || pushForEvent;
      await notifyWithTimeout(push(container, event, deps, obs));
    }
    return result;
  } catch (e) {
    try { obs?.logWarn?.("notification.event.failed", { type: String(event && event.type || ""), scope: String(event && event.scope || ""), errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* logging is best-effort */ }
    return { recorded: false, failed: true };
  }
}

const WITHDRAW_SCAN = 200;
/**
 * BGR58 — what a PERSONAL event announced was taken back: the event recorded under `dedupeKey` is marked, and no longer shown or counted.
 * Looked for among the WITHDRAW_SCAN newest events of the student's stream. Secondary, like recording: never throws → true when it is marked.
 */
async function withdrawEventSafely(container, { studentId, dedupeKey }, deps = {}, obs = null) {
  try {
    const prefix = studentEventPrefix(String(studentId || "")), key = dedupeHash(String(dedupeKey || ""));
    const names = (await listStreamIds(container, prefix, deps)).reverse().slice(0, WITHDRAW_SCAN).map(id => prefix + id + ".json");
    const docs = await (deps.downloadManyJson || downloadManyJson)(container, names, getReadConcurrency());
    const found = names.filter((_, i) => docs[i] && docs[i].dedupeKey === key);
    for (const name of found) await (deps.mutateJsonWithRetry || mutateJsonWithRetry)(container, name, current => { if (!current) throw new Error("The event is gone."); return { ...current, withdrawn: true }; });
    return found.length > 0;
  } catch (e) {
    try { obs?.logWarn?.("notification.event.withdraw-failed", { errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* logging is best-effort */ }
    return false;
  }
}

// ── READ STATE ────────────────────────────────────────────────────────────────────────────────────────────────────
function normalizeStreamState(raw) {
  const through = raw && Number.isInteger(raw.through) && raw.through > 0 ? raw.through : 0;
  const read = raw && Array.isArray(raw.read) ? Array.from(new Set(raw.read.filter(p => Number.isInteger(p) && p > through))).sort((a, b) => a - b) : [];
  return { through, read };
}
/** { personal: {through, read[]}, classes: { <classId>: {through, read[]} } } — missing/malformed → nothing read. */
function normalizeEventReadState(doc) {
  const classes = {};
  const raw = doc && typeof doc === "object" && doc.classes && typeof doc.classes === "object" ? doc.classes : {};
  for (const [classId, state] of Object.entries(raw)) if (isSafeId(classId)) classes[classId] = normalizeStreamState(state);
  return { personal: normalizeStreamState(doc && doc.personal), classes };
}
function isPositionRead(state, position) {
  return !!state && position >= 1 && (position <= state.through || state.read.includes(position));
}
/** Add ONE position (monotonic), compacting a contiguous run above `through`. Returns { state, changed }. */
function acknowledgePosition(state, position) {
  const s = normalizeStreamState(state);
  if (isPositionRead(s, position)) return { state: s, changed: false };
  const read = new Set(s.read); read.add(position);
  let through = s.through;
  while (read.has(through + 1)) { read.delete(through + 1); through += 1; }
  const list = Array.from(read).sort((a, b) => a - b);
  if (list.length > MAX_READ_SET) throw Object.assign(new Error("Too many individually acknowledged events."), { httpStatus: 409 });
  return { state: { through, read: list }, changed: true };
}
async function loadEventReadState(container, studentId, deps = {}) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  return normalizeEventReadState(await dl(container, eventReadStateName(studentId)));
}
/** CAS-acknowledge one position of one of THIS student's streams (`stream` = "personal" | a class id). */
async function markEventPositionRead(container, studentId, stream, position, deps = {}) {
  const mut = deps.mutateJsonWithRetry || mutateJsonWithRetry;
  let result = null;
  await mut(container, eventReadStateName(studentId), current => {
    const state = normalizeEventReadState(current);
    const before = stream === "personal" ? state.personal : (state.classes[stream] || { through: 0, read: [] });
    const { state: next, changed } = acknowledgePosition(before, position);
    if (stream === "personal") state.personal = next; else state.classes[stream] = next;
    // Bounded document: keep the current class plus the most recently written others.
    const ids = Object.keys(state.classes);
    if (ids.length > MAX_CLASS_STATES) for (const id of ids.filter(id => id !== stream).slice(0, ids.length - MAX_CLASS_STATES)) delete state.classes[id];
    result = { changed, state };
    return { schemaVersion: 1, studentId, personal: state.personal, classes: state.classes, updatedAt: new Date().toISOString() };
  });
  return result;
}

/** Stream position of an event id under `prefix` (>= 1), or 0 when it is not a canonical event id of that stream. */
function eventPosition(eventId, prefix) {
  const p = messagePosition(String(eventId || ""), prefix);
  return p >= 1 ? p : 0;
}

/** Download a bounded batch of event docs of one stream (ids newest first). */
async function loadEventDocs(container, prefix, ids, deps = {}) {
  const many = deps.downloadManyJson || downloadManyJson;
  return ids.length ? many(container, ids.map(id => prefix + id + ".json"), getReadConcurrency()) : [];
}

module.exports = {
  EVENT_PREFIX, EVENT_TYPES, TYPE_SCOPES, REACTION_IDS, DEDUPE_WINDOW, NOTE_PREVIEW_LENGTH, MAX_READ_SET,
  classEventPrefix, studentEventPrefix, eventReadStateName, eventFields, normalizeStoredEvent, dedupeHash,
  recordEvent, recordEventSafely, withdrawEventSafely,
  normalizeEventReadState, isPositionRead, acknowledgePosition, loadEventReadState, markEventPositionRead, eventPosition, loadEventDocs
};

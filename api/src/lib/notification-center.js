// Phase 6D — the student's UNIFIED in-app notification center: a READ-ONLY projection that merges
//   • the student's MESSAGE notifications — teacher messages of their own direct thread + the CURRENT class's
//     announcements — from message-store + the Phase 5D markers (lib/student-notifications.js; unchanged authority), and
//   • the NON-MESSAGE events of lib/notification-events.js — the student's personal stream + the CURRENT class's stream.
// Counts are reported separately and combined: `messages` (the ✉️ badge — message unread only, exactly Phase 5D's
// summary), `events` (non-message unread) and `bell` (🔔 = messages + events, capped at 99+). Nothing here writes.
//
// VISIBILITY is re-validated at READ time (an old event never outlives the state that made it visible):
//   • class events exist only for the student's CURRENT, non-archived class (an archived class exposes none);
//   • an assignment event is shown only while that assignment is PUBLISHED in the student's current class (a draft /
//     archived / deleted assignment silently drops out — its title is never shown and it never counts unread);
//   • a module event is shown only while the module is still published for the class (classCanSeeLearningModule); its
//     titles come from the canonical registry at read time, so a module hidden again never leaks its title;
//   • personal events belong to this student alone (the stream is keyed by the persisted student id); a personal
//     ASSIGNMENT event is re-validated exactly like a class one (published, in the student's CURRENT class — so a student
//     who moved class stops seeing it); recognition events (reaction / note) are the post owner's own.
// A class event created before the student's account existed, or older than CLASS_UNREAD_WINDOW_DAYS, never counts as
// unread (a student moved into a class does not inherit its whole history as "new"); it may still appear as read.
//
// COST per poll (?view=unread): the Phase 5D message summary (2 listings + unread candidates) + 1 read-state doc +
// 2 event-stream listings + the UNREAD candidates of each stream classified newest first in batches of EVENT_BATCH,
// stopping once the visible count is past 99 (typical: a handful) — hidden events never stop the scan early, the hard
// safety bound is EVENT_SCAN_LIMIT classified docs per stream — + one assignment doc per DISTINCT assignment among the
// classified candidates (cached per request). The preview (?view=notifications) scans newest first until CENTER_LIMIT
// visible events per stream, same hard bound. No user/class/assignment scan. BGR58: + the course-access reads of each classified bagrut_material.
const { resultsReleased } = require("./results-release");
const { downloadJsonOrNull } = require("./platform-storage");
const { listStreamIds, combineCounts, UNREAD_DISPLAY_CAP } = require("./message-read-state");
const { classCanSeeLearningModule } = require("./class-learning-materials");
const { offersCourse } = require("./student-classes");
const { isTutoringClass } = require("./class-type");
const { isLessonDocument, lessonBlobName, lessonChangeStillTrue } = require("./tutoring-lessons");
const registry = require("./learning-materials-registry");
const { isSupportedProject, getProjectMeta, getStorageNamespace } = require("./project-tracker/registry");   // Phase PN1
const { classHasProject } = require("./project-tracker/class-programs");
const { classCourseDecision } = require("./access/course-access");   // BGR58
const { normalizeClassStatus } = require("./class-lifecycle");
const { recentNotifications, studentStreams, loadStreamMarkers, unreadSummary } = require("./student-notifications");
const { studentSharedStreams } = require("./shared-conversations");   // Tadris+ P11-B
const { classEventPrefix, studentEventPrefix, normalizeStoredEvent, loadEventReadState, isPositionRead, eventPosition, loadEventDocs } = require("./notification-events");

// The bell preview: the newest CENTER_LIMIT VISIBLE unified notifications (product decision: 10).
const CENTER_LIMIT = 10;
// Hard safety bound on event documents CLASSIFIED per stream per request. Hidden / no-longer-valid events do NOT consume
// the visible-result budget (the preview keeps scanning older events until it has CENTER_LIMIT visible ones; a count
// keeps scanning until it is past the 99 display cap) — this bound only stops a pathological history from turning a
// poll into an all-history read. Read events are skipped without a download when counting.
const EVENT_SCAN_LIMIT = 1000;
const EVENT_BATCH = 20;
const CLASS_UNREAD_WINDOW_DAYS = 30;
const AP = "platform/assignments/";

/** The public, browser-facing id of an event: "c-<eventId>" (current-class stream) or "s-<eventId>" (personal). */
function publicEventId(scope, eventId) { return (scope === "class" ? "c-" : "s-") + eventId; }
function parsePublicEventId(value) {
  const v = String(value || "");
  if (v.startsWith("c-")) return { scope: "class", eventId: v.slice(2) };
  if (v.startsWith("s-")) return { scope: "student", eventId: v.slice(2) };
  return null;
}

/**
 * Everything a request needs, derived ONLY from the persisted student + their current class document (never from the
 * request). `classroom` may be null (no class) — then there are no class events and no announcements.
 */
// Tadris+ P7-B1 — `options.messages === false`: the student's teacher offers no messaging (lib/access/student-services.js) — no
// message stream is read, the message counts are 0 and no message item is listed; the events stay.
const NO_MESSAGES = Object.freeze({ directUnread: { unread: 0, capped: false }, announcementUnread: { unread: 0, capped: false }, totalUnread: 0, totalCapped: false });
// Tadris+ P11-B — `options.sharedClasses` [{ classId, classroom, archived, addedAt, messages }] (lib/shared-conversations.js
// sharedClassesOf): the classes the student SHARES. Each open one adds its class-event stream (assignment events; a learning-module
// event of a shared class only when THAT class is the one serving the course to the student — P11-C, lib/student-classes.js: the
// first open class, home first, that offers the course) with an unread floor at the moment the
// student was ADDED (the class's earlier history is never «new»), its assignments become valid targets of personal assignment events,
// and — when that class's teacher offers messaging (`messages`) — its conversation and announcements join the message counts and
// items. Without the option: the home class only, exactly as before.
async function notificationContext(container, student, classroom, deps = {}, options = {}) {
  const studentId = String(student.userId || "");
  const classId = classroom ? String(student.classId || "") : "";
  const classActive = !!classroom && normalizeClassStatus(classroom) !== "archived";
  const nowMs = (deps.now || Date.now)();
  const created = Date.parse(String(student.createdAt || ""));
  const classFloorMs = Math.max(Number.isFinite(created) ? created : 0, nowMs - CLASS_UNREAD_WINDOW_DAYS * 86400000);
  const streams = [{ key: "personal", scope: "student", prefix: studentEventPrefix(studentId) }];
  if (classActive) streams.push({ key: classId, scope: "class", prefix: classEventPrefix(classId) });
  const shared = Array.isArray(options.sharedClasses) ? options.sharedClasses.filter(x => x && x.classId && x.classroom) : [];
  const classIds = new Set(classId ? [classId] : []);
  const openClasses = classActive ? [{ classId, classroom }] : [];     // P11-C: in serving order — the home class first
  const messageStreamSets = options.messages !== false ? [studentStreams(studentId, classId)] : [];
  for (const x of shared) {
    classIds.add(x.classId);
    if (!x.archived) {
      const added = Date.parse(String(x.addedAt || ""));
      streams.push({ key: x.classId, scope: "class", prefix: classEventPrefix(x.classId), shared: true, floorMs: Math.max(classFloorMs, Number.isFinite(added) ? added : 0) });
      openClasses.push({ classId: x.classId, classroom: x.classroom });
    }
    if (x.messages === true) messageStreamSets.push(studentSharedStreams(studentId, x.classId));
  }
  return { studentId, classId, classIds, classroom, openClasses, classActive, classFloorMs, streams, messageStreams: studentStreams(studentId, classId), messageStreamSets, messagesOn: messageStreamSets.length > 0, assignmentCache: new Map(), docCache: new Map() };
}

async function assignmentOf(container, ctx, assignmentId, deps) {
  if (!ctx.assignmentCache.has(assignmentId)) {
    const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
    ctx.assignmentCache.set(assignmentId, dl(container, AP + assignmentId + ".json").catch(() => null));
  }
  return ctx.assignmentCache.get(assignmentId);
}

/**
 * The browser item of one validated event, or null when it is NOT visible to this student right now (see VISIBILITY).
 * Only routing/presentation fields — never a class id, a student id or a storage path.
 */
async function projectEvent(container, ctx, stream, ev, unread, deps) {
  const base = { id: publicEventId(stream.scope, ev.eventId), type: ev.type, createdAt: ev.createdAt, unread };
  if (stream.scope === "class") {
    if (ev.type === "learning_module_published") {
      let streamClassroom = ctx.classroom;
      if (stream.shared) {
        // P11-C — a shared class's module is announced only when that class is the one SERVING the course to this student (the
        // home class, or an earlier shared one, that offers the same course keeps serving it — and the link would open theirs).
        const serving = ctx.openClasses.find(c => offersCourse(ev.courseId)(c.classroom));
        if (!serving || serving.classId !== stream.key) return null;
        streamClassroom = serving.classroom;
      }
      if (!classCanSeeLearningModule(streamClassroom, ev.courseId, ev.moduleId)) return null;
      const course = registry.findLearningCourse(ev.courseId);
      const mod = course && course.modules.find(m => m.moduleId === ev.moduleId);
      if (!course || !mod) return null;
      return { ...base, courseId: ev.courseId, courseTitle: String(course.title || ""), moduleId: ev.moduleId, moduleTitle: String(mod.title || "") };
    }
  }
  // Tadris+ TU7 — a lesson reminder is shown only while its lesson is still PLANNED in one of the student's OPEN tutoring classes (home or
  // shared); the title and the time shown are the lesson's CURRENT ones (a lesson moved after the reminder shows its new time).
  if (ev.type === "lesson_reminder") {
    if (stream.scope !== "student") return null;
    const open = ctx.openClasses.find(c => c.classId === ev.classId);
    if (!open || !isTutoringClass(open.classroom)) return null;
    const lesson = await (deps.downloadJsonOrNull || downloadJsonOrNull)(container, lessonBlobName(ev.classId, ev.lessonId)).catch(() => null);
    if (!isLessonDocument(lesson, ev.classId) || lesson.status !== "planned") return null;
    return { ...base, lessonId: ev.lessonId, lessonTitle: String(lesson.title || ""), scheduledAt: String(lesson.scheduledAt || "") };
  }
  // Tadris+ TU11 — a lesson change is shown only while the lesson (the first of the change) is still in one of the student's OPEN tutoring
  // classes AND still in the state the event announced: cancelled, or planned at the very time it was moved to (a lesson restored, or
  // moved again, no longer shows the older event: the newer one says what is true now).
  if (ev.type === "lesson_changed") {
    if (stream.scope !== "student") return null;
    const open = ctx.openClasses.find(c => c.classId === ev.classId);
    if (!open || !isTutoringClass(open.classroom)) return null;
    const lesson = await (deps.downloadJsonOrNull || downloadJsonOrNull)(container, lessonBlobName(ev.classId, ev.lessonId)).catch(() => null);
    if (!isLessonDocument(lesson, ev.classId) || !lessonChangeStillTrue(lesson, ev)) return null;
    return { ...base, lessonId: ev.lessonId, lessonTitle: String(lesson.title || ""), scheduledAt: String(lesson.scheduledAt || ""), change: ev.change, count: ev.count };
  }
  // Phase PN1 — a project notice is shown only while its class is one of the student's OPEN classes and still runs the project; the
  // project's title is the registry's. A congratulation is shown only while the form is still APPROVED (an approval the teacher took
  // back no longer congratulates; the newer state is on the project page).
  if (ev.type === "project_reminder" || ev.type === "project_form_submitted" || ev.type === "project_completed") {
    if (stream.scope !== "student") return null;
    const open = ctx.openClasses.find(c => c.classId === ev.classId);
    if (!open || !classHasProject(open.classroom, ev.projectCode)) return null;
    if (!isSupportedProject(ev.projectCode)) return null;
    const definition = getProjectMeta(ev.projectCode);
    const project = { projectCode: ev.projectCode, projectTitle: String(definition.title || "") };
    if (ev.type === "project_reminder") return { ...base, ...project, source: ev.source, overallProgress: ev.overallProgress, formState: ev.formState, answered: ev.answered, total: ev.total, tracks: ev.tracks };
    if (ev.type === "project_form_submitted") return { ...base, ...project, grade: ev.grade, remaining: ev.remaining };
    const answers = await (deps.downloadJsonOrNull || downloadJsonOrNull)(container, getStorageNamespace(ev.projectCode).examFormAnswersName(ev.classId, ctx.studentId)).catch(() => null);
    if (!answers || answers.status !== "approved") return null;
    // Only the CURRENT approval's congratulation: after a take-back and a new approval, the earlier one (its marks may be stale) stays
    // hidden. A congratulation recorded before it carried its approval time keeps the earlier rule (shown while approved).
    if (ev.approvedAt && ev.approvedAt !== String(answers.approvedAt || "")) return null;
    return { ...base, ...project, formMark: ev.formMark, formOutOf: ev.formOutOf, grade: ev.grade, remaining: ev.remaining };
  }
  // BGR58 — a learning material for a Bagrut paper: shown while the student is still in the class it was sent through and the course (one of the
  // units sent, when units were) is open to him now — the question the learning routes ask. One the teacher took back is no longer in the
  // stream (withdrawEventSafely). Unreadable = not shown, never a guess. Nothing of the Bagrut module is read here (its R13).
  if (ev.type === "bagrut_material") {
    if (stream.scope !== "student" || !ctx.openClasses.some(c => c.classId === ev.classId)) return null;
    const serving = ctx.openClasses.find(c => offersCourse(ev.courseId)(c.classroom));
    if (!serving || (ev.moduleIds.length && !ev.moduleIds.some(id => classCanSeeLearningModule(serving.classroom, ev.courseId, id)))) return null;
    if (!(await classCourseDecision(container, serving.classroom, ev.courseId, deps)).ok) return null;
    return { ...base, courseId: ev.courseId, courseTitle: String(registry.findLearningCourse(ev.courseId).title || "") };
  }
  // Recognition events belong to the post's owner (their personal stream); they are not assignment events.
  if (ev.type === "teacher_reaction") return { ...base, postId: ev.postId, reaction: ev.reaction };
  if (ev.type === "teacher_note") return { ...base, postId: ev.postId, notePreview: ev.notePreview };
  // EVERY assignment event — class-wide or personal — is re-validated against the CURRENT assignment: it must exist, be
  // published, and belong to the student's CURRENT class (a student who moved class no longer sees the old class's
  // assignment notifications). The title shown is the current authoritative title, never the stored one.
  const a = await assignmentOf(container, ctx, ev.assignmentId, deps);
  // P11-B — «the student's class» is any class of theirs: the home class or one they share.
  if (!a || a.status !== "published" || !a.classId || !ctx.classIds.has(String(a.classId))) return null;
  // a class-wide event is shown only in the stream of the assignment's OWN class
  if (stream.scope === "class" && String(a.classId) !== stream.key) return null;
  const assignment = { assignmentId: ev.assignmentId, assignmentTitle: String(a.title || "") };
  switch (ev.type) {
    // Phase 21G.5 (D2) — a review notification names the mark: shown only once the assignment's results are released (it then
    // appears with its original time), never before.
    case "assignment_reviewed": if (!resultsReleased(a, Date.now())) return null; return { ...base, ...assignment, becameFinal: ev.becameFinal, scoreChanged: ev.scoreChanged, feedbackChanged: ev.feedbackChanged, finalized: ev.finalized, percentage: ev.percentage, score: typeof ev.score === "number" ? ev.score : null, totalMarks: typeof ev.totalMarks === "number" ? ev.totalMarks : null, ...(ev.automatic === true ? { automatic: true } : {}) };
    case "assignment_deadline_extended":
    case "assignment_reopened":
    case "assignment_reminder": return { ...base, ...assignment, dueAt: ev.dueAt };
    case "attempt_time_extended": return { ...base, ...assignment, attemptNumber: ev.attemptNumber };
    default: return { ...base, ...assignment };
  }
}

/** Download (once per request) and validate the events of `ids` in one stream; returns [{ id, ev|null }]. */
async function eventsOf(container, ctx, stream, ids, deps) {
  const missing = ids.filter(id => !ctx.docCache.has(stream.prefix + id));
  for (let i = 0; i < missing.length; i += EVENT_BATCH) {
    const slice = missing.slice(i, i + EVENT_BATCH);
    const docs = await loadEventDocs(container, stream.prefix, slice, deps);
    slice.forEach((id, j) => ctx.docCache.set(stream.prefix + id, normalizeStoredEvent(docs[j], stream.scope, id)));
  }
  return ids.map(id => ({ id, ev: ctx.docCache.get(stream.prefix + id) || null }));
}

/** Whether an event of this stream may count as UNREAD for this student (read state + the class unread floor). */
function countsUnread(ctx, stream, state, id, ev) {
  if (isPositionRead(state, eventPosition(id, stream.prefix))) return false;
  if (stream.scope !== "class") return true;
  const t = Date.parse(ev.createdAt);
  return Number.isFinite(t) && t >= (stream.floorMs || ctx.classFloorMs);
}
function streamState(readState, stream) { return stream.scope === "student" ? readState.personal : (readState.classes[stream.key] || { through: 0, read: [] }); }

/**
 * Unread VISIBLE non-message events of one stream. Read events are skipped without a download; the unread candidates are
 * classified newest first in batches and a hidden / invalid one simply does not count — scanning continues until the
 * count is past the 99 display cap or the candidates are exhausted (hard bound: EVENT_SCAN_LIMIT classified per stream).
 */
async function countStream(container, ctx, stream, readState, ids, deps) {
  const state = streamState(readState, stream);
  const candidates = ids.filter(id => !isPositionRead(state, eventPosition(id, stream.prefix))).reverse();
  const bound = Math.min(candidates.length, EVENT_SCAN_LIMIT);
  let count = 0;
  for (let i = 0; i < bound && count <= UNREAD_DISPLAY_CAP; i += EVENT_BATCH) {
    for (const { id, ev } of await eventsOf(container, ctx, stream, candidates.slice(i, Math.min(i + EVENT_BATCH, bound)), deps)) {
      if (ev && countsUnread(ctx, stream, state, id, ev) && await projectEvent(container, ctx, stream, ev, true, deps)) count++;
    }
  }
  return count > UNREAD_DISPLAY_CAP ? { unread: UNREAD_DISPLAY_CAP, capped: true } : { unread: count, capped: false };
}

/**
 * The newest `limit` VISIBLE events of one stream (read or unread). Hidden / invalid events never take a slot: older
 * events keep being scanned in batches until `limit` visible ones are found or the stream (hard bound EVENT_SCAN_LIMIT
 * classified per stream) is exhausted.
 */
async function recentStream(container, ctx, stream, readState, ids, limit, deps) {
  const state = streamState(readState, stream);
  const newest = ids.slice().reverse();
  const bound = Math.min(newest.length, EVENT_SCAN_LIMIT);
  const out = [];
  for (let i = 0; i < bound && out.length < limit; i += EVENT_BATCH) {
    for (const { id, ev } of await eventsOf(container, ctx, stream, newest.slice(i, Math.min(i + EVENT_BATCH, bound)), deps)) {
      if (!ev || out.length >= limit) continue;
      const item = await projectEvent(container, ctx, stream, ev, countsUnread(ctx, stream, state, id, ev), deps);
      if (item) out.push({ item, position: eventPosition(id, stream.prefix) });
    }
  }
  return out;
}

async function listEventIds(container, ctx, deps) {
  const out = new Map();
  for (const stream of ctx.streams) out.set(stream.key, await listStreamIds(container, stream.prefix, deps));
  return out;
}

/** The unified count snapshot: { messages, events, bell } (messages = EXACTLY the Phase 5D summary). */
async function unifiedSummary(container, ctx, deps = {}, loaded = {}) {
  const messages = ctx.messagesOn === false ? NO_MESSAGES : await messageSummary(container, ctx, deps, loaded.markers || null);
  const readState = loaded.readState || await loadEventReadState(container, ctx.studentId, deps);
  const idsByStream = loaded.idsByStream || await listEventIds(container, ctx, deps);
  const perStream = [];
  for (const stream of ctx.streams) perStream.push(await countStream(container, ctx, stream, readState, idsByStream.get(stream.key), deps));
  const events = combineCounts(...perStream);
  const bell = combineCounts({ unread: messages.totalUnread, capped: messages.totalCapped }, events);
  return { messages, events, bell };
}

// P11-B — the message unread summary and markers over EVERY conversation of the student (one set: exactly Phase 5D's summary).
async function loadMessageMarkers(container, ctx, deps) {
  const out = [];
  for (const set of ctx.messageStreamSets) out.push(await loadStreamMarkers(container, set, deps));
  return out;
}
async function messageSummary(container, ctx, deps, markers) {
  const parts = [];
  for (let i = 0; i < ctx.messageStreamSets.length; i++) parts.push(await unreadSummary(container, ctx.messageStreamSets[i], deps, markers ? markers[i] : null));
  if (parts.length === 1) return parts[0];
  const directUnread = combineCounts(...parts.map(p => p.directUnread)), announcementUnread = combineCounts(...parts.map(p => p.announcementUnread));
  const total = combineCounts(directUnread, announcementUnread);
  return { directUnread, announcementUnread, totalUnread: total.unread, totalCapped: total.capped };
}

const timeOf = item => { const t = Date.parse(item.createdAt); return Number.isFinite(t) ? t : 0; };
const KIND_RANK = { direct: 0, announcement: 1 };

/** Recent unified items, newest first (stable: messages before events at the same instant, then by id), capped. */
async function unifiedItems(container, ctx, deps = {}, loaded = {}, limit = CENTER_LIMIT) {
  const markers = ctx.messagesOn === false ? null : loaded.markers || await loadMessageMarkers(container, ctx, deps);
  const readState = loaded.readState || await loadEventReadState(container, ctx.studentId, deps);
  const idsByStream = loaded.idsByStream || await listEventIds(container, ctx, deps);
  const messages = [];
  if (ctx.messagesOn !== false) for (let i = 0; i < ctx.messageStreamSets.length; i++) messages.push(...(await recentNotifications(container, ctx.messageStreamSets[i], markers[i], deps, limit)).map(m => ({ ...m, kind: "message" })));
  const events = [];
  for (const stream of ctx.streams) events.push(...(await recentStream(container, ctx, stream, readState, idsByStream.get(stream.key), limit, deps)).map(e => ({ ...e.item, kind: "event" })));
  return [...messages, ...events]
    .sort((a, b) => timeOf(b) - timeOf(a)
      || (a.kind === b.kind ? 0 : a.kind === "message" ? -1 : 1)
      || (KIND_RANK[a.type] ?? 2) - (KIND_RANK[b.type] ?? 2)
      || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
    .slice(0, limit)
    .map(({ kind: _kind, ...item }) => item);
}

/** Items + counts from ONE set of loaded read states (the panel and the badges agree). */
async function unifiedView(container, ctx, deps = {}) {
  const loaded = {
    markers: ctx.messagesOn === false ? null : await loadMessageMarkers(container, ctx, deps),
    readState: await loadEventReadState(container, ctx.studentId, deps),
    idsByStream: await listEventIds(container, ctx, deps)
  };
  const items = await unifiedItems(container, ctx, deps, loaded);
  const summary = await unifiedSummary(container, ctx, deps, loaded);
  return { items, ...summary };
}

/**
 * Resolve a browser event id to one of THIS student's streams + a currently VISIBLE event. Returns
 * { stream, position } or null (unknown format, another stream's id, missing, or no longer visible).
 */
async function resolveOwnEvent(container, ctx, publicId, deps = {}) {
  const parsed = parsePublicEventId(publicId);
  if (!parsed) return null;
  // The id's digest must match the stream's prefix: with several class streams (P11-B) exactly one of them can own it.
  const stream = ctx.streams.find(s => s.scope === parsed.scope && eventPosition(parsed.eventId, s.prefix) > 0);
  if (!stream) return null;
  const position = eventPosition(parsed.eventId, stream.prefix);
  if (!position) return null;
  const [{ ev }] = await eventsOf(container, ctx, stream, [parsed.eventId], deps);
  if (!ev) return null;
  const item = await projectEvent(container, ctx, stream, ev, true, deps);
  return item ? { stream, position } : null;
}

module.exports = {
  CENTER_LIMIT, EVENT_SCAN_LIMIT, CLASS_UNREAD_WINDOW_DAYS,
  publicEventId, parsePublicEventId, notificationContext, unifiedSummary, unifiedItems, unifiedView, resolveOwnEvent
};

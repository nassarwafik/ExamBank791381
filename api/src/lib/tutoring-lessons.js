// Tadris+ TU1 — the lesson («حصة») of a tutoring class. docs/enterprise-individual-tutoring-tu-plan.md §3.2.
//
// A lesson belongs to ONE class of type «تعليم فردي» and follows that class in tenancy (another teacher's class answers like a
// missing one). Storage: platform/tutoring-lessons/<classId>/<lessonId>.json. A lesson is never deleted: it is cancelled.
//
//   { schemaVersion, lessonId, classId, ownerId?, title, scheduledAt, durationMinutes, status: planned | done | cancelled,
//     assignmentIds[],   assignments of the same class, by id only (the assignment itself is never copied or changed)
//     teacherNote,       the teacher's own note: NEVER leaves a teacher route
//     studentSummary,    for every student of the class, shown only once the lesson is «done»
//     studentNotes{},    { studentId: note } for one student only, shown to that student only once the lesson is «done»
//     series?,           TU10: { seriesId, index, count } when the lesson was created as one of a weekly series («تتكرر أسبوعيًا»)
//     revision, createdAt, createdBy, updatedAt, completedAt }
//
// TU10 — a weekly series is only a way to CREATE lessons: each lesson of it is an ordinary lesson afterwards (edited, finished, cancelled
// and reminded on its own). The weekly times are computed on the teacher's device in the teacher's time zone (so a lesson at 17:00 stays
// at 17:00 across a daylight-saving change) and checked here: 2 to LIMITS.seriesCount times, in order, each 7 days (± 1 hour) after the
// one before.
//
// TU11 — a series can also be «كل أسبوعين» (series.everyWeeks: 2; absent means weekly). And two actions act on «this lesson and the ones
// after it» of a series — the PLANNED ones whose time is still ahead (owner decision 2026-11-30): cancel them, or move them all by the
// same amount. Each lesson stays an ordinary lesson; `seriesOp` records the last series request applied to it, so a repeated move
// never moves a lesson twice.
//
// Every function here is pure; the routes (manage-tutoring-lessons.js, student-tutoring-lessons.js) own auth, storage and audit.
const crypto = require("crypto");
const { cleanText } = require("./roster-input");

const LESSON_PREFIX = "platform/tutoring-lessons/";
const LESSON_STATUSES = Object.freeze(["planned", "done", "cancelled"]);
const LIMITS = Object.freeze({ title: 120, note: 4000, studentNote: 2000, studentNotes: 60, assignments: 30, lessonsPerClass: 1000, durationMinutes: 600, seriesCount: 16 });
const WEEK_MS = 7 * 24 * 60 * 60 * 1000, DST_SLACK_MS = 60 * 60 * 1000;
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const REQUEST_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

const lessonBlobName = (classId, lessonId) => LESSON_PREFIX + classId + "/" + lessonId + ".json";
const classLessonsPrefix = classId => LESSON_PREFIX + classId + "/";

function invalid(message, code = "LESSON_INVALID") {
  const e = new Error(message); e.httpStatus = 400; e.code = code; return e;
}

// Multi-line text a person typed (a note, a summary): NFC; line breaks kept (CRLF → LF, at most two blank lines in a row); other
// control characters and the bidi overrides / isolates removed (they can disguise text); ZWNJ / ZWJ kept (Arabic and Persian need
// them); trimmed; bounded. A value that is not a string is refused rather than coerced.
// Control characters other than tab / line feed, zero-width space, LRM / RLM, the bidi embeddings / overrides / isolates, word joiner, BOM.
function removedChar(code) {
  return (code < 0x20 && code !== 0x09 && code !== 0x0A) || code === 0x7F || code === 0x200B || code === 0x200E || code === 0x200F
    || (code >= 0x202A && code <= 0x202E) || code === 0x2060 || (code >= 0x2066 && code <= 0x2069) || code === 0xFEFF;
}

function cleanNote(value, max, label) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw invalid(label + " غير صالحة.");
  const text = Array.from(value.normalize("NFC").replace(/\r\n?/g, "\n")).filter(ch => !removedChar(ch.codePointAt(0))).join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length > max) throw invalid(label + " أطول من " + max + " حرفًا.");
  return text;
}

function cleanTitle(value) {
  if (typeof value !== "string") throw invalid("عنوان الحصة مطلوب.");
  const title = cleanText(value);
  if (!title) throw invalid("عنوان الحصة مطلوب.");
  if (title.length > LIMITS.title) throw invalid("عنوان الحصة أطول من " + LIMITS.title + " حرفًا.");
  return title;
}

// "" (no time yet) or a real date-time, stored as its canonical ISO string. Anything unparseable is refused, never stored raw.
function cleanScheduledAt(value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || value.length > 40) throw invalid("موعد الحصة غير صالح.");
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw invalid("موعد الحصة غير صالح.");
  const iso = new Date(ms).toISOString();
  const year = Number(iso.slice(0, 4));
  if (year < 2000 || year > 2100) throw invalid("موعد الحصة غير صالح.");
  return iso;
}

function cleanDuration(value) {
  if (value === undefined || value === null || value === "") return 0;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > LIMITS.durationMinutes) throw invalid("مدة الحصة يجب أن تكون عددًا صحيحًا من 0 إلى " + LIMITS.durationMinutes + " دقيقة.");
  return value;
}

function parseStatus(value) {
  if (typeof value === "string" && LESSON_STATUSES.includes(value)) return value;
  throw invalid("حالة الحصة غير صالحة.");
}

/** { studentId: note } as typed. Ids must be safe; empty notes are dropped. Membership is checked by the route. */
function cleanStudentNotes(value) {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw invalid("ملاحظات الطلاب غير صالحة.");
  const entries = Object.entries(value);
  if (entries.length > LIMITS.studentNotes) throw invalid("عدد ملاحظات الطلاب أكبر من المسموح.");
  const out = {};
  for (const [id, note] of entries) {
    if (!SAFE_ID.test(id)) throw invalid("معرّف الطالب غير صالح.");
    const text = cleanNote(note, LIMITS.studentNote, "ملاحظة الطالب");
    if (text) out[id] = text;
  }
  return out;
}

/** The fields of a create / update request that are present, cleaned. Unknown fields are ignored; present ones must be valid. */
function lessonFieldsFrom(body, { requireTitle }) {
  const has = k => body && Object.prototype.hasOwnProperty.call(body, k);
  const out = {};
  if (requireTitle || has("title")) out.title = cleanTitle(body && body.title);
  if (has("scheduledAt")) out.scheduledAt = cleanScheduledAt(body.scheduledAt);
  if (has("durationMinutes")) out.durationMinutes = cleanDuration(body.durationMinutes);
  if (has("teacherNote")) out.teacherNote = cleanNote(body.teacherNote, LIMITS.note, "ملاحظة المعلم");
  if (has("studentSummary")) out.studentSummary = cleanNote(body.studentSummary, LIMITS.note, "ملخص الحصة");
  if (has("studentNotes")) out.studentNotes = cleanStudentNotes(body.studentNotes);
  return out;
}

/** The lesson id of a create request: derived from (teacher, class, requestKey) so a repeated submission is the same lesson. */
function lessonIdFor(requestKey, tenant, classId) {
  if (requestKey === undefined || requestKey === null) return { ok: true, value: "les-" + crypto.randomUUID().replace(/-/g, "") };
  if (typeof requestKey !== "string" || !REQUEST_KEY.test(requestKey)) return { ok: false };
  return { ok: true, keyed: true, value: "les-" + crypto.createHash("sha256").update(String(tenant || "") + "\u0000" + classId + "\u0000" + requestKey).digest("hex").slice(0, 32) };
}

/**
 * TU10 — the weekly times of a series request: an array of 2..LIMITS.seriesCount real date-times, each 7 days (± 1 hour, a
 * daylight-saving change) after the one before. Anything else is refused; nothing is guessed or reordered.
 */
function cleanWeeklyTimes(value, everyWeeks = 1) {
  if (!Array.isArray(value) || value.length < 2 || value.length > LIMITS.seriesCount) throw invalid("عدد حصص التكرار يجب أن يكون من 2 إلى " + LIMITS.seriesCount + ".", "LESSON_SERIES_INVALID");
  const out = value.map(v => { try { return cleanScheduledAt(v); } catch { throw invalid("موعد في التكرار غير صالح.", "LESSON_SERIES_INVALID"); } });
  if (out.some(v => !v)) throw invalid("كل حصة في التكرار تحتاج موعدًا.", "LESSON_SERIES_INVALID");
  for (let i = 1; i < out.length; i++) {
    const gap = Date.parse(out[i]) - Date.parse(out[i - 1]);
    if (!(Math.abs(gap - WEEK_MS * everyWeeks) <= DST_SLACK_MS)) throw invalid(everyWeeks === 2 ? "مواعيد التكرار يجب أن تكون كل أسبوعين، في اليوم والساعة نفسيهما." : "مواعيد التكرار يجب أن تكون أسبوعية، في اليوم والساعة نفسيهما.", "LESSON_SERIES_INVALID");
  }
  return out;
}

/** TU11 — «كل أسبوع» (1, also when absent) or «كل أسبوعين» (2); anything else is refused. */
function cleanEveryWeeks(value) {
  if (value === undefined || value === null) return 1;
  if (value === 1 || value === 2) return value;
  throw invalid("التكرار يكون كل أسبوع أو كل أسبوعين.", "LESSON_SERIES_INVALID");
}

/**
 * TU11 — the lessons a series action changes, given the lesson it starts from: the same series, the same or a later place in it, still
 * PLANNED, and with a time still ahead. Pure; `lessons` are validated lesson documents of the class. Sorted by place in the series.
 */
function followingPlanned(lessons, anchor, nowMs) {
  const a = seriesOf(anchor);
  if (!a) return [];
  return lessons.filter(l => {
    const s = seriesOf(l);
    const at = Date.parse(String(l.scheduledAt || ""));
    return s && s.seriesId === a.seriesId && s.index >= a.index && l.status === "planned" && Number.isFinite(at) && at > nowMs;
  }).sort((x, y) => seriesOf(x).index - seriesOf(y).index);
}

/** TU11 — a lesson-change event is still what the lesson says now: cancelled, or planned at the time it was moved to. */
function lessonChangeStillTrue(lesson, ev) {
  if (!lesson || !ev) return false;
  if (ev.change === "cancelled") return lesson.status === "cancelled";
  if (ev.change === "moved") return lesson.status === "planned" && !!ev.scheduledAt && String(lesson.scheduledAt || "") === String(ev.scheduledAt);
  return false;
}

/** TU10 — the ids of a series: derived from (teacher, class, requestKey) like a single lesson, so a repeated submission writes nothing new. */
function seriesIdsFor(requestKey, tenant, classId, count) {
  if (typeof requestKey !== "string" || !REQUEST_KEY.test(requestKey)) return { ok: false };
  const h = tail => crypto.createHash("sha256").update(String(tenant || "") + "\u0000" + classId + "\u0000" + requestKey + tail).digest("hex").slice(0, 32);
  const lessonIds = [];
  // Never the id a single lesson of the same key would get: a key first sent for one lesson and then for a series is two requests.
  for (let i = 0; i < count; i++) lessonIds.push("les-" + h("\u0000week\u0000" + i));
  return { ok: true, seriesId: "ser-" + h("\u0000series"), lessonIds };
}

/** TU10 — the series of a stored lesson, or null when absent or not the shape this module writes. */
function seriesOf(lesson) {
  const s = lesson && lesson.series;
  if (!s || typeof s !== "object" || typeof s.seriesId !== "string" || !SAFE_ID.test(s.seriesId)) return null;
  const index = s.index, count = s.count; // integers as written, never coerced
  if (!Number.isInteger(count) || count < 2 || count > LIMITS.seriesCount || !Number.isInteger(index) || index < 1 || index > count) return null;
  const everyWeeks = s.everyWeeks === undefined ? 1 : s.everyWeeks;                   // TU11
  if (everyWeeks !== 1 && everyWeeks !== 2) return null;
  return { seriesId: s.seriesId, index, count, ...(everyWeeks === 2 ? { everyWeeks } : {}) };
}

function buildLesson({ lessonId, classroom, fields, actor, now, series }) {
  return {
    schemaVersion: 1, lessonId, classId: String(classroom.classId),
    ...(classroom.ownerId ? { ownerId: String(classroom.ownerId) } : {}),
    title: fields.title, scheduledAt: fields.scheduledAt || "", durationMinutes: fields.durationMinutes || 0, status: "planned",
    assignmentIds: [], teacherNote: fields.teacherNote || "", studentSummary: fields.studentSummary || "", studentNotes: fields.studentNotes || {},
    ...(series ? { series: { seriesId: series.seriesId, index: series.index, count: series.count, ...(series.everyWeeks === 2 ? { everyWeeks: 2 } : {}) } } : {}),
    revision: 1, createdAt: now, createdBy: String(actor || ""), updatedAt: now, completedAt: ""
  };
}

/** TU11 — a request key, as the create action accepts it. */
const isRequestKey = value => typeof value === "string" && REQUEST_KEY.test(value);
/** TU11 — a time a series action names: "" when absent or unreadable (the route refuses it), else its canonical ISO string. */
function cleanScheduledAtValue(value) { try { return cleanScheduledAt(value); } catch { return ""; } }

const revisionOf = lesson => { const n = Number(lesson && lesson.revision); return Number.isInteger(n) && n >= 1 ? n : 1; };

/** A stored lesson is used only when its shape is the one this module writes for THIS class; anything else is withheld. */
function isLessonDocument(doc, classId) {
  return !!doc && typeof doc === "object" && doc.schemaVersion === 1 && typeof doc.lessonId === "string" && SAFE_ID.test(doc.lessonId)
    && String(doc.classId) === String(classId) && LESSON_STATUSES.includes(doc.status) && typeof doc.title === "string" && Array.isArray(doc.assignmentIds);
}

const assignmentIdsOf = lesson => (Array.isArray(lesson.assignmentIds) ? lesson.assignmentIds.filter(id => typeof id === "string" && SAFE_ID.test(id)) : []);
const notesOf = lesson => (lesson.studentNotes && typeof lesson.studentNotes === "object" && !Array.isArray(lesson.studentNotes) ? lesson.studentNotes : {});

/** The teacher's view: everything, with the linked assignments resolved by the route (`assignments`). */
function teacherLessonView(lesson, assignments) {
  const series = seriesOf(lesson);
  return {
    ...(series ? { series } : {}),
    lessonId: lesson.lessonId, classId: lesson.classId, title: lesson.title, scheduledAt: String(lesson.scheduledAt || ""),
    durationMinutes: Number(lesson.durationMinutes || 0), status: lesson.status, assignments,
    teacherNote: String(lesson.teacherNote || ""), studentSummary: String(lesson.studentSummary || ""), studentNotes: { ...notesOf(lesson) },
    revision: revisionOf(lesson), createdAt: String(lesson.createdAt || ""), updatedAt: String(lesson.updatedAt || ""), completedAt: String(lesson.completedAt || "")
  };
}

/**
 * The ONE student projection of a lesson. Never the teacher's note, never another student's note; the summary and this student's own
 * note only once the lesson is done. `assignments` are the published assignments of the lesson, already resolved by the route.
 */
function studentLessonView(lesson, studentId, assignments) {
  const done = lesson.status === "done";
  const own = done ? notesOf(lesson)[studentId] : "";
  return {
    lessonId: lesson.lessonId, classId: lesson.classId, title: lesson.title, scheduledAt: String(lesson.scheduledAt || ""),
    durationMinutes: Number(lesson.durationMinutes || 0), status: lesson.status, assignments,
    ...(done ? { completedAt: String(lesson.completedAt || ""), studentSummary: String(lesson.studentSummary || ""), ...(typeof own === "string" && own ? { myNote: own } : {}) } : {})
  };
}

/** Lessons newest first: by scheduled time, then creation (an unscheduled lesson sorts by its creation time). */
function compareLessons(a, b) {
  const key = l => String(l.scheduledAt || l.createdAt || "");
  return key(b).localeCompare(key(a)) || String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
}

module.exports = {
  cleanWeeklyTimes, seriesIdsFor, seriesOf, cleanEveryWeeks, followingPlanned, lessonChangeStillTrue, isRequestKey, cleanScheduledAtValue,
  LESSON_PREFIX, LESSON_STATUSES, LIMITS, lessonBlobName, classLessonsPrefix, lessonFieldsFrom, lessonIdFor, buildLesson, parseStatus,
  revisionOf, isLessonDocument, assignmentIdsOf, notesOf, teacherLessonView, studentLessonView, compareLessons, cleanNote, SAFE_ID
};

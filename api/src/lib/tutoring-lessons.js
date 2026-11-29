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
//     revision, createdAt, createdBy, updatedAt, completedAt }
//
// Every function here is pure; the routes (manage-tutoring-lessons.js, student-tutoring-lessons.js) own auth, storage and audit.
const crypto = require("crypto");
const { cleanText } = require("./roster-input");

const LESSON_PREFIX = "platform/tutoring-lessons/";
const LESSON_STATUSES = Object.freeze(["planned", "done", "cancelled"]);
const LIMITS = Object.freeze({ title: 120, note: 4000, studentNote: 2000, studentNotes: 60, assignments: 30, lessonsPerClass: 1000, durationMinutes: 600 });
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

function buildLesson({ lessonId, classroom, fields, actor, now }) {
  return {
    schemaVersion: 1, lessonId, classId: String(classroom.classId),
    ...(classroom.ownerId ? { ownerId: String(classroom.ownerId) } : {}),
    title: fields.title, scheduledAt: fields.scheduledAt || "", durationMinutes: fields.durationMinutes || 0, status: "planned",
    assignmentIds: [], teacherNote: fields.teacherNote || "", studentSummary: fields.studentSummary || "", studentNotes: fields.studentNotes || {},
    revision: 1, createdAt: now, createdBy: String(actor || ""), updatedAt: now, completedAt: ""
  };
}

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
  return {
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
  LESSON_PREFIX, LESSON_STATUSES, LIMITS, lessonBlobName, classLessonsPrefix, lessonFieldsFrom, lessonIdFor, buildLesson, parseStatus,
  revisionOf, isLessonDocument, assignmentIdsOf, notesOf, teacherLessonView, studentLessonView, compareLessons, cleanNote, SAFE_ID
};

const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireActiveStudentSession } = require("../lib/student-auth");
const storage = require("../lib/platform-storage");
const { studentClassIds } = require("../lib/class-membership");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { isTutoringClass } = require("../lib/class-type");
const L = require("../lib/tutoring-lessons");
const { studentTaskState } = require("../lib/tutoring-timeline");   // Tadris+ TU4 — each task's state for this student (never a mark)

// Tadris+ TU1 — «حصصي»: the lessons of the student's tutoring classes. docs/enterprise-individual-tutoring-tu-plan.md §3.2.
//
//   GET /api/student-tutoring-lessons   → { ok, classes: [{ classId, className, lessons: [student view] }] }
//
// Only the student's OWN classes (home + shared, lib/class-membership.js), only those of type «تعليم فردي» and not archived. Each lesson
// goes through the ONE student projection (lib/tutoring-lessons.js studentLessonView): never the teacher's note, never another student's
// note; the summary and the student's own note only once the lesson is done. A linked assignment is listed only when it is PUBLISHED in
// that same class. The session is the hardened one (an archived / disabled account or a revoked session is 401). A storage error is a
// 503, never an empty page.
const NO_STORE = { "Cache-Control": "no-store" };
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const MAX_CLASSES = 20;
const MAX_LESSONS = 100;

async function handler(request, deps = {}, obs = null) {
  try {
    const session = await (deps.requireActiveStudentSession || requireActiveStudentSession)(request, deps);
    if (!session.ok) return { ...session.response, headers: { ...(session.response.headers || {}), ...NO_STORE } };
    if (request.method !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const c = session.container, student = session.student;
    const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
    const ls = deps.listBlobNames || storage.listBlobNames;
    const studentId = String(student.userId || "");
    const nowMs = typeof deps.nowMs === "number" ? deps.nowMs : Date.now();
    const submissions = new Map();   // one read per task, however many lessons link it
    const submissionOf = async id => { if (!submissions.has(id)) submissions.set(id, await dl(c, "platform/submissions/" + id + "/" + studentId + ".json")); return submissions.get(id); };
    const classes = [];
    for (const classId of studentClassIds(student).slice(0, MAX_CLASSES)) {
      if (!L.SAFE_ID.test(classId)) continue;
      const classroom = await dl(c, "platform/classes/" + classId + ".json");
      if (!classroom || !isTutoringClass(classroom) || normalizeClassStatus(classroom) === "archived") continue;
      const lessons = [];
      for (const name of await ls(c, L.classLessonsPrefix(classId))) {
        const doc = await dl(c, name);
        if (L.isLessonDocument(doc, classId)) lessons.push(doc);
      }
      lessons.sort(L.compareLessons);
      const views = [];
      for (const lesson of lessons.slice(0, MAX_LESSONS)) {
        const assignments = [];
        for (const id of L.assignmentIdsOf(lesson)) {
          const a = await dl(c, "platform/assignments/" + id + ".json");
          if (a && a.status === "published" && String(a.classId || "") === classId) assignments.push({ assignmentId: id, title: String(a.title || ""), dueAt: String(a.dueAt || ""), ...studentTaskState(a, await submissionOf(id), nowMs) });
        }
        views.push(L.studentLessonView(lesson, studentId, assignments));
      }
      classes.push({ classId, className: String(classroom.name || ""), lessons: views });
    }
    return reply(200, { ok: true, classes });
  } catch (e) {
    obs?.logWarn?.("student.tutoring_lessons.unavailable", { reason: e && e.code ? String(e.code) : "error" });
    return reply(503, { ok: false, code: "LESSONS_UNAVAILABLE", error: "تعذّر قراءة الحصص الآن. أعد المحاولة بعد قليل." });
  }
}

app.http("studentTutoringLessons", { methods: ["GET"], authLevel: "anonymous", route: "student-tutoring-lessons", handler: withObservability("student-tutoring-lessons", handler) });
module.exports = { handler };

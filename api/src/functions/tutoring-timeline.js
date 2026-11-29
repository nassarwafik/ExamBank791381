const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer, downloadJsonOrNull, listBlobNames } = require("../lib/platform-storage");
const { tenantOf, canAccessDocument } = require("../lib/teacher-tenancy");
const { isStudentInClass } = require("../lib/class-membership");
const { normalizeAssignmentStatus } = require("../lib/assignment-lifecycle");
const { isTutoringClass, notTutoringResponse } = require("../lib/class-type");
const L = require("../lib/tutoring-lessons");
const { teacherTaskChain } = require("../lib/tutoring-timeline");

// Tadris+ TU4 — GET /api/tutoring-timeline?classId=…&studentId=… : one student's path through the lessons of a tutoring class, for its
// teacher (docs/enterprise-individual-tutoring-tu-plan.md §3.5, §10). Newest lesson first; under each lesson its tasks; under each task the
// chain of that student's attempts (mark, grading status, the round each one revised) and any open «إرجاع للتعديل».
//
// Rules, on the server: the class is the teacher's own (21G.0: another teacher's class answers like a missing one) and of type
// «تعليم فردي» (409 otherwise); the student is a student of THAT class (home or shared, not archived), else 404 — never another class's
// student. Read only: it writes nothing. Marks are the teacher's own data (the capability is seeing assignments). Bounded reads: the lessons
// of the class, each linked assignment once, and this student's submission once per assignment.
const CLASS_PREFIX = "platform/classes/", USER_PREFIX = "platform/users/", AP = "platform/assignments/", SP = "platform/submissions/";
const NO_STORE = { "Cache-Control": "no-store" };
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const NOT_FOUND = () => reply(404, { ok: false, code: "NOT_FOUND", error: "الصف أو الطالب غير موجود." });
const MAX_LESSONS = 200;

async function handler(request, deps = {}, obs = null) {
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const ls = deps.listBlobNames || listBlobNames;
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "tutoring-timeline.js", "GET", deps, obs);
    if (capabilityDenial) return capabilityDenial;
    if (request.method !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
    const classId = String(q.get("classId") || "").trim(), studentId = String(q.get("studentId") || "").trim();
    if (!L.SAFE_ID.test(classId) || !L.SAFE_ID.test(studentId)) return NOT_FOUND();
    const container = deps.container || (deps.getContainer || getContainer)();
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    if (!classroom || String(classroom.classId || classId) !== classId || !canAccessDocument(classroom, tenantOf(auth.user))) return NOT_FOUND();
    if (!isTutoringClass(classroom)) return { ...notTutoringResponse(), headers: NO_STORE };
    const student = await dl(container, USER_PREFIX + studentId + ".json");
    if (!student || student.archived === true || !isStudentInClass(student, classId)) return NOT_FOUND();

    const lessons = [];
    for (const name of await ls(container, L.classLessonsPrefix(classId))) {
      const doc = await dl(container, name);
      if (L.isLessonDocument(doc, classId)) lessons.push(doc);
    }
    lessons.sort(L.compareLessons);
    const assignments = new Map(), submissions = new Map();
    const assignmentOf = async id => { if (!assignments.has(id)) assignments.set(id, await dl(container, AP + id + ".json")); return assignments.get(id); };
    const submissionOf = async id => { if (!submissions.has(id)) submissions.set(id, await dl(container, SP + id + "/" + studentId + ".json")); return submissions.get(id); };
    const nowMs = typeof deps.nowMs === "number" ? deps.nowMs : Date.now();
    const out = [];
    for (const lesson of lessons.slice(0, MAX_LESSONS)) {
      const tasks = [];
      for (const id of L.assignmentIdsOf(lesson)) {
        const a = await assignmentOf(id);
        if (!a || String(a.classId || "") !== classId) { tasks.push({ assignmentId: id, missing: true }); continue; }
        const status = normalizeAssignmentStatus(a);
        tasks.push({ assignmentId: id, title: String(a.title || ""), status, dueAt: String(a.dueAt || ""), totalMarks: Number(a.totalMarks || 0), ...(status === "draft" ? { attempts: [] } : teacherTaskChain(a, await submissionOf(id), nowMs)) });
      }
      const note = L.notesOf(lesson)[studentId];
      out.push({ lessonId: lesson.lessonId, title: lesson.title, scheduledAt: String(lesson.scheduledAt || ""), durationMinutes: Number(lesson.durationMinutes || 0), status: lesson.status, tasks, ...(typeof note === "string" && note ? { studentNote: note } : {}) });
    }
    return reply(200, { ok: true, classId, student: { studentId, displayName: String(student.displayName || "") }, lessons: out });
  } catch (e) {
    obs?.logError?.("tutoring.timeline.error", e);
    return reply(503, { ok: false, code: "TIMELINE_UNAVAILABLE", error: "تعذّر تحميل متابعة الطالب الآن. أعد المحاولة بعد قليل." });
  }
}

app.http("tutoringTimeline", { methods: ["GET"], authLevel: "anonymous", route: "tutoring-timeline", handler: withObservability("tutoring-timeline", handler) });
module.exports = { handler };

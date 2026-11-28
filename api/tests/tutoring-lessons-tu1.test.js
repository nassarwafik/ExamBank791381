import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as lessonsHandler } from "../src/functions/manage-tutoring-lessons.js";
import { handler as studentLessons } from "../src/functions/student-tutoring-lessons.js";
import { handler as classrooms } from "../src/functions/manage-classrooms.js";

// Tadris+ TU1 — the lessons («الحصص») of a tutoring class (docs/enterprise-individual-tutoring-tu-plan.md §3.2). The teacher plans
// lessons, links assignments of the same class, writes a private note, and after the lesson a summary for the class and a note
// for one student. The student sees only their own classes' lessons, never the teacher's note, never another student's note.
const CLASS = id => "platform/classes/" + id + ".json";
const USER = id => "platform/users/" + id + ".json";
const ASG = id => "platform/assignments/" + id + ".json";
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, grade: "12", schoolYear: "2026-2027", active: true, studentIds: [], programCodes: [], ownerId, createdAt: "2026-09-01T00:00:00.000Z", ...over });
const stu = (userId, classId, over = {}) => ({ schemaVersion: 3, role: "student", userId, classId, displayName: "طالب " + userId, code: "c" + userId, active: true, archived: false, authVersion: 1, ...over });
const asg = (assignmentId, classId, over = {}) => ({ schemaVersion: 2, assignmentId, classId, title: "مهمة " + assignmentId, status: "published", dueAt: "2026-12-10T10:00:00.000Z", ...over });
const SECRET = "CANARY-TEACHER-NOTE-7f3a";
const OTHER_NOTE = "CANARY-OTHER-STUDENT-91bc";

function setup() {
  const mem = createMemoryContainer({
    [CLASS("t1")]: cls("t1", "teacher-a", { classType: "tutoring", studentIds: ["s1", "s2"] }),
    [CLASS("r1")]: cls("r1", "teacher-a", { studentIds: ["s4"] }),
    [CLASS("tB")]: cls("tB", "teacher-b", { classType: "tutoring" }),
    [CLASS("tOld")]: cls("tOld", "teacher-a", { classType: "tutoring", status: "archived", active: false }),
    [USER("s1")]: stu("s1", "t1"), [USER("s2")]: stu("s2", "t1"),
    [USER("s3")]: stu("s3", "r1", { sharedClasses: [{ classId: "t1", addedAt: "2026-10-01T00:00:00.000Z", addedBy: "owner:x" }] }),
    [USER("s4")]: stu("s4", "r1"), [USER("s5")]: stu("s5", "t1", { archived: true }),
    [ASG("a1")]: asg("a1", "t1"), [ASG("a2")]: asg("a2", "t1", { status: "draft" }), [ASG("aR")]: asg("aR", "r1")
  });
  const teacher = (sub = "teacher-a") => ({ requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }), container: mem.container });
  const post = (body, sub) => lessonsHandler({ method: "POST", url: "https://x/api/tutoring-lessons", json: async () => body }, teacher(sub));
  const get = (classId, sub) => lessonsHandler({ method: "GET", url: "https://x/api/tutoring-lessons?classId=" + encodeURIComponent(classId) }, teacher(sub));
  const asStudent = id => studentLessons({ method: "GET", url: "https://x/api/student-tutoring-lessons" }, { container: mem.container, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1 } }) });
  const lessonDocs = classId => mem.names("platform/tutoring-lessons/" + classId + "/").map(n => mem.getJson(n));
  const audits = () => mem.names("platform/audit/").map(n => mem.getJson(n));
  return { mem, post, get, asStudent, lessonDocs, audits, teacher };
}
const create = (ctx, over = {}, sub) => ctx.post({ action: "create", classId: "t1", title: "الحصة الأولى: الحلقات", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, teacherNote: SECRET, ...over }, sub);

describe("TU1 — the teacher plans lessons in a tutoring class", () => {
  it("creates a planned lesson with a private note, lists it, and audits ids and field names but never the text", async () => {
    const ctx = setup();
    const r = await create(ctx);
    expect(r.status).toBe(200);
    expect(r.jsonBody.lesson).toMatchObject({ title: "الحصة الأولى: الحلقات", status: "planned", scheduledAt: "2026-12-01T15:00:00.000Z", durationMinutes: 60, teacherNote: SECRET, revision: 1, assignments: [] });
    const list = await ctx.get("t1");
    expect(list.status).toBe(200);
    expect(list.jsonBody.lessons.map(l => l.lessonId)).toEqual([r.jsonBody.lesson.lessonId]);
    const event = ctx.audits().find(a => a.action === "tutoring.lesson.create");
    expect(event.details.classId).toBe("t1");
    expect(JSON.stringify(ctx.audits())).not.toContain(SECRET);
  });

  it("a repeated create with the same request key is the same lesson (one document, one audit event)", async () => {
    const ctx = setup();
    const [a, b] = await Promise.all([create(ctx, { requestKey: "k-lesson-0001" }), create(ctx, { requestKey: "k-lesson-0001" })]);
    expect(a.jsonBody.lesson.lessonId).toBe(b.jsonBody.lesson.lessonId);
    expect(ctx.lessonDocs("t1")).toHaveLength(1);
    expect(ctx.audits().filter(e => e.action === "tutoring.lesson.create")).toHaveLength(1);
    expect((await create(ctx, { requestKey: "bad key" })).status).toBe(400);
  });

  it("refuses an invalid lesson without writing: no title, bad date, bad duration, an over-long note", async () => {
    const ctx = setup();
    for (const over of [{ title: "" }, { title: "   " }, { title: 5 }, { scheduledAt: "tomorrow" }, { scheduledAt: "1990-01-01T00:00:00Z" }, { durationMinutes: -5 }, { durationMinutes: 1.5 }, { durationMinutes: "60" }, { teacherNote: "x".repeat(4001) }, { teacherNote: 7 }]) {
      const r = await create(ctx, over);
      expect(r.status, JSON.stringify(over)).toBe(400);
    }
    expect(ctx.lessonDocs("t1")).toEqual([]);
  });

  it("keeps line breaks in a note and removes the bidi overrides that could disguise text", async () => {
    const ctx = setup();
    const r = await create(ctx, { teacherNote: "سطر أول\r\nسطر ثانٍ\u202E مخفي\n\n\n\nبعد" });
    expect(r.jsonBody.lesson.teacherNote).toBe("سطر أول\nسطر ثانٍ مخفي\n\nبعد");
  });
});

describe("TU1 — the class decides: tenancy, type and archive", () => {
  it("another teacher's tutoring class answers exactly like a missing one (404), reads and writes", async () => {
    const ctx = setup();
    const miss = await ctx.get("does-not-exist");
    const other = await ctx.get("tB");
    expect(other.status).toBe(404);
    expect(other.jsonBody).toEqual(miss.jsonBody);
    expect((await create(ctx, { classId: "tB" })).status).toBe(404);
    expect(ctx.lessonDocs("tB")).toEqual([]);
  });

  it("a regular class has no lessons: reads and writes are refused by the server (409 NOT_TUTORING_CLASS)", async () => {
    const ctx = setup();
    const r = await create(ctx, { classId: "r1" });
    expect(r.status).toBe(409);
    expect(r.jsonBody.code).toBe("NOT_TUTORING_CLASS");
    expect((await ctx.get("r1")).jsonBody.code).toBe("NOT_TUTORING_CLASS");
    expect(ctx.lessonDocs("r1")).toEqual([]);
  });

  it("a class turned regular keeps its lessons stored but unreachable, and they come back when it is turned back", async () => {
    const ctx = setup();
    const id = (await create(ctx)).jsonBody.lesson.lessonId;
    const setType = classType => classrooms({ method: "POST", url: "https://x/api/classrooms", json: async () => ({ action: "setClassType", classId: "t1", classType }) }, ctx.teacher());
    expect((await setType("regular")).status).toBe(200);
    expect((await ctx.get("t1")).status).toBe(409);
    expect((await ctx.asStudent("s1")).jsonBody.classes).toEqual([]);
    expect(ctx.lessonDocs("t1").map(l => l.lessonId)).toEqual([id]);
    await setType("tutoring");
    expect((await ctx.get("t1")).jsonBody.lessons.map(l => l.lessonId)).toEqual([id]);
  });

  it("an archived tutoring class is read-only (403) but its lessons stay readable", async () => {
    const ctx = setup();
    expect((await create(ctx, { classId: "tOld" })).status).toBe(403);
    expect((await ctx.get("tOld")).status).toBe(200);
  });

  it("an unknown action is refused (400) and a malformed class id is never used as a storage path", async () => {
    const ctx = setup();
    expect((await ctx.post({ action: "deleteAll", classId: "t1" })).status).toBe(400);
    expect((await ctx.post({ action: "create", classId: "../users/s1", title: "x" })).status).toBe(404);
  });
});

describe("TU1 — updating a lesson, its status and its tasks", () => {
  it("update asserts the revision it was composed from: a stale device is refused (409) and writes nothing", async () => {
    const ctx = setup();
    const lesson = (await create(ctx)).jsonBody.lesson;
    const first = await ctx.post({ action: "update", classId: "t1", lessonId: lesson.lessonId, expectedRevision: 1, title: "عنوان جديد" });
    expect(first.status).toBe(200);
    expect(first.jsonBody.lesson.revision).toBe(2);
    const stale = await ctx.post({ action: "update", classId: "t1", lessonId: lesson.lessonId, expectedRevision: 1, title: "من جهاز قديم" });
    expect(stale.status).toBe(409);
    expect(stale.jsonBody.code).toBe("LESSON_STALE");
    expect(ctx.lessonDocs("t1")[0].title).toBe("عنوان جديد");
    for (const expectedRevision of [undefined, "2", 0, 2.5]) expect((await ctx.post({ action: "update", classId: "t1", lessonId: lesson.lessonId, expectedRevision, title: "x" })).status).toBe(400);
  });

  it("a student note is accepted for a student of this class (home or shared) and refused for anyone else", async () => {
    const ctx = setup();
    const lesson = (await create(ctx)).jsonBody.lesson;
    const ok = await ctx.post({ action: "update", classId: "t1", lessonId: lesson.lessonId, expectedRevision: 1, studentNotes: { s1: "أحسنت", s3: "راجع الحلقات" } });
    expect(ok.status).toBe(200);
    expect(ok.jsonBody.lesson.studentNotes).toEqual({ s1: "أحسنت", s3: "راجع الحلقات" });
    for (const id of ["s4", "s5", "nobody"]) {
      const r = await ctx.post({ action: "update", classId: "t1", lessonId: lesson.lessonId, expectedRevision: 2, studentNotes: { [id]: "x" } });
      expect(r.status, id).toBe(400);
      expect(r.jsonBody.code).toBe("STUDENT_NOT_IN_CLASS");
    }
    expect(ctx.lessonDocs("t1")[0].revision).toBe(2);
  });

  it("status: done stamps the completion time, back to planned clears it; the same status writes nothing", async () => {
    const ctx = setup();
    const lesson = (await create(ctx)).jsonBody.lesson;
    const done = await ctx.post({ action: "setStatus", classId: "t1", lessonId: lesson.lessonId, status: "done" });
    expect(done.jsonBody.lesson.status).toBe("done");
    expect(done.jsonBody.lesson.completedAt).not.toBe("");
    const again = await ctx.post({ action: "setStatus", classId: "t1", lessonId: lesson.lessonId, status: "done" });
    expect(again.jsonBody.unchanged).toBe(true);
    expect(ctx.lessonDocs("t1")[0].revision).toBe(2);
    const back = await ctx.post({ action: "setStatus", classId: "t1", lessonId: lesson.lessonId, status: "planned" });
    expect(back.jsonBody.lesson.completedAt).toBe("");
    expect((await ctx.post({ action: "setStatus", classId: "t1", lessonId: lesson.lessonId, status: "deleted" })).status).toBe(400);
  });

  it("links only an assignment of the same class, once; unlinks it; never changes the assignment itself", async () => {
    const ctx = setup();
    const lesson = (await create(ctx)).jsonBody.lesson;
    const before = JSON.stringify(ctx.mem.getJson(ASG("a1")));
    const link = await ctx.post({ action: "linkAssignment", classId: "t1", lessonId: lesson.lessonId, assignmentId: "a1" });
    expect(link.jsonBody.lesson.assignments).toEqual([{ assignmentId: "a1", title: "مهمة a1", status: "published", dueAt: "2026-12-10T10:00:00.000Z" }]);
    expect((await ctx.post({ action: "linkAssignment", classId: "t1", lessonId: lesson.lessonId, assignmentId: "a1" })).jsonBody.unchanged).toBe(true);
    for (const assignmentId of ["aR", "missing", "../x"]) expect((await ctx.post({ action: "linkAssignment", classId: "t1", lessonId: lesson.lessonId, assignmentId })).status, assignmentId).toBe(404);
    expect(ctx.lessonDocs("t1")[0].assignmentIds).toEqual(["a1"]);
    await ctx.post({ action: "unlinkAssignment", classId: "t1", lessonId: lesson.lessonId, assignmentId: "a1" });
    expect(ctx.lessonDocs("t1")[0].assignmentIds).toEqual([]);
    expect(JSON.stringify(ctx.mem.getJson(ASG("a1")))).toBe(before);
  });

  it("a lesson of another class is not found through this class", async () => {
    const ctx = setup();
    const lesson = (await create(ctx)).jsonBody.lesson;
    ctx.mem.setJson(CLASS("t2"), cls("t2", "teacher-a", { classType: "tutoring" }));
    expect((await ctx.post({ action: "setStatus", classId: "t2", lessonId: lesson.lessonId, status: "done" })).status).toBe(404);
  });
});

describe("TU1 — «حصصي»: what a student sees", () => {
  async function plannedAndDone(ctx) {
    const planned = (await create(ctx, { title: "قادمة", scheduledAt: "2026-12-20T15:00:00.000Z" })).jsonBody.lesson;
    const done = (await create(ctx, { title: "سابقة", scheduledAt: "2026-11-20T15:00:00.000Z" })).jsonBody.lesson;
    for (const l of [planned, done]) {
      await ctx.post({ action: "linkAssignment", classId: "t1", lessonId: l.lessonId, assignmentId: "a1" });
      await ctx.post({ action: "linkAssignment", classId: "t1", lessonId: l.lessonId, assignmentId: "a2" });
    }
    for (const l of [planned, done]) await ctx.post({ action: "update", classId: "t1", lessonId: l.lessonId, expectedRevision: 3, studentSummary: "ملخص للمجموعة", studentNotes: { s1: "ملاحظتك يا s1", s2: OTHER_NOTE } });
    await ctx.post({ action: "setStatus", classId: "t1", lessonId: done.lessonId, status: "done" });
    return { planned, done };
  }

  it("never the teacher's note, never another student's note; the summary and own note only after the lesson", async () => {
    const ctx = setup();
    const { planned, done } = await plannedAndDone(ctx);
    const r = await ctx.asStudent("s1");
    expect(r.status).toBe(200);
    const text = JSON.stringify(r.jsonBody);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(OTHER_NOTE);
    expect(text).not.toContain("teacherNote");
    expect(text).not.toContain("studentNotes");
    const [klass] = r.jsonBody.classes;
    expect(klass.classId).toBe("t1");
    expect(klass.lessons.map(l => l.lessonId)).toEqual([planned.lessonId, done.lessonId]);
    const [p, d] = klass.lessons;
    expect(p.studentSummary).toBeUndefined();
    expect(p.myNote).toBeUndefined();
    expect(d.studentSummary).toBe("ملخص للمجموعة");
    expect(d.myNote).toBe("ملاحظتك يا s1");
  });

  it("lists a linked assignment only when it is published in that class", async () => {
    const ctx = setup();
    await plannedAndDone(ctx);
    const lessons = (await ctx.asStudent("s1")).jsonBody.classes[0].lessons;
    for (const l of lessons) expect(l.assignments.map(a => a.assignmentId)).toEqual(["a1"]);
  });

  it("a shared student sees the class; a student of a regular class only sees nothing; another class's student sees nothing", async () => {
    const ctx = setup();
    await plannedAndDone(ctx);
    const shared = (await ctx.asStudent("s3")).jsonBody.classes;
    expect(shared.map(c => c.classId)).toEqual(["t1"]);
    expect(JSON.stringify(shared)).not.toContain("ملاحظتك يا s1");
    expect((await ctx.asStudent("s4")).jsonBody.classes).toEqual([]);
  });

  it("an archived student session is refused; a storage error is a 503, never an empty page", async () => {
    const ctx = setup();
    expect((await ctx.asStudent("s5")).status).toBe(401);
    const broken = await studentLessons({ method: "GET", url: "https://x/api/student-tutoring-lessons" }, { container: ctx.mem.container, requireStudentAuth: () => ({ ok: true, user: { sub: "s1", sv: 1 } }), listBlobNames: async () => { throw new Error("storage down"); } });
    expect(broken.status).toBe(503);
  });

  it("a malformed stored lesson is withheld from both teacher and student, never shown raw", async () => {
    const ctx = setup();
    ctx.mem.setJson("platform/tutoring-lessons/t1/les-bad.json", { lessonId: "les-bad", classId: "t1", teacherNote: SECRET });
    expect((await ctx.get("t1")).jsonBody.lessons).toEqual([]);
    expect(JSON.stringify((await ctx.asStudent("s1")).jsonBody)).not.toContain(SECRET);
  });
});

describe("TU1 — the dashboard flags a tutoring class (so «حصصي» is asked for only when there is one)", () => {
  const dashboardOf = async (ctx, id) => {
    const { handler: dashboard } = await import("../src/functions/student-dashboard.js");
    return dashboard({ method: "GET", url: "https://x/api/student-dashboard", headers: { get: () => null } }, { container: ctx.mem.container, getContainer: () => ctx.mem.container, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1, role: "student" } }), recordGlobalRankMilestone: async () => {}, aggregateRecognition: async () => new Map(), recordAchievementIfEligible: async () => {} }, { logInfo() {}, logWarn() {}, logError() {} });
  };

  it("a tutoring class carries tutoring:true (home or shared); a regular class entry has no such field", async () => {
    const ctx = setup();
    const home = await dashboardOf(ctx, "s1");
    expect(home.status).toBe(200);
    expect(home.jsonBody.classes).toEqual([expect.objectContaining({ classId: "t1", shared: false, tutoring: true })]);
    const shared = (await dashboardOf(ctx, "s3")).jsonBody.classes;
    expect(shared.find(c => c.classId === "r1")).not.toHaveProperty("tutoring");
    expect(shared.find(c => c.classId === "t1")).toMatchObject({ shared: true, tutoring: true });
    const regular = (await dashboardOf(ctx, "s4")).jsonBody.classes;
    expect(regular).toHaveLength(1);
    expect(regular[0]).not.toHaveProperty("tutoring");
  });
});

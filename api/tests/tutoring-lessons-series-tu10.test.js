import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { handler as lessonsHandler } from "../src/functions/manage-tutoring-lessons.js";
import { handler as studentLessons } from "../src/functions/student-tutoring-lessons.js";
import { uploadJsonConditional } from "../src/lib/platform-storage.js";
import { runLessonReminderSweep } from "../src/lib/tutoring-lesson-reminder.js";

// Tadris+ TU10 — «تتكرر أسبوعيًا»: a weekly series of lessons, created at once (docs/enterprise-tutoring-recurring-lessons.md). The
// server checks the weekly spacing, writes every lesson create-only under an id derived from the request key (a retry after a partial
// failure completes the series and writes nothing twice), counts the class's lesson limit, and each lesson is an ordinary lesson after.
// TEST data only.
const CLASS = id => "platform/classes/" + id + ".json";
const USER = id => "platform/users/" + id + ".json";
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, grade: "12", schoolYear: "2026-2027", active: true, studentIds: [], programCodes: [], ownerId, createdAt: "2026-09-01T00:00:00.000Z", ...over });
const stu = (userId, classId) => ({ schemaVersion: 3, role: "student", userId, classId, displayName: "طالب " + userId, code: "c" + userId, active: true, archived: false, authVersion: 1 });
const WEEK = 7 * 24 * 3600 * 1000;
const weekly = (startIso, n, shift = () => 0) => Array.from({ length: n }, (_, i) => new Date(Date.parse(startIso) + i * WEEK + shift(i)).toISOString());

function setup(extra = {}) {
  const mem = createMemoryContainer({
    [CLASS("t1")]: cls("t1", "teacher-a", { classType: "tutoring", studentIds: ["s1"] }),
    [CLASS("r1")]: cls("r1", "teacher-a"),
    [CLASS("tB")]: cls("tB", "teacher-b", { classType: "tutoring" }),
    [CLASS("tOld")]: cls("tOld", "teacher-a", { classType: "tutoring", status: "archived", active: false }),
    [USER("s1")]: stu("s1", "t1"),
    ...extra
  });
  const deps = (sub = "teacher-a", over = {}) => ({ requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }), container: mem.container, ...over });
  const post = (body, sub, over) => lessonsHandler({ method: "POST", url: "https://x/api/tutoring-lessons", json: async () => body }, deps(sub, over));
  const get = classId => lessonsHandler({ method: "GET", url: "https://x/api/tutoring-lessons?classId=" + classId }, deps());
  const lessonDocs = classId => mem.names("platform/tutoring-lessons/" + classId + "/").map(n => mem.getJson(n));
  const creates = () => mem.names("platform/audit/").map(n => mem.getJson(n)).filter(a => a.action === "tutoring.lesson.create");
  const asStudent = id => studentLessons({ method: "GET", url: "https://x/api/student-tutoring-lessons" }, { container: mem.container, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1 } }) });
  return { mem, post, get, lessonDocs, creates, asStudent };
}
const series = (ctx, over = {}, sub, deps) => ctx.post({ action: "create", classId: "t1", title: "حصة الرياضيات", durationMinutes: 60, teacherNote: "ملاحظتي", weeklyScheduledAts: weekly("2026-12-01T15:00:00.000Z", 4), requestKey: "k-series-0001", ...over }, sub, deps);

describe("TU10 — a weekly series of lessons", () => {
  it("creates one ordinary planned lesson per week, numbered «n of N», one audit event each", async () => {
    const ctx = setup();
    const r = await series(ctx);
    expect(r.status).toBe(200);
    expect(r.jsonBody.created).toBe(4);
    expect(r.jsonBody.lessons.map(l => l.scheduledAt)).toEqual(weekly("2026-12-01T15:00:00.000Z", 4));
    expect(r.jsonBody.lessons.map(l => l.series.index)).toEqual([1, 2, 3, 4]);
    for (const l of r.jsonBody.lessons) expect(l).toMatchObject({ title: "حصة الرياضيات", status: "planned", durationMinutes: 60, teacherNote: "ملاحظتي", revision: 1, series: { seriesId: r.jsonBody.series.seriesId, count: 4 } });
    expect(new Set(r.jsonBody.lessons.map(l => l.lessonId)).size).toBe(4);
    expect(r.jsonBody.lesson.lessonId).toBe(r.jsonBody.lessons[0].lessonId);
    expect(ctx.lessonDocs("t1")).toHaveLength(4);
    expect(ctx.creates().map(a => a.details.seriesIndex).sort()).toEqual([1, 2, 3, 4]);
    const list = await ctx.get("t1");
    expect(list.jsonBody.lessons).toHaveLength(4);
  });

  it("keeps the local hour across a daylight-saving change: a gap of 7 days ± 1 hour is weekly; anything else is refused, nothing written", async () => {
    const ctx = setup();
    const dst = weekly("2026-03-20T15:00:00.000Z", 3, i => (i >= 2 ? -3600 * 1000 : 0));
    expect((await series(ctx, { weeklyScheduledAts: dst, requestKey: "k-series-dst1" })).status).toBe(200);
    const bad = [
      weekly("2026-12-01T15:00:00.000Z", 3, i => (i === 2 ? 3600 * 1000 + 60 * 1000 : 0)),     // 7 days + 61 minutes
      weekly("2026-12-01T15:00:00.000Z", 3, i => (i === 2 ? -WEEK : 0)),                        // a repeat of the week before
      [...weekly("2026-12-01T15:00:00.000Z", 3)].reverse(),                                       // not in order
      ["2026-12-01T15:00:00.000Z", "2026-12-03T15:00:00.000Z"],                                    // two days apart
      weekly("2026-12-01T15:00:00.000Z", 1), weekly("2026-12-01T15:00:00.000Z", 17), [], "2026-12-01T15:00:00.000Z",
      ["2026-12-01T15:00:00.000Z", ""], ["2026-12-01T15:00:00.000Z", "next week"]
    ];
    for (const times of bad) {
      const r = await series(ctx, { weeklyScheduledAts: times, requestKey: "k-series-bad1" });
      expect(r.status, JSON.stringify(times)).toBe(400);
      expect(r.jsonBody.code).toBe("LESSON_SERIES_INVALID");
    }
    expect(ctx.lessonDocs("t1")).toHaveLength(3);
    expect((await series(ctx, { weeklyScheduledAts: weekly("2026-12-01T15:00:00.000Z", 16), requestKey: "k-series-16" })).jsonBody.created).toBe(16);
  });

  it("needs a request key and no single time beside the series; the title is still required", async () => {
    const ctx = setup();
    expect((await series(ctx, { requestKey: undefined })).status).toBe(400);
    expect((await series(ctx, { requestKey: "bad key" })).status).toBe(400);
    expect((await series(ctx, { scheduledAt: "2026-12-01T15:00:00.000Z" })).jsonBody.code).toBe("LESSON_SERIES_INVALID");
    expect((await series(ctx, { title: "" })).status).toBe(400);
    expect(ctx.lessonDocs("t1")).toEqual([]);
  });

  it("a repeated request is the same series: nothing written twice", async () => {
    const ctx = setup();
    const [a, b] = await Promise.all([series(ctx), series(ctx)]);
    expect(a.status).toBe(200); expect(b.status).toBe(200);
    expect(a.jsonBody.lessons.map(l => l.lessonId)).toEqual(b.jsonBody.lessons.map(l => l.lessonId));
    const again = await series(ctx);
    expect(again.jsonBody).toMatchObject({ duplicate: true, created: 0 });
    expect(ctx.lessonDocs("t1")).toHaveLength(4);
    expect(ctx.creates()).toHaveLength(4);
  });

  it("a storage failure in the middle: the retry with the same key writes only the missing lessons", async () => {
    const ctx = setup();
    let n = 0;
    const failing = { uploadJsonConditional: async (...args) => { if (++n === 3) throw new Error("storage down"); return uploadJsonConditional(...args); } };
    expect((await series(ctx, {}, undefined, failing)).status).toBe(500);
    expect(ctx.lessonDocs("t1")).toHaveLength(2);
    const retry = await series(ctx);
    expect(retry.status).toBe(200);
    expect(retry.jsonBody.created).toBe(2);
    expect(retry.jsonBody.lessons.map(l => l.series.index)).toEqual([1, 2, 3, 4]);
    expect(ctx.lessonDocs("t1")).toHaveLength(4);
    expect(ctx.creates()).toHaveLength(4);
  });

  it("a key first used for one lesson and then for a series makes two requests, not a broken series", async () => {
    const ctx = setup();
    expect((await ctx.post({ action: "create", classId: "t1", title: "حصة", scheduledAt: "2026-12-01T15:00:00.000Z", requestKey: "k-series-0001" })).status).toBe(200);
    expect((await series(ctx)).jsonBody.created).toBe(4);
    expect(ctx.lessonDocs("t1")).toHaveLength(5);
  });

  it("an existing document under a series id that is not this series is never taken as it", async () => {
    const ctx = setup();
    const first = (await series(ctx)).jsonBody.lessons[1];
    const name = "platform/tutoring-lessons/t1/" + first.lessonId + ".json";
    ctx.mem.setJson(name, { ...ctx.mem.getJson(name), series: { seriesId: "ser-other", index: 2, count: 4 } });
    const r = await series(ctx);
    expect(r.status).toBe(500);
  });

  it("a stored series of another shape is never shown (the lesson stays, as an ordinary one)", async () => {
    const base = { schemaVersion: 1, classId: "t1", title: "x", status: "planned", assignmentIds: [], scheduledAt: "2026-12-01T15:00:00.000Z" };
    const bad = [{ seriesId: "ser-1", index: 0, count: 3 }, { seriesId: "ser-1", index: 4, count: 3 }, { seriesId: "ser-1", index: 1, count: 1 }, { seriesId: "ser-1", index: 1, count: 17 },
      { seriesId: "ser 1", index: 1, count: 3 }, { seriesId: 7, index: 1, count: 3 }, { index: 1, count: 3 }, { seriesId: "ser-1", index: "1", count: 3 }, "ser-1"];
    const extra = {};
    bad.forEach((series, i) => { extra["platform/tutoring-lessons/t1/les-b" + i + ".json"] = { ...base, lessonId: "les-b" + i, series }; });
    extra["platform/tutoring-lessons/t1/les-ok.json"] = { ...base, lessonId: "les-ok", series: { seriesId: "ser-1", index: 2, count: 3, extra: "dropped" } };
    const ctx = setup(extra);
    const lessons = (await ctx.get("t1")).jsonBody.lessons;
    expect(lessons).toHaveLength(bad.length + 1);
    expect(lessons.filter(l => "series" in l).map(l => [l.lessonId, l.series])).toEqual([["les-ok", { seriesId: "ser-1", index: 2, count: 3 }]]);
  });

  it("the class's lesson limit counts the whole series", async () => {
    const extra = {};
    for (let i = 0; i < 998; i++) extra["platform/tutoring-lessons/t1/les-x" + i + ".json"] = { schemaVersion: 1, lessonId: "les-x" + i, classId: "t1", title: "x", status: "planned", assignmentIds: [] };
    const ctx = setup(extra);
    const r = await series(ctx, { weeklyScheduledAts: weekly("2026-12-01T15:00:00.000Z", 3) });
    expect(r.status).toBe(409);
    expect(r.jsonBody.code).toBe("LESSON_LIMIT");
    expect((await series(ctx, { weeklyScheduledAts: weekly("2026-12-01T15:00:00.000Z", 2), requestKey: "k-series-two" })).status).toBe(200);
  });

  it("the class decides as for one lesson: another teacher's (404), a regular class (409), an archived one (403)", async () => {
    const ctx = setup();
    expect((await series(ctx, { classId: "tB" })).status).toBe(404);
    expect((await series(ctx, { classId: "tB" }, "teacher-a")).status).toBe(404);
    expect((await series(ctx, { classId: "r1" })).status).toBe(409);
    expect((await series(ctx, { classId: "tOld" })).status).toBe(403);
    expect(ctx.mem.names("platform/tutoring-lessons/")).toEqual([]);
  });

  it("afterwards each lesson is on its own: cancelling one leaves the others; the student sees them; each is reminded", async () => {
    const ctx = setup();
    const lessons = (await series(ctx, { weeklyScheduledAts: weekly("2026-12-01T15:00:00.000Z", 3) })).jsonBody.lessons;
    const c = await ctx.post({ action: "setStatus", classId: "t1", lessonId: lessons[1].lessonId, status: "cancelled" });
    expect(c.jsonBody.lesson).toMatchObject({ status: "cancelled", series: { index: 2, count: 3 } });
    expect(ctx.lessonDocs("t1").map(d => d.status).sort()).toEqual(["cancelled", "planned", "planned"]);
    const u = await ctx.post({ action: "update", classId: "t1", lessonId: lessons[2].lessonId, expectedRevision: 1, scheduledAt: "2026-12-16T16:00:00.000Z" });
    expect(u.status).toBe(200);
    const seen = (await ctx.asStudent("s1")).jsonBody.classes[0].lessons;
    expect(seen).toHaveLength(3);
    expect(JSON.stringify(seen)).not.toContain("ملاحظتي");
    const sweep = await runLessonReminderSweep(ctx.mem.container, { nowMs: Date.parse("2026-12-01T14:30:00.000Z") });
    expect(sweep.reminded).toBe(1);
  });
});

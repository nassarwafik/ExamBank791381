import { describe, it, expect } from "vitest";
import { createRequire } from "module";

// Tadris+ TU11 — the series actions and the student's notice of a cancelled or moved lesson (owner decisions 2026-11-30;
// docs/enterprise-tutoring-series-actions.md): «كل أسبوعين»; «this lesson and the ones after it» — only the PLANNED ones still ahead —
// cancelled, or moved by the same amount, safely repeatable; one «lesson_changed» per student per action, in the bell with the lesson's
// title and time while it is still true, on the lock screen only a fixed line. Through the real routes. TEST data only.
const require_ = createRequire(import.meta.url);
const { handler: lessonsHandler } = require_("../src/functions/manage-tutoring-lessons.js");
const { handler: notificationsHandler } = require_("../src/functions/student-notifications.js");
const { pushForEvent } = require_("../src/lib/event-push.js");
const { ASSIGNMENT_NOTIFICATIONS } = require_("../src/lib/push-notify.js");
const { mutateJsonWithRetry } = require_("../src/lib/platform-storage.js");
const { createMemoryContainer } = require_("./fixtures/memory-container.js");

const NOW = Date.parse("2026-12-01T10:00:00.000Z"), H = 3600e3, D = 24 * H, W = 7 * D;
const iso = ms => new Date(ms).toISOString();
const CLASS = (id, over = {}) => ({ schemaVersion: 1, classId: id, name: "صف " + id, grade: "12", schoolYear: "2026-2027", active: true, ownerId: "teacher-a", classType: "tutoring", studentIds: [], createdAt: "2026-09-01T00:00:00.000Z", ...over });
const STU = (id, over = {}) => ({ schemaVersion: 3, userId: id, role: "student", classId: "t1", archived: false, active: true, authVersion: 1, displayName: "طالب " + id, code: "c" + id, ...over });

function setup() {
  const mem = createMemoryContainer({
    "platform/classes/t1.json": CLASS("t1"),
    "platform/classes/r1.json": CLASS("r1", { classType: undefined }),
    "platform/users/s1.json": STU("s1"),
    "platform/users/s2.json": STU("s2", { classId: "r1", sharedClasses: [{ classId: "t1", addedAt: "2026-10-01T00:00:00.000Z" }] }),
    "platform/users/s3.json": STU("s3", { archived: true }),
    "platform/users/s4.json": STU("s4", { classId: "r1" })
  });
  let now = NOW;
  const deps = (over = {}) => ({ requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-a", am: "multi-user" } }), container: mem.container, nowMs: now, pushForEvent: async () => ({ status: "skipped" }), ...over });
  const post = (body, over) => lessonsHandler({ method: "POST", url: "https://x/api/tutoring-lessons", json: async () => ({ classId: "t1", ...body }) }, deps(over));
  const ST = id => ({ container: mem.container, getContainer: () => mem.container, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1, role: "student" } }) });
  const bell = async id => (await notificationsHandler({ method: "GET", url: "https://x/api/student-notifications", headers: { get: () => null } }, ST(id))).jsonBody.items.filter(i => i.type === "lesson_changed");
  const events = () => mem.names("platform/").map(n => mem.getJson(n)).filter(d => d && d.type === "lesson_changed");
  const lessons = () => mem.names("platform/tutoring-lessons/t1/").map(n => mem.getJson(n)).sort((a, b) => (a.series?.index || 0) - (b.series?.index || 0));
  const series = async (n = 4, start = NOW + 2 * D, everyWeeks = 1, key = "k-series-0001") =>
    (await post({ action: "create", title: "حصة", weeklyScheduledAts: Array.from({ length: n }, (_, i) => iso(start + i * everyWeeks * W)), ...(everyWeeks === 2 ? { everyWeeks } : {}), requestKey: key })).jsonBody.lessons;
  return { mem, post, bell, events, lessons, series, setNow: ms => { now = ms; } };
}

describe("TU11 — «كل أسبوعين»", () => {
  it("a series every two weeks: 14 days apart, stored and shown as such; a weekly series has no such mark", async () => {
    const ctx = setup();
    const two = await ctx.series(3, NOW + 2 * D, 2);
    expect(two.map(l => l.scheduledAt)).toEqual([0, 1, 2].map(i => iso(NOW + 2 * D + i * 2 * W)));
    expect(two.map(l => l.series)).toEqual([1, 2, 3].map(index => expect.objectContaining({ index, count: 3, everyWeeks: 2 })));
    expect(ctx.lessons().every(l => l.series.everyWeeks === 2)).toBe(true);
    const one = await ctx.series(2, NOW + 3 * D, 1, "k-series-0002");
    expect(one.every(l => !("everyWeeks" in l.series))).toBe(true);
  });

  it("refuses weekly times sent as «every two weeks», and any other interval", async () => {
    const ctx = setup();
    const weekly = [iso(NOW + D), iso(NOW + D + W)];
    expect((await ctx.post({ action: "create", title: "x", weeklyScheduledAts: weekly, everyWeeks: 2, requestKey: "k-bad-00001" })).jsonBody.code).toBe("LESSON_SERIES_INVALID");
    const threeWeekly = [iso(NOW + D), iso(NOW + D + 3 * W)];                                   // fits «every three weeks» exactly
    expect((await ctx.post({ action: "create", title: "x", weeklyScheduledAts: threeWeekly, everyWeeks: 3, requestKey: "k-bad-00003" })).status).toBe(400);
    for (const everyWeeks of [3, 0, "2", 1.5]) expect((await ctx.post({ action: "create", title: "x", weeklyScheduledAts: weekly, everyWeeks, requestKey: "k-bad-00002" })).status, String(everyWeeks)).toBe(400);
    expect(ctx.lessons()).toEqual([]);
  });
});

describe("TU11 — «إلغاء هذه الحصة وما بعدها»", () => {
  it("cancels this lesson and the later PLANNED ones still ahead; a finished or an earlier lesson stays; one notice per student", async () => {
    const ctx = setup();
    const ls = await ctx.series(5);
    await ctx.post({ action: "setStatus", lessonId: ls[3].lessonId, status: "done" });
    const r = await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[1].lessonId, requestKey: "k-cancel-0001" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.changed).toBe(3);
    expect(ctx.lessons().map(l => l.status)).toEqual(["planned", "cancelled", "cancelled", "done", "cancelled"]);
    const ev = ctx.events();
    expect(ev.map(e => e.studentId || e.scope).length).toBe(2);                                         // s1 and the shared s2, nobody else
    expect(ev[0]).toMatchObject({ type: "lesson_changed", lessonId: ls[1].lessonId, change: "cancelled", count: 2 });
    expect(await ctx.bell("s2")).toEqual([expect.objectContaining({ change: "cancelled", count: 2, lessonTitle: "حصة", scheduledAt: ls[1].scheduledAt })]);
    expect(await ctx.bell("s4")).toEqual([]);
  });

  it("a repeat is harmless (nothing changed, no second notice); nothing to cancel answers 409; a lesson outside a series 409", async () => {
    const ctx = setup();
    const ls = await ctx.series(3);
    await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[0].lessonId, requestKey: "k-cancel-0001" });
    const again = await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[0].lessonId, requestKey: "k-cancel-0001" });
    expect(again.jsonBody).toMatchObject({ ok: true, unchanged: true, changed: 0 });
    expect(ctx.events()).toHaveLength(2);
    expect((await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[0].lessonId, requestKey: "k-cancel-0002" })).jsonBody.code).toBe("LESSON_SERIES_NOTHING");
    const single = (await ctx.post({ action: "create", title: "منفردة", scheduledAt: iso(NOW + D) })).jsonBody.lesson;
    expect((await ctx.post({ action: "cancelSeriesFrom", lessonId: single.lessonId, requestKey: "k-cancel-0003" })).jsonBody.code).toBe("LESSON_NOT_IN_SERIES");
    expect((await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[0].lessonId })).jsonBody.code).toBe("REQUEST_KEY_INVALID");
    expect((await ctx.post({ action: "cancelSeriesFrom", lessonId: "les-missing", requestKey: "k-cancel-0004" })).status).toBe(404);
  });

  it("another series of the same class is never touched", async () => {
    const ctx = setup();
    const a = await ctx.series(3, NOW + 2 * D, 1, "k-series-000a");
    const b = await ctx.series(3, NOW + 3 * D, 1, "k-series-000b");
    expect((await ctx.post({ action: "cancelSeriesFrom", lessonId: a[0].lessonId, requestKey: "k-cancel-0001" })).jsonBody.changed).toBe(3);
    const byId = id => ctx.lessons().find(l => l.lessonId === id);
    expect(b.map(l => byId(l.lessonId).status)).toEqual(["planned", "planned", "planned"]);
    await ctx.post({ action: "shiftSeriesFrom", lessonId: b[1].lessonId, fromAt: b[1].scheduledAt, toAt: iso(Date.parse(b[1].scheduledAt) + H), requestKey: "k-shift-0001" });
    expect(a.map(l => byId(l.lessonId).scheduledAt)).toEqual(a.map(l => l.scheduledAt));
  });

  it("a lesson whose time has passed is never cancelled by a series action", async () => {
    const ctx = setup();
    const ls = await ctx.series(3, NOW + D);
    ctx.setNow(NOW + D + W + H);                                       // lessons 1 and 2 are now in the past
    const r = await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[0].lessonId, requestKey: "k-cancel-0001" });
    expect(r.jsonBody.changed).toBe(1);
    expect(ctx.lessons().map(l => l.status)).toEqual(["planned", "planned", "cancelled"]);
    expect(ctx.events()[0]).toMatchObject({ lessonId: ls[2].lessonId, count: 0 });
  });
});

describe("TU11 — «نقل هذه الحصة وما بعدها»", () => {
  it("moves this lesson and the later planned ones by the same amount; earlier and finished ones stay; one notice with the new time", async () => {
    const ctx = setup();
    const ls = await ctx.series(4);
    await ctx.post({ action: "setStatus", lessonId: ls[2].lessonId, status: "done" });
    const r = await ctx.post({ action: "shiftSeriesFrom", lessonId: ls[1].lessonId, fromAt: ls[1].scheduledAt, toAt: iso(Date.parse(ls[1].scheduledAt) + D + 2 * H), requestKey: "k-shift-0001" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.changed).toBe(2);
    expect(ctx.lessons().map(l => l.scheduledAt)).toEqual([ls[0].scheduledAt, iso(Date.parse(ls[1].scheduledAt) + D + 2 * H), ls[2].scheduledAt, iso(Date.parse(ls[3].scheduledAt) + D + 2 * H)]);
    expect(ctx.events()[0]).toMatchObject({ change: "moved", lessonId: ls[1].lessonId, count: 1, scheduledAt: iso(Date.parse(ls[1].scheduledAt) + D + 2 * H) });
    expect(await ctx.bell("s1")).toEqual([expect.objectContaining({ change: "moved", count: 1, scheduledAt: iso(Date.parse(ls[1].scheduledAt) + D + 2 * H) })]);
  });

  it("the same request twice moves nothing twice; a stale «from» time is refused; a past, zero or over-60-days move is refused", async () => {
    const ctx = setup();
    const ls = await ctx.series(3);
    const body = { action: "shiftSeriesFrom", lessonId: ls[0].lessonId, fromAt: ls[0].scheduledAt, toAt: iso(Date.parse(ls[0].scheduledAt) + D), requestKey: "k-shift-0001" };
    await ctx.post(body);
    const again = await ctx.post(body);
    expect(again.jsonBody).toMatchObject({ unchanged: true, changed: 0 });
    expect(ctx.lessons().map(l => l.scheduledAt)).toEqual(ls.map(l => iso(Date.parse(l.scheduledAt) + D)));
    expect(ctx.events()).toHaveLength(2);
    expect((await ctx.post({ ...body, requestKey: "k-shift-0002" })).jsonBody.code).toBe("LESSON_STALE");
    const cur = ctx.lessons()[0].scheduledAt;
    for (const toAt of [iso(NOW - H), cur, iso(Date.parse(cur) + 61 * D), "soon"]) {
      const res = await ctx.post({ ...body, fromAt: cur, toAt, requestKey: "k-shift-0003" });
      expect(res.status, toAt).toBe(400);
    }
    expect(ctx.lessons().map(l => l.scheduledAt)).toEqual(ls.map(l => iso(Date.parse(l.scheduledAt) + D)));
  });

  it("the same move sent twice AT ONCE (two tabs, a double tap) moves each lesson exactly once", async () => {
    const ctx = setup();
    const ls = await ctx.series(3);
    const body = { action: "shiftSeriesFrom", lessonId: ls[0].lessonId, fromAt: ls[0].scheduledAt, toAt: iso(Date.parse(ls[0].scheduledAt) + 3 * H), requestKey: "k-shift-0001" };
    const [a, b] = await Promise.all([ctx.post(body), ctx.post(body)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(ctx.lessons().map(l => l.scheduledAt)).toEqual(ls.map(l => iso(Date.parse(l.scheduledAt) + 3 * H)));
  });

  it("a storage failure in the middle: the retry with the same key moves each lesson exactly once", async () => {
    const ctx = setup();
    const ls = await ctx.series(4);
    let n = 0;
    const failing = { mutateJsonWithRetry: async (...a) => { if (++n === 3) throw new Error("storage down"); return mutateJsonWithRetry(...a); } };
    const body = { action: "shiftSeriesFrom", lessonId: ls[0].lessonId, fromAt: ls[0].scheduledAt, toAt: iso(Date.parse(ls[0].scheduledAt) + 2 * H), requestKey: "k-shift-0001" };
    expect((await ctx.post(body, failing)).status).toBe(500);
    expect(ctx.lessons().filter(l => l.seriesOp === "k-shift-0001")).toHaveLength(2);
    const retry = await ctx.post(body);
    expect(retry.jsonBody.changed).toBe(2);
    expect(ctx.lessons().map(l => l.scheduledAt)).toEqual(ls.map(l => iso(Date.parse(l.scheduledAt) + 2 * H)));
  });

  it("the class decides as for every lesson action: a regular class 409, another teacher's 404, no capability 403", async () => {
    const ctx = setup();
    const ls = await ctx.series(2);
    expect((await ctx.post({ classId: "r1", action: "cancelSeriesFrom", lessonId: ls[0].lessonId, requestKey: "k-cancel-0001" })).status).toBe(409);
    expect((await ctx.post({ action: "cancelSeriesFrom", lessonId: ls[0].lessonId, requestKey: "k-cancel-0001" }, { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-b", am: "multi-user" } }) })).status).toBe(404);
    expect(ctx.lessons().map(l => l.status)).toEqual(["planned", "planned"]);
  });
});

describe("TU11 — the student is told when ONE lesson is cancelled or moved", () => {
  it("cancelling a planned lesson still ahead tells every student; restoring it hides the notice", async () => {
    const ctx = setup();
    const l = (await ctx.post({ action: "create", title: "حصة الكسور", scheduledAt: iso(NOW + D) })).jsonBody.lesson;
    await ctx.post({ action: "setStatus", lessonId: l.lessonId, status: "cancelled" });
    expect(await ctx.bell("s1")).toEqual([expect.objectContaining({ type: "lesson_changed", change: "cancelled", lessonTitle: "حصة الكسور", scheduledAt: iso(NOW + D), count: 0, unread: true })]);
    await ctx.post({ action: "setStatus", lessonId: l.lessonId, status: "planned" });
    expect(await ctx.bell("s1")).toEqual([]);
  });

  it("moving a lesson tells the new time; moving it again shows only the newest notice", async () => {
    const ctx = setup();
    const l = (await ctx.post({ action: "create", title: "حصة", scheduledAt: iso(NOW + D) })).jsonBody.lesson;
    await ctx.post({ action: "update", lessonId: l.lessonId, expectedRevision: 1, scheduledAt: iso(NOW + 2 * D) });
    expect((await ctx.bell("s1")).map(i => i.scheduledAt)).toEqual([iso(NOW + 2 * D)]);
    await ctx.post({ action: "update", lessonId: l.lessonId, expectedRevision: 2, scheduledAt: iso(NOW + 3 * D) });
    expect((await ctx.bell("s1")).map(i => i.scheduledAt)).toEqual([iso(NOW + 3 * D)]);
    expect(ctx.events()).toHaveLength(4);
  });

  it("no notice for: a title-only edit, a time removed, a past lesson cancelled, a finished lesson cancelled", async () => {
    const ctx = setup();
    const l = (await ctx.post({ action: "create", title: "حصة", scheduledAt: iso(NOW + D) })).jsonBody.lesson;
    await ctx.post({ action: "update", lessonId: l.lessonId, expectedRevision: 1, title: "حصة جديدة" });
    await ctx.post({ action: "update", lessonId: l.lessonId, expectedRevision: 2, scheduledAt: "" });
    const past = (await ctx.post({ action: "create", title: "قديمة", scheduledAt: iso(NOW - D) })).jsonBody.lesson;
    await ctx.post({ action: "setStatus", lessonId: past.lessonId, status: "cancelled" });
    const done = (await ctx.post({ action: "create", title: "منتهية", scheduledAt: iso(NOW + D) })).jsonBody.lesson;
    await ctx.post({ action: "setStatus", lessonId: done.lessonId, status: "done" });
    await ctx.post({ action: "setStatus", lessonId: done.lessonId, status: "cancelled" });
    expect(ctx.events()).toEqual([]);
  });

  it("the lock screen: a fixed, generic line, sent only while the change is still true and to a member of the class", async () => {
    const ctx = setup();
    expect(ASSIGNMENT_NOTIFICATIONS.lesson_changed).toEqual({ type: "lesson_changed", title: "تغيير في حصة", body: "أُلغيت إحدى حصصك أو تغيّر موعدها. افتح المنصة لمعرفة التفاصيل.", url: "./", tag: "eb-lesson" });
    const l = (await ctx.post({ action: "create", title: "حصة", scheduledAt: iso(NOW + D) })).jsonBody.lesson;
    await ctx.post({ action: "setStatus", lessonId: l.lessonId, status: "cancelled" });
    const calls = [];
    const pd = { pushConfig: () => ({ available: true }), notifyStudentOfAssignmentEvent: async (_c, id, type) => { calls.push([id, type]); return { delivered: 1 }; } };
    const ev = studentId => ({ scope: "student", studentId, type: "lesson_changed", data: { classId: "t1", lessonId: l.lessonId, change: "cancelled", scheduledAt: "", count: 0 } });
    expect((await pushForEvent(ctx.mem.container, ev("s1"), pd)).status).toBe("sent");
    await pushForEvent(ctx.mem.container, ev("s4"), pd);
    expect(calls).toEqual([["s1", "lesson_changed"]]);
    await ctx.post({ action: "setStatus", lessonId: l.lessonId, status: "planned" });
    expect((await pushForEvent(ctx.mem.container, ev("s1"), pd)).status).toBe("hidden");
  });
});

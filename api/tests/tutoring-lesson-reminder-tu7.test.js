import { describe, it, expect } from "vitest";
import { createRequire } from "module";

// Tadris+ TU7 — the automatic lesson reminder, about an hour before a planned lesson (owner decision 2026-11-29; docs/enterprise-
// individual-tutoring-tu-plan.md §13): who gets one (every student of the lesson's tutoring class, home or shared), exactly once per
// lesson time, never for a cancelled / finished / far / past lesson or a regular / archived class; the bell shows the CURRENT lesson; the
// push is generic; it rides the existing signed hourly sweep. TEST data only.
const require_ = createRequire(import.meta.url);
const { runLessonReminderSweep, lessonReminderDue, markerName, LESSON_REMINDER_LEAD_MS } = require_("../src/lib/tutoring-lesson-reminder.js");
const { signReminderRequest } = require_("../src/lib/reminder-sweep-protocol.js");
const { handler: sweepRoute } = require_("../src/functions/assignment-reminder-sweep.js");
const { handler: notificationsHandler } = require_("../src/functions/student-notifications.js");
const { pushForEvent, PUSH_EVENT_TYPES } = require_("../src/lib/event-push.js");
const { ASSIGNMENT_NOTIFICATIONS } = require_("../src/lib/push-notify.js");
const { createMemoryContainer } = require_("./fixtures/memory-container.js");

const NOW = Date.parse("2026-12-01T14:23:00.000Z"), M = 60e3, H = 60 * M;
const iso = ms => new Date(ms).toISOString();
const CLASS = (id, over = {}) => ({ schemaVersion: 1, classId: id, name: "صف " + id, active: true, status: "active", ownerId: "teacher-a", classType: "tutoring", studentIds: [], ...over });
const STU = (id, over = {}) => ({ schemaVersion: 3, userId: id, role: "student", classId: "t1", archived: false, active: true, authVersion: 1, displayName: "طالب " + id, ...over });
const LESSON = (id, classId, over = {}) => ({ schemaVersion: 1, lessonId: id, classId, ownerId: "teacher-a", title: "حصة " + id, scheduledAt: iso(NOW + 30 * M), durationMinutes: 60, status: "planned", assignmentIds: [], teacherNote: "", studentSummary: "", studentNotes: {}, revision: 1, createdAt: iso(NOW - 48 * H), updatedAt: "", completedAt: "" });
const LP = (classId, id) => "platform/tutoring-lessons/" + classId + "/" + id + ".json";
function world(extra = {}) {
  return createMemoryContainer({
    "platform/classes/t1.json": CLASS("t1"),
    "platform/classes/r1.json": CLASS("r1", { classType: undefined }),
    "platform/classes/tA.json": CLASS("tA", { status: "archived", active: false }),
    "platform/users/s1.json": STU("s1"),
    "platform/users/s2.json": STU("s2", { classId: "r1", sharedClasses: [{ classId: "t1", addedAt: iso(NOW - 10 * H) }] }),   // shares t1
    "platform/users/s3.json": STU("s3", { archived: true }),
    "platform/users/s4.json": STU("s4", { classId: "r1" }),                                                                  // another class
    "platform/users/s5.json": STU("s5", { active: false }),
    [LP("t1", "L1")]: LESSON("L1", "t1"),
    ...extra
  });
}
const noPush = { pushForEvent: async () => ({ status: "skipped" }) };
const events = (mem, type = "lesson_reminder") => mem.names("platform/").map(n => mem.getJson(n)).filter(d => d && d.type === type);

describe("TU7 — who is reminded, about an hour before, exactly once", () => {
  it("every student of the lesson's tutoring class — home and shared — not an archived, login-disabled or other-class student", async () => {
    const mem = world();
    const out = await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    expect(out).toMatchObject({ lessons: 1, considered: 2, reminded: 2, alreadySent: 0, failed: 0, truncated: false });
    const holders = id => mem.names("platform/").filter(n => n.includes("/" + id + "/") && mem.getJson(n)?.type === "lesson_reminder");
    expect([holders("s1").length, holders("s2").length, holders("s3").length, holders("s4").length, holders("s5").length]).toEqual([1, 1, 0, 0, 0]);
    expect(events(mem)).toHaveLength(2);
    expect(events(mem)[0]).toMatchObject({ scope: "student", type: "lesson_reminder", classId: "t1", lessonId: "L1", scheduledAt: iso(NOW + 30 * M) });
    expect(mem.names("platform/reminders/lessons/").sort()).toEqual([markerName("L1", "s1", iso(NOW + 30 * M)), markerName("L1", "s2", iso(NOW + 30 * M))].sort());
  });

  it("exactly once: the next run (or a replay) sends nothing new", async () => {
    const mem = world();
    await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    const again = await runLessonReminderSweep(mem.container, { nowMs: NOW + 10 * M, deps: noPush });
    expect(again).toMatchObject({ reminded: 0, alreadySent: 2 });
    expect(events(mem)).toHaveLength(2);
  });

  it("a lesson moved to another time is reminded again before its new time; the old time is never reminded twice", async () => {
    const mem = world();
    await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    mem.setJson(LP("t1", "L1"), { ...LESSON("L1", "t1"), scheduledAt: iso(NOW + 3 * H), revision: 2 });
    expect((await runLessonReminderSweep(mem.container, { nowMs: NOW + H, deps: noPush })).reminded).toBe(0);           // 2 h away: not yet
    expect((await runLessonReminderSweep(mem.container, { nowMs: NOW + 2 * H + 20 * M, deps: noPush })).reminded).toBe(2); // 40 min away
  });

  it("the window: within the next hour only — not 61 minutes away, not started, not past", () => {
    const at = ms => ({ ...LESSON("x", "t1"), scheduledAt: iso(ms) });
    expect(LESSON_REMINDER_LEAD_MS).toBe(H);
    expect(lessonReminderDue(at(NOW + 60 * M), NOW)).toBe(iso(NOW + 60 * M));
    expect(lessonReminderDue(at(NOW + M), NOW)).toBe(iso(NOW + M));
    expect(lessonReminderDue(at(NOW + 61 * M), NOW)).toBe("");
    expect(lessonReminderDue(at(NOW), NOW)).toBe("");
    expect(lessonReminderDue(at(NOW - 5 * M), NOW)).toBe("");
    expect(lessonReminderDue({ ...at(NOW + 30 * M), scheduledAt: "" }, NOW)).toBe("");
  });

  it("never for a cancelled or finished lesson, nor in a regular or archived class", async () => {
    const mem = world({
      [LP("t1", "L1")]: { ...LESSON("L1", "t1"), status: "cancelled" },
      [LP("t1", "L2")]: { ...LESSON("L2", "t1"), status: "done" },
      [LP("r1", "L3")]: LESSON("L3", "r1"),
      [LP("tA", "L4")]: LESSON("L4", "tA"),
      "platform/users/s6.json": STU("s6", { classId: "tA" }),
    });
    const out = await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    expect(out.reminded).toBe(0);
    expect(events(mem)).toHaveLength(0);
  });

  it("a lesson stored under one class that names another is never used", async () => {
    const mem = world({ [LP("t1", "L1")]: LESSON("L1", "t1"), "platform/tutoring-lessons/t1/LX.json": { ...LESSON("LX", "t1"), classId: "other" } });
    const out = await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    expect(events(mem).map(e => e.lessonId).every(id => id === "L1")).toBe(true);
    expect(out.reminded).toBe(2);
  });

  it("an unreadable class is counted as failed and never guessed; the next run retries", async () => {
    const mem = world();
    const dl = async () => { throw new Error("storage down"); };
    const out = await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: { ...noPush, downloadJsonOrNull: dl } });
    expect(out).toMatchObject({ reminded: 0, failed: 1 });
    expect(mem.names("platform/reminders/lessons/")).toHaveLength(0);
    expect((await runLessonReminderSweep(mem.container, { nowMs: NOW + 10 * M, deps: noPush })).reminded).toBe(2);
  });

  it("bounded: the run's budget is respected; the rest wait for the next run", async () => {
    const mem = world();
    const first = await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush, maxReminders: 1 });
    expect(first).toMatchObject({ considered: 2, reminded: 1, truncated: true });
    const next = await runLessonReminderSweep(mem.container, { nowMs: NOW + 10 * M, deps: noPush, maxReminders: 1 });
    expect(next).toMatchObject({ reminded: 1, alreadySent: 1 });
  });
});

describe("TU7 — the bell shows the CURRENT lesson, and only while it is planned in the student's open tutoring class", () => {
  const ST = (mem, id) => ({ container: mem.container, getContainer: () => mem.container, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1, role: "student" } }) });
  const bell = async (mem, id) => (await notificationsHandler({ method: "GET", url: "https://x/api/student-notifications", headers: { get: () => null } }, ST(mem, id))).jsonBody.items.filter(i => i.type === "lesson_reminder");

  it("the student sees «تذكير بحصة» with the lesson's current title and time; a renamed lesson shows its new title", async () => {
    const mem = world();
    await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    expect(await bell(mem, "s1")).toEqual([expect.objectContaining({ type: "lesson_reminder", lessonId: "L1", lessonTitle: "حصة L1", scheduledAt: iso(NOW + 30 * M), unread: true })]);
    mem.setJson(LP("t1", "L1"), { ...LESSON("L1", "t1"), title: "حصة الكسور", revision: 2 });
    expect((await bell(mem, "s1"))[0].lessonTitle).toBe("حصة الكسور");
    expect(await bell(mem, "s2")).toHaveLength(1);                                                                    // the shared student too
  });

  it("hidden once the lesson is cancelled, or when the class is no longer a tutoring class", async () => {
    const mem = world();
    await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: noPush });
    mem.setJson(LP("t1", "L1"), { ...LESSON("L1", "t1"), status: "cancelled", revision: 2 });
    expect(await bell(mem, "s1")).toEqual([]);
    mem.setJson(LP("t1", "L1"), LESSON("L1", "t1"));
    mem.setJson("platform/classes/t1.json", CLASS("t1", { classType: undefined }));
    expect(await bell(mem, "s1")).toEqual([]);
  });
});

describe("TU7 — the push: generic text, re-checked at send time", () => {
  const ON = () => ({ available: true });
  const sent = () => { const calls = []; return { calls, notify: async (_c, id, type) => { calls.push([id, type]); return { delivered: 1 }; } }; };
  const ev = (studentId, over = {}) => ({ scope: "student", studentId, type: "lesson_reminder", data: { classId: "t1", lessonId: "L1", scheduledAt: iso(NOW + 30 * M), ...over } });

  it("a fixed, generic lock-screen text: no lesson title, no time, no name", () => {
    expect(PUSH_EVENT_TYPES).toContain("lesson_reminder");
    expect(ASSIGNMENT_NOTIFICATIONS.lesson_reminder).toEqual({ type: "lesson_reminder", title: "تذكير بحصة", body: "لديك حصة بعد قليل. افتح المنصة لمعرفة موعدها.", url: "./", tag: "eb-lesson" });
  });

  it("sent to a member of the lesson's class while the lesson is planned; hidden when cancelled or for a non-member", async () => {
    const mem = world(), rec = sent();
    expect((await pushForEvent(mem.container, ev("s1"), { pushConfig: ON, notifyStudentOfAssignmentEvent: rec.notify })).status).toBe("sent");
    expect(rec.calls).toEqual([["s1", "lesson_reminder"]]);
    await pushForEvent(mem.container, ev("s4"), { pushConfig: ON, notifyStudentOfAssignmentEvent: rec.notify });   // not of t1
    expect(rec.calls).toHaveLength(1);
    mem.setJson(LP("t1", "L1"), { ...LESSON("L1", "t1"), status: "cancelled" });
    expect((await pushForEvent(mem.container, ev("s1"), { pushConfig: ON, notifyStudentOfAssignmentEvent: rec.notify })).status).toBe("hidden");
    expect(rec.calls).toHaveLength(1);
  });

  it("the reminder goes out through the normal event path (bell + device)", async () => {
    const mem = world(), pushed = [];
    await runLessonReminderSweep(mem.container, { nowMs: NOW, deps: { pushForEvent: async (_c, e) => { pushed.push([e.type, e.studentId]); return { status: "sent" }; } } });
    expect(pushed.sort()).toEqual([["lesson_reminder", "s1"], ["lesson_reminder", "s2"]]);
  });
});

describe("TU7 — it rides the existing signed hourly sweep", () => {
  const KEY = "r".repeat(40);
  const body = '{"version":1}';
  const req = () => ({ method: "POST", headers: new Headers(signReminderRequest({ key: KEY, timestamp: Math.floor(NOW / 1000), requestId: "req_" + "z".repeat(24), body })), text: async () => body });

  it("one signed trigger sends the assignment AND the lesson reminders, with aggregate counts only", async () => {
    const mem = world();
    const r = await sweepRoute(req(), {}, null, { env: { ASSIGNMENT_REMINDER_SWEEP_HMAC_KEY: KEY }, now: () => NOW, getContainer: () => mem.container, ...noPush });
    expect(r.status).toBe(200);
    expect(r.jsonBody).toMatchObject({ ok: true, lessons: { lessons: 1, reminded: 2, failed: 0, truncated: false } });
    expect(JSON.stringify(r.jsonBody)).not.toMatch(/s1|L1|حصة/);
  });

  it("the lessons get only what is left of the run's budget", async () => {
    const mem = world();
    let given = null;
    await sweepRoute(req(), {}, null, { env: { ASSIGNMENT_REMINDER_SWEEP_HMAC_KEY: KEY }, now: () => NOW, getContainer: () => mem.container, ...noPush,
      runReminderSweep: async () => ({ assignments: 1, considered: 498, reminded: 498, alreadySent: 0, failed: 0, truncated: false }),
      runLessonReminderSweep: async (_c, o) => { given = o.maxReminders; return { lessons: 0, considered: 0, reminded: 0, alreadySent: 0, failed: 0, truncated: false }; } });
    expect(given).toBe(2);
  });
});

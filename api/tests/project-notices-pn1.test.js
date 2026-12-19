import { describe, it, expect } from "vitest";
import { handler as studentForm } from "../src/functions/student-project-exam-form.js";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { handler as notificationsHandler } from "../src/functions/student-notifications.js";
import { handler as studentMessages } from "../src/functions/student-messages.js";
import { handler as teacherMessages } from "../src/functions/messages.js";
import { getExamFormTemplate } from "../src/lib/project-tracker/registry.js";
import { DEFERRED_KINDS } from "../src/lib/project-tracker/exam-form-answers.js";
import { directPrefix, sharedDirectPrefix } from "../src/lib/message-store.js";
import * as notices from "../src/lib/project-tracker/project-notices.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Phase PN1 — the student's project notices (docs/enterprise-project-notices-pn1.md), certified through the REAL handlers on ONE
// in-memory store: the teacher's «ذكّر» and the weekly reminder (bell + an automatic message with the link to go on), «سلّمت
// استمارتك» after the hand-in, and «مبارك! أنهيت مشروعك» with the marks after the teacher's approval — each exactly once, never with
// a mark before the hand-in, never for another student, and never able to fail the educational action.

const CODE = "794589";
const TEMPLATE = getExamFormTemplate(CODE);
const ANSWERABLE = TEMPLATE.sections.flatMap(s => s.questions).filter(q => !DEFERRED_KINDS.has(q.kind));
const SECTIONS = TEMPLATE.sections.map(s => s.sectionId);
const S1 = "s1", S2 = "s2", S3 = "s3";
const user = (id, cid, extra = {}) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id, ...extra });
const room = (id, extra = {}) => ({ classId: id, ownerId: "teacher-1", name: "صف " + id, grade: "12", schoolYear: "2026", active: true, status: "active", studentIds: [], programCodes: [CODE], ...extra });
function rightAnswer(q) {
  if (q.grading === "auto") {
    if (q.kind === "choice") return q.justification ? { optionId: q.answer.correctOptionId, justification: "لأن" } : { optionId: q.answer.correctOptionId };
    if (q.kind === "multiChoice") return { optionIds: q.answer.correctOptionIds };
    if (q.kind === "matching") return { pairs: q.answer.pairs };
    return { order: q.answer.order };
  }
  switch (q.kind) {
    case "table": return { rows: Array.from({ length: q.minRows }, (_, i) => Object.fromEntries(q.columns.map(c => [c.id, c.id + i]))) };
    case "multiChoice": return { optionIds: [q.options[0].id] };
    case "scale": return { values: Object.fromEntries(q.items.map(i => [i.id, q.max])) };
    case "checklist": return { checked: [q.items[0].id] };
    case "declaration": return { accepted: true };
    default: return { text: "جواب " + q.questionId };
  }
}
const allAnswers = () => Object.fromEntries(ANSWERABLE.map(q => [q.questionId, rightAnswer(q)]));
const H = { get: () => null };

function setup(extra = {}, depsExtra = {}) {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": room("c1"), "platform/classes/c2.json": room("c2"),
    ["platform/users/" + S1 + ".json"]: user(S1, "c1"), ["platform/users/" + S2 + ".json"]: user(S2, "c1"), ["platform/users/" + S3 + ".json"]: user(S3, "c2"),
    ...extra
  });
  const audits = [], warnings = [];
  const obs = { logWarn: (name, data) => warnings.push({ name, data }), logInfo() {}, logError() {} };
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async (_c, ev) => { audits.push(ev); }, recordProjectMilestones: async () => {}, resolveTeacherDisplayName: async () => "أ. سمر", ...depsExtra };
  const studentDeps = id => ({ ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: id, sv: 1 }, student: ctx.getJson("platform/users/" + id + ".json") }) });
  const sessionDeps = id => ({ ...common, requireStudentAuth: () => ({ ok: true, user: { sub: id, sv: 1, role: "student", classId: ctx.getJson("platform/users/" + id + ".json").classId } }), recordAchievementIfEligible: async () => {} });
  const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const sPost = (body, id = S1) => studentForm({ method: "POST", url: "https://x/api/student-project-exam-form", json: async () => ({ projectCode: CODE, ...body }) }, studentDeps(id), obs);
  const tPost = (body, classId = "c1") => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: CODE, classId, ...body }) }, teacherDeps, obs);
  const bell = async id => (await notificationsHandler({ method: "GET", url: "https://x/api/student-notifications", headers: H }, sessionDeps(id))).jsonBody;
  const projectItems = async id => (await bell(id)).items.filter(i => String(i.type).startsWith("project_"));
  const inbox = async id => (await studentMessages({ method: "GET", url: "https://x/api/student-messages", headers: H }, sessionDeps(id))).jsonBody;
  const stored = prefix => ctx.names().filter(n => n.startsWith(prefix)).map(n => ctx.getJson(n));
  return { ctx, audits, warnings, obs, common, sPost, tPost, bell, projectItems, inbox, stored, teacherDeps };
}
async function submitAll(t, id = S1) {
  expect((await t.sPost({ action: "saveDraft", baseRevision: 0, answers: allAnswers() }, id)).status).toBe(200);
  const r = await t.sPost({ action: "submit", baseRevision: 1 }, id);
  expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
}
async function approve(t, id = S1) {
  const ratings = Object.fromEntries(SECTIONS.map(s => [s, { level: 4 }]));
  const reviewed = await t.tPost({ action: "examForm.review", studentId: id, ratings, expectedRevision: 2 });
  expect(reviewed.status, JSON.stringify(reviewed.jsonBody)).toBe(200);
  const r = await t.tPost({ action: "examForm.approve", studentId: id, expectedRevision: reviewed.jsonBody.revision });
  expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
  return r.jsonBody;
}
const keysDeep = (value, into = new Set()) => {
  if (Array.isArray(value)) value.forEach(v => keysDeep(v, into));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { into.add(k); keysDeep(v, into); }
  return into;
};

describe("PN1 pure — what a reminder says", () => {
  it("names the form's state, the stages left (book first, at most five titles) and the link; nothing to remind → null", () => {
    expect(notices.formStateOf(null)).toBe("none");
    expect(notices.formStateOf({ state: "open", status: "draft", started: false })).toBe("not_started");
    expect(notices.formStateOf({ state: "open", status: "draft", started: true })).toBe("draft");
    expect(notices.formStateOf({ state: "open", status: "returned", started: true })).toBe("returned");
    expect(notices.formStateOf({ state: "closed", status: "draft", started: true })).toBe("closed");
    expect(notices.formStateOf({ state: "closed", status: "approved" })).toBe("handed_in");
    const c = { overallProgress: 40, formState: "draft", answered: 12, total: 30, tracks: [
      { trackId: "book", title: "الكتاب", progress: 50, missing: 7, titles: ["أ", "ب", "ج", "د", "هـ"] },
      { trackId: "packetTracer", title: "Packet Tracer", progress: 100, missing: 0, titles: [] }] };
    const text = notices.reminderMessage("مشروع 794589", c, "teacher");
    expect(text).toContain("تذكير من معلمك بمشروعك «مشروع 794589»");
    expect(text).toContain("تقدّمك في المشروع حتى الآن: 40%.");
    expect(text).toContain("الكتاب: أنجزت 50%، وبقيت لك 7 مراحل:");
    expect(text).toContain("- وغيرها (مرحلتان أخرى).");
    expect(text).toContain("Packet Tracer: أنجزته كاملًا (100%).");
    expect(text).toContain("أجبت عن 12 من 30 (40%)");
    expect(notices.reminderTarget(c)).toBe("form");
    expect(notices.reminderTarget({ ...c, formState: "handed_in" })).toBe("stages");
    expect(notices.questionsWord(1)).toBe("سؤال واحد");
    expect(notices.questionsWord(5)).toBe("5 أسئلة");
    expect(notices.questionsWord(30)).toBe("30 سؤالًا");
    const done = notices.completedMessage("مشروع 794589", { formMark: 88, formOutOf: 100, grade: 95, remaining: 0 });
    expect(done).toContain("مبارك!");
    expect(done).toContain("علامة الاستمارة: 88 من 100.");
    expect(done).toContain("علامتك النهائية في المشروع: 95 من 100.");
    expect(notices.completedMessage("م", { formMark: 70, formOutOf: 100, grade: null, remaining: 2 })).not.toContain("علامتك النهائية في المشروع");
  });

  it("the weekly window and keys: Sunday afternoon in the school's time zone, one key per week", () => {
    const sunday = Date.parse("2026-12-20T14:30:00Z");                 // 16:30 local
    expect(notices.inWeeklyWindow(sunday)).toBe(true);
    expect(notices.inWeeklyWindow(Date.parse("2026-12-20T08:00:00Z"))).toBe(false);
    expect(notices.weeklyKey(CODE, "c1", S1, sunday)).toBe(notices.weeklyKey(CODE, "c1", S1, Date.parse("2026-12-24T15:00:00Z")));
    expect(notices.weeklyKey(CODE, "c1", S1, sunday)).not.toBe(notices.weeklyKey(CODE, "c1", S1, Date.parse("2026-12-27T15:00:00Z")));
  });
});

describe("PN1 the teacher's «ذكّر»", () => {
  it("reminds every member with work left — bell + an automatic message with the form link — once an hour, never a mark", async () => {
    const t = setup();
    await t.tPost({ action: "examForm.open" });
    expect((await t.sPost({ action: "saveDraft", baseRevision: 0, answers: { [ANSWERABLE[0].questionId]: rightAnswer(ANSWERABLE[0]) } }, S2)).status).toBe(200);
    const r = await t.tPost({ action: "students.remind" });
    expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
    expect(r.jsonBody).toMatchObject({ ok: true, sent: 2, messages: 2, alreadySent: 0, failed: 0 });
    expect(t.audits.filter(a => a.action === "project.reminder.send")).toHaveLength(1);
    expect(t.audits.find(a => a.action === "project.reminder.send").details).toMatchObject({ sent: 2, messages: 2 });

    const [item] = await t.projectItems(S1);
    expect(item).toMatchObject({ type: "project_reminder", projectCode: CODE, projectTitle: "مشروع 794589", source: "teacher", formState: "not_started", overallProgress: 0, unread: true });
    expect(item.tracks[0]).toMatchObject({ trackId: "book", title: "الكتاب", progress: 0 });
    expect(item.tracks[0].missing).toBeGreaterThan(0);
    expect(item.tracks[0].titles.length).toBeLessThanOrEqual(5);
    for (const k of ["grade", "score", "mark", "formMark", "classId", "studentId", "answer"]) expect(keysDeep(item).has(k)).toBe(false);
    const [s2] = await t.projectItems(S2);
    expect(s2).toMatchObject({ formState: "draft", answered: 1 });

    const msgs = (await t.inbox(S1)).direct;
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ senderRole: "teacher", senderDisplayName: "أ. سمر", automated: true, projectLink: { projectCode: CODE, target: "form" } });
    expect(msgs[0].body).toContain("تذكير من معلمك بمشروعك «مشروع 794589»");
    expect(msgs[0].body).toContain("لم تبدأ تعبئتها بعد");
    expect(msgs[0].editableUntil).toBeUndefined();                    // an automatic message is never edited

    const again = await t.tPost({ action: "students.remind" });
    expect(again.jsonBody).toMatchObject({ sent: 0, alreadySent: 2 });
    expect(await t.projectItems(S1)).toHaveLength(1);
    expect((await t.inbox(S1)).direct).toHaveLength(1);
    expect(await t.projectItems(S3)).toHaveLength(0);                  // another class's student gets nothing
  });

  it("one student by id; a non-member is counted and never reached; a bad list is refused", async () => {
    const t = setup();
    await t.tPost({ action: "examForm.open" });
    const r = await t.tPost({ action: "students.remind", studentIds: [S1, S3, "../x"] });
    expect(r.jsonBody).toMatchObject({ sent: 1, notMember: 2 });
    expect(await t.projectItems(S2)).toHaveLength(0);
    expect(await t.projectItems(S3)).toHaveLength(0);
    expect((await t.tPost({ action: "students.remind", studentIds: [] })).status).toBe(400);
    expect((await t.tPost({ action: "students.remind", studentIds: "s1" })).status).toBe(400);
  });

  it("a teacher without messaging: the bell alone, no message", async () => {
    const t = setup({}, { studentServices: async () => ({ messages: false, games: [] }) });
    await t.tPost({ action: "examForm.open" });
    const r = await t.tPost({ action: "students.remind", studentIds: [S1] });
    expect(r.jsonBody).toMatchObject({ sent: 1, messages: 0 });
    expect(t.stored(directPrefix(S1))).toHaveLength(0);
    expect(await t.projectItems(S1)).toHaveLength(1);
  });

  it("a student the owner added to the class gets the message in THAT class's conversation", async () => {
    const t = setup({ ["platform/users/" + S3 + ".json"]: user(S3, "c2", { sharedClasses: [{ classId: "c1", addedAt: "2026-01-01T00:00:00.000Z" }] }), "platform/classes/c2.json": room("c2", { programCodes: [] }) });
    await t.tPost({ action: "examForm.open" });
    const r = await t.tPost({ action: "students.remind", studentIds: [S3] });
    expect(r.jsonBody).toMatchObject({ sent: 1, messages: 1 });
    expect(t.stored(directPrefix(S3))).toHaveLength(0);
    expect(t.stored(sharedDirectPrefix("c1", S3))).toHaveLength(1);
  });

  it("nothing to remind (every stage approved and the form handed in) → nothing is sent", async () => {
    const t = setup();
    await t.tPost({ action: "examForm.open" });
    await submitAll(t);
    const stages = (await tracker({ method: "GET", url: "https://x/api/project-tracker?projectCode=" + CODE + "&classId=c1&resource=student&studentId=" + S1, json: async () => ({}) }, t.teacherDeps, t.obs)).jsonBody.stages;
    for (const st of stages.filter(s => s.active && s.required)) {
      const u = await t.tPost({ action: "progress.update", studentId: S1, stageId: st.stageId, status: "approved" });
      expect(u.status, JSON.stringify(u.jsonBody)).toBe(200);
    }
    const before = (await t.projectItems(S1)).length;
    const r = await t.tPost({ action: "students.remind", studentIds: [S1] });
    expect(r.jsonBody).toMatchObject({ sent: 0, nothing: 1 });
    expect((await t.projectItems(S1)).length).toBe(before);
  });
});

describe("PN1 the weekly reminder (hourly sweep)", () => {
  const SUNDAY = Date.parse("2026-12-20T14:30:00Z");
  it("outside the afternoon window reads nothing; inside it reminds once a week, only where the form is open", async () => {
    const t = setup();
    await t.tPost({ action: "examForm.open" });                       // c1 open; c2 never opened
    const reads = [];
    const outside = await notices.runProjectReminderSweep(t.ctx.container, { nowMs: Date.parse("2026-12-20T06:00:00Z"), deps: { ...t.common, listJson: async () => { reads.push(1); return []; } } });
    expect(outside).toMatchObject({ skipped: true, reminded: 0 });
    expect(reads).toHaveLength(0);
    const first = await notices.runProjectReminderSweep(t.ctx.container, { nowMs: SUNDAY, deps: t.common });
    expect(first).toMatchObject({ classes: 1, reminded: 2, failed: 0 });
    const [item] = await t.projectItems(S1);
    expect(item).toMatchObject({ type: "project_reminder", source: "weekly" });
    expect((await t.inbox(S1)).direct[0].body).toContain("تذكير أسبوعي بمشروعك");
    expect(await t.projectItems(S3)).toHaveLength(0);
    const replay = await notices.runProjectReminderSweep(t.ctx.container, { nowMs: SUNDAY + 3600e3, deps: t.common });
    expect(replay).toMatchObject({ reminded: 0, alreadySent: 2 });
    const nextWeek = await notices.runProjectReminderSweep(t.ctx.container, { nowMs: SUNDAY + 7 * 86400e3, deps: t.common });
    expect(nextWeek).toMatchObject({ reminded: 2 });
    await t.tPost({ action: "examForm.close" });
    const closed = await notices.runProjectReminderSweep(t.ctx.container, { nowMs: SUNDAY + 14 * 86400e3, deps: t.common });
    expect(closed).toMatchObject({ classes: 0, reminded: 0 });
  });
});

describe("PN1 the hand-in and the approval", () => {
  it("submit → «سلّمت استمارتك»; approve → the congratulation with the marks (bell + message), once; an approval taken back hides it", async () => {
    const t = setup();
    await t.tPost({ action: "examForm.open" });
    await submitAll(t);
    let items = await t.projectItems(S1);
    expect(items.map(i => i.type)).toEqual(["project_form_submitted"]);
    expect(items[0]).toMatchObject({ projectCode: CODE, projectTitle: "مشروع 794589", grade: null });
    expect(items[0].remaining).toBeGreaterThan(0);

    const approved = await approve(t);
    items = await t.projectItems(S1);
    const done = items.find(i => i.type === "project_completed");
    expect(done).toMatchObject({ projectCode: CODE, formMark: approved.result.mark, formOutOf: approved.result.outOf, grade: null, unread: true });
    const msgs = (await t.inbox(S1)).direct;
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ automated: true, projectLink: { projectCode: CODE, target: "project" } });
    expect(msgs[0].body).toContain("مبارك!");
    expect(msgs[0].body).toContain("علامة الاستمارة: " + approved.result.mark);
    expect(await t.projectItems(S2)).toHaveLength(0);                  // the classmate gets nothing

    const re = await t.tPost({ action: "examForm.approve", studentId: S1, expectedRevision: approved.revision });
    expect(re.status).toBe(200);
    expect((await t.projectItems(S1)).filter(i => i.type === "project_completed")).toHaveLength(1);   // an approve that changed nothing sends nothing
    const back = await t.tPost({ action: "examForm.unapprove", studentId: S1, expectedRevision: approved.revision });
    expect(back.status, JSON.stringify(back.jsonBody)).toBe(200);
    expect((await t.projectItems(S1)).filter(i => i.type === "project_completed")).toHaveLength(0);   // no longer approved → hidden
  });

  it("a notice that cannot be stored never fails the approval", async () => {
    const t = setup({}, { uploadJsonConditional: async () => { const e = new Error("down"); e.statusCode = 500; throw e; }, recordEventSafely: async () => { throw new Error("down"); } });
    await t.tPost({ action: "examForm.open" });
    await submitAll(t);
    const approved = await approve(t);
    expect(approved.status).toBe("approved");
    expect(t.warnings.some(w => w.name.startsWith("project.notice."))).toBe(true);
    expect(JSON.stringify(t.warnings)).not.toMatch(/s1|مشروع|طالب/);
  });

  it("a teacher cannot edit an automatic message (delete stays possible)", async () => {
    const t = setup();
    await t.tPost({ action: "examForm.open" });
    await t.tPost({ action: "students.remind", studentIds: [S1] });
    const [msg] = t.stored(directPrefix(S1));
    const tMsg = body => teacherMessages({ method: "POST", url: "https://x/api/messages", headers: H, json: async () => body }, { ...t.teacherDeps, requireBuilderAuth: () => ({ ok: true, user: { sub: msg.senderId || "teacher-1" } }) });
    const edit = await tMsg({ action: "editMessage", studentId: S1, messageId: msg.messageId, body: "نص آخر" });
    expect([403, 404]).toContain(edit.status);
    expect(t.stored(directPrefix(S1))[0].body).toBe(msg.body);
  });
});

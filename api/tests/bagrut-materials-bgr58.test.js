// BGR58 — «بجروتي+»: learning materials for what a student misses (docs/enterprise-bagrut-bgr-plan.md §69). The owner's decisions of 2026-12-24:
// a suggestion the teacher sends; the homeroom teacher or the coordinator; what is not open to the class is shown and never sent, and nothing is
// opened for the class; a course or chosen units with one line; in the student's card, with a notification inside the platform. Real handlers,
// an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, BASIL, CARMEL, DANA, NAMES, T0, platform, req, cohortWithCoordinator, activateSeedRules, snapshot, own } from "./fixtures/bagrut-platform.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: staff } = await import("../src/functions/bagrut-materials.js");
const { handler: card } = await import("../src/functions/student-bagrut.js");
const { handler: bell } = await import("../src/functions/student-notifications.js");
const { createStudentToken } = cjs("../src/lib/student-auth.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { settingsName } = cjs("../src/lib/bagrut/rulesets.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { recordEvent, withdrawEventSafely } = cjs("../src/lib/notification-events.js");
const { COURSES_BY_CODE, materialsName } = cjs("../src/lib/bagrut/materials.js");
const { findLearningCourse } = cjs("../src/lib/learning-materials-registry.js");
const { ACCESS_CONTROL_DOC } = cjs("../src/lib/access/access-mode.js");
const { buildRevision, revisionName } = cjs("../src/lib/access/revisions.js");
const { TEACHER_CAPABILITIES } = cjs("../src/lib/access/capabilities.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
const { PUSH_EVENT_TYPES } = cjs("../src/lib/event-push.js");
const { buildCohortExport } = cjs("../src/lib/bagrut/export.js");
const { eraseCohort } = cjs("../src/lib/bagrut/cohort-delete.js");

const LAYER = { scope: "layer" }, CLASS_A = { scope: "homeroom", classId: "cA" }, CLASS_B = { scope: "homeroom", classId: "cB" };
const NET = "791381", M1 = "791381-m01", M2 = "791381-m02", M7 = "791381-m07";
let p, cohortId;
const record = id => p.mem.getJson(recordName(cohortId, id));
const stored = id => p.mem.getJson(materialsName(cohortId, id));
const tokenOf = id => { const u = p.mem.getJson("platform/users/" + id + ".json"); return createStudentToken({ userId: id, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId }); };
const asStudent = id => ({ method: "GET", url: "https://x.invalid/api/x", params: {}, query: new URLSearchParams(), headers: { get: k => (String(k).toLowerCase() === "x-student-token" ? tokenOf(id) : null) }, json: async () => ({}) });
const mine = async (id = "s101", deps = p.deps) => (await card(asStudent(id), deps)).jsonBody.materials;
const notices = async (id = "s101") => (await bell(asStudent(id), p.deps)).jsonBody.items.filter(i => i.type === "bagrut_material");
const list = (who = ALIA, scope = CLASS_A, studentId = "s101", deps = p.deps) => staff(req({ token: p.token[who], query: { cohortId, ...scope, studentId } }), deps);
const post = (action, body, who = ALIA, scope = CLASS_A, deps = p.deps) => staff(req({ method: "POST", action, token: p.token[who], body: { cohortId, ...scope, studentId: "s101", ...body } }), deps);
const send = (extra = {}, ...rest) => post("send", { questionnaire: "ict.ext", courseId: NET, moduleIds: [], note: "", ...extra }, ...rest);
const said = r => [r.status, r.jsonBody.code || "ok"];
const classDoc = (id = "cA") => p.mem.getJson("platform/classes/" + id + ".json");
const publish = (materials, id = "cA") => p.mem.setJson("platform/classes/" + id + ".json", { ...classDoc(id), learningMaterials: materials });
const enter = async (studentId, ops, who = studentId === "s201" ? BASIL : ALIA) => {
  const r = await records(req({ method: "POST", action: "save", token: p.token[who], body: { cohortId, ...(who === BASIL ? CLASS_B : CLASS_A), students: [{ studentId, expectedRev: record(studentId)?.rev ?? 0, ops }] } }), p.deps);
  expect(r.jsonBody.results[0].ok, JSON.stringify(r.jsonBody)).toBe(true);
};
const mark = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, ...extra });
const audit = action => p.mem.names("platform/audit/").map(n => p.mem.getJson(n)).filter(e => e.action === action);
const paperOf = (r, key) => r.jsonBody.papers.find(x => x.questionnaire === key);

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
  await enter("s101", [{ kind: "plan.set", trackId: null, subjects: ["ict"], schoolItemsDone: [] }]);
  await enter("s201", [{ kind: "plan.set", trackId: null, subjects: ["ict"], schoolItemsDone: [] }]);
  publish([{ courseId: NET, visibleModuleIds: [M1, M2] }]);
});

describe("BGR58 what is suggested", () => {
  it("every course of the map exists, and the map holds the papers of the school's numbers", () => {
    for (const [code, ids] of Object.entries(COURSES_BY_CODE)) for (const id of ids) expect([code, id, Boolean(findLearningCourse(id))]).toEqual([code, id, true]);
    expect(Object.keys(COURSES_BY_CODE).sort()).toEqual(["791282", "791283", "791381", "883589", "899271", "899371", "899381", "899589"]);
  });

  it("a missing paper with its courses: what is open to the class, and what is not; nothing is written", async () => {
    const before = snapshot(p.mem);
    const r = await list();
    expect([r.status, r.headers["Cache-Control"], r.jsonBody.writable, r.jsonBody.sent]).toEqual([200, "no-store", true, []]);
    expect(r.jsonBody.papers.map(x => [x.questionnaire, x.why, x.courses.map(c => [c.courseId, c.state])])).toEqual([
      ["ict.ext", "missing", [[NET, "open"], ["791381s", "closed"], ["791381b", "closed"]]], ["ict.alt", "missing", [["791283", "closed"]]]]);
    const net = paperOf(r, "ict.ext").courses[0];
    expect(net.modules.filter(m => m.open).map(m => m.moduleId)).toEqual([M1, M2]);
    expect(net.modules.length).toBe(findLearningCourse(NET).modules.length);
    expect(snapshot(p.mem)).toBe(before);
    expect(await mine()).toEqual([]);   // a suggestion reaches nobody
    expect(await notices()).toEqual([]);
  });

  it("a grade below the pass mark is suggested for; a passing one is not; the nearest exam first", async () => {
    await enter("s101", [mark("ict.ext", 54)]);
    expect(paperOf(await list(), "ict.ext")).toMatchObject({ why: "low", date: null });
    const [attempt] = record("s101").grades["ict.ext"];
    await enter("s101", [mark("ict.ext", 55, { attemptId: attempt.attemptId })]);
    expect((await list()).jsonBody.papers.map(x => x.questionnaire)).toEqual(["ict.alt"]);
    const settings = p.mem.getJson(settingsName(cohortId));
    p.mem.setJson(settingsName(cohortId), { ...settings, sessions: [{ sessionId: "winter", label: "شتاء", exams: [{ questionnaire: "ict.alt", date: "2027-01-20" }] }] });
    expect((await list(BASIL, CLASS_B, "s201")).jsonBody.papers.map(x => [x.questionnaire, x.date])).toEqual([["ict.alt", "2027-01-20"], ["ict.ext", null]]);
  });

  it("a course the owner archived is not suggested; one the class's teacher may not use is shown as such", async () => {
    p.mem.setJson("platform/catalog/courses/791381s.json", { schemaVersion: 1, courseId: "791381s", status: "archived" });
    expect(paperOf(await list(), "ict.ext").courses.map(c => c.courseId)).toEqual([NET, "791381b"]);
    p.mem.setJson("platform/catalog/courses/791381.json", { schemaVersion: 1, courseId: NET, status: "archived" });
    expect(said(await send())).toEqual([409, "BAGRUT_MATERIAL_CLOSED"]);
  });
});

describe("BGR58 sending", () => {
  it("the course reaches the student's card and his notifications; it is recorded without the line, and touches neither the grades nor the class", async () => {
    const rec = JSON.stringify(record("s101")), room = JSON.stringify(classDoc());
    const r = await send({ note: "  راجع   الموازين أولًا " });
    expect([r.status, r.jsonBody.notified]).toEqual([200, true]);
    expect(r.jsonBody.sent).toMatchObject([{ questionnaire: "ict.ext", courseId: NET, modules: [], note: "راجع الموازين أولًا", sentByName: NAMES[ALIA], hidden: null }]);
    const got = await mine();
    expect(got).toEqual([{ questionnaire: "ict.ext", labels: expect.any(Object), codes: expect.arrayContaining([NET]), courseId: NET, title: findLearningCourse(NET).title, whole: true, modules: [{ moduleId: M1, title: expect.any(String) }], note: "راجع الموازين أولًا", sentAt: new Date(T0).toISOString() }]);
    expect([ALIA, NAMES[ALIA], "sentBy", "sendId", cohortId].filter(x => JSON.stringify(got).includes(x))).toEqual([]);
    expect(await notices()).toMatchObject([{ courseId: NET, courseTitle: findLearningCourse(NET).title, unread: true }]);
    expect(JSON.stringify(await notices())).not.toContain("الموازين");
    expect([JSON.stringify(record("s101")) === rec, JSON.stringify(classDoc()) === room]).toEqual([true, true]);
    const [event] = audit("bagrut.material.sent");
    expect([event.actor, event.targetId, event.details]).toEqual([ALIA, "s101", { cohortId, sendId: stored("s101").sent[0].sendId, questionnaire: "ict.ext", courseId: NET, modules: 0 }]);
    expect([await mine("s102"), await mine("s201"), await notices("s102")]).toEqual([null, null, null].map(() => []));
    expect(PUSH_EVENT_TYPES).not.toContain("bagrut_material");   // inside the platform only
  });

  it("chosen units, in the course's order; a unit that is not open refuses the whole of it and opens nothing", async () => {
    const before = snapshot(p.mem);
    for (const moduleIds of [[M1, M7], [M7]]) expect(said(await send({ moduleIds }))).toEqual([409, "BAGRUT_MATERIAL_CLOSED"]);
    expect(said(await send({ courseId: "791381b" }))).toEqual([409, "BAGRUT_MATERIAL_CLOSED"]);
    expect(snapshot(p.mem)).toBe(before);
    expect(said(await send({ moduleIds: [M2, M1] }))).toEqual([200, "ok"]);
    expect((await mine())[0]).toMatchObject({ whole: false, modules: [{ moduleId: M1 }, { moduleId: M2 }] });
  });

  it("what is not a material for this paper is refused and writes nothing", async () => {
    const before = snapshot(p.mem);
    const bad = [{ courseId: "899371" }, { courseId: "nothing" }, { courseId: "" }, { courseId: 7 }, { questionnaire: "" }, { questionnaire: { a: 1 } }, { moduleIds: "x" }, { moduleIds: [1] }, { moduleIds: ["791283-m01"] },
      { moduleIds: [M1, "nothing"] }, { note: 5 }, { note: "س".repeat(161) }];
    for (const b of bad) expect([b, said(await send(b))]).toEqual([b, [400, "BAGRUT_MATERIAL_INVALID"]]);
    for (const q of ["history.ext1", "nothing"]) expect(said(await send({ questionnaire: q }))).toEqual([409, "BAGRUT_MATERIAL_NOT_NEEDED"]);
    expect(snapshot(p.mem)).toBe(before);
    expect(said(await send({ note: "س".repeat(160) }))).toEqual([200, "ok"]);
  });

  it("the same again is refused; the same course otherwise replaces the first, with one notification that stands", async () => {
    await send({ note: "أولًا" });
    expect(said(await send({ note: "أولًا" }))).toEqual([409, "BAGRUT_MATERIAL_SENT"]);
    const first = stored("s101").sent[0].sendId;
    p.clock.t += 60e3;
    expect(said(await send({ moduleIds: [M2], note: "ثانيًا" }))).toEqual([200, "ok"]);
    expect(stored("s101").sent.map(s => [s.moduleIds, s.note])).toEqual([[[M2], "ثانيًا"]]);
    expect((await mine()).map(m => m.note)).toEqual(["ثانيًا"]);
    expect(await notices()).toHaveLength(1);
    expect(p.mem.names("platform/notifications/student/s101/").map(n => p.mem.getJson(n).withdrawn === true).sort()).toEqual([false, true]);
    expect(audit("bagrut.material.sent").map(e => e.details.replaces)).toContain(first);
  });

  it("taken back: it leaves the card and the notifications; twice is a 404", async () => {
    await send();
    const { sendId } = stored("s101").sent[0];
    expect(said(await post("withdraw", { sendId: "bm_0000000000000000" }))).toEqual([404, "BAGRUT_NOT_FOUND"]);
    const r = await post("withdraw", { sendId }, CARMEL, LAYER);
    expect([r.status, r.jsonBody.sent, "notified" in r.jsonBody]).toEqual([200, [], false]);
    expect([await mine(), await notices()]).toEqual([[], []]);
    const bellNow = (await bell(asStudent("s101"), p.deps)).jsonBody;
    expect([bellNow.events.unread, bellNow.bell.unread]).toEqual([0, 0]);
    expect(said(await post("withdraw", { sendId }))).toEqual([404, "BAGRUT_NOT_FOUND"]);
    expect(audit("bagrut.material.withdrawn").map(e => [e.actor, e.details])).toEqual([[CARMEL, { cohortId, sendId, questionnaire: "ict.ext", courseId: NET }]]);
  });

  it("nobody else: another class's teacher, a stranger, a principal, a subject teacher, a coordinator without his factor, a student's token; an unknown action", async () => {
    p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), subjectTeachers: [{ accountId: DANA, subjectIds: ["ict"], addedAt: "2026-12-01T00:00:00.000Z", addedBy: CARMEL }], principals: [{ accountId: BASIL, addedAt: "2026-12-01T00:00:00Z", addedBy: "owner" }] });
    const before = snapshot(p.mem);
    for (const [who, scope] of [[BASIL, CLASS_A], [BASIL, CLASS_B], [DANA, CLASS_A], [DANA, LAYER], [ALIA, LAYER], [BASIL, { scope: "principal" }], [DANA, { scope: "subject" }], [ALIA, { scope: "subject" }]]) {
      expect([who, scope, (await list(who, scope)).status, (await send({}, who, scope)).status, (await post("withdraw", { sendId: "x" }, who, scope)).status]).toEqual([who, scope, 404, 404, 404]);
    }
    expect((await staff(req({ token: tokenOf("s101"), query: { cohortId, ...CLASS_A, studentId: "s101" } }), p.deps)).status).toBe(401);
    expect((await post("publish", {})).status).toBe(404);
    expect(snapshot(p.mem)).toBe(before);
    expect((await list(CARMEL, LAYER, "s201")).jsonBody.papers).toHaveLength(2);
    p.clock.t += 9 * 3600e3; p.token[CARMEL] = recordedManagedToken(p.mem, { accountId: CARMEL, sid: "dc1".padEnd(32, "0"), authVersion: 1 }, { nowMs: p.clock.t }).token;
    expect([await list(CARMEL, LAYER), await send({}, CARMEL, LAYER), await post("withdraw", { sendId: "x" }, CARMEL, LAYER)].map(said)).toEqual(Array(3).fill([403, "BAGRUT_STEP_UP_REQUIRED"]));
    expect(stored("s101")).toBe(null);
  });

  it("an archived layer is read, and nothing is sent or taken back in it", async () => {
    await send();
    p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), status: "archived", archivedAt: "2026-12-02T00:00:00Z" });
    const before = snapshot(p.mem);
    expect([(await list()).jsonBody.writable, (await list()).jsonBody.sent.length]).toEqual([false, 1]);
    expect(said(await send({ note: "x" }))).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(said(await post("withdraw", { sendId: stored("s101").sent[0].sendId }))).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(snapshot(p.mem)).toBe(before);
  });
});

describe("BGR58 only what is open to the student now", () => {
  it("a unit hidden again leaves the card; with none left the material and its notification do; the teacher is told", async () => {
    await send({ moduleIds: [M1, M2] });
    publish([{ courseId: NET, visibleModuleIds: [M2] }]);
    expect([(await mine())[0].modules.map(m => m.moduleId), (await notices()).length]).toEqual([[M2], 1]);
    expect((await list()).jsonBody.sent[0]).toMatchObject({ hidden: null, modules: [{ open: false }, { open: true }] });
    publish([{ courseId: NET, visibleModuleIds: [M7] }]);
    expect([await mine(), await notices()]).toEqual([[], []]);
    expect((await list()).jsonBody.sent[0].hidden).toBe("closed");
    publish([{ courseId: NET, visibleModuleIds: [M1] }]);
    expect([(await mine()).length, (await notices()).length]).toEqual([1, 1]);
    p.mem.setJson("platform/catalog/courses/791381.json", { schemaVersion: 1, courseId: NET, status: "archived" });
    expect([await mine(), await notices(), (await list()).jsonBody.sent[0].hidden]).toEqual([[], [], "archived"]);
  });

  it("once the paper is passed the material leaves the card, and the teacher sees why", async () => {
    await send();
    await enter("s101", [mark("ict.ext", 80)]);
    expect(await mine()).toEqual([]);
    expect((await list()).jsonBody.sent[0].hidden).toBe("done");
  });

  it("a shared class that offers the course serves it, home first; a student who left the class gets no notification of it", async () => {
    publish([]);
    publish([{ courseId: NET, visibleModuleIds: [M7] }], "cB");
    const u = p.mem.getJson("platform/users/s101.json");
    expect(paperOf(await list(), "ict.ext").courses[0].state).toBe("closed");
    p.mem.setJson("platform/users/s101.json", { ...u, sharedClasses: [{ classId: "cB", addedAt: "2026-12-01T00:00:00Z", addedBy: "owner" }] });
    expect(paperOf(await list(), "ict.ext").courses[0].modules.filter(m => m.open).map(m => m.moduleId)).toEqual([M7]);
    expect(said(await send())).toEqual([200, "ok"]);
    expect([(await mine())[0].modules[0].moduleId, (await notices()).length]).toEqual([M7, 1]);
    publish([{ courseId: NET, visibleModuleIds: [M1] }]);   // the home class offers it now: it is the one that serves
    expect((await mine())[0].modules[0].moduleId).toBe(M1);
    p.mem.setJson("platform/users/s101.json", { ...u, classId: "cB", sharedClasses: [] });
    expect(await notices()).toEqual([]);
  });

  it("the class's teacher loses the course: shown as not available to him, refused, and out of the student's card", async () => {
    await send();
    const { revision } = buildRevision({ accountId: ALIA, presetId: "learning-only", presetVersion: 1, grants: TEACHER_CAPABILITIES.filter(c => c.startsWith("bagrut.")), resources: { courses: ["899371"] }, createdBy: "owner:own_0011223344556677" });
    p.mem.setJson(revisionName(revision.revisionId), revision);
    p.mem.setJson(teacherAccountName(ALIA), { ...p.mem.getJson(teacherAccountName(ALIA)), accessRevisionId: revision.revisionId });
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const r = await list();
    expect([r.status, paperOf(r, "ict.ext")?.courses[0].state, r.jsonBody.sent[0].hidden]).toEqual([200, "notEntitled", "notEntitled"]);
    expect(said(await send({ note: "x" }))).toEqual([409, "BAGRUT_MATERIAL_CLOSED"]);
    expect([await mine(), await notices()]).toEqual([[], []]);
  });
});

describe("BGR58 failures", () => {
  it("an unreadable document: the staff get a 503, the student his card with «could not be read», never «nothing»", async () => {
    await send();
    const good = stored("s101");
    for (const bad of [{ ...good, studentId: "s102" }, { ...good, sent: [{ ...good.sent[0], sendId: "x" }] }, { ...good, schemaVersion: 2 }, "x"]) {
      p.mem.setJson(materialsName(cohortId, "s101"), bad);
      expect([(await list()).status, (await send({ note: "y" })).status, await mine()]).toEqual([503, 503, null]);
    }
  });

  it("nothing is sent that cannot be recorded; a lost race is refused and said not to have happened; a notification that fails is told", async () => {
    const before = snapshot(p.mem);
    expect((await send({}, ALIA, CLASS_A, { ...p.deps, recordAuditEventStrict: async () => { throw new Error("down"); } })).status).toBe(503);
    expect(snapshot(p.mem)).toBe(before);
    const other = { schemaVersion: 1, cohortId, studentId: "s101", rev: 1, sent: [] };
    const r = await send({}, ALIA, CLASS_A, { ...p.deps, recordAuditEventStrict: async () => { p.mem.setJson(materialsName(cohortId, "s101"), other); } });
    expect(said(r)).toEqual([409, "BAGRUT_STALE"]);
    expect([stored("s101"), audit("bagrut.material.sent.not-applied").length]).toEqual([other, 1]);
    const lost = await send({}, ALIA, CLASS_A, { ...p.deps, recordNotificationEvent: async () => { throw new Error("down"); } });
    expect([lost.status, lost.jsonBody.notified, (await mine()).length, await notices()]).toEqual([200, false, 1, []]);
  });

  it("taken back or replaced while the notification was being recorded: it is refused as changed, and no notification stays without its material", async () => {
    const meanwhile = act => ({ ...p.deps, recordNotificationEvent: async (container, event, deps) => { await act(); return recordEvent(container, event, deps); } });
    const taken = await send({}, ALIA, CLASS_A, meanwhile(async () => expect((await post("withdraw", { sendId: stored("s101").sent[0].sendId }, CARMEL, LAYER)).status).toBe(200)));
    expect([said(taken), await mine(), await notices()]).toEqual([[409, "BAGRUT_STALE"], [], []]);
    const replaced = await send({}, ALIA, CLASS_A, meanwhile(async () => expect((await send({ note: "غيره" }, CARMEL, LAYER)).status).toBe(200)));
    expect([said(replaced), (await mine()).map(m => m.note), (await notices()).length]).toEqual([[409, "BAGRUT_STALE"], ["غيره"], 1]);
  });

  it("the write happened and its answer was lost: the same again brings the missing notification, once", async () => {
    await send({}, ALIA, CLASS_A, { ...p.deps, recordNotificationEvent: async () => { throw new Error("down"); } });
    expect((await notices()).length).toBe(0);
    const again = await send();
    expect([again.status, again.jsonBody.notified, stored("s101").sent.length, (await notices()).length]).toEqual([200, true, 1, 1]);
    expect(audit("bagrut.material.sent")).toHaveLength(1);
    expect(said(await send())).toEqual([409, "BAGRUT_MATERIAL_SENT"]);
    expect((await notices()).length).toBe(1);
    expect(await withdrawEventSafely(p.mem.container, { studentId: "s101", dedupeKey: "none" }, p.deps)).toBe(false);
  });

  it("a student whose card belongs to another layer is sent nothing from this one", async () => {
    const b = p.mem.getJson("platform/users/s201.json");
    p.mem.setJson("platform/users/s201.json", { ...b, classId: "cX", sharedClasses: [{ classId: "cB", addedAt: "2026-12-01T00:00:00Z", addedBy: "owner" }] });
    p.mem.setJson("platform/classes/cX.json", { ...classDoc("cB"), classId: "cX", studentIds: ["s201"] });
    const second = (await own(p, "create", { label: "طبقة أخرى (تجريبية)", graduationYear: 2028 })).jsonBody.cohort.cohortId;
    expect((await own(p, "add-homeroom", { cohortId: second, classId: "cX" })).status).toBe(200);
    publish([{ courseId: NET, visibleModuleIds: [M1] }], "cB");
    const before = snapshot(p.mem);
    expect(said(await send({ studentId: "s201" }, BASIL, CLASS_B))).toEqual([409, "BAGRUT_MATERIAL_ELSEWHERE"]);
    expect(snapshot(p.mem)).toBe(before);
  });

  it("the home class is archived and a shared one serves: the notification stands on the open class", async () => {
    const u = p.mem.getJson("platform/users/s101.json");
    p.mem.setJson("platform/users/s101.json", { ...u, sharedClasses: [{ classId: "cB", addedAt: "2026-12-01T00:00:00Z", addedBy: "owner" }] });
    p.mem.setJson("platform/classes/cA.json", { ...classDoc(), status: "archived" });
    publish([{ courseId: NET, visibleModuleIds: [M1] }], "cB");
    const r = await send({}, CARMEL, LAYER);
    expect([said(r), (await mine()).length, (await notices()).length]).toEqual([[200, "ok"], 1, 1]);
  });

  it("the course access cannot be read: refused as unavailable, and the student's list says so", async () => {
    await send();
    const down = async (container, name) => { if (name.startsWith("platform/catalog/")) throw new Error("down"); return cjs("../src/lib/platform-storage.js").downloadJsonOrNull(container, name); };
    expect([(await list(ALIA, CLASS_A, "s101", { ...p.deps, downloadJsonOrNull: down })).status, await mine("s101", { ...p.deps, downloadJsonOrNull: down })]).toEqual([503, null]);
  });

  it("the owner's copy of the layer holds what was sent, and deleting the layer erases it; the audit stays", async () => {
    await send({ note: "سطر" });
    const doc = p.mem.getJson(cohortDocName(cohortId));
    expect((await buildCohortExport(p.mem.container, doc, { nowMs: T0 })).materials).toEqual([stored("s101")]);
    p.mem.setJson(cohortDocName(cohortId), { ...doc, homerooms: [], coordinators: [], status: "deleting", deletingAt: "2026-12-02T00:00:00Z", deletingBy: "owner" });
    expect((await eraseCohort(p.mem.container, cohortId)).materials).toBe(1);
    expect([stored("s101"), audit("bagrut.material.sent").length]).toEqual([null, 1]);
  });
});

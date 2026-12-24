// BGR52 — «بجروتي+»: tasks and alerts (docs/enterprise-bagrut-bgr-plan.md §64). The owner's decisions of 2026-12-24: the coordinator gives a
// task to a coordinator or the student's homeroom teacher, a homeroom teacher keeps her own; the outcome is a fixed list, no free text; the
// alert is a NUMBER on the button. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { recordedManagedToken } from "./fixtures/managed-session.js";
import { ALIA, BASIL, CARMEL, DANA, NAMES, platform, req, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: tasks } = await import("../src/functions/bagrut-tasks.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { recordName } = cjs("../src/lib/bagrut/records.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");

let p, cohortId;
const LAYER = { scope: "layer" }, CLASS_A = { scope: "homeroom", classId: "cA" }, CLASS_B = { scope: "homeroom", classId: "cB" };
const stored = id => p.mem.getJson(recordName(cohortId, id));
const save = async (who, scope, studentId, ops) => {
  const r = await records(req({ method: "POST", action: "save", body: { cohortId, ...scope, students: [{ studentId, expectedRev: stored(studentId)?.rev ?? 0, ops }] }, token: p.token[who] }), p.deps);
  return r.jsonBody.results ? r.jsonBody.results[0] : r;
};
const add = (extra = {}) => ({ kind: "intervention.add", type: "meeting", date: "2026-12-01", followUp: "2026-12-02", ...extra });
const task = (studentId, i = 0) => stored(studentId).interventions[i];
const get = (who, query = {}) => tasks(req({ token: p.token[who], query }), p.deps);
const numbers = async who => { const r = await get(who); return [r.status, r.jsonBody.due, r.jsonBody.exams]; };
const sessions = async (list) => {
  const view = (await rules(req({ token: p.token[CARMEL], query: { cohortId, ...LAYER } }), p.deps)).jsonBody;
  const r = await rules(req({ method: "POST", action: "sessions-save", body: { cohortId, expectedRev: view.settings.rev, sessions: list }, token: p.token[CARMEL] }), p.deps);
  expect(r.status).toBe(200);
};
/** Moves the clock and signs `who` in again there (a session lasts hours, not days). */
const at = (who, ms) => { p.clock.t = ms; p.token[who] = recordedManagedToken(p.mem, { accountId: who, sid: ("d" + who.slice(-2)).padEnd(32, "0"), authVersion: 1 }, { nowMs: ms }).token; };
/** s101 (home class cA) is shared into cB too: one student, two homeroom teachers of the layer. */
const shareIntoB = () => {
  p.mem.setJson("platform/users/s101.json", { ...p.mem.getJson("platform/users/s101.json"), sharedClasses: [{ classId: "cB", addedAt: "2026-12-01T00:00:00Z", addedBy: BASIL }] });
  p.mem.setJson("platform/classes/cB.json", { ...p.mem.getJson("platform/classes/cB.json"), studentIds: ["s201", "s101"] });
};
const plan = subjects => ({ kind: "plan.set", trackId: null, subjects, schoolItemsDone: [] });

beforeEach(async () => {   // the platform's day is 2026-12-02
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
});

describe("BGR52 giving a task", () => {
  it("the coordinator gives it to the student's homeroom teacher, to himself, and to nobody else", async () => {
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA, priority: "high" })])).ok).toBe(true);
    expect(task("s101")).toMatchObject({ assignee: ALIA, priority: "high", createdBy: CARMEL, status: "open" });
    expect((await save(CARMEL, LAYER, "s101", [add()])).ok).toBe(true);
    expect(task("s101", 1)).toMatchObject({ assignee: CARMEL, priority: "normal" });
    const before = snapshot(p.mem);
    for (const assignee of [BASIL, DANA, "t_00000000000000ff", "s101", "", 7, [ALIA], { a: 1 }]) {
      const r = await save(CARMEL, LAYER, "s101", [add({ assignee, type: "other" })]);
      expect(r.ok, String(assignee)).toBe(false);
    }
    for (const assignee of [BASIL, DANA, "t_00000000000000ff", "s101", 7, [ALIA], { a: 1 }]) expect([assignee, (await save(CARMEL, LAYER, "s101", [add({ assignee })])).code]).toEqual([assignee, "BAGRUT_ASSIGNEE_INVALID"]);
    expect(snapshot(p.mem)).toBe(before);
  });

  it("a student in two classes of the layer: either one's homeroom teacher may be given his task", async () => {
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: BASIL })])).code).toBe("BAGRUT_ASSIGNEE_INVALID");
    shareIntoB();
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: BASIL })])).ok).toBe(true);
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA })])).ok).toBe(true);
    expect([await numbers(ALIA), await numbers(BASIL)]).toEqual([[200, 1, 0], [200, 1, 0]]);
  });

  it("a homeroom teacher's tasks are her own: she gives none to anybody", async () => {
    expect((await save(ALIA, CLASS_A, "s101", [add()])).ok).toBe(true);
    expect(task("s101").assignee).toBe(ALIA);
    for (const assignee of [CARMEL, BASIL]) expect((await save(ALIA, CLASS_A, "s101", [add({ assignee })])).code).toBe("BAGRUT_ASSIGNEE_INVALID");
    expect(stored("s101").interventions).toHaveLength(1);
  });

  it("a task given to somebody else has a day (nobody would ever be told of it); one's own may have none", async () => {
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA, followUp: null })])).code).toBe("BAGRUT_TASK_NEEDS_DAY");
    expect((await save(CARMEL, LAYER, "s101", [add({ followUp: null })])).ok).toBe(true);
  });

  it("an account that cannot sign in is neither offered nor accepted", async () => {
    p.mem.setJson(teacherAccountName(ALIA), { ...p.mem.getJson(teacherAccountName(ALIA)), status: "suspended" });
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA })])).code).toBe("BAGRUT_ASSIGNEE_INVALID");
    expect((await get(CARMEL, { view: "staff", cohortId, ...LAYER })).jsonBody.staff.map(s => s.accountId)).not.toContain(ALIA);
    p.mem.setJson(teacherAccountName(ALIA), { ...p.mem.getJson(teacherAccountName(ALIA)), status: "active", accountType: "trial", trial: { endsAtMs: p.clock.t - 1 } });   // a trial that ended
    expect((await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA })])).code).toBe("BAGRUT_ASSIGNEE_INVALID");
  });

  it("the owner a class document names holds its tasks only when the class is really that teacher's (the platform's own predicate)", async () => {
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), classId: "cX" });
    expect((await get(CARMEL, { view: "staff", cohortId, ...LAYER })).jsonBody.staff.map(s => s.accountId)).not.toContain(ALIA);
  });

  it("priority and outcome are fixed lists, and nothing written beside them is kept", async () => {
    expect((await save(ALIA, CLASS_A, "s101", [add({ priority: "urgent-FREETEXT" })])).code).toBe("BAGRUT_INTERVENTION_INVALID");
    await save(ALIA, CLASS_A, "s101", [add({ note: "نص حرّ-FREETEXT" })]);
    const id = task("s101").interventionId;
    expect((await save(ALIA, CLASS_A, "s101", [{ kind: "intervention.close", interventionId: id, outcome: "FREETEXT" }])).code).toBe("BAGRUT_INTERVENTION_INVALID");
    expect(task("s101").status).toBe("open");
    expect((await save(ALIA, CLASS_A, "s101", [{ kind: "intervention.update", interventionId: id, priority: "high", type: "FREETEXT", note: "FREETEXT" }])).ok).toBe(true);
    expect((await save(ALIA, CLASS_A, "s101", [{ kind: "intervention.close", interventionId: id, outcome: "improved", note: "FREETEXT" }])).ok).toBe(true);
    expect(task("s101")).toMatchObject({ status: "done", outcome: "improved", type: "meeting", priority: "high" });
    expect(JSON.stringify([...p.mem.store.values()].map(e => e.content.toString("utf8")))).not.toContain("FREETEXT");
  });

  it("a page opened before this phase closes a task without an outcome: accepted, and said to have none", async () => {
    await save(ALIA, CLASS_A, "s101", [add()]);
    expect((await save(ALIA, CLASS_A, "s101", [{ kind: "intervention.close", interventionId: task("s101").interventionId }])).ok).toBe(true);
    expect(task("s101")).toMatchObject({ status: "done", outcome: null });
  });
});

describe("BGR52 changing a task", () => {
  const update = (id, extra) => ({ kind: "intervention.update", interventionId: id, ...extra });
  it("the coordinator gives it to another, moves it, and raises it; it is in the change log; the same again changes nothing", async () => {
    await save(CARMEL, LAYER, "s101", [add()]);
    const id = task("s101").interventionId;
    expect((await save(CARMEL, LAYER, "s101", [update(id, { assignee: ALIA, followUp: "2026-12-20", priority: "high" })])).changed).toBe(1);
    expect(task("s101")).toMatchObject({ interventionId: id, assignee: ALIA, followUp: "2026-12-20", priority: "high", createdBy: CARMEL, date: "2026-12-01", status: "open" });
    expect((await save(CARMEL, LAYER, "s101", [update(id, { assignee: ALIA, followUp: "2026-12-20", priority: "high" })])).changed).toBe(0);
    const feed = (await history(req({ token: p.token[CARMEL], query: { cohortId, ...LAYER } }), p.deps)).jsonBody.changes;
    expect(feed.map(c => c.kind).sort()).toEqual(["intervention.add", "intervention.update"]);
    const change = feed.find(c => c.kind === "intervention.update");
    expect([change.before.assignee, change.after.assignee]).toEqual([CARMEL, ALIA]);
    const reverted = await history(req({ method: "POST", action: "revert", body: { cohortId, changeKey: change.key }, token: p.token[CARMEL] }), p.deps);
    expect([reverted.status, reverted.jsonBody.code]).toEqual([409, "BAGRUT_CHANGE_NOT_REVERTIBLE"]);
  });

  it("the homeroom teacher moves her own task only: not one the coordinator gave her, and she never hands hers over", async () => {
    await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA })]);
    await save(ALIA, CLASS_A, "s101", [add()]);
    const [given, hers] = stored("s101").interventions.map(x => x.interventionId);
    expect((await save(ALIA, CLASS_A, "s101", [update(given, { followUp: "2027-01-01" })])).code).toBe("BAGRUT_TASK_NOT_YOURS");
    expect((await save(ALIA, CLASS_A, "s101", [update(hers, { followUp: "2027-01-01" })])).changed).toBe(1);
    expect((await save(ALIA, CLASS_A, "s101", [update(hers, { assignee: CARMEL })])).code).toBe("BAGRUT_ASSIGNEE_INVALID");
    expect((await save(ALIA, CLASS_A, "s101", [{ kind: "intervention.close", interventionId: given, outcome: "more" }])).ok).toBe(true);   // done by whoever does it
  });

  it("a finished task, a bad day, no day for somebody else's task and an unknown task are refused", async () => {
    await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA })]);
    const id = task("s101").interventionId, before = snapshot(p.mem);
    for (const [extra, code] of [[{ followUp: "2026-11-30" }, "BAGRUT_INTERVENTION_INVALID"], [{ followUp: "2026-02-30" }, "BAGRUT_INTERVENTION_INVALID"], [{ followUp: null }, "BAGRUT_TASK_NEEDS_DAY"], [{ priority: "x" }, "BAGRUT_INTERVENTION_INVALID"], [{ assignee: BASIL }, "BAGRUT_ASSIGNEE_INVALID"]])
      expect([extra, (await save(CARMEL, LAYER, "s101", [update(id, extra)])).code]).toEqual([extra, code]);
    expect((await save(CARMEL, LAYER, "s101", [update("iv_000000000000", { priority: "high" })])).code).toBe("BAGRUT_INTERVENTION_NOT_FOUND");
    expect(snapshot(p.mem)).toBe(before);
    await save(CARMEL, LAYER, "s101", [{ kind: "intervention.close", interventionId: id, outcome: "improved" }]);
    expect((await save(CARMEL, LAYER, "s101", [update(id, { priority: "high" })])).code).toBe("BAGRUT_TASK_CLOSED");
  });

  it("a task recorded before this phase has no field of it: it is its author's, and is given on without losing anything", async () => {
    await save(ALIA, CLASS_A, "s101", [add()]);
    const doc = stored("s101"), old = { ...doc.interventions[0] };
    delete old.assignee; delete old.priority;
    p.mem.setJson(recordName(cohortId, "s101"), { ...doc, interventions: [old] });
    expect(await numbers(ALIA)).toEqual([200, 1, 0]);
    expect((await save(CARMEL, LAYER, "s101", [update(old.interventionId, { priority: "normal" })])).changed).toBe(0);
    expect((await save(CARMEL, LAYER, "s101", [update(old.interventionId, { assignee: CARMEL })])).changed).toBe(1);
    expect(task("s101")).toEqual({ ...old, assignee: CARMEL, priority: "normal" });
    expect([await numbers(ALIA), await numbers(CARMEL)]).toEqual([[200, 0, 0], [200, 1, 0]]);
  });
});

describe("BGR52 who may be given a task", () => {
  it("names only: the layer's coordinators, and each class's own teacher for that class", async () => {
    const layer = (await get(CARMEL, { view: "staff", cohortId, ...LAYER })).jsonBody;
    expect(layer.me).toBe(CARMEL);
    const by = id => layer.staff.find(s => s.accountId === id);
    expect(layer.staff).toHaveLength(3);
    expect(by(ALIA)).toEqual({ accountId: ALIA, displayName: NAMES[ALIA], coordinator: false, classIds: ["cA"] });
    expect(by(CARMEL)).toEqual({ accountId: CARMEL, displayName: NAMES[CARMEL], coordinator: true, classIds: [] });
    const room = (await get(ALIA, { view: "staff", cohortId, ...CLASS_A })).jsonBody;
    expect([room.me, room.staff.map(s => s.accountId).sort()]).toEqual([ALIA, [ALIA, CARMEL].sort()]);
  });

  it("the views are the scope's: 404 for a stranger, another class, a principal and a subject teacher; 403 before the second factor", async () => {
    await own(p, "add-principal", { cohortId, accountId: DANA });
    p.signIn(DANA);
    for (const view of ["staff", "exams"]) {
      for (const [who, scope] of [[DANA, LAYER], [DANA, CLASS_A], [DANA, { scope: "principal" }], [DANA, { scope: "subject" }], [ALIA, CLASS_B], [ALIA, LAYER], [BASIL, CLASS_A]])
        expect([view, scope, (await get(who, { view, cohortId, ...scope })).status]).toEqual([view, scope, 404]);
      p.clock.t += 5 * 3600e3;
      const r = await get(CARMEL, { view, cohortId, ...LAYER });
      expect([r.status, r.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
      p.clock.t -= 5 * 3600e3;
    }
    expect((await get(CARMEL, { view: "all", cohortId, ...LAYER })).status).toBe(404);
    expect((await tasks(req({ method: "POST", token: p.token[ALIA] }), p.deps)).status).toBe(405);
    expect((await tasks(req({ token: "x" }), p.deps)).status).toBe(401);
  });
});

describe("BGR52 the number on the button", () => {
  it("one's own open tasks whose day has come — not another's, not a later one, not a finished one, not an undated one", async () => {
    await save(CARMEL, LAYER, "s101", [add({ assignee: ALIA }), add({ assignee: ALIA, followUp: "2026-12-03" }), add({ followUp: null })]);
    await save(ALIA, CLASS_A, "s102", [add({ followUp: "2026-12-01" }), add()]);
    expect(await numbers(ALIA)).toEqual([200, 3, 0]);
    expect(await numbers(CARMEL)).toEqual([200, 0, 0]);
    expect(await numbers(BASIL)).toEqual([200, 0, 0]);
    await save(ALIA, CLASS_A, "s102", [{ kind: "intervention.close", interventionId: task("s102").interventionId, outcome: "improved" }]);
    expect(await numbers(ALIA)).toEqual([200, 2, 0]);
    at(ALIA, Date.UTC(2026, 11, 3, 9));
    expect(await numbers(ALIA)).toEqual([200, 3, 0]);
  });

  it("the school's day decides, not the UTC day", async () => {
    await save(ALIA, CLASS_A, "s101", [add({ followUp: "2026-12-03" })]);
    at(ALIA, Date.UTC(2026, 11, 2, 21, 30));
    expect((await numbers(ALIA))[1]).toBe(0);
    p.clock.t = Date.UTC(2026, 11, 2, 22, 30);   // 00:30 at the school
    expect((await numbers(ALIA))[1]).toBe(1);
  });

  it("an exam of the next seven days counts once, only while a student of the scope waits for it", async () => {
    await save(CARMEL, LAYER, "s101", [plan(["ict"])]);
    await save(CARMEL, LAYER, "s102", [plan(["ict"])]);
    await sessions([{ sessionId: "w", label: "شتاء", exams: [{ questionnaire: "ict.ext", date: "2026-12-09" }, { questionnaire: "ict.alt", date: "2026-12-10" }] }]);
    expect([await numbers(CARMEL), await numbers(ALIA), await numbers(BASIL)]).toEqual([[200, 0, 1], [200, 0, 1], [200, 0, 0]]);   // nobody of cB takes it
    const view = (await get(ALIA, { view: "exams", cohortId, ...CLASS_A })).jsonBody;
    expect([view.today, view.days, view.exams.map(e => [e.date, e.questionnaire, e.session, e.waiting])]).toEqual(["2026-12-02", 7, [["2026-12-09", "ict.ext", "شتاء", 2], ["2026-12-10", "ict.alt", "شتاء", 2]]]);
    const grade = { kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 80, magen: null, sessionId: null };
    await save(CARMEL, LAYER, "s101", [grade]);
    expect((await get(ALIA, { view: "exams", cohortId, ...CLASS_A })).jsonBody.exams[0].waiting).toBe(1);
    await save(CARMEL, LAYER, "s102", [grade]);
    expect(await numbers(CARMEL)).toEqual([200, 0, 0]);
    at(CARMEL, Date.UTC(2026, 11, 10, 9));
    expect(await numbers(CARMEL)).toEqual([200, 0, 1]);   // today's exam is still ahead
    at(CARMEL, Date.UTC(2026, 11, 11, 9));
    expect(await numbers(CARMEL)).toEqual([200, 0, 0]);
  });

  it("a student in two classes of the layer waits for an exam once", async () => {
    shareIntoB();
    await save(CARMEL, LAYER, "s101", [plan(["ict"])]);
    await sessions([{ sessionId: "w", label: "شتاء", exams: [{ questionnaire: "ict.ext", date: "2026-12-05" }] }]);
    expect((await get(CARMEL, { view: "exams", cohortId, ...LAYER })).jsonBody.exams.map(e => e.waiting)).toEqual([1]);
  });

  it("a coordinator who also teaches a class of the layer: each task and exam once in the total, and in each of his scopes", async () => {
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), ownerId: CARMEL });
    await save(CARMEL, LAYER, "s101", [plan(["ict"]), add()]);
    await save(CARMEL, LAYER, "s201", [add()]);
    await sessions([{ sessionId: "w", label: "شتاء", exams: [{ questionnaire: "ict.ext", date: "2026-12-05" }] }]);
    const { due, exams, scopes } = (await get(CARMEL)).jsonBody;
    expect([due, exams]).toEqual([2, 1]);
    expect(scopes).toEqual([{ cohortId, scope: "layer", due: 2, reviews: 0, exams: 1 }, { cohortId, scope: "homeroom", classId: "cA", due: 1, reviews: 0, exams: 1 }]);
  });

  it("numbers only, also before the coordinator's second factor: no name, no student, no exam, no grade", async () => {
    await save(CARMEL, LAYER, "s101", [plan(["ict"]), add()]);
    await sessions([{ sessionId: "w", label: "شتاء-FREETEXT", exams: [{ questionnaire: "ict.ext", date: "2026-12-05" }] }]);
    p.signIn(CARMEL);   // a new session: no second factor passed in it
    expect((await get(CARMEL, { view: "staff", cohortId, ...LAYER })).status).toBe(403);
    const r = await get(CARMEL);
    expect(r.jsonBody).toEqual({ ok: true, days: 7, due: 1, reviews: 0, exams: 1, scopes: [{ cohortId, scope: "layer", due: 1, reviews: 0, exams: 1 }] });
    expect(r.headers["Cache-Control"]).toBe("no-store");
  });

  it("a teacher with nothing here gets nothing, an archived layer alerts nobody, and a failed read is a 503 — never «no tasks»", async () => {
    await save(ALIA, CLASS_A, "s101", [add()]);
    const dana = await get(DANA);
    expect([dana.status, dana.jsonBody.due, dana.jsonBody.scopes]).toEqual([200, 0, []]);
    const good = stored("s101");
    p.mem.setJson(recordName(cohortId, "s101"), { ...good, interventions: "broken" });
    const broken = await get(ALIA);
    expect([broken.status, broken.jsonBody.due]).toEqual([503, undefined]);
    p.mem.setJson(recordName(cohortId, "s101"), good);
    await own(p, "archive", { cohortId });
    expect(await numbers(ALIA)).toEqual([200, 0, 0]);
  });

  it("reading writes nothing", async () => {
    await save(ALIA, CLASS_A, "s101", [add()]);
    const before = snapshot(p.mem);
    await get(ALIA); await get(ALIA, { view: "staff", cohortId, ...CLASS_A }); await get(ALIA, { view: "exams", cohortId, ...CLASS_A });
    expect(snapshot(p.mem)).toBe(before);
  });
});

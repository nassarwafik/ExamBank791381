import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { handler as manageHandler } from "../src/functions/manage-assignments.js";
import { handler as studentAssignmentHandler } from "../src/functions/student-assignment.js";
import { handler as dashboardHandler } from "../src/functions/student-dashboard.js";
import { ASSIGNMENT_TYPES, assignmentTypeOf, parseAssignmentTypeInput } from "../src/lib/assignment-type.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// P4 — the optional assignment type (owner decision 2026-12-16): «واجب بيتي» / «اختبار قصير» / «اختبار» / «تدريب». A LABEL only:
// set on create, edited with the title (updateDetails) at any time, echoed in the teacher summary and shown to students. An
// assignment without one stays exactly as before (no field stored, none sent to students). Drives the REAL handlers over the
// in-memory blob store.

const S1 = "11111111-1111-1111-1111-111111111111";
const CID = "c1";
const T0 = Date.UTC(2026, 8, 1, 8, 0, 0);
const EXAM = { questions: [{ examQuestionId: "q1", presentationType: "trueFalse", marks: 10, answer: { correct: true } }] };
const iso = ms => new Date(ms).toISOString();

let ctx, audits;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  audits = [];
  ctx = createMemoryContainer({
    ["platform/users/" + S1 + ".json"]: { schemaVersion: 3, role: "student", userId: S1, displayName: "أحمد", code: "S1", classId: CID, active: true, archived: false, authVersion: 1 },
    ["platform/classes/" + CID + ".json"]: { classId: CID, name: "الصف", active: true, status: "active", studentIds: [S1] }
  });
});
afterEach(() => { vi.useRealTimers(); });

const T = () => ({ requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), getContainer: () => ctx.container, recordAuditEvent: async (_c, ev) => { audits.push(ev); }, ensurePublishedAssignmentIndexed: async () => {}, removePublishedAssignmentFromIndex: async () => {} });
const SD = () => ({ container: ctx.container, requireStudentAuth: () => ({ ok: true, user: { sub: S1, sv: 1, role: "student" } }), recordAchievementIfEligible: async () => {} });
const manage = body => manageHandler({ method: "POST", url: "https://x/api/assignments", json: async () => body }, T());
const list = () => manageHandler({ method: "GET", url: "https://x/api/assignments" }, T());
const studentView = aid => studentAssignmentHandler({ method: "GET", params: { assignmentId: aid }, headers: { get: () => null } }, SD());
const dashboard = () => dashboardHandler({ method: "GET", url: "https://x/api/student-dashboard", headers: { get: () => null } }, SD());
const doc = aid => ctx.getJson("platform/assignments/" + aid + ".json");

async function create(extra = {}) {
  const r = await manage({ action: "create", classId: CID, title: "واجب", examSnapshot: EXAM, publish: true, maxAttempts: 1, openAt: iso(T0 - 60000), dueAt: iso(T0 + 86400000), ...extra });
  expect(r.status, JSON.stringify(r.jsonBody)).toBe(200);
  return r.jsonBody.assignment;
}

describe("P4 assignment type — the value rules", () => {
  it("exactly four values; omitted / null / '' → none; anything else is rejected, never coerced", () => {
    expect(ASSIGNMENT_TYPES).toEqual(["homework", "quiz", "exam", "practice"]);
    for (const v of [undefined, null, ""]) expect(parseAssignmentTypeInput(v)).toEqual({ ok: true, value: "" });
    for (const v of ASSIGNMENT_TYPES) expect(parseAssignmentTypeInput(v)).toEqual({ ok: true, value: v });
    for (const v of ["Exam", "test", " exam", 1, true, {}, ["exam"]]) expect(parseAssignmentTypeInput(v).ok).toBe(false);
    expect(assignmentTypeOf({ assignmentType: "quiz" })).toBe("quiz");
    expect(assignmentTypeOf({ assignmentType: "project" })).toBe("");   // unknown stored value → none, never guessed
    expect(assignmentTypeOf({})).toBe("");
    expect(assignmentTypeOf(null)).toBe("");
  });
});

describe("P4 assignment type — create", () => {
  it("stores a valid type and echoes it in the summary and the list", async () => {
    const a = await create({ assignmentType: "exam" });
    expect(a.assignmentType).toBe("exam");
    expect(doc(a.assignmentId).assignmentType).toBe("exam");
    const listed = (await list()).jsonBody.assignments.find(x => x.assignmentId === a.assignmentId);
    expect(listed.assignmentType).toBe("exam");
  });

  it("without a type: no field is stored and the summary reports ''", async () => {
    const a = await create();
    expect(a.assignmentType).toBe("");
    expect("assignmentType" in doc(a.assignmentId)).toBe(false);
  });

  it("an unknown type is refused (400) and nothing is created", async () => {
    const before = ctx.listNames ? ctx.listNames().length : null;
    const r = await manage({ action: "create", classId: CID, title: "واجب", examSnapshot: EXAM, publish: true, assignmentType: "project" });
    expect(r.status).toBe(400);
    expect(r.jsonBody.error).toBe("نوع الواجب غير صالح.");
    expect((await list()).jsonBody.assignments).toEqual([]);
    if (before !== null) expect(ctx.listNames().length).toBe(before);
  });

  it("the type changes nothing else: same attempts, timing, policy and release as an untyped twin", async () => {
    const typed = doc((await create({ assignmentType: "exam" })).assignmentId);
    const plain = doc((await create()).assignmentId);
    const strip = ({ assignmentId: _i, assignmentType: _t, createdAt: _c, updatedAt: _u, publishedAt: _p, ...rest }) => rest;
    expect(strip(typed)).toEqual(strip(plain));
  });
});

describe("P4 assignment type — updateDetails", () => {
  it("sets, changes and removes the type, also after a student started; other fields untouched", async () => {
    const { assignmentId: id } = await create({ assignmentType: "homework" });
    ctx.setJson("platform/submissions/" + id + "/" + S1 + ".json", { assignmentId: id, studentId: S1, attempts: [{ attemptNumber: 1, score: 1, totalMarks: 10, finalized: true }] });
    const before = doc(id);
    let r = await manage({ action: "updateDetails", assignmentId: id, title: "واجب", assignmentType: "quiz" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.assignment.assignmentType).toBe("quiz");
    const { assignmentType: _a, updatedAt: _u, ...restBefore } = before;
    const { assignmentType: _b, updatedAt: _v, ...restAfter } = doc(id);
    expect(restAfter).toEqual(restBefore);
    expect(audits.at(-1)).toMatchObject({ action: "assignment.updateDetails", details: { typeChanged: true, assignmentType: "quiz" } });
    r = await manage({ action: "updateDetails", assignmentId: id, title: "واجب", assignmentType: "" });
    expect(r.jsonBody.assignment.assignmentType).toBe("");
    expect("assignmentType" in doc(id)).toBe(false);
    expect(audits.at(-1).details).toMatchObject({ typeChanged: true, assignmentType: "" });
    r = await manage({ action: "updateDetails", assignmentId: id, title: "واجب", assignmentType: null });
    expect(r.status).toBe(200);
    expect(audits.at(-1).details).toMatchObject({ typeChanged: false });
  });

  it("a request without the key (an older client) keeps the type, and its audit record has no type fields", async () => {
    const { assignmentId: id } = await create({ assignmentType: "practice" });
    const r = await manage({ action: "updateDetails", assignmentId: id, title: "عنوان جديد" });
    expect(r.status).toBe(200);
    expect(doc(id)).toMatchObject({ title: "عنوان جديد", assignmentType: "practice" });
    expect(audits.at(-1).details).toEqual({ assignmentId: id, titleChanged: true, instructionsChanged: false });
  });

  it("an unknown type is refused (400) and the document is unchanged", async () => {
    const { assignmentId: id } = await create({ assignmentType: "exam" });
    const before = JSON.stringify(doc(id));
    for (const assignmentType of ["project", 3, "EXAM"]) {
      const r = await manage({ action: "updateDetails", assignmentId: id, title: "تغيير", assignmentType });
      expect(r.status).toBe(400);
    }
    expect(JSON.stringify(doc(id))).toBe(before);
  });
});

describe("P4 assignment type — what students see", () => {
  it("the assignment page (before starting) and the dashboard card carry the type", async () => {
    const { assignmentId: id } = await create({ assignmentType: "quiz" });
    const view = await studentView(id);
    expect(view.status, JSON.stringify(view.jsonBody)).toBe(200);
    expect(view.jsonBody.assignment.assignmentType).toBe("quiz");
    const dash = await dashboard();
    expect(dash.status, JSON.stringify(dash.jsonBody)).toBe(200);
    expect(dash.jsonBody.assignments.find(x => x.assignmentId === id).assignmentType).toBe("quiz");
  });

  it("an untyped assignment sends no type field to students (responses as before)", async () => {
    const { assignmentId: id } = await create();
    expect("assignmentType" in (await studentView(id)).jsonBody.assignment).toBe(false);
    expect("assignmentType" in (await dashboard()).jsonBody.assignments.find(x => x.assignmentId === id)).toBe(false);
  });
});

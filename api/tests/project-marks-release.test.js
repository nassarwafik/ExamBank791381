import { describe, it, expect } from "vitest";
import { handler as studentTracker } from "../src/functions/student-project-tracker.js";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { getStorageNamespace, getProjectDefinition } from "../src/lib/project-tracker/registry.js";
import { marksReleased, withholdMarks } from "../src/lib/project-tracker/marks-release.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { FEED_PREFIX, publicPost } from "../src/lib/achievement-feed.js";
import { recordProjectMilestones } from "../src/lib/achievement-milestones.js";

// Owner decision (2026-12-18) — a project's marks reach the student only once they hand in the project's exam form. Until then
// the student tracker response carries no grade, rank, evaluation or stage score (the server withholds them: hiding them in the
// page would not be protection), nor the teacher's notes on the stages (owner decision, same day). Progress and statuses stay.
// No form opened → nothing changes.

const NOW = "2026-12-18T10:00:00.000Z";
const user = (id, cid) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id });
const room = (id, codes) => ({ classId: id, name: "صف " + id, grade: "12", schoolYear: "2026", active: true, status: "active", studentIds: [], programCodes: codes, createdAt: NOW, updatedAt: NOW });
function keysDeep(value, into = new Set()) {
  if (Array.isArray(value)) value.forEach(v => keysDeep(v, into));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { into.add(k); keysDeep(v, into); }
  return into;
}
function setup() {
  const ctx = createMemoryContainer({ "platform/classes/c1.json": room("c1", ["794589", "899373"]), "platform/users/s1.json": user("s1", "c1") });
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
  const studentDeps = { ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: "s1", sv: 1 }, student: ctx.getJson("platform/users/s1.json") }) };
  const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const project = async code => (await studentTracker({ method: "GET", url: "https://x/api/student-project-tracker", json: async () => ({}) }, studentDeps)).jsonBody.projects.find(p => p.projectCode === code);
  const teacher = (code, body) => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: code, classId: "c1", ...body }) }, teacherDeps);
  // The teacher approves and marks a stage, with a note.
  const grade = async (code, stageId, score) => {
    expect((await teacher(code, { action: "progress.update", studentId: "s1", stageId, status: "approved", note: "أحسنت" })).status).toBe(200);
    expect((await teacher(code, { action: "score.set", studentId: "s1", stageId, score })).status).toBe(200);
  };
  const handIn = (status, code = "794589") => ctx.setJson(getStorageNamespace(code).examFormAnswersName("c1", "s1"), { schemaVersion: 1, projectCode: code, classId: "c1", studentId: "s1", status, revision: 2, answers: {} });
  return { ctx, project, teacher, grade, handIn };
}
const firstStage = p => p.stages.find(s => s.active !== false).stageId;

describe("project marks are withheld until the student hands in the exam form", () => {
  it("no form opened for the class: the marks show as before", async () => {
    const t = setup();
    const stageId = firstStage(await t.project("794589"));
    await t.grade("794589", stageId, 90);
    const p = await t.project("794589");
    expect("marksWithheld" in p).toBe(false);
    expect(p.performance).toBeTruthy();
    expect(p.evaluation).toBeTruthy();
    expect(p.progress[stageId].score).toBe(90);
    expect(p.progress[stageId].note).toBe("أحسنت");
  });

  it("form opened, not handed in: no grade, rank, evaluation, stage score or teacher's note; the status stays", async () => {
    const t = setup();
    const stageId = firstStage(await t.project("794589"));
    await t.grade("794589", stageId, 90);
    await t.teacher("794589", { action: "examForm.open" });
    const p = await t.project("794589");
    expect(p.marksWithheld).toBe(true);
    expect(p.performance).toBeNull();
    expect(p.evaluation).toBeNull();
    expect(p.progress[stageId]).toMatchObject({ status: "approved" });
    const keys = keysDeep(p);
    for (const k of ["score", "note", "grade", "gradePrecise", "projectStrength", "tier", "projectScore", "stageValues"]) expect(keys.has(k)).toBe(false);
    expect(p.examForm).toMatchObject({ status: "draft" });
    expect(p.summary.overallProgress).toBeGreaterThan(0);                  // progress is not a mark: it stays
  });

  it("a draft stays withheld even after the teacher closes the form", async () => {
    const t = setup();
    await t.teacher("794589", { action: "examForm.open" });
    t.handIn("draft");
    await t.teacher("794589", { action: "examForm.close" });
    expect((await t.project("794589")).marksWithheld).toBe(true);
  });

  for (const status of ["submitted", "returned", "approved"]) {
    it("handed in (" + status + "): every mark and every scored stage shows", async () => {
      const t = setup();
      const stageId = firstStage(await t.project("794589"));
      await t.grade("794589", stageId, 90);
      await t.teacher("794589", { action: "examForm.open" });
      t.handIn(status);
      const p = await t.project("794589");
      expect("marksWithheld" in p).toBe(false);
      expect(p.performance.grade).toBeGreaterThan(0);
      expect(p.evaluation).toBeTruthy();
      expect(p.progress[stageId].score).toBe(90);
      expect(p.progress[stageId].note).toBe("أحسنت");
    });
  }

  it("the gate is per project: another project without a form keeps its marks", async () => {
    const t = setup();
    const other = firstStage(await t.project("899373"));
    await t.grade("899373", other, 80);
    await t.teacher("794589", { action: "examForm.open" });
    expect((await t.project("794589")).marksWithheld).toBe(true);
    const p = await t.project("899373");
    expect("marksWithheld" in p).toBe(false);
    expect(p.progress[other].score).toBe(80);
  });

  it("a form that cannot be read fails closed: the page still loads, the marks stay withheld", async () => {
    const t = setup();
    const stageId = firstStage(await t.project("794589"));
    await t.grade("794589", stageId, 90);
    await t.teacher("794589", { action: "examForm.open" });
    t.handIn("submitted");
    const name = getStorageNamespace("794589").examFormClassName("c1");
    const broken = t.ctx.getJson(name);
    broken.template.sections[0].weight += 5;
    t.ctx.setJson(name, broken);
    const p = await t.project("794589");
    expect("examForm" in p).toBe(false);
    expect(p.marksWithheld).toBe(true);
    expect(p.progress[stageId].score).toBeUndefined();
  });
});

describe("marks-release (pure)", () => {
  it("decides from the form summary", () => {
    expect(marksReleased({ summary: null })).toBe(true);
    expect(marksReleased({ summary: { status: "draft" } })).toBe(false);
    expect(marksReleased({ summary: { status: "submitted" } })).toBe(true);
    expect(marksReleased({ summary: { status: "returned" } })).toBe(true);
    expect(marksReleased({ summary: { status: "approved" } })).toBe(true);
    expect(marksReleased({ summary: { status: "anything-else" } })).toBe(false);
    expect(marksReleased({ summary: null, unreadable: true })).toBe(false);
    expect(marksReleased(null)).toBe(false);
  });
  it("withholds without touching the input", () => {
    const input = { projectCode: "x", performance: { grade: 9 }, evaluation: { projectScore: 9 }, progress: { A: { status: "approved", score: 9, note: "n" } } };
    const out = withholdMarks(input);
    expect(out).toMatchObject({ performance: null, evaluation: null, marksWithheld: true, progress: { A: { status: "approved" } } });
    expect("score" in out.progress.A).toBe(false);
    expect("note" in out.progress.A).toBe(false);
    expect(input.progress.A).toEqual({ status: "approved", score: 9, note: "n" });
  });
});

// The class feed — a project rank is a mark: before the form is handed in, no project_rank_up is posted, and the one-time
// project_complete is posted without the rank. Milestones run for real here (not stubbed).
function feedSetup() {
  const ctx = createMemoryContainer({ "platform/classes/c1.json": room("c1", ["794589"]), "platform/users/s1.json": user("s1", "c1") });
  const deps = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const teacher = body => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: "794589", classId: "c1", ...body }) }, deps);
  const stages = getProjectDefinitionStages();
  const finishAll = async () => { for (const stageId of stages) expect((await teacher({ action: "progress.update", studentId: "s1", stageId, status: "approved", score: 100 })).status).toBe(200); };
  const posts = () => ctx.names(FEED_PREFIX).map(n => ctx.getJson(n));
  const handIn = status => ctx.setJson(getStorageNamespace("794589").examFormAnswersName("c1", "s1"), { schemaVersion: 1, projectCode: "794589", classId: "c1", studentId: "s1", status, revision: 2, answers: {} });
  return { ctx, teacher, finishAll, posts, handIn };
}
function getProjectDefinitionStages() { return getProjectDefinition("794589").stages.filter(s => s.active !== false && s.required).map(s => s.stageId); }

describe("the class feed's project rank waits for the exam form too", () => {
  it("no form opened: rank-ups and the completion with its rank, as before", async () => {
    const t = feedSetup();
    await t.finishAll();
    expect(t.posts().some(p => p.eventType === "project_rank_up")).toBe(true);
    expect(t.posts().find(p => p.eventType === "project_complete").project).toMatchObject({ tier: "legendary", projectStrength: 600 });
  });

  it("form opened, not handed in: no rank-up; the completion is posted without the rank", async () => {
    const t = feedSetup();
    expect((await t.teacher({ action: "examForm.open" })).status).toBe(200);
    await t.finishAll();
    expect(t.posts().some(p => p.eventType === "project_rank_up")).toBe(false);
    const done = t.posts().find(p => p.eventType === "project_complete");
    expect(done.project).toEqual({ projectCode: "794589", title: expect.any(String) });
    expect(publicPost(done).project).toMatchObject({ tier: null, level: 0, projectStrength: 0 });
  });

  it("handed in: rank-ups and the completion with its rank", async () => {
    const t = feedSetup();
    await t.teacher({ action: "examForm.open" });
    t.handIn("submitted");
    await t.finishAll();
    expect(t.posts().some(p => p.eventType === "project_rank_up")).toBe(true);
    expect(t.posts().find(p => p.eventType === "project_complete").project).toMatchObject({ tier: "legendary" });
  });

  it("a form that cannot be read: no rank-up, the completion without the rank (fail closed)", async () => {
    const t = feedSetup();
    const def = getProjectDefinition("794589");
    const workDef = { ...def, stages: def.stages };
    const after = { stages: Object.fromEntries(getProjectDefinitionStages().map(id => [id, { status: "approved", score: 100 }])) };
    const created = await recordProjectMilestones(t.ctx.container, { classId: "c1", student: { userId: "s1", displayName: "طالب s1" }, projectCode: "794589", projectTitle: "x", workDef, before: null, after, now: NOW },
      { studentFormSummary: async () => { throw new Error("storage down"); } });
    expect(created).toEqual(["complete"]);
    expect(t.posts().find(p => p.eventType === "project_complete").project.tier).toBeUndefined();
  });
});

import { describe, it, expect } from "vitest";
import { handler as studentTracker } from "../src/functions/student-project-tracker.js";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { getStorageNamespace } from "../src/lib/project-tracker/registry.js";
import { marksReleased, withholdMarks } from "../src/lib/project-tracker/marks-release.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Owner decision (2026-12-18) — a project's marks reach the student only once they hand in the project's exam form. Until then
// the student tracker response carries no grade, rank, evaluation or stage score (the server withholds them: hiding them in the
// page would not be protection). Progress, statuses and the teacher's notes stay. No form opened → nothing changes.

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
  });

  it("form opened, not handed in: no grade, rank, evaluation or stage score; status and note stay", async () => {
    const t = setup();
    const stageId = firstStage(await t.project("794589"));
    await t.grade("794589", stageId, 90);
    await t.teacher("794589", { action: "examForm.open" });
    const p = await t.project("794589");
    expect(p.marksWithheld).toBe(true);
    expect(p.performance).toBeNull();
    expect(p.evaluation).toBeNull();
    expect(p.progress[stageId]).toMatchObject({ status: "approved", note: "أحسنت" });
    const keys = keysDeep(p);
    for (const k of ["score", "grade", "gradePrecise", "projectStrength", "tier", "projectScore", "stageValues"]) expect(keys.has(k)).toBe(false);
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
    expect(out).toMatchObject({ performance: null, evaluation: null, marksWithheld: true, progress: { A: { status: "approved", note: "n" } } });
    expect("score" in out.progress.A).toBe(false);
    expect(input.progress.A.score).toBe(9);
  });
});

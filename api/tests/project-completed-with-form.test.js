import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRequire } from "node:module";

// The dashboard's «مكتملون» counts the exam form too (owner request 2026-12-17): the class summary carries
// `completedWithFormCount` — every stage done AND the form handed in (submitted or approved) — only when the class's form was
// opened. A class whose form was never opened keeps a byte-identical summary (no new key); `completedCount` is unchanged.
const require = createRequire(import.meta.url);
const analytics = require("../src/lib/project-tracker/analytics.js");
const registry = require("../src/lib/project-tracker/registry.js");
const service = require("../src/lib/project-tracker/service.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");
const { handler: tracker } = require("../src/functions/project-tracker.js");
const { handler: reports } = require("../src/functions/reports.js");
const { computeTeacherProgress } = require("../src/lib/owner-teacher-progress.js");

const NOW = "2026-12-17T10:00:00.000Z";
const CODE = "899373";
const NS = registry.getStorageNamespace(CODE);
const DEF = registry.getProjectDefinition(CODE);
const ACTIVE = DEF.stages.filter(s => s.active === true).map(s => s.stageId);
const workDef = () => service.workingDefinition(CODE, service.buildClassSnapshot(DEF, "c1", NOW));
const doc = (id, stages) => ({ schemaVersion: 1, programCode: CODE, classId: "c1", studentId: id, startedAt: NOW, updatedAt: NOW, stages, history: [] });
const ALL = Object.fromEntries(ACTIVE.map(id => [id, { status: "approved" }]));
const HALF = { [ACTIVE[0]]: { status: "approved" } };
const entry = (id, stages) => ({ studentId: id, displayName: id, progress: doc(id, stages) });

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) }); });
afterEach(() => { vi.useRealTimers(); });

describe("class summary — completedWithFormCount", () => {
  it("counts only the students with every stage done AND the form handed in", () => {
    expect(registry.getExamFormTemplate(CODE)).toBeTruthy();
    const entries = [entry("a", ALL), entry("b", ALL), entry("c", HALF), entry("d", ALL)];
    const s = analytics.buildClassSummary(workDef(), entries, NOW, { handedIn: new Set(["a", "c"]) });
    expect(s.completedCount).toBe(3);
    expect(s.completedWithFormCount).toBe(1);   // a only: b and d did not hand in, c has not finished the stages
  });
  it("is absent without a handed-in set, and the rest of the summary is unchanged", () => {
    const entries = [entry("a", ALL), entry("c", HALF)];
    const without = analytics.buildClassSummary(workDef(), entries, NOW);
    expect("completedWithFormCount" in without).toBe(false);
    expect(analytics.buildClassSummary(workDef(), entries, NOW, { handedIn: null })).toEqual(without);
    const withForm = analytics.buildClassSummary(workDef(), entries, NOW, { handedIn: new Set() });
    const { completedWithFormCount, ...rest } = withForm;
    expect(completedWithFormCount).toBe(0);
    expect(rest).toEqual(without);
  });

  function setup(formOpened, forms = {}) {
    const seed = { "platform/classes/c1.json": { classId: "c1", name: "صف", grade: "11", schoolYear: "2026", active: true, status: "active", ownerId: "t_owner_view", studentIds: ["s1", "s2", "s3", "s4"], programCodes: [CODE], createdAt: NOW, updatedAt: NOW } };
    for (const [id, stages] of [["s1", ALL], ["s2", ALL], ["s3", HALF], ["s4", ALL]]) {
      seed["platform/users/" + id + ".json"] = { userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: id, code: "C" + id };
      seed[NS.progressName("c1", id)] = doc(id, stages);
    }
    for (const [id, status] of Object.entries(forms)) seed[NS.examFormAnswersName("c1", id)] = { schemaVersion: 1, projectCode: CODE, classId: "c1", studentId: id, status, answers: {}, revision: 1 };
    const ctx = createMemoryContainer(seed);
    const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "t" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
    const call = (method, url, body = {}) => tracker({ method, url: "https://x/api/project-tracker" + url, json: async () => ({ projectCode: CODE, classId: "c1", ...body }) }, deps);
    const report = q => reports({ method: "GET", url: "https://x/api/reports?" + q, json: async () => ({}) }, deps);
    return {
      ctx,
      open: () => call("POST", "", { action: "examForm.open" }),
      summary: async () => (await call("GET", "?projectCode=" + CODE + "&resource=summary&classId=c1")).jsonBody.summary,
      classReport: async () => (await report("type=class&classId=c1")).jsonBody.projects.find(p => p.projectCode === CODE),
      projectReport: async () => (await report("type=project&projectCode=" + CODE + "&classId=c1")).jsonBody.summary,
      owner: async () => (await computeTeacherProgress(ctx.container, { tenant: "t_owner_view" }, { nowMs: Date.parse(NOW) })).projects.find(p => p.projectCode === CODE)
    };
  }

  it("through the real route: absent while the class's form was never opened", async () => {
    const t = setup(false);
    const s = await t.summary();
    expect(s.completedCount).toBe(3);
    expect("completedWithFormCount" in s).toBe(false);
  });
  it("through the real route: once the form is opened, only handed-in forms count (a draft or a returned form does not)", async () => {
    const t = setup(true, { s1: "submitted", s2: "draft", s3: "approved", s4: "returned" });
    expect((await t.open()).status).toBe(200);
    const s = await t.summary();
    expect(s.completedCount).toBe(3);
    expect(s.completedWithFormCount).toBe(1);   // s1: stages done + submitted. s3 approved its form but not every stage.
  });

  // Unified (owner request 2026-12-17): the class report, the project report and the owner's progress view show the same «مكتملون».
  it("reports and the owner's progress view: the same form-aware «مكتملون» as the dashboard once the form is opened", async () => {
    const t = setup(true, { s1: "submitted", s2: "draft", s3: "approved", s4: "returned" });
    expect((await t.open()).status).toBe(200);
    expect((await t.classReport()).completedCount).toBe(1);
    const project = await t.projectReport();
    expect(project.completedWithFormCount).toBe(1);
    expect(project.completedCount).toBe(3);          // the stages-only count stays as it was; the view shows the form-aware one
    expect((await t.owner()).completedCount).toBe(1);
  });
  it("reports and the owner's progress view: a class whose form was never opened keeps the stages-only count", async () => {
    const t = setup(false);
    expect((await t.classReport()).completedCount).toBe(3);
    expect("completedWithFormCount" in (await t.projectReport())).toBe(false);
    expect((await t.owner()).completedCount).toBe(3);
  });
});

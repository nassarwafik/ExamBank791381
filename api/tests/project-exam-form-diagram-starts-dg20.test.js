import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { getExamFormTemplate, getStorageNamespace } from "../src/lib/project-tracker/registry.js";
import { handler as studentForm } from "../src/functions/student-project-exam-form.js";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Phase DG20 (docs/enterprise-diagram-editor-design.md §33) — a question that asks for more than one diagram («أرفق صورة مخطط ERD
// وصورة مخطط DFD») may start from up to three templates, in the teacher's order. One template keeps the DG19 shape (its id); two or
// three are a list. Stored and shown filtered: known ids, in order, without repeats, at most three.
const require_ = createRequire(import.meta.url);
const { MAX_PER_QUESTION, normalizeDiagramStarts, diagramStartsOf, startIds } = require_("../src/lib/project-tracker/diagram-starts.js");

const CODE = "899373";
const NS = getStorageNamespace(CODE);
const NOW = "2026-11-29T08:00:00.000Z";
const TEMPLATE = getExamFormTemplate(CODE);
const IMAGES = TEMPLATE.sections.flatMap(s => s.questions).filter(q => q.kind === "image");
const TWO = IMAGES.find(q => /ERD/.test(q.prompt) && /DFD/.test(q.prompt));          // «أرفق صورة مخطط ERD وصورة مخطط DFD من كتابك»
const ONE = IMAGES.find(q => q !== TWO);

function setup() {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف c1", grade: "12", schoolYear: "2026", active: true, status: "active", studentIds: [], programCodes: [CODE], createdAt: NOW, updatedAt: NOW },
    "platform/users/s1.json": { userId: "s1", role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب s1", code: "Cs1" }
  });
  const audits = [];
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async (_c, ev) => { audits.push(ev); } };
  const studentDeps = { ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: "s1", sv: 1 }, student: ctx.getJson("platform/users/s1.json") }) };
  const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const teacher = body => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: CODE, classId: "c1", ...body }) }, teacherDeps);
  const get = () => studentForm({ method: "GET", url: "https://x/api/student-project-exam-form?projectCode=" + CODE, json: async () => ({}) }, studentDeps);
  return { ctx, audits, teacher, get, classForm: () => ctx.getJson(NS.examFormClassName("c1")) };
}

describe("DG20 — up to three templates for one question", () => {
  it("the 899373 form has the question that asks for two diagrams", () => {
    expect(TWO).toBeTruthy();
    expect(MAX_PER_QUESTION).toBe(3);
  });
  it("one id stays one id (DG19's shape); two or three are a list in the teacher's order", () => {
    expect(normalizeDiagramStarts({ [ONE.questionId]: "library.erd" }, TEMPLATE)).toEqual({ [ONE.questionId]: "library.erd" });
    expect(normalizeDiagramStarts({ [ONE.questionId]: ["library.erd"] }, TEMPLATE)).toEqual({ [ONE.questionId]: "library.erd" });
    expect(normalizeDiagramStarts({ [TWO.questionId]: ["school.erd", "school.dfd"] }, TEMPLATE)).toEqual({ [TWO.questionId]: ["school.erd", "school.dfd"] });
    expect(normalizeDiagramStarts({ [TWO.questionId]: ["school.dfd", "school.erd", "school.dsd"] }, TEMPLATE)[TWO.questionId]).toEqual(["school.dfd", "school.erd", "school.dsd"]);
  });
  it("refused: none, more than three, a repeat, an unknown one in the list, a list inside the list", () => {
    const q = TWO.questionId;
    for (const [value, code] of [
      [[], "BAD_DIAGRAM_STARTS"],
      [["school.erd", "school.dfd", "school.dsd", "school.class"], "BAD_DIAGRAM_STARTS"],
      [["school.erd", "school.erd"], "DUPLICATE_DIAGRAM_TEMPLATE"],
      [["school.erd", "school.mindmap"], "UNKNOWN_DIAGRAM_TEMPLATE"],
      [[["school.erd"]], "UNKNOWN_DIAGRAM_TEMPLATE"],
      [["school.erd", null], "UNKNOWN_DIAGRAM_TEMPLATE"],
    ]) expect(() => normalizeDiagramStarts({ [q]: value }, TEMPLATE), JSON.stringify(value)).toThrow(expect.objectContaining({ code }));
  });
  it("stored lists are filtered: unknown and repeated ids dropped, at most three, one left becomes an id", () => {
    const q = TWO.questionId;
    const of = v => diagramStartsOf({ diagramStarts: { [q]: v } }, TEMPLATE)[q];
    expect(of(["school.erd", "nope.erd", "school.erd", "school.dfd"])).toEqual(["school.erd", "school.dfd"]);
    expect(of(["nope.erd", "school.erd"])).toBe("school.erd");
    expect(of(["a.b", "c.d"])).toBeUndefined();
    expect(of(["school.erd", "school.dfd", "school.dsd", "school.class"])).toEqual(["school.erd", "school.dfd", "school.dsd"]);
    expect(of("school.erd")).toBe("school.erd");
    expect(startIds("x")).toEqual(["x"]);
    expect(startIds(["x", "y"])).toEqual(["x", "y"]);
    expect(startIds(undefined)).toEqual([]);
  });
  it("through the routes: saved, shown to the teacher and the student as saved; reordering is a change", async () => {
    const t = setup();
    await t.teacher({ action: "examForm.open", imageAnswers: true });
    const want = { [TWO.questionId]: ["school.erd", "school.dfd"], [ONE.questionId]: "store.dsd" };
    const r = await t.teacher({ action: "examForm.diagramStarts", starts: want });
    expect(r.status).toBe(200);
    expect(t.classForm().diagramStarts).toEqual(want);
    expect(r.jsonBody.examForm.diagramStarts).toEqual(want);
    expect((await t.get()).jsonBody.diagramStarts).toEqual(want);
    const same = await t.teacher({ action: "examForm.diagramStarts", starts: { [ONE.questionId]: ["store.dsd"], [TWO.questionId]: ["school.erd", "school.dfd"] } });
    expect(same.jsonBody.changed).toBe(false);
    const swapped = await t.teacher({ action: "examForm.diagramStarts", starts: { ...want, [TWO.questionId]: ["school.dfd", "school.erd"] } });
    expect(swapped.jsonBody.changed).toBe(true);
    expect(t.audits.filter(a => a.action === "project.exam_form.diagram_starts").map(a => a.details.starts[TWO.questionId])).toEqual([["school.erd", "school.dfd"], ["school.dfd", "school.erd"]]);
  });
  it("a refused list writes nothing", async () => {
    const t = setup();
    await t.teacher({ action: "examForm.open", imageAnswers: true });
    const before = JSON.stringify(t.classForm());
    const r = await t.teacher({ action: "examForm.diagramStarts", starts: { [TWO.questionId]: ["school.erd", "school.erd"] } });
    expect(r.status).toBe(400);
    expect(r.jsonBody.code).toBe("DUPLICATE_DIAGRAM_TEMPLATE");
    expect(JSON.stringify(t.classForm())).toBe(before);
  });
});

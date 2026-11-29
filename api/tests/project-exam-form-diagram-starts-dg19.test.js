import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { getExamFormTemplate, getStorageNamespace } from "../src/lib/project-tracker/registry.js";
import { handler as studentForm } from "../src/functions/student-project-exam-form.js";
import { handler as tracker } from "../src/functions/project-tracker.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Phase DG19 — «نقطة البداية في محرّر المخططات» (docs/enterprise-diagram-editor-design.md §32): for an image question of a class's
// exam form, the teacher picks one of the diagram editor's ready-made templates; the student's form names it, and the student's
// editor opens it. The server stores only the id, checked against a closed list and against the class's frozen questions; it never
// changes a question, an answer, a progress count or a mark.
const require_ = createRequire(import.meta.url);
const { TEMPLATE_IDS, normalizeDiagramStarts, diagramStartsOf } = require_("../src/lib/project-tracker/diagram-starts.js");

const CODE = "883589";
const NS = getStorageNamespace(CODE);
const NOW = "2026-11-29T08:00:00.000Z";
const TEMPLATE = getExamFormTemplate(CODE);
const QUESTIONS = TEMPLATE.sections.flatMap(s => s.questions);
const IMAGES = QUESTIONS.filter(q => q.kind === "image");
const ERD_Q = IMAGES.find(q => /ERD|العلاقات/.test(q.prompt));                  // «أرفق صورة مخطط العلاقات بين الجداول (… ERD)»
const OTHER_Q = IMAGES.find(q => q !== ERD_Q && q.images.min === 0) ?? IMAGES.find(q => q !== ERD_Q);
const TEXT_Q = QUESTIONS.find(q => q.kind === "shortText");
const clone = v => JSON.parse(JSON.stringify(v));
const user = (id, cid) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id });
const room = (id, extra = {}) => ({ classId: id, name: "صف " + id, grade: "12", schoolYear: "2026", active: true, status: "active", studentIds: [], programCodes: [CODE], createdAt: NOW, updatedAt: NOW, ...extra });

function setup(extra = {}) {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": room("c1"), "platform/classes/c2.json": room("c2"), "platform/classes/old.json": room("old", { status: "archived", active: false }),
    "platform/users/s1.json": user("s1", "c1"), "platform/users/s3.json": user("s3", "c2"),
    ...extra
  });
  const audits = [];
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async (_c, ev) => { audits.push(ev); } };
  const studentDeps = id => ({ ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: id, sv: 1 }, student: ctx.getJson("platform/users/" + id + ".json") }) });
  const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const get = (id = "s1") => studentForm({ method: "GET", url: "https://x/api/student-project-exam-form?" + new URLSearchParams({ projectCode: CODE }), json: async () => ({}) }, studentDeps(id));
  const studentPost = (body, id = "s1") => studentForm({ method: "POST", url: "https://x/api/student-project-exam-form", json: async () => ({ projectCode: CODE, ...body }) }, studentDeps(id));
  const teacher = (body, classId = "c1") => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: CODE, classId, ...body }) }, teacherDeps);
  const teacherGet = (params, classId = "c1") => tracker({ method: "GET", url: "https://x/api/project-tracker?" + new URLSearchParams({ projectCode: CODE, classId, ...params }), json: async () => ({}) }, teacherDeps);
  const open = (options = { imageAnswers: true }, classId = "c1") => teacher({ action: "examForm.open", ...options }, classId);
  const setStarts = (starts, classId = "c1") => teacher({ action: "examForm.diagramStarts", starts }, classId);
  const classForm = (classId = "c1") => ctx.getJson(NS.examFormClassName(classId));
  return { ctx, audits, get, studentPost, teacher, teacherGet, open, setStarts, classForm };
}

describe("DG19 — the closed list of templates", () => {
  it("seventy ids: five projects, fourteen kinds (the editor's own list is pinned to it in src/projects/examForm/diagramStarts.dg19.test.ts)", () => {
    expect(TEMPLATE_IDS).toHaveLength(70);
    expect(new Set(TEMPLATE_IDS).size).toBe(70);
    expect(TEMPLATE_IDS).toContain("library.erd");
    expect(TEMPLATE_IDS).toContain("hotel.topology");
    expect(Object.isFrozen(TEMPLATE_IDS)).toBe(true);
  });
  it("a choice is checked key by key and stored with its keys sorted; anything else is refused", () => {
    const [a, b] = IMAGES.map(q => q.questionId);
    expect(Object.keys(normalizeDiagramStarts({ [b]: "store.dsd", [a]: "library.erd" }, TEMPLATE))).toEqual([a, b].sort());
    expect(normalizeDiagramStarts({}, TEMPLATE)).toEqual({});
    for (const bad of [null, [], "library.erd", 5, Object.create({ x: 1 })]) expect(() => normalizeDiagramStarts(bad, TEMPLATE)).toThrow(expect.objectContaining({ code: "BAD_DIAGRAM_STARTS" }));
    expect(() => normalizeDiagramStarts({ [TEXT_Q.questionId]: "library.erd" }, TEMPLATE)).toThrow(expect.objectContaining({ code: "NOT_IMAGE_QUESTION", httpStatus: 400 }));
    expect(() => normalizeDiagramStarts({ S99Q99: "library.erd" }, TEMPLATE)).toThrow(expect.objectContaining({ code: "NOT_IMAGE_QUESTION" }));
    expect(() => normalizeDiagramStarts(JSON.parse('{"__proto__": "library.erd"}'), TEMPLATE)).toThrow(expect.objectContaining({ code: "NOT_IMAGE_QUESTION" }));
    for (const id of ["library.mindmap", "museum.erd", "LIBRARY.ERD", "library.erd ", "", 7, null, { id: "library.erd" }]) {
      expect(() => normalizeDiagramStarts({ [a]: id }, TEMPLATE), String(id)).toThrow(expect.objectContaining({ code: "UNKNOWN_DIAGRAM_TEMPLATE" }));
    }
    // more keys than the form has image questions: refused before any is read
    const many = Object.fromEntries(Array.from({ length: IMAGES.length + 1 }, (_, i) => ["S01Q" + String(i).padStart(2, "0"), "library.erd"]));
    expect(() => normalizeDiagramStarts(many, TEMPLATE)).toThrow(expect.objectContaining({ code: "BAD_DIAGRAM_STARTS" }));
  });
  it("what storage holds is passed on only when still right: an image question of the form, a known template", () => {
    const stored = { diagramStarts: { [ERD_Q.questionId]: "library.erd", [TEXT_Q.questionId]: "store.erd", [OTHER_Q.questionId]: "library.unknown", S99Q99: "hotel.erd" } };
    expect(diagramStartsOf(stored, TEMPLATE)).toEqual({ [ERD_Q.questionId]: "library.erd" });
    for (const junk of [undefined, null, "x", ["library.erd"]]) expect(diagramStartsOf({ diagramStarts: junk }, TEMPLATE)).toEqual({});
  });
});

describe("DG19 — the teacher chooses, the class stores it, the student sees it", () => {
  it("before the first open there is nothing to set: 404, nothing written", async () => {
    const t = setup();
    const r = await t.setStarts({ [ERD_Q.questionId]: "library.erd" });
    expect(r.status).toBe(404);
    expect(r.jsonBody.code).toBe("FORM_NOT_OPENED");
    expect(t.classForm()).toBeNull();
    expect(t.audits).toEqual([]);
  });
  it("set, shown to the teacher and to the class's student, audited once; the same choice again changes nothing", async () => {
    const t = setup();
    expect((await t.open()).status).toBe(200);
    const before = clone(t.classForm());
    const auditsBefore = t.audits.length;
    const r = await t.setStarts({ [ERD_Q.questionId]: "library.erd", [OTHER_Q.questionId]: "store.dsd" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.changed).toBe(true);
    const want = { [ERD_Q.questionId]: "library.erd", [OTHER_Q.questionId]: "store.dsd" };
    expect(r.jsonBody.examForm.diagramStarts).toEqual(want);
    const stored = t.classForm();
    expect(stored.diagramStarts).toEqual(want);
    expect(stored.diagramStartsBy).toBe("teacher-1");
    // the questions frozen in the class, their keys and every other field: unchanged
    expect(stored.template).toEqual(before.template);
    expect({ ...stored, diagramStarts: undefined, diagramStartsAt: undefined, diagramStartsBy: undefined, updatedAt: undefined })
      .toEqual({ ...before, diagramStarts: undefined, diagramStartsAt: undefined, diagramStartsBy: undefined, updatedAt: undefined });
    expect(t.audits.slice(auditsBefore).map(a => a.action)).toEqual(["project.exam_form.diagram_starts"]);
    expect(t.audits.at(-1).details.starts).toEqual(want);
    expect((await t.teacherGet({ resource: "exam-form" })).jsonBody.examForm.diagramStarts).toEqual(want);
    const view = (await t.get("s1")).jsonBody;
    expect(view.diagramStarts).toEqual(want);
    // the same choice again: no write of consequence, no second audit
    const again = await t.setStarts({ [OTHER_Q.questionId]: "store.dsd", [ERD_Q.questionId]: "library.erd" });
    expect(again.jsonBody.changed).toBe(false);
    expect(t.audits.slice(auditsBefore)).toHaveLength(1);
  });
  it("only that class: another class's student is told nothing", async () => {
    const t = setup();
    await t.open(); await t.open(undefined, "c2");
    await t.setStarts({ [ERD_Q.questionId]: "library.erd" });
    expect((await t.get("s3")).jsonBody.diagramStarts).toBeUndefined();
  });
  it("{} clears every start (the field leaves the stored form and both views)", async () => {
    const t = setup();
    await t.open();
    await t.setStarts({ [ERD_Q.questionId]: "library.erd" });
    const r = await t.setStarts({});
    expect(r.jsonBody.changed).toBe(true);
    expect(t.classForm().diagramStarts).toBeUndefined();
    expect(r.jsonBody.examForm.diagramStarts).toBeUndefined();
    expect((await t.get("s1")).jsonBody.diagramStarts).toBeUndefined();
  });
  it("refused and nothing written: a question that is not an image one, a hidden one, an unknown template, a bad body", async () => {
    const t = setup();
    // hide one image question at the first open: it is not in the class's form
    await t.open({ imageAnswers: true, hiddenQuestionIds: [OTHER_Q.questionId] });
    const before = clone(t.classForm());
    for (const [starts, code] of [
      [{ [TEXT_Q.questionId]: "library.erd" }, "NOT_IMAGE_QUESTION"],
      [{ [OTHER_Q.questionId]: "library.erd" }, "NOT_IMAGE_QUESTION"],
      [{ [ERD_Q.questionId]: "library.mindmap" }, "UNKNOWN_DIAGRAM_TEMPLATE"],
      [["library.erd"], "BAD_DIAGRAM_STARTS"],
      [undefined, "BAD_DIAGRAM_STARTS"],
      ["library.erd", "BAD_DIAGRAM_STARTS"],
    ]) {
      const r = await t.setStarts(starts);
      expect(r.status, JSON.stringify(starts)).toBe(400);
      expect(r.jsonBody.code).toBe(code);
    }
    expect(t.classForm()).toEqual(before);
  });
  it("a closed form keeps its choice and may still change it; an archived class may not", async () => {
    const t = setup();
    await t.open();
    await t.teacher({ action: "examForm.close" });
    expect((await t.setStarts({ [ERD_Q.questionId]: "school.erd" })).status).toBe(200);
    expect(t.classForm().state).toBe("closed");
    expect((await t.get("s1")).jsonBody.diagramStarts).toEqual({ [ERD_Q.questionId]: "school.erd" });
    const archived = await t.setStarts({ [ERD_Q.questionId]: "school.erd" }, "old");
    expect(archived.status).toBe(403);
    expect(t.classForm("old")).toBeNull();
  });
  it("a student cannot set it (the student route has no such action), and a start never counts as an answer", async () => {
    const t = setup();
    await t.open();
    const progressBefore = (await t.get("s1")).jsonBody.progress;
    const r = await t.studentPost({ action: "diagramStarts", starts: { [ERD_Q.questionId]: "hotel.erd" } });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(t.classForm().diagramStarts).toBeUndefined();
    await t.setStarts({ [ERD_Q.questionId]: "library.erd" });
    const view = (await t.get("s1")).jsonBody;
    expect(view.progress).toEqual(progressBefore);
    expect(view.answers).toEqual({});
  });
  it("a hand-edited stored choice is filtered: only right entries reach the teacher and the student", async () => {
    const t = setup();
    await t.open();
    const doc = t.classForm();
    doc.diagramStarts = { [ERD_Q.questionId]: "library.erd", [TEXT_Q.questionId]: "store.erd", [OTHER_Q.questionId]: "nope.erd" };
    t.ctx.setJson(NS.examFormClassName("c1"), doc);
    expect((await t.get("s1")).jsonBody.diagramStarts).toEqual({ [ERD_Q.questionId]: "library.erd" });
    expect((await t.teacherGet({ resource: "exam-form" })).jsonBody.examForm.diagramStarts).toEqual({ [ERD_Q.questionId]: "library.erd" });
  });
});

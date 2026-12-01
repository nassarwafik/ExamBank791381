import { describe, it, expect } from "vitest";
import { handler as classrooms } from "../src/functions/manage-classrooms.js";
import { handler as studentMaterials } from "../src/functions/student-learning-materials.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import {
  getClassLearningMaterials, setClassLearningTraceColumns, getClassLearningTraceColumns, setClassLearningCourseModules, removeClassLearningCourse,
  buildStudentLearningMaterials, setClassLearningCourseTools, getClassLearningCourseTools
} from "../src/lib/class-learning-materials.js";
import { csharpExampleModule } from "../src/lib/learning-content.js";
import { findLearningCourse } from "../src/lib/learning-materials-registry.js";
import { ROUTE_CAPABILITIES } from "../src/lib/access/route-capabilities.js";
import { readBookTraceColumns } from "../src/lib/shared-finalization/studentTools/traceTableSpec.js";

// Visual lab V27b (docs/enterprise-csharp-book-trace-columns.md §2, §3) — the trace-table columns a class's teacher keeps with a book's C#
// example, per class, on the precedent of the book's tools (T11, book-student-tools-t11.test.js):
//   • storage: the class's learningMaterials entry carries `traceColumns` ({ "<pageId>/<blockId>": specs }) only when kept, read by the
//     SAME strict reader as the page; a stored value no longer valid reads as absent; publishing keeps it, removing the course drops it;
//   • the action setLearningTraceColumns: capability learning.module.release; the example must be a C# code block of the course's content;
//     the specs strictly read; null drops; archived class refused; the course must be attached; at most 60 examples; audited with ids and
//     counts only (never an expression's text);
//   • a student receives only the columns of examples in a PUBLISHED module (an unpublished module's ids never reach a student).

const BOOK = "899271d", M1 = "899271d-m01", M2 = "899271d-m02";
const EX1 = "899271d-m01-l01-p01/m01-l01-p01-b15";   // a C# code block of module m01
const EX2 = "899271d-m02-l01-p02/m02-l01-p02-b02";   // a C# code block of module m02
const TEXT = "899271d-m01-l01-p01/m01-l01-p01-b04";  // a code block of another language
const CLASS = "platform/classes/c1.json";
const SPEC = { v: 1, method: "Main", columns: [{ method: "Main", text: "i", on: true, title: "العدّاد" }, { method: "Main", text: "n % 10", on: true, expr: true }], hide: ["line"], rows: "loop" };
const SPEC_FACT = { v: 1, method: "Fact", columns: [{ method: "Fact", text: "n", on: true }], hide: [], rows: "descent" };
const AUTH = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
const post = (ctx, body, events = []) => classrooms({ method: "POST", url: "https://x/api/classrooms", json: async () => body }, { ...AUTH, container: ctx.container, recordAuditEvent: async (_c, ev) => events.push(ev) });
const room = (materials, extra = {}) => ({ classId: "c1", name: "11-1", grade: "11", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], createdAt: "2026-01-01", ...(materials ? { learningMaterials: materials } : {}), ...extra });
const fresh = (materials, extra = {}) => createMemoryContainer({ [CLASS]: room(materials, extra) });
const stored = ctx => ctx.getJson(CLASS) ?? {};

describe("V27b — an example of the book is found in its own content", () => {
  it("a C# code block → its module; another language, another course, an invented id → nothing", () => {
    const ids = findLearningCourse(BOOK).modules.map(m => m.moduleId);
    expect(csharpExampleModule(BOOK, ids, EX1)).toBe(M1);
    expect(csharpExampleModule(BOOK, ids, EX2)).toBe(M2);
    expect(csharpExampleModule(BOOK, ids, TEXT)).toBeNull();
    expect(csharpExampleModule(BOOK, ids, "899271d-m01-l01-p01/nope")).toBeNull();
    expect(csharpExampleModule("791381", findLearningCourse("791381").modules.map(m => m.moduleId), EX1)).toBeNull();
  });
});

describe("V27b — kept in a class's learning materials (pure)", () => {
  const cls = () => ({ classId: "c1", learningMaterials: [{ courseId: BOOK, visibleModuleIds: [M1] }] });
  it("kept only when chosen; one example dropped leaves the others; the last dropped leaves the earlier shape", () => {
    expect(getClassLearningMaterials(cls())).toEqual([{ courseId: BOOK, visibleModuleIds: [M1] }]);
    const one = setClassLearningTraceColumns(cls(), BOOK, EX1, [SPEC]);
    const two = setClassLearningTraceColumns(one, BOOK, EX2, [SPEC_FACT, SPEC]);
    expect(getClassLearningTraceColumns(two, BOOK)).toEqual({ [EX1]: [SPEC], [EX2]: [SPEC_FACT, SPEC] });
    expect(getClassLearningTraceColumns(setClassLearningTraceColumns(two, BOOK, EX1, null), BOOK)).toEqual({ [EX2]: [SPEC_FACT, SPEC] });
    const none = setClassLearningTraceColumns(setClassLearningTraceColumns(two, BOOK, EX1, null), BOOK, EX2, null);
    expect(getClassLearningMaterials(none)).toEqual([{ courseId: BOOK, visibleModuleIds: [M1] }]);
    expect(() => setClassLearningTraceColumns({ learningMaterials: [] }, BOOK, EX1, [SPEC])).toThrow(/not attached/);
    expect(() => setClassLearningTraceColumns(cls(), BOOK, "no-slash", [SPEC])).toThrow(/invalid example/);
    expect(() => setClassLearningTraceColumns(cls(), BOOK, EX1, [{ ...SPEC, v: 2 }])).toThrow(/invalid trace columns/);
  });

  it("at most 60 examples per book per class", () => {
    let c = cls();
    for (let i = 0; i < 60; i++) c = setClassLearningTraceColumns(c, BOOK, "p" + i + "/b" + i, [SPEC]);
    expect(Object.keys(getClassLearningTraceColumns(c, BOOK))).toHaveLength(60);
    expect(() => setClassLearningTraceColumns(c, BOOK, "p60/b60", [SPEC])).toThrow(/too many/);
    expect(Object.keys(getClassLearningTraceColumns(setClassLearningTraceColumns(c, BOOK, "p0/b0", [SPEC_FACT]), BOOK))).toHaveLength(60);   // replacing one is fine
  });

  it("a stored value no longer valid reads as absent, never as a part; the book's tools are independent", () => {
    for (const bad of ["x", null, {}, { [EX1]: [] }, { [EX1]: [{ ...SPEC, rows: "sometimes" }] }, { "no-slash": [SPEC] }, { [EX1]: [SPEC, SPEC] }])
      expect(getClassLearningMaterials({ learningMaterials: [{ courseId: BOOK, visibleModuleIds: [M1], traceColumns: bad }] })).toEqual([{ courseId: BOOK, visibleModuleIds: [M1] }]);
    const tools = { version: 1, tools: [{ id: "csharpEditor", allowRun: true, allowVisual: true }] };
    const both = setClassLearningCourseTools(setClassLearningTraceColumns(cls(), BOOK, EX1, [SPEC]), BOOK, tools);
    expect(getClassLearningCourseTools(both, BOOK)).toEqual(tools);
    expect(getClassLearningTraceColumns(both, BOOK)).toEqual({ [EX1]: [SPEC] });
    expect(readBookTraceColumns({ [EX1]: [SPEC] })).toEqual({ [EX1]: [SPEC] });
  });

  it("publishing and hiding keep the columns; removing the course drops them", () => {
    const kept = setClassLearningTraceColumns(cls(), BOOK, EX1, [SPEC]);
    expect(getClassLearningTraceColumns(setClassLearningCourseModules(kept, BOOK, [M1, M2]), BOOK)).toEqual({ [EX1]: [SPEC] });
    expect(getClassLearningTraceColumns(setClassLearningCourseModules(kept, BOOK, []), BOOK)).toEqual({ [EX1]: [SPEC] });
    expect(getClassLearningMaterials(removeClassLearningCourse(kept, BOOK).classroom)).toEqual([]);
  });

  it("a student receives only the examples of PUBLISHED modules", () => {
    const c = setClassLearningTraceColumns(setClassLearningTraceColumns(cls(), BOOK, EX1, [SPEC]), BOOK, EX2, [SPEC_FACT]);
    expect(buildStudentLearningMaterials(c).find(x => x.courseId === BOOK).traceColumns).toEqual({ [EX1]: [SPEC] });   // m02 unpublished
    const all = setClassLearningCourseModules(c, BOOK, [M1, M2]);
    expect(buildStudentLearningMaterials(all).find(x => x.courseId === BOOK).traceColumns).toEqual({ [EX1]: [SPEC], [EX2]: [SPEC_FACT] });
    const onlyM2 = setClassLearningTraceColumns(setClassLearningCourseModules(c, BOOK, [M1]), BOOK, EX1, null);
    expect("traceColumns" in buildStudentLearningMaterials(onlyM2).find(x => x.courseId === BOOK)).toBe(false);   // nothing published to show
  });
});

describe("V27b — the action setLearningTraceColumns", () => {
  it("declares the book tools' capability", () => {
    expect(ROUTE_CAPABILITIES["manage-classrooms.js"].setlearningtracecolumns).toBe("learning.module.release");
  });

  it("keeps the columns of one example; audited with ids and counts only; null drops them", async () => {
    const ctx = fresh([{ courseId: BOOK, visibleModuleIds: [M1] }]);
    const events = [];
    const r = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: [SPEC] }, events);
    expect(r.status).toBe(200);
    expect(r.jsonBody.learningMaterials.find(e => e.courseId === BOOK).traceColumns).toEqual({ [EX1]: [SPEC] });
    const ev = events.find(e => e.action === "class.learningMaterials.setTraceColumns");
    expect(ev).toMatchObject({ targetType: "class", targetId: "c1", details: { courseId: BOOK, example: EX1, before: 0, after: 1 } });
    expect(JSON.stringify(ev)).not.toContain("n % 10");   // never an expression's text
    const again = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: [SPEC] });
    expect(again.jsonBody.learningMaterials).toEqual(r.jsonBody.learningMaterials);   // the same save: the same document
    const drop = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: null }, events);
    expect(drop.status).toBe(200);
    expect("traceColumns" in drop.jsonBody.learningMaterials.find(e => e.courseId === BOOK)).toBe(false);
    expect(events.at(-1).details).toMatchObject({ before: 1, after: 0 });
  });

  it("refuses, writing nothing: no or a bad example, malformed specs, not a C# block of this book, an unattached course, an archived class", async () => {
    const cases = [
      [{ example: undefined, specs: [SPEC] }, 400, "EXAMPLE_INVALID"],
      [{ example: "a/b/c", specs: [SPEC] }, 400, "EXAMPLE_INVALID"],
      [{ example: EX1 }, 400, undefined],
      [{ example: EX1, specs: [] }, 400, "TRACE_COLUMNS_INVALID"],
      [{ example: EX1, specs: [{ ...SPEC, columns: [{ method: "Main", text: "<b>", on: true, title: "<script>" }] }] }, 400, "TRACE_COLUMNS_INVALID"],
      [{ example: EX1, specs: Array.from({ length: 13 }, (_, i) => ({ ...SPEC, method: "M" + i })) }, 400, "TRACE_COLUMNS_INVALID"],
      [{ example: TEXT, specs: [SPEC] }, 400, "EXAMPLE_NOT_FOUND"],
      [{ example: "899271d-m01-l01-p01/invented", specs: [SPEC] }, 400, "EXAMPLE_NOT_FOUND"],
    ];
    for (const [extra, status, code] of cases) {
      const ctx = fresh([{ courseId: BOOK, visibleModuleIds: [M1] }]);
      const before = JSON.stringify(stored(ctx));
      const r = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, ...extra });
      expect([r.status, r.jsonBody.code]).toEqual([status, code]);
      expect(JSON.stringify(stored(ctx))).toBe(before);
    }
    const unattached = fresh([]);
    expect((await post(unattached, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: [SPEC] })).status).toBe(400);
    const archived = fresh([{ courseId: BOOK, visibleModuleIds: [M1] }], { status: "archived", active: false });
    expect((await post(archived, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: [SPEC] })).status).toBe(403);
    const missing = createMemoryContainer({});
    expect((await post(missing, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: [SPEC] })).status).toBe(404);
  });

  it("the student endpoint delivers them with the course — only for published modules", async () => {
    const ctx = fresh([{ courseId: BOOK, visibleModuleIds: [M1] }]);
    await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX1, specs: [SPEC] });
    await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: BOOK, example: EX2, specs: [SPEC_FACT] });
    const doc = stored(ctx);
    expect(Object.keys(doc.learningMaterials[0].traceColumns).sort()).toEqual([EX1, EX2]);
    expect(buildStudentLearningMaterials(doc).find(x => x.courseId === BOOK).traceColumns).toEqual({ [EX1]: [SPEC] });
    expect(typeof studentMaterials).toBe("function");
  });
});

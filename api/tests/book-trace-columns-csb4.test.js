import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { handler as classrooms } from "../src/functions/manage-classrooms.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { buildStudentLearningMaterials, getClassLearningTraceColumns } from "../src/lib/class-learning-materials.js";
import { csharpExampleModule, opensInEditor } from "../src/lib/learning-content.js";
import { findLearningCourse } from "../src/lib/learning-materials-registry.js";
import { ROUTE_CAPABILITIES } from "../src/lib/access/route-capabilities.js";

// CS-B4 (docs/enterprise-csharp-simulator-to-editor-csb.md §11; owner request 2026-12-11) — a class's teacher keeps trace-table columns
// with the program of a SIMULATOR too (V27b kept them with a C# code block only):
//   • the place "<pageId>/<blockId>" is accepted when the block is one «افتح في محرر C#» opens a program from: a C# code block as before,
//     and now «تتبّع البرنامج خطوة خطوة» (csharp-trace), «تتبّع البرنامج على مبنى المعطيات» (ds-trace), a «الحل» window with a trace
//     (ds-solution) and a «مختبر المبنى» (ds-lab) — each decided by the strict reader its activity reads its config with;
//   • every other block stays refused, writing nothing: a drawing, a scene, a reveal, a solution window without a trace, a simulator
//     whose config its reader refuses or that carries no program, another version;
//   • nothing else of the action changes: the same capability, the same checks, the same limits, the same audit; a student receives the
//     kept columns of a simulator only when its module is published.

const DS = "899271d", CS = "899371";
const M1 = "899271d-m01", M2 = "899271d-m02", M4 = "899271d-m04";
const TRACE = "899271d-m01-l01-p01/m01-l01-p01-b17";       // simulation / ds-trace, module m01
const TRACE_M2 = "899271d-m02-l01-p02/m02-l01-p02-b06";    // simulation / ds-trace, module m02
const SOLUTION = "899271d-m01-l06-p02/m01-l06-p02-b05";    // guided / ds-solution with a trace, module m01
const LAB = "899271d-m04-l01-p01/m04-l01-p01-b06";         // simulation / ds-lab, module m04
const CODE = "899271d-m01-l01-p01/m01-l01-p01-b15";        // a C# code block (V27)
const FIGURE = "899271d-m01-l01-p01/m01-l01-p01-b10";      // interactive-diagram / ds-figure
const REVEAL = "899271d-m01-l01-p04/m01-l01-p04-b21";      // guided / reveal
const UNTRACED = "899271d-m02-l07-p04/m02-l07-p04-b06";    // guided / ds-solution without a trace
const CS_TRACE = "899371-m01-l01-p04/m01-l01-p04-trace";   // simulation / csharp-trace
const CS_SCENE = "899371-m01-l01-p02/m01-l01-p02-scene-write-writeline";   // animation / csharp-scene
const CLASS = "platform/classes/c1.json";
const SPEC = { v: 1, method: "Main", columns: [{ method: "Main", text: "i", on: true, title: "العدّاد" }, { method: "Main", text: "n % 10", on: true, expr: true }], hide: ["line"], rows: "loop" };
const AUTH = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
const post = (ctx, body, events = []) => classrooms({ method: "POST", url: "https://x/api/classrooms", json: async () => body }, { ...AUTH, container: ctx.container, recordAuditEvent: async (_c, ev) => events.push(ev) });
const room = (materials, extra = {}) => ({ classId: "c1", name: "11-1", grade: "11", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], createdAt: "2026-01-01", ...(materials ? { learningMaterials: materials } : {}), ...extra });
const fresh = (materials, extra = {}) => createMemoryContainer({ [CLASS]: room(materials, extra) });
const stored = ctx => ctx.getJson(CLASS) ?? {};
const modulesOf = book => findLearningCourse(book).modules.map(m => m.moduleId);

/** Every block (with an id) of every page of a served book: [key, block, moduleId]. */
function blocksOf(book) {
  const out = [];
  for (const m of modulesOf(book)) {
    const file = path.join(__dirname, "../src/data/learning-content", book, m + ".json");
    if (!fs.existsSync(file)) continue;
    const body = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const lesson of body.lessons) for (const page of lesson.pages ?? []) {
      const walk = node => {
        if (Array.isArray(node)) { node.forEach(walk); return; }
        if (!node || typeof node !== "object") return;
        if (typeof node.id === "string" && typeof node.type === "string") out.push([page.id + "/" + node.id, node, m]);
        for (const v of Object.values(node)) if (v && typeof v === "object") walk(v);
      };
      walk(page.blocks);
    }
  }
  return out;
}
const kindOf = b => b.type + "/" + (b.simulationType ?? b.guidedType ?? b.interactionType ?? b.animationType ?? b.language ?? "");

const INV = require("../../scripts/ds-course/inventory.json");
describe("CS-B4 — a simulator that hands a program to the editor is a place of its book", () => {
  it("a trace, a solution window's trace, a lab, a 899371 trace → their module; a drawing, a scene, a reveal, a solution without a trace → nothing", () => {
    expect(csharpExampleModule(DS, modulesOf(DS), TRACE)).toBe(M1);
    expect(csharpExampleModule(DS, modulesOf(DS), TRACE_M2)).toBe(M2);
    expect(csharpExampleModule(DS, modulesOf(DS), SOLUTION)).toBe(M1);
    expect(csharpExampleModule(DS, modulesOf(DS), LAB)).toBe(M4);
    expect(csharpExampleModule(CS, modulesOf(CS), CS_TRACE)).toBe("899371-m01");
    expect(csharpExampleModule(DS, modulesOf(DS), CODE)).toBe(M1);                      // as before
    for (const key of [FIGURE, REVEAL, UNTRACED]) expect(csharpExampleModule(DS, modulesOf(DS), key), key).toBeNull();
    expect(csharpExampleModule(CS, modulesOf(CS), CS_SCENE)).toBeNull();
    expect(csharpExampleModule(CS, modulesOf(CS), TRACE)).toBeNull();                   // another book's simulator
    expect(csharpExampleModule(DS, modulesOf(DS), CS_TRACE)).toBeNull();
    expect(csharpExampleModule(DS, modulesOf(DS), "899271d-m01-l01-p01/invented")).toBeNull();
  });

  it("the whole of the two books: exactly the blocks whose button exists — and no other kind", () => {
    const accepted = book => {
      const count = {};
      for (const [key, block, m] of blocksOf(book)) {
        const found = csharpExampleModule(book, modulesOf(book), key);
        if (found !== null) { expect(found, key).toBe(m); count[kindOf(block)] = (count[kindOf(block)] ?? 0) + 1; }
      }
      return count;
    };
    expect(accepted(DS)).toEqual({ "code/csharp": INV.csharp, "simulation/ds-trace": INV.traces, "guided/ds-solution": INV.tracedSolutions, "simulation/ds-lab": INV.labs });
    expect(accepted(CS)).toEqual({ "code/csharp": 424, "simulation/csharp-trace": 22 });
    // what stays out, by kind: every drawing, scene and reveal; the solution windows without a trace
    const refused = book => { const count = {}; for (const [key, block] of blocksOf(book)) if (csharpExampleModule(book, modulesOf(book), key) === null && /^(simulation|guided|animation|interactive-diagram)\//.test(kindOf(block))) count[kindOf(block)] = (count[kindOf(block)] ?? 0) + 1; return count; };
    const dsOut = refused(DS), csOut = refused(CS);
    expect(dsOut["interactive-diagram/ds-figure"]).toBe(INV.figures);
    expect(dsOut["guided/ds-solution"]).toBeGreaterThan(0);
    expect(Object.keys(dsOut).some(k => /ds-trace|ds-lab/.test(k))).toBe(false);
    expect(csOut["animation/csharp-scene"]).toBe(33);
    expect("simulation/csharp-trace" in csOut).toBe(false);
  });

  it("a book without such simulators accepts none (another course's activities are not places)", () => {
    for (const book of ["791381", "791381s", "883589w"]) {
      const course = findLearningCourse(book);
      if (!course) continue;
      for (const [key, block] of blocksOf(book)) if (block.type !== "code") expect(csharpExampleModule(book, modulesOf(book), key), book + " " + key).toBeNull();
    }
  });
});

describe("CS-B4 — the rule, block by block (opensInEditor)", () => {
  const block = key => blocksOf(key.startsWith("899371") ? CS : DS).find(([k]) => k === key)[1];
  const trace = block(TRACE), solution = block(SOLUTION), lab = block(LAB), cs = block(CS_TRACE);
  const without = (config, name) => { const { [name]: _dropped, ...rest } = config; return rest; };

  it("the four simulators as the books hold them, and a C# code block", () => {
    for (const b of [trace, solution, lab, cs, block(CODE)]) expect(opensInEditor(b), b.id).toBe(true);
    for (const key of [FIGURE, REVEAL, UNTRACED, CS_SCENE]) expect(opensInEditor(block(key)), key).toBe(false);
  });

  it("a simulator without its program, with a program that is not a bounded text, or with a config its reader refuses, is not one", () => {
    expect(opensInEditor({ ...trace, config: without(trace.config, "program") })).toBe(false);
    expect(opensInEditor({ ...trace, config: { ...trace.config, program: "   " } })).toBe(false);
    expect(opensInEditor({ ...trace, config: { ...trace.config, program: 7 } })).toBe(false);
    expect(opensInEditor({ ...trace, config: { ...trace.config, program: "x".repeat(16001) } })).toBe(false);
    expect(opensInEditor({ ...trace, config: { ...trace.config, steps: [] } })).toBe(false);          // the trace itself unreadable
    expect(opensInEditor({ ...lab, config: without(lab.config, "program") })).toBe(false);
    expect(opensInEditor({ ...lab, config: { ...lab.config, structure: "heap" } })).toBe(false);
    expect(opensInEditor({ ...solution, config: without(solution.config, "trace") })).toBe(false);
    expect(opensInEditor({ ...solution, config: { ...solution.config, trace: without(solution.config.trace, "program") } })).toBe(false);
    expect(opensInEditor({ ...solution, config: { ...solution.config, extra: 1 } })).toBe(false);     // the window's reader refuses an unknown key
    expect(opensInEditor({ ...cs, config: { ...cs.config, steps: [] } })).toBe(false);
    expect(opensInEditor({ ...cs, config: null })).toBe(false);
    expect(opensInEditor({ ...trace, config: null })).toBe(false);
  });

  it("a config its reader cannot even read (it throws) is not one — never an error for the caller", () => {
    const throwing = base => new Proxy(base, { get(target, name) { if (name === "steps" || name === "structure" || name === "trace") throw new Error("unreadable"); return target[name]; } });
    for (const b of [trace, solution, lab, cs]) {
      const block = { ...b, config: throwing(b.config) };
      expect(() => opensInEditor(block), b.id).not.toThrow();
      expect(opensInEditor(block), b.id).toBe(false);
    }
  });

  it("only these identities, in the version the page's registry draws; a code block only in C#", () => {
    for (const b of [trace, solution, lab, cs]) {
      expect(opensInEditor({ ...b, version: 2 }), b.id).toBe(false);
      expect(opensInEditor({ ...b, version: undefined }), b.id).toBe(false);
    }
    expect(opensInEditor({ ...trace, simulationType: "ds-figure" })).toBe(false);
    expect(opensInEditor({ ...trace, type: "animation" })).toBe(false);
    expect(opensInEditor({ ...cs, type: "animation" })).toBe(false);
    expect(opensInEditor({ ...lab, type: "guided", guidedType: "ds-lab" })).toBe(false);
    expect(opensInEditor({ ...solution, type: "simulation", simulationType: "ds-solution" })).toBe(false);
    expect(opensInEditor({ ...trace, type: "code" })).toBe(false);                                     // no language
    expect(opensInEditor({ type: "code", language: "csharp", id: "x" })).toBe(true);
    expect(opensInEditor({ type: "code", language: "text", id: "x" })).toBe(false);
    expect(opensInEditor({ type: "paragraph", id: "x", config: trace.config, version: 1 })).toBe(false);
  });
});

describe("CS-B4 — POST /api/classrooms setLearningTraceColumns with a simulator's place", () => {
  it("the same capability as before", () => {
    expect(ROUTE_CAPABILITIES["manage-classrooms.js"].setlearningtracecolumns).toBe("learning.module.release");
  });

  it("keeps the columns of a trace, a solution window, a lab — audited with ids and counts only; null drops them", async () => {
    for (const [example, visible] of [[TRACE, M1], [SOLUTION, M1], [LAB, M4]]) {
      const ctx = fresh([{ courseId: DS, visibleModuleIds: [visible] }]);
      const events = [];
      const r = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example, specs: [SPEC] }, events);
      expect([r.status, example]).toEqual([200, example]);
      expect(r.jsonBody.learningMaterials.find(e => e.courseId === DS).traceColumns).toEqual({ [example]: [SPEC] });
      expect(getClassLearningTraceColumns(stored(ctx), DS)).toEqual({ [example]: [SPEC] });
      const ev = events.find(e => e.action === "class.learningMaterials.setTraceColumns");
      expect(ev).toMatchObject({ targetType: "class", targetId: "c1", details: { courseId: DS, example, before: 0, after: 1 } });
      expect(JSON.stringify(ev)).not.toContain("n % 10");
      const drop = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example, specs: null }, events);
      expect(drop.status).toBe(200);
      expect("traceColumns" in drop.jsonBody.learningMaterials.find(e => e.courseId === DS)).toBe(false);
    }
  });

  it("refuses, writing nothing: a drawing, a reveal, a solution window without a trace, another book's simulator, an invented block", async () => {
    for (const example of [FIGURE, REVEAL, UNTRACED, CS_TRACE, CS_SCENE, "899271d-m01-l01-p01/invented"]) {
      const ctx = fresh([{ courseId: DS, visibleModuleIds: [M1, M2] }]);
      const before = JSON.stringify(stored(ctx));
      const events = [];
      const r = await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example, specs: [SPEC] }, events);
      expect([r.status, r.jsonBody.code, example]).toEqual([400, "EXAMPLE_NOT_FOUND", example]);
      expect(JSON.stringify(stored(ctx))).toBe(before);
      expect(events).toEqual([]);
    }
  });

  it("the other refusals hold for a simulator's place: malformed columns, an unattached course, an archived class, a class that is not there", async () => {
    const bad = fresh([{ courseId: DS, visibleModuleIds: [M1] }]);
    const before = JSON.stringify(stored(bad));
    const r = await post(bad, { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example: TRACE, specs: [{ ...SPEC, v: 2 }] });
    expect([r.status, r.jsonBody.code]).toEqual([400, "TRACE_COLUMNS_INVALID"]);
    expect(JSON.stringify(stored(bad))).toBe(before);
    expect((await post(fresh([]), { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example: TRACE, specs: [SPEC] })).status).toBe(400);
    const archived = fresh([{ courseId: DS, visibleModuleIds: [M1] }], { status: "archived", active: false });
    expect((await post(archived, { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example: TRACE, specs: [SPEC] })).status).toBe(403);
    expect((await post(createMemoryContainer({}), { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example: TRACE, specs: [SPEC] })).status).toBe(404);
  });

  it("a student receives a simulator's kept columns only when its module is published", async () => {
    const ctx = fresh([{ courseId: DS, visibleModuleIds: [M1] }]);
    for (const example of [TRACE, SOLUTION, TRACE_M2, LAB, CODE]) expect((await post(ctx, { action: "setLearningTraceColumns", classId: "c1", courseId: DS, example, specs: [SPEC] })).status).toBe(200);
    const doc = stored(ctx);
    expect(Object.keys(doc.learningMaterials[0].traceColumns).sort()).toEqual([CODE, LAB, SOLUTION, TRACE, TRACE_M2].sort());
    expect(buildStudentLearningMaterials(doc).find(x => x.courseId === DS).traceColumns).toEqual({ [TRACE]: [SPEC], [SOLUTION]: [SPEC], [CODE]: [SPEC] });
    const published = { ...doc, learningMaterials: [{ ...doc.learningMaterials[0], visibleModuleIds: [M1, M2, M4] }] };
    expect(Object.keys(buildStudentLearningMaterials(published).find(x => x.courseId === DS).traceColumns).sort()).toEqual([CODE, LAB, SOLUTION, TRACE, TRACE_M2].sort());
  });
});

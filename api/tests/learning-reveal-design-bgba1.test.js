import { describe, it, expect } from "vitest";
import { handler } from "../src/functions/learning-study.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { loadCheckIndex, findCheckActivity, checkResponse, revealOf } from "../src/lib/learning-check.js";
import { studyDocName } from "../src/lib/learning-study.js";

// BGB-A1 (docs/enterprise-bagrut-exam-book-899271b.md) — a «صمّم الآلة» exercise in REVEAL mode (owner decision 2026-12-14: «يبني الطالب
// الآلة ثم يرى الآلة الصحيحة والشرح»), over the REAL generated indexes of «899271 حلول امتحانات بجروت» (summer 2024) and the in-memory
// container:
//   • the judge is unchanged: a machine of the same language is right, a wrong one gets its shortest separating word / broken rule;
//   • every JUDGED machine, right or wrong, also gets the reference machine (whole, drawable) and the worked solution;
//   • an unreadable machine, a response of another kind, or no machine at all gets neither;
//   • a design exercise WITHOUT the flag (every exercise of the course 899271) reveals nothing — exactly as before;
//   • the student path through the route: a wrong machine reveals and is recorded as revealed; a later right machine earns nothing.

const C = "899271b";
const CHECKS = loadCheckIndex(C);
const P_FA = "899271b-m01-l02-p04";    // السؤال 9 ب (2): the partial DFA (#a + #c even, no ab / bc)
const P_PDA = "899271b-m01-l03-p06";   // السؤال 10 ب: the push-down automaton (ab)ᵏ cᵐ bᵐ⁺³ᵏ
const design = page => { const [[id, a]] = Object.entries(CHECKS.pages[page].activities).filter(([, x]) => x.key.kind.endsWith("-design")); return { id, ...a }; };

const FA = design(P_FA), PDA = design(P_PDA);
const all = { states: ["q0"], start: "q0", accept: ["q0"], transitions: [["q0", "a", "q0"], ["q0", "b", "q0"], ["q0", "c", "q0"]] };
const faResponse = machine => ({ kind: "automaton-design", machine });
const pdaResponse = machine => ({ kind: "machine-design", machine });

describe("BGB-A1 — «صمّم الآلة» in reveal mode (pure, real index)", () => {
  it("the index holds the reveal flag beside the unchanged key; the solution stays in the index", () => {
    expect(FA).toMatchObject({ reveal: true, key: { kind: "automaton-design", rules: { machine: "DFA", alphabet: ["a", "b", "c"] } } });
    expect(PDA).toMatchObject({ reveal: true, key: { kind: "machine-design", rules: { machine: "PDA", alphabet: ["a", "b", "c"] } } });
    expect(FA.feedback.explanation).toMatch(/زوجيّ/);
  });

  it("a wrong machine: the separating word as before, AND the whole reference machine and the solution", () => {
    const r = checkResponse(findCheckActivity(CHECKS, P_FA, FA.id), faResponse(all));
    expect(r.correct).toBe(false);
    expect(r.counterexample).toEqual({ word: "a", shouldAccept: false });
    expect(r.reveal).toEqual({ kind: "automaton-design", machine: { kind: "DFA", alphabet: ["a", "b", "c"], ...FA.key.reference } });
    expect(r.feedback.explanation).toBe(FA.feedback.explanation);
    expect(r.feedback.hints).toBeUndefined();
  });

  it("the reference itself is right, and is shown beside the verdict too", () => {
    const r = checkResponse(findCheckActivity(CHECKS, P_FA, FA.id), faResponse(FA.key.reference));
    expect(r).toMatchObject({ correct: true, reveal: { kind: "automaton-design" } });
    const p = checkResponse(findCheckActivity(CHECKS, P_PDA, PDA.id), pdaResponse(PDA.key.reference));
    expect(p.correct).toBe(true);
    expect(p.agreesUpTo).toMatchObject({ length: 6 });
    expect(p.reveal).toEqual({ kind: "machine-design", machine: { kind: "PDA", alphabet: ["a", "b", "c"], bottom: "⏊", ...PDA.key.reference } });
  });

  it("a machine that breaks a public rule is judged (and revealed); an unreadable one, another kind or no machine is not", () => {
    const over = { states: ["q0", "q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"], start: "q0", accept: ["q0"], transitions: [] };
    const r = checkResponse(findCheckActivity(CHECKS, P_FA, FA.id), faResponse(over));
    expect(r.issue).toMatchObject({ code: "too-many-states" });
    expect(r.reveal.kind).toBe("automaton-design");
    const activity = findCheckActivity(CHECKS, P_PDA, PDA.id);
    for (const bad of [null, {}, { kind: "machine-design" }, pdaResponse("x"), pdaResponse({ states: "q0" }), faResponse(all), { kind: "multipleChoice", optionId: "o1" }]) {
      const v = checkResponse(activity, bad);
      expect(v.correct, JSON.stringify(bad)).toBe(false);
      expect(v.reveal, JSON.stringify(bad)).toBeUndefined();
      expect(v.feedback.explanation, JSON.stringify(bad)).toBeUndefined();
    }
  });

  it("without the flag nothing changes: the course 899271's own exercises never show their machine", () => {
    const book = loadCheckIndex("899271");
    const designs = [];
    for (const [page, p] of Object.entries(book.pages)) for (const [id, a] of Object.entries(p.activities)) if (a.key.kind.endsWith("-design")) designs.push({ page, id, a });
    expect(designs.length).toBeGreaterThan(10);
    for (const { page, id, a } of designs) {
      expect(a.reveal, id).toBeUndefined();
      const r = checkResponse(findCheckActivity(book, page, id), { kind: a.key.kind, machine: { states: ["q0"], start: "q0", accept: [], transitions: [] } });
      expect(r.reveal, id).toBeUndefined();
      expect(r.feedback.explanation, id).toBeUndefined();
    }
  });

  it("revealOf: a response without a machine, or a key without a readable reference, shows nothing", () => {
    expect(revealOf(FA.key, { kind: "automaton-design" })).toBeNull();
    expect(revealOf(PDA.key, { kind: "machine-design", machine: [] })).toBeNull();
    expect(revealOf(FA.key, faResponse(all))).toEqual({ kind: "automaton-design", machine: { kind: "DFA", alphabet: ["a", "b", "c"], ...FA.key.reference } });
    expect(revealOf({ kind: "automaton-design", rules: { machine: "DFA", alphabet: ["a"] }, reference: "x" }, faResponse(all))).toBeNull();
    expect(revealOf({ kind: "automaton-design", rules: null, reference: FA.key.reference }, faResponse(all))).toBeNull();
  });
});

describe("BGB-A1 — «صمّم الآلة» in reveal mode through the route (student)", () => {
  const USR = id => "platform/users/" + id + ".json", CLS = id => "platform/classes/" + id + ".json";
  const seed = () => createMemoryContainer({
    [USR("u1")]: { userId: "u1", role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "علي", code: "S1" },
    [CLS("cA")]: { classId: "cA", name: "صف", active: true, status: "active", studentIds: [], learningMaterials: [{ courseId: C, visibleModuleIds: ["899271b-m01"] }] },
  });
  const deps = ctx => ({ requireBuilderAuth: () => ({ ok: false, response: { status: 401, jsonBody: { ok: false } } }), requireStudentAuth: () => ({ ok: true, user: { sub: "u1", sv: 1, role: "student" } }), container: ctx.container, getContainer: () => ctx.container });
  const attempt = (d, body) => handler({ method: "POST", url: "https://x", headers: { get: () => null }, params: { courseId: C, action: "attempt" }, json: async () => body }, d);

  it("wrong first: the right machine and the solution are shown and recorded as revealed; a later right machine earns nothing", async () => {
    const ctx = seed();
    const first = await attempt(deps(ctx), { pageId: P_FA, activityId: FA.id, response: faResponse(all) });
    expect(first.status).toBe(200);
    expect(first.jsonBody).toMatchObject({ correct: false, counterexample: { word: "a" }, reveal: { kind: "automaton-design", machine: { kind: "DFA" } } });
    expect(first.jsonBody.feedback.explanation).toBeTruthy();
    expect(Object.keys(ctx.getJson(studyDocName("u1")).pages[P_FA].revealed)).toEqual([FA.id]);
    const again = await attempt(deps(ctx), { pageId: P_FA, activityId: FA.id, response: faResponse(FA.key.reference) });
    expect(again.status).toBe(200);
    expect(again.jsonBody).toMatchObject({ correct: true, revealedBefore: true, gained: 0 });
  });

  it("right first: completed once, with the right machine shown beside it", async () => {
    const ctx = seed();
    const r = await attempt(deps(ctx), { pageId: P_PDA, activityId: PDA.id, response: pdaResponse(PDA.key.reference) });
    expect(r.status).toBe(200);
    expect(r.jsonBody).toMatchObject({ correct: true, persisted: true, reveal: { kind: "machine-design" } });
    expect(Object.keys(ctx.getJson(studyDocName("u1")).pages[P_PDA].completed)).toEqual([PDA.id]);
    expect(r.jsonBody.revealedBefore).toBeFalsy();
  });

  it("an unreadable machine reveals nothing and records nothing", async () => {
    const ctx = seed();
    const r = await attempt(deps(ctx), { pageId: P_PDA, activityId: PDA.id, response: pdaResponse({ states: "q0" }) });
    expect(r.status).toBe(200);
    expect(r.jsonBody.correct).toBe(false);
    expect(r.jsonBody.reveal).toBeUndefined();
    expect(ctx.getJson(studyDocName("u1"))?.pages?.[P_PDA]?.revealed).toBeUndefined();
  });
});

// BGB3 Review Fixes 3–5 (docs/enterprise-bagrut-exam-books.md §12.7–§12.9) made a «جرّب في المختبر» exercise wait for its exam's
// questions (`afterQuestions` / `afterPages`): a student's check returned `waitForQuestions` until they were all answered.
// Owner decisions 2026-12-14 (§12.10): a student's check is judged AT ONCE (no waiting), and the 34 exercises COUNT in Study Strength.
// The server still honours `afterQuestions` if an exercise carries it; none does now. Over the REAL generated indexes of
// «791381 حلول امتحانات بجروت» and the in-memory container.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { handler } from "../src/functions/learning-study.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { studyDocName } from "../src/lib/learning-study.js";
import { DHCP } from "../../scripts/bagrut-course/791381b/lab2026.mjs";
import { STUDENTS_DHCP } from "../../scripts/bagrut-course/791381b/lab2023.mjs";

const C = "791381b";
const readJson = p => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const CHECKS = readJson("../src/data/learning-check/791381b.json");
const STUDY = readJson("../src/data/learning-study/791381b.json");
const P = "791381b-m03-l03-p08";                       // صيف 2026 السؤال 25 ز — four written blanks, then the DHCP exercise
const EX = "m03-l03-p08-b09";
const QUESTIONS = Object.keys(STUDY.pages[P].activities).filter(id => id !== EX);   // the page's four written blanks
const EMPTY = { kind: "network-build", config: { v: 2, devices: [], links: [] }, actions: [] };
const SOLVED = { kind: "network-build", config: DHCP.config.solution.config, actions: DHCP.config.solution.actions };

const USR = id => "platform/users/" + id + ".json", CLS = id => "platform/classes/" + id + ".json";
const seed = (modules = ["791381b-m03"]) => createMemoryContainer({
  [USR("u1")]: { userId: "u1", role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "علي", code: "S1" },
  [CLS("cA")]: { classId: "cA", name: "صف", active: true, status: "active", studentIds: [], learningMaterials: [{ courseId: C, visibleModuleIds: modules }] },
});
const studentDeps = ctx => ({ requireBuilderAuth: () => ({ ok: false, response: { status: 401, jsonBody: { ok: false } } }), requireStudentAuth: () => ({ ok: true, user: { sub: "u1", sv: 1, role: "student" } }), container: ctx.container, getContainer: () => ctx.container });
const teacherDeps = ctx => ({ requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container });
const pageOf = activityId => Object.keys(CHECKS.pages).find(p => CHECKS.pages[p].activities[activityId]);
const attempt = (d, activityId, response) => handler({ method: "POST", url: "https://x", headers: { get: () => null }, params: { courseId: C, action: "attempt" }, json: async () => ({ pageId: pageOf(activityId), activityId, response }) }, d);
// a WRONG answer for any study question (reveal mode: it is then recorded as revealed — settled, never counted)
const wrongFor = activityId => {
  const key = CHECKS.pages[pageOf(activityId)].activities[activityId].key;
  if (key.kind === "multipleChoice") return { kind: "multipleChoice", optionId: ["o1", "o2", "o3", "o4", "o5", "o6"].find(o => !key.correct.includes(o)) };
  if (key.kind === "trueFalse") return { kind: "trueFalse", answer: !key.answer };
  if (key.kind === "shortInput") return { kind: "shortInput", text: "zzz" };
  throw new Error("no wrong answer for " + key.kind);
};
const doc = ctx => ctx.getJson(studyDocName("u1"));

describe("the generated indexes (owner decisions 2026-12-14)", () => {
  it("the 39 exercises (34 in the exams + one in the first practice exam and four in the second, BGB-P1) wait for nothing and are study activities; the served bodies carry no wait", () => {
    const builds = Object.entries(CHECKS.pages).flatMap(([p, page]) => Object.entries(page.activities).map(([id, a]) => ({ p, id, a }))).filter(x => x.a.key.kind === "network-build");
    expect(builds).toHaveLength(39);
    for (const { p, id, a } of builds) {
      expect(a.afterQuestions, id).toBeUndefined();
      expect(a.afterPages, id).toBeUndefined();
      expect(a.study, id).toBe(true);
      expect(STUDY.pages[p]?.activities[id], id + " is in the study index").toBeDefined();
    }
    for (const n of ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"]) {
      const text = readFileSync(new URL(`../src/data/learning-content/791381b/791381b-m${n}.json`, import.meta.url), "utf8");
      expect(text, n).not.toMatch(/afterQuestions|afterPages|studyEligible/);
    }
  });
});

describe("a student checks the exercise", () => {
  it("with no question of the exam answered: judged at once — goals and hints on a wrong network", async () => {
    const ctx = seed();
    const r = await attempt(studentDeps(ctx), EX, EMPTY);
    expect(r.status).toBe(200);
    expect(r.jsonBody.waitForQuestions).toBeUndefined();
    expect(r.jsonBody).toMatchObject({ ok: true, actor: "student", correct: false });
    expect(Object.values(r.jsonBody.parts).some(v => v === false)).toBe(true);
    expect(r.jsonBody.feedback.hints.length).toBeGreaterThan(0);
  });
  it("a right network counts in Study Strength at once (recorded as completed), and the explanation is shown", async () => {
    const ctx = seed();
    const r = await attempt(studentDeps(ctx), EX, SOLVED);
    expect(r.jsonBody).toMatchObject({ correct: true, persisted: true });
    // a study activity: in its page's eligible count (4 written blanks + the exercise) and completed in its module (one of 69: the
    // module's points are whole, so one activity alone does not move them yet)
    expect(r.jsonBody).toMatchObject({ study: true, page: { completed: [EX], eligible: QUESTIONS.length + 1 }, module: { completed: 1 } });
    expect(r.jsonBody.feedback.explanation).toBeTruthy();
    expect(Object.keys(doc(ctx).pages[P].completed)).toEqual([EX]);
    // the page's own questions are untouched and still open
    expect(QUESTIONS).toHaveLength(4);
  });
  it("a second right check changes nothing (idempotent)", async () => {
    const ctx = seed();
    await attempt(studentDeps(ctx), EX, SOLVED);
    const again = await attempt(studentDeps(ctx), EX, SOLVED);
    expect(again.jsonBody).toMatchObject({ correct: true, alreadyCompleted: true, gained: 0, module: { completed: 1 } });
  });
});

describe("a teacher", () => {
  it("is judged (preview), nothing written", async () => {
    const ctx = seed();
    const r = await attempt(teacherDeps(ctx), EX, SOLVED);
    expect(r.status).toBe(200);
    expect(r.jsonBody).toMatchObject({ actor: "teacher", correct: true });
    expect(r.jsonBody.feedback.explanation).toBeTruthy();
    expect(doc(ctx)).toBeNull();
  });
});

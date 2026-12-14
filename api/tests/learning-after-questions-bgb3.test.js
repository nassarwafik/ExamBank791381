// BGB3 Review Fix 3 (docs/enterprise-bagrut-exam-books.md §12.7) — a «جرّب في المختبر» exercise sits on the page of the exam question it
// follows. Its hints come back on any wrong check and its explanation on a right one, and a network that passes tells which option
// was right — so a student could read the answers of the page's own questions, or find them by trial, and then answer them right
// "on the first try" (counted). The exercise carries `afterQuestions: true`, and the SERVER judges it for a STUDENT only once every
// study question of its page is settled (completed, or revealed by a wrong answer):
//   • before that: 200 `waitForQuestions: true` — no verdict, no per-goal booleans, no hints, no explanation, NOTHING written;
//   • after that (whatever the answers were): judged as before, hints on a wrong network, the explanation on a right one;
//   • a teacher is always judged (preview); an exercise without the flag (book 791381, m29) is unchanged.
// Review Fix 4 (§12.8): an exercise may also answer a question of an EARLIER page of its lesson (2024 «ي ب» on the page of «ي د»,
// 2023 Q29 on the page of Q30…), so it waits for every earlier page of its lesson too (`afterPages`), and says how many are open.
// Over the REAL generated indexes of «791381 حلول امتحانات بجروت» and the in-memory container.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { handler } from "../src/functions/learning-study.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { studyDocName } from "../src/lib/learning-study.js";
import { DHCP } from "../../scripts/bagrut-course/791381b/lab2026.mjs";

const C = "791381b";
const readJson = p => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const CHECKS = readJson("../src/data/learning-check/791381b.json");
const STUDY = readJson("../src/data/learning-study/791381b.json");
const P = "791381b-m03-l03-p08";                       // صيف 2026 السؤال 25 ز — four written blanks, then the DHCP exercise
const EX = "m03-l03-p08-b09";
const QUESTIONS = Object.keys(STUDY.pages[P].activities);
const EMPTY = { kind: "network-build", config: { v: 2, devices: [], links: [] }, actions: [] };
const SOLVED = { kind: "network-build", config: DHCP.config.solution.config, actions: DHCP.config.solution.actions };

const USR = id => "platform/users/" + id + ".json", CLS = id => "platform/classes/" + id + ".json";
const seed = () => createMemoryContainer({
  [USR("u1")]: { userId: "u1", role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "علي", code: "S1" },
  [CLS("cA")]: { classId: "cA", name: "صف", active: true, status: "active", studentIds: [], learningMaterials: [{ courseId: C, visibleModuleIds: ["791381b-m03"] }] },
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
const EARLIER = (CHECKS.pages[P].activities[EX].afterPages ?? []).flatMap(p => Object.keys(STUDY.pages[p]?.activities ?? {}));
const settleEarlier = async ctx => { for (const q of EARLIER) expect((await attempt(studentDeps(ctx), q, wrongFor(q))).jsonBody.correct, q).toBe(false); };
const doc = ctx => ctx.getJson(studyDocName("u1"));

describe("the generated indexes", () => {
  it("every one of the 34 exercises waits for its page's questions; the served body says so; book 791381's do not", () => {
    const builds = Object.values(CHECKS.pages).flatMap(p => Object.values(p.activities)).filter(a => a.key.kind === "network-build");
    expect(builds).toHaveLength(34);
    for (const a of builds) expect(a.afterQuestions).toBe(true);
    expect(CHECKS.pages[P].activities[EX].afterQuestions).toBe(true);
    const body = readJson("../src/data/learning-content/791381b/791381b-m03.json");
    const served = body.lessons.flatMap(l => l.pages).flatMap(p => p.blocks).find(b => b.id === EX);
    expect(served.afterQuestions).toBe(true);
    // RF4: each waits for every EARLIER page of its lesson too, and the pages it waits for hold at least one study question (an
    // exercise with nothing to wait for would be judged at once)
    const content = Object.fromEntries(["01", "02", "03", "04", "05", "06", "07", "08", "09"].flatMap(n => readJson(`../src/data/learning-content/791381b/791381b-m${n}.json`).lessons.map(l => [l.id, l.pages.map(p => p.id)])));
    for (const [pageId, page] of Object.entries(CHECKS.pages)) for (const [id, a] of Object.entries(page.activities)) {
      if (a.key.kind !== "network-build") continue;
      const lesson = Object.values(content).find(pages => pages.includes(pageId));
      expect(a.afterPages ?? [], id).toEqual(lesson.slice(0, lesson.indexOf(pageId)));
      const waited = [pageId, ...(a.afterPages ?? [])].flatMap(p => Object.keys(STUDY.pages[p]?.activities ?? {}));
      expect(waited.length, id).toBeGreaterThan(0);
      expect(STUDY.pages[pageId] && Object.keys(STUDY.pages[pageId].activities).length, id + " has its own questions").toBeGreaterThan(0);
    }
    expect(EARLIER.length).toBeGreaterThan(0);
    const old = readJson("../src/data/learning-check/791381.json");
    for (const a of Object.values(old.pages).flatMap(p => Object.values(p.activities)).filter(a => a.key.kind === "network-build")) expect(a.afterQuestions).toBeUndefined();
  });
});

describe("a student checks the exercise", () => {
  it("before answering the page's questions: no verdict, no goals, no hints, no explanation — and nothing written", async () => {
    const ctx = seed();
    for (const net of [EMPTY, SOLVED]) {
      const r = await attempt(studentDeps(ctx), EX, net);
      expect(r.status).toBe(200);
      expect(r.jsonBody).toMatchObject({ ok: true, actor: "student", waitForQuestions: true, correct: false, persisted: false, gained: 0 });
      expect(r.jsonBody.parts).toBeUndefined();
      expect(r.jsonBody.feedback).toBeUndefined();
      expect(JSON.stringify(r.jsonBody)).not.toMatch(/hints|explanation/);
    }
    expect(doc(ctx)).toBeNull();
  });

  it("with some questions still open: still waiting", async () => {
    const ctx = seed();
    await settleEarlier(ctx);
    for (const q of QUESTIONS.slice(0, -1)) await attempt(studentDeps(ctx), q, { kind: "shortInput", text: "zzz" });
    const r = await attempt(studentDeps(ctx), EX, EMPTY);
    expect(r.jsonBody.waitForQuestions).toBe(true);
    expect(r.jsonBody.feedback).toBeUndefined();
  });

  it("once every question is settled (here: all wrong, so revealed): judged — goals and hints on a wrong network, the explanation on the right one", async () => {
    const ctx = seed();
    await settleEarlier(ctx);
    for (const q of QUESTIONS) await attempt(studentDeps(ctx), q, { kind: "shortInput", text: "zzz" });
    expect(Object.keys(doc(ctx).pages[P].revealed).sort()).toEqual([...QUESTIONS].sort());
    const wrong = await attempt(studentDeps(ctx), EX, EMPTY);
    expect(wrong.jsonBody.waitForQuestions).toBeUndefined();
    expect(wrong.jsonBody.correct).toBe(false);
    expect(Object.values(wrong.jsonBody.parts).some(v => v === false)).toBe(true);
    expect(wrong.jsonBody.feedback.hints.length).toBeGreaterThan(0);
    const right = await attempt(studentDeps(ctx), EX, SOLVED);
    expect(right.jsonBody).toMatchObject({ correct: true, persisted: false, gained: 0 });   // checked, never counted
    expect(right.jsonBody.feedback.explanation).toBeTruthy();
  });

  it("settled by right answers counts too", async () => {
    const ctx = seed();
    await settleEarlier(ctx);
    const answers = { "m03-l03-p08-b05": "192.168.1.0", "m03-l03-p08-b06": "255.255.255.0", "m03-l03-p08-b07": "192.168.1.1", "m03-l03-p08-b08": "excluded-address" };
    expect(Object.keys(answers).sort()).toEqual([...QUESTIONS].sort());
    for (const [q, text] of Object.entries(answers)) expect((await attempt(studentDeps(ctx), q, { kind: "shortInput", text })).jsonBody.correct, q).toBe(true);
    const r = await attempt(studentDeps(ctx), EX, SOLVED);
    expect(r.jsonBody).toMatchObject({ correct: true });
    expect(r.jsonBody.waitForQuestions).toBeUndefined();
  });
});

describe("the earlier pages of the lesson (review RF4)", () => {
  it("the page's own questions settled, one earlier page still open: still waiting, and the count says how many are open", async () => {
    const ctx = seed();
    for (const q of QUESTIONS) await attempt(studentDeps(ctx), q, wrongFor(q));
    for (const q of EARLIER.slice(1)) await attempt(studentDeps(ctx), q, wrongFor(q));
    const r = await attempt(studentDeps(ctx), EX, SOLVED);
    expect(r.jsonBody).toMatchObject({ waitForQuestions: true, openQuestions: 1, correct: false, persisted: false });
    expect(r.jsonBody.parts).toBeUndefined();
    expect(r.jsonBody.feedback).toBeUndefined();
    await attempt(studentDeps(ctx), EARLIER[0], wrongFor(EARLIER[0]));
    const judged = await attempt(studentDeps(ctx), EX, SOLVED);
    expect(judged.jsonBody).toMatchObject({ correct: true });
    expect(judged.jsonBody.waitForQuestions).toBeUndefined();
  });
  it("nothing settled: every question of the page and of the earlier pages is counted as open", async () => {
    const ctx = seed();
    const r = await attempt(studentDeps(ctx), EX, EMPTY);
    expect(r.jsonBody.openQuestions).toBe(QUESTIONS.length + EARLIER.length);
  });
});

describe("a teacher", () => {
  it("is always judged (preview), nothing answered", async () => {
    const ctx = seed();
    const r = await attempt(teacherDeps(ctx), EX, SOLVED);
    expect(r.status).toBe(200);
    expect(r.jsonBody).toMatchObject({ actor: "teacher", correct: true });
    expect(r.jsonBody.waitForQuestions).toBeUndefined();
    expect(r.jsonBody.feedback.explanation).toBeTruthy();
  });
});

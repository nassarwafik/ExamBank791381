import { describe, it, expect } from "vitest";
import { handler } from "../src/functions/learning-study.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { loadCheckIndex, findCheckActivity, checkResponse, revealOf } from "../src/lib/learning-check.js";
import { evaluateStudyResponse, studyDocName } from "../src/lib/learning-study.js";

// BGB1 (docs/enterprise-bagrut-exam-books.md) — a WRITTEN answer (shortInput) in reveal mode, over the REAL generated indexes of
// «791381 حلول امتحانات بجروت» (exam summer 2024) and the in-memory container:
//   • a right answer, or one of its accepted spellings (`accept`), is right — case, extra spaces and Arabic-Indic digits aside;
//   • every well-formed answer, right or wrong, gets the right answer AS AUTHORED (`shown`, never the normalised key) and the
//     worked solution; a wrong one gets no hint ladder;
//   • an empty, malformed or other-kind answer gets neither the answer nor the solution;
//   • the student path through the route: a wrong first answer reveals and is recorded as revealed; a later right answer is judged,
//     never completed — the same rule as every reveal question.

const C = "791381b";
const CHECKS = loadCheckIndex(C);
const P_BIN = "791381b-m01-l02-p01";    // السؤال 1: 193 → 11000001 (accept «1100 0001»)
const P_HOST = "791381b-m01-l02-p05";   // السؤال 5: configure terminal (accept «conf t» …), hostname EXAM
const P_ACL = "791381b-m01-l03-p15";    // السؤال 26 ي د: deny … / permit / fa0/0
const only = page => Object.entries(CHECKS.pages[page].activities).filter(([, a]) => a.key.kind === "shortInput").map(([id, a]) => ({ id, ...a }));

describe("BGB1 — a written answer in reveal mode (pure, real index)", () => {
  it("the index holds the reveal flag, the normalised key, its other spellings and the answer as written", () => {
    const [bin] = only(P_BIN);
    expect(bin).toMatchObject({ reveal: true, shown: "11000001", key: { kind: "shortInput", answer: "11000001", accept: ["1100 0001"] } });
    const [, host] = only(P_HOST);
    expect(host).toMatchObject({ shown: "hostname EXAM", key: { answer: "hostname exam" } });
    expect(host.key.accept).toBeUndefined();
  });

  it("right: the answer, an accepted spelling, other case / spaces / Arabic-Indic digits", () => {
    const [conf, host] = only(P_HOST);
    for (const text of ["configure terminal", "conf t", "  CONF   T ", "Config Terminal"]) expect(evaluateStudyResponse(conf.key, { kind: "shortInput", text }), text).toBe(true);
    expect(evaluateStudyResponse(host.key, { kind: "shortInput", text: "HOSTNAME exam" })).toBe(true);
    const [bin] = only(P_BIN);
    for (const text of ["11000001", "1100 0001", "١١٠٠٠٠٠١"]) expect(evaluateStudyResponse(bin.key, { kind: "shortInput", text }), text).toBe(true);
    for (const text of ["", "   ", "1100001", "configure"]) expect(evaluateStudyResponse(bin.key, { kind: "shortInput", text }), text).toBe(false);
  });

  it("every well-formed answer, right or wrong, gets the answer as written and the solution — a wrong one no hints", () => {
    for (const page of [P_BIN, P_HOST, P_ACL]) for (const a of only(page)) {
      const activity = findCheckActivity(CHECKS, page, a.id);
      const wrongReply = checkResponse(activity, { kind: "shortInput", text: "zzz" });
      expect(wrongReply.correct, a.id).toBe(false);
      expect(wrongReply.reveal, a.id).toEqual({ kind: "shortInput", answer: a.shown });
      expect(wrongReply.feedback.explanation, a.id).toBeTruthy();
      expect(wrongReply.feedback.hints, a.id).toBeUndefined();
      const rightReply = checkResponse(activity, { kind: "shortInput", text: a.shown });
      expect(rightReply.correct, a.id).toBe(true);
      expect(rightReply.reveal, a.id).toEqual({ kind: "shortInput", answer: a.shown });
    }
  });

  it("no answer leaves without an answer of THIS question: empty, malformed or another kind → no reveal, no solution", () => {
    const [bin] = only(P_BIN);
    const activity = findCheckActivity(CHECKS, P_BIN, bin.id);
    for (const bad of [null, {}, { kind: "shortInput" }, { kind: "shortInput", text: "" }, { kind: "shortInput", text: "   " }, { kind: "shortInput", text: 11000001 }, { kind: "multipleChoice", optionId: "o1" }, "x"]) {
      const r = checkResponse(activity, bad);
      expect(r.correct, JSON.stringify(bad)).toBe(false);
      expect(r.reveal, JSON.stringify(bad)).toBeUndefined();
      expect(r.feedback.explanation, JSON.stringify(bad)).toBeUndefined();
    }
    expect(revealOf(bin.key, { kind: "shortInput", text: "1" }, "")).toBeNull();          // no answer as written → nothing to show
    expect(revealOf(bin.key, { kind: "shortInput", text: "1" }, "11000001")).toEqual({ kind: "shortInput", answer: "11000001" });
  });
});

describe("BGB1 — a written answer through the route (student)", () => {
  const USR = id => "platform/users/" + id + ".json", CLS = id => "platform/classes/" + id + ".json";
  const seed = () => createMemoryContainer({
    [USR("u1")]: { userId: "u1", role: "student", active: true, archived: false, authVersion: 1, classId: "cA", displayName: "علي", code: "S1" },
    [CLS("cA")]: { classId: "cA", name: "صف", active: true, status: "active", studentIds: [], learningMaterials: [{ courseId: C, visibleModuleIds: ["791381b-m01"] }] },
  });
  const deps = ctx => ({ requireBuilderAuth: () => ({ ok: false, response: { status: 401, jsonBody: { ok: false } } }), requireStudentAuth: () => ({ ok: true, user: { sub: "u1", sv: 1, role: "student" } }), container: ctx.container, getContainer: () => ctx.container });
  const attempt = (d, body) => handler({ method: "POST", url: "https://x", headers: { get: () => null }, params: { courseId: C, action: "attempt" }, json: async () => body }, d);

  it("wrong first: the answer and the solution are shown and recorded as revealed; a later right answer earns nothing", async () => {
    const ctx = seed();
    const [bin] = only(P_BIN);
    const first = await attempt(deps(ctx), { pageId: P_BIN, activityId: bin.id, response: { kind: "shortInput", text: "10000011" } });
    expect(first.status).toBe(200);
    expect(first.jsonBody).toMatchObject({ correct: false, reveal: { kind: "shortInput", answer: "11000001" } });
    expect(first.jsonBody.feedback.explanation).toContain("193");
    expect(Object.keys(ctx.getJson(studyDocName("u1")).pages[P_BIN].revealed)).toEqual([bin.id]);
    const again = await attempt(deps(ctx), { pageId: P_BIN, activityId: bin.id, response: { kind: "shortInput", text: "1100 0001" } });
    expect(again.status).toBe(200);
    expect(again.jsonBody).toMatchObject({ correct: true, revealedBefore: true, gained: 0 });
  });

  it("right first (an accepted spelling): completed, with the answer as written shown beside it", async () => {
    const ctx = seed();
    const [conf] = only(P_HOST);
    const r = await attempt(deps(ctx), { pageId: P_HOST, activityId: conf.id, response: { kind: "shortInput", text: "conf t" } });
    expect(r.status).toBe(200);
    expect(r.jsonBody).toMatchObject({ correct: true, persisted: true, reveal: { kind: "shortInput", answer: "configure terminal" } });
    expect(Object.keys(ctx.getJson(studyDocName("u1")).pages[P_HOST].completed)).toEqual([conf.id]);
    expect(r.jsonBody.revealedBefore).toBeFalsy();
  });
});

import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { sanitizeExamForStudent, sanitizeQuestionForStudent } from "../src/lib/student-exam-sanitize.js";
import { studentExam } from "../src/functions/student-assignment.js";
import { studentExam as trainingStudentExam } from "../src/functions/learning-training.js";
import { studentItemView } from "../src/lib/learning-exam-items.js";

// Phase SIM-1 (docs/enterprise-learn-then-solve-simulations-sim.md) — the SERVER decides which interactive activity reaches a
// student LIVE (with its config) in which delivery context, through the ONE shared policy (src/assessmentActivityPolicy.ts):
// training: every class; homework: explainer / replay; an official exam: none (D1 — off by default; D2 — a sandbox never); an
// unknown identity or a solution window: never. A withheld activity keeps its static descriptor (title / description) and the
// server's own `withheld: true` mark, so the student sees the fallback; the question itself is unchanged.
const cjs = createRequire(import.meta.url);
const POLICY = cjs("../src/lib/shared-finalization/assessmentActivityPolicy.js");
const act = (kind, key, extra = {}) => ({ id: "a-" + key, kind, key, version: 1, title: "نشاط " + key, description: "وصف", config: { marker: "CFG-" + key, nested: { answer: "SECRET" } }, placement: "before", ...extra });
const SANDBOX = act("simulation", "automaton-trace"), REPLAY = act("simulation", "ds-trace"), EXPLAIN = act("interactive-diagram", "osi-layers");
const UNKNOWN = act("simulation", "projectile"), SOLUTION = act("guided", "ds-solution");
const q = (id, activity, more = {}) => ({ examQuestionId: id, presentationType: "shortAnswer", text: "س", marks: 1, answer: { text: "KEY-" + id }, activity, ...more });
const exam = (extra = {}) => ({ examId: "e1", title: "t", schemaVersion: 2, ...extra, sections: [{ id: "s1", title: "S", gradingPolicy: "all",
  stimuli: { g1: { title: "مشترك", activity: SANDBOX }, g2: { title: "مشترك", activity: REPLAY } },
  questions: [q("q1", SANDBOX), q("q2", REPLAY), q("q3", EXPLAIN), q("q4", UNKNOWN), q("q5", SOLUTION),
    { examQuestionId: "q6", presentationType: "compound", text: "م", marks: 2, parts: [{ id: "p1", type: "shortAnswer", text: "أ", marks: 1, answer: { text: "KEY-P" }, activity: SANDBOX }, { id: "p2", type: "shortAnswer", text: "ب", marks: 1, activity: REPLAY }] }] }] });
const live = a => !!a && "config" in a;
const view = s => {
  const sec = s.sections[0], qs = sec.questions;
  return { q1: live(qs[0].activity), q2: live(qs[1].activity), q3: live(qs[2].activity), q4: live(qs[3].activity), q5: live(qs[4].activity),
    p1: live(qs[5].parts[0].activity), p2: live(qs[5].parts[1].activity), g1: live(sec.stimuli.g1.activity), g2: live(sec.stimuli.g2.activity) };
};
const HOMEWORK = { q1: false, q2: true, q3: true, q4: false, q5: false, p1: false, p2: true, g1: false, g2: true };
const TRAINING = { ...HOMEWORK, q1: true, p1: true, g1: true };
const EXAM = { q1: false, q2: false, q3: false, q4: false, q5: false, p1: false, p2: false, g1: false, g2: false };

describe("SIM-1 — the server's activity context policy", () => {
  it("C1 — an exam with no type on its cover is HOMEWORK: explainer / replay keep their config; a sandbox, an unknown identity and a solution window arrive without it", () => {
    expect(view(sanitizeExamForStudent(exam()))).toEqual(HOMEWORK);
    expect(view(sanitizeExamForStudent(exam({ coverPage: { enabled: true } })))).toEqual(HOMEWORK);
  });
  it("C2 — training (explicit, or the cover «تدريب») forwards the sandbox too (question, part and stimulus scope); never the unknown or solution identities", () => {
    expect(view(sanitizeExamForStudent(exam(), { activityContext: "training" }))).toEqual(TRAINING);
    expect(view(sanitizeExamForStudent(exam({ coverPage: { enabled: true, activityType: "training" } })))).toEqual(TRAINING);
  });
  it("C3 — an official exam (explicit, the cover «امتحان», or a cover that cannot be read) forwards NO config (D1 / D2)", () => {
    expect(view(sanitizeExamForStudent(exam(), { activityContext: "exam" }))).toEqual(EXAM);
    expect(view(sanitizeExamForStudent(exam({ coverPage: { enabled: true, activityType: "exam" } })))).toEqual(EXAM);
    for (const t of ["Training", "quiz", null, 1]) expect(view(sanitizeExamForStudent(exam({ coverPage: { activityType: t } })))).toEqual(EXAM);
    expect(view(sanitizeExamForStudent(exam({ coverPage: "training" })))).toEqual(EXAM);
    // a training claim outside the cover or the server's options is ignored; an explicit "homework" cannot loosen an exam
    expect(view(sanitizeExamForStudent(exam({ activityType: "training", activityContext: "training" })))).toEqual(HOMEWORK);
    expect(view(sanitizeExamForStudent(exam({ coverPage: { activityType: "exam" } }), { activityContext: "homework" }))).toEqual(EXAM);
    for (const c of ["Training", "TRAINING", "", null, 1, { training: true }]) expect(view(sanitizeExamForStudent(exam(), { activityContext: c }))).toEqual(HOMEWORK);
  });
  it("C4 — a withheld activity keeps its static descriptor (the student sees its title and description), and its config never leaks", () => {
    const s = sanitizeExamForStudent(exam());
    expect(s.sections[0].questions[0].activity).toEqual({ id: "a-automaton-trace", kind: "simulation", key: "automaton-trace", version: 1, title: "نشاط automaton-trace", description: "وصف", placement: "before", withheld: true });
    expect(s.sections[0].questions[1].activity).not.toHaveProperty("withheld");
    // a stored mark is never forwarded as such (the allowlist drops it); only the server sets it
    const own = sanitizeExamForStudent({ sections: [{ id: "s", questions: [q("z", { ...REPLAY, withheld: false }), q("y", { ...REPLAY, withheld: true })] }] }).sections[0].questions;
    expect(own.map(x => [live(x.activity), x.activity.withheld])).toEqual([[true, undefined], [true, undefined]]);
    const text = JSON.stringify(s);
    for (const k of ["automaton-trace", "projectile", "ds-solution"]) expect(text).not.toContain("CFG-" + k);
    expect(text).toContain("CFG-ds-trace"); expect(text).toContain("CFG-osi-layers");
    expect(text).not.toContain("SECRET");                                                     // a live config is still secret-stripped
    for (const k of ["KEY-q1", "KEY-q2", "KEY-P"]) expect(text).not.toContain(k);               // answer secrecy untouched
  });
  it("C5 — the question projection itself defaults to the strictest, exam (the live challenge path passes no context)", () => {
    expect(live(sanitizeQuestionForStudent(q("x", SANDBOX)).activity)).toBe(false);
    expect(live(sanitizeQuestionForStudent(q("x", REPLAY)).activity)).toBe(false);
    expect(live(sanitizeQuestionForStudent(q("x", REPLAY), { activityContext: "homework" }).activity)).toBe(true);
    expect(live(sanitizeQuestionForStudent(q("x", SANDBOX), { activityContext: "homework" }).activity)).toBe(false);
    expect(live(sanitizeQuestionForStudent(q("x", SANDBOX), { activityContext: "training" }).activity)).toBe(true);
    for (const c of ["Training", " training", "HOMEWORK", "Homework "]) {                        // only the exact values count
      expect(live(sanitizeQuestionForStudent(q("x", SANDBOX), { activityContext: c }).activity)).toBe(false);
      expect(live(sanitizeQuestionForStudent(q("x", REPLAY), { activityContext: c }).activity)).toBe(false);
    }
  });
  it("C6 — a composite child cannot carry an activity (its strict structure refuses it): unavailable in EVERY context, nothing leaks", () => {
    const comp = { examQuestionId: "c1", presentationType: "composite", text: "مركب", marks: 1, composite: { v: 1, contexts: [], groups: [{ id: "g", gradingPolicy: "all", parts: [{ id: "k1", type: "shortAnswer", marks: 1, text: "أ", answer: { text: "X" }, activity: SANDBOX }] }] } };
    for (const o of [undefined, { activityContext: "training" }]) {
      const out = sanitizeExamForStudent({ examId: "e", title: "t", schemaVersion: 2, sections: [{ id: "s", title: "S", gradingPolicy: "all", questions: [comp] }] }, o).sections[0].questions[0];
      expect(out.composite).toEqual({ v: 1, status: "unavailable" });
      expect(JSON.stringify(out)).not.toContain("CFG-");
    }
  });
  it("C7 — an assignment uses its own server-stamped context (training / exam), else the exam's cover", () => {
    expect(view(studentExam(exam(), null, { activityContext: "training" }))).toEqual(TRAINING);
    expect(view(studentExam(exam(), null, { activityContext: "exam" }))).toEqual(EXAM);
    expect(view(studentExam(exam({ coverPage: { activityType: "training" } }), null, { activityContext: "exam" }))).toEqual(EXAM);
    expect(view(studentExam(exam(), null, { activityContext: "assessment" }))).toEqual(HOMEWORK);
    expect(view(studentExam(exam(), null, {}))).toEqual(HOMEWORK);
    expect(view(studentExam(exam(), null))).toEqual(HOMEWORK);
    expect(view(studentExam(exam({ coverPage: { enabled: true, activityType: "training" } }), null, {}))).toEqual(TRAINING);
    expect(view(studentExam(exam({ coverPage: { enabled: true, activityType: "exam" } }), null, {}))).toEqual(EXAM);
  });
  it("C8 — the generated shared policy is the TypeScript source's (identity table and contexts pinned on the server side too)", () => {
    expect(POLICY.ASSESSMENT_ACTIVITY_POLICY.map(e => e.key + ":" + e.use)).toEqual(["ds-trace:replay", "ds-figure:replay", "csharp-trace:replay", "message-delivery:replay", "hub-switch-router-flow:replay", "osi-layers:explainer", "tcp-handshake:replay", "automaton-trace:sandbox"]);
    expect(POLICY.ASSESSMENT_ACTIVITY_CONTEXT_USES).toEqual({ training: ["explainer", "replay", "sandbox"], homework: ["explainer", "replay"], exam: [] });
  });
  it("C9 — the book's self-study paths (training items and a unit's practice items) are TRAINING", () => {
    expect(view(trainingStudentExam(exam()))).toEqual(TRAINING);
    expect(view(studentItemView("it1", { label: "ت", moduleId: "m1", examSnapshot: exam() }, null).exam)).toEqual(TRAINING);
  });
  it("C10 — only the exact approved version: an approved key at an unapproved version is withheld even in training", () => {
    const v2 = { ...REPLAY, version: 2 }, sv2 = { ...SANDBOX, version: 2 };
    for (const o of [undefined, { activityContext: "training" }]) {
      const qs = sanitizeExamForStudent({ examId: "e", title: "t", schemaVersion: 2, sections: [{ id: "s", title: "S", gradingPolicy: "all", questions: [q("a", v2), q("b", sv2)] }] }, o).sections[0].questions;
      expect([live(qs[0].activity), live(qs[1].activity)]).toEqual([false, false]);
    }
  });
  it("C11 — a part's own legacy stimulus follows the exam's context too", () => {
    const part = { examQuestionId: "c", presentationType: "compound", text: "م", marks: 1, parts: [{ id: "p", type: "shortAnswer", text: "أ", marks: 1, stimulus: { title: "م", activity: SANDBOX } }] };
    const run = o => sanitizeExamForStudent({ examId: "e", title: "t", schemaVersion: 2, sections: [{ id: "s", title: "S", gradingPolicy: "all", questions: [part] }] }, o).sections[0].questions[0].parts[0].stimulus.activity;
    expect(live(run())).toBe(false);
    expect(live(run({ activityContext: "training" }))).toBe(true);
  });
});

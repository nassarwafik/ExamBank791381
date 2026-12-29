import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { sanitizeExamForStudent, sanitizeQuestionForStudent, sanitizePartForStudent, sanitizeOptionForStudent, sanitizeFieldForStudent, projectExamMetadataForStudent } from "../src/lib/student-exam-sanitize.js";

// SAN1 (docs/enterprise-san1-student-copy-allowlist.md) — the student copy keeps only what the student views need, on every node
// level: question, compound part, option, field, field option, section, image, the exam root and its metadata, and the content of a
// type-owned config object. Synthetic data only.
const require_ = createRequire(import.meta.url);
const { corpusEntries, byteHash, DELIVERIES, repo } = require_("./helpers/student-copy-corpus.js");

// Teacher-side keys outside `answer`, in common spellings.
const HIDDEN_KEYS = ["feedback", "hints", "accepted", "acceptedAnswers", "accepted_answers", "acceptableAnswers", "correctFeedback", "incorrectFeedback",
  "explanation", "Explanation", "rationale", "explain", "correctAnswer", "correct_answer", "teacherAnswer", "answerText", "solutionSteps", "markingScheme", "modelAnswer"];
// The value shapes they come in: plain text, a list of alternatives, an object whose own keys look innocent.
const SHAPES = { text: m => m, list: m => [m, m + "-ALT"], object: m => ({ text: m, items: [m] }) };

const structured = (questions, extra = {}) => ({ examId: "e", title: "t", schemaVersion: 2, sections: [{ id: "s1", title: "S", gradingPolicy: "all", questions, ...extra }] });
const flat = questions => ({ examId: "e", title: "t", schemaVersion: 1, questions });
const mcq = (extra = {}, optExtra = {}) => ({ examQuestionId: "q1", presentationType: "multipleChoice", text: "اختر", marks: 2,
  options: [{ text: "TCP", ...optExtra }, { text: "UDP" }], answer: { correctOptionIndex: 0 }, ...extra });
const fieldsQ = (fieldExtra = {}, fieldOptExtra = {}) => ({ examQuestionId: "q2", presentationType: "multiTrueFalse", text: "صح/خطأ", marks: 2,
  fields: [{ id: "f1", statement: "عبارة", kind: "select", options: [{ text: "x", ...fieldOptExtra }], correct: true, ...fieldExtra }], answer: {} });
const compound = (partExtra = {}, partOptExtra = {}) => ({ examQuestionId: "q3", presentationType: "compound", text: "مركّب", marks: 2,
  parts: [{ id: "p1", label: "أ", type: "multipleChoice", text: "اختر", marks: 2, options: [{ text: "1", ...partOptExtra }, { text: "2" }], answer: { correctOptionIndex: 1 }, ...partExtra }] });

// Each level puts the hidden key on exactly one node of an otherwise valid exam.
const LEVELS = {
  "question (structured)": (k, v) => structured([mcq({ [k]: v })]),
  "question (legacy flat)": (k, v) => flat([mcq({ [k]: v })]),
  "option": (k, v) => structured([mcq({}, { [k]: v })]),
  "field": (k, v) => structured([fieldsQ({ [k]: v })]),
  "field option": (k, v) => structured([fieldsQ({}, { [k]: v })]),
  "compound part": (k, v) => structured([compound({ [k]: v })]),
  "part option": (k, v) => structured([compound({}, { [k]: v })]),
  "section": (k, v) => structured([mcq()], { [k]: v }),
  "exam root": (k, v) => ({ ...structured([mcq()]), [k]: v }),
  "type config item": (k, v) => structured([{ examQuestionId: "m1", presentationType: "matrix", questionTypeVersion: 1, text: "م", marks: 2,
    matrix: { rows: [{ id: "r1", label: "x", [k]: v }], columns: [{ id: "c1", label: "y" }] }, answer: { correctColumnByRow: { r1: "c1" } } }]),
  "question image": (k, v) => structured([mcq({ image: { exists: true, visible: true, assets: [{ dataUrl: "data:image/png;base64,AA==", [k]: v }], [k]: v } })])
};

describe("SAN1 — no teacher-side key reaches the student copy, at any node level", () => {
  for (const [level, build] of Object.entries(LEVELS)) {
    for (const key of HIDDEN_KEYS) {
      for (const [shape, value] of Object.entries(SHAPES)) {
        it(level + " · " + key + " · " + shape, () => {
          const marker = "SAN1-LEAK-" + key;
          const exam = build(key, value(marker));
          for (const options of [undefined, { activityContext: "training" }]) {
            const text = JSON.stringify(sanitizeExamForStudent(exam, options));
            expect(text).not.toContain(marker);
          }
        });
      }
    }
  }

  it("an unknown key whose value is not a type-owned config object is dropped from a question, a part, an option and a field (deny by default)", () => {
    const out = sanitizeExamForStudent(structured([mcq({ notes: "SAN1-N1", extraList: ["SAN1-N2"] }, { note: "SAN1-N3" }), fieldsQ({ remark: "SAN1-N4" }), compound({ aside: "SAN1-N5" })]));
    expect(JSON.stringify(out)).not.toMatch(/SAN1-N\d/);
  });

  it("the pieces a student needs stay: option identity / text / order, field placement and statement, part identity, the legacy blanks", () => {
    const out = sanitizeExamForStudent(structured([
      mcq({ displayNumber: "1أ" }, { id: "o1", value: "0", label: "أ", textHtml: "<b>TCP</b>", order: 0, number: 1 }),
      { examQuestionId: "t1", presentationType: "tableFill", text: "أكمل", marks: 2, tableHeaders: ["أ", "ب"], tableRows: [["1", ""]], fields: [{ id: "c1", number: 1, label: "خلية", row: 0, column: 1, order: 0, kind: "text", correct: "x" }], answer: {} },
      compound()
    ]));
    const [q, t, c] = out.sections[0].questions;
    expect(q.options[0]).toEqual({ id: "o1", value: "0", label: "أ", text: "TCP", textHtml: "<b>TCP</b>", order: 0, number: 1 });
    expect(q).toMatchObject({ examQuestionId: "q1", displayNumber: "1أ", presentationType: "multipleChoice", text: "اختر", marks: 2, answer: {}, hint: "", teacherNote: "", aiInstruction: "", history: [], redoStack: [] });
    expect(t.fields[0]).toEqual({ id: "c1", number: 1, label: "خلية", row: 0, column: 1, order: 0, kind: "text" });
    expect(t.tableHeaders).toEqual(["أ", "ب"]); expect(t.tableRows).toEqual([["1", ""]]);
    expect(c.parts[0]).toEqual({ id: "p1", label: "أ", type: "multipleChoice", text: "اختر", marks: 2, options: [{ text: "1" }, { text: "2" }] });
  });

  it("a type-owned config object still passes through the universal policy: public content stays, hidden keys inside it go", () => {
    const q = sanitizeQuestionForStudent({ examQuestionId: "u", presentationType: "universalSim", questionTypeVersion: 1, text: "حرّك", marks: 4,
      scenario: { bodies: [{ id: "b1", label: "كرة", feedback: "SAN1-S1" }], gravity: 9.8, acceptedStates: ["SAN1-S2"] }, publicConfig: { theme: "dark", explain: "SAN1-S3" }, feedback: { text: "SAN1-S4" } });
    expect(q.scenario).toEqual({ bodies: [{ id: "b1", label: "كرة" }], gravity: 9.8 });
    expect(q.publicConfig).toEqual({ theme: "dark" });
    expect("feedback" in q).toBe(false);
  });

  it("the exported node sanitizers keep the same rule when called directly (live challenge, composite children)", () => {
    expect(sanitizeOptionForStudent({ text: "a", feedback: "SAN1-D1", correct: true })).toEqual({ text: "a" });
    expect(sanitizeFieldForStudent({ id: "f", statement: "s", hints: ["SAN1-D2"], options: [{ text: "o", explanation: "SAN1-D3" }] })).toEqual({ id: "f", statement: "s", options: [{ text: "o" }] });
    expect(JSON.stringify(sanitizePartForStudent({ id: "p", type: "shortAnswer", text: "t", marks: 1, accepted: ["SAN1-D4"], correctAnswer: "SAN1-D5" }))).not.toMatch(/SAN1-D/);
    expect(JSON.stringify(sanitizeQuestionForStudent({ examQuestionId: "q", presentationType: "shortAnswer", text: "t", marks: 1, acceptedAnswers: ["SAN1-D6"] }))).not.toContain("SAN1-D6");
    expect(sanitizeOptionForStudent("plain")).toBe("plain"); expect(sanitizeFieldForStudent(null)).toBe(null);
  });
});

describe("SAN1 — exam metadata: an allow-list on the pre-start / paused screen, the student-copy policy in the started exam", () => {
  const metadata = { school: "مدرسة", subject: "حاسوب", grade: "العاشر", className: "ع1", generalInstructions: "أجب عن الأسئلة",
    import: { sourceFileName: "SAN1-M1.json", originalExamId: "SAN1-M2" }, aiComposer: { coverage: [{ topic: "SAN1-M3", difficulty: 3 }], history: ["SAN1-M4"] },
    answerKeyFile: "SAN1-M5", teacherName: "SAN1-M6", notes: { text: "SAN1-M7" }, semester: 2 };
  const kept = { school: "مدرسة", subject: "حاسوب", grade: "العاشر", className: "ع1", generalInstructions: "أجب عن الأسئلة" };
  const assignment = () => ({ assignmentId: "a1", title: "واجب", examSnapshot: { title: "امتحان", metadata, sections: [{ id: "s1", title: "ق", gradingPolicy: "all", questions: [mcq()] }] } });

  it("the pre-start / paused payload carries only the display fields the start screen renders", () => {
    const { preStartAssignment } = require_("../src/functions/student-assignment.js");
    for (const timed of [true, false]) {
      const out = preStartAssignment(assignment(), timed, "continuous");
      expect(out.exam.metadata).toEqual(kept);
      expect(JSON.stringify(out)).not.toMatch(/SAN1-M\d/);
    }
    expect(preStartAssignment({ assignmentId: "a2", title: "t", examSnapshot: { title: "t" } }, false).exam.metadata).toEqual({});
    expect(preStartAssignment({ assignmentId: "a3", title: "t", examSnapshot: { title: "t", metadata: "SAN1-M8" } }, false).exam.metadata).toEqual({});
  });

  it("the started exam drops provenance, authoring history and every teacher-side key; other display metadata keeps its earlier contract", () => {
    const out = sanitizeExamForStudent(assignment().examSnapshot);
    expect(out.metadata).toEqual({ ...kept, teacherName: "SAN1-M6", notes: { text: "SAN1-M7" }, semester: 2 });
    for (const m of ["SAN1-M1", "SAN1-M2", "SAN1-M3", "SAN1-M4", "SAN1-M5"]) expect(JSON.stringify(out)).not.toContain(m);
    expect(JSON.stringify(sanitizeExamForStudent({ ...structured([mcq()]), metadata: { feedback: "SAN1-M9", note: { explanation: "SAN1-M10", ok: 1 } } }).metadata)).toBe(JSON.stringify({ note: { ok: 1 } }));
    expect("metadata" in sanitizeExamForStudent(structured([mcq()]))).toBe(false);
  });

  it("projectExamMetadataForStudent keeps strings only and never throws on a malformed value", () => {
    expect(projectExamMetadataForStudent({ school: 5, className: "ع", grade: null, subject: ["x"] })).toEqual({ className: "ع" });
    for (const bad of [undefined, null, "x", 3, []]) expect(projectExamMetadataForStudent(bad)).toEqual({});
  });
});

describe("SAN1 — every shipped exam's student copy is unchanged (golden digests from the baseline sanitizer)", () => {
  const golden = JSON.parse(fs.readFileSync(path.join(repo, "api/tests/fixtures/san1-student-copy-golden.json"), "utf8")).digests;
  const entries = corpusEntries();
  it("the corpus is the one the digests were taken from (no exam added or lost silently)", () => {
    const ids = entries.flatMap(e => Object.keys(DELIVERIES).map(d => e.id + "|" + d)).sort();
    expect(ids).toEqual(Object.keys(golden).sort());
    expect(entries.length).toBeGreaterThan(100);
  });
  for (const { id, exam } of entries) {
    it(id, () => {
      for (const [d, options] of Object.entries(DELIVERIES)) expect(byteHash(sanitizeExamForStudent(exam, options)), id + "|" + d).toBe(golden[id + "|" + d]);
    });
  }
});

describe("SAN1 — the assistant's similarity walker never reads `accepted` or `targetState` (H7-3b-2, KEY_SIDE_KEYS)", () => {
  const { notRead, stemOfQuestion } = require_("../src/lib/assistant/assignment-similarity.js");
  // An APPROVED activity (SIM-1) in a training delivery: its config is forwarded live and keeps the canonical policy, under which neither
  // key is secret — so here the student copy still carries them, and only the walker's own key-side list keeps them out of the comparison.
  const activity = { id: "act-1", kind: "simulation", key: "ds-trace", version: 1, title: "محاكاة",
    config: { accepted: { text: "SAN1-W1", items: ["SAN1-W2"] }, targetState: { label: "SAN1-W3", title: "SAN1-W4" }, steps: [{ title: "الخطوة العامة" }] } };
  const question = { examQuestionId: "q", presentationType: "shortAnswer", text: "نص السؤال", marks: 1, activity };

  it("both keys are named by the walker's key-side rule", () => {
    expect(notRead("accepted")).toBe(true);
    expect(notRead("targetState")).toBe(true);
  });

  it("text under them is never part of the compared stem, even where the student copy keeps them", () => {
    const copy = JSON.stringify(sanitizeQuestionForStudent(question, { activityContext: "training" }));
    for (const m of ["SAN1-W1", "SAN1-W2", "SAN1-W3", "SAN1-W4"]) expect(copy).toContain(m);
    const stem = stemOfQuestion(question, "training");
    expect(stem).toContain("نص السؤال"); expect(stem).toContain("الخطوة العامة");
    expect(stem).not.toMatch(/SAN1-W\d/);
  });

  it("on a question node they never reach the walker at all: the student copy drops them first", () => {
    const node = { examQuestionId: "q2", presentationType: "shortAnswer", text: "سؤال آخر", marks: 1, accepted: { text: "SAN1-W5" }, targetState: { label: "SAN1-W6" } };
    expect(JSON.stringify(sanitizeQuestionForStudent(node))).not.toMatch(/SAN1-W\d/);
    expect(stemOfQuestion(node)).toBe("سؤال آخر");
  });
});

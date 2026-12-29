import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { sanitizeExamForStudent, sanitizeQuestionForStudent, sanitizePartForStudent, sanitizeOptionForStudent, sanitizeFieldForStudent, projectExamMetadataForStudent, isStudentHiddenKey } from "../src/lib/student-exam-sanitize.js";

// SAN1 (docs/enterprise-san1-student-copy-allowlist.md) — the student copy keeps only what the student views need, on every node
// level: question, compound part, option, field, field option, section, image, the exam root and its metadata, and the content of a
// type-owned config object. Synthetic data only.
const require_ = createRequire(import.meta.url);
const { corpusEntries, byteHash, DELIVERIES, repo } = require_("./helpers/student-copy-corpus.js");

// Teacher-side keys outside `answer`, in common spellings.
const HIDDEN_KEYS = ["feedback", "hints", "accepted", "acceptedAnswers", "accepted_answers", "acceptableAnswers", "correctFeedback", "incorrectFeedback",
  "explanation", "Explanation", "rationale", "explain", "correctAnswer", "correct_answer", "teacherAnswer", "answerText", "solutionSteps", "markingScheme", "modelAnswer",
  "acceptableValues", "markingNotes"];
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
  // RF1: under an innocent name at the exam root, in the section's allow-listed keys, in a table's rows, a CLI block and a word bank.
  "exam root (nested)": (k, v) => ({ ...structured([mcq()]), appendix: { q1: { [k]: v } } }),
  "section (allowed key, nested)": (k, v) => structured([mcq()], { gradingPolicy: { [k]: v } }),
  "section (unknown object)": (k, v) => structured([mcq()], { notes: { [k]: v, text: "x" } }),
  "table rows": (k, v) => structured([{ examQuestionId: "t1", presentationType: "tableFill", text: "أكمل", marks: 2, tableHeaders: [{ text: "h", [k]: v }],
    tableRows: [{ cells: ["1", ""], [k]: v }], fields: [{ id: "c1", row: 0, column: 1 }], answer: {} }]),
  "legacy CLI / word bank": (k, v) => flat([mcq({ cli: { prompt: "$", [k]: v }, wordBank: [{ word: "w", [k]: v }] })]),
  "option value (object)": (k, v) => structured([mcq({}, { value: { v: "a", [k]: v }, label: { t: "A", [k]: v } })]),
  "field placement (object)": (k, v) => structured([fieldsQ({ row: { [k]: v }, statement: { [k]: v } })]),
  "nested compound part": (k, v) => structured([compound({ parts: [{ id: "pp", type: "shortAnswer", text: "فرعي", marks: 1, [k]: v, options: [{ text: "o", [k]: v }] }] })]),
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
          for (const options of Object.values(DELIVERIES)) {   // exam, training and the parametric attempt every started exam runs with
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

  it("an allow-listed option / field key keeps only a plain value: an object or a list there is dropped (RF1)", () => {
    expect(sanitizeOptionForStudent({ text: "a", value: { v: "a" }, label: ["SAN1-D7"], order: 1, number: null })).toEqual({ text: "a", order: 1, number: null });
    expect(sanitizeFieldForStudent({ id: "f", row: { r: 0 }, column: [1], statement: "s", options: "SAN1-D8" })).toEqual({ id: "f", statement: "s" });
  });

  it("a section keeps its allow-listed keys with the shapes the renderers read, and nothing else (RF1)", () => {
    const sec = sanitizeExamForStudent({ examId: "e", title: "t", sections: [{ id: "s1", title: "S", instructions: "i", gradingPolicy: "all", maxMarks: 4, requiredAnswers: null,
      answerUnit: "part", order: 1, weight: 2, sectionId: "x", notes: { text: "SAN1-C1" }, extra: "SAN1-C2", questions: [mcq()] },
    { id: 2, title: { text: "SAN1-C3" }, gradingPolicy: ["SAN1-C4"], answerUnit: "SAN1-C5", maxMarks: "SAN1-C6", questions: [] }] }).sections;
    expect(Object.keys(sec[0])).toEqual(["id", "title", "instructions", "gradingPolicy", "maxMarks", "requiredAnswers", "answerUnit", "order", "weight", "sectionId", "questions"]);
    expect(sec[1]).toEqual({ id: 2, questions: [] });
    expect(JSON.stringify(sec)).not.toMatch(/SAN1-C\d/);
  });

  it("an image and its assets keep only the media fields the renderers read (RF1)", () => {
    const q = sanitizeQuestionForStudent(mcq({ image: { exists: true, visible: true, origin: "uploaded", note: "SAN1-I1", caption: { text: "SAN1-I2" },
      assets: [{ id: "a", origin: "bank", blobName: "b.png", contentType: "image/png", dataUrl: "data:image/png;base64,AA==", alt: "SAN1-I3", meta: { text: "SAN1-I4" } }] } }));
    expect(q.image).toEqual({ exists: true, visible: true, origin: "uploaded", assets: [{ id: "a", origin: "bank", blobName: "b.png", contentType: "image/png", dataUrl: "data:image/png;base64,AA==" }] });
  });

  it("the exam root is an allow-list: unknown keys and the authoring residue of a flat exam never reach a student (RF1, F3)", () => {
    const exam = { ...flat([mcq()]), originalRequest: "SAN1-R1", plan: { topics: ["SAN1-R2"] }, summary: { topics: { x: 1 }, note: "SAN1-R3" }, warnings: ["SAN1-R4"],
      keyTable: { q1: "SAN1-R5" }, notes: "SAN1-R6", presentationTheme: { x: "SAN1-R7" }, status: "final", totalMarks: 2, revisionHistory: ["SAN1-R8"] };
    const out = sanitizeExamForStudent(exam);
    expect(Object.keys(out)).toEqual(["examId", "title", "schemaVersion", "questions", "status", "totalMarks", "revisionHistory"]);
    expect(out.revisionHistory).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/SAN1-R\d/);
    expect(sanitizeExamForStudent({ ...flat([]), presentationTheme: "cards" }).presentationTheme).toBe("cards");
  });

  it("the student-copy policy names the five extra families on top of the secret-key policy, any spelling", () => {
    for (const k of ["feedbackText", "Accepted", "acceptable_values", "EXPLAIN", "marking-notes", "correct", "hint", "key"]) expect(isStudentHiddenKey(k), k).toBe(true);
    for (const k of ["text", "label", "options", "presentation", "title", "notes", "teacherName".slice(7)]) expect(isStudentHiddenKey(k), k).toBe(false);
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
    expect(out.metadata).toEqual({ ...kept, teacherName: "SAN1-M6", semester: 2 });   // RF1: a non-header key keeps a plain value only
    for (const m of ["SAN1-M1", "SAN1-M2", "SAN1-M3", "SAN1-M4", "SAN1-M5", "SAN1-M7"]) expect(JSON.stringify(out)).not.toContain(m);
    expect(sanitizeExamForStudent({ ...structured([mcq()]), metadata: { feedback: "SAN1-M9", note: { explanation: "SAN1-M10", ok: 1 }, presentationNote: "يظهر", flag: true } }).metadata)
      .toEqual({ presentationNote: "يظهر", flag: true });
    expect(sanitizeExamForStudent({ ...structured([mcq()]), metadata: { school: { answer: "SAN1-M11" }, teacherName: ["SAN1-M12"], subject: "حاسوب" } }).metadata).toEqual({ subject: "حاسوب" });
    // provenance and authoring history go whatever their shape, not only as objects
    expect(sanitizeExamForStudent({ ...structured([mcq()]), metadata: { import: "SAN1-M13", aiComposer: "SAN1-M14", presentationNote: "يظهر" } }).metadata).toEqual({ presentationNote: "يظهر" });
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

  it("the walker shares the student-copy policy: feedback / marking / explain text inside an approved activity config is never compared (RF1)", () => {
    const q = { ...question, activity: { ...activity, config: { feedbackText: { text: "SAN1-W7" }, markingNotes: { text: "SAN1-W8" }, explain: { text: "SAN1-W9" },
      acceptableValues: { text: "SAN1-W10" }, steps: [{ title: "الخطوة العامة" }] } } };
    for (const k of ["feedbackText", "markingNotes", "explain", "acceptableValues"]) expect(notRead(k), k).toBe(true);
    const stem = stemOfQuestion(q, "training");
    expect(stem).toContain("الخطوة العامة");
    expect(stem).not.toMatch(/SAN1-W\d/);
  });

  it("on a question node they never reach the walker at all: the student copy drops them first", () => {
    const node = { examQuestionId: "q2", presentationType: "shortAnswer", text: "سؤال آخر", marks: 1, accepted: { text: "SAN1-W5" }, targetState: { label: "SAN1-W6" } };
    expect(JSON.stringify(sanitizeQuestionForStudent(node))).not.toMatch(/SAN1-W\d/);
    expect(stemOfQuestion(node)).toBe("سؤال آخر");
  });
});

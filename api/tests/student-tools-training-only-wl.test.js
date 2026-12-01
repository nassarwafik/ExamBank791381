import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require_ = createRequire(import.meta.url);
const { sanitizeExamForStudent } = require_("../src/lib/student-exam-sanitize.js");
const { studentExam, preStartAssignment } = require_("../src/functions/student-assignment.js");
const { validateStructuredExam } = require_("../src/lib/shared-finalization/examQuality.js");
const { studentToolsForContext, TRAINING_ONLY_TOOL_IDS } = require_("../src/lib/shared-finalization/studentTools/studentToolsSpec.js");

// WL-X (docs/enterprise-883589-web-languages-plan.md §15; owner decision 2026-12-01) — the SQL, XML and HTML + CSS editors are tools for
// TRAINING only: «امنع الأدوات الثلاث في الامتحانات ولكن اسمح بهم بالتدريبات». The SERVER decides: the student copy of an exam — the
// started exam and the start screen alike — carries these three tools only when the delivery context is "training" (the exam's cover
// says «تدريب», or the assignment was made from a library item published as a training). In an official exam, in an ordinary
// assignment, and whenever the context cannot be read, they are withheld; every other tool is untouched.

const EDITORS = [{ id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }];
const CALC = { id: "calculator", variant: "scientific", angleUnit: "deg" };
const spec = (tools, extra = {}) => ({ version: 1, tools, ...extra });
const exam = (cover, studentTools) => ({
  examId: "", title: "SQL",
  ...(cover === undefined ? {} : { coverPage: cover }),
  sections: [{ id: "s1", title: "القسم الأول", gradingPolicy: "all", questions: [{ examQuestionId: "q1", type: "mcq", text: "ما نتيجة الاستعلام؟", marks: 2, options: [{ text: "أ" }, { text: "ب" }], answer: "0" }] }],
  studentTools,
});
const TRAINING = { enabled: true, activityType: "training" }, EXAM = { enabled: true, activityType: "exam" }, PLAIN = { enabled: true };
const ids = out => (out.studentTools ? out.studentTools.tools.map(t => t.id) : null);
const a = (examSnapshot, extra = {}) => ({ assignmentId: "A1", title: "واجب", instructions: "", examSnapshot, ...extra });

describe("the three editors are named, and nothing else", () => {
  it("TRAINING_ONLY_TOOL_IDS", () => { expect([...TRAINING_ONLY_TOOL_IDS]).toEqual(["sqlEditor", "xmlEditor", "webEditor"]); });
});

describe("the student copy of the started exam", () => {
  it("a training keeps the three editors", () => {
    expect(ids(sanitizeExamForStudent(exam(TRAINING, spec([...EDITORS, CALC]))))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "calculator"]);
  });
  it("an official exam loses them and keeps every other tool", () => {
    expect(ids(sanitizeExamForStudent(exam(EXAM, spec([...EDITORS, CALC]))))).toEqual(["calculator"]);
  });
  it("an ordinary assignment (the cover names no type, or there is no cover) loses them too", () => {
    expect(ids(sanitizeExamForStudent(exam(PLAIN, spec([...EDITORS, CALC]))))).toEqual(["calculator"]);
    expect(ids(sanitizeExamForStudent(exam(undefined, spec([...EDITORS, CALC]))))).toEqual(["calculator"]);
  });
  it("a cover that cannot be read is the strictest: withheld", () => {
    for (const cover of ["training", 5, [], { enabled: true, activityType: "Training" }, { enabled: true, activityType: "practice" }]) {
      expect(ids(sanitizeExamForStudent(exam(cover, spec([...EDITORS, CALC])))), JSON.stringify(cover)).toEqual(["calculator"]);
    }
  });
  it("when the editors were the only tools, the exam carries no tools at all", () => {
    expect("studentTools" in sanitizeExamForStudent(exam(EXAM, spec(EDITORS)))).toBe(false);
    expect("studentTools" in sanitizeExamForStudent(exam(PLAIN, spec([{ id: "sqlEditor" }])))).toBe(false);
  });
  it("a section's «disabled» list no longer names a withheld tool, and stays canonical", () => {
    const tools = spec([{ id: "sqlEditor" }, CALC], { sectionOverrides: { s1: { disabled: ["calculator", "sqlEditor"] } } });
    expect(sanitizeExamForStudent(exam(EXAM, tools)).studentTools).toEqual({ version: 1, tools: [CALC], sectionOverrides: { s1: { disabled: ["calculator"] } } });
    const only = spec([{ id: "sqlEditor" }, CALC], { sectionOverrides: { s1: { disabled: ["sqlEditor"] } } });
    expect(sanitizeExamForStudent(exam(EXAM, only)).studentTools).toEqual({ version: 1, tools: [CALC] });
    expect(sanitizeExamForStudent(exam(TRAINING, tools)).studentTools).toEqual({ version: 1, tools: [{ id: "sqlEditor" }, CALC], sectionOverrides: { s1: { disabled: ["calculator", "sqlEditor"] } } });
  });
  it("the SERVER's own delivery context wins over the cover, both ways", () => {
    // a library item published as «امتحان» whose cover says «تدريب»: an exam
    expect(ids(sanitizeExamForStudent(exam(TRAINING, spec([...EDITORS, CALC])), { activityContext: "exam" }))).toEqual(["calculator"]);
    // self-study practice of a unit: a training, whatever the cover says
    expect(ids(sanitizeExamForStudent(exam(EXAM, spec(EDITORS)), { activityContext: "training" }))).toEqual(["sqlEditor", "xmlEditor", "webEditor"]);
    expect(ids(studentExam(exam(PLAIN, spec(EDITORS)), null, { activityContext: "training" }))).toEqual(["sqlEditor", "xmlEditor", "webEditor"]);
    expect(ids(studentExam(exam(TRAINING, spec([...EDITORS, CALC])), null, { activityContext: "exam" }))).toEqual(["calculator"]);
    // a context the server never stamps is ignored: the cover decides
    expect(ids(studentExam(exam(EXAM, spec([...EDITORS, CALC])), null, { activityContext: "homework" }))).toEqual(["calculator"]);
  });
});

describe("the start screen (before the attempt begins) announces the same tools", () => {
  it("training: the three editors; exam and ordinary assignment: without them", () => {
    expect(ids(preStartAssignment(a(exam(TRAINING, spec([...EDITORS, CALC]))), true, "continuous").exam)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "calculator"]);
    expect(ids(preStartAssignment(a(exam(EXAM, spec([...EDITORS, CALC]))), true, "continuous").exam)).toEqual(["calculator"]);
    expect(ids(preStartAssignment(a(exam(PLAIN, spec([...EDITORS, CALC]))), false, "continuous").exam)).toEqual(["calculator"]);
    expect("studentTools" in preStartAssignment(a(exam(EXAM, spec(EDITORS))), true, "continuous").exam).toBe(false);
  });
  it("the assignment's server-stamped context wins there too", () => {
    expect(ids(preStartAssignment(a(exam(PLAIN, spec(EDITORS)), { activityContext: "training" }), true, "continuous").exam)).toEqual(["sqlEditor", "xmlEditor", "webEditor"]);
    expect("studentTools" in preStartAssignment(a(exam(TRAINING, spec(EDITORS)), { activityContext: "exam" }), true, "continuous").exam).toBe(false);
  });
});

describe("studentToolsForContext (the one rule, shared with the Builder)", () => {
  it("only the exact context \"training\" keeps the editors", () => {
    const s = spec([...EDITORS, CALC]);
    expect(studentToolsForContext(s, "training")).toEqual(s);
    for (const ctx of ["exam", "homework", undefined, null, "", "Training", 1, {}, ["training"]]) expect(studentToolsForContext(s, ctx)?.tools.map(t => t.id), String(ctx)).toEqual(["calculator"]);
    expect(studentToolsForContext(spec(EDITORS), "exam")).toBeUndefined();
    expect(studentToolsForContext(undefined, "training")).toBeUndefined();
  });
  it("never changes the spec it is given", () => {
    const s = spec([{ id: "sqlEditor" }, CALC], { sectionOverrides: { s1: { disabled: ["sqlEditor"] } } });
    const before = JSON.stringify(s);
    studentToolsForContext(s, "exam");
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("the finalization gate tells the teacher — a warning, never a block", () => {
  const messages = e => validateStructuredExam(e).filter(i => i.code === "STUDENT_TOOLS_TRAINING_ONLY");
  it("an exam or an ordinary assignment that enables one of the editors is warned, naming the tool", () => {
    const w = messages(exam(EXAM, spec([{ id: "sqlEditor" }, CALC])));
    expect(w.map(i => i.severity)).toEqual(["warning"]);
    expect(w[0].message).toContain("محرّر SQL");
    expect(w[0].message).toContain("للتدريبات فقط");
    expect(messages(exam(PLAIN, spec(EDITORS))).length).toBe(3);
  });
  it("a training is not warned, and neither is an exam without these tools", () => {
    expect(messages(exam(TRAINING, spec(EDITORS)))).toEqual([]);
    expect(messages(exam(EXAM, spec([CALC])))).toEqual([]);
  });
});

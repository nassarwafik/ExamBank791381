import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require_ = createRequire(import.meta.url);
const { sanitizeExamForStudent } = require_("../src/lib/student-exam-sanitize.js");
const { studentExam, preStartAssignment } = require_("../src/functions/student-assignment.js");
const { validateStructuredExam } = require_("../src/lib/shared-finalization/examQuality.js");
const { studentToolsForContext, EXAM_EXCLUDED_TOOL_IDS } = require_("../src/lib/shared-finalization/studentTools/studentToolsSpec.js");

// WL-X (docs/enterprise-883589-web-languages-plan.md §15; owner decisions 2026-12-01) — the SQL, XML and HTML + CSS editors are NOT for
// an official exam: «امنع الأدوات الثلاث في الامتحانات ولكن اسمح بهم بالتدريبات», then «اسمح بالأدوات الثلاث في الوظيفة العادية أيضًا».
// The SERVER decides: the student copy of an exam — the started exam and the start screen alike — carries these three tools when the
// delivery context is "training" (the cover says «تدريب», or the assignment was made from a library item published as a training) or
// "homework" (an ordinary assignment: its cover names no type, or it has no cover). In an official exam, and whenever the context
// cannot be read, they are withheld; every other tool is untouched.

const EDITORS = [{ id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }, { id: "regexEditor" }];   // WL-R added «محرّر Regex»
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

describe("the editors are named (the three, and «محرّر Regex» since WL-R), and nothing else", () => {
  it("EXAM_EXCLUDED_TOOL_IDS", () => { expect([...EXAM_EXCLUDED_TOOL_IDS]).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor"]); });
});

describe("the student copy of the started exam", () => {
  it("a training keeps the three editors", () => {
    expect(ids(sanitizeExamForStudent(exam(TRAINING, spec([...EDITORS, CALC]))))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "calculator"]);
  });
  it("an official exam loses them and keeps every other tool", () => {
    expect(ids(sanitizeExamForStudent(exam(EXAM, spec([...EDITORS, CALC]))))).toEqual(["calculator"]);
  });
  it("an ordinary assignment (the cover names no type, or there is no cover) keeps them", () => {
    expect(ids(sanitizeExamForStudent(exam(PLAIN, spec([...EDITORS, CALC]))))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "calculator"]);
    expect(ids(sanitizeExamForStudent(exam(undefined, spec([...EDITORS, CALC]))))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "calculator"]);
    expect(ids(sanitizeExamForStudent(exam(null, spec(EDITORS))))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor"]);
  });
  it("a cover that cannot be read is the strictest: withheld", () => {
    for (const cover of ["training", "homework", 5, [], { enabled: true, activityType: "Training" }, { enabled: true, activityType: "practice" }, { enabled: true, activityType: "homework" }, { enabled: true, activityType: null }]) {
      expect(ids(sanitizeExamForStudent(exam(cover, spec([...EDITORS, CALC])))), JSON.stringify(cover)).toEqual(["calculator"]);
    }
  });
  it("when the editors were the only tools, the exam carries no tools at all", () => {
    expect("studentTools" in sanitizeExamForStudent(exam(EXAM, spec(EDITORS)))).toBe(false);
    expect("studentTools" in sanitizeExamForStudent(exam([], spec([{ id: "sqlEditor" }])))).toBe(false);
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
    expect(ids(sanitizeExamForStudent(exam(EXAM, spec(EDITORS)), { activityContext: "training" }))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor"]);
    expect(ids(studentExam(exam(PLAIN, spec(EDITORS)), null, { activityContext: "training" }))).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor"]);
    expect(ids(studentExam(exam(TRAINING, spec([...EDITORS, CALC])), null, { activityContext: "exam" }))).toEqual(["calculator"]);
    // an ordinary assignment made from a library item published as «امتحان»: an exam
    expect(ids(studentExam(exam(PLAIN, spec([...EDITORS, CALC])), null, { activityContext: "exam" }))).toEqual(["calculator"]);
    // a context the server never stamps is ignored: the cover decides
    expect(ids(studentExam(exam(EXAM, spec([...EDITORS, CALC])), null, { activityContext: "homework" }))).toEqual(["calculator"]);
  });
});

describe("the start screen (before the attempt begins) announces the same tools", () => {
  it("training and ordinary assignment: the three editors; exam: without them", () => {
    expect(ids(preStartAssignment(a(exam(TRAINING, spec([...EDITORS, CALC]))), true, "continuous").exam)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "calculator"]);
    expect(ids(preStartAssignment(a(exam(EXAM, spec([...EDITORS, CALC]))), true, "continuous").exam)).toEqual(["calculator"]);
    expect(ids(preStartAssignment(a(exam(PLAIN, spec([...EDITORS, CALC]))), false, "continuous").exam)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "calculator"]);
    expect("studentTools" in preStartAssignment(a(exam(EXAM, spec(EDITORS))), true, "continuous").exam).toBe(false);
  });
  it("the assignment's server-stamped context wins there too", () => {
    expect(ids(preStartAssignment(a(exam(EXAM, spec(EDITORS)), { activityContext: "training" }), true, "continuous").exam)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor"]);
    expect("studentTools" in preStartAssignment(a(exam(TRAINING, spec(EDITORS)), { activityContext: "exam" }), true, "continuous").exam).toBe(false);
    expect("studentTools" in preStartAssignment(a(exam(PLAIN, spec(EDITORS)), { activityContext: "exam" }), true, "continuous").exam).toBe(false);
  });
});

describe("studentToolsForContext (the one rule, shared with the Builder)", () => {
  it("only the exact contexts \"training\" and \"homework\" keep the editors", () => {
    const s = spec([...EDITORS, CALC]);
    expect(studentToolsForContext(s, "training")).toEqual(s);
    expect(studentToolsForContext(s, "homework")).toEqual(s);
    for (const ctx of ["exam", undefined, null, "", "Training", "Homework", "book", 1, {}, ["training"], ["homework"]]) expect(studentToolsForContext(s, ctx)?.tools.map(t => t.id), String(ctx)).toEqual(["calculator"]);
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
  const messages = e => validateStructuredExam(e).filter(i => i.code === "STUDENT_TOOLS_NOT_IN_EXAM");
  it("an official exam that enables one of the editors is warned, naming the tool", () => {
    const w = messages(exam(EXAM, spec([{ id: "sqlEditor" }, CALC])));
    expect(w.map(i => i.severity)).toEqual(["warning"]);
    expect(w[0].message).toContain("محرّر SQL");
    expect(w[0].message).toContain("ليست للامتحانات");
    expect(messages(exam(EXAM, spec(EDITORS))).length).toBe(4);
    const rx = messages(exam(EXAM, spec([{ id: "regexEditor" }, CALC])));
    expect(rx.length).toBe(1);
    expect(rx[0].message).toContain("محرّر Regex");
  });
  it("a training and an ordinary assignment are not warned, and neither is an exam without these tools", () => {
    expect(messages(exam(TRAINING, spec(EDITORS)))).toEqual([]);
    expect(messages(exam(PLAIN, spec(EDITORS)))).toEqual([]);
    expect(messages(exam(undefined, spec(EDITORS)))).toEqual([]);
    expect(messages(exam(EXAM, spec([CALC])))).toEqual([]);
  });
});

// RT1 (owner decision 2026-12-02: «اجعل المحرر متاحًا في الامتحانات أيضًا») — «محرّر زمن التشغيل» is NOT one of these editors: an
// official exam that offers it delivers it to the student, and the quality gate says nothing about it.
describe("«محرّر زمن التشغيل» is offered in an official exam too (RT1)", () => {
  const RT = { id: "runtimeEditor" };
  it("is not in the list", () => { expect(EXAM_EXCLUDED_TOOL_IDS.includes("runtimeEditor")).toBe(false); });
  it("the student copy, the start screen and the context keep it in every kind of activity", () => {
    for (const cover of [EXAM, TRAINING, PLAIN, undefined]) expect(ids(sanitizeExamForStudent(exam(cover, spec([RT, CALC])))), JSON.stringify(cover)).toEqual(["runtimeEditor", "calculator"]);
    expect(ids(studentExam(exam(PLAIN, spec([RT])), null, { activityContext: "exam" }))).toEqual(["runtimeEditor"]);
    expect(ids(preStartAssignment(a(exam(EXAM, spec([RT, CALC]))), true, "continuous").exam)).toEqual(["runtimeEditor", "calculator"]);
    expect(studentToolsForContext(spec([RT]), "exam").tools.map(t => t.id)).toEqual(["runtimeEditor"]);
  });
  it("the quality gate does not warn", () => {
    expect(validateStructuredExam(exam(EXAM, spec([RT]))).filter(i => i.code === "STUDENT_TOOLS_NOT_IN_EXAM")).toEqual([]);
  });
});

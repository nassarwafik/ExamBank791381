// @vitest-environment happy-dom
// WL-X (docs/enterprise-883589-web-languages-plan.md §15; owner decision 2026-12-01) — the SQL, XML and HTML + CSS editors are tools for
// TRAINING only, on the teacher's side. (The server's side — what a student is sent — is api/tests/student-tools-training-only-wl.test.js.)
//   • the rule itself (studentToolsForContext) and the three ids it names;
//   • the Builder's «أدوات الطالب» panel: in an exam or an ordinary assignment the three tools are shown, explained and cannot be
//     switched on; in a training they can; one already on can always be switched off, and the panel says it will not reach students;
//     a course book's panel (BookToolsDialog) is not concerned;
//   • the quality gate warns (never blocks), with the tools' own names; the teacher's preview of the student copy withholds them
//     exactly as the server does;
//   • the catalog tells the teacher.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import StudentToolsEditor from "./StudentToolsEditor";
import { isTrainingOnlyTool, STUDENT_TOOL_IDS, studentToolsForContext, TRAINING_ONLY_TOOL_IDS, type StudentToolsSpecV1 } from "./studentToolsSpec";
import { studentToolCatalogEntry } from "./studentToolsCatalog";
import { validateStructuredExam } from "../examQuality";
import { toSafePreviewExam } from "../examPreviewModel";

afterEach(cleanup);
const NAMES = ["محرّر SQL", "محرّر XML", "محرّر HTML و CSS"];
const EDITORS: StudentToolsSpecV1 = { version: 1, tools: [{ id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }] };
const box = (name: string) => screen.getByRole("checkbox", { name: new RegExp("^" + name) }) as HTMLInputElement;
const mount = (value: unknown, props: { training?: boolean; place?: "exam" | "book" } = {}) => {
  const onChange = vi.fn<(next: StudentToolsSpecV1 | undefined) => void>();
  const r = render(<StudentToolsEditor value={value} sections={[]} onChange={onChange} {...props} />);
  return { ...r, onChange, last: () => onChange.mock.calls.at(-1)?.[0] };
};
const exam = (activityType: string | undefined, studentTools: unknown) => ({
  title: "SQL", ...(activityType === "none" ? {} : { coverPage: { enabled: true, ...(activityType ? { activityType } : {}) } }),
  sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: [{ examQuestionId: "q1", type: "mcq", text: "سؤال", marks: 1, options: [{ text: "أ" }, { text: "ب" }], answer: "0" }] }],
  studentTools,
});

describe("the rule", () => {
  it("names exactly the three editors", () => {
    expect([...TRAINING_ONLY_TOOL_IDS]).toEqual(["sqlEditor", "xmlEditor", "webEditor"]);
    expect(STUDENT_TOOL_IDS.filter(isTrainingOnlyTool)).toEqual(["sqlEditor", "xmlEditor", "webEditor"]);
  });
  it("keeps them in a training and withholds them anywhere else", () => {
    const spec: StudentToolsSpecV1 = { version: 1, tools: [{ id: "sqlEditor" }, { id: "scratchPad", drawing: true }] };
    expect(studentToolsForContext(spec, "training")).toBe(spec);
    expect(studentToolsForContext(spec, "exam")).toEqual({ version: 1, tools: [{ id: "scratchPad", drawing: true }] });
    expect(studentToolsForContext(spec, "homework")).toEqual({ version: 1, tools: [{ id: "scratchPad", drawing: true }] });
    expect(studentToolsForContext(EDITORS, undefined)).toBeUndefined();
    const plain: StudentToolsSpecV1 = { version: 1, tools: [{ id: "scratchPad", drawing: true }] };
    expect(studentToolsForContext(plain, "exam")).toBe(plain);   // a spec without them is returned as it is
  });
});

describe("the Builder's «أدوات الطالب» panel", () => {
  it("in an exam or an ordinary assignment: shown, explained, and cannot be switched on", () => {
    const m = mount(undefined);
    for (const name of NAMES) expect(box(name).disabled, name).toBe(true);
    expect(box("آلة حاسبة").disabled).toBe(false);
    expect(screen.getByTestId("tool-training-only-sqlEditor").textContent).toBe("هذه الأداة للتدريبات فقط، ولا تُفعَّل في امتحان أو وظيفة. لتستعملها، اجعل نوع النشاط في الغلاف «تدريب».");
    expect(screen.getAllByText("للتدريبات فقط").length).toBe(3);
    fireEvent.click(box("محرّر SQL"));
    expect(m.onChange).not.toHaveBeenCalled();
  });
  it("in a training: they are switched on like any tool", () => {
    const m = mount(undefined, { training: true });
    for (const name of NAMES) expect(box(name).disabled, name).toBe(false);
    expect(screen.queryByTestId("tool-training-only-sqlEditor")).toBeNull();
    fireEvent.click(box("محرّر SQL"));
    expect(m.last()).toEqual({ version: 1, tools: [{ id: "sqlEditor" }] });
  });
  it("one that is already on (the exam was a training before) says it will not reach students, and can be switched off", () => {
    const m = mount({ version: 1, tools: [{ id: "sqlEditor" }] });
    expect(box("محرّر SQL").checked).toBe(true);
    expect(box("محرّر SQL").disabled).toBe(false);
    expect(screen.getByTestId("tool-training-only-sqlEditor").textContent).toContain("لن تظهر للطلاب في امتحان أو وظيفة");
    expect(screen.getByTestId("tool-training-only-sqlEditor").getAttribute("role")).toBe("note");
    fireEvent.click(box("محرّر SQL"));
    expect(m.last()).toBeUndefined();   // the last tool switched off removes the key
  });
  it("a course book's panel is not concerned: the three are offered", () => {
    const m = mount(undefined, { place: "book" });
    for (const name of NAMES) expect(box(name).disabled, name).toBe(false);
    expect(screen.queryByText("للتدريبات فقط")).toBeNull();
    fireEvent.click(box("محرّر XML"));
    expect(m.last()).toEqual({ version: 1, tools: [{ id: "xmlEditor" }] });
  });
});

describe("the quality gate and the teacher's preview", () => {
  const warnings = (e: unknown) => validateStructuredExam(e as never).filter(i => i.code === "STUDENT_TOOLS_TRAINING_ONLY");
  it("warns — never blocks — outside a training, with the tool's own name", () => {
    const w = warnings(exam("exam", EDITORS));
    expect(w.map(i => i.severity)).toEqual(["warning", "warning", "warning"]);
    NAMES.forEach((name, i) => expect(w[i].message).toBe("أدوات الطالب: «" + name + "» للتدريبات فقط، ولن تظهر للطلاب هنا. لتظهر، اجعل نوع النشاط في الغلاف «تدريب»."));
    expect(warnings(exam(undefined, EDITORS)).length).toBe(3);
    expect(warnings(exam("none", EDITORS)).length).toBe(3);
    expect(warnings(exam("training", EDITORS))).toEqual([]);
    expect(validateStructuredExam(exam("exam", EDITORS) as never).filter(i => i.severity === "error" && i.code.startsWith("STUDENT_TOOLS"))).toEqual([]);   // the tools never block
  });
  it("the names in the gate's message are the catalog's labels", () => {
    for (const id of TRAINING_ONLY_TOOL_IDS) expect(warnings(exam("exam", { version: 1, tools: [{ id }] }))[0].message).toContain("«" + studentToolCatalogEntry(id).label + "»");
  });
  it("the preview of the student copy withholds them as the server does", () => {
    const tools = (e: unknown) => (toSafePreviewExam(e as never) as { studentTools?: StudentToolsSpecV1 }).studentTools?.tools.map(t => t.id);
    const mixed = { version: 1, tools: [{ id: "sqlEditor" }, { id: "scratchPad", drawing: true }] };
    expect(tools(exam("training", mixed))).toEqual(["sqlEditor", "scratchPad"]);
    expect(tools(exam("exam", mixed))).toEqual(["scratchPad"]);
    expect(tools(exam(undefined, mixed))).toEqual(["scratchPad"]);
    expect(tools(exam("exam", EDITORS))).toBeUndefined();
  });
});

describe("the catalog tells the teacher", () => {
  it("each of the three says it is for trainings and books only", () => {
    for (const id of TRAINING_ONLY_TOOL_IDS) expect(studentToolCatalogEntry(id).answerRisk, id).toContain("للتدريبات والكتب فقط: الخادم لا يوصله للطلاب في امتحان أو وظيفة");
  });
});

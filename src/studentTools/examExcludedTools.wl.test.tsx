// @vitest-environment happy-dom
// WL-X (docs/enterprise-883589-web-languages-plan.md §15; owner decisions 2026-12-01) — the SQL, XML and HTML + CSS editors are NOT for an
// official exam, on the teacher's side. (The server's side — what a student is sent — is api/tests/student-tools-not-in-exams-wl.test.js.)
//   • the rule itself (studentToolsForContext) and the three ids it names;
//   • the Builder's «أدوات الطالب» panel: in an official exam the three tools are shown, explained and cannot be switched on; in a
//     training and in an ordinary assignment they can; one already on can always be switched off, and the panel says it will not
//     reach students; a course book's panel (BookToolsDialog) is not concerned; and the REAL Builder tells the panel which kind of
//     exam it is, from the cover;
//   • the quality gate warns (never blocks), with the tools' own names; the teacher's preview of the student copy withholds them
//     exactly as the server does;
//   • the catalog tells the teacher.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { useEffect, useRef } from "react";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";
import StudentToolsEditor from "./StudentToolsEditor";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import type { StructuredExam } from "../examTypes";
import { isExamExcludedTool, STUDENT_TOOL_IDS, studentToolsForContext, EXAM_EXCLUDED_TOOL_IDS, type StudentToolsSpecV1 } from "./studentToolsSpec";
import { studentToolCatalogEntry } from "./studentToolsCatalog";
import { validateStructuredExam } from "../examQuality";
import { toSafePreviewExam } from "../examPreviewModel";

afterEach(cleanup);
const NAMES = ["محرّر SQL", "محرّر XML", "محرّر HTML و CSS", "محرّر Regex", "محرّر زمن التشغيل"];
const EDITORS: StudentToolsSpecV1 = { version: 1, tools: [{ id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }, { id: "regexEditor" }, { id: "runtimeEditor" }] };
const box = (name: string) => screen.getByRole("checkbox", { name: new RegExp("^" + name) }) as HTMLInputElement;
const mount = (value: unknown, props: { officialExam?: boolean; place?: "exam" | "book" } = {}) => {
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
  it("names exactly the three editors, «محرّر Regex» (WL-R) and «محرّر زمن التشغيل» (RT1)", () => {
    expect([...EXAM_EXCLUDED_TOOL_IDS]).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "runtimeEditor"]);
    expect(STUDENT_TOOL_IDS.filter(isExamExcludedTool)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "runtimeEditor"]);
  });
  it("keeps them in a training and in an ordinary assignment, and withholds them anywhere else", () => {
    const spec: StudentToolsSpecV1 = { version: 1, tools: [{ id: "sqlEditor" }, { id: "scratchPad", drawing: true }] };
    expect(studentToolsForContext(spec, "training")).toBe(spec);
    expect(studentToolsForContext(spec, "homework")).toBe(spec);
    expect(studentToolsForContext(spec, "exam")).toEqual({ version: 1, tools: [{ id: "scratchPad", drawing: true }] });
    expect(studentToolsForContext(spec, "anything")).toEqual({ version: 1, tools: [{ id: "scratchPad", drawing: true }] });
    expect(studentToolsForContext(EDITORS, undefined)).toBeUndefined();
    const plain: StudentToolsSpecV1 = { version: 1, tools: [{ id: "scratchPad", drawing: true }] };
    expect(studentToolsForContext(plain, "exam")).toBe(plain);   // a spec without them is returned as it is
  });
});

describe("the Builder's «أدوات الطالب» panel", () => {
  it("in an official exam: shown, explained, and cannot be switched on", () => {
    const m = mount(undefined, { officialExam: true });
    for (const name of NAMES) expect(box(name).disabled, name).toBe(true);
    expect(box("آلة حاسبة").disabled).toBe(false);
    expect(screen.getByTestId("tool-not-in-exam-sqlEditor").textContent).toBe("هذه الأداة ليست للامتحانات، ولا تُفعَّل في امتحان رسمي. تُستعمل في التدريب والوظيفة: غيّر نوع النشاط في الغلاف إلى «تدريب».");
    expect(screen.getAllByText("ليست للامتحانات").length).toBe(5);
    fireEvent.click(box("محرّر SQL"));
    expect(m.onChange).not.toHaveBeenCalled();
  });
  it("in a training and in an ordinary assignment: they are switched on like any tool", () => {
    const m = mount(undefined);
    for (const name of NAMES) expect(box(name).disabled, name).toBe(false);
    expect(screen.queryByTestId("tool-not-in-exam-sqlEditor")).toBeNull();
    expect(screen.getAllByText("ليست للامتحانات").length).toBe(5);   // the badge is always there in an exam's panel: the teacher knows before changing the type
    fireEvent.click(box("محرّر SQL"));
    expect(m.last()).toEqual({ version: 1, tools: [{ id: "sqlEditor" }] });
  });
  it("one that is already on (the exam was a training before) says it will not reach students, and can be switched off", () => {
    const m = mount({ version: 1, tools: [{ id: "sqlEditor" }] }, { officialExam: true });
    expect(box("محرّر SQL").checked).toBe(true);
    expect(box("محرّر SQL").disabled).toBe(false);
    expect(screen.getByTestId("tool-not-in-exam-sqlEditor").textContent).toContain("لن تظهر للطلاب في هذا الامتحان");
    expect(screen.getByTestId("tool-not-in-exam-sqlEditor").getAttribute("role")).toBe("note");
    fireEvent.click(box("محرّر SQL"));
    expect(m.last()).toBeUndefined();   // the last tool switched off removes the key
  });
  it("a course book's panel is not concerned: the three are offered", () => {
    const m = mount(undefined, { place: "book", officialExam: true });
    for (const name of NAMES) expect(box(name).disabled, name).toBe(false);
    expect(screen.queryByText("ليست للامتحانات")).toBeNull();
    fireEvent.click(box("محرّر XML"));
    expect(m.last()).toEqual({ version: 1, tools: [{ id: "xmlEditor" }] });
  });
});

describe("the real Builder tells the panel which kind of exam it is", () => {
  function Host({ start }: { start: StructuredExam }) {
    const h = useStructuredExamHistory();
    const booted = useRef(false);
    useEffect(() => { if (!booted.current) { booted.current = true; h.open(start, "saved"); } }, [h, start]);
    if (!h.present) return null;
    return <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout="studio"
      saveState={examSaveState(h.history, false)} onSave={() => {}} />;
  }
  beforeEach(() => { window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia; });
  const setupStep = async (activityType: string | undefined) => {
    render(<Host start={{ examId: "E-WLX", status: "draft", ...exam(activityType, undefined) } as unknown as StructuredExam} />);
    await screen.findByRole("tree", { name: "الأقسام والأسئلة" });
    await act(async () => { fireEvent.click(document.querySelector('.st-topbar [data-step="setup"]')!); });
    await screen.findByRole("heading", { level: 2, name: "إعداد الامتحان" });
    await screen.findByRole("checkbox", { name: /^محرّر SQL/ });
  };
  it("a cover that says «امتحان»: the three cannot be switched on", async () => {
    await setupStep("exam");
    for (const name of NAMES) expect(box(name).disabled, name).toBe(true);
    expect(screen.getByTestId("tool-not-in-exam-sqlEditor")).not.toBeNull();
  });
  it("an ordinary assignment (no cover) and a training: they can", async () => {
    await setupStep("none");
    for (const name of NAMES) expect(box(name).disabled, name).toBe(false);
    cleanup();
    await setupStep("training");
    for (const name of NAMES) expect(box(name).disabled, name).toBe(false);
    expect(screen.queryByTestId("tool-not-in-exam-sqlEditor")).toBeNull();
  });
});

describe("the quality gate and the teacher's preview", () => {
  const warnings = (e: unknown) => validateStructuredExam(e as never).filter(i => i.code === "STUDENT_TOOLS_NOT_IN_EXAM");
  it("warns — never blocks — in an official exam, with the tool's own name", () => {
    const w = warnings(exam("exam", EDITORS));
    expect(w.map(i => i.severity)).toEqual(["warning", "warning", "warning", "warning", "warning"]);
    NAMES.forEach((name, i) => expect(w[i].message).toBe("أدوات الطالب: «" + name + "» ليست للامتحانات، ولن تظهر للطلاب في هذا الامتحان. تظهر في التدريب والوظيفة: غيّر نوع النشاط في الغلاف إلى «تدريب»."));
    expect(warnings(exam(undefined, EDITORS))).toEqual([]);    // an ordinary assignment: its cover names no type
    expect(warnings(exam("none", EDITORS))).toEqual([]);       // … or it has no cover
    expect(warnings(exam("training", EDITORS))).toEqual([]);
    expect(validateStructuredExam(exam("exam", EDITORS) as never).filter(i => i.severity === "error" && i.code.startsWith("STUDENT_TOOLS"))).toEqual([]);   // the tools never block
  });
  it("the names in the gate's message are the catalog's labels", () => {
    for (const id of EXAM_EXCLUDED_TOOL_IDS) expect(warnings(exam("exam", { version: 1, tools: [{ id }] }))[0].message).toContain("«" + studentToolCatalogEntry(id).label + "»");
  });
  it("the preview of the student copy withholds them as the server does", () => {
    const tools = (e: unknown) => (toSafePreviewExam(e as never) as { studentTools?: StudentToolsSpecV1 }).studentTools?.tools.map(t => t.id);
    const mixed = { version: 1, tools: [{ id: "sqlEditor" }, { id: "scratchPad", drawing: true }] };
    expect(tools(exam("training", mixed))).toEqual(["sqlEditor", "scratchPad"]);
    expect(tools(exam(undefined, mixed))).toEqual(["sqlEditor", "scratchPad"]);
    expect(tools(exam("none", mixed))).toEqual(["sqlEditor", "scratchPad"]);
    expect(tools(exam("exam", mixed))).toEqual(["scratchPad"]);
    expect(tools(exam("exam", EDITORS))).toBeUndefined();
  });
});

describe("the catalog tells the teacher", () => {
  it("each of the three says it is not for exams", () => {
    for (const id of EXAM_EXCLUDED_TOOL_IDS) expect(studentToolCatalogEntry(id).answerRisk, id).toContain("ليس للامتحانات: الخادم لا يوصله للطلاب في امتحان رسمي، ويوصله في التدريب والوظيفة والكتاب");
  });
});

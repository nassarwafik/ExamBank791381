// @vitest-environment happy-dom
/// <reference types="node" />
// DG19 «نقطة البداية في محرّر المخططات» (docs/enterprise-diagram-editor-design.md §32), over the REAL handlers (in-memory container):
//   • the names: the teacher page's list of templates is the editor's own (ids, projects, kinds' labels) and the server's closed list;
//   • the teacher: «نماذج المخططات» on an opened form lists its image questions (not a hidden one), saves a choice, clears it;
//   • the student: an image question with a start offers «ارسم في محرّر المخططات» (saving the form first); none without a start, on a
//     submitted form, or where image answers are off;
//   • the editor: opens the template on an empty sheet of its kind; never replaces a drawing already there (offers the templates);
//   • the attach panel: the question the student came from first.
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, act, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { TEMPLATES } from "../../studentTools/diagramTemplates";
import { kindSpec, type DiagramKind } from "../../studentTools/diagramCatalog";
import { serializeDraft } from "../../studentTools/diagramDoc";
import { exampleDoc } from "../../studentTools/diagramExamples";
import DiagramEditorTool from "../../studentTools/DiagramEditorTool";
import { diagramStartLabel, START_IDS, START_KINDS } from "./diagramStarts";
import ProjectExamFormControl from "../ProjectExamFormControl";
import StudentExamForm from "./StudentExamForm";
import DiagramAttachPanel from "./DiagramAttachPanel";

const nodeRequire = createRequire(import.meta.url);
const { handler: studentForm } = nodeRequire("../../../api/src/functions/student-project-exam-form.js");
const { handler: tracker } = nodeRequire("../../../api/src/functions/project-tracker.js");
const { getExamFormTemplate, getStorageNamespace } = nodeRequire("../../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../../api/tests/fixtures/memory-container.js");
const { TEMPLATE_IDS: SERVER_IDS } = nodeRequire("../../../api/src/lib/project-tracker/diagram-starts.js");

type Body = Record<string, unknown>;
type Question = { questionId: string; kind: string; prompt: string; images?: { min: number; max: number } };
type Section = { sectionId: string; title: string; questions: Question[] };
const CODE = "883589";
const NOW = "2026-11-29T00:00:00.000Z";
const SECTIONS = (getExamFormTemplate(CODE) as { sections: Section[] }).sections;
const IMAGES = SECTIONS.flatMap(s => s.questions).filter(q => q.kind === "image");
const ERD_Q = IMAGES.find(q => /ERD/.test(q.prompt))!;
const HIDE_Q = IMAGES.find(q => q !== ERD_Q)!;
const sectionOf = (q: Question) => SECTIONS.find(s => s.questions.includes(q))!;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function server() {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف c1", active: true, status: "active", studentIds: [], programCodes: [CODE], schoolYear: "2026", updatedAt: NOW, createdAt: NOW },
    "platform/users/s1.json": { userId: "s1", role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب s1", code: "Cs1" }
  });
  const audits: { action: string }[] = [];
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async (_c: unknown, ev: { action: string }) => { audits.push(ev); }, recordProjectMilestones: async () => {} };
  const studentDeps = { ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: "s1", sv: 1 }, student: ctx.getJson("platform/users/s1.json") }) };
  const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const call = async (method: string, url: string, body?: Body) => {
    const handle = url.startsWith("/api/student-project-exam-form") ? (req: unknown) => studentForm(req, studentDeps) : (req: unknown) => tracker(req, teacherDeps);
    return (await handle({ method, url: "https://x" + url, json: async () => body ?? {} })) as { status: number; jsonBody?: Body };
  };
  const posts: Body[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Body : undefined;
    if (method === "POST") posts.push(body!);
    const r = await call(method, String(input), body);
    return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody, text: async () => JSON.stringify(r.jsonBody), headers: new Headers() } as unknown as Response;
  }) as unknown as typeof fetch;
  const teacher = (action: string, extra: Body = {}) => call("POST", "/api/project-tracker", { projectCode: CODE, classId: "c1", action, ...extra });
  const classForm = () => ctx.getJson(getStorageNamespace(CODE).examFormClassName("c1")) as { diagramStarts?: Record<string, string> } | null;
  return { ctx, posts, audits, teacher, classForm, student: (body: Body) => call("POST", "/api/student-project-exam-form", { projectCode: CODE, ...body }) };
}
const settle = async (turns = 6) => { for (let i = 0; i < turns; i += 1) await act(async () => { await new Promise(resolve => { setTimeout(resolve, 12); }); }); };

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe("the names: the editor's own list, the server's closed list", () => {
  it("the same seventy ids as the editor's templates and the server; each kind named as in the editor's catalog", () => {
    expect([...START_IDS].sort()).toEqual(TEMPLATES.map(t => t.id).sort());
    expect([...START_IDS].sort()).toEqual([...SERVER_IDS].sort());
    for (const k of START_KINDS) expect(k.label, k.kind).toBe(kindSpec(k.kind as DiagramKind).label);
    expect(diagramStartLabel("library.erd")).toBe("نظام مكتبة — الكيانات والعلاقات (ERD)");
    for (const bad of ["library.mindmap", "museum.erd", "library", "", "library.erd.x"]) expect(diagramStartLabel(bad), bad).toBe("");
  });
});

describe("the teacher: «نماذج المخططات»", () => {
  it("not before the first open; then the class's image questions (a hidden one left out), a choice saved, then cleared", async () => {
    const s = server();
    const view = render(<ProjectExamFormControl token="t" projectCode={CODE} classId="c1" />);
    await screen.findByTestId("project-exam-form");
    await settle();
    expect(screen.queryByTestId("exam-form-diagram-starts-toggle")).toBeNull();
    // opened through the API, one image question hidden at the first open
    await s.teacher("examForm.open", { imageAnswers: true, hiddenQuestionIds: [HIDE_Q.questionId] });
    view.unmount();
    render(<ProjectExamFormControl token="t" projectCode={CODE} classId="c1" />);
    fireEvent.click(await screen.findByTestId("exam-form-diagram-starts-toggle"));
    const panel = await screen.findByTestId("exam-form-diagram-starts");
    await waitFor(() => expect(within(panel).queryByTestId("diagram-start-" + ERD_Q.questionId)).not.toBeNull());
    const offered = [...panel.querySelectorAll("select")].map(el => el.getAttribute("data-testid")!.replace("diagram-start-", ""));
    expect(offered).toEqual(IMAGES.filter(q => q !== HIDE_Q).map(q => q.questionId));
    const select = within(panel).getByTestId("diagram-start-" + ERD_Q.questionId) as HTMLSelectElement;
    expect(select.querySelectorAll("option")).toHaveLength(1 + 70);
    expect(select.value).toBe("");
    const save = within(panel).getByTestId("diagram-starts-save") as HTMLButtonElement;
    expect(save.disabled, "nothing to save yet").toBe(true);
    fireEvent.change(select, { target: { value: "library.erd" } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(s.classForm()?.diagramStarts).toEqual({ [ERD_Q.questionId]: "library.erd" }));
    expect(s.posts.at(-1)).toEqual({ projectCode: CODE, action: "examForm.diagramStarts", classId: "c1", starts: { [ERD_Q.questionId]: "library.erd" } });
    await waitFor(() => expect(panel.textContent).toContain("حُفظت نماذج المخططات"));
    // closed, the button counts the choice; opened again, the panel starts from what the class holds
    fireEvent.click(screen.getByTestId("exam-form-diagram-starts-toggle"));
    expect(screen.getByTestId("exam-form-diagram-starts-toggle").textContent).toBe("نماذج المخططات (1)");
    fireEvent.click(screen.getByTestId("exam-form-diagram-starts-toggle"));
    const again = await screen.findByTestId("exam-form-diagram-starts");
    await waitFor(() => expect((within(again).getByTestId("diagram-start-" + ERD_Q.questionId) as HTMLSelectElement).value).toBe("library.erd"));
    fireEvent.change(within(again).getByTestId("diagram-start-" + ERD_Q.questionId), { target: { value: "" } });
    fireEvent.click(within(again).getByTestId("diagram-starts-save"));
    await waitFor(() => expect(s.classForm()?.diagramStarts).toBeUndefined());
    await waitFor(() => expect(screen.getByTestId("exam-form-diagram-starts").textContent).toContain("أُزيلت نماذج المخططات"));
    expect(s.audits.filter(a => a.action === "project.exam_form.diagram_starts")).toHaveLength(2);
  });
  it("a read-only class: not offered", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    render(<ProjectExamFormControl token="t" projectCode={CODE} classId="c1" readOnly />);
    await screen.findByTestId("project-exam-form");
    await settle();
    expect(screen.queryByTestId("exam-form-diagram-starts-toggle")).toBeNull();
  });
});

describe("the student: «ارسم في محرّر المخططات»", () => {
  const goTo = async (q: Question) => {
    await screen.findByRole("navigation", { name: "أقسام الاستمارة" });
    fireEvent.click(within(screen.getByRole("navigation", { name: "أقسام الاستمارة" })).getByRole("button", { name: new RegExp(escape(sectionOf(q).title)) }));
    await waitFor(() => expect(document.querySelector('[data-question="' + q.questionId + '"]')).not.toBeNull());
    return document.querySelector('[data-question="' + q.questionId + '"]') as HTMLElement;
  };
  it("offered where the teacher chose a template, naming it; the form's edits are saved, then the editor is asked to open it", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    await s.teacher("examForm.diagramStarts", { starts: { [ERD_Q.questionId]: "store.erd" } });
    const onDraw = vi.fn();
    render(<StudentExamForm token="st" projectCode={CODE} onClose={() => {}} saveDelayMs={5} onDrawDiagram={onDraw} />);
    const box = await goTo(ERD_Q);
    const draw = within(box).getByTestId("exam-form-draw-" + ERD_Q.questionId + "-store.erd");
    expect(box.textContent).toContain("متجر إلكتروني — الكيانات والعلاقات (ERD)");
    // another image question with no start: no button
    const other = await goTo(IMAGES.find(q => q !== ERD_Q && sectionOf(q) !== sectionOf(ERD_Q))!);
    expect(within(other).queryByTestId("exam-form-draw-diagram")).toBeNull();
    const back = await goTo(ERD_Q);
    fireEvent.click(within(back).getByTestId("exam-form-draw-" + ERD_Q.questionId + "-store.erd"));
    await waitFor(() => expect(onDraw).toHaveBeenCalledWith(ERD_Q.questionId, "store.erd"));
    expect(draw).toBeTruthy();
  });
  it("what the student just typed is saved before the editor opens (no autosave pause to wait for)", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    await s.teacher("examForm.diagramStarts", { starts: { [ERD_Q.questionId]: "store.erd" } });
    const TEXT_Q = sectionOf(ERD_Q).questions.find(q => q.kind === "shortText" || q.kind === "paragraph")!;
    const order: string[] = [];
    const onDraw = vi.fn(() => { order.push("draw"); });
    render(<StudentExamForm token="st" projectCode={CODE} onClose={() => {}} saveDelayMs={60_000} onDrawDiagram={onDraw} />);
    const box = await goTo(ERD_Q);
    const field = document.querySelector('[data-question="' + TEXT_Q.questionId + '"]')!.querySelector("textarea, input") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "جدول الطلاب يرتبط بجدول الصفوف" } });
    const before = s.posts.length;
    fireEvent.click(within(box).getByTestId("exam-form-draw-" + ERD_Q.questionId + "-store.erd"));
    await waitFor(() => expect(onDraw).toHaveBeenCalled());
    const saves = s.posts.slice(before).filter(p => p.action === "saveDraft");
    expect(saves).toHaveLength(1);
    expect(JSON.stringify(saves[0])).toContain("جدول الطلاب يرتبط بجدول الصفوف");
    const stored = s.ctx.getJson(getStorageNamespace(CODE).examFormAnswersName("c1", "s1")) as { answers: Record<string, { text?: string }> };
    expect(stored.answers[TEXT_Q.questionId].text).toBe("جدول الطلاب يرتبط بجدول الصفوف");
  });
  it("not offered on a submitted form, nor where the page gives no way to draw", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    await s.teacher("examForm.diagramStarts", { starts: { [ERD_Q.questionId]: "store.erd" } });
    // no onDrawDiagram (e.g. a read-only project page): no button
    const first = render(<StudentExamForm token="st" projectCode={CODE} onClose={() => {}} saveDelayMs={5} />);
    expect(within(await goTo(ERD_Q)).queryByTestId("exam-form-draw-diagram")).toBeNull();
    first.unmount();
    // the form submitted (written directly as the server would): read-only
    const ns = getStorageNamespace(CODE);
    s.ctx.setJson(ns.examFormAnswersName("c1", "s1"), { schemaVersion: 1, projectCode: CODE, classId: "c1", studentId: "s1", formVersion: 1, status: "submitted", answers: {}, revision: 3, submittedAt: NOW, updatedAt: NOW });
    render(<StudentExamForm token="st" projectCode={CODE} onClose={() => {}} saveDelayMs={5} onDrawDiagram={() => {}} />);
    expect(within(await goTo(ERD_Q)).queryByTestId("exam-form-draw-diagram")).toBeNull();
  });
});

describe("the editor: the teacher's template as the start", () => {
  const kindIs = () => (screen.getByTestId("diagram-kind") as HTMLSelectElement).value;
  const names = () => [...screen.getByTestId("diagram-canvas").querySelectorAll("[data-node]")].length;
  it("an empty sheet of its kind: the template opens there, and says whose choice it is", async () => {
    render(<DiagramEditorTool draftKey="dg19" startTemplate={{ id: "store.erd", seq: 1 }} />);
    await settle(2);
    expect(kindIs()).toBe("erd");
    expect(names()).toBe(TEMPLATES.find(t => t.id === "store.erd")!.build().nodes.length);
    expect(screen.getByTestId("diagram-editor").textContent).toContain("الذي اختاره معلمك");
  });
  it("a drawing already on that sheet is never replaced: it stays, and the templates are offered", async () => {
    const mine = exampleDoc("erd");
    localStorage.setItem("dg19", serializeDraft({ current: "useCase", docs: { erd: mine } }));
    render(<DiagramEditorTool draftKey="dg19" startTemplate={{ id: "store.erd", seq: 1 }} />);
    await settle(2);
    expect(kindIs()).toBe("erd");
    expect(names()).toBe(mine.nodes.length);
    expect(screen.queryByTestId("diagram-templates-panel")).not.toBeNull();
    expect(screen.getByTestId("diagram-editor").textContent).toContain("فبقي كما هو");
  });
  it("once per hand-over: the same number again opens nothing more; an unknown id says so and changes nothing", async () => {
    const view = render(<DiagramEditorTool draftKey="dg19" startTemplate={{ id: "store.erd", seq: 1 }} />);
    await settle(2);
    fireEvent.click(screen.getByRole("button", { name: "مسح" }));
    await settle(1);
    view.rerender(<DiagramEditorTool draftKey="dg19" startTemplate={{ id: "store.erd", seq: 1 }} />);
    await settle(1);
    expect(names()).toBe(0);
    view.rerender(<DiagramEditorTool draftKey="dg19" startTemplate={{ id: "museum.erd", seq: 2 }} />);
    await settle(1);
    expect(names()).toBe(0);
    expect(screen.getByTestId("diagram-editor").textContent).toContain("غير متاح");
  });
});

describe("the attach panel: the question the student came from, first", () => {
  it("listed first and marked; the others follow in the form's order", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    const last = IMAGES[IMAGES.length - 1];
    render(<DiagramAttachPanel token="st" projectCode={CODE} picture={new Blob(["x"], { type: "image/png" })} title="مخطط" onClose={() => {}} preferQuestionId={last.questionId} />);
    const list = await screen.findByTestId("diagram-attach-questions");
    const ids = [...list.querySelectorAll("button")].map(b => b.getAttribute("data-testid")!.replace("diagram-attach-to-", ""));
    expect(ids[0]).toBe(last.questionId);
    expect(ids.slice(1)).toEqual(IMAGES.filter(q => q !== last).map(q => q.questionId));
    expect(within(list.querySelector("li")!).getByTestId("diagram-attach-from").textContent).toContain("جئت منه");
    expect(list.querySelectorAll('[data-testid="diagram-attach-from"]')).toHaveLength(1);
  });
});

// @vitest-environment happy-dom
/// <reference types="node" />
// DG20 (docs/enterprise-diagram-editor-design.md §33), over the REAL handlers (in-memory container), project 899373 whose form asks
// «أرفق صورة مخطط ERD وصورة مخطط DFD من كتابك»:
//   • the teacher: up to three templates for one question (a new choice appears after each one, none after the third); a template
//     already chosen is not offered again; each choice shows its template drawn small (loaded lazily); removing one moves the next up;
//     saved as a list in that order, read back the same;
//   • the student: one button per template, named by its diagram, each opening its own.
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, act, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { TEMPLATES } from "../../studentTools/diagramTemplates";
import { diagramStartLabel, startIds } from "./diagramStarts";
import ProjectExamFormControl from "../ProjectExamFormControl";
import StudentExamForm from "./StudentExamForm";

const nodeRequire = createRequire(import.meta.url);
const { handler: studentForm } = nodeRequire("../../../api/src/functions/student-project-exam-form.js");
const { handler: tracker } = nodeRequire("../../../api/src/functions/project-tracker.js");
const { getExamFormTemplate, getStorageNamespace } = nodeRequire("../../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../../api/tests/fixtures/memory-container.js");

type Body = Record<string, unknown>;
type Question = { questionId: string; kind: string; prompt: string };
type Section = { sectionId: string; title: string; questions: Question[] };
const CODE = "899373";
const NOW = "2026-11-29T00:00:00.000Z";
const SECTIONS = (getExamFormTemplate(CODE) as { sections: Section[] }).sections;
const TWO = SECTIONS.flatMap(s => s.questions).find(q => q.kind === "image" && /ERD/.test(q.prompt) && /DFD/.test(q.prompt))!;
const sectionOf = (q: Question) => SECTIONS.find(s => s.questions.includes(q))!;
const nodesOf = (id: string) => TEMPLATES.find(t => t.id === id)!.build().nodes.length;

function server() {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف c1", active: true, status: "active", studentIds: [], programCodes: [CODE], schoolYear: "2026", updatedAt: NOW, createdAt: NOW },
    "platform/users/s1.json": { userId: "s1", role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب s1", code: "Cs1" }
  });
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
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
  const classForm = () => ctx.getJson(getStorageNamespace(CODE).examFormClassName("c1")) as { diagramStarts?: Record<string, string | string[]> } | null;
  return { posts, teacher, classForm };
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe("DG20 — the teacher: up to three templates for one question, each shown", () => {
  it("a new choice after each one, none after the third; no repeat offered; previews drawn; removing moves the next up; saved in order", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    render(<ProjectExamFormControl token="t" projectCode={CODE} classId="c1" />);
    fireEvent.click(await screen.findByTestId("exam-form-diagram-starts-toggle"));
    const panel = await screen.findByTestId("exam-form-diagram-starts");
    const q = TWO.questionId;
    const sel = (n: number) => within(panel).queryByTestId("diagram-start-" + q + (n > 1 ? "-" + n : "")) as HTMLSelectElement | null;
    await waitFor(() => expect(sel(1)).not.toBeNull());
    expect(sel(2), "no second choice before a first").toBeNull();
    fireEvent.change(sel(1)!, { target: { value: "school.erd" } });
    await waitFor(() => expect(sel(2)).not.toBeNull());
    // the chosen one is not offered again
    expect([...sel(2)!.querySelectorAll("option")].map(o => o.value)).not.toContain("school.erd");
    expect(sel(2)!.querySelectorAll("option")).toHaveLength(1 + 69);
    fireEvent.change(sel(2)!, { target: { value: "school.dfd" } });
    fireEvent.change(sel(3)!, { target: { value: "school.dsd" } });
    await waitFor(() => expect(sel(3)!.value).toBe("school.dsd"));
    expect(sel(4), "at most three").toBeNull();
    // each choice drawn small (lazy), with every component of its template
    for (const id of ["school.erd", "school.dfd", "school.dsd"]) {
      const preview = await within(panel).findByTestId("diagram-start-preview-" + id, {}, { timeout: 4000 });
      expect(preview.getAttribute("aria-hidden")).toBe("true");
      expect(preview.querySelectorAll("[data-node]")).toHaveLength(nodesOf(id));
    }
    // removing the first moves the others up
    fireEvent.change(sel(1)!, { target: { value: "" } });
    await waitFor(() => expect(sel(1)!.value).toBe("school.dfd"));
    expect(sel(2)!.value).toBe("school.dsd");
    expect(sel(3)!.value).toBe("");
    fireEvent.change(sel(3)!, { target: { value: "school.erd" } });
    fireEvent.click(within(panel).getByTestId("diagram-starts-save"));
    await waitFor(() => expect(s.classForm()?.diagramStarts).toEqual({ [q]: ["school.dfd", "school.dsd", "school.erd"] }));
    expect(s.posts.at(-1)!.starts).toEqual({ [q]: ["school.dfd", "school.dsd", "school.erd"] });
    // opened again: the three choices as saved
    fireEvent.click(screen.getByTestId("exam-form-diagram-starts-toggle"));
    fireEvent.click(screen.getByTestId("exam-form-diagram-starts-toggle"));
    const again = await screen.findByTestId("exam-form-diagram-starts");
    await waitFor(() => expect((within(again).getByTestId("diagram-start-" + q + "-3") as HTMLSelectElement).value).toBe("school.erd"));
    expect((within(again).getByTestId("diagram-start-" + q) as HTMLSelectElement).value).toBe("school.dfd");
  });
  it("one template is sent as one id (the DG19 shape)", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    render(<ProjectExamFormControl token="t" projectCode={CODE} classId="c1" />);
    fireEvent.click(await screen.findByTestId("exam-form-diagram-starts-toggle"));
    const panel = await screen.findByTestId("exam-form-diagram-starts");
    const first = await within(panel).findByTestId("diagram-start-" + TWO.questionId);
    fireEvent.change(first, { target: { value: "hotel.erd" } });
    fireEvent.click(within(panel).getByTestId("diagram-starts-save"));
    await waitFor(() => expect(s.classForm()?.diagramStarts).toEqual({ [TWO.questionId]: "hotel.erd" }));
    expect(s.posts.at(-1)!.starts).toEqual({ [TWO.questionId]: "hotel.erd" });
  });
});

describe("DG20 — the student: one button per template", () => {
  it("named by its diagram, each opening its own; the hint names the project once", async () => {
    const s = server();
    await s.teacher("examForm.open", { imageAnswers: true });
    await s.teacher("examForm.diagramStarts", { starts: { [TWO.questionId]: ["school.erd", "school.dfd"] } });
    const onDraw = vi.fn();
    render(<StudentExamForm token="st" projectCode={CODE} onClose={() => {}} saveDelayMs={5} onDrawDiagram={onDraw} />);
    await screen.findByRole("navigation", { name: "أقسام الاستمارة" });
    fireEvent.click(within(screen.getByRole("navigation", { name: "أقسام الاستمارة" })).getByRole("button", { name: new RegExp(sectionOf(TWO).title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }));
    const box = await waitFor(() => { const el = document.querySelector('[data-question="' + TWO.questionId + '"]') as HTMLElement | null; expect(el).not.toBeNull(); return el!; });
    const draw = within(box).getByTestId("exam-form-draw-diagram");
    const buttons = [...draw.querySelectorAll("button")];
    expect(buttons.map(b => b.textContent)).toEqual(["ارسم: الكيانات والعلاقات (ERD)", "ارسم: تدفّق البيانات (DFD)"]);
    expect(draw.textContent).toContain("(نظام مدرسة)");
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(onDraw).toHaveBeenCalledWith(TWO.questionId, "school.dfd"));
    await act(async () => {});
  });
  it("the names agree with the server's lists", () => {
    expect(startIds(["a", "b"])).toEqual(["a", "b"]);
    expect(startIds("a")).toEqual(["a"]);
    expect(startIds(undefined)).toEqual([]);
    expect(diagramStartLabel("school.dfd")).toBe("نظام مدرسة — تدفّق البيانات (DFD)");
  });
});

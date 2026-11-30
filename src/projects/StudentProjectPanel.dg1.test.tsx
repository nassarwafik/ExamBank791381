// @vitest-environment happy-dom
// DG1 (docs/enterprise-diagram-editor-design.md) — «مخططات المشروع» on the student's project page: a card under the project's own
// cards opens «محرّر المخططات» in place of the project view (its own lazy chunk), and «العودة إلى المشروع» brings the project back.
// Opening it sends nothing: the only request is the page's own project read.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import StudentProjectPanel from "./StudentProjectPanel";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

const STAGES = [{ stageId: "BK01", track: "book", groupId: "g1", title: "بداية الكتاب", order: 1, weight: 1, required: true, active: true }];
const PROJECT = {
  projectCode: "899373", title: "مشروع 899373", tracks: [{ trackId: "book", title: "الكتاب" }],
  summary: { studentId: "s1", displayName: "ليان", code: "P1", overallProgress: 0, trackProgress: { book: 0 }, counts: { not_started: 1, in_progress: 0, ready_for_review: 0, approved: 0 },
    readyForReviewCount: 0, complete: false, updatedAt: "2026-03-01T10:00:00.000Z", stale: false },
  stages: STAGES, groups: [{ groupId: "g1", track: "book", title: "الفصل الأول", order: 1 }], progress: {}, nextStages: { book: STAGES[0] }
};

describe("DG1 — the project page offers the diagram editor", () => {
  it("the card opens the editor in place of the project; «العودة إلى المشروع» returns; nothing more is requested", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [PROJECT] }) }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    render(<StudentProjectPanel token="t" contributions={[]} />);
    const open = await screen.findByTestId("open-diagram-editor");
    expect(open.closest(".eb-sp-diagrams-card")!.textContent).toMatch(/UML و ERD و DSD و DFD/);
    const reads = fetchMock.mock.calls.length;
    fireEvent.click(open);
    expect(await screen.findByTestId("diagram-editor", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId("project-diagrams").textContent).toMatch(/مخططات المشروع/);
    expect(screen.queryByText("بداية الكتاب")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /العودة إلى المشروع/ }));
    expect(await screen.findByTestId("open-diagram-editor")).toBeTruthy();
    expect(fetchMock.mock.calls.length).toBe(reads);
  });
});

describe("DG8 — «أرفق بالاستمارة» in the project's editor", () => {
  const FORM = { title: "استمارة المشروع", state: "open", status: "draft", started: true, answered: 0, total: 5 };
  const openEditor = async (project: object, readOnly = false) => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [project], ...(readOnly ? { readOnly: true } : {}) }) })) as unknown as typeof fetch;
    render(<StudentProjectPanel token="t" contributions={[]} />);
    fireEvent.click(await screen.findByTestId("open-diagram-editor"));
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
  };
  it("offered when the project has a form; the button waits for a drawing", async () => {
    await openEditor({ ...PROJECT, examForm: FORM });
    const attach = screen.getByTestId("diagram-attach") as HTMLButtonElement;
    expect(attach.textContent).toBe("أرفق بالاستمارة");
    expect(attach.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("diagram-example"));
    expect((screen.getByTestId("diagram-attach") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId("diagram-attach-panel")).toBeNull();
  });
  it("not offered for a project without a form, nor on a read-only (archived) page", async () => {
    await openEditor(PROJECT);
    expect(screen.queryByTestId("diagram-attach")).toBeNull();
    cleanup();
    await openEditor({ ...PROJECT, examForm: FORM }, true);
    expect(screen.queryByTestId("diagram-attach")).toBeNull();
  });
});

// DG19 (docs/enterprise-diagram-editor-design.md §32) — from an image question of the form whose teacher chose a template, to the
// editor opened on it, to the attach panel offering that question first. The form is served by the REAL handler (in-memory).
describe("DG19 — «ارسم في محرّر المخططات»: the form, the editor on the teacher's template, back to the same question", () => {
  it("the editor opens on the template; «أرفق بالاستمارة» offers the question the student came from first", async () => {
    const { createRequire } = await import("node:module");
    const nodeRequire = createRequire(import.meta.url);
    const { handler: studentForm } = nodeRequire("../../api/src/functions/student-project-exam-form.js");
    const { handler: tracker } = nodeRequire("../../api/src/functions/project-tracker.js");
    const { getExamFormTemplate } = nodeRequire("../../api/src/lib/project-tracker/registry.js");
    const { createMemoryContainer } = nodeRequire("../../api/tests/fixtures/memory-container.js");
    const { TEMPLATES } = await import("../studentTools/diagramTemplates");
    const NOW = "2026-11-29T00:00:00.000Z";
    const FORM = { title: "استمارة المشروع", state: "open", status: "draft", started: false, answered: 0, total: 5 };
    const ctx = createMemoryContainer({
      "platform/classes/c1.json": { classId: "c1", name: "صف c1", active: true, status: "active", studentIds: [], programCodes: ["899373"], schoolYear: "2026", updatedAt: NOW, createdAt: NOW },
      "platform/users/s1.json": { userId: "s1", role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب s1", code: "Cs1" }
    });
    const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
    const studentDeps = { ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: "s1", sv: 1 }, student: ctx.getJson("platform/users/s1.json") }) };
    const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
    const teacher = (body: object) => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: "899373", classId: "c1", ...body }) }, teacherDeps);
    // 899373: «أرفق صورة مخطط ERD وصورة مخطط DFD من كتابك»
    const sections = (getExamFormTemplate("899373") as { sections: { title: string; questions: { questionId: string; kind: string; prompt: string }[] }[] }).sections;
    const section = sections.find(s => s.questions.some(q => q.kind === "image" && /ERD/.test(q.prompt)))!;
    const q = section.questions.find(x => x.kind === "image" && /ERD/.test(x.prompt))!;
    await teacher({ action: "examForm.open", imageAnswers: true });
    await teacher({ action: "examForm.diagramStarts", starts: { [q.questionId]: "school.erd" } });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/student-project-exam-form")) {
        const r = await studentForm({ method: init?.method || "GET", url: "https://x" + url, json: async () => (init?.body ? JSON.parse(String(init.body)) : {}) }, studentDeps) as { status: number; jsonBody: object };
        return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [{ ...PROJECT, examForm: FORM }] }) } as unknown as Response;
    }) as unknown as typeof fetch;
    render(<StudentProjectPanel token="t" contributions={[]} />);
    fireEvent.click(within(await screen.findByTestId("exam-form-card")).getByRole("button"));
    await screen.findByRole("navigation", { name: "أقسام الاستمارة" });
    fireEvent.click(within(screen.getByRole("navigation", { name: "أقسام الاستمارة" })).getByRole("button", { name: new RegExp(section.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }));
    fireEvent.click(await screen.findByTestId("exam-form-draw-" + q.questionId + "-school.erd"));
    // the editor, on the school's ERD (the teacher's choice), on the ERD sheet
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
    await waitFor(() => expect((screen.getByTestId("diagram-kind") as HTMLSelectElement).value).toBe("erd"));
    expect(screen.getByTestId("diagram-canvas").querySelectorAll("[data-node]")).toHaveLength(TEMPLATES.find(t => t.id === "school.erd")!.build().nodes.length);
    // «أرفق بالاستمارة» (the picture is a stand-in: happy-dom has no canvas) — the question it came from, first and marked
    vi.spyOn(await import("../studentTools/diagramExport"), "diagramPng").mockResolvedValue(new Blob(["x"], { type: "image/png" }));
    fireEvent.click(screen.getByTestId("diagram-attach"));
    const list = await screen.findByTestId("diagram-attach-questions", {}, { timeout: 4000 });
    expect(list.querySelector("button")!.getAttribute("data-testid")).toBe("diagram-attach-to-" + q.questionId);
    expect(within(list).getByTestId("diagram-attach-from")).toBeTruthy();
  });
});

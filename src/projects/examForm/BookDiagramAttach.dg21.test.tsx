// @vitest-environment happy-dom
/// <reference types="node" />
// DG21 (docs/enterprise-diagram-editor-design.md §34) — «أرفق بالاستمارة» from the course BOOK's diagram editor:
//   • the tool bar: offered in a STUDENT's book (the book's bar with the student's session) only — not without a session (a teacher's
//     reader), and never on an exam page even when a session is passed;
//   • the panel: the student's projects with a form (from the student's own project read); one → the project page's attach panel at
//     once; several → the student picks one; none, an archived class or a failed read say so; the picture then reaches the chosen
//     project's form through the REAL handler (in-memory container).
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, act, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import StudentToolDock from "../../studentTools/StudentToolDock";
import { courseStudentTools } from "../../studentTools/courseTools";
import BookDiagramAttach, { formProjectsOf } from "./BookDiagramAttach";

const nodeRequire = createRequire(import.meta.url);
const { handler: studentForm } = nodeRequire("../../../api/src/functions/student-project-exam-form.js");
const { handler: tracker } = nodeRequire("../../../api/src/functions/project-tracker.js");
const { getExamFormTemplate } = nodeRequire("../../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../../api/tests/fixtures/memory-container.js");

type Body = Record<string, unknown>;
const NOW = "2026-11-29T00:00:00.000Z";
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const FORM = (state = "open") => ({ title: "استمارة امتحان المشروع", state, status: "draft", started: false, answered: 0, total: 5 });

/** The student's project read (a stand-in with the summary shape) and the REAL exam-form handler for the attach panel. */
function server(projects: unknown[], extra: Body = {}) {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف c1", active: true, status: "active", studentIds: [], programCodes: ["899373", "883589"], schoolYear: "2026", updatedAt: NOW, createdAt: NOW },
    "platform/users/s1.json": { userId: "s1", role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب s1", code: "Cs1" }
  });
  const common = { container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
  const studentDeps = { ...common, requireActiveStudentSession: async () => ({ ok: true, container: ctx.container, user: { sub: "s1", sv: 1 }, student: ctx.getJson("platform/users/s1.json") }) };
  const teacherDeps = { ...common, requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }) };
  const reads: string[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = init?.method || "GET";
    reads.push(method + " " + url.split("?")[0]);
    if (url.startsWith("/api/student-project-tracker")) {
      if (extra.fail) return { ok: false, status: 503, json: async () => ({ ok: false }) } as unknown as Response;
      return { ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, projects, ...(extra.readOnly ? { readOnly: true } : {}) }) } as unknown as Response;
    }
    const body = init?.body ? JSON.parse(String(init.body)) as Body : undefined;
    const r = await studentForm({ method, url: "https://x" + url, json: async () => body ?? {} }, studentDeps) as { status: number; jsonBody?: Body };
    return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as unknown as Response;
  }) as unknown as typeof fetch;
  const open = (code: string) => tracker({ method: "POST", url: "https://x/api/project-tracker", json: async () => ({ projectCode: code, classId: "c1", action: "examForm.open", imageAnswers: true }) }, teacherDeps);
  return { reads, open };
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe("the tool bar: a student's book only", () => {
  const openEditor = async (props: { labHandoff?: boolean; formAttachToken?: string }) => {
    render(<StudentToolDock studentTools={courseStudentTools("899371")} {...props} />);
    await click(screen.getByTestId("student-tools-button"));
    await click(screen.getByRole("button", { name: "محرّر المخططات" }));
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
  };
  it("the book's bar with the student's session: «أرفق بالاستمارة» offered", async () => {
    server([]);
    await openEditor({ labHandoff: true, formAttachToken: "st" });
    expect(screen.getByTestId("diagram-attach").textContent).toBe("أرفق بالاستمارة");
  });
  it("a teacher's reader (no session passed): not offered", async () => {
    await openEditor({ labHandoff: true });
    expect(screen.queryByTestId("diagram-attach")).toBeNull();
  });
  it("an exam page (not the book's bar), even with a session: not offered", async () => {
    await openEditor({ formAttachToken: "st" });
    expect(screen.queryByTestId("diagram-attach")).toBeNull();
  });
  it("drawn, then attached: the panel opens above the editor and reads the student's projects", async () => {
    const s = server([{ projectCode: "899373", title: "مشروع Access", examForm: FORM() }]);
    await s.open("899373");
    await openEditor({ labHandoff: true, formAttachToken: "st" });
    await click(screen.getByTestId("diagram-example"));
    vi.spyOn(await import("../../studentTools/diagramExport"), "diagramPng").mockResolvedValue(new Blob(["x"], { type: "image/png" }));
    await click(screen.getByTestId("diagram-attach"));
    // one project with a form: the project page's own attach panel at once (no project to pick)
    const panel = await screen.findByTestId("diagram-attach-panel", {}, { timeout: 4000 });
    expect(s.reads).toContain("GET /api/student-project-tracker");
    expect(screen.queryByTestId("book-diagram-attach-projects")).toBeNull();
    // above the editor, inside the tool's panel
    const tool = screen.getByTestId("tool-panel-diagramEditor");
    expect(tool.contains(panel)).toBe(true);
    expect(panel.compareDocumentPosition(screen.getByTestId("diagram-editor")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("the panel", () => {
  const picture = new Blob(["x"], { type: "image/png" });
  it("the projects with a form, in their order; anything malformed left out", () => {
    expect(formProjectsOf({ projects: [
      { projectCode: "899373", title: "Access", examForm: FORM() },
      { projectCode: "883589", title: "ويب" },
      { projectCode: "794589", examForm: FORM("closed") },
      { projectCode: "12", examForm: FORM() }, null, "x", { title: "بلا رمز", examForm: FORM() },
    ] })).toEqual([
      { projectCode: "899373", title: "Access", formTitle: "استمارة امتحان المشروع", state: "open" },
      { projectCode: "794589", title: "مشروع 794589", formTitle: "استمارة امتحان المشروع", state: "closed" },
    ]);
    for (const junk of [null, undefined, "x", {}, { projects: "x" }]) expect(formProjectsOf(junk)).toEqual([]);
  });
  it("no project with a form: says so, and sends nothing more", async () => {
    const s = server([{ projectCode: "883589", title: "ويب" }]);
    render(<BookDiagramAttach token="st" picture={picture} title="مخطط" onClose={() => {}} />);
    expect((await screen.findByTestId("book-diagram-attach-none")).textContent).toContain("لا استمارة مشروع لك الآن");
    expect(s.reads).toEqual(["GET /api/student-project-tracker"]);
  });
  it("an archived class, a failed read: say so", async () => {
    server([{ projectCode: "899373", title: "Access", examForm: FORM() }], { readOnly: true });
    const a = render(<BookDiagramAttach token="st" picture={picture} title="مخطط" onClose={() => {}} />);
    expect((await screen.findByTestId("book-diagram-attach-none")).textContent).toContain("مؤرشف");
    a.unmount();
    server([], { fail: true });
    render(<BookDiagramAttach token="st" picture={picture} title="مخطط" onClose={() => {}} />);
    expect(await screen.findByTestId("book-diagram-attach-failed")).toBeTruthy();
  });
  it("several: the student picks the project; the picture reaches that project's form (the real handler)", async () => {
    const s = server([{ projectCode: "883589", title: "مشروع الويب", examForm: FORM() }, { projectCode: "899373", title: "مشروع Access", examForm: FORM() }]);
    await s.open("883589"); await s.open("899373");
    render(<BookDiagramAttach token="st" picture={picture} title="مخطط الكيانات" onClose={() => {}} />);
    const projects = await screen.findByTestId("book-diagram-attach-projects");
    expect([...projects.querySelectorAll("button")].map(b => b.textContent)).toEqual(["مشروع الويب", "مشروع Access"]);
    expect(screen.queryByTestId("diagram-attach-panel"), "nothing until a project is picked").toBeNull();
    await click(within(projects).getByTestId("book-diagram-attach-project-899373"));
    const list = await screen.findByTestId("diagram-attach-questions", {}, { timeout: 4000 });
    // the picked project's form, not the other's: a question only 899373 has is listed, one only 883589 has is not
    const images = (code: string) => (getExamFormTemplate(code) as { sections: { questions: { questionId: string; kind: string }[] }[] }).sections.flatMap(x => x.questions).filter(q => q.kind === "image").map(q => q.questionId);
    const mine = images("899373"), other = images("883589");
    const onlyMine = mine.find(id => !other.includes(id))!, onlyOther = other.find(id => !mine.includes(id))!;
    expect(within(list).queryByTestId("diagram-attach-to-" + onlyMine)).not.toBeNull();
    expect(within(list).queryByTestId("diagram-attach-to-" + onlyOther)).toBeNull();
    expect(s.reads.some(r => r.includes("student-project-exam-form"))).toBe(true);
    await waitFor(() => expect(within(projects).getByTestId("book-diagram-attach-project-899373").getAttribute("aria-pressed")).toBe("true"));
  });
});

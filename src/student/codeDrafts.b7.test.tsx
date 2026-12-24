// @vitest-environment happy-dom
// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — a student's code in a course book's editors on a shared device: «محرر C#»
// (its draft and «أمثلتي»), «محرّر زمن التشغيل», «محرّر SQL», «محرّر XML», «محرّر HTML و CSS» and «محرّر Regex» (the B6 record's §7
// finding). Through the REAL student Reader (StudentReader → the book's tool bar), the REAL shell's sign-out and the REAL teacher Reader.
// Only APIs that existed before B7 are used, so the file also runs against the baseline (fail-first). Synthetic ids and code only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import StudentReader from "./StudentReader";
import StudentShell from "../shell/StudentShell";
import LearningReaderWithTraining from "../learning/training/LearningReaderWithTraining";
import StudentToolDock from "../studentTools/StudentToolDock";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import type { ProgressClient } from "../learning/progress/progressClient";

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const SID_A = "student-a", SID_B = "student-b";
const TOKEN_A = tokenFor(SID_A), TOKEN_B = tokenFor(SID_B);
const CS_BOOK = "899371", RT_BOOK = "899271d", WEB_BOOK = "883589w";
// The device-wide names before B7 (CE5 / WL / RT1): the TEACHER's book since B7
const DEVICE = { csharp: "eb.csharpEditor.draft.v1:" + CS_BOOK, sql: "eb.sqlEditor.draft.v1", xml: "eb.xmlEditor.draft.v1", web: "eb.webEditor.draft.v1",
  regex: "eb.regexEditor.draft.v1", runtime: "eb.runtimeEditor.draft.v1" } as const;
const SLOW = { timeout: 8000 }, T = 30000;
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const progress: ProgressClient = { get: async () => null, visit: async () => true };
function stubFetch() {
  globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
}

/** The REAL student Reader of a book; `studentId` omitted = no readable student. */
async function studentBook(courseId: string, token: string, studentId?: string) {
  stubFetch();
  render(<StudentReader courseId={courseId} allowedModuleIds={[courseId + "-m01"]} token={token} onExit={vi.fn()} progressClient={progress}
    {...(studentId !== undefined ? { studentId } : {})} />);
  await screen.findByTestId("student-tools-button", {}, SLOW);
}
/** The REAL teacher Reader (library / preview) of the same book. */
async function teacherBook(courseId: string) {
  stubFetch();
  render(<LearningReaderWithTraining courseId={courseId} onExit={vi.fn()} exitLabel="العودة" client={null} actor="teacher" />);
  await screen.findByTestId("student-tools-button", {}, SLOW);
}

type Editor = "csharp" | "runtime" | "sql" | "xml" | "web" | "regex";
const TOOL: Record<Editor, { id: string; name: string; book: string }> = {
  csharp: { id: "csharpEditor", name: "محرر C#", book: CS_BOOK }, runtime: { id: "runtimeEditor", name: "محرّر زمن التشغيل", book: RT_BOOK },
  sql: { id: "sqlEditor", name: "محرّر SQL", book: WEB_BOOK }, xml: { id: "xmlEditor", name: "محرّر XML", book: WEB_BOOK },
  web: { id: "webEditor", name: "محرّر HTML و CSS", book: WEB_BOOK }, regex: { id: "regexEditor", name: "محرّر Regex", book: WEB_BOOK },
};
const panel = (e: Editor) => screen.getByTestId("tool-panel-" + TOOL[e].id);
async function openTool(e: Editor) {
  await click(await screen.findByTestId("student-tools-button", {}, SLOW));
  await click(screen.getByRole("button", { name: TOOL[e].name }));
  await waitFor(() => expect(field(e)).not.toBeNull(), SLOW);
  await tick();
}
/** The editor's main text: the C# program, the runtime code, the SQL / XML / HTML text, the regex pattern. */
function field(e: Editor): HTMLTextAreaElement | HTMLInputElement | null {
  const p = screen.queryByTestId("tool-panel-" + TOOL[e].id);
  if (!p) return null;
  if (e === "csharp") return within(p).queryByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement | null;
  if (e === "regex") return p.querySelector("input.weblab-regex-input");
  return p.querySelector("textarea");
}
const secret = (who: string, e: Editor) => who + "-SECRET-" + e;
async function write(e: Editor, text: string) {
  await act(async () => { fireEvent.change(field(e)!, { target: { value: text } }); });
  await tick(600);                                   // past the C# editor's pause before it writes its draft
}
const shown = (e: Editor) => field(e)!.value;
const storedText = () => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n");
/** C# «أمثلتي»: saves the program as `name`. */
async function keepExample(name: string) {
  const p = panel("csharp");
  const files = within(p).queryByTestId("csharp-files") as HTMLDetailsElement | null;
  if (files && !files.open) { files.open = true; await tick(); }
  fireEvent.change(within(p).getByRole("textbox", { name: "اسم البرنامج" }), { target: { value: name } });
  await click(within(p).getByRole("button", { name: "احفظ في «أمثلتي»" }));
}
const exampleNames = () => Array.from(panel("csharp").querySelectorAll("[data-testid=csharp-examples] .stt-cs-example-name")).map(n => n.textContent);

// ── the shell ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
/** Signs out in the REAL shell; when asked, answers «الخروج وحذفها». */
async function signOut(token: string) {
  sessionStorage.setItem("examBankBuilderToken", token);
  globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
  const onLogout = vi.fn();
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  fireEvent.click(logoutButton());
  await tick(50);
  const leave = screen.queryByRole("button", { name: "الخروج وحذفها" });
  if (leave) fireEvent.click(leave);
  await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
  cleanup();
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setEditorEngineLoader(null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); setEditorEngineLoader(undefined); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B7 — a student's code in the book's editors is theirs only (A writes; B on the same device)", () => {
  for (const e of ["csharp", "runtime", "sql", "xml", "web", "regex"] as const) {
    it(`${TOOL[e].name}: B opens it without A's code; A again: A's code`, async () => {
      await studentBook(TOOL[e].book, TOKEN_A, SID_A);
      await openTool(e);
      await write(e, secret("A", e));
      expect(shown(e)).toBe(secret("A", e));
      cleanup();
      await studentBook(TOOL[e].book, TOKEN_B, SID_B);
      await openTool(e);
      expect(shown(e)).not.toContain("A-SECRET");
      cleanup();
      await studentBook(TOOL[e].book, TOKEN_A, SID_A);
      await openTool(e);
      expect(shown(e)).toBe(secret("A", e));
    }, T);
  }

  it("«محرر C#» «أمثلتي»: A's named programs are never listed for B", async () => {
    await studentBook(CS_BOOK, TOKEN_A, SID_A);
    await openTool("csharp");
    await write("csharp", secret("A", "csharp"));
    await keepExample("برنامج أ");
    expect(exampleNames()).toEqual(["برنامج أ"]);
    cleanup();
    await studentBook(CS_BOOK, TOKEN_B, SID_B);
    await openTool("csharp");
    expect(exampleNames()).toEqual([]);
  }, T);
});

describe("B7 — the student's own sign-out removes their code; the device-wide drafts are never opened for a student", () => {
  it("A's «الخروج وحذفها» leaves none of A's code on the device (every editor)", async () => {
    await studentBook(CS_BOOK, TOKEN_A, SID_A);
    await openTool("csharp"); await write("csharp", secret("A", "csharp"));
    await keepExample("برنامج أ");
    cleanup();
    await studentBook(RT_BOOK, TOKEN_A, SID_A);
    await openTool("runtime"); await write("runtime", secret("A", "runtime"));
    cleanup();
    await studentBook(WEB_BOOK, TOKEN_A, SID_A);
    for (const e of ["sql", "xml", "web", "regex"] as const) { await openTool(e); await write(e, secret("A", e)); }
    cleanup();
    expect(storedText()).toContain("A-SECRET");
    await signOut(TOKEN_A);
    expect(storedText()).not.toContain("A-SECRET");
    expect(storedText()).not.toContain("برنامج أ");
  }, T);

  it("a C# change made a moment before the sign-out is never written after it (the page closes right after)", async () => {
    sessionStorage.setItem("examBankBuilderToken", TOKEN_A);
    stubFetch();
    const onLogout = vi.fn();
    render(<StudentShell studentName="طالب تجريبي" sessionToken={TOKEN_A} onLogout={onLogout}>
      <StudentReader courseId={CS_BOOK} allowedModuleIds={[CS_BOOK + "-m01"]} token={TOKEN_A} onExit={vi.fn()} progressClient={progress} studentId={SID_A} />
    </StudentShell>);
    await screen.findByTestId("student-tools-button", {}, SLOW);
    await openTool("csharp");
    await act(async () => { fireEvent.change(field("csharp")!, { target: { value: secret("A", "csharp") } }); });   // within the pause
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
    fireEvent.click(logoutButton());
    await tick(50);
    const leave = screen.queryByRole("button", { name: "الخروج وحذفها" });
    if (leave) fireEvent.click(leave);
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    cleanup();                                                                          // the portal unmounts at the sign-out
    await tick(600);
    expect(storedText()).not.toContain("A-SECRET");
  }, T);

  it("the teacher's device-wide drafts are never opened in a student's book, and stay as they were", async () => {
    for (const [e, key] of Object.entries(DEVICE)) {
      localStorage.setItem(key, e === "csharp" ? JSON.stringify({ v: 1, source: "TEACHER-csharp", stdin: "" })
        : e === "web" ? JSON.stringify({ html: "TEACHER-web", css: "" }) : e === "regex" ? JSON.stringify({ pattern: "TEACHER-regex", accept: "", reject: "" })
          : JSON.stringify("TEACHER-" + e));
    }
    const before = storedText();
    for (const e of ["csharp", "runtime"] as const) { await studentBook(TOOL[e].book, TOKEN_A, SID_A); await openTool(e); expect(shown(e)).not.toContain("TEACHER"); cleanup(); }
    await studentBook(WEB_BOOK, TOKEN_A, SID_A);
    for (const e of ["sql", "xml", "web", "regex"] as const) { await openTool(e); expect(shown(e)).not.toContain("TEACHER"); }
    cleanup();
    await signOut(TOKEN_A);
    for (const key of Object.values(DEVICE)) expect(before).toContain(key + "=" + localStorage.getItem(key));
  }, T);

  it("no readable student: the book's editors keep no code at all", async () => {
    for (const e of ["csharp", "runtime"] as const) { await studentBook(TOOL[e].book, TOKEN_A); await openTool(e); await write(e, secret("A", e)); cleanup(); }
    await studentBook(WEB_BOOK, TOKEN_A);
    for (const e of ["sql", "xml", "web", "regex"] as const) { await openTool(e); await write(e, secret("A", e)); }
    cleanup();
    expect(storedText()).not.toContain("A-SECRET");
  }, T);
});

describe("B7 — pins: the teacher's book and an exam", () => {
  it("PIN: the teacher's book keeps its code under the device-wide names, as before (CE5 / WL / RT1)", async () => {
    for (const e of ["csharp", "runtime"] as const) { await teacherBook(TOOL[e].book); await openTool(e); await write(e, secret("T", e)); cleanup(); }
    await teacherBook(WEB_BOOK);
    for (const e of ["sql", "xml", "web", "regex"] as const) { await openTool(e); await write(e, secret("T", e)); }
    cleanup();
    for (const [e, key] of Object.entries(DEVICE) as [Editor, string][]) expect(localStorage.getItem(key) ?? "").toContain(secret("T", e));
  }, T);

  it("PIN: an exam's tool bar (no book) keeps and reads no code, whatever the device holds", async () => {
    localStorage.setItem(DEVICE.csharp, JSON.stringify({ v: 1, source: "TEACHER-csharp", stdin: "" }));
    const before = storedText();
    render(<StudentToolDock studentTools={{ version: 1, tools: [{ id: "csharpEditor", allowRun: false }] }} />);
    await openTool("csharp");
    expect(shown("csharp")).not.toContain("TEACHER");
    await write("csharp", secret("A", "csharp"));
    cleanup();
    expect(storedText()).toBe(before);
  }, T);
});

// @vitest-environment happy-dom
// B4 (docs/enterprise-student-device-data-b4.md; owner decision O7 of B3) — the PROJECT diagram draft on a shared device, through the
// project page and the student's own sign-out. Only APIs that existed before B4 are used, so the file also runs against the baseline
// (fail-first). Synthetic ids only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, type RenderResult } from "@testing-library/react";
import StudentProjectPanel from "./StudentProjectPanel";
import StudentShell from "../shell/StudentShell";
import DiagramEditorTool from "../studentTools/DiagramEditorTool";
import { clearCopiesAtSignOut, SIGN_OUT_DIAGRAM_TEXT, SIGN_OUT_MARKS_LINE, SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT } from "../student/exam/sharedDevice";
import { deviceDataOwner, solvedMarkKey } from "../student/deviceData";

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const TOKEN_A = tokenFor("student-a"), TOKEN_B = tokenFor("student-b");
const BOOK_DRAFT = "eb.diagramEditor.draft.v1";   // the books' tool bar draft (per device, CE5 §6-2)
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const STAGES = [{ stageId: "BK01", track: "book", groupId: "g1", title: "بداية الكتاب", order: 1, weight: 1, required: true, active: true }];
const project = (code: string) => ({
  projectCode: code, title: "مشروع " + code, tracks: [{ trackId: "book", title: "الكتاب" }],
  summary: { studentId: "x", displayName: "طالب", code: "P1", overallProgress: 0, trackProgress: { book: 0 }, counts: { not_started: 1, in_progress: 0, ready_for_review: 0, approved: 0 },
    readyForReviewCount: 0, complete: false, updatedAt: "2026-03-01T10:00:00.000Z", stale: false },
  stages: STAGES, groups: [{ groupId: "g1", track: "book", title: "الفصل الأول", order: 1 }], progress: {}, nextStages: { book: STAGES[0] },
});
const nodes = () => screen.getByTestId("diagram-canvas").querySelectorAll("[data-node]").length;

/** The student `token` opens the diagram editor of project `code` on this device. */
async function openEditor(token: string, code = "899373") {
  globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [project(code)] }) })) as unknown as typeof fetch;
  render(<StudentProjectPanel token={token} contributions={[]} />);
  fireEvent.click(await screen.findByTestId("open-diagram-editor"));
  await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
  await tick();
}
/** Adds one component, waits for the draft to be written, and leaves the page (another student comes next). */
async function drawAndLeave() {
  fireEvent.click(screen.getByTestId("diagram-add-actor"));
  await tick(600);
  expect(nodes()).toBe(1);
  cleanup();
}
const storedText = () => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n");
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
function shellAs(token: string, onLogout = vi.fn()) {
  sessionStorage.setItem("examBankBuilderToken", token);
  globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  return onLogout;
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe("B4 — the project diagram draft belongs to its student and project", () => {
  it("A draws in a project's editor; B on the same device opens the same project's editor: empty; A again: A's drawing", async () => {
    await openEditor(TOKEN_A);
    await drawAndLeave();
    await openEditor(TOKEN_B);
    expect(nodes()).toBe(0);
    cleanup();
    await openEditor(TOKEN_A);
    expect(nodes()).toBe(1);
  });

  it("A's drawing in one project is not opened in A's other project", async () => {
    await openEditor(TOKEN_A, "899373");
    await drawAndLeave();
    await openEditor(TOKEN_A, "794589");
    expect(nodes()).toBe(0);
  });

  it("the books' device-wide draft (the project page used it before B4) is never opened in a project's editor, and stays for the book", async () => {
    render(<DiagramEditorTool draftKey={BOOK_DRAFT} />);                       // drawn in a book's tool bar (or a project page before B4)
    await drawAndLeave();
    const book = localStorage.getItem(BOOK_DRAFT);
    expect(book).toMatch(/tadris\.diagram\.draft/);
    await openEditor(TOKEN_B);
    expect(nodes()).toBe(0);
    await tick(600);
    expect(localStorage.getItem(BOOK_DRAFT)).toBe(book);
  });

  it("an unreadable session keeps no diagram draft on the device", async () => {
    await openEditor("not-a-token");
    fireEvent.click(screen.getByTestId("diagram-add-actor"));
    await tick(600);
    expect(nodes()).toBe(1);
    expect(Object.keys(localStorage).filter(k => /diagram/i.test(k))).toEqual([]);
  });

  it("the session changes while A's editor is open (same tab): B never gets A's editor or drawing", async () => {
    await openEditor(TOKEN_A);
    await drawAndLeave();
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [project("899373")] }) })) as unknown as typeof fetch;
    const r = render(<StudentProjectPanel token={TOKEN_A} contributions={[]} />);
    fireEvent.click(await screen.findByTestId("open-diagram-editor"));
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
    await tick();
    expect(nodes()).toBe(1);
    r.rerender(<StudentProjectPanel token={TOKEN_B} contributions={[]} />);
    await waitFor(() => expect(screen.queryByTestId("diagram-editor")).toBeNull());   // the project view closes for the new session
    fireEvent.click(await screen.findByTestId("open-diagram-editor"));
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
    await tick(600);
    expect(nodes()).toBe(0);
  });

  it("PIN: nothing written names the student or the project", async () => {
    await openEditor(TOKEN_A);
    await drawAndLeave();
    expect(storedText()).not.toMatch(/student-a|899373/);
  });
});

describe("B4 — the student's own sign-out and their project diagram drafts", () => {
  it("A with a drawing: the sign-out asks first; «البقاء» keeps it; «الخروج وحذفها» removes A's draft only — B's stays", async () => {
    await openEditor(TOKEN_B);
    await drawAndLeave();
    await openEditor(TOKEN_A);
    await drawAndLeave();
    const onLogout = shellAs(TOKEN_A);
    fireEvent.click(logoutButton());
    expect(await screen.findByText(/مسودة مخطط مشروع لك/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(screen.queryByText(/مسودة مخطط مشروع لك/)).toBeNull());
    expect(onLogout).not.toHaveBeenCalled();
    fireEvent.click(logoutButton());
    fireEvent.click(await screen.findByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    cleanup();
    await openEditor(TOKEN_A);
    expect(nodes()).toBe(0);
    cleanup();
    await openEditor(TOKEN_B);
    expect(nodes()).toBe(1);
  });

  it("A opened the editor and drew nothing: the sign-out asks nothing and leaves no diagram draft of A's", async () => {
    await openEditor(TOKEN_A);
    await tick(600);
    cleanup();
    const onLogout = shellAs(TOKEN_A);
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(Object.keys(localStorage).filter(k => /diagram/i.test(k))).toEqual([]);
  });
});

// Review Fix 1 of B4 — R5: the question names the buttons the student sees; R1: the editor writes its draft 0.4 s after a change, so
// a drawing made just before the sign-out (or before the editor closes) was dropped without a question.
const projectDiagramKeys = () => Object.keys(localStorage).filter(k => k.startsWith("eb.projectDiagram.draft."));
const drawnIn = (k: string) => /"nodes":\[\{/.test(localStorage.getItem(k) || "");
/** The shell around the project page, as the portal renders it; the sign-out unmounts the page (the portal's onLogout). */
async function pageWithShell(token: string) {
  globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [project("899373")] }) })) as unknown as typeof fetch;
  sessionStorage.setItem("examBankBuilderToken", token);
  const view: { r?: RenderResult } = {};
  const onLogout = vi.fn(() => view.r?.unmount());
  view.r = render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><StudentProjectPanel token={token} contributions={[]} /></StudentShell>);
  fireEvent.click(await screen.findByTestId("open-diagram-editor"));
  await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
  await tick(600);                                                            // the editor's own first write is done
  return onLogout;
}

describe("B4 Review Fix 1 — the sign-out's words and a drawing made a moment before", () => {
  it("R5: the question names the project page's button and the editor's «المزيد» → save-to-file button, as the student sees them", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [project("899373")] }) })) as unknown as typeof fetch;
    render(<StudentProjectPanel token={TOKEN_A} contributions={[]} />);
    const open = (await screen.findByTestId("open-diagram-editor")).textContent!.trim();
    fireEvent.click(screen.getByTestId("open-diagram-editor"));
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
    const save = screen.getByTestId("diagram-save-file");
    const more = save.closest("details")!.querySelector("summary")!.textContent!.trim();
    for (const text of [SIGN_OUT_DIAGRAM_TEXT, SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT]) {
      expect(text).toContain("«" + open + "»");
      expect(text).toContain("«" + more + "»");
      expect(text).toContain("«" + save.textContent!.trim() + "»");
    }
    expect(SIGN_OUT_DIAGRAM_TEXT).not.toContain("«مخططات المشروع»");             // the editor's heading, not a button
  });

  it("R1: a first component drawn just before the sign-out is asked about; «البقاء» keeps it; «الخروج وحذفها» leaves nothing, then or later", async () => {
    const onLogout = await pageWithShell(TOKEN_A);
    fireEvent.click(screen.getByTestId("diagram-add-actor"));                   // within the editor's 0.4 s: not yet written
    fireEvent.click(logoutButton());
    expect(await screen.findByText(/مسودة مخطط مشروع لك/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(screen.queryByText(/مسودة مخطط مشروع لك/)).toBeNull());
    expect(onLogout).not.toHaveBeenCalled();
    expect(projectDiagramKeys().filter(drawnIn)).toHaveLength(1);              // written, and kept
    fireEvent.click(screen.getByTestId("diagram-add-actor"));                   // another one, again within 0.4 s
    fireEvent.click(logoutButton());
    fireEvent.click(await screen.findByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(projectDiagramKeys()).toEqual([]);
    await tick(1000);                                                           // nothing of A's lands after the clean-up
    expect(projectDiagramKeys()).toEqual([]);
  });

  it("R1: a change still unwritten when the sign-out cleans up is dropped — never written after it, even as the page closes", async () => {
    await openEditor(TOKEN_A);
    await tick(600);
    fireEvent.click(screen.getByTestId("diagram-add-actor"));
    clearCopiesAtSignOut(TOKEN_A);
    cleanup();                                                                  // the portal closes the page
    await tick(1000);
    expect(projectDiagramKeys()).toEqual([]);
  });

  it("R1: closing the editor within 0.4 s of a change keeps the change", async () => {
    await openEditor(TOKEN_A);
    await tick(600);
    fireEvent.click(screen.getByTestId("diagram-add-actor"));
    fireEvent.click(screen.getByRole("button", { name: /العودة إلى المشروع/ }));
    await waitFor(() => expect(screen.queryByTestId("diagram-editor")).toBeNull());
    fireEvent.click(await screen.findByTestId("open-diagram-editor"));
    await screen.findByTestId("diagram-editor", {}, { timeout: 4000 });
    await tick();
    expect(nodes()).toBe(1);
  });

  it("owner decision B4-Q3: the dialog adds one line about the «✓ حُلَّ» marks when A has some, and none when A has none", async () => {
    localStorage.setItem(solvedMarkKey(deviceDataOwner("student-a"), "899371", "c02-p-q3"), "1");
    let onLogout = await pageWithShell(TOKEN_A);
    fireEvent.click(screen.getByTestId("diagram-add-actor"));
    fireEvent.click(logoutButton());
    const message = await screen.findByText(/مسودة مخطط مشروع لك/);
    expect(message.textContent).toBe(SIGN_OUT_DIAGRAM_TEXT + " " + SIGN_OUT_MARKS_LINE);
    expect(message.closest("[role=dialog]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(Object.keys(localStorage).filter(k => k.startsWith("eb.learning.solved."))).toEqual([]);
    cleanup();
    onLogout = await pageWithShell(TOKEN_A);                                    // A again, no marks left
    fireEvent.click(screen.getByTestId("diagram-add-actor"));
    fireEvent.click(logoutButton());
    expect((await screen.findByText(/مسودة مخطط مشروع لك/)).textContent).toBe(SIGN_OUT_DIAGRAM_TEXT);
    expect(screen.queryByText(/علامات «✓ حُلَّ»/)).toBeNull();
  });

  it("PIN: a book's tool bar draft (CE5) is unchanged — a change closed within 0.4 s is not written, as before B4", async () => {
    const r = render(<DiagramEditorTool draftKey={BOOK_DRAFT} />);
    await tick(600);
    const before = localStorage.getItem(BOOK_DRAFT);
    fireEvent.click(screen.getByTestId("diagram-add-actor"));
    r.unmount();
    await tick(600);
    expect(localStorage.getItem(BOOK_DRAFT)).toBe(before);
  });
});

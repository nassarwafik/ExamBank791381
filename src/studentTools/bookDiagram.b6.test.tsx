// @vitest-environment happy-dom
// B6 (docs/enterprise-student-book-drafts-b6.md) — the book tool bar's «محرّر المخططات» draft (StudentToolDock, the student Reader's
// wrapper), an exam's tool bar, the teacher's book, and the sign-out's question about a book drawing and «ابنِ الشبكة» networks through
// the REAL shell, with the labels the student sees. Synthetic ids.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import DiagramEditorTool from "./DiagramEditorTool";
import StudentShell from "../shell/StudentShell";
import LearningReaderWithTraining from "../learning/training/LearningReaderWithTraining";
import NetworkBuildActivity from "../learning/lab/NetworkBuildActivity";
import type { LearningActivityProps } from "../learning/activities/engine";
import { bookDiagramDraftKey, deviceDataOwner, networkBuildDraftKeyOf, solvedMarkKey, BOOK_DIAGRAM_DRAFT_KEY } from "../student/deviceData";
import {
  BOOK_TOOLS_BUTTON, DIAGRAM_EDITOR_TOOL, DIAGRAM_MORE_MENU, DIAGRAM_SAVE_FILE_BUTTON, NETWORK_BUILD_EXERCISES, SIGN_OUT_BOOK_DIAGRAM_TEXT, SIGN_OUT_MARKS_LINE,
  SIGN_OUT_NETWORK_BUILD_LINE, SIGN_OUT_NETWORK_BUILD_TEXT,
} from "../student/exam/sharedDevice";

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const OA = deviceDataOwner("student-a"), OB = deviceDataOwner("student-b");
const KEY_A = bookDiagramDraftKey("student-a"), KEY_B = bookDiagramDraftKey("student-b");
const TOOLS = { version: 1, tools: [{ id: "networkLab" }, { id: "diagramEditor" }] };
const SLOW = { timeout: 8000 };
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const drawings = new Map<number, string>();
/** A diagram draft of `n` components exactly as the editor writes it (made once with the REAL editor, then reused). */
async function drawing(n = 1): Promise<string> {
  if (!drawings.has(n)) {
    const r = render(<DiagramEditorTool draftKey="seed" />);
    for (let i = 0; i < n; i++) fireEvent.click(screen.getByTestId("diagram-add-actor"));
    await tick(600);
    r.unmount();
    drawings.set(n, localStorage.getItem("seed")!);
    localStorage.removeItem("seed");
  }
  return drawings.get(n)!;
}
const nodes = () => screen.getByTestId("diagram-canvas").querySelectorAll("[data-node]").length;
const stored = (key: string) => (JSON.parse(localStorage.getItem(key) || "null") as { docs?: { useCase?: { nodes?: unknown[] } } } | null)?.docs?.useCase?.nodes?.length ?? null;
async function openEditor() {
  await click(await screen.findByTestId("student-tools-button", {}, SLOW));
  await click(screen.getByRole("button", { name: "محرّر المخططات" }));
  await screen.findByTestId("diagram-editor", {}, SLOW);
  await tick();
}
const addActor = () => fireEvent.click(screen.getByTestId("diagram-add-actor"));
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B6 — the book tool bar's diagram draft", () => {
  it("a student's owner: the editor keeps the drawing under the student's own name and never opens or changes the device-wide draft", async () => {
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, (await drawing(3)));
    render(<StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={OA} />);
    await openEditor();
    expect(nodes()).toBe(0);
    addActor();
    await tick(600);
    expect(stored(KEY_A)).toBe(1);
    expect(localStorage.getItem(BOOK_DIAGRAM_DRAFT_KEY)).toBe((await drawing(3)));
  });
  it("\"\" (no readable student) or anything that is not an opaque owner: no draft kept, none read — not even the device-wide one", { timeout: 30000 }, async () => {
    for (const owner of ["", "student-a"]) {
      localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, (await drawing(3)));
      localStorage.setItem(KEY_A, (await drawing(2)));
      const { unmount } = render(<StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={owner} />);
      await openEditor();
      expect(nodes()).toBe(0);
      addActor();
      await tick(600);
      unmount();
      expect(Object.keys(localStorage).sort()).toEqual([BOOK_DIAGRAM_DRAFT_KEY, KEY_A].sort());
      expect(localStorage.getItem(BOOK_DIAGRAM_DRAFT_KEY)).toBe((await drawing(3)));
      expect(localStorage.getItem(KEY_A)).toBe((await drawing(2)));
      localStorage.clear();
    }
  });
  it("PIN: no owner (the teacher's book): the device-wide draft, as before B6 — and a change closed within 0.4 s is not kept (CE5)", async () => {
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, (await drawing(2)));
    const r = render(<StudentToolDock studentTools={TOOLS} labHandoff />);
    await openEditor();
    expect(nodes()).toBe(2);
    addActor();
    await tick(600);
    expect(stored(BOOK_DIAGRAM_DRAFT_KEY)).toBe(3);
    addActor();
    r.unmount();
    await tick(600);
    expect(stored(BOOK_DIAGRAM_DRAFT_KEY)).toBe(3);
    expect(Object.keys(localStorage)).toEqual([BOOK_DIAGRAM_DRAFT_KEY]);
  });
  it("a student's own draft is kept like a project's: a change closed within 0.4 s is written when the editor closes", async () => {
    const r = render(<StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={OA} />);
    await openEditor();
    addActor();
    await tick(600);
    addActor();
    r.unmount();
    expect(stored(KEY_A)).toBe(2);
    await tick(600);
    expect(Object.keys(localStorage)).toEqual([KEY_A]);
  });
  it("an exam's tool bar (no book) keeps and reads no diagram draft, whatever owner it is given, and a changed owner never reaches it", { timeout: 30000 }, async () => {
    for (const owner of [OA, undefined, ""]) {
      localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, (await drawing(3)));
      localStorage.setItem(KEY_A, (await drawing(2)));
      const { unmount, rerender } = render(<StudentToolDock studentTools={TOOLS} {...(owner === undefined ? {} : { bookDraftOwner: owner })} />);
      await openEditor();
      expect(nodes()).toBe(0);
      addActor();
      await tick(600);
      rerender(<StudentToolDock studentTools={TOOLS} bookDraftOwner={OB} />);
      await tick(600);
      expect(nodes()).toBe(1);                                                 // not remounted, nothing read
      unmount();
      await tick(600);
      expect(Object.keys(localStorage).sort()).toEqual([BOOK_DIAGRAM_DRAFT_KEY, KEY_A].sort());
      expect(localStorage.getItem(BOOK_DIAGRAM_DRAFT_KEY)).toBe((await drawing(3)));
      expect(localStorage.getItem(KEY_A)).toBe((await drawing(2)));
      localStorage.clear();
    }
  });
  it("the owner changes while the editor is open (another student, same tab): the editor reopens with that student's draft, never carrying A's", async () => {
    localStorage.setItem(KEY_B, (await drawing(1)));
    const r = render(<StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={OA} />);
    await openEditor();
    addActor(); addActor();
    await tick(600);
    r.rerender(<StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={OB} />);
    await tick();
    expect(nodes()).toBe(1);
    addActor();
    await tick(600);
    expect(stored(KEY_B)).toBe(2);
    expect(stored(KEY_A)).toBe(2);
  });
});

describe("B6 — the student Reader's wrapper never hands a student the device-wide diagram draft", () => {
  const reader = (props: object) => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
    return render(<LearningReaderWithTraining courseId="791381" onExit={vi.fn()} exitLabel="العودة" client={null} {...props as { actor: "student" }} />);
  };
  it("a student session without an owner keeps and reads none", async () => {
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, (await drawing(3)));
    reader({ actor: "student" });
    await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
    await openEditor();
    expect(nodes()).toBe(0);
    addActor();
    await tick(600);
    expect(Object.keys(localStorage)).toEqual([BOOK_DIAGRAM_DRAFT_KEY]);
  }, 30000);
  it("a student session with its owner keeps the drawing there", async () => {
    reader({ actor: "student", bookDraftOwner: OA });
    await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
    await openEditor();
    addActor();
    await tick(600);
    expect(Object.keys(localStorage)).toEqual([KEY_A]);
  }, 30000);
  it("PIN: a teacher session keeps the device-wide draft, whatever owner a host passes", async () => {
    reader({ actor: "teacher", bookDraftOwner: OA });
    await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
    await openEditor();
    addActor();
    await tick(600);
    expect(Object.keys(localStorage)).toEqual([BOOK_DIAGRAM_DRAFT_KEY]);
  }, 30000);
});

describe("B6 — the sign-out asks first about a book drawing and «ابنِ الشبكة» networks", () => {
  function shellAs(token: string, page: React.ReactNode = <p>x</p>) {
    sessionStorage.setItem("examBankBuilderToken", token);
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
    const onLogout = vi.fn();
    const r = render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}>{page}</StudentShell>);
    return { onLogout, ...r };
  }
  it("the question names the labels the student sees: the tool bar's button, the editor in its menu, «المزيد» → its save-to-file button", async () => {
    render(<StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={OA} />);
    const tools = screen.getByRole("button", { name: BOOK_TOOLS_BUTTON });
    expect(tools).toBe(screen.getByTestId("student-tools-button"));
    await click(tools);
    await click(screen.getByRole("button", { name: DIAGRAM_EDITOR_TOOL }));
    const editor = await screen.findByTestId("diagram-editor", {}, SLOW);
    expect(within(editor).getByText(DIAGRAM_MORE_MENU, { selector: "summary" })).toBeTruthy();
    expect(within(editor).getByRole("button", { name: DIAGRAM_SAVE_FILE_BUTTON })).toBe(within(editor).getByTestId("diagram-save-file"));
    for (const label of [BOOK_TOOLS_BUTTON, DIAGRAM_EDITOR_TOOL, DIAGRAM_MORE_MENU, DIAGRAM_SAVE_FILE_BUTTON]) expect(SIGN_OUT_BOOK_DIAGRAM_TEXT).toContain("«" + label + "»");
  });
  it("A draws and signs out at once (within 0.4 s): asked first (RTL dialog); «البقاء» keeps it; «الخروج وحذفها» removes A's — B's stays — and nothing is written after", async () => {
    localStorage.setItem(KEY_B, (await drawing(1)));
    const { onLogout, unmount } = shellAs(tokenFor("student-a"), <StudentToolDock studentTools={TOOLS} labHandoff bookDraftOwner={OA} />);
    await openEditor();
    addActor();                                                                // not written yet: the editor writes 0.4 s after a change
    expect(localStorage.getItem(KEY_A)).toBeNull();
    fireEvent.click(logoutButton());
    const message = await screen.findByText(/مسودة لك في «محرّر المخططات»/);
    expect(message.textContent).toBe(SIGN_OUT_BOOK_DIAGRAM_TEXT);
    expect(message.closest("[role=dialog]")).toBeTruthy();
    expect(message.closest("[dir=rtl]")).toBeTruthy();
    expect(stored(KEY_A)).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(screen.queryByText(/مسودة لك في/)).toBeNull());
    expect(onLogout).not.toHaveBeenCalled();
    expect(stored(KEY_A)).toBe(1);
    addActor();                                                                // another change, unwritten at the sign-out
    fireEvent.click(logoutButton());
    fireEvent.click(await screen.findByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(KEY_A)).toBeNull();
    await tick(600);                                                           // the editor is still open (the host has not left yet)
    unmount();                                                                 // … then closes
    await tick(600);
    expect(localStorage.getItem(KEY_A)).toBeNull();
    expect(localStorage.getItem(KEY_B)).toBe((await drawing(1)));
  });
  it("an «ابنِ الشبكة» network: asked first with the exercises named as on the page; with «✓ حُلَّ» marks B4's line stays last", async () => {
    const block = { id: "m29-l01-p01-build-lan", type: "simulation", origin: "teacher-enrichment", simulationType: "network-build", version: 1, title: "ابنِ الشبكة: شبكة محلية بسويتش",
      config: { task: { intro: "ابنِ سويتشًا وحاسوبًا.", goals: [{ id: "sw", label: "في الشبكة سويتش" }], kinds: ["switch", "pc"] } } } as unknown as LearningActivityProps["block"];
    const props = { block, courseId: "791381", reducedMotion: true, fullscreen: false, commands: { reset: 0, replay: 0 }, emit: vi.fn(), bookDraftOwner: OA } as LearningActivityProps;
    const page = <div><h3>{block.title}</h3><NetworkBuildActivity {...props} /></div>;
    const { onLogout } = shellAs(tokenFor("student-a"), page);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toContain(NETWORK_BUILD_EXERCISES);
    const lab = await screen.findByTestId("network-lab", {}, SLOW);
    await click(within(lab).getByRole("button", { name: "+ سويتش" }));
    expect(localStorage.getItem(networkBuildDraftKeyOf(OA, block.id))).toMatch(/tadris-network-lab/);
    localStorage.setItem(solvedMarkKey(OA, "791381", "q1"), "1");
    fireEvent.click(logoutButton());
    const message = await screen.findByText(/ما بنيته في تمارين/);
    expect(message.textContent).toBe(SIGN_OUT_NETWORK_BUILD_TEXT + " " + SIGN_OUT_MARKS_LINE);
    expect(message.closest("[dir=rtl]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(networkBuildDraftKeyOf(OA, block.id))).toBeNull();
    expect(localStorage.getItem(solvedMarkKey(OA, "791381", "q1"))).toBeNull();
  });
  it("both at once: one question, the drawing in full and the exercises as one more line", async () => {
    localStorage.setItem(KEY_A, (await drawing(1)));
    localStorage.setItem(networkBuildDraftKeyOf(OA, "m29-l01-p01-build-lan"), JSON.stringify({ format: "tadris-network-lab", version: 1,
      config: { v: 2, devices: [{ id: "pc1", kind: "pc", label: "PC1", x: 0.5, y: 0.5 }], links: [] }, actions: [] }));
    const { onLogout } = shellAs(tokenFor("student-a"));
    fireEvent.click(logoutButton());
    expect((await screen.findByText(/مسودة لك في/)).textContent).toBe(SIGN_OUT_BOOK_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_BUILD_LINE);
    fireEvent.click(screen.getByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(Object.keys(localStorage)).toEqual([]);
  });
  it("A whose book drawing is empty and who built nothing: no question; B's drawing never makes A's sign-out ask", async () => {
    localStorage.setItem(KEY_A, JSON.stringify({ format: "tadris.diagram.draft", version: 1, current: "useCase", docs: {} }));
    localStorage.setItem(KEY_B, (await drawing(2)));
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, (await drawing(2)));
    const { onLogout } = shellAs(tokenFor("student-a"));
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(Object.keys(localStorage).sort()).toEqual([BOOK_DIAGRAM_DRAFT_KEY, KEY_B].sort());
  });
});

describe("B6 Review Fix 1 — the book diagram tool's screen state follows the draft name, even without a remount by the host", () => {
  it("an open «أرفق بالاستمارة» panel holding A's picture closes when the owner becomes B's", { timeout: 30000 }, async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
    const r = render(<StudentToolDock studentTools={TOOLS} labHandoff formAttachToken="st" bookDraftOwner={OA} />);
    await openEditor();
    addActor();
    vi.spyOn(await import("./diagramExport"), "diagramPng").mockResolvedValue(new Blob(["x"], { type: "image/png" }));
    await click(screen.getByTestId("diagram-attach"));
    await screen.findByTestId("book-diagram-attach", {}, SLOW);
    r.rerender(<StudentToolDock studentTools={TOOLS} labHandoff formAttachToken="st" bookDraftOwner={OB} />);
    await tick(50);
    expect(screen.queryByTestId("book-diagram-attach")).toBeNull();
    expect(nodes()).toBe(0);
  });
});

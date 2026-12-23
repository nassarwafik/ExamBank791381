// @vitest-environment happy-dom
// B5 (docs/enterprise-student-network-lab-draft-b5.md) — the book tool bar's network-lab draft name (StudentToolDock, the student
// Reader's wrapper) and the sign-out's question about a network, through the REAL shell, with the labels the student sees. Synthetic ids.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import { toolBarNetworkLabDraftKey, DEVICE_NETWORK_LAB_DRAFT_KEY } from "./networkLabDraftName";
import StudentShell from "../shell/StudentShell";
import LearningReaderWithTraining from "../learning/training/LearningReaderWithTraining";
import { networkLabDraftKey, deviceDataOwner, solvedMarkKey, BOOK_NETWORK_LAB_DRAFT_KEY } from "../student/deviceData";
import { BOOK_TOOLS_BUTTON, NETWORK_LAB_TOOL, NETWORK_SAVE_FILE_BUTTON, SIGN_OUT_MARKS_LINE, SIGN_OUT_NETWORK_TEXT } from "../student/exam/sharedDevice";

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const KEY_A = networkLabDraftKey("student-a"), KEY_B = networkLabDraftKey("student-b");
const TOOLS = { version: 1, tools: [{ id: "networkLab" }, { id: "diagramEditor" }] };
const SLOW = { timeout: 8000 };
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const labFile = (n: number) => JSON.stringify({ format: "tadris-network-lab", version: 1,
  config: { v: 2, devices: Array.from({ length: n }, (_, i) => ({ id: "pc" + (i + 1), kind: "pc", label: "PC" + (i + 1), x: 0.2 + 0.1 * i, y: 0.5 })), links: [] }, actions: [] });
const lab = () => screen.getByTestId("network-lab");
const labDevices = () => (within(lab()).queryByTestId("network-lab-devices")?.querySelectorAll("li").length ?? 0);
const addPc = () => click(within(lab()).getByRole("button", { name: "+ حاسوب" }));
async function openLab() {
  await click(await screen.findByTestId("student-tools-button", {}, SLOW));
  await click(screen.getByRole("button", { name: "مختبر الشبكات" }));
  await screen.findByTestId("network-lab", {}, SLOW);
  await tick();
}
async function diagramFromLab() {
  await click(screen.getByTestId("student-tools-button"));
  await click(screen.getByRole("button", { name: "محرّر المخططات" }));
  await screen.findByTestId("diagram-editor", {}, SLOW);
  fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: "topology" } });
  await tick();
  await click(screen.getByTestId("diagram-from-lab"));
  return screen.queryByTestId("diagram-lab-draft-info")?.textContent ?? null;
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B5 — the book tool bar's network-lab draft name", () => {
  it("a student's name: the lab keeps its network there and the book's «من مختبر الشبكات» reads it — never the device-wide one", async () => {
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, labFile(3));
    render(<StudentToolDock studentTools={TOOLS} labHandoff networkLabDraftKey={KEY_A} />);
    await openLab();
    expect(labDevices()).toBe(0);
    expect(screen.getByTestId("network-lab-draft").textContent).toMatch(/مسودة/);
    await addPc(); await addPc();
    expect(JSON.parse(localStorage.getItem(KEY_A)!).config.devices).toHaveLength(2);
    expect(localStorage.getItem(BOOK_NETWORK_LAB_DRAFT_KEY)).toBe(labFile(3));
    expect(await diagramFromLab()).toMatch(/شبكة فيها 2 أجهزة/);
  });
  it("an empty name (no readable student): no draft kept, none read — not even the device-wide one", async () => {
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, labFile(3));
    render(<StudentToolDock studentTools={TOOLS} labHandoff networkLabDraftKey="" />);
    await openLab();
    expect(labDevices()).toBe(0);
    expect(within(lab()).queryByTestId("network-lab-draft")).toBeNull();
    await addPc();
    expect(Object.keys(localStorage)).toEqual([BOOK_NETWORK_LAB_DRAFT_KEY]);
    expect(await diagramFromLab()).toBeNull();
  });
  it("PIN: no name (the teacher's reader): the device-wide draft, as before B5", async () => {
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, labFile(3));
    render(<StudentToolDock studentTools={TOOLS} labHandoff />);
    await openLab();
    expect(labDevices()).toBe(3);
    await addPc();
    expect(JSON.parse(localStorage.getItem(BOOK_NETWORK_LAB_DRAFT_KEY)!).config.devices).toHaveLength(4);
    expect(await diagramFromLab()).toMatch(/شبكة فيها 4 أجهزة/);
  });
  it("PIN: an exam's tool bar (no book) keeps none, whatever name it is given", async () => {
    render(<StudentToolDock studentTools={TOOLS} networkLabDraftKey={KEY_A} />);
    await openLab();
    await addPc();
    expect(Object.keys(localStorage)).toEqual([]);
  });
  it("an exam's tool bar (no book): «محرّر المخططات» → «من مختبر الشبكات» offers nothing — not the device-wide draft, not the student's own", async () => {
    for (const name of [KEY_A, undefined]) {
      localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, labFile(3));
      localStorage.setItem(KEY_A, labFile(2));
      const { unmount } = render(<StudentToolDock studentTools={TOOLS} {...(name === undefined ? {} : { networkLabDraftKey: name })} />);
      expect(await diagramFromLab()).toBeNull();
      expect(screen.queryByText(/في المختبر على هذا الجهاز شبكة/)).toBeNull();
      expect(Object.keys(localStorage).sort()).toEqual([BOOK_NETWORK_LAB_DRAFT_KEY, KEY_A].sort());
      unmount();
      localStorage.clear();
    }
  });
  it("an exam's tool bar holds no name: a name given, or changed, never reaches its lab (no remount, nothing kept)", async () => {
    const { rerender } = render(<StudentToolDock studentTools={TOOLS} networkLabDraftKey={KEY_A} />);
    await openLab();
    await addPc();
    expect(labDevices()).toBe(1);
    rerender(<StudentToolDock studentTools={TOOLS} networkLabDraftKey={KEY_B} />);
    await tick();
    expect(labDevices()).toBe(1);
    rerender(<StudentToolDock studentTools={TOOLS} />);
    await tick();
    expect(labDevices()).toBe(1);
    expect(Object.keys(localStorage)).toEqual([]);
  });
  it("the name changes while the lab is open (another student, same tab): the lab reopens with that student's draft, never carrying A's", async () => {
    localStorage.setItem(KEY_B, labFile(1));
    const r = render(<StudentToolDock studentTools={TOOLS} labHandoff networkLabDraftKey={KEY_A} />);
    await openLab();
    await addPc(); await addPc(); await addPc();
    r.rerender(<StudentToolDock studentTools={TOOLS} labHandoff networkLabDraftKey={KEY_B} />);
    await tick();
    expect(labDevices()).toBe(1);
    await addPc();
    expect(JSON.parse(localStorage.getItem(KEY_B)!).config.devices).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(KEY_A)!).config.devices).toHaveLength(3);
  });
});

describe("B5 Review Fix 1 — the name is decided at the source: an exam's tool bar holds none", () => {
  it("outside a book: no name, whatever name is given (a student's, none, empty, the device-wide one)", () => {
    for (const given of [KEY_A, undefined, "", BOOK_NETWORK_LAB_DRAFT_KEY]) expect(toolBarNetworkLabDraftKey(false, given)).toBeUndefined();
  });
  it("in a book: the student's own name, none for an empty one, the device-wide name only when none is given (the teacher's book)", () => {
    expect(toolBarNetworkLabDraftKey(true, KEY_A)).toBe(KEY_A);
    expect(toolBarNetworkLabDraftKey(true, "")).toBeUndefined();
    expect(toolBarNetworkLabDraftKey(true, undefined)).toBe(BOOK_NETWORK_LAB_DRAFT_KEY);
    expect(DEVICE_NETWORK_LAB_DRAFT_KEY).toBe(BOOK_NETWORK_LAB_DRAFT_KEY);
  });
});

describe("B5 — the student Reader's wrapper never hands a student the device-wide draft", () => {
  it("a student session without a name keeps and reads no lab draft", async () => {
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, labFile(3));
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
    render(<LearningReaderWithTraining courseId="791381" onExit={vi.fn()} exitLabel="العودة" client={null} actor="student" />);
    await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
    await openLab();
    expect(labDevices()).toBe(0);
    await addPc();
    expect(Object.keys(localStorage)).toEqual([BOOK_NETWORK_LAB_DRAFT_KEY]);
  }, 30000);
  it("a student session with its name keeps the network there", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
    render(<LearningReaderWithTraining courseId="791381" onExit={vi.fn()} exitLabel="العودة" client={null} actor="student" networkLabDraftKey={KEY_A} />);
    await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
    await openLab();
    await addPc();
    expect(Object.keys(localStorage)).toEqual([KEY_A]);
  }, 30000);
});

describe("B5 — the sign-out asks first when the student's lab holds a network", () => {
  const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
  function shellAs(token: string) {
    sessionStorage.setItem("examBankBuilderToken", token);
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
    const onLogout = vi.fn();
    render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
    return onLogout;
  }
  it("the question names the labels the student sees: the tool bar's button, the lab in its menu, the lab's save-to-file button", async () => {
    render(<StudentToolDock studentTools={TOOLS} labHandoff networkLabDraftKey={KEY_A} />);
    const tools = screen.getByRole("button", { name: BOOK_TOOLS_BUTTON });
    expect(tools).toBe(screen.getByTestId("student-tools-button"));
    await click(tools);
    await click(screen.getByRole("button", { name: NETWORK_LAB_TOOL }));
    await screen.findByTestId("network-lab", {}, SLOW);
    await addPc();
    expect(within(lab()).getByRole("button", { name: NETWORK_SAVE_FILE_BUTTON })).toBeTruthy();
    for (const label of [BOOK_TOOLS_BUTTON, NETWORK_LAB_TOOL, NETWORK_SAVE_FILE_BUTTON]) expect(SIGN_OUT_NETWORK_TEXT).toContain("«" + label + "»");
  });
  it("A with a network: asked first (RTL dialog); «البقاء» keeps it and A stays; «الخروج وحذفها» removes A's — B's stays", async () => {
    localStorage.setItem(KEY_A, labFile(2));
    localStorage.setItem(KEY_B, labFile(1));
    const onLogout = shellAs(tokenFor("student-a"));
    fireEvent.click(logoutButton());
    const message = await screen.findByText(/شبكة لك في «مختبر الشبكات»/);
    expect(message.textContent).toBe(SIGN_OUT_NETWORK_TEXT);
    expect(message.closest("[role=dialog]")).toBeTruthy();
    expect(message.closest("[dir=rtl]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(screen.queryByText(/شبكة لك في/)).toBeNull());
    expect(onLogout).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY_A)).toBe(labFile(2));
    fireEvent.click(logoutButton());
    fireEvent.click(await screen.findByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(KEY_A)).toBeNull();
    expect(localStorage.getItem(KEY_B)).toBe(labFile(1));
  });
  it("A whose lab is empty: no question, and nothing of A's stays; with «✓ حُلَّ» marks the network question ends with B4's line", async () => {
    render(<StudentToolDock studentTools={TOOLS} labHandoff networkLabDraftKey={KEY_A} />);
    await openLab();
    await addPc();
    fireEvent.click(within(lab()).getByRole("button", { name: "شبكة جديدة" }));
    await click(within(lab()).getByRole("button", { name: /تأكيد: امسح الشبكة كلها/ }));
    expect(localStorage.getItem(KEY_A)).toBeNull();                            // the lab removes an empty draft itself
    cleanup();
    let onLogout = shellAs(tokenFor("student-a"));
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    localStorage.setItem(KEY_A, labFile(1));
    localStorage.setItem(solvedMarkKey(deviceDataOwner("student-a"), "791381", "q1"), "1");
    onLogout = shellAs(tokenFor("student-a"));
    fireEvent.click(logoutButton());
    expect((await screen.findByText(/شبكة لك في/)).textContent).toBe(SIGN_OUT_NETWORK_TEXT + " " + SIGN_OUT_MARKS_LINE);
    fireEvent.click(screen.getByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(Object.keys(localStorage)).toEqual([]);
  });
});

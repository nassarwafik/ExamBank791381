// @vitest-environment happy-dom
// Fix (docs/enterprise-automata-lab-a4.md §38; owner report 2026-12-11: «افتح مختبر الآلات ومن ثم ملف، فتح، واختار الملف أو الصورة ولا شيء
// يحدث») — «افتح من ملف…» in the lab's FULL SCREEN (the studio). A browser leaves its own full screen when a page opens its file window;
// the overlay then closed, the lab went from the studio to the stacked layout, and the file chooser — a part of the studio's «ملف»
// button — was replaced by another one while the file window was still open: the file chosen was never heard.
//   • the lab's file chooser is ONE element in both layouts: a file chosen after the layout changed is opened;
//   • the tool bar's full screen stays when the browser leaves its own full screen FOR A FILE WINDOW (the overlay fills the window);
//   • pins: any other loss of the browser's full screen still closes the overlay — before a file window, and after it has closed.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import StudentToolDock from "./StudentToolDock";
import { LAB_EXAMPLES } from "./automataLabExamples";
import { labFileOf } from "./automataLabFile";
import { resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";
import { FILE_WINDOW_GRACE_MS } from "../ui/useFullscreenOverlay";

const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const machineFile = () => { const f = labFileOf(LAB_EXAMPLES.NFA.draft); if (!f.ok) throw new Error(f.message); return new File([f.text], "آلتي.json", { type: "application/json" }); };
const lab = () => screen.getByTestId("tool-automataLab");
const chooser = () => screen.getByTestId("alab-file-input") as HTMLInputElement;
const stateNames = () => [...lab().querySelectorAll(".learning-autodesign-statename")].map(e => e.textContent);
const said = () => screen.findByTestId("alab-file-said");
/** «ملف» → «افتح من ملف…» in the studio's bar: the lab opens its file chooser (the browser's file window). Returns that chooser. */
function openFileWindow(): HTMLInputElement {
  const opened = vi.spyOn(HTMLInputElement.prototype, "click");
  fireEvent.click(screen.getByTestId("alab-file-menu"));
  fireEvent.click(within(screen.getByRole("menu", { name: "ملف الآلة" })).getByRole("menuitem", { name: "افتح من ملف…" }));
  expect(opened.mock.contexts).toEqual([chooser()]);
  return chooser();
}
/** The file window answers: the file chosen arrives on the chooser that was opened. */
const choose = (input: HTMLInputElement) => fireEvent.change(input, { target: { files: [machineFile()] } });

beforeEach(() => { resetLabStudioPrefsForTests(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); resetLabStudioPrefsForTests(); document.body.style.overflow = ""; });

describe("the lab's file chooser is one element in both layouts", () => {
  it("studio → stacked while the file window is open: the chooser is the same element, and the file chosen is opened", async () => {
    pointer(true);
    const r = render(<AutomataLabTool config={ALL} full files />);
    expect(lab().getAttribute("data-layout")).toBe("studio");
    const input = openFileWindow();
    r.rerender(<AutomataLabTool config={ALL} files />);   // the panel left full screen while the file window is open
    expect(lab().getAttribute("data-layout")).toBeNull();
    expect(input.isConnected).toBe(true);
    expect(chooser()).toBe(input);
    choose(input);
    expect((await said()).textContent).toMatch(/^فُتحت الآلة من الملف «آلتي\.json»: أوتومات منتهٍ غير حتمي، ٣ حالات\.$/);
    expect(stateNames()).toEqual(["q0", "q1", "q2"]);
  });
  it("stacked → studio while the file window is open: the same", async () => {
    pointer(true);
    const r = render(<AutomataLabTool config={ALL} files />);
    const input = chooser();
    fireEvent.click(screen.getByTestId("alab-file-open"));
    r.rerender(<AutomataLabTool config={ALL} full files />);
    expect(lab().getAttribute("data-layout")).toBe("studio");
    expect(chooser()).toBe(input);
    choose(input);
    expect((await said()).textContent).toMatch(/^فُتحت الآلة من الملف «آلتي\.json»/);
    expect(stateNames()).toEqual(["q0", "q1", "q2"]);
  });
  it("one chooser only, in either layout; none in a lab without `files` (an exam's)", () => {
    pointer(true);
    const r = render(<AutomataLabTool config={ALL} full files />);
    expect(document.querySelectorAll("input[type=file]").length).toBe(1);
    r.rerender(<AutomataLabTool config={ALL} files />);
    expect(document.querySelectorAll("input[type=file]").length).toBe(1);
    r.rerender(<AutomataLabTool config={ALL} />);
    expect(document.querySelectorAll("input[type=file]").length).toBe(0);
  });
});

describe("the book's tool bar: the lab in full screen, and the browser's own full screen", () => {
  /** A browser with its own full screen: `requestFullscreen` is granted; `leave()` is the browser leaving it (and saying so). */
  function browserFullscreen() {
    let element: Element | null = null;
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: vi.fn(() => { element = document.documentElement; return Promise.resolve(); }) });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
    return { leave: () => act(() => { element = null; document.dispatchEvent(new Event("fullscreenchange")); }) };
  }
  afterEach(() => {
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => null });
    delete (document.documentElement as unknown as Record<string, unknown>).requestFullscreen;
  });
  /** The book's lab, open and in full screen on a desktop (the studio), the browser's own full screen granted. */
  async function studioInFullScreen() {
    pointer(true);
    const browser = browserFullscreen();
    render(<StudentToolDock studentTools={{ version: 1, tools: [ALL] }} labHandoff />);
    fireEvent.click(screen.getByTestId("student-tools-button"));
    fireEvent.click(within(screen.getByRole("group", { name: "الأدوات المسموحة" })).getByRole("button", { name: "مختبر الآلات" }));
    const panel = screen.getByRole("dialog", { name: "مختبر الآلات" });
    await within(panel).findByTestId("tool-automataLab");
    await act(async () => { fireEvent.click(within(panel).getByTestId("tool-fullscreen")); });   // (the browser's answer to the request arrives)
    expect(document.fullscreenElement).toBe(document.documentElement);
    expect(lab().getAttribute("data-layout")).toBe("studio");
    return { panel, browser };
  }

  it("the browser leaves its own full screen for the file window: the lab stays in full screen (the studio), and the file chosen is opened there", async () => {
    const { panel, browser } = await studioInFullScreen();
    const input = openFileWindow();
    await browser.leave();
    expect(panel.classList.contains("is-fullscreen")).toBe(true);
    expect(lab().getAttribute("data-layout")).toBe("studio");
    expect(document.body.style.overflow).toBe("hidden");
    choose(input);
    expect((await said()).textContent).toMatch(/^فُتحت الآلة من الملف «آلتي\.json»/);
    expect(stateNames()).toEqual(["q0", "q1", "q2"]);
    expect(lab().getAttribute("data-layout")).toBe("studio");
    // the overlay no longer owns a session of the browser: «الخروج من ملء الشاشة» closes it as always
    fireEvent.click(within(panel).getByRole("button", { name: "الخروج من ملء الشاشة" }));
    expect(panel.classList.contains("is-fullscreen")).toBe(false);
    expect(stateNames()).toEqual(["q0", "q1", "q2"]);
  });
  it("pin: the browser's own full screen lost with no file window (its Esc, its own button) closes the overlay, as before", async () => {
    const { panel, browser } = await studioInFullScreen();
    await browser.leave();
    expect(panel.classList.contains("is-fullscreen")).toBe(false);
    expect(lab().getAttribute("data-layout")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });
  it("pin: once the file window has closed (a file chosen, or none), a later loss of the browser's full screen closes the overlay", async () => {
    for (const answer of ["change", "cancel", "focus"] as const) {
      const { panel, browser } = await studioInFullScreen();
      const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
      const input = openFileWindow();
      if (answer === "change") choose(input);
      else if (answer === "cancel") fireEvent(input, new Event("cancel", { bubbles: true }));
      else fireEvent(window, new Event("focus"));
      now.mockReturnValue(1_000_000 + FILE_WINDOW_GRACE_MS + 1);
      await browser.leave();
      expect([answer, panel.classList.contains("is-fullscreen")]).toEqual([answer, false]);
      cleanup(); vi.restoreAllMocks(); resetLabStudioPrefsForTests();
    }
  });
  it("a file window of an EARLIER full screen does not hold the next one: leave, enter again, and the browser's loss closes the overlay", async () => {
    const { panel, browser } = await studioInFullScreen();
    openFileWindow();   // (it never answers: no `change`, no `cancel`, no focus)
    fireEvent.click(within(panel).getByRole("button", { name: "الخروج من ملء الشاشة" }));
    expect(panel.classList.contains("is-fullscreen")).toBe(false);
    await browser.leave();   // (the browser's own session ends with it)
    await act(async () => { fireEvent.click(within(panel).getByTestId("tool-fullscreen")); });
    expect([panel.classList.contains("is-fullscreen"), document.fullscreenElement]).toEqual([true, document.documentElement]);
    await browser.leave();
    expect(panel.classList.contains("is-fullscreen")).toBe(false);
  });
  it("a file chooser OUTSIDE the full-screen panel does not hold the overlay", async () => {
    const outside = document.body.appendChild(Object.assign(document.createElement("input"), { type: "file" }));
    const { panel, browser } = await studioInFullScreen();
    fireEvent.click(outside);
    await browser.leave();
    expect(panel.classList.contains("is-fullscreen")).toBe(false);
    outside.remove();
  });
});

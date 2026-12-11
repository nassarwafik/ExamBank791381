// @vitest-environment happy-dom
// AUTO-S3 + AUTO-S4 (docs/enterprise-automata-lab-a4.md §29) — the studio's comfort:
//   S3 • a check's states are buttons: a press chooses the state on the drawing beside the panel (the stacked layout has none);
//   S4 • the drawing's size: − / + by a step inside the limits, the size itself back to 100٪, «لائم الرسم» from the sheet's room —
//        kept on the device, validated on read; the editor's drawing is sized, the book's activity and the stacked layout are not;
//      • «؟ إرشاد الرسم» shows or hides the how-to line (kept on the device);
//      • a machine not begun shows how to begin on the sheet, with the example; it leaves with the first edit and during a run;
//      • Enter in the word's field runs the word, then steps (Shift+Enter: back); a different word typed runs afresh.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import { DEFAULT_LAB_STUDIO_PREFS, LAB_STUDIO_PREFS_KEY, LAB_ZOOM_MAX, LAB_ZOOM_MIN, fitLabZoom, normalizeLabStudioPrefs, resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

beforeEach(() => resetLabStudioPrefsForTests());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetLabStudioPrefsForTests(); });
const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const studio = () => { pointer(true); render(<AutomataLabTool config={ALL} full />); };
const example = () => fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));
const canvas = () => screen.getByTestId("alab-canvas");
const chosen = () => (within(screen.getByRole("group", { name: "أدوات الرسم" })).getByLabelText("الحالة") as HTMLSelectElement).value;
const stored = () => JSON.parse(localStorage.getItem(LAB_STUDIO_PREFS_KEY) ?? "null");
const zoomText = () => screen.getByTestId("alab-zoom").textContent;
const word = () => screen.getByLabelText("جرّب كلمة") as HTMLInputElement;
const counter = () => screen.getByTestId("alab-run-now").querySelector(".learning-automaton-counter")!.textContent;

describe("S3 — a check's states are chosen on the drawing", () => {
  it("a state with a missing arrow, a state no path reaches: a press chooses it on the drawing and says so", () => {
    studio();
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));         // q0 q1 q2: every arrow missing, q1 and q2 not reached
    fireEvent.click(screen.getByRole("tab", { name: "الفحوص" }));
    const missing = screen.getByRole("group", { name: /^حالات ينقصها سهم/ }), far = screen.getByRole("group", { name: /^حالات لا نصلها/ });
    expect(within(missing).getAllByRole("button").map(b => b.textContent)).toEqual(["q0", "q1", "q2"]);   // each state once, whatever it misses
    expect(within(far).getAllByRole("button").map(b => b.textContent)).toEqual(["q1", "q2"]);
    expect(chosen()).toBe("q0");
    fireEvent.click(within(far).getByRole("button", { name: "اختر q2 على الرسم" }));
    expect(chosen()).toBe("q2");
    expect(canvas().querySelector(".learning-automaton-state.is-active")!.textContent).toBe("q2");
    expect(within(canvas().closest(".alab-canvas") as HTMLElement).getByText("اختيرت الحالة q2 على الرسم.")).toBeTruthy();
    fireEvent.click(within(missing).getByRole("button", { name: "اختر q1 على الرسم" }));
    fireEvent.click(within(missing).getByRole("button", { name: "اختر q1 على الرسم" }));   // the same state again: still chosen
    expect(chosen()).toBe("q1");
  });
  it("a state chosen from a check is brought into view of the sheet: the sheet is scrolled to centre it, at every press (review fix)", () => {
    studio();
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));         // q1 and q2 are not reached
    const sheet = canvas(), svg = sheet.querySelector("svg.learning-automaton-svg") as SVGSVGElement;
    // the page's geometry, as a browser has it: the drawing at twice its size, 10 / 20 px from the page's corner; the sheet 300 × 200 at (5, 7)
    Object.defineProperty(svg, "getScreenCTM", { configurable: true, value: () => ({ a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 }) });
    Object.defineProperty(sheet, "getBoundingClientRect", { configurable: true, value: () => ({ left: 5, top: 7, right: 305, bottom: 207, width: 300, height: 200, x: 5, y: 7 }) });
    Object.defineProperty(sheet, "clientWidth", { configurable: true, value: 300 });
    Object.defineProperty(sheet, "clientHeight", { configurable: true, value: 200 });
    sheet.scrollLeft = 40; sheet.scrollTop = 30;
    const scrollTo = vi.fn();
    Object.defineProperty(sheet, "scrollTo", { configurable: true, value: scrollTo });
    const centre = (q: string) => {
      const c = [...sheet.querySelectorAll(".learning-automaton-state")].find(g => g.textContent === q)!.querySelector("circle")!;
      return { x: Number(c.getAttribute("cx")), y: Number(c.getAttribute("cy")) };
    };
    fireEvent.click(screen.getByRole("tab", { name: "الفحوص" }));
    fireEvent.click(within(screen.getByRole("group", { name: /^حالات لا نصلها/ })).getByRole("button", { name: "اختر q2 على الرسم" }));
    const q2 = centre("q2");
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 40 + (2 * q2.x + 10) - 5 - 150, top: 30 + (2 * q2.y + 20) - 7 - 100 });
    fireEvent.click(within(screen.getByRole("group", { name: /^حالات لا نصلها/ })).getByRole("button", { name: "اختر q2 على الرسم" }));
    expect(scrollTo).toHaveBeenCalledTimes(2);                                       // pressed again (the learner scrolled away): again
    fireEvent.click(screen.getByRole("tab", { name: "البناء" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));            // an edit of the machine never scrolls the sheet
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });
  it("a complete machine with every state reached has nothing to choose; the stacked layout never has the buttons", () => {
    studio(); example();
    fireEvent.click(screen.getByRole("tab", { name: "الفحوص" }));
    expect(screen.queryByRole("group", { name: /اخترها على الرسم$/ })).toBeNull();
    cleanup();
    render(<AutomataLabTool config={ALL} />);
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));
    expect(screen.getByText(/حالات لا نصلها من البداية/)).toBeTruthy();
    expect(screen.queryByRole("group", { name: /اخترها على الرسم$/ })).toBeNull();
  });
});

describe("S4 — the drawing's size", () => {
  it("the size that fits (pure): whole percents inside the limits; 100 when a measure is missing", () => {
    expect(fitLabZoom({ w: 300, h: 200 }, { w: 600, h: 500 })).toBe(200);        // the width decides
    expect(fitLabZoom({ w: 300, h: 200 }, { w: 900, h: 250 })).toBe(125);        // the height decides
    expect(fitLabZoom({ w: 300, h: 200 }, { w: 100, h: 100 })).toBe(LAB_ZOOM_MIN);
    expect(fitLabZoom({ w: 30, h: 20 }, { w: 900, h: 900 })).toBe(LAB_ZOOM_MAX);
    expect(fitLabZoom({ w: 310, h: 200 }, { w: 500, h: 500 })).toBe(161);        // never larger than the room
    expect([fitLabZoom({ w: 0, h: 200 }, { w: 500, h: 500 }), fitLabZoom({ w: 300, h: 200 }, { w: 0, h: 0 })]).toEqual([100, 100]);
  });
  it("+ and − are a step inside the limits, the size itself is back to 100٪; the choice is kept on the device", () => {
    studio(); example();
    expect(zoomText()).toBe("100%");
    fireEvent.click(screen.getByRole("button", { name: "تكبير الرسم" }));
    fireEvent.click(screen.getByRole("button", { name: "تكبير الرسم" }));
    expect([zoomText(), stored().zoom]).toEqual(["150%", 150]);
    for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole("button", { name: "تكبير الرسم" }));
    expect(zoomText()).toBe(LAB_ZOOM_MAX + "%");
    expect((screen.getByRole("button", { name: "تكبير الرسم" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("alab-zoom"));
    expect(zoomText()).toBe("100%");
    for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole("button", { name: "تصغير الرسم" }));
    expect(zoomText()).toBe(LAB_ZOOM_MIN + "%");
    expect((screen.getByRole("button", { name: "تصغير الرسم" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("the editor's sheet carries the drawing's width at the chosen size", () => {
    studio(); example();
    const sheet = canvas();
    const natural = Math.ceil(sheet.querySelector("svg")!.viewBox.baseVal.width || Number(sheet.querySelector("svg")!.getAttribute("viewBox")!.split(" ")[2]));
    expect(sheet.classList.contains("is-zoomed")).toBe(true);
    expect(sheet.style.getPropertyValue("--alab-zoom-w")).toBe(natural + "px");
    fireEvent.click(screen.getByRole("button", { name: "تكبير الرسم" }));
    expect(sheet.style.getPropertyValue("--alab-zoom-w")).toBe(Math.round(natural * 1.25) + "px");
  });
  it("an arrow's window closes when the sized sheet is scrolled under it (it stands where its arrow was)", () => {
    studio(); example();
    fireEvent.change(within(screen.getByRole("group", { name: "أدوات الرسم" })).getByLabelText("سهم إلى"), { target: { value: "q1" } });
    expect(screen.getByRole("group", { name: /^رمز السهم من q0 إلى q1/ })).toBeTruthy();
    fireEvent.scroll(canvas());
    expect(screen.queryByRole("group", { name: /^رمز السهم من/ })).toBeNull();
    cleanup();
    render(<AutomataLabTool config={ALL} />); example();                          // the stacked layout: no sized sheet, nothing to scroll
    fireEvent.change(within(screen.getByRole("group", { name: "أدوات الرسم" })).getByLabelText("سهم إلى"), { target: { value: "q1" } });
    fireEvent.scroll(canvas());
    expect(screen.getByRole("group", { name: /^رمز السهم من q0 إلى q1/ })).toBeTruthy();
  });
  it("the stacked layout's drawing is not sized (as the book's activity: no size is passed)", () => {
    localStorage.setItem(LAB_STUDIO_PREFS_KEY, JSON.stringify({ ...DEFAULT_LAB_STUDIO_PREFS, zoom: 200 }));
    pointer(true); render(<AutomataLabTool config={ALL} />); example();
    expect(canvas().classList.contains("is-zoomed")).toBe(false);
    expect(canvas().style.getPropertyValue("--alab-zoom-w")).toBe("");
    expect(screen.queryByTestId("alab-zoom")).toBeNull();
  });
  it("a kept size is validated on read", () => {
    expect(normalizeLabStudioPrefs({ zoom: 9000, hint: "no" })).toEqual(DEFAULT_LAB_STUDIO_PREFS);
    expect(normalizeLabStudioPrefs({ zoom: 174.6, hint: false })).toEqual({ ...DEFAULT_LAB_STUDIO_PREFS, zoom: 175, hint: false });
  });
});

describe("S4 — the how-to line, the first steps, the keyboard", () => {
  it("«؟ إرشاد الرسم» hides and shows the how-to line (kept on the device)", () => {
    studio();
    const root = screen.getByTestId("tool-automataLab"), toggle = screen.getByTestId("alab-hint");
    expect([toggle.getAttribute("aria-pressed"), root.classList.contains("no-hint")]).toEqual(["true", false]);
    fireEvent.click(toggle);
    expect([toggle.getAttribute("aria-pressed"), root.classList.contains("no-hint"), stored().hint]).toEqual(["false", true, false]);
    fireEvent.click(toggle);
    expect(root.classList.contains("no-hint")).toBe(false);
  });
  it("a machine not begun shows how to begin, with the example; the first edit, or a run, takes it away", () => {
    studio();
    const start = screen.getByTestId("alab-start");
    expect(within(start).getAllByRole("listitem").length).toBe(3);
    fireEvent.change(word(), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /شغّل خطوة خطوة/ }));
    expect(screen.queryByTestId("alab-start")).toBeNull();                       // a run is showing
    fireEvent.click(screen.getByTestId("alab-run-end"));
    fireEvent.click(within(screen.getByTestId("alab-start")).getByRole("button", { name: "أو افتح مثالًا جاهزًا" }));
    expect(screen.queryByTestId("alab-start")).toBeNull();
    expect(screen.getByTestId("alab-status").textContent).toContain("الحالات: 2");
    fireEvent.click(screen.getByRole("button", { name: "آلة جديدة" }));
    expect(screen.getByTestId("alab-start")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));
    expect(screen.queryByTestId("alab-start")).toBeNull();
  });
  it("Enter in the word's field runs the word, then steps; Shift+Enter steps back; at the end Enter starts again", () => {
    studio(); example();
    const enter = (shiftKey = false) => { if (fireEvent.keyDown(word(), { key: "Enter", shiftKey })) fireEvent.submit(word().closest("form")!); };
    fireEvent.change(word(), { target: { value: "ab" } });
    enter();
    expect(counter()).toBe("الخطوة 1 / 4");
    enter(); enter();
    expect(counter()).toBe("الخطوة 3 / 4");
    enter(true);
    expect(counter()).toBe("الخطوة 2 / 4");
    enter(); enter();
    expect(counter()).toBe("الخطوة 4 / 4");
    enter();                                                                      // the last step: the run starts again
    expect(counter()).toBe("الخطوة 1 / 4");
    enter();
    fireEvent.change(word(), { target: { value: "abb" } });                       // another word typed: Enter runs it afresh
    enter();
    expect(counter()).toBe("الخطوة 1 / 5");
  });
});

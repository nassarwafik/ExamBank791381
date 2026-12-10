// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import * as exportMod from "./drawingExport";
import * as board from "./scratchBoard";
import { FILL_ALPHA, FILL_OPACITIES, fillAlphaOf, NO_FILL, reordered, arrowHeadOn, boundsOf, drawItem, filledWith, insideFilled, headedLine, croppedImage, recognizeShape, uncroppedImage, fitView, hits, isRtlText, itemsInLasso, outline, rotatedImage, scaledBy, paperStyle, pictureName, textBox, zoomAt, type BoardItem } from "./scratchBoard";

// Whiteboard (owner request: «اجعل امكانية تكبيرها لكل الشاشة … متطورة كتابيا مثل Microsoft Whiteboard … واسمح بحفظ ما اكتب للحاسوب
// ك png») — the scratch pad's board: full screen, tools, stroke eraser, undo / redo, zoom, palm rejection and «حفظ PNG».

afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.style.overflow = ""; });

const SPEC = { version: 1, tools: [{ id: "scratchPad", drawing: true }] };
function openPad() {
  render(<StudentToolDock studentTools={SPEC} />);
  fireEvent.click(screen.getByTestId("student-tools-button"));
  fireEvent.click(within(screen.getByRole("group", { name: "الأدوات المسموحة" })).getByRole("button", { name: "ورقة مسودة" }));
  return screen.getByRole("dialog", { name: "ورقة مسودة" });
}
const count = (panel: HTMLElement) => within(panel).getByTestId("scratch-strokes").textContent;
function stroke(canvas: HTMLElement, id: number, from: [number, number], to: [number, number], extra: Record<string, unknown> = {}) {
  fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: id, clientX: from[0], clientY: from[1], ...extra });
  fireEvent.pointerMove(canvas, { pointerId: id, buttons: 1, clientX: (from[0] + to[0]) / 2, clientY: (from[1] + to[1]) / 2, ...extra });
  fireEvent.pointerMove(canvas, { pointerId: id, buttons: 1, clientX: to[0], clientY: to[1], ...extra });
  fireEvent.pointerUp(canvas, { pointerId: id, ...extra });
}
const ink = (points: [number, number][], kind: BoardItem["kind"] = "pen"): BoardItem => ({ kind, color: "ink", width: 4, points: points.map(([x, y]) => [x, y, -1]) });

describe("WB1 — the board's geometry", () => {
  it("a stroke eraser touches a stroke near its line, not far from it; a partial-eraser mark is never touched", () => {
    const line = ink([[0, 0], [100, 0]]);
    expect(hits(line, 50, 8, 6)).toBe(true);
    expect(hits(line, 50, 30, 6)).toBe(false);
    expect(hits(ink([[0, 0], [100, 0]], "eraser"), 50, 0, 6)).toBe(false);
    const rect: BoardItem = { kind: "rect", color: "ink", width: 2, points: [[0, 0, -1], [100, 50, -1]] };
    expect(hits(rect, 100, 25, 4)).toBe(true);     // its right edge
    expect(hits(rect, 50, 25, 4)).toBe(false);     // its empty middle
    expect(outline({ kind: "ellipse", color: "ink", width: 2, points: [[0, 0, -1], [10, 10, -1]] }).length).toBeGreaterThan(8);
  });
  it("bounds leave the erasers out; an empty board has none; fit shows everything, never above 100 %", () => {
    expect(boundsOf([])).toBeNull();
    expect(boundsOf([ink([[0, 0]], "eraser")])).toBeNull();
    const b = boundsOf([ink([[10, 20], [110, 70]])])!;
    expect(b.minX).toBe(8); expect(b.maxY).toBe(72);
    expect(fitView([ink([[0, 0], [100, 100]])], 800, 600).zoom).toBe(1);
    expect(fitView([ink([[0, 0], [4000, 100]])], 800, 600).zoom).toBeLessThan(1);
  });
  it("zoom keeps the point under the pointer where it is, within 25 %–400 %", () => {
    const v = zoomAt({ x: 0, y: 0, zoom: 1 }, 2, 100, 50);
    expect(v).toEqual({ x: 50, y: 25, zoom: 2 });
    expect(zoomAt({ x: 0, y: 0, zoom: 1 }, 100, 0, 0).zoom).toBe(4);
    expect(zoomAt({ x: 0, y: 0, zoom: 1 }, 0.001, 0, 0).zoom).toBe(0.25);
  });
  it("the paper moves with the board; the picture's name is dated", () => {
    expect(paperStyle("plain", { x: 0, y: 0, zoom: 1 })).toEqual({});
    expect(paperStyle("grid", { x: 10, y: 0, zoom: 2 }).backgroundSize).toBe("56px 56px");
    expect(pictureName(new Date(2026, 11, 7, 9, 5))).toBe("scratch-2026-12-07-0905.png");
  });
});

describe("WB2 — text on the board: geometry", () => {
  const text = (t: string): BoardItem => ({ kind: "text", color: "ink", width: 4, points: [[100, 50, -1]], text: t, size: 20, tw: 60 });
  it("Arabic text grows to the left of where it starts, Latin to the right; no letter yet counts as Arabic", () => {
    expect(isRtlText("مرحبا")).toBe(true);
    expect(isRtlText("x = 2")).toBe(false);
    expect(isRtlText("123 مرحبا")).toBe(true);
    expect(isRtlText("")).toBe(true);
    expect(textBox(text("مرحبا"))).toEqual({ minX: 40, maxX: 100, minY: 50, maxY: 76 });
    expect(textBox(text("abc"))).toEqual({ minX: 100, maxX: 160, minY: 50, maxY: 76 });
    expect(textBox(text("a\nb")).maxY).toBe(102);                     // two lines
  });
  it("the stroke eraser touches a text anywhere in its box; the text counts in the picture's bounds", () => {
    expect(hits(text("abc"), 130, 60, 2)).toBe(true);
    expect(hits(text("abc"), 130, 120, 2)).toBe(false);
    expect(boundsOf([text("abc")])!.maxX).toBe(162);
  });
});

describe("WB5 — the lasso: geometry", () => {
  const around = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  it("takes what is mostly inside the loop, in any shape; a graze is not enough; never a partial-eraser mark", () => {
    const a = ink([[0, 0], [50, 0]]), b = ink([[200, 200], [260, 200]]), mark = ink([[10, 0], [40, 0]], "eraser");
    expect(itemsInLasso([a, b, mark], around(-10, -10, 60, 20))).toEqual([0]);
    expect(itemsInLasso([a, b], around(-10, -10, 300, 300))).toEqual([0, 1]);
    expect(itemsInLasso([a], around(-10, -10, 10, 10))).toEqual([]);          // only the stroke's first fifth is inside
    expect(itemsInLasso([a], around(-10, -10, 30, 10))).toEqual([0]);         // more than half
    // an L-shaped loop: what lies in the L is taken, what lies in its missing corner is not
    const L: [number, number][] = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]];
    expect(itemsInLasso([ink([[10, 10], [30, 10]]), ink([[60, 60], [90, 60]])], L)).toEqual([0]);
    expect(itemsInLasso([a], [[0, 0], [5, 5]])).toEqual([]);                  // under three points: no loop
  });
});

describe("WB6 — scaling: geometry", () => {
  it("an item scales about the given centre, its line with it; a text's letters and width scale, its width choice stays", () => {
    const s = scaledBy(ink([[0, 0], [100, 50]]), 2, 50, 25);
    expect(s.points.map(([x, y]) => [x, y])).toEqual([[-50, -25], [150, 75]]);
    expect(s.width).toBe(8);
    expect(s.points[0][2]).toBe(-1);                                            // pressure kept
    const t = scaledBy({ kind: "text", color: "ink", width: 4, points: [[100, 50, -1]], text: "abc", size: 20, tw: 60 }, 0.5, 100, 50);
    expect([t.size, t.tw, t.width, t.points[0][0]]).toEqual([10, 30, 4, 100]);
  });
});

describe("WB7 — a picture on the board: geometry", () => {
  const pic: BoardItem = { kind: "image", color: "ink", width: 1, points: [[100, 50, -1], [300, 150, -1]], src: "data:image/png;base64,AAAA" };
  it("is picked anywhere on it, counts in the bounds as its rectangle, and scales without changing its width", () => {
    expect(hits(pic, 200, 100, 2)).toBe(true);                                  // its middle (not only its edge)
    expect(hits(pic, 320, 100, 2)).toBe(false);
    expect(boundsOf([pic])).toEqual({ minX: 100, minY: 50, maxX: 300, maxY: 150 });
    const big = scaledBy(pic, 2, 200, 100);
    expect(big.points.map(([x, y]) => [x, y])).toEqual([[0, 0], [400, 200]]);
    expect([big.width, big.src]).toEqual([1, pic.src]);
  });
});

describe("WB1 — the scratch pad as a whiteboard", () => {
  it("the scratch pad's panel can fill the screen; the board and the notes stay", () => {
    const panel = openPad();
    fireEvent.change(within(panel).getByLabelText("ملاحظات"), { target: { value: "x = 2" } });
    stroke(within(panel).getByTestId("scratch-canvas"), 1, [10, 10], [60, 40]);
    fireEvent.click(within(panel).getByRole("button", { name: "ملء الشاشة" }));
    expect(panel.classList.contains("is-fullscreen")).toBe(true);
    expect(within(panel).getByTestId("tool-scratchPad").classList.contains("is-full")).toBe(true);
    expect(count(panel)).toBe("عدد الخطوط: 1");
    // in full screen the notes fold away to leave the board the room; one button brings them back, with what was typed
    fireEvent.click(within(panel).getByRole("button", { name: "إظهار الملاحظات" }));
    expect((within(panel).getByLabelText("ملاحظات") as HTMLTextAreaElement).value).toBe("x = 2");
    fireEvent.click(within(panel).getByRole("button", { name: "الخروج من ملء الشاشة" }));
    expect(panel.classList.contains("is-fullscreen")).toBe(false);
    expect(count(panel)).toBe("عدد الخطوط: 1");
  });
  it("undo and redo, by button and by Ctrl+Z / Ctrl+Y", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 10], [60, 10]);
    stroke(canvas, 2, [10, 50], [60, 50]);
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.keyDown(canvas, { key: "z", ctrlKey: true });
    expect(count(panel)).toBe("عدد الخطوط: 1");
    fireEvent.click(within(panel).getByRole("button", { name: "إعادة" }));
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    fireEvent.keyDown(canvas, { key: "y", ctrlKey: true });
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.click(within(panel).getByRole("button", { name: "مسح الرسم" }));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));      // even clearing can be undone
    expect(count(panel)).toBe("عدد الخطوط: 2");
  });
  it("the stroke eraser removes the whole stroke it touches, and only that one", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 10], [100, 10]);
    stroke(canvas, 2, [10, 100], [100, 100]);
    fireEvent.click(within(panel).getByRole("button", { name: "ممحاة الخطوط" }));
    stroke(canvas, 3, [50, 5], [52, 14]);
    expect(count(panel)).toBe("عدد الخطوط: 1");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).toBe("عدد الخطوط: 2");
  });
  it("shapes are one stroke each; the hand moves the board and draws nothing", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    for (const name of ["خط", "سهم", "مستطيل", "شكل بيضاوي"]) { fireEvent.click(within(panel).getByRole("button", { name })); stroke(canvas, 1, [10, 10], [80, 60]); }
    expect(count(panel)).toBe("عدد الخطوط: 4");
    fireEvent.click(within(panel).getByRole("button", { name: "تحريك اللوح" }));
    stroke(canvas, 2, [10, 10], [80, 60]);
    expect(count(panel)).toBe("عدد الخطوط: 4");
  });
  it("zoom − / + / 100 %", () => {
    const panel = openPad();
    const zoom = () => within(panel).getByTestId("scratch-zoom").textContent;
    expect(zoom()).toBe("100٪");
    fireEvent.click(within(panel).getByRole("button", { name: "تكبير" }));
    expect(zoom()).toBe("125٪");
    fireEvent.click(within(panel).getByRole("button", { name: "تصغير" }));
    fireEvent.click(within(panel).getByRole("button", { name: "تصغير" }));
    expect(zoom()).toBe("80٪");
    fireEvent.click(within(panel).getByRole("button", { name: "الحجم الفعلي 100٪" }));
    expect(zoom()).toBe("100٪");
  });
  it("palm rejection: once a stylus writes, a finger moves the board instead of drawing; the learner can switch it off", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const fingers = within(panel).getByRole("button", { name: "الإصبع يحرّك" });
    expect(fingers.getAttribute("aria-pressed")).toBe("false");
    stroke(canvas, 1, [10, 10], [60, 40], { pointerType: "touch" });            // before any stylus: a finger draws
    expect(count(panel)).toBe("عدد الخطوط: 1");
    stroke(canvas, 2, [10, 60], [60, 90], { pointerType: "pen", pressure: 0.7 });
    expect(count(panel)).toBe("عدد الخطوط: 2");
    expect(fingers.getAttribute("aria-pressed")).toBe("true");
    stroke(canvas, 3, [100, 10], [150, 40], { pointerType: "touch" });          // the palm / a finger: no stroke
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.click(fingers);
    stroke(canvas, 4, [100, 10], [150, 40], { pointerType: "touch" });
    expect(count(panel)).toBe("عدد الخطوط: 3");
  });
  it("the stylus's eraser end erases whole strokes whatever tool is chosen", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 10], [100, 10], { pointerType: "pen", pressure: 0.5 });
    stroke(canvas, 2, [50, 5], [52, 14], { pointerType: "pen", buttons: 32 });
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  it("«حفظ PNG» saves the drawing as a PNG to this computer (nothing is sent); it waits for a drawing", async () => {
    const png = new Blob(["png"], { type: "image/png" });
    const picture = vi.spyOn(board, "boardPicture").mockResolvedValue(png);
    const download = vi.spyOn(exportMod, "download").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const panel = openPad();
    const save = within(panel).getByTestId("scratch-save") as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    stroke(within(panel).getByTestId("scratch-canvas"), 1, [10, 10], [60, 40]);
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(download.mock.calls[0][0]).toBe(png);
    expect(download.mock.calls[0][1]).toMatch(/^scratch-\d{4}-\d{2}-\d{2}-\d{4}\.png$/);
    expect(picture.mock.calls[0][0]).toHaveLength(1);
    expect(within(panel).getByRole("status").textContent).toMatch(/حُفظت الصورة \(PNG\)/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("a picture the browser cannot make is said, never a silent failure", async () => {
    vi.spyOn(board, "boardPicture").mockResolvedValue(null);
    const download = vi.spyOn(exportMod, "download").mockImplementation(() => {});
    const panel = openPad();
    stroke(within(panel).getByTestId("scratch-canvas"), 1, [10, 10], [60, 40]);
    fireEvent.click(within(panel).getByTestId("scratch-save"));
    await waitFor(() => expect(within(panel).getByRole("status").textContent).toMatch(/تعذّر حفظ الصورة/));
    expect(download).not.toHaveBeenCalled();
  });
  it("WB2 — «نص»: a click opens a box on the board; typing and a click elsewhere places the text; Esc places it and keeps the panel", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "نص" }));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 1, clientX: 200, clientY: 80 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    const box = within(panel).getByLabelText("نص على اللوح") as HTMLTextAreaElement;
    expect(box.getAttribute("dir")).toBe("rtl");
    fireEvent.change(box, { target: { value: "س = 5" } });
    fireEvent.blur(box);
    expect(within(panel).queryByLabelText("نص على اللوح")).toBeNull();
    expect(count(panel)).toBe("عدد الخطوط: 1");
    // a second text, placed with Esc: the panel stays open
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 2, clientX: 300, clientY: 200 });
    const box2 = within(panel).getByLabelText("نص على اللوح");
    fireEvent.change(box2, { target: { value: "x + 1" } });
    expect(box2.getAttribute("dir")).toBe("ltr");
    fireEvent.keyDown(box2, { key: "Escape" });
    expect(within(panel).queryByLabelText("نص على اللوح")).toBeNull();
    expect(panel.hidden).toBe(false);
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).toBe("عدد الخطوط: 1");
  });
  it("WB2 — an empty box adds nothing; a click on a text edits it; emptying it removes it (and that can be undone)", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "نص" }));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 1, clientX: 200, clientY: 80 });
    fireEvent.blur(within(panel).getByLabelText("نص على اللوح"));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 2, clientX: 200, clientY: 80 });
    fireEvent.change(within(panel).getByLabelText("نص على اللوح"), { target: { value: "مرحبا" } });
    fireEvent.blur(within(panel).getByLabelText("نص على اللوح"));
    // a click inside the text opens it again, with its words
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 3, clientX: 190, clientY: 80 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 190, clientY: 80 });
    const again = within(panel).getByLabelText("نص على اللوح") as HTMLTextAreaElement;
    expect(again.value).toBe("مرحبا");
    fireEvent.change(again, { target: { value: "مرحبا بكم" } });
    fireEvent.blur(again);
    expect(count(panel)).toBe("عدد الخطوط: 1");
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 4, clientX: 190, clientY: 80 });
    fireEvent.pointerUp(canvas, { pointerId: 4, clientX: 190, clientY: 80 });
    expect((within(panel).getByLabelText("نص على اللوح") as HTMLTextAreaElement).value).toBe("مرحبا بكم");
    fireEvent.change(within(panel).getByLabelText("نص على اللوح"), { target: { value: "" } });
    fireEvent.blur(within(panel).getByLabelText("نص على اللوح"));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).toBe("عدد الخطوط: 1");
  });
  it("WB2 — a colour chosen while writing colours the text, and the box stays open; T chooses the tool", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.keyDown(canvas, { key: "t" });
    expect(within(panel).getByRole("button", { name: "نص" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 1, clientX: 200, clientY: 80 });
    fireEvent.click(within(panel).getByRole("button", { name: "أحمر" }));
    const box = within(panel).getByLabelText("نص على اللوح") as HTMLTextAreaElement;
    expect(box.style.color).toBe("#dc2626");
  });
  it("WB3 — «نص»: pressing on a text and dragging moves it (one undo step); a click without moving edits it", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const box = () => within(panel).queryByLabelText("نص على اللوح") as HTMLTextAreaElement | null;
    fireEvent.click(within(panel).getByRole("button", { name: "نص" }));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 1, clientX: 200, clientY: 80 });
    fireEvent.change(box()!, { target: { value: "مرحبا" } });
    fireEvent.blur(box()!);
    // drag it 200 px down and 100 px left
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 2, clientX: 190, clientY: 80 });
    expect(box()).toBeNull();                                     // a press on a text does not open it yet
    fireEvent.pointerMove(canvas, { pointerId: 2, buttons: 1, clientX: 140, clientY: 180 });
    fireEvent.pointerMove(canvas, { pointerId: 2, buttons: 1, clientX: 90, clientY: 280 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 90, clientY: 280 });
    expect(box()).toBeNull();                                     // a drag never opens the box
    expect(count(panel)).toBe("عدد الخطوط: 1");                   // moved, not copied
    // the text is now where it was dropped: a click there edits it; a click at the old place starts a new text
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 3, clientX: 90, clientY: 280 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 90, clientY: 280 });
    expect(box()!.value).toBe("مرحبا");
    fireEvent.blur(box()!);
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 4, clientX: 190, clientY: 80 });
    expect(box()!.value).toBe("");
    fireEvent.blur(box()!);
    // one undo puts it back where it was
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 5, clientX: 190, clientY: 80 });
    fireEvent.pointerUp(canvas, { pointerId: 5, clientX: 190, clientY: 80 });
    expect(box()!.value).toBe("مرحبا");
  });
  it("WB3 — a tiny slip of the pen (under 4 px) is a click: it edits, it does not move", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "نص" }));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 1, clientX: 200, clientY: 80 });
    fireEvent.change(within(panel).getByLabelText("نص على اللوح"), { target: { value: "abc" } });
    fireEvent.blur(within(panel).getByLabelText("نص على اللوح"));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 2, clientX: 210, clientY: 80 });
    fireEvent.pointerMove(canvas, { pointerId: 2, buttons: 1, clientX: 212, clientY: 82 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 212, clientY: 82 });
    expect((within(panel).getByLabelText("نص على اللوح") as HTMLTextAreaElement).value).toBe("abc");
    fireEvent.blur(within(panel).getByLabelText("نص على اللوح"));
    expect(within(panel).getByRole("button", { name: "تراجع" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));   // the only step is the text's creation
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  const at = (canvas: HTMLElement, id: number, x: number, y: number, extra: Record<string, unknown> = {}) => {
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: id, clientX: x, clientY: y, ...extra });
    fireEvent.pointerUp(canvas, { pointerId: id, clientX: x, clientY: y, ...extra });
  };
  const drag = (canvas: HTMLElement, id: number, from: [number, number], to: [number, number]) => {
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: id, clientX: from[0], clientY: from[1] });
    fireEvent.pointerMove(canvas, { pointerId: id, buttons: 1, clientX: (from[0] + to[0]) / 2, clientY: (from[1] + to[1]) / 2 });
    fireEvent.pointerMove(canvas, { pointerId: id, buttons: 1, clientX: to[0], clientY: to[1] });
    fireEvent.pointerUp(canvas, { pointerId: id, clientX: to[0], clientY: to[1] });
  };
  const lasso = (canvas: HTMLElement, id: number, path: [number, number][], extra: Record<string, unknown> = {}) => {
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: id, clientX: path[0][0], clientY: path[0][1], ...extra });
    for (const [x, y] of path.slice(1)) fireEvent.pointerMove(canvas, { pointerId: id, buttons: 1, clientX: x, clientY: y, ...extra });
    fireEvent.pointerUp(canvas, { pointerId: id, clientX: path[path.length - 1][0], clientY: path[path.length - 1][1], ...extra });
  };
  /** Ctrl+V as a browser gives it: the key, then the paste event (here with nothing copied on the device). */
  const ctrlV = (canvas: HTMLElement, files: File[] = []) => {
    fireEvent.keyDown(canvas, { key: "v", ctrlKey: true });
    fireEvent.paste(canvas, { clipboardData: { files, types: files.length ? ["Files"] : [], getData: () => "" } });
  };
  const selectionOf = (panel: HTMLElement) => within(panel).queryByTestId("scratch-selection")?.textContent ?? "";
  /** Which of the two test strokes the stroke eraser finds at a point (to see where they are now). */
  function strokesAt(panel: HTMLElement, canvas: HTMLElement, x: number, y: number) {
    const before = count(panel);
    fireEvent.click(within(panel).getByRole("button", { name: "ممحاة الخطوط" }));
    stroke(canvas, 90, [x, y - 2], [x, y + 2]);
    const left = count(panel);
    if (left !== before) fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));   // put back only what it erased
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    return left;
  }
  it("WB4 — «تحديد»: a click selects a stroke; dragging it moves it (one undo step); a click on empty board clears", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    stroke(canvas, 2, [10, 200], [100, 200]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 3, 50, 20);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    drag(canvas, 4, [50, 20], [350, 120]);                              // moves the first stroke 300 right, 100 down
    expect(count(panel)).toBe("عدد الخطوط: 2");
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                      // still selected after the move
    expect(strokesAt(panel, canvas, 350, 120)).toBe("عدد الخطوط: 1");   // it is at its new place…
    expect(strokesAt(panel, canvas, 50, 20)).toBe("عدد الخطوط: 2");     // …and no longer at the old one
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(strokesAt(panel, canvas, 50, 20)).toBe("عدد الخطوط: 1");     // one undo puts it back
    at(canvas, 5, 500, 300);
    expect(selectionOf(panel)).toBe("");
  });
  it("WB5 — a lasso takes several; Shift+click adds / removes one; the group moves together", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 2, [10, 60], [100, 120]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    lasso(canvas, 3, [[0, 0], [130, 0], [130, 140], [0, 140], [0, 5]]);    // a free-hand loop round both
    expect(selectionOf(panel)).toMatch(/محدد: 2/);
    at(canvas, 4, 50, 20, { shiftKey: true });
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    at(canvas, 5, 50, 20, { shiftKey: true });
    expect(selectionOf(panel)).toMatch(/محدد: 2/);
    drag(canvas, 6, [100, 90], [400, 90]);                              // pressing the rectangle's edge moves both
    expect(strokesAt(panel, canvas, 350, 20)).toBe("عدد الخطوط: 1");
    expect(strokesAt(panel, canvas, 400, 90)).toBe("عدد الخطوط: 1");
  });
  it("WB4 — Delete removes the selection; Ctrl+A selects all; Esc clears without closing the panel; arrows nudge", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    stroke(canvas, 2, [10, 200], [100, 200]);
    fireEvent.keyDown(canvas, { key: "a", ctrlKey: true });
    expect(within(panel).getByRole("button", { name: "تحديد" }).getAttribute("aria-pressed")).toBe("true");
    expect(selectionOf(panel)).toMatch(/محدد: 2/);
    fireEvent.keyDown(canvas, { key: "Escape" });
    expect(selectionOf(panel)).toBe("");
    expect(panel.hidden).toBe(false);
    at(canvas, 3, 50, 200);
    for (let i = 0; i < 3; i++) fireEvent.keyDown(canvas, { key: "ArrowDown", shiftKey: true });   // 30 px down
    expect(strokesAt(panel, canvas, 50, 230)).toBe("عدد الخطوط: 1");
    at(canvas, 4, 50, 230);
    fireEvent.keyDown(canvas, { key: "Delete" });
    expect(count(panel)).toBe("عدد الخطوط: 1");
    expect(selectionOf(panel)).toBe("");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).toBe("عدد الخطوط: 2");
  });
  it("WB4 — a colour or a width chosen with a selection restyles it (one undo step); the delete button too", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    expect((within(panel).getByRole("button", { name: "حذف المحدد" }) as HTMLButtonElement).disabled).toBe(true);
    at(canvas, 2, 50, 20);
    fireEvent.click(within(panel).getByRole("button", { name: "أحمر" }));
    fireEvent.click(within(panel).getByRole("button", { name: "عريض" }));
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    // restyled twice → two undo steps back to the first stroke alone (then the stroke itself)
    fireEvent.click(within(panel).getByRole("button", { name: "حذف المحدد" }));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).toBe("عدد الخطوط: 1");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  it("WB5 — a lasso round one item leaves its neighbour; Shift+lasso adds to the selection", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    stroke(canvas, 2, [200, 20], [300, 20]);
    stroke(canvas, 3, [10, 200], [100, 200]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    // a loop round the first stroke that brushes the start of the second: only the first
    lasso(canvas, 4, [[0, 0], [215, 0], [215, 40], [0, 40], [0, 2]]);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    lasso(canvas, 5, [[0, 180], [120, 180], [120, 220], [0, 220], [0, 182]], { shiftKey: true });
    expect(selectionOf(panel)).toMatch(/محدد: 2/);
    lasso(canvas, 6, [[400, 400], [500, 400], [500, 500], [400, 500]]);        // a loop round nothing clears it
    expect(selectionOf(panel)).toBe("");
  });
  /** Is there a stroke at this point? (the stroke eraser is tried there, and what it erased is put back) */
  const found = (panel: HTMLElement, canvas: HTMLElement, x: number, y: number) => {
    const before = count(panel);
    return strokesAt(panel, canvas, x, y) !== before;
  };
  it("WB6 — copy and paste: the copy lands a step lower-right and is selected; each paste a step further; one undo each", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    expect((within(panel).getByRole("button", { name: "لصق" }) as HTMLButtonElement).disabled).toBe(true);
    at(canvas, 2, 50, 20);
    fireEvent.keyDown(canvas, { key: "c", ctrlKey: true });
    ctrlV(canvas);
    expect(count(panel)).toBe("عدد الخطوط: 2");
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                              // the pasted copy is selected
    expect(found(panel, canvas, 50, 40)).toBe(true);                            // the copy, 20 px lower (and right)
    expect(found(panel, canvas, 50, 20)).toBe(true);                            // the original, where it was
    expect(found(panel, canvas, 50, 60)).toBe(false);
    fireEvent.click(within(panel).getByRole("button", { name: "لصق" }));
    expect(count(panel)).toBe("عدد الخطوط: 3");
    expect(found(panel, canvas, 50, 60)).toBe(true);                            // the second paste a step further
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).toBe("عدد الخطوط: 2");
  });
  it("WB6 — cut pastes back in place first; «تكرار» / Ctrl+D copies and pastes at once; the buttons wait for a selection", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    for (const name of ["نسخ", "تكرار", "تكبير المحدد", "تصغير المحدد"]) expect((within(panel).getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    at(canvas, 2, 50, 20);
    fireEvent.keyDown(canvas, { key: "x", ctrlKey: true });
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
    ctrlV(canvas);
    expect(count(panel)).toBe("عدد الخطوط: 1");
    expect(found(panel, canvas, 50, 20)).toBe(true);                            // back in its own place
    at(canvas, 3, 50, 20);
    fireEvent.click(within(panel).getByRole("button", { name: "تكرار" }));
    expect(count(panel)).toBe("عدد الخطوط: 2");
    expect(found(panel, canvas, 50, 40)).toBe(true);
    at(canvas, 4, 50, 40);                                                      // (looking cleared the selection)
    fireEvent.keyDown(canvas, { key: "d", ctrlKey: true });                    // the duplicate, duplicated
    expect(count(panel)).toBe("عدد الخطوط: 3");
  });
  it("WB6 — «تكبير المحدد» / «تصغير المحدد» and + / −: the selection grows and shrinks about its centre (one undo step each)", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [100, 100], [200, 100]);                                  // centre 150; ends at 100 and 200
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    expect(found(panel, canvas, 75, 100)).toBe(false);                         // (looking clears the selection: select after)
    at(canvas, 2, 150, 100);
    fireEvent.click(within(panel).getByRole("button", { name: "تكبير المحدد" }));
    fireEvent.click(within(panel).getByRole("button", { name: "تكبير المحدد" }));   // ×1.5625: ends near 72 and 228
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(found(panel, canvas, 75, 100)).toBe(true);
    at(canvas, 3, 150, 100);
    for (let i = 0; i < 2; i++) fireEvent.keyDown(canvas, { key: "-" });     // ×0.8² = ×0.64, and 1.5625 × 0.64 = 1: back to 100 … 200
    expect(found(panel, canvas, 75, 100)).toBe(false);
    expect(found(panel, canvas, 105, 100)).toBe(true);
    at(canvas, 4, 150, 100);
    fireEvent.keyDown(canvas, { key: "-" });                                     // ×0.8: ends near 110 and 190
    expect(found(panel, canvas, 92, 100)).toBe(false);                         // 18 px from the new end (the eraser reaches ~12)
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));      // one step back
    expect(found(panel, canvas, 92, 100)).toBe(true);                          // 8 px from the end at 100 again
  });
  it("WB6 — a press inside the selection's frame, between the lines of an outline, moves the selection (not a new lasso)", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 1, [100, 100], [300, 200]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 2, 100, 150);                                                    // its left side
    drag(canvas, 3, [200, 150], [400, 150]);                                    // pressed in its empty middle
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(found(panel, canvas, 300, 150)).toBe(true);                          // the left side is now at 300
    expect(found(panel, canvas, 100, 150)).toBe(false);
    lasso(canvas, 4, [[600, 400], [700, 400], [700, 500], [600, 500]]);         // outside the frame: a lasso, round nothing
    expect(selectionOf(panel)).toBe("");
  });
  const PNG = () => new File([new Uint8Array([137, 80, 78, 71])], "shot.png", { type: "image/png" });
  const readAs = (w = 800, h = 400) => vi.spyOn(board, "readImageFile").mockResolvedValue({ src: "data:image/png;base64,AAAA", w, h });
  it("WB7 — Ctrl+V of a picture copied on this device puts it on the board, centred, at most 480 × 360, and selected", async () => {
    const read = readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    ctrlV(canvas, [PNG()]);
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 1"));
    expect(read).toHaveBeenCalledTimes(1);
    expect(within(panel).getByRole("button", { name: "تحديد" }).getAttribute("aria-pressed")).toBe("true");
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(within(panel).getByRole("status").textContent).toMatch(/أُدرجت الصورة/);
    // 800 × 400 → 480 × 240 round the middle of the board (320, 180): from 80 to 560 and from 60 to 300
    expect(found(panel, canvas, 320, 180)).toBe(true);
    expect(found(panel, canvas, 100, 80)).toBe(true);
    expect(found(panel, canvas, 40, 180)).toBe(false);
    expect(found(panel, canvas, 320, 340)).toBe(false);
  });
  it("WB7 — a picture pasted wins over the board's own copy (one paste, not two); the board's copy alone still pastes", async () => {
    const read = readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    stroke(canvas, 1, [10, 20], [100, 20]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 2, 50, 20);
    fireEvent.keyDown(canvas, { key: "c", ctrlKey: true });
    ctrlV(canvas, [PNG()]);
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 2"));
    await new Promise(r => setTimeout(r, 20));                                  // the board's own paste never follows
    expect(count(panel)).toBe("عدد الخطوط: 2");
    expect(read).toHaveBeenCalledTimes(1);                                      // it was the picture that landed
    expect(within(panel).getByRole("status").textContent).toMatch(/أُدرجت الصورة/);
    expect(found(panel, canvas, 320, 180)).toBe(true);                          // in the middle, not the copy beside the line
    // a Ctrl+V whose paste event never reaches the board: the board's own copy is pasted
    fireEvent.keyDown(canvas, { key: "v", ctrlKey: true });
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 3"));
  });
  it("WB7 — «إدراج صورة» and a dropped file insert a picture", async () => {
    readAs(100, 100);
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    expect(within(panel).getByRole("button", { name: "إدراج صورة" })).toBeTruthy();
    fireEvent.change(within(panel).getByTestId("scratch-image-file"), { target: { files: [PNG()] } });
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 1"));
    fireEvent.drop(canvas, { clientX: 500, clientY: 300, dataTransfer: { files: [PNG()], types: ["Files"] } });
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 2"));
    // (where a drop lands is checked in Chromium: this test DOM gives a drop event no pointer position, and the picture then goes to the middle)
  });
  it("WB7 — what is not a picture, a picture over 15 MB, or one the browser cannot read is refused and said; nothing is added", async () => {
    vi.spyOn(board, "readImageFile").mockRejectedValue(new Error("decode"));
    const panel = openPad();
    const input = within(panel).getByTestId("scratch-image-file");
    fireEvent.change(input, { target: { files: [new File(["x"], "a.txt", { type: "text/plain" })] } });
    await waitFor(() => expect(within(panel).getByRole("status").textContent).toMatch(/ليس صورة/));
    const huge = PNG(); Object.defineProperty(huge, "size", { value: 16 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [huge] } });
    await waitFor(() => expect(within(panel).getByRole("status").textContent).toMatch(/أكبر من 15 ميغابايت/));
    fireEvent.change(input, { target: { files: [PNG()] } });
    await waitFor(() => expect(within(panel).getByRole("status").textContent).toMatch(/تعذّر قراءة الصورة/));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  it("WB7 — a paste into the notes, or into a text being written on the board, stays that field's own: no picture lands", async () => {
    const read = readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const files = () => ({ clipboardData: { files: [PNG()], types: ["Files"], getData: () => "" } });
    fireEvent.paste(within(panel).getByLabelText("ملاحظات"), files());
    fireEvent.click(within(panel).getByRole("button", { name: "نص" }));
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: 1, clientX: 200, clientY: 80 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    fireEvent.paste(within(panel).getByLabelText("نص على اللوح"), files());
    await new Promise(r => setTimeout(r, 20));
    expect(read).not.toHaveBeenCalled();
    expect(within(panel).getByLabelText("نص على اللوح")).toBeTruthy();          // still writing
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  const pic = (x0: number, y0: number, x1: number, y1: number, more: Partial<BoardItem> = {}): BoardItem =>
    ({ kind: "image", color: "ink", width: 1, points: [[x0, y0, -1], [x1, y1, -1]], src: "data:image/png;base64,AAAA", ...more });
  const boxOf = (it: BoardItem | null) => (it ? [it.points[0][0], it.points[0][1], it.points[1][0], it.points[1][1]] : null);
  it("WB8 — a quarter turn swaps the box about its centre and counts the turns; four turns are the start again", () => {
    const a = pic(0, 0, 200, 100);
    const r = rotatedImage(a);
    expect(boxOf(r)).toEqual([50, -50, 150, 150]);
    expect(r.rot).toBe(1);
    expect(r.src).toBe(a.src);
    const back = rotatedImage(rotatedImage(rotatedImage(r)));
    expect(back.rot).toBe(0);
    expect(boxOf(back)).toEqual([0, 0, 200, 100]);
  });
  it("WB8 — a crop keeps the part inside the rectangle, as fractions of the picture before turning; crops add up; nothing / all is no crop", () => {
    const a = pic(0, 0, 200, 100);
    const c = croppedImage(a, { minX: 50, minY: 25, maxX: 150, maxY: 75 })!;
    expect(c.crop).toEqual([0.25, 0.25, 0.5, 0.5]);
    expect(boxOf(c)).toEqual([50, 25, 150, 75]);
    // a rectangle dragged from bottom-right to top-left, and reaching past the picture: only the part on the picture counts
    const again = croppedImage(c, { minX: 100, minY: 500, maxX: -40, maxY: -40 })!;
    expect(again.crop).toEqual([0.25, 0.25, 0.25, 0.5]);
    expect(boxOf(again)).toEqual([50, 25, 100, 75]);
    // a picture on its side (one turn): the left half shown is the bottom half of the picture
    const side = croppedImage(pic(0, 0, 200, 100, { rot: 1 }), { minX: 0, minY: 0, maxX: 100, maxY: 100 })!;
    expect(side.crop).toEqual([0, 0.5, 1, 0.5]);
    expect(side.rot).toBe(1);
    // upside down (two turns): the top-left quarter shown is the bottom-right quarter of the picture
    expect(croppedImage(pic(0, 0, 200, 100, { rot: 2 }), { minX: 0, minY: 0, maxX: 100, maxY: 50 })!.crop).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(croppedImage(a, { minX: 300, minY: 0, maxX: 400, maxY: 100 })).toBeNull();     // off the picture
    expect(croppedImage(a, { minX: 10, minY: 10, maxX: 12, maxY: 60 })).toBeNull();       // too thin
    expect(croppedImage(a, { minX: -5, minY: -5, maxX: 205, maxY: 105 })).toBeNull();     // the whole picture
  });
  it("WB8 — «تدوير الصورة» turns the selected picture about its centre (one undo step); off for a selection without a picture", async () => {
    readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const turn = within(panel).getByRole("button", { name: "تدوير الصورة" });
    expect(turn.hasAttribute("disabled")).toBe(true);
    ctrlV(canvas, [PNG()]);                                                     // 480 × 240: 80 … 560, 60 … 300
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 1"));
    expect(turn.hasAttribute("disabled")).toBe(false);
    fireEvent.click(turn);                                                      // 240 × 480 round (320, 180): 200 … 440, −60 … 420
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(found(panel, canvas, 100, 180)).toBe(false);
    expect(found(panel, canvas, 320, 400)).toBe(true);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(found(panel, canvas, 100, 180)).toBe(true);
    expect(found(panel, canvas, 320, 400)).toBe(false);
    // a line selected: no picture to turn, none to crop
    fireEvent.click(within(panel).getByRole("button", { name: "قلم" }));
    stroke(canvas, 7, [600, 500], [700, 500]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 8, 650, 500);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(turn.hasAttribute("disabled")).toBe(true);
    expect(within(panel).getByRole("button", { name: "قص الصورة" }).hasAttribute("disabled")).toBe(true);
  });
  it("WB8 — «قص الصورة»: a rectangle dragged over the picture keeps only that part (one undo step); Esc leaves without cropping", async () => {
    readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const crop = within(panel).getByRole("button", { name: "قص الصورة" });
    ctrlV(canvas, [PNG()]);                                                     // 80 … 560, 60 … 300
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 1"));
    // Esc: no crop, the picture stays selected, and a drag on it moves it again
    fireEvent.click(crop);
    expect(crop.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(canvas, { key: "Escape" });
    expect(crop.getAttribute("aria-pressed")).toBe("false");
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    // a crop to 300 … 560, 100 … 300 (the rectangle reaches past the picture)
    fireEvent.click(crop);
    expect(within(panel).getByRole("status").textContent).toMatch(/اسحب مستطيلًا/);
    drag(canvas, 2, [300, 100], [640, 420]);
    expect(crop.getAttribute("aria-pressed")).toBe("false");
    expect(within(panel).getByRole("status").textContent).toMatch(/قُصّت الصورة/);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(count(panel)).toBe("عدد الخطوط: 1");                                // the same picture, not a copy
    expect(found(panel, canvas, 100, 80)).toBe(false);
    expect(found(panel, canvas, 280, 200)).toBe(false);
    expect(found(panel, canvas, 500, 250)).toBe(true);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(found(panel, canvas, 100, 80)).toBe(true);
  });
  it("WB8 — a crop rectangle that misses the picture crops nothing and keeps cropping on", async () => {
    readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const crop = within(panel).getByRole("button", { name: "قص الصورة" });
    ctrlV(canvas, [PNG()]);
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 1"));
    fireEvent.click(crop);
    drag(canvas, 2, [600, 320], [700, 400]);                                    // beside the picture
    expect(crop.getAttribute("aria-pressed")).toBe("true");
    expect(within(panel).getByRole("status").textContent).toMatch(/داخل الصورة/);
    expect(within(panel).getByRole("button", { name: "تراجع" }).hasAttribute("disabled")).toBe(false);   // only the insert to undo
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(count(panel)).not.toMatch(/عدد الخطوط/);                              // that one undo removed the picture: no crop step
  });
  it("WB9 — a cropped picture shown whole again: same scale, the part shown stays in place; turned pictures too; uncropped is no change", () => {
    const a = pic(0, 0, 200, 100);
    expect(uncroppedImage(a)).toBeNull();
    const c = croppedImage(a, { minX: 50, minY: 25, maxX: 150, maxY: 75 })!;
    const back = uncroppedImage(c)!;
    expect(boxOf(back)).toEqual([0, 0, 200, 100]);
    expect(back.crop).toBeUndefined();
    // cropped, then moved and enlarged ×2: the picture comes back round the part, twice as large
    const moved = scaledBy({ ...c, points: c.points.map(([x, y, q]) => [x + 1000, y, q]) }, 2, 1100, 50);
    expect(boxOf(uncroppedImage(moved)!)).toEqual([900, -50, 1300, 150]);
    // a picture on its side, its bottom half shown on the left: whole again, as before the crop
    const side = croppedImage(pic(0, 0, 200, 100, { rot: 1 }), { minX: 0, minY: 0, maxX: 100, maxY: 100 })!;
    expect(boxOf(uncroppedImage(side)!)).toEqual([0, 0, 200, 100]);
    // every turn, a crop off-centre: whole again is exactly the box before the crop
    for (const rot of [0, 1, 2, 3]) {
      const before = pic(10, 20, 250, 140, { rot });
      const cut = croppedImage(before, { minX: 30, minY: 70, maxX: 110, maxY: 130 })!;
      const whole = uncroppedImage(cut)!;
      boxOf(whole)!.forEach((v, k) => expect(v).toBeCloseTo(boxOf(before)![k], 9));
      // and cropping twice comes back to the same box too
      const twice = uncroppedImage(croppedImage(cut, { minX: 40, minY: 80, maxX: 90, maxY: 120 })!)!;
      boxOf(twice)!.forEach((v, k) => expect(v).toBeCloseTo(boxOf(before)![k], 9));
    }
  });
  it("WB9 — «استعادة الصورة كاملة»: off until a cropped picture is selected; brings the whole picture back in one undo step", async () => {
    readAs();
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const whole = within(panel).getByRole("button", { name: "استعادة الصورة كاملة" });
    ctrlV(canvas, [PNG()]);                                                     // 80 … 560, 60 … 300
    await waitFor(() => expect(count(panel)).toBe("عدد الخطوط: 1"));
    expect(whole.hasAttribute("disabled")).toBe(true);                         // not cropped
    fireEvent.click(within(panel).getByRole("button", { name: "قص الصورة" }));
    drag(canvas, 2, [300, 100], [640, 420]);                                    // keeps 300 … 560, 100 … 300
    expect(whole.hasAttribute("disabled")).toBe(false);
    fireEvent.click(whole);
    expect(within(panel).getByRole("status").textContent).toMatch(/أُعيدت الصورة كاملة/);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    expect(whole.hasAttribute("disabled")).toBe(true);
    expect(count(panel)).toBe("عدد الخطوط: 1");
    expect(found(panel, canvas, 100, 80)).toBe(true);                          // the whole picture again, where it was
    expect(found(panel, canvas, 40, 180)).toBe(false);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));      // one step back: cropped again
    expect(found(panel, canvas, 100, 80)).toBe(false);
    expect(found(panel, canvas, 500, 250)).toBe(true);
  });
  // ── WB10: smart shapes ──
  let seed = 7;
  const shaky = (pts: [number, number][], j: number): board.Pt[] => pts.map(([x, y]) => [x + (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * j, y + (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * j, -1]);
  const along = (corners: [number, number][], per = 20, close = true): [number, number][] => {
    const out: [number, number][] = [], cs = close ? [...corners, corners[0]] : corners;
    for (let i = 0; i < cs.length - 1; i++) for (let k = 0; k < per; k++) out.push([cs[i][0] + (cs[i + 1][0] - cs[i][0]) * k / per, cs[i][1] + (cs[i + 1][1] - cs[i][1]) * k / per]);
    out.push(cs[cs.length - 1]);
    return out;
  };
  const round = (cx: number, cy: number, rx: number, ry: number, turn = 1.05, from = 0, n = 60): [number, number][] =>
    Array.from({ length: n + 1 }, (_, i) => { const t = from + (i / n) * Math.PI * 2 * turn; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  const near = (got: board.Pt[], want: [number, number][], tol: number) => {
    expect(got.length).toBe(want.length);
    got.forEach((q, i) => { expect(Math.abs(q[0] - want[i][0])).toBeLessThanOrEqual(tol); expect(Math.abs(q[1] - want[i][1])).toBeLessThanOrEqual(tol); });
  };
  it("WB10 — shapes drawn by a shaky hand are recognised: line (levelled), circle, ellipse, rectangle, square, triangle, four-sided", () => {
    seed = 7;
    for (const j of [2, 6, 10]) {
      const line = recognizeShape(shaky(along([[100, 100], [400, 108]], 30, false), j))!;
      expect([line.kind, line.name]).toEqual(["line", "خط مستقيم"]);
      expect(line.points[1][1]).toBe(line.points[0][1]);                     // 1.5° off level: levelled
      expect(recognizeShape(shaky(along([[100, 100], [300, 260]], 30, false), j))!.kind).toBe("line");   // a slanted line stays slanted
      const circle = recognizeShape(shaky(round(200, 200, 80, 80), j))!;
      expect([circle.kind, circle.name]).toEqual(["ellipse", "دائرة"]);
      const [a, b] = circle.points;
      expect(b[0] - a[0]).toBeCloseTo(b[1] - a[1], 9);                        // a true circle
      near(circle.points, [[120, 120], [280, 280]], 6);
      expect(recognizeShape(shaky(round(200, 200, 80, 80, 0.93, 1), j))!.name).toBe("دائرة");   // not quite closed
      expect(recognizeShape(shaky(round(200, 200, 140, 60), j))!.name).toBe("شكل بيضاوي");
      const rect = recognizeShape(shaky(along([[250, 100], [400, 100], [400, 250], [100, 250], [100, 100]]), j))!;   // begun mid-side
      expect([rect.kind, rect.name]).toEqual(["rect", "مستطيل"]);
      near(rect.points, [[100, 100], [400, 250]], 6);
      expect(recognizeShape(shaky(along([[100, 100], [250, 100], [250, 255], [100, 255]]), j))!.name).toBe("مربع");
      const tri = recognizeShape(shaky(along([[200, 100], [320, 300], [80, 300]]), j))!;
      expect([tri.kind, tri.name]).toEqual(["polygon", "مثلث"]);
      near(tri.points, [[200, 100], [320, 300], [80, 300]], 7);
      const diamond = recognizeShape(shaky(along([[200, 100], [300, 200], [200, 300], [100, 200]]), j))!;
      expect([diamond.kind, diamond.name]).toEqual(["polygon", "شكل رباعي"]);
      near(diamond.points, [[200, 100], [300, 200], [200, 300], [100, 200]], 7);
    }
  });
  it("WB10 — what is not clearly a shape stays as written: open strokes, curves, a spiral, writing, a small letter, five or six corners", () => {
    seed = 7;
    for (const j of [2, 6, 10]) {
      expect(recognizeShape(shaky(along([[100, 100], [200, 300], [300, 100]], 20, false), j))).toBeNull();          // V
      expect(recognizeShape(shaky(round(200, 200, 80, 80, 0.5), j))).toBeNull();                                    // U
      expect(recognizeShape(shaky(round(200, 200, 80, 80, 0.75), j))).toBeNull();                                   // three quarters
      expect(recognizeShape(shaky(Array.from({ length: 80 }, (_, i) => [200 + (20 + i) * Math.cos(i / 6), 200 + (20 + i) * Math.sin(i / 6)] as [number, number]), j))).toBeNull();
      expect(recognizeShape(shaky(along([[100, 100], [130, 200], [160, 100], [190, 200], [220, 100], [250, 200]], 10, false), j))).toBeNull();
      expect(recognizeShape(shaky(round(200, 200, 12, 14), 1))).toBeNull();                                         // an «o»
      const corners = (n: number) => Array.from({ length: n }, (_, i) => [200 + 100 * Math.cos(i * 2 * Math.PI / n - Math.PI / 2), 200 + 100 * Math.sin(i * 2 * Math.PI / n - Math.PI / 2)] as [number, number]);
      expect(recognizeShape(shaky(along(corners(5)), j))).toBeNull();
      expect(recognizeShape(shaky(along(corners(6)), j))).toBeNull();
    }
    expect(recognizeShape([[0, 0, -1], [100, 0, -1]])).toBeNull();                                                 // too few points
    expect(recognizeShape(shaky(round(200, 200, 30, 30), 1), 200)).toBeNull();                                     // smaller than asked
  });
  it("WB10 — a four-sided shape is drawn as straight sides round its corners, and is hit, bounded and scaled like any item", () => {
    const tri: BoardItem = { kind: "polygon", color: "ink", width: 4, points: [[200, 100, -1], [320, 300, -1], [80, 300, -1]] };
    expect(outline(tri)).toEqual([[200, 100], [320, 300], [80, 300], [200, 100]]);
    expect(hits(tri, 140, 200, 3)).toBe(true);                                // on the closing side
    expect(hits(tri, 200, 220, 3)).toBe(false);                               // inside, away from the sides
    expect(boundsOf([tri])).toEqual({ minX: 78, minY: 98, maxX: 322, maxY: 302 });
    expect(outline(scaledBy(tri, 0.5, 200, 200))[0]).toEqual([200, 150]);
  });
  const draw = (canvas: HTMLElement, id: number, pts: [number, number][]) => {
    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, pointerId: id, clientX: pts[0][0], clientY: pts[0][1] });
    for (const [x, y] of pts.slice(1)) fireEvent.pointerMove(canvas, { pointerId: id, buttons: 1, clientX: x, clientY: y });
    fireEvent.pointerUp(canvas, { pointerId: id, clientX: pts[pts.length - 1][0], clientY: pts[pts.length - 1][1] });
  };
  const flat = (p: board.Pt[]) => p.map(([x, y]) => [x, y] as [number, number]);
  it("WB10 — «أشكال ذكية»: a circle drawn with the pen becomes a circle; one undo gives back the stroke as drawn, a second removes it", () => {
    seed = 7;
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    const smart = within(panel).getByRole("button", { name: "أشكال ذكية" });
    expect(smart.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(smart);
    expect(smart.getAttribute("aria-pressed")).toBe("true");
    expect(within(panel).getByRole("button", { name: "قلم" }).getAttribute("aria-pressed")).toBe("true");   // the pen is taken
    draw(canvas, 1, flat(shaky(round(300, 200, 80, 80), 4)));
    expect(count(panel)).toBe("عدد الخطوط: 1");
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح رسمك دائرة/);
    // the clean circle is on the board: the eraser finds it on its rim at the far left (220, 200), not in its middle
    expect(found(panel, canvas, 300, 200)).toBe(false);
    expect(found(panel, canvas, 221, 200)).toBe(true);
    const undo = within(panel).getByRole("button", { name: "تراجع" });
    fireEvent.click(undo);
    expect(count(panel)).toBe("عدد الخطوط: 1");                               // the stroke as drawn
    fireEvent.click(undo);
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  it("WB10 — without «أشكال ذكية», with the highlighter, or for a small mark, what is drawn stays as drawn", () => {
    seed = 7;
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    const undo = within(panel).getByRole("button", { name: "تراجع" });
    draw(canvas, 1, flat(shaky(round(300, 200, 80, 80), 4)));                  // off: a stroke
    expect(within(panel).getByRole("status").textContent).not.toMatch(/أصبح رسمك/);
    fireEvent.click(undo);
    expect(count(panel)).not.toMatch(/عدد الخطوط/);                             // one step: nothing was redrawn
    fireEvent.click(within(panel).getByRole("button", { name: "أشكال ذكية" }));
    fireEvent.click(within(panel).getByRole("button", { name: "قلم تمييز" }));
    draw(canvas, 2, flat(shaky(round(300, 200, 80, 80), 4)));                  // the highlighter: left as drawn
    fireEvent.click(within(panel).getByRole("button", { name: "قلم" }));
    draw(canvas, 3, flat(shaky(round(600, 300, 12, 14), 1)));                  // a small «o» with the pen: left as written
    expect(within(panel).getByRole("status").textContent).not.toMatch(/أصبح رسمك/);
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(count(panel)).not.toMatch(/عدد الخطوط/);                             // one step each
  });
  const arrowPath = (a: [number, number], b: [number, number], head = 30, open = 0.5, style: "out-back" | "triangle" = "out-back"): [number, number][] => {
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const b1: [number, number] = [b[0] - head * Math.cos(t - open), b[1] - head * Math.sin(t - open)], b2: [number, number] = [b[0] - head * Math.cos(t + open), b[1] - head * Math.sin(t + open)];
    return [...along([a, b], 30, false), ...along(style === "out-back" ? [b, b1, b, b2] : [b, b1, b2, b], 6, false).slice(1)];
  };
  const vAt = (tip: [number, number], from: [number, number], head = 30, open = 0.5): [number, number][] => {
    const t = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
    return along([[tip[0] - head * Math.cos(t - open), tip[1] - head * Math.sin(t - open)], tip, [tip[0] - head * Math.cos(t + open), tip[1] - head * Math.sin(t + open)]], 6, false);
  };
  it("WB11 — an arrow in one stroke (shaft, then its head at the tip, out and back or as a triangle) is recognised, pointing to the tip", () => {
    seed = 7;
    for (const j of [2, 6, 10]) {
      const right = recognizeShape(shaky(arrowPath([100, 200], [400, 205]), j))!;
      expect([right.kind, right.name]).toEqual(["arrow", "سهم"]);
      near(right.points, [[100, 200], [400, 200]], 6);                         // levelled, pointing right
      const slanted = recognizeShape(shaky(arrowPath([300, 300], [120, 120], 35, 0.45, "triangle"), j))!;
      expect(slanted.kind).toBe("arrow");
      near(slanted.points, [[300, 300], [120, 120]], 7);                       // pointing up-left
      expect(recognizeShape(shaky(along([[100, 200], [400, 260]], 30, false), j))!.kind).toBe("line");   // no head: a line
      // one barb only: not an arrow (a hook at the end of a line)
      const hook = [...along([[100, 200], [400, 200]], 30, false), ...along([[400, 200], [370, 180]], 6, false).slice(1)];
      expect(recognizeShape(shaky(hook, j))?.kind).not.toBe("arrow");
    }
  });
  it("WB11 — a head drawn as its own stroke turns a line into an arrow at that end; elsewhere, or opening the wrong way, it does not", () => {
    seed = 7;
    const line: BoardItem = { kind: "line", color: "ink", width: 2, points: [[100, 200, -1], [400, 260, -1]] };
    for (const j of [2, 6, 10]) {
      expect(arrowHeadOn(line, shaky(vAt([400, 260], [100, 200]), j))).toBe("end");
      expect(arrowHeadOn(line, shaky(vAt([100, 200], [400, 260]), j))).toBe("start");
      expect(arrowHeadOn(line, shaky(vAt([250, 230], [100, 200]), j))).toBeNull();                 // in the middle
      expect(arrowHeadOn(line, shaky(vAt([400, 260], [700, 320]), j))).toBeNull();                 // a «<» opening forward
      expect(arrowHeadOn(line, shaky(vAt([600, 300], [100, 200]), j))).toBeNull();                 // far past the end
    }
    expect(arrowHeadOn({ ...line, kind: "rect" }, shaky(vAt([400, 260], [100, 200]), 2))).toBeNull();   // only a line takes a head
    // one barb only (a tick at the end, an angle mark): no head
    expect(arrowHeadOn(line, shaky(along([[374, 240], [400, 260]], 8, false), 2))).toBeNull();
    // the arrow points to the end the head was drawn at
    expect(headedLine(line, "end")).toEqual({ ...line, kind: "arrow", points: [line.points[0], line.points[1]] });
    expect(headedLine(line, "start")).toEqual({ ...line, kind: "arrow", points: [line.points[1], line.points[0]] });
  });
  it("WB11 — «أشكال ذكية»: a line, then a «V» at its end, become one arrow; one undo gives back the line and the «V» as drawn", () => {
    seed = 7;
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "أشكال ذكية" }));
    draw(canvas, 1, flat(shaky(along([[100, 200], [400, 204]], 30, false), 3)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح رسمك خط مستقيم/);
    draw(canvas, 2, flat(shaky(vAt([400, 200], [100, 200]), 3)));
    expect(count(panel)).toBe("عدد الخطوط: 1");                               // the «V» became the line's head
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح الخط سهمًا/);
    const undo = within(panel).getByRole("button", { name: "تراجع" });
    fireEvent.click(undo);
    expect(count(panel)).toBe("عدد الخطوط: 2");                               // the line and the «V» as drawn
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(count(panel)).toBe("عدد الخطوط: 1");                               // the line's own two steps: the stroke as drawn
    // drawn in one stroke, an arrow at once (the pen again: the check above took the stroke eraser)
    fireEvent.click(within(panel).getByRole("button", { name: "قلم" }));
    draw(canvas, 3, flat(shaky(arrowPath([100, 400], [400, 400]), 3)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح رسمك سهم/);
    expect(count(panel)).toBe("عدد الخطوط: 2");
  });
  it("WB12 — a head at an arrow's other end makes it double-headed; at its tip, or on a double-headed arrow, it is no head", () => {
    seed = 7;
    const arrow: BoardItem = { kind: "arrow", color: "ink", width: 2, points: [[100, 200, -1], [400, 260, -1]] };
    for (const j of [2, 6, 10]) {
      expect(arrowHeadOn(arrow, shaky(vAt([100, 200], [400, 260]), j))).toBe("start");
      expect(arrowHeadOn(arrow, shaky(vAt([400, 260], [100, 200]), j))).toBeNull();               // it already points there
      expect(arrowHeadOn({ ...arrow, both: true }, shaky(vAt([100, 200], [400, 260]), j))).toBeNull();
    }
    const double = headedLine(arrow, "start");
    expect(double).toEqual({ ...arrow, both: true });                          // same ends, a head at each
    expect(boundsOf([double])).toEqual(boundsOf([arrow]));                     // its frame already reaches round both ends
    const moved = scaledBy(double, 2, 0, 0);
    expect(moved.both).toBe(true);                                             // kept when resized (and so when moved or copied)
  });
  it("WB12 — «أشكال ذكية»: a line, a «V» at one end, a «V» at the other: one double-headed arrow; undo takes the second head back", () => {
    seed = 7;
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "أشكال ذكية" }));
    draw(canvas, 1, flat(shaky(along([[100, 200], [400, 204]], 30, false), 3)));
    draw(canvas, 2, flat(shaky(vAt([400, 200], [100, 200]), 3)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح الخط سهمًا/);
    draw(canvas, 3, flat(shaky(vAt([100, 200], [400, 200]), 3)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح السهم ذا رأسين/);
    expect(count(panel)).toBe("عدد الخطوط: 1");
    draw(canvas, 4, flat(shaky(vAt([400, 200], [100, 200]), 3)));              // a third head: none left to add, it stays a «V»
    expect(count(panel)).toBe("عدد الخطوط: 2");
    const undo = within(panel).getByRole("button", { name: "تراجع" });
    fireEvent.click(undo);                                                     // the third «V» goes
    fireEvent.click(undo);                                                     // the arrow and the second «V» as drawn
    expect(count(panel)).toBe("عدد الخطوط: 2");
    expect(within(panel).getByRole("button", { name: "إعادة" }).hasAttribute("disabled")).toBe(false);
  });
  // ── WB14: forward / backward ──
  const named = (n: string, x = 0): BoardItem => ({ kind: "pen", color: "ink", width: 2, points: [[x, 0, -1], [x + 10, 0, -1]], text: n });
  const names = (list: readonly BoardItem[]) => list.map(it => (it.kind === "eraser" ? "~" : it.text));
  it("WB14 — one layer forward / backward, or to the front / back; a selected group keeps its order; the selection follows", () => {
    const list = ["a", "b", "c", "d"].map((n, i) => named(n, i * 100));
    const f = reordered(list, [1], "forward") as { items: BoardItem[]; selected: number[] };
    expect(names(f.items)).toEqual(["a", "c", "b", "d"]);
    expect(f.selected).toEqual([2]);
    const b = reordered(list, [2], "backward") as { items: BoardItem[]; selected: number[] };
    expect([names(b.items), b.selected]).toEqual([["a", "c", "b", "d"], [1]]);
    const front = reordered(list, [2, 0], "front") as { items: BoardItem[]; selected: number[] };
    expect([names(front.items), front.selected]).toEqual([["b", "d", "a", "c"], [2, 3]]);
    const back = reordered(list, [3, 1], "back") as { items: BoardItem[]; selected: number[] };
    expect([names(back.items), back.selected]).toEqual([["b", "d", "a", "c"], [0, 1]]);
    const two = reordered(list, [0, 1], "forward") as { items: BoardItem[]; selected: number[] };
    expect([names(two.items), two.selected]).toEqual([["c", "a", "b", "d"], [1, 2]]);   // the pair moves up past one item, together
    const down = reordered(list, [2, 3], "backward") as { items: BoardItem[]; selected: number[] };
    expect([names(down.items), down.selected]).toEqual([["a", "c", "d", "b"], [1, 2]]);
    expect(reordered(list, [3], "forward")).toBeNull();                       // already on top
    expect(reordered(list, [2, 3], "forward")).toBeNull();                    // a group on top stays in its own order
    expect(reordered(list, [0, 1], "backward")).toBeNull();
    expect(reordered(list, [3], "front")).toBeNull();
    expect(reordered(list, [0], "backward")).toBeNull();                      // already at the bottom
    expect(reordered(list, [0, 1], "back")).toBeNull();
    expect(reordered(list, [], "front")).toBeNull();
    expect(names(list)).toEqual(["a", "b", "c", "d"]);                         // the board itself is not changed
  });
  it("WB14 — partial-eraser marks keep their places; crossing one that touches the item is refused, a far one is not", () => {
    const rub: BoardItem = { kind: "eraser", color: "ink", width: 4, points: [[0, -5, -1], [10, 5, -1]] };   // over «a» only
    const list = [named("a", 0), named("b", 100), rub, named("c", 200)];
    expect(reordered(list, [0], "front")).toBe("erased");                      // «a» above its own erasing: refused
    const under = reordered(list, [3], "back") as { items: BoardItem[]; selected: number[] };
    expect(names(under.items)).toEqual(["c", "a", "~", "b"]);                  // «c» is far from the mark: it may go under it
    expect(reordered([...list, named("d", 5)], [4], "back")).toBe("erased");   // «d» lies on the mark: under it, it would be erased
    const b = reordered(list, [1], "front") as { items: BoardItem[]; selected: number[] };
    expect([names(b.items), b.selected]).toEqual([["a", "c", "~", "b"], [3]]);   // the mark stays in its place; «b» is far from it
    const fwd = reordered(list, [0], "forward") as { items: BoardItem[]; selected: number[] };
    expect(names(fwd.items)).toEqual(["b", "a", "~", "c"]);                    // under the mark still: allowed
    expect(reordered(list, [2], "front")).toBeNull();                          // a mark itself is never reordered
  });
  /** WB16: the fill's colours and transparency sit behind the «تعبئة» button; open it (once) and give the group. */
  const fillGroup = (panel: HTMLElement) => {
    const open = within(panel).getByRole("button", { name: "تعبئة" });
    if (open.getAttribute("aria-expanded") !== "true") fireEvent.click(open);
    return within(panel).getByRole("group", { name: "تعبئة الأشكال" });
  };
  /** Two filled rectangles, A (100,100)–(300,250) drawn first and B (200,150)–(400,300) over it; then «تحديد». */
  const twoCards = (panel: HTMLElement, canvas: HTMLElement) => {
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    fireEvent.click(within(fillGroup(panel)).getByRole("button", { name: "تعبئة أصفر" }));
    stroke(canvas, 1, [100, 100], [300, 250]);
    stroke(canvas, 2, [200, 150], [400, 300]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
  };
  /** Which card is on top where they overlap: the click there takes the top one; deleting it shows which (then it is put back). */
  const topCard = (panel: HTMLElement, canvas: HTMLElement) => {
    at(canvas, 90, 250, 200);
    fireEvent.keyDown(canvas, { key: "Delete" });
    at(canvas, 91, 150, 120);                                                  // A's own corner
    const top = selectionOf(panel) ? "B" : "A";
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    return top;
  };
  it("WB14 — «إلى الأمام» / «إلى الخلف» / «إلى المقدمة» / «إلى المؤخرة»: the selection changes layer, one undo step each", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    twoCards(panel, canvas);
    for (const name of ["إلى الأمام", "إلى الخلف", "إلى المقدمة", "إلى المؤخرة"]) expect((within(panel).getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    expect(topCard(panel, canvas)).toBe("B");
    at(canvas, 3, 150, 120);                                                   // A
    fireEvent.click(within(panel).getByRole("button", { name: "إلى الأمام" }));
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                            // still selected
    expect(topCard(panel, canvas)).toBe("A");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));   // one undo step: B on top again
    expect(topCard(panel, canvas)).toBe("B");
    at(canvas, 4, 150, 120);
    fireEvent.click(within(panel).getByRole("button", { name: "إلى المقدمة" }));
    expect(topCard(panel, canvas)).toBe("A");
    at(canvas, 5, 150, 120);
    fireEvent.click(within(panel).getByRole("button", { name: "إلى المقدمة" }));   // already in front: said, nothing changes
    expect(within(panel).getByRole("status").textContent).toMatch(/المحدد في المقدمة/);
    fireEvent.click(within(panel).getByRole("button", { name: "إلى الخلف" }));
    expect(topCard(panel, canvas)).toBe("B");
    at(canvas, 6, 350, 280);                                                   // B
    fireEvent.click(within(panel).getByRole("button", { name: "إلى المؤخرة" }));
    expect(topCard(panel, canvas)).toBe("A");
    expect(count(panel)).toBe("عدد الخطوط: 2");
  });
  it("WB14 — Ctrl+] / Ctrl+[ and with Shift; a reorder across an eraser mark on the item is refused and said", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    twoCards(panel, canvas);
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 20, [500, 100], [600, 200]);                               // a third, apart: one layer is not the front
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 3, 150, 120);
    fireEvent.keyDown(canvas, { key: "]", code: "BracketRight", ctrlKey: true });
    expect(topCard(panel, canvas)).toBe("A");
    at(canvas, 4, 150, 120);
    fireEvent.keyDown(canvas, { key: "[", code: "BracketLeft", ctrlKey: true });
    expect(topCard(panel, canvas)).toBe("B");
    at(canvas, 5, 150, 120);
    fireEvent.keyDown(canvas, { key: "}", code: "BracketRight", ctrlKey: true, shiftKey: true });
    expect(topCard(panel, canvas)).toBe("A");
    at(canvas, 21, 150, 120);
    fireEvent.keyDown(canvas, { key: "]", code: "BracketRight", ctrlKey: true });   // above the third as well: the very front
    expect(within(panel).getByRole("status").textContent).toMatch(/المحدد في المقدمة/);
    at(canvas, 6, 150, 120);
    fireEvent.keyDown(canvas, { key: "{", code: "BracketLeft", ctrlKey: true, shiftKey: true });
    expect(topCard(panel, canvas)).toBe("B");
    at(canvas, 22, 150, 120);
    fireEvent.keyDown(canvas, { key: "[", code: "BracketLeft", ctrlKey: true });
    expect(within(panel).getByRole("status").textContent).toMatch(/المحدد في المؤخرة/);
    // a fresh board: A, then the eraser rubs out a piece of A's left side, then B. A brought in front of B would cross that mark and
    // get the piece back: refused. B sent behind A is refused too: it would lift A over the mark the same way.
    fireEvent.click(within(panel).getByRole("button", { name: "مسح الرسم" }));
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 7, [100, 100], [300, 250]);
    fireEvent.click(within(panel).getByRole("button", { name: "ممحاة" }));
    stroke(canvas, 8, [95, 180], [110, 180]);
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 9, [200, 150], [400, 300]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 10, 150, 120);
    fireEvent.click(within(panel).getByRole("button", { name: "إلى المقدمة" }));
    expect(within(panel).getByRole("status").textContent).toMatch(/لا يمكن تغيير ترتيبه/);
    expect(topCard(panel, canvas)).toBe("B");
    at(canvas, 11, 350, 280);
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));   // nothing to undo from the refusals: the undo takes B away
    expect(count(panel)).toBe("عدد الخطوط: 2");
    fireEvent.click(within(panel).getByRole("button", { name: "إعادة" }));
    at(canvas, 12, 350, 280);
    fireEvent.click(within(panel).getByRole("button", { name: "إلى المؤخرة" }));
    expect(within(panel).getByRole("status").textContent).toMatch(/لا يمكن تغيير ترتيبه/);
    expect(topCard(panel, canvas)).toBe("B");
  });
  // ── WB13: filling closed shapes ──
  /** A pretend canvas that writes down every fill and stroke, with the colour and opacity it was painted with. */
  const recorder = () => {
    const calls: string[] = [];
    const ctx = { globalAlpha: 1, fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "", lineJoin: "", globalCompositeOperation: "",
      fill() { calls.push("fill " + ctx.fillStyle + " " + ctx.globalAlpha); }, stroke() { calls.push("stroke " + ctx.strokeStyle + " " + ctx.globalAlpha); },
      save() { stack.push([ctx.globalAlpha, ctx.fillStyle]); }, restore() { const t = stack.pop(); if (t) [ctx.globalAlpha, ctx.fillStyle] = t; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, rect() {}, ellipse() {}, setLineDash() {} };
    const stack: [number, string][] = [];
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  };
  const rectAt = (x0: number, y0: number, x1: number, y1: number, extra: Partial<BoardItem> = {}): BoardItem =>
    ({ kind: "rect", color: "#2563eb", width: 4, points: [[x0, y0, -1], [x1, y1, -1]], ...extra });
  it("WB13 — only closed shapes take a fill (rectangle, ellipse, triangle / four-sided); «بلا تعبئة» takes it off; it is kept when resized", () => {
    const rect = rectAt(100, 100, 300, 200);
    expect(filledWith(rect, "#dc2626")).toEqual({ ...rect, fill: "#dc2626" });
    expect(filledWith({ ...rect, kind: "ellipse" }, "ink").fill).toBe("ink");
    expect(filledWith({ ...rect, kind: "polygon", points: [[0, 0, -1], [100, 0, -1], [50, 80, -1]] }, "#16a34a").fill).toBe("#16a34a");
    expect(filledWith(filledWith(rect, "#dc2626"), NO_FILL)).toEqual(rect);
    expect("fill" in filledWith(filledWith(rect, "#dc2626"), NO_FILL)).toBe(false);
    for (const kind of ["pen", "highlighter", "line", "arrow", "text", "image", "eraser"] as const) {
      const it = { ...rect, kind };
      expect(filledWith(it, "#dc2626")).toBe(it);                                // unchanged: not a closed shape
    }
    expect(scaledBy(filledWith(rect, "#dc2626"), 2, 0, 0).fill).toBe("#dc2626");
  });
  it("WB13 — a filled shape is painted see-through under its outline, in its fill colour; unfilled, it is only outlined", () => {
    const a = recorder();
    drawItem(a.ctx, rectAt(100, 100, 300, 200, { fill: "#dc2626" }), "#111111");
    expect(a.calls).toEqual(["fill #dc2626 " + FILL_ALPHA, "stroke #2563eb 1"]);
    expect(FILL_ALPHA).toBeGreaterThan(0.1);
    expect(FILL_ALPHA).toBeLessThan(0.6);                                          // a tint: what is under it still shows
    const b = recorder();
    drawItem(b.ctx, { kind: "polygon", color: "ink", width: 2, points: [[0, 0, -1], [100, 0, -1], [50, 80, -1]], fill: "ink" }, "#eeeeee");
    expect(b.calls).toEqual(["fill #eeeeee " + FILL_ALPHA, "stroke #eeeeee 1"]);   // «لون الكتابة» follows the theme
    const c = recorder();
    drawItem(c.ctx, rectAt(100, 100, 300, 200, { kind: "ellipse", fill: "#16a34a" }), "#111111");
    expect(c.calls[0]).toBe("fill #16a34a " + FILL_ALPHA);
    for (const it of [rectAt(100, 100, 300, 200), { ...rectAt(100, 100, 300, 200), kind: "line" as const, fill: "#dc2626" }]) {
      const d = recorder();
      drawItem(d.ctx, it, "#111111");
      expect(d.calls.some(x => x.startsWith("fill"))).toBe(false);
    }
  });
  it("WB13 — a filled shape is picked anywhere inside it; an unfilled one only on its outline; the stroke eraser still needs the outline", () => {
    const rect = rectAt(100, 100, 300, 200, { fill: "#dc2626" });
    expect(insideFilled(rect, 200, 150)).toBe(true);
    expect(insideFilled(rect, 350, 150)).toBe(false);
    expect(insideFilled({ ...rect, fill: undefined }, 200, 150)).toBe(false);
    expect(hits(rect, 200, 150, 6)).toBe(false);                                    // rubbing out writing inside never takes the shape
    const oval = { ...rect, kind: "ellipse" as const };
    expect(insideFilled(oval, 200, 150)).toBe(true);
    expect(insideFilled(oval, 105, 105)).toBe(false);                              // the box's corner is outside the ellipse
    const tri: BoardItem = { kind: "polygon", color: "ink", width: 2, points: [[200, 100, -1], [320, 300, -1], [80, 300, -1]], fill: "ink" };
    expect(insideFilled(tri, 200, 250)).toBe(true);
    expect(insideFilled(tri, 100, 120)).toBe(false);
    expect(insideFilled({ ...rect, kind: "line" }, 200, 150)).toBe(false);
  });
  const fillButton = (panel: HTMLElement, name: string) => within(fillGroup(panel)).getByRole("button", { name });
  it("WB13 — «تعبئة الأشكال»: a rectangle drawn after choosing a fill is filled (picked from inside); «بلا تعبئة» goes back to outlines", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    expect(fillButton(panel, "بلا تعبئة").getAttribute("aria-pressed")).toBe("true");     // nothing is filled until asked
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    fireEvent.click(fillButton(panel, "تعبئة أصفر"));
    expect(fillButton(panel, "تعبئة أصفر").getAttribute("aria-pressed")).toBe("true");
    expect(within(panel).getByRole("status").textContent).toMatch(/تعبئة الأشكال/);
    stroke(canvas, 1, [100, 100], [300, 220]);
    fireEvent.click(fillButton(panel, "بلا تعبئة"));
    stroke(canvas, 2, [400, 100], [600, 220]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 3, 200, 160);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                                   // the filled one, from inside
    at(canvas, 4, 500, 160);
    expect(selectionOf(panel)).toBe("");                                              // the unfilled one is empty inside
    at(canvas, 5, 400, 160);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                                   // …and picked on its outline
    // the fill swatches wait for a tool that draws or picks shapes
    fireEvent.click(within(panel).getByRole("button", { name: "ممحاة" }));
    expect((fillButton(panel, "تعبئة أحمر") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(panel).getByRole("button", { name: "شكل بيضاوي" }));
    expect((fillButton(panel, "تعبئة أحمر") as HTMLButtonElement).disabled).toBe(false);
  });
  it("WB16 — «تعبئة» is a labelled tool button: it opens and closes the fill's colours and transparency, and shows the fill chosen", () => {
    const panel = openPad();
    const open = within(panel).getByRole("button", { name: "تعبئة" });
    expect(open.textContent).toContain("تعبئة");                                           // a visible word, not an unlabelled row
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(within(panel).queryByRole("group", { name: "تعبئة الأشكال" })).toBeNull();
    fireEvent.click(open);
    expect(open.getAttribute("aria-expanded")).toBe("true");
    const group = within(panel).getByRole("group", { name: "تعبئة الأشكال" });
    expect(document.getElementById(open.getAttribute("aria-controls") as string)?.contains(group)).toBe(true);
    expect(within(group).getByRole("combobox", { name: "شفافية التعبئة" })).toBeTruthy();
    const now = open.querySelector(".stt-fill-now") as HTMLElement;
    expect(now.classList.contains("is-none")).toBe(true);                                 // nothing filled yet
    fireEvent.click(within(group).getByRole("button", { name: "تعبئة أصفر" }));
    expect(now.classList.contains("is-none")).toBe(false);
    expect(now.style.getPropertyValue("--fill-alpha")).toBe(String(FILL_ALPHA));
    fireEvent.click(open);
    expect(within(panel).queryByRole("group", { name: "تعبئة الأشكال" })).toBeNull();
    expect(now.classList.contains("is-none")).toBe(false);                                // the choice is kept when closed
  });
  it("WB16 — with a tool that cannot fill, the open «تعبئة» says which tools can, and «ارسم مستطيلًا» makes it usable", () => {
    const panel = openPad();
    fireEvent.click(within(panel).getByRole("button", { name: "خط" }));
    fireEvent.click(within(panel).getByRole("button", { name: "تعبئة" }));                // still opens: never a silent grey row
    expect(within(panel).getByTestId("scratch-fill-hint").textContent).toMatch(/مستطيل/);
    expect((fillButton(panel, "تعبئة أحمر") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(panel).getByRole("button", { name: "ارسم مستطيلًا" }));
    expect(within(panel).getByRole("button", { name: "مستطيل" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(panel).queryByTestId("scratch-fill-hint")).toBeNull();
    expect((fillButton(panel, "تعبئة أحمر") as HTMLButtonElement).disabled).toBe(false);
  });
  it("WB13 — a fill chosen with shapes selected fills them (one undo step) and «بلا تعبئة» empties them; a selection without one is told", () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 1, [100, 100], [300, 220]);
    fireEvent.click(within(panel).getByRole("button", { name: "خط" }));
    stroke(canvas, 2, [400, 300], [600, 300]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 3, 100, 160);                                                         // the rectangle, on its side
    fireEvent.click(fillButton(panel, "تعبئة أخضر"));
    at(canvas, 4, 700, 400);
    at(canvas, 5, 200, 160);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                                   // filled: picked from inside
    fireEvent.click(fillButton(panel, "تعبئة أخضر"));                                 // the same fill again: no change, no undo step
    fireEvent.click(fillButton(panel, "بلا تعبئة"));
    at(canvas, 6, 700, 400);
    at(canvas, 7, 200, 160);
    expect(selectionOf(panel)).toBe("");                                              // emptied again
    const undo = within(panel).getByRole("button", { name: "تراجع" });
    fireEvent.click(undo);                                                            // one step: filled again
    at(canvas, 8, 200, 160);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    fireEvent.click(undo);                                                            // one more: never filled
    at(canvas, 9, 700, 400);
    at(canvas, 10, 200, 160);
    expect(selectionOf(panel)).toBe("");
    expect(count(panel)).toBe("عدد الخطوط: 2");
    // the line alone: nothing to fill, said, and no undo step taken
    at(canvas, 11, 500, 300);
    fireEvent.click(fillButton(panel, "تعبئة أحمر"));
    expect(within(panel).getByRole("status").textContent).toMatch(/التعبئة للأشكال المغلقة فقط/);
    fireEvent.click(undo);
    expect(count(panel)).toBe("عدد الخطوط: 1");                                     // the next undo takes the line: no fill step was added
  });
  it("WB13 — with «أشكال ذكية», a circle drawn by hand after choosing a fill becomes a filled circle; a line stays unfilled", () => {
    seed = 7;
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "أشكال ذكية" }));
    fireEvent.click(fillButton(panel, "تعبئة أزرق"));
    draw(canvas, 1, flat(shaky(round(300, 200, 80, 80), 4)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح رسمك دائرة/);
    draw(canvas, 2, flat(shaky(along([[100, 400], [500, 404]], 30, false), 3)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح رسمك خط مستقيم/);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 3, 300, 200);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);                                   // the circle's middle picks it: filled
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));           // the stroke as drawn: not a shape, not filled
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    at(canvas, 4, 700, 500);
    at(canvas, 5, 300, 200);
    expect(selectionOf(panel)).toBe("");
  });
  // ── WB15: a full (opaque) fill, and how see-through a fill is ──
  it("WB15 — the fill opacities run from a full, opaque fill down to a light tint; the default stays WB13's tint and is not written down", () => {
    expect(FILL_OPACITIES.map(o => o.id)).toEqual([1, 0.75, 0.5, FILL_ALPHA, 0.2]);
    expect(FILL_OPACITIES[0].label).toBe("تعبئة كاملة (غير شفافة)");
    const rect = rectAt(100, 100, 300, 200);
    expect(filledWith(rect, "#dc2626", 1)).toEqual({ ...rect, fill: "#dc2626", fillAlpha: 1 });
    expect(filledWith(rect, "#dc2626", FILL_ALPHA)).toEqual({ ...rect, fill: "#dc2626" });          // the default: as WB13 wrote it
    expect(filledWith(rect, "#dc2626")).toEqual({ ...rect, fill: "#dc2626" });
    expect(filledWith(filledWith(rect, "#dc2626", 0.5), "#16a34a")).toEqual({ ...rect, fill: "#16a34a" });
    expect(filledWith(filledWith(rect, "#dc2626", 0.5), NO_FILL)).toEqual(rect);                     // emptied: no opacity left behind
    expect(filledWith(rect, "#dc2626", 0.42)).toEqual({ ...rect, fill: "#dc2626" });                 // not an offered opacity: the default
    expect(filledWith({ ...rect, kind: "line" }, "#dc2626", 1)).toEqual({ ...rect, kind: "line" });
    expect(fillAlphaOf(rect)).toBe(FILL_ALPHA);
    expect(fillAlphaOf({ ...rect, fillAlpha: 0.2 })).toBe(0.2);
    expect(fillAlphaOf({ ...rect, fillAlpha: 7 })).toBe(FILL_ALPHA);
    expect(scaledBy(filledWith(rect, "#dc2626", 1), 2, 0, 0).fillAlpha).toBe(1);
  });
  it("WB15 — a fill is painted at its own opacity: a full fill hides what is under it; the outline is never see-through", () => {
    for (const a of [1, 0.75, 0.5, 0.2]) {
      const r = recorder();
      drawItem(r.ctx, rectAt(100, 100, 300, 200, { fill: "#dc2626", fillAlpha: a }), "#111111");
      expect(r.calls).toEqual(["fill #dc2626 " + a, "stroke #2563eb 1"]);
    }
    const t = recorder();
    drawItem(t.ctx, { kind: "polygon", color: "ink", width: 2, points: [[0, 0, -1], [100, 0, -1], [50, 80, -1]], fill: "ink", fillAlpha: 1 }, "#eeeeee");
    expect(t.calls).toEqual(["fill #eeeeee 1", "stroke #eeeeee 1"]);
    const o = recorder();
    drawItem(o.ctx, rectAt(100, 100, 300, 200, { kind: "ellipse", fill: "#16a34a", fillAlpha: 0.5 }), "#111111");
    expect(o.calls[0]).toBe("fill #16a34a 0.5");
  });
  const opacity = (panel: HTMLElement) => within(fillGroup(panel)).getByRole("combobox", { name: "شفافية التعبئة" }) as HTMLSelectElement;
  /** The items «حفظ PNG» would picture (nothing is downloaded). */
  async function savedItems(panel: HTMLElement): Promise<BoardItem[]> {
    const picture = vi.spyOn(board, "boardPicture").mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    vi.spyOn(exportMod, "download").mockImplementation(() => {});
    const before = picture.mock.calls.length;
    fireEvent.click(within(panel).getByTestId("scratch-save"));
    await waitFor(() => expect(picture.mock.calls.length).toBe(before + 1));
    return picture.mock.calls[before][0] as BoardItem[];
  }
  it("WB15 — «شفافية التعبئة»: shapes drawn after choosing «تعبئة كاملة» are filled opaque; the swatches show the opacity chosen", async () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    expect(opacity(panel).value).toBe(String(FILL_ALPHA));                                // the default: WB13's tint
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    fireEvent.click(fillButton(panel, "تعبئة أحمر"));
    fireEvent.change(opacity(panel), { target: { value: "1" } });
    expect(fillButton(panel, "تعبئة أحمر").style.getPropertyValue("--fill-alpha")).toBe("1");
    stroke(canvas, 1, [100, 100], [300, 220]);
    fireEvent.change(opacity(panel), { target: { value: "0.5" } });
    stroke(canvas, 2, [400, 100], [600, 220]);
    fireEvent.change(opacity(panel), { target: { value: String(FILL_ALPHA) } });
    fireEvent.click(within(panel).getByRole("button", { name: "شكل بيضاوي" }));
    stroke(canvas, 3, [100, 300], [300, 420]);
    const items = await savedItems(panel);
    expect(items.map(it => [it.kind, it.fill, it.fillAlpha])).toEqual([["rect", "#dc2626", 1], ["rect", "#dc2626", 0.5], ["ellipse", "#dc2626", undefined]]);
    // the opacity waits for a tool that draws or picks shapes, as the fill swatches do
    fireEvent.click(within(panel).getByRole("button", { name: "ممحاة" }));
    expect(opacity(panel).disabled).toBe(true);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    expect(opacity(panel).disabled).toBe(false);
  });
  it("WB15 — with filled shapes selected, a new opacity is theirs (one undo step); the same again adds none; a fill colour keeps the chosen opacity", async () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    fireEvent.click(fillButton(panel, "تعبئة أزرق"));
    stroke(canvas, 1, [100, 100], [300, 220]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 2, 200, 160);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    fireEvent.change(opacity(panel), { target: { value: "1" } });
    expect((await savedItems(panel))[0].fillAlpha).toBe(1);
    fireEvent.change(opacity(panel), { target: { value: "1" } });                         // the same again: no change, no undo step
    fireEvent.click(fillButton(panel, "تعبئة أخضر"));                                     // a new colour, at the opacity chosen
    expect((await savedItems(panel)).map(it => [it.fill, it.fillAlpha])).toEqual([["#16a34a", 1]]);
    const undo = within(panel).getByRole("button", { name: "تراجع" });
    fireEvent.click(undo);                                                                // the colour step
    expect((await savedItems(panel)).map(it => [it.fill, it.fillAlpha])).toEqual([["#2563eb", 1]]);
    fireEvent.click(undo);                                                                // the opacity step: back to the tint
    expect((await savedItems(panel)).map(it => [it.fill, it.fillAlpha])).toEqual([["#2563eb", undefined]]);
    expect(count(panel)).toBe("عدد الخطوط: 1");
  });
  it("WB15 — an opacity chosen with only unfilled shapes selected changes nothing and says so; without a fill colour, it says to choose one", async () => {
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    fireEvent.change(opacity(panel), { target: { value: "0.5" } });
    expect(within(panel).getByRole("status").textContent).toMatch(/اختر لون تعبئة/);
    stroke(canvas, 1, [100, 100], [300, 220]);
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 2, 100, 160);                                                              // the unfilled rectangle, on its side
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    fireEvent.change(opacity(panel), { target: { value: "1" } });
    expect(within(panel).getByRole("status").textContent).toMatch(/لوّن الشكل المحدد بلون تعبئة أولًا/);
    expect((await savedItems(panel))[0]).not.toHaveProperty("fillAlpha");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));               // the only step is the rectangle itself
    expect(count(panel)).not.toMatch(/عدد الخطوط/);
  });
  it("WB15 — a smart circle drawn after choosing «تعبئة كاملة» is filled opaque; the same colour chosen again for a selected shape takes the new opacity", async () => {
    seed = 7;
    const panel = openPad();
    const canvas = within(panel).getByTestId("scratch-canvas");
    fireEvent.click(within(panel).getByRole("button", { name: "أشكال ذكية" }));
    fireEvent.click(fillButton(panel, "تعبئة أزرق"));
    stroke(canvas, 1, [500, 300], [700, 420]);                                            // a hand-drawn line: smart, but not closed
    fireEvent.change(opacity(panel), { target: { value: "1" } });
    draw(canvas, 2, flat(shaky(round(300, 200, 80, 80), 4)));
    expect(within(panel).getByRole("status").textContent).toMatch(/أصبح رسمك دائرة/);
    expect((await savedItems(panel)).filter(it => it.fill).map(it => [it.kind, it.fill, it.fillAlpha])).toEqual([["ellipse", "#2563eb", 1]]);
    // a rectangle filled blue at the tint, then the bar at 50 %: choosing blue again for it gives it 50 %
    fireEvent.change(opacity(panel), { target: { value: String(FILL_ALPHA) } });
    fireEvent.click(within(panel).getByRole("button", { name: "مستطيل" }));
    stroke(canvas, 3, [100, 400], [300, 520]);
    fireEvent.change(opacity(panel), { target: { value: "0.5" } });
    fireEvent.click(within(panel).getByRole("button", { name: "تحديد" }));
    at(canvas, 4, 200, 460);
    expect(selectionOf(panel)).toMatch(/محدد: 1/);
    fireEvent.click(fillButton(panel, "تعبئة أزرق"));
    expect((await savedItems(panel)).filter(it => it.kind === "rect").map(it => [it.fill, it.fillAlpha])).toEqual([["#2563eb", 0.5]]);
  });
});

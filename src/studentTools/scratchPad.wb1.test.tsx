// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import * as exportMod from "./drawingExport";
import * as board from "./scratchBoard";
import { boundsOf, fitView, hits, outline, paperStyle, pictureName, zoomAt, type BoardItem } from "./scratchBoard";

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
});

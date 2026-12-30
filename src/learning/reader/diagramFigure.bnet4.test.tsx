// @vitest-environment happy-dom
// BNET4 (docs/enterprise-bnet-excellence.md) — a drawing with `zoom`: «تكبير الرسم» opens the same picture larger, and after a judged answer the
// drawing is offered beside the worked solution. A drawing without it keeps the Reader's markup.
import { readFileSync, readdirSync } from "node:fs";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, act } from "@testing-library/react";
import LearningPageRenderer, { type ReaderPageHeader } from "./LearningPageRenderer";
import { DiagramAfterVerdict, type Verdict } from "./DiagramFigure";
import { swipeBlocked } from "./useReaderSwipe";
import type { ContentPage, DiagramBlock } from "../content/types";

afterEach(() => cleanup());
const header: ReaderPageHeader = { courseId: "791381b", pageTitle: "س", moduleTitle: "و", lessonTitle: "د", position: { index: 1, total: 1 } };
const drawing = (zoom?: true): DiagramBlock => ({ id: "b01", type: "diagram", origin: "book", src: "/learning-assets/791381b/x.png", alt: "راوتر ومفتاح", ...(zoom ? { zoom } : {}) });
const page = (zoom?: true): ContentPage => ({
  id: "791381b-m01-l01-p01", moduleId: "791381b-m01", lessonId: "791381b-m01-l01", order: 1, title: "س",
  blocks: [drawing(zoom), { id: "b02", type: "practice", origin: "teacher-enrichment", reveal: true, question: { kind: "trueFalse", prompt: "ق", answer: false, feedback: { explanation: "ش" } } }],
} as unknown as ContentPage);

describe("BNET4 — the drawing of a question", () => {
  it("opens the same picture larger, steps between the sizes, and stops at both ends", async () => {
    render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page(true) }} />);
    fireEvent.click(await screen.findByRole("button", { name: "تكبير الرسم" }));
    const dialog = within(screen.getByRole("dialog"));
    const img = dialog.getByRole("img", { name: "راوتر ومفتاح" }) as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/learning-assets/791381b/x.png");
    expect(dialog.getByRole("status").textContent).toBe("150%");
    const more = dialog.getByRole("button", { name: "تكبير" }) as HTMLButtonElement, less = dialog.getByRole("button", { name: "تصغير" }) as HTMLButtonElement;
    // at an end the button says it is unavailable but stays focusable, so the keyboard is never thrown out of the window
    more.focus(); fireEvent.click(more); fireEvent.click(more); fireEvent.click(more);
    expect(img.style.width).toBe("300%");
    expect([more.getAttribute("aria-disabled"), more.disabled, less.getAttribute("aria-disabled")]).toEqual(["true", false, "false"]);
    expect(document.activeElement).toBe(more);
    less.focus(); for (let i = 0; i < 4; i++) fireEvent.click(less);
    expect(img.style.width).toBe("100%");
    expect([less.getAttribute("aria-disabled"), less.disabled]).toEqual(["true", false]);
    expect(document.activeElement).toBe(less);
  });
  it("a drawing without `zoom` has neither the button nor the reminder", () => {
    render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page() }} />);
    expect(screen.getByRole("img", { name: "راوتر ومفتاح" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "تكبير الرسم" })).toBeNull();
  });
  it("offers the drawing under an answer only once it is judged, and takes it back when the learner starts again", () => {
    let report: Verdict = () => {};
    const seen: unknown[] = [];
    render(<DiagramAfterVerdict blocks={[drawing(true)]} onVerdict={(id, v) => seen.push([id, v])}>{r => { report = r!; return <p>سؤال</p>; }}</DiagramAfterVerdict>);
    expect(screen.queryByText("اعرض رسم السؤال هنا")).toBeNull();
    act(() => report("b02", "wrong"));
    expect(screen.getByText("اعرض رسم السؤال هنا")).toBeTruthy();
    act(() => report("b02", null));
    expect(screen.queryByText("اعرض رسم السؤال هنا")).toBeNull();
    expect(seen).toEqual([["b02", "wrong"], ["b02", null]]);
  });
  it("on the page itself the reminder waits for the answer", async () => {
    render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page(true) }} />);
    expect(await screen.findByText("ق")).toBeTruthy();
    expect(screen.queryByText("اعرض رسم السؤال هنا")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "خطأ" }));
    expect(await screen.findByText("اعرض رسم السؤال هنا")).toBeTruthy();
  });
  it("a touch inside the open window never turns the page behind it, and Escape closes it back to the button", async () => {
    const { container } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page(true) }} />);
    const button = await screen.findByRole("button", { name: "تكبير الرسم" });
    button.focus(); fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    expect(container.contains(dialog)).toBe(false);
    expect(swipeBlocked(within(dialog).getByRole("img"), container)).toBe(true);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
  it("every drawing of the exam book asks for the zoom", () => {
    const dir = "api/src/data/learning-content/791381b/", files = readdirSync(dir);
    const drawings = files.flatMap(f => (JSON.parse(readFileSync(dir + f, "utf8")) as { lessons: { pages: ContentPage[] }[] }).lessons.flatMap(l => l.pages.flatMap(p => p.blocks.filter(b => b.type === "diagram")))) as DiagramBlock[];
    expect(drawings.length).toBeGreaterThan(40);
    expect(drawings.filter(d => !d.zoom).map(d => d.id)).toEqual([]);
  });
  it("on paper an open window is hidden only over the Reader: a report printed from its own window elsewhere stays", () => {
    const css = readFileSync("src/learning/reader/reader-print-l5.css", "utf8");
    for (const rule of css.match(/^.*\.eb-dialog-root.*$/gm) ?? [""]) expect(rule).toMatch(/^ *body:has\(\.learning-reader\) /);
  });
});

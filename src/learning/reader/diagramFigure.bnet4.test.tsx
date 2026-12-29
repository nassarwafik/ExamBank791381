// @vitest-environment happy-dom
// BNET4 (docs/enterprise-bnet-excellence.md) — a drawing with `zoom`: «تكبير الرسم» opens the same picture larger, and after a judged answer the
// drawing is offered beside the worked solution. A drawing without it keeps the Reader's markup.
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
    fireEvent.click(more); fireEvent.click(more);
    expect(img.style.width).toBe("300%");
    expect(more.disabled).toBe(true);
    fireEvent.click(less); fireEvent.click(less); fireEvent.click(less);
    expect(img.style.width).toBe("100%");
    expect(less.disabled).toBe(true);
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
});

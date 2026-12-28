// @vitest-environment happy-dom
// EDU-12 — the drawing of an exam's machine, drawn again: what is missing is said, a state lights its own arrows, a broken figure is refused.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import MachineFigureActivity from "./MachineFigureActivity";
import { readFigure } from "./machineFigure";
import type { LearningActivityProps } from "./engine";

afterEach(cleanup);
const FIG = { kind: "PDA", states: ["q0", "q1", "q2"], start: "q0", layout: { q0: [0, 0], q1: [1, 0], q2: [2, 0] }, edges: [["q0", "q1", "ادفع a,⏊/S"], ["q1", "q1", "b (1)"], ["q1", "q2"]] };
const emit = vi.fn();
const show = (figure: unknown) => render(<MachineFigureActivity {...({ block: { id: "f", type: "interactive-diagram", config: { figure } }, commands: { reset: 0 }, emit, reducedMotion: false } as unknown as LearningActivityProps)} />);

describe("EDU-12 — an exam's machine drawing", () => {
  it("draws every state and arrow, writes ؟ on an arrow without writing, and says the accepting states are not told", () => {
    const { container } = show(FIG);
    expect(container.querySelectorAll(".learning-automaton-state")).toHaveLength(3);
    expect([...container.querySelectorAll("text.learning-automaton-label")].map(e => e.textContent)).toEqual(["ادفع a,⏊/S", "؟", "b (1)"]);
    expect(container.querySelector("svg")!.getAttribute("aria-label")).toContain("لا يبيّن حالات القبول");
    expect(container.querySelector("svg")!.getAttribute("aria-label")).not.toContain("لا حالة قبول");
    expect(screen.getAllByRole("listitem", { hidden: true }).map(e => e.textContent)).toEqual(["من q0 إلى q1: ادفع a,⏊/S", "من q1 إلى q1: b (1)", "من q1 إلى q2: لا كتابة في الأصل"]);
  });
  it("a state lights the arrows that leave it, and pressing it again shows all of them", () => {
    const { container } = show({ ...FIG, accept: ["q2"] });
    const press = (q: string) => fireEvent.click(within(screen.getByRole("group", { name: "اختر حالة لترى أسهمها" })).getByRole("button", { name: q }));
    press("q1");
    expect([container.querySelectorAll(".learning-automaton-arrow.is-used").length, screen.getAllByRole("listitem").length, container.querySelectorAll(".learning-automaton-state.is-active").length]).toEqual([2, 2, 1]);
    press("q2");
    expect(screen.getByText("لا سهم يخرج من هذه الحالة في الرسم.")).toBeTruthy();
    press("q2");
    expect([container.querySelectorAll(".learning-automaton-arrow.is-used").length, screen.getAllByRole("listitem", { hidden: true }).length]).toEqual([0, 3]);
    expect(container.textContent).toContain("القبول: q2.");
  });
  it("zooms in two steps and back", () => {
    const { container } = show(FIG), width = () => container.querySelector("svg")!.style.width;
    const big = screen.getByRole("button", { name: "تكبير" }) as HTMLButtonElement, small = screen.getByRole("button", { name: "تصغير" }) as HTMLButtonElement;
    expect([width(), small.disabled]).toEqual(["100%", true]);
    fireEvent.click(big); fireEvent.click(big);
    expect([width(), big.disabled]).toEqual(["200%", true]);
    fireEvent.click(small);
    expect(width()).toBe("150%");
  });
  it.each([
    ["an arrow to no state", { ...FIG, edges: [["q0", "q9"]] }], ["the same arrow twice", { ...FIG, edges: [["q0", "q1"], ["q0", "q1", "b"]] }], ["a state without a place", { ...FIG, layout: { q0: [0, 0] } }],
    ["an unknown start", { ...FIG, start: "x" }], ["an unknown accepting state", { ...FIG, accept: ["x"] }], ["an unknown kind", { ...FIG, kind: "X" }], ["nothing", undefined],
  ])("refuses %s and says the drawing is not available", (_, figure) => {
    expect(readFigure({ figure })).toBeNull();
    show(figure);
    expect(screen.getByRole("note").textContent).toContain("غير متوفر");
  });
});

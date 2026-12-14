// @vitest-environment happy-dom
// PDA1 — a push-down automaton's moves in the shared state diagram (899271, 899271b, the automata lab): «اسحب c,A/» is right-to-left text
// whose move is left-to-right; a «/» (or «⏊») at the move's end took the paragraph's direction and was drawn on the other side («/c,A
// اسحب»). The move is now its own ISOLATED left-to-right run (tspan direction="ltr" unicode-bidi="isolate"); the text is unchanged.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { Diagram } from "./automatonDiagram";
import { buildScene } from "./automatonScene";
import { gridLayout, type Machine } from "./automaton";

afterEach(cleanup);

const PDA = {
  kind: "PDA", states: ["q0", "q1"], alphabet: ["a", "b", "c"], start: "q0", accept: ["q1"], stateLabels: {}, bottom: "⏊", stackAlphabet: ["A"],
  transitions: [
    { from: "q0", read: "a", top: "⏊", op: "push", write: ["A", "⏊"], to: "q0" },
    { from: "q0", read: "c", top: "A", op: "pop", write: [], to: "q1" },
    { from: "q1", read: "b", top: "⏊", op: "none", write: ["⏊"], to: "q1" },
  ],
} as unknown as Machine;
const TM = {
  kind: "TM", states: ["q0", "q1"], alphabet: ["a"], start: "q0", accept: ["q1"], stateLabels: {}, blank: "∆", tapeAlphabet: ["a", "∆"],
  transitions: [{ from: "q0", read: "a", write: "a", move: "R", to: "q1" }],
} as unknown as Machine;

const draw = (m: Machine) => render(<Diagram machine={m} scene={buildScene(m, gridLayout(m))} step={{ active: [], used: [] }} ids="t" live={false} />).container;

describe("the diagram draws a PDA move as an isolated left-to-right run (PDA1)", () => {
  it("each line: the Arabic operation word, then the move in its own LTR isolate; the text is unchanged", () => {
    const c = draw(PDA);
    const lines = [...c.querySelectorAll("text.learning-automaton-label > tspan")];
    expect(lines.map(l => l.textContent).sort()).toEqual(["ادفع a,⏊/A⏊", "اسحب c,A/", "بلا تغيير b,⏊/⏊"].sort());
    for (const l of lines) {
      const move = l.querySelector('tspan[direction="ltr"]');
      expect(move, l.textContent!).not.toBeNull();
      expect(move!.getAttribute("unicode-bidi")).toBe("isolate");
      expect(l.textContent!.endsWith(move!.textContent!)).toBe(true);
      expect(move!.textContent).not.toMatch(/\s|[؀-ۿ]/);           // the whole move, and only the move
    }
    expect(c.querySelector('tspan[direction="ltr"]')!.parentElement!.textContent).toMatch(/^[؀-ۿ]/);
  });
  it("other machines are drawn as before (no isolate)", () => {
    expect(draw(TM).querySelector('tspan[direction="ltr"]')).toBeNull();
  });
});

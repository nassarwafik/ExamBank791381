// @vitest-environment happy-dom
// EDU-05 (docs/enterprise-edu05-aa-lesson.md) — «نبني الآلة معًا» (simulation / automaton-build / v1) on the book's own block, through the
// real activity host: the drawing and the table grow step by step, an arrow is never shown before its prediction, the finished machine
// runs, the common mistake is set beside it, and a config that does not build exactly its machine is refused.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import LearningActivityHost from "./LearningActivityHost";
import { productionActivityRegistry } from "./engine";
import { readBuildConfig, partialMachine } from "./automatonBuild";
import type { SimulationBlock } from "../content/types";
import m03 from "../content/899271/modules/m03";

afterEach(() => { cleanup(); });
const block = m03.lessons.flatMap(l => l.pages).flatMap(p => p.blocks)
  .find(b => b.type === "simulation" && b.simulationType === "automaton-build") as SimulationBlock;
type Cfg = { automaton: Record<string, unknown>; steps: Record<string, unknown>[]; compare: Record<string, unknown> };
const config = () => structuredClone(block.config) as unknown as Cfg;

const mount = async (b: SimulationBlock = block) => {
  const r = render(<LearningActivityHost block={b} courseId="899271" />);
  await waitFor(() => { if (!r.container.querySelector(".learning-autobuild, .learning-automaton-empty")) throw new Error("not yet"); });
  return r.container;
};
const btn = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const next = () => fireEvent.click(btn("خطوة البناء التالية"));
const states = (c: HTMLElement) => [...c.querySelectorAll(".learning-autobuild-grid .learning-automaton-name")].map(n => n.textContent);
const labels = (c: HTMLElement) => [...c.querySelectorAll(".learning-autobuild-grid .learning-automaton-label")].map(n => n.textContent);
const cells = (c: HTMLElement) => [...c.querySelectorAll(".learning-autobuild-grid tbody tr")].map(r => [...r.querySelectorAll("td")].map(t => t.textContent));
/** To the end, answering each question with `pick` (or «أظهر الجواب»). */
const finish = (pick?: string) => {
  for (let i = 0; i < 10 && !btn("خطوة البناء التالية").disabled; i++) {
    next();
    const show = screen.queryByRole("button", { name: "أظهر الجواب" });
    if (show) fireEvent.click(pick ? within(screen.getByRole("group", { name: /توقّع/ })).getByRole("button", { name: pick }) : show);
  }
};

describe("the steps", () => {
  it("is registered as simulation/automaton-build/v1", () => { expect(productionActivityRegistry.resolve(block)?.key).toBe("automaton-build"); });

  it("starts with the start state alone and adds one decision at a time; the table says what is missing", async () => {
    const c = await mount();
    expect([states(c), labels(c), cells(c)]).toEqual([["q0"], [], [["؟", "؟"]]]);
    expect(c.textContent).toContain("أسهم ناقصة: 2");
    next();
    expect([states(c), labels(c), cells(c)]).toEqual([["q0", "q1"], ["a"], [["q1", "؟"], ["؟", "؟"]]]);
    next();
    expect(states(c)).toEqual(["q0", "q1", "q2"]);
    expect(c.querySelectorAll(".learning-autobuild-grid .learning-automaton-ring")).toHaveLength(1);
    fireEvent.click(btn("خطوة البناء السابقة"));
    expect(states(c)).toEqual(["q0", "q1"]);
    fireEvent.click(btn("ابدأ البناء من جديد"));
    expect(states(c)).toEqual(["q0"]);
  });

  it("«توقّع»: neither the arrow, the table nor the reason tells the answer before it is given; a wrong choice gets the answer and why", async () => {
    const c = await mount();
    for (let i = 0; i < 3; i++) next();
    expect(btn("خطوة البناء التالية").disabled).toBe(true);
    expect(cells(c)[0]).toEqual(["q1", "؟"]);
    expect(c.querySelector(".learning-autobuild-step .learning-automaton-note")).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: /توقّع/ })).getByRole("button", { name: "q1" }));
    expect(c.querySelector(".learning-automaton-verdict")!.textContent).toBe("✗ ليس هذا. الجواب: q0");
    expect(c.querySelector(".learning-autobuild-step .learning-automaton-note")!.textContent).toContain("لا يبدأ aa");
    expect(cells(c)[0]).toEqual(["q1", "q0"]);
    next();
    expect(btn("خطوة البناء التالية").disabled).toBe(true);
    fireEvent.click(within(screen.getByRole("group", { name: /توقّع/ })).getByRole("button", { name: "q0" }));
    expect(c.querySelector(".learning-automaton-verdict")!.textContent).toBe("✓ توقّع صحيح: q0");
    next();
    fireEvent.click(btn("أظهر الجواب"));
    expect(c.querySelector(".learning-automaton-verdict")!.textContent).toBe("الجواب: q2");
    next();
    expect(cells(c)).toEqual([["q1", "q0"], ["q2", "q0"], ["q2", "q2"]]);
    expect(c.textContent).toContain("لا سهم ناقص");
  });

  it("nothing already drawn moves when a step adds to the drawing", async () => {
    const c = await mount();
    const q0 = () => { const o = c.querySelector(".learning-autobuild-grid circle")!; return [o.getAttribute("cx"), o.getAttribute("cy"), c.querySelector(".learning-autobuild-grid svg")!.getAttribute("viewBox")]; };
    const first = q0();
    finish();
    expect(q0()).toEqual(first);
  });

  it("the finished machine runs, and the common mistake differs exactly on the words with two separate a", async () => {
    const c = await mount();
    expect(screen.queryByRole("button", { name: "قارن مع الخطأ الشائع" })).toBeNull();
    finish();
    expect(within(screen.getByRole("region", { name: "شغّل الآلة التي بنيتها" })).getByRole("button", { name: "aba" })).toBeTruthy();
    fireEvent.click(btn("قارن مع الخطأ الشائع"));
    const rows = [...c.querySelectorAll(".learning-autobuild-compare tbody tr")].map(r => [r.querySelector("th")!.textContent, r.classList.contains("is-different")]);
    expect(rows).toEqual([["aba", true], ["abba", true], ["abab", true], ["aa", false], ["bab", false]]);
    expect(c.querySelectorAll(".learning-autobuild-pair .learning-automaton-arrow.is-used")).toHaveLength(1);
  });

  it("the shell's «إعادة تعيين» starts again", async () => {
    const c = await mount();
    finish();
    fireEvent.click(screen.getByRole("button", { name: /إعادة/ }));
    await waitFor(() => expect(states(c)).toEqual(["q0"]));
  });
});

describe("the config is read or refused", () => {
  const broken: [string, (c: Cfg) => void][] = [
    ["an arrow no step adds", c => { c.steps[3].transitions = []; delete c.steps[3].ask; }],
    ["an arrow the machine does not have", c => { c.steps[3].transitions = [["q0", "c"]]; }],
    ["an arrow added twice", c => { c.steps[6].transitions = [["q0", "a"]]; }],
    ["an arrow to a state not drawn yet", c => { c.steps[0].transitions = [["q0", "a"]]; c.steps[1].transitions = []; }],
    ["two symbols of one drawn arrow in two steps", c => { c.steps[5].transitions = [["q2", "b"]]; c.steps[6].transitions = [["q2", "a"]]; }],
    ["a state no step adds", c => { c.steps[2] = { ...c.steps[2], states: [], accept: [], transitions: [] }; }],
    ["no accepting state shown", c => { c.steps[2].accept = []; }],
    ["a question about an arrow of another step", c => { c.steps[3].ask = ["q1", "b"]; }],
    ["a comparison over another alphabet", c => { (c.compare.automaton as { alphabet: string[] }).alphabet = ["a", "b", "c"]; }],
  ];
  it("reads the book's block, step by step up to the whole machine", () => {
    const cfg = readBuildConfig(config())!;
    expect(cfg.steps).toHaveLength(7);
    expect(partialMachine(cfg, 7)).toEqual(cfg.machine);
  });
  for (const [name, spoil] of broken) it("refuses " + name, () => { const c = config(); spoil(c); expect(readBuildConfig(c)).toBeNull(); });
  it("an unreadable config says it is unavailable", async () => {
    const c = await mount({ ...block, config: { steps: [] } });
    expect(c.textContent).toContain("غير متوفر");
  });
});

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { DsObj, DsStep, DsTrace } from "../learning/activities/ds";
import DsTraceView from "../learning/activities/DsTraceView";
import LabTraceView from "./LabTraceView";

// CE4c (docs/enterprise-csharp-editor-review-ce.md §10) — the player:
//   • M15 the program counter: a marker on the line that ran (player with motion only), gliding from the line before on a walk;
//   • M17 what a step printed glows — on a walk from the step before only; M8 a removed chain cell falls — on a walk only;
//   • M16 the object diagram redraws a changed reference's arrow — on a walk from the step before only;
//   • M3 a copied value travels with an arc; M13 the variable that took a returned value drops in;
//   • none of it in the course's view, nor with «الحركة» off.

type Call = { el: Element; frames: Keyframe[] };
let calls: Call[] = [];
beforeEach(() => {
  calls = [];
  vi.spyOn(Element.prototype, "animate").mockImplementation(function (this: Element, frames) {
    calls.push({ el: this, frames: frames as Keyframe[] });
    return { cancel: vi.fn(), finished: Promise.resolve() } as unknown as Animation;
  });
  // the lines of a program, 20px apart (the DOM of the tests has no layout)
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return this.tagName === "LI" && this.parentElement ? [...this.parentElement.children].indexOf(this) * 20 : 0;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const st = (line: number, vars: DsStep["frames"][0]["vars"], objs: DsObj[], out = "", frames?: DsStep["frames"], ret?: string): DsStep =>
  ({ line, note: "", frames: frames ?? [{ name: "Main", vars }], objs, out, error: false, ...(ret ? { ret } : {}) });
const next = () => fireEvent.click(screen.getByRole("button", { name: "الخطوة التالية" }));
const keyed = (k: string) => calls.filter(c => c.el.getAttribute("data-tween") === k);

const node = (id: number, next: number | null): DsObj => ({ id, k: "node", v: "n" + id, next });
const H = [["head", { t: "ref", id: 1 }]] as DsStep["frames"][0]["vars"];
// 1 a chain n1 → n2 → n3, nothing printed · 2 n2 taken out, «x» printed · 3 n2 … (same) · 4 the same again
const CHAIN: DsTrace = { lines: ["var head = …;", "head.SetNext(head.GetNext().GetNext());", "Console.Write(\"y\");", "// end"],
  steps: [st(1, H, [node(1, 2), node(2, 3), node(3, null)]), st(2, H, [node(1, 3), node(3, null)], "x"), st(3, H, [node(1, 3), node(3, null)], "xy"), st(4, H, [node(1, 3), node(3, null)], "xy")] };

describe("CE4c — the player", () => {
  it("M15: one marker on the line that ran; on a walk it glides from the line before (lines 1 → 2: from 20px higher)", () => {
    const { container } = render(<LabTraceView trace={CHAIN} epoch={1} />);
    expect(container.querySelectorAll(".lab-pc")).toHaveLength(1);
    expect(container.querySelector(".learning-trace-line.is-current .lab-pc")).not.toBeNull();
    next();
    const glide = calls.filter(c => c.el.classList.contains("lab-pc"));
    expect(glide).toHaveLength(1);
    expect(glide[0].frames[0]).toEqual({ transform: "translate(0px, -20px)" });
  });

  it("M8 / M17: on a walk the removed cell falls and the printed text glows; reached by a jump, neither", () => {
    const { container } = render(<LabTraceView trace={CHAIN} epoch={1} />);
    next();
    expect(container.querySelector(".is-leave.is-drop")).not.toBeNull();
    expect(screen.getByTestId("lab-trace-printed").classList.contains("is-fresh")).toBe(true);
    fireEvent.keyDown(document.body, { key: "Home" });
    fireEvent.click(screen.getByRole("button", { name: "نقطة توقّف على السطر 2" }));
    fireEvent.click(screen.getByRole("button", { name: "إلى نقطة التوقف التالية" }));      // a jump to the same step 2
    expect(container.querySelector(".is-leave.is-drop")).toBeNull();
    expect(screen.getByTestId("lab-trace-printed").classList.contains("is-fresh")).toBe(false);
  });

  it("M16: the object diagram redraws the arrow of a changed reference on a walk, not after a jump", () => {
    const person = (id: number, friend: number | null): DsObj => ({ id, k: "obj", type: "Person", fields: [["Friend", friend === null ? { t: "null" } : { t: "ref", id: friend }]] });
    const V = [["p", { t: "ref", id: 1 }], ["q", { t: "ref", id: 2 }]] as DsStep["frames"][0]["vars"];
    const T: DsTrace = { lines: ["var p = …; var q = …;", "p.Friend = q;", "// end"], steps: [st(1, V, [person(1, null), person(2, null)]), st(2, V, [person(1, 2), person(2, null)]), st(3, V, [person(1, 2), person(2, null)])] };
    const { container } = render(<LabTraceView trace={T} epoch={1} />);
    next();
    expect(container.querySelectorAll(".lab-og-draw")).toHaveLength(1);
    fireEvent.keyDown(document.body, { key: "Home" });
    fireEvent.click(screen.getByRole("button", { name: "نقطة توقّف على السطر 2" }));
    fireEvent.click(screen.getByRole("button", { name: "إلى نقطة التوقف التالية" }));
    expect(container.querySelector(".lab-og-draw")).toBeNull();
  });

  it("M3: a value copied within the array travels over an arc; M13: the variable that took a returned value drops in", () => {
    const A = [["a", { t: "ref", id: 7 }]] as DsStep["frames"][0]["vars"];
    const arr = (items: string[]): DsObj => ({ id: 7, k: "array", type: "int[]", items });
    const copy: DsTrace = { lines: ["int[] a = {3, 5, 2};", "a[j + 1] = a[j];"], steps: [st(1, A, [arr(["3", "5", "2"])]), st(2, A, [arr(["3", "5", "5"])])] };
    const first = render(<LabTraceView trace={copy} epoch={1} />);
    next();
    expect(keyed("r7:v2")).toHaveLength(1);
    expect(keyed("r7:v2")[0].frames).toHaveLength(3);
    first.unmount();
    calls = [];
    const MAIN = { name: "Main", vars: [] as DsStep["frames"][0]["vars"] };
    const ret: DsTrace = { lines: ["int r = Fact(3);", "return 6;"], steps: [st(2, [], [], "", [MAIN, { name: "Fact", vars: [["n", { t: "v", s: "3" }]] }], "6"), st(1, [["r", { t: "v", s: "6" }]], [])] };
    render(<LabTraceView trace={ret} epoch={1} />);
    next();
    expect(keyed("f0:x:r")).toHaveLength(1);
    expect(keyed("f0:x:r")[0].frames[0]).toEqual({ transform: "translate(0px, -26px)", opacity: 0 });
    expect(screen.getByTestId("lab-trace-moved").textContent).toContain("وأخذها r");
  });

  it("with «الحركة» off, and in the course's view: no marker, no falling cell, no glow", () => {
    const lab = render(<LabTraceView trace={CHAIN} epoch={1} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "الحركة" }));
    next();
    expect(lab.container.querySelector(".lab-pc, .is-drop")).toBeNull();
    expect(calls).toHaveLength(0);
    lab.unmount();
    const course = render(<DsTraceView cfg={CHAIN} epoch={1} />);
    next();
    expect(course.container.querySelector(".lab-pc, .is-drop, [data-tween]")).toBeNull();
  });
});

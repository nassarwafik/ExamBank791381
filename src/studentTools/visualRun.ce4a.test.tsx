// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { DsObj, DsStep, DsTrace } from "../learning/activities/ds";
import DsTraceView from "../learning/activities/DsTraceView";
import { PLAY_SPEEDS as SPEEDS, WALK_MS } from "../learning/activities/dsMotion";
import { queueItemAt, queueLayout } from "../learning/activities/dsLayout";
import { playTweens } from "../learning/activities/useStepTweens";
import LabTraceView from "./LabTraceView";

// CE4a (docs/enterprise-csharp-editor-review-ce.md §4) — the player slides what moved:
//   • one move of the walk (the next / previous step, by button, key or auto-play) slides the moved parts from where they were —
//     with the Web Animations API, on transform only, nothing kept after it (no fill);
//   • a jump (the slider, Home / End, a breakpoint) slides nothing; auto-play's slide is shorter than its step;
//   • a covered step («توقّع قبل أن ترى») slides only when it is revealed; the next move cancels a slide still running;
//   • none with prefers-reduced-motion (and no motion key written); the course's own trace view writes none and moves nothing.

type Call = { key: string | null; frames: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> };
let calls: Call[] = [];
beforeEach(() => {
  calls = [];
  vi.spyOn(Element.prototype, "animate").mockImplementation(function (this: Element, frames, options) {
    const cancel = vi.fn();
    calls.push({ key: this.getAttribute("data-tween"), frames: frames as Keyframe[], options: options as KeyframeAnimationOptions, cancel });
    return { cancel } as unknown as Animation;
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const queue = (items: string[]): DsObj => ({ id: 2, k: "queue", items });
const step = (line: number, items: string[]): DsStep => ({ line, note: "", frames: [{ name: "Main", vars: [["q", { t: "ref", id: 2 }]] }], objs: [queue(items)], out: "", error: false });
// 1 a b c d · 2 q.Remove() → b c d · 3 q.Remove() → c d · 4 q.Remove() → d
const TRACE: DsTrace = { lines: ["var q = …;", "q.Remove();", "q.Remove();", "q.Remove();"], steps: [step(1, ["a", "b", "c", "d"]), step(2, ["b", "c", "d"]), step(3, ["c", "d"]), step(4, ["d"])] };
const width = (items: string[], i: number) => queueItemAt(queueLayout(items), i + 1).x - queueItemAt(queueLayout(items.slice(1)), i).x;
const next = () => fireEvent.click(screen.getByRole("button", { name: "الخطوة التالية" }));
const prev = () => fireEvent.click(screen.getByRole("button", { name: "الخطوة السابقة" }));

describe("CE4a — the player slides what moved", () => {
  it("«الخطوة التالية»: the items behind the leaving head slide to it, for WALK_MS, from where they were to their place", () => {
    render(<LabTraceView trace={TRACE} epoch={1} />);
    expect(calls).toHaveLength(0);                                                          // the first step: nothing came before it
    next();
    expect(calls.map(c => c.key)).toEqual(["q2:i0", "q2:i1", "q2:i2"]);
    const dx = width(["a", "b", "c", "d"], 0);
    expect(calls[0].frames).toEqual([{ transform: `translate(${dx}px, 0px)` }, { transform: "translate(0px, 0px)" }]);
    expect(calls[0].options.duration).toBe(WALK_MS);
    expect(calls[0].options.fill).toBeUndefined();                                          // nothing is kept: the end is the still drawing
  });

  it("«الخطوة السابقة» slides back the other way; the next move cancels a slide still running", () => {
    render(<LabTraceView trace={TRACE} epoch={1} />);
    next();
    const first = calls.slice();
    prev();
    expect(first.every(c => c.cancel.mock.calls.length === 1)).toBe(true);
    const back = calls.slice(first.length);
    expect(back.map(c => c.key)).toEqual(["q2:i1", "q2:i2", "q2:i3"]);                     // b c d → a b c d: they go back to the right
    expect(back[0].frames[0]).toEqual({ transform: `translate(${-width(["a", "b", "c", "d"], 0)}px, 0px)` });
  });

  it("a jump slides nothing: the slider, Home / End", () => {
    const long: DsTrace = { ...TRACE, steps: [...TRACE.steps, ...Array.from({ length: 10 }, (_, i) => step(4, ["d", ...Array(i + 1).fill("e")]))] };
    render(<LabTraceView trace={long} epoch={1} />);
    fireEvent.change(screen.getByLabelText("انتقل إلى الخطوة"), { target: { value: "2" } });
    expect(calls).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "من البداية" }));
    expect(calls).toHaveLength(0);
    fireEvent.keyDown(document.body, { key: "End" });
    expect(calls).toHaveLength(0);
    fireEvent.keyDown(document.body, { key: "Home" });
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });                                // the keyboard's «next» is a move of the walk
    expect(calls.map(c => c.key)).toEqual(["q2:i0", "q2:i1", "q2:i2"]);
  });

  it("a jump between two steps that WOULD slide (End, a breakpoint) still slides nothing; walking the same way slides", () => {
    // 1 a b c · 2 x = 5 (no structure change) · 3 q.Remove() → b c: from step 1, step 3 is one leaving head away
    const jump: DsTrace = { lines: ["var q = …;", "int x = 5;", "q.Remove();"], steps: [step(1, ["a", "b", "c"]), step(2, ["a", "b", "c"]), step(3, ["b", "c"])] };
    render(<LabTraceView trace={jump} epoch={1} />);
    fireEvent.keyDown(document.body, { key: "End" });
    expect(calls).toHaveLength(0);
    fireEvent.keyDown(document.body, { key: "Home" });
    fireEvent.click(screen.getByRole("button", { name: "نقطة توقّف على السطر 3" }));
    fireEvent.click(screen.getByRole("button", { name: "إلى نقطة التوقف التالية" }));
    expect(calls).toHaveLength(0);
    fireEvent.keyDown(document.body, { key: "Home" });
    next(); next();
    expect(calls.map(c => c.key)).toEqual(["q2:i0", "q2:i1"]);
  });

  it("auto-play slides at most 60% of a step: fast → 210 ms", () => {
    vi.useFakeTimers();
    render(<LabTraceView trace={TRACE} epoch={1} />);
    fireEvent.change(screen.getByLabelText("السرعة"), { target: { value: "fast" } });
    fireEvent.click(screen.getByRole("button", { name: "▶ تشغيل تلقائي" }));
    act(() => { vi.advanceTimersByTime(SPEEDS.fast); });
    expect(calls.length).toBe(3);
    expect(calls.every(c => c.options.duration === 210)).toBe(true);
  });

  it("«توقّع قبل أن ترى»: a covered step slides nothing; «اكشف» shows it sliding from the step before", () => {
    render(<LabTraceView trace={TRACE} epoch={1} />);
    fireEvent.click(screen.getByLabelText("توقّع قبل أن ترى"));
    next();
    expect(calls).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "اكشف" }));
    expect(calls.map(c => c.key)).toEqual(["q2:i0", "q2:i1", "q2:i2"]);
  });

  it("with prefers-reduced-motion: no motion key is written and nothing slides", () => {
    vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })));
    const { container } = render(<LabTraceView trace={TRACE} epoch={1} />);
    next();
    expect(calls).toHaveLength(0);
    expect(container.querySelector("[data-tween]")).toBeNull();
  });

  it("pin: the course's own trace view (no motion) writes no motion key and moves nothing", () => {
    const { container } = render(<DsTraceView cfg={TRACE} epoch={1} />);
    next();
    expect(container.querySelector("[data-tween]")).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("CE4a — a cancelled slide is quiet", () => {
  it("with the DOM's own Element.animate: moving on cancels the running slide and leaves no unhandled rejection", async () => {
    vi.restoreAllMocks();                                                                   // the real animate (its `finished` rejects on cancel)
    const seen: unknown[] = [];
    const onRejection = (e: unknown) => { seen.push(e); };
    process.on("unhandledRejection", onRejection);
    try {
      render(<LabTraceView trace={TRACE} epoch={1} />);
      next(); next(); next();                                                               // each move cancels the slides of the one before
      cleanup();                                                                            // leaving cancels the last ones
      await new Promise(r => setTimeout(r, 20));
    } finally { process.off("unhandledRejection", onRejection); }
    expect(seen).toEqual([]);
  });
});

describe("CE4a — playTweens", () => {
  it("animates only a key found exactly once, and nothing without Element.animate or with no time", () => {
    const root = document.createElement("div");
    root.innerHTML = '<span data-tween="a"></span><span data-tween="b"></span><span data-tween="b"></span>';
    expect(playTweens(root, [{ k: "a", dx: 3, dy: 0 }, { k: "b", dx: 1, dy: 1 }, { k: "zz", dx: 1, dy: 0 }], 100)).toHaveLength(1);
    expect(calls.map(c => c.key)).toEqual(["a"]);
    expect(playTweens(root, [{ k: "a", dx: 3, dy: 0 }], 0)).toEqual([]);
    vi.restoreAllMocks();
    const plain = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
    Object.defineProperty(Element.prototype, "animate", { value: undefined, configurable: true, writable: true });
    try { expect(playTweens(root, [{ k: "a", dx: 3, dy: 0 }], 100)).toEqual([]); }
    finally { if (plain) Object.defineProperty(Element.prototype, "animate", plain); }
  });
});

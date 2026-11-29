// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { DsObj, DsStep, DsTrace } from "../learning/activities/ds";
import DsTraceView from "../learning/activities/DsTraceView";
import { PLAY_SPEEDS as SPEEDS, SHOW_WALK_MS } from "../learning/activities/dsMotion";
import LabTraceView from "./LabTraceView";

// CE4b (docs/enterprise-csharp-editor-review-ce.md §9) — the player:
//   • a sorting swap crosses (three keyframes: over / under), with «ما تغيّر:» saying it;
//   • «الحركة» switches every motion off — remembered on this device — while the sentence stays; with prefers-reduced-motion it is
//     off and cannot be switched on;
//   • «عرض للصف»: 2.5 s a step, every slide 0.9 s, by hand too;
//   • a called method's frame comes in; a returning one fades out with its value (not without motion); a jump says nothing;
//   • the course's own trace view: no sentence, no key.

type Call = { key: string | null; frames: Keyframe[]; options: KeyframeAnimationOptions };
let calls: Call[] = [];
beforeEach(() => {
  calls = [];
  vi.spyOn(Element.prototype, "animate").mockImplementation(function (this: Element, frames, options) {
    calls.push({ key: this.getAttribute("data-tween"), frames: frames as Keyframe[], options: options as KeyframeAnimationOptions });
    return { cancel: vi.fn(), finished: Promise.resolve() } as unknown as Animation;
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const arr = (items: string[]): DsObj => ({ id: 7, k: "array", type: "int[]", items });
const sortStep = (line: number, items: string[]): DsStep => ({ line, note: "", frames: [{ name: "Main", vars: [["a", { t: "ref", id: 7 }]] }], objs: [arr(items)], out: "", error: false });
// 1 a = {5, 2, 9} · 2 swap a[0], a[1] → {2, 5, 9} · 3 swap a[1], a[2] → {2, 9, 5}
const SORT: DsTrace = { lines: ["int[] a = {5, 2, 9};", "Swap(a, 0, 1);", "Swap(a, 1, 2);"], steps: [sortStep(1, ["5", "2", "9"]), sortStep(2, ["2", "5", "9"]), sortStep(3, ["2", "9", "5"])] };

const callStep = (line: number, frames: DsStep["frames"], ret?: string): DsStep => ({ line, note: "", frames, objs: [], out: "", error: false, ...(ret ? { ret } : {}) });
const MAIN = { name: "Main", vars: [] as DsStep["frames"][0]["vars"] }, F = { name: "Fact", vars: [["n", { t: "v", s: "3" }]] as DsStep["frames"][0]["vars"] };
// 1 Main · 2 Fact(3) called · 3 return 6 (recorded on the step before Fact leaves) · 4 back in Main
const CALLS: DsTrace = { lines: ["int r = Fact(3);", "static int Fact(int n)", "return 6;", "Console.WriteLine(r);"], steps: [callStep(1, [MAIN]), callStep(2, [MAIN, F]), callStep(3, [MAIN, F], "6"), callStep(4, [MAIN])] };

const next = () => fireEvent.click(screen.getByRole("button", { name: "الخطوة التالية" }));
const moved = () => screen.queryByTestId("lab-trace-moved")?.textContent?.replace(/\s+/g, " ").trim() ?? null;
const motionBox = () => screen.getByRole("checkbox", { name: "الحركة" }) as HTMLInputElement;

describe("CE4b — the player", () => {
  it("a sorting swap: both values cross (over and under), and «ما تغيّر:» says which cells", () => {
    render(<LabTraceView trace={SORT} epoch={1} />);
    next();
    expect(calls.map(c => c.key)).toEqual(["r7:v0", "r7:v1"]);
    expect(calls[0].frames).toHaveLength(3);
    expect(String(calls[0].frames[1].transform)).toMatch(/, -22px\)$/);                   // over the top
    expect(String(calls[1].frames[1].transform)).toMatch(/, 22px\)$/);                    // under
    expect(moved()).toBe("ما تغيّر: تبادلت الخانتان 0 و1 في a قيمتيهما: 5 ↔ 2.");
  });

  it("«الحركة» off: nothing slides and no key is written, the sentence stays; the choice is remembered on this device", () => {
    const first = render(<LabTraceView trace={SORT} epoch={1} />);
    expect(motionBox().checked).toBe(true);
    fireEvent.click(motionBox());
    next();
    expect(calls).toHaveLength(0);
    expect(first.container.querySelector("[data-tween]")).toBeNull();
    expect(first.container.querySelector(".lab-trace.has-motion")).toBeNull();
    expect(moved()).toContain("تبادلت الخانتان 0 و1");
    first.unmount();
    render(<LabTraceView trace={SORT} epoch={2} />);
    expect(motionBox().checked).toBe(false);                                              // remembered
    fireEvent.click(motionBox());
    next();
    expect(calls.map(c => c.key)).toEqual(["r7:v0", "r7:v1"]);
  });

  it("with prefers-reduced-motion «الحركة» is off and cannot be switched on; the sentence is still said", () => {
    vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })));
    render(<LabTraceView trace={SORT} epoch={1} />);
    expect(motionBox().checked).toBe(false);
    expect(motionBox().disabled).toBe(true);
    next();
    expect(calls).toHaveLength(0);
    expect(moved()).toContain("تبادلت");
  });

  it("«عرض للصف»: every slide lasts 0.9 s, by hand and in auto-play (2.5 s a step)", () => {
    vi.useFakeTimers();
    render(<LabTraceView trace={SORT} epoch={1} />);
    fireEvent.change(screen.getByLabelText("السرعة"), { target: { value: "show" } });
    next();
    expect(calls.every(c => c.options.duration === SHOW_WALK_MS)).toBe(true);
    calls = [];
    fireEvent.click(screen.getByRole("button", { name: "▶ تشغيل تلقائي" }));
    act(() => { vi.advanceTimersByTime(SPEEDS.show - 1); });
    expect(calls).toHaveLength(0);
    act(() => { vi.advanceTimersByTime(1); });
    expect(calls.length).toBe(2);
    expect(calls.every(c => c.options.duration === SHOW_WALK_MS)).toBe(true);
  });

  it("a called method's frame comes in on top; a returning one fades out with the value it returned", () => {
    render(<LabTraceView trace={CALLS} epoch={1} />);
    next();
    expect(calls).toEqual([expect.objectContaining({ key: "f1" })]);
    expect(moved()).toBe("ما تغيّر: استُدعيت Fact.");
    next(); next();
    const leaving = screen.getByTestId("lab-frame-leaving");
    expect(leaving.textContent).toBe("Fact ↩ 6");
    expect(leaving.getAttribute("aria-hidden")).toBe("true");
    expect(moved()).toBe("ما تغيّر: انتهت Fact وأعادت 6.");
  });

  it("without motion no fading frame; a jump says nothing; the course's trace view has neither sentence nor key", () => {
    const { unmount } = render(<LabTraceView trace={CALLS} epoch={1} />);
    fireEvent.click(motionBox());
    next(); next(); next();
    expect(screen.queryByTestId("lab-frame-leaving")).toBeNull();
    expect(moved()).toBe("ما تغيّر: انتهت Fact وأعادت 6.");
    fireEvent.click(screen.getByRole("button", { name: "من البداية" }));
    expect(moved()).toBeNull();
    unmount();
    const course = render(<DsTraceView cfg={SORT} epoch={1} />);
    next();
    expect(moved()).toBeNull();
    expect(course.container.querySelector("[data-tween]")).toBeNull();
  });
});

// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, render } from "@testing-library/react";
import type { DsFrame, DsObj, DsStep, DsTrace } from "./ds";
import { ChainDrawing } from "./DsDraw";
import { chainCellAt, chainEndAt, chainLayout, rowLayout, rowValueAt, treeLayout } from "./dsLayout";
import { chainGone, motionSentences, tweensOf, type Tween } from "./dsTransitions";
import { followFirst, glideLine, keyframesOf } from "./useStepTweens";
import ObjectDiagram from "../../studentTools/ObjectDiagram";
import type { OgGraph } from "../../studentTools/objectGraph";

// CE4c (docs/enterprise-csharp-editor-review-ce.md §10) — the pure part and the small pieces:
//   • M3 a value copied within an array travels from its cell — only when the line that ran is such a copy and one cell held it;
//   • M8 a cell taken out of a chain is found where it was (and said); M10 tree cells moving to new columns slide, edges between
//     moved cells fade in again;
//   • M13 / M14 a variable that took a returned value drops in (and is named in the sentence), any other changed one rises;
//   • rise ends at the still drawing; M18 the camera follows a part only when it is out of the window; M15 the program counter
//     glides by the distance between the two lines; the falling copy of a removed cell; M16 the object diagram's redrawn arrow.

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const frame = (name: string, vars: DsFrame["vars"] = []): DsFrame => ({ name, vars });
const at = (frames: DsFrame[], objs: DsObj[], line = 1, ret?: string): DsStep => ({ line, note: "", frames, objs, out: "", error: false, ...(ret !== undefined ? { ret } : {}) });
const cfg = (lines: string[] = ["x"]): DsTrace => ({ lines, steps: [] });
const only = (t: Tween[], re: RegExp) => t.filter(x => re.test(x.k));

const arr = (items: string[]) => at([frame("Main", [["a", { t: "ref", id: 7 }]])], [{ id: 7, k: "array", type: "int[]", items }], 2);
const COPY = ["int[] a = {3, 5, 2};", "a[j + 1] = a[j];"];

describe("CE4c — M3: a value copied within an array", () => {
  it("travels from the cell it was copied from (over the top), and is said", () => {
    const a = arr(["3", "5", "2"]), b = arr(["3", "5", "5"]);
    const la = rowLayout("array", ["3", "5", "2"], []), lb = rowLayout("array", ["3", "5", "5"], []);
    expect(only(tweensOf(a, b, cfg(COPY)), /^r7:/)).toEqual([{ k: "r7:v2", dx: rowValueAt(la, 1).x - rowValueAt(lb, 2).x, dy: 0, arc: 22 }]);
    expect(motionSentences(a, b, cfg(COPY))).toEqual(["نُسخت قيمة الخانة 1 إلى الخانة 2 في a: 5."]);
  });
  it("not when the line is no copy from the same array, nor when two cells held the value", () => {
    expect(only(tweensOf(arr(["3", "5", "2"]), arr(["3", "5", "5"]), cfg(["", "a[2] = 5;"])), /^r7:/)).toEqual([]);
    expect(only(tweensOf(arr(["3", "5", "2"]), arr(["3", "5", "5"]), cfg(["", "a[j + 1] = b[j];"])), /^r7:/)).toEqual([]);
    expect(only(tweensOf(arr(["5", "5", "2"]), arr(["5", "5", "5"]), cfg(COPY)), /^r7:/)).toEqual([]);
  });
});

const node = (id: number, next: number | null): DsObj => ({ id, k: "node", v: "n" + id, next });
const chain = (objs: DsObj[]) => at([frame("Main", [["head", { t: "ref", id: 1 }]])], objs);

describe("CE4c — M8: a cell taken out of a chain", () => {
  it("is found where it was drawn, and said; not while the chains are different drawings", () => {
    const a = chain([node(1, 2), node(2, 3), node(3, null)]), b = chain([node(1, 3), node(3, null)]);
    const was = chainLayout(["n1", "n2", "n3"]);
    expect([...chainGone(a, b, cfg())]).toEqual([[0, [{ key: 2, v: "n2", x: chainCellAt(was, 1).x, end: chainEndAt(was).x }]]]);
    expect(motionSentences(a, b, cfg())).toContain("خرجت الخلية n2 من السلسلة.");
    const two = at([frame("Main", [["head", { t: "ref", id: 1 }], ["o", { t: "ref", id: 9 }]])], [node(1, 3), node(3, null), node(9, null)]);
    expect(chainGone(a, two, cfg()).size).toBe(0);
  });
  it("its falling copy is drawn hidden from readers where it was, and the drawing is wide enough for it; none without `gone`", () => {
    const html = renderToStaticMarkup(createElement(ChainDrawing, { cells: [{ key: 1, v: "n1" }], gone: [{ key: 2, v: "n2", x: 300, end: 400 }] }));
    expect(html).toContain('class="is-leave is-drop" aria-hidden="true"');
    expect(html).toMatch(/<rect class="learning-ds-cell" x="300"/);
    expect(Number(/width="([\d.]+)"/.exec(html)![1])).toBeGreaterThan(400 + 30);               // the old end («null») fits too
    expect(renderToStaticMarkup(createElement(ChainDrawing, { cells: [{ key: 1, v: "n1" }] }))).not.toContain("is-drop");
  });
});

const bin = (id: number, v: string, l: number | null = null, r: number | null = null): DsObj => ({ id, k: "bin", v, l, r });
const tree = (objs: DsObj[]) => at([frame("Main", [["root", { t: "ref", id: 1 }]])], objs);

describe("CE4c — M10: tree cells moving to new columns", () => {
  it("slide there; the edge to a moved cell fades in again; the cell that did not move stays", () => {
    // 10 → 15 (right) ; then 12 put left of 15: 15 moves one column right
    const a = tree([bin(1, "10", null, 2), bin(2, "15")]), b = tree([bin(1, "10", null, 2), bin(2, "15", 3), bin(3, "12")]);
    const la = treeLayout(["10", "15"], [{ x: 0, depth: 0 }, { x: 1, depth: 1 }]), lb = treeLayout(["10", "15", "12"], [{ x: 0, depth: 0 }, { x: 2, depth: 1 }, { x: 1, depth: 2 }]);
    const t = only(tweensOf(a, b, cfg()), /^b0:/);
    expect(t).toContainEqual({ k: "b0:n2", dx: la.at({ x: 1, depth: 1 }).cx - lb.at({ x: 2, depth: 1 }).cx, dy: 0 });
    expect(t).toContainEqual({ k: "b0:e2", dx: 0, dy: 0, kind: "fade" });
    expect(t.map(x => x.k).sort()).toEqual(["b0:e2", "b0:e3", "b0:n2", "b0:n3"]);           // 12 comes out of 15 (M9); 10 stays
  });
});

describe("CE4c — M13 / M14: values", () => {
  const F = frame("Fact", [["n", { t: "v", s: "3" }]]);
  it("the variable that took the returned value drops in from the returning frame, and is named", () => {
    const a = at([frame("Main"), F], [], 3, "6"), b = at([frame("Main", [["r", { t: "v", s: "6" }]])], [], 1);
    expect(tweensOf(a, b, cfg())).toEqual([{ k: "f0:x:r", dx: 0, dy: -26, kind: "rise" }]);
    expect(motionSentences(a, b, cfg())).toEqual(["انتهت Fact وأعادت 6، وأخذها r."]);
  });
  it("any other changed value rises; two that took the same value are not guessed (both rise)", () => {
    const x = (v: string) => at([frame("Main", [["x", { t: "v", s: v }]])], []);
    expect(tweensOf(x("3"), x("4"), cfg())).toEqual([{ k: "f0:x:x", dx: 0, dy: 8, kind: "rise" }]);
    expect(tweensOf(x("3"), x("3"), cfg())).toEqual([]);
    const a = at([frame("Main"), F], [], 3, "6"), b = at([frame("Main", [["r", { t: "v", s: "6" }], ["s", { t: "v", s: "6" }]])], []);
    expect(tweensOf(a, b, cfg()).map(t => t.dy)).toEqual([8, 8]);
    expect(motionSentences(a, b, cfg())).toEqual(["انتهت Fact وأعادت 6."]);
  });
  it("rise ends at the value's place, opaque", () => {
    expect(keyframesOf({ k: "a", dx: 0, dy: 8, kind: "rise" })).toEqual([{ transform: "translate(0px, 8px)", opacity: 0 }, { transform: "translate(0px, 0px)", opacity: 1 }]);
  });
});

describe("CE4c — the camera, the program counter, the object diagram", () => {
  const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 10, width: 10, height: bottom - top, x: 0, y: top, toJSON() {} }) as DOMRect;
  it("M18: a part wholly out of the window is brought into view; a part in (or partly in) view is left", () => {
    const el = document.createElement("div");
    const scroll = vi.fn();
    (el as HTMLElement).scrollIntoView = scroll;
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(box(window.innerHeight + 50, window.innerHeight + 90));
    expect(followFirst(el)).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ block: "nearest", inline: "nearest", behavior: "smooth" });
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(box(window.innerHeight - 5, window.innerHeight + 30));
    expect(followFirst(el)).toBe(false);
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(box(-80, -10));
    expect(followFirst(el)).toBe(true);
  });
  it("M15: the marker glides from the line that ran before, by the distance between them", () => {
    const ol = document.createElement("ol");
    ol.innerHTML = '<li class="learning-trace-line"></li><li class="learning-trace-line"></li><li class="learning-trace-line is-current"><span class="lab-pc"></span></li>';
    [...ol.children].forEach((li, i) => Object.defineProperty(li, "offsetTop", { value: i * 20 }));
    const marker = ol.querySelector(".lab-pc")!;
    const play = vi.spyOn(marker, "animate").mockReturnValue({ cancel() {}, finished: Promise.resolve() } as unknown as Animation);
    expect(glideLine(ol, 1, 450)).not.toBeNull();
    expect(play).toHaveBeenCalledWith([{ transform: "translate(0px, -40px)" }, { transform: "translate(0px, 0px)" }], expect.objectContaining({ duration: 450 }));
    expect(glideLine(ol, 3, 450)).toBeNull();                                                 // the same line: nothing
    expect(glideLine(ol, 1, 0)).toBeNull();
  });
  it("M16: walking, a row whose reference changed has its arrow drawn again; not otherwise", () => {
    const g: OgGraph = { roots: [{ name: "p", top: true, target: 1 }], hidden: 0, nodes: [
      { id: 1, kind: "obj", title: "Person", col: 1, fresh: false, changed: true, more: 0, rows: [{ key: "Friend", text: "", ref: 2, changed: true, marks: [] }, { key: "Age", text: "23", ref: null, changed: true, marks: [] }] },
      { id: 2, kind: "obj", title: "Person", col: 2, fresh: false, changed: false, more: 0, rows: [] },
    ] };
    const walking = render(createElement(ObjectDiagram, { graph: g, motion: true, walking: true }));
    const drawn = walking.container.querySelectorAll(".lab-og-draw");
    expect(drawn).toHaveLength(1);
    expect(drawn[0].getAttribute("pathLength")).toBe("100");
    expect(walking.container.querySelector("svg.lab-og-walk")).not.toBeNull();
    walking.unmount();
    const still = render(createElement(ObjectDiagram, { graph: g, motion: true }));
    expect(still.container.querySelector(".lab-og-draw, .lab-og-walk")).toBeNull();
  });
});

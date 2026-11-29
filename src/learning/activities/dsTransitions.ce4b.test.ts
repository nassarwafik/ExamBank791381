// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DsFrame, DsObj, DsStep, DsTrace } from "./ds";
import { ChainDrawing, RowDrawing, TreeDrawing } from "./DsDraw";
import { chainCellAt, chainEndAt, chainLabelAt, chainLayout, rowLayout, rowValueAt, treeLayout } from "./dsLayout";
import { frameLeft, motionSentences, tweensOf, type Tween } from "./dsTransitions";
import { PLAY_SPEEDS, SHOW_WALK_MS, WALK_MS, walkMs } from "./dsMotion";
import { keyframesOf } from "./useStepTweens";

// CE4b (docs/enterprise-csharp-editor-review-ce.md §9) — the pure part:
//   • M1 a sorting swap crosses (one value over, one under); a written value, three changes, a new length: nothing;
//   • M5 the cells of a chain that stayed slide (an insert in the middle pushes them on, a removal closes up), the end with them,
//     and a name moves only by what its own cell did not; M6 a cell whose Next changed draws its arrow out again;
//   • M9 a new tree cell comes out of its parent (a new cell under a new parent: nothing); M12 a called method's frame comes in,
//     a returning one is told with its value;
//   • every move in words; every kind of motion ENDS at the still drawing; the «عرض» speed;
//   • pins: the new parts are drawn where the layout says, and the course's drawings carry no key.

const frame = (name: string, vars: DsFrame["vars"] = []): DsFrame => ({ name, vars });
const at = (frames: DsFrame[], objs: DsObj[], ret?: string): DsStep => ({ line: 1, note: "", frames, objs, out: "", error: false, ...(ret !== undefined ? { ret } : {}) });
const cfg = (pointers?: string[][]): DsTrace => ({ lines: ["x"], steps: [], ...(pointers ? { pointers } : {}) });

const arrStep = (items: string[]) => at([frame("Main", [["a", { t: "ref", id: 7 }]])], [{ id: 7, k: "array", type: "int[]", items }]);
const node = (id: number, next: number | null, v = "n" + id): DsObj => ({ id, k: "node", v, next });
const chainStep = (objs: DsObj[], p?: number) => at([frame("Main", [["head", { t: "ref", id: 1 }], ...(p ? [["p", { t: "ref", id: p }] as [string, { t: "ref"; id: number }]] : [])])], objs);
const bin = (id: number, v: string, l: number | null = null, r: number | null = null): DsObj => ({ id, k: "bin", v, l, r });
const treeStep = (objs: DsObj[]) => at([frame("Main", [["root", { t: "ref", id: 1 }]])], objs);
const keys = (t: Tween[]) => t.map(x => x.k).sort();

describe("CE4b — M1: a sorting swap", () => {
  it("each of the two values crosses to the other cell: the one going left over the top, the one going right under", () => {
    const a = arrStep(["5", "2", "9", "4"]), b = arrStep(["5", "4", "9", "2"]);
    const la = rowLayout("array", ["5", "2", "9", "4"], []), lb = rowLayout("array", ["5", "4", "9", "2"], []);
    expect(tweensOf(a, b, cfg())).toEqual([
      { k: "r7:v1", dx: rowValueAt(la, 3).x - rowValueAt(lb, 1).x, dy: 0, arc: 22 },
      { k: "r7:v3", dx: rowValueAt(la, 1).x - rowValueAt(lb, 3).x, dy: 0, arc: -22 },
    ]);
  });
  it("a value written into a cell, three cells changed, a new length: no swap", () => {
    expect(tweensOf(arrStep(["5", "2"]), arrStep(["5", "7"]), cfg())).toEqual([]);
    expect(tweensOf(arrStep(["1", "2", "3"]), arrStep(["3", "1", "2"]), cfg())).toEqual([]);
    expect(tweensOf(arrStep(["1", "2"]), arrStep(["2", "1", "3"]), cfg())).toEqual([]);
    expect(tweensOf(arrStep(["1", "2"]), arrStep(["3", "4"]), cfg())).toEqual([]);                  // two cells written, not exchanged
  });
});

describe("CE4b — M5 / M6: a chain changes", () => {
  const before = [node(1, 3), node(3, null)], after = [node(1, 2), node(2, 3), node(3, null)];
  it("a cell put in the middle: the cells after it slide on, the end with them; the cell before draws its arrow out again", () => {
    const la = chainLayout(["n1", "n3"]), lb = chainLayout(["n1", "n2", "n3"]);
    expect(tweensOf(chainStep(before), chainStep(after), cfg())).toEqual([
      { k: "c0:n3", dx: chainCellAt(la, 1).x - chainCellAt(lb, 2).x, dy: 0 },
      { k: "c0:end", dx: chainEndAt(la).x - chainEndAt(lb).x, dy: 0 },
      { k: "c0:e1", dx: 0, dy: 0, kind: "grow" },
    ]);
  });
  it("a cell taken out: they close up the other way", () => {
    expect(keys(tweensOf(chainStep(after), chainStep(before), cfg()))).toEqual(["c0:e1", "c0:end", "c0:n3"]);
    expect(tweensOf(chainStep(after), chainStep(before), cfg()).find(t => t.k === "c0:n3")!.dx).toBeGreaterThan(0);
  });
  it("a name under a cell that slides moves with it (no motion of its own); a name going to a sliding cell moves by the difference", () => {
    expect(tweensOf(chainStep(before, 3), chainStep(after, 3), cfg()).some(t => t.k === "c0:l:p")).toBe(false);
    const la = chainLayout(["n1", "n3"]), lb = chainLayout(["n1", "n2", "n3"]);
    const cell = chainCellAt(la, 1).x - chainCellAt(lb, 2).x;
    // p under n1 (second name, after head) → p under n3 (alone), and n3 slid by `cell`
    const t = tweensOf(chainStep(before, 1), chainStep(after, 3), cfg()).find(x => x.k === "c0:l:p")!;
    expect(t.dx).toBeCloseTo(chainLabelAt(la, 0, 1).x - cell - chainLabelAt(lb, 2, 0).x);
    expect(t.dy).toBeCloseTo(chainLabelAt(la, 0, 1).y - chainLabelAt(lb, 2, 0).y);
  });
});

describe("CE4b — M9 / M12: a tree cell, a method", () => {
  it("a new tree cell comes out of its parent, its edge fading in; under a new parent: nothing", () => {
    const b = treeStep([bin(1, "10", 2), bin(2, "5")]);
    const l = treeLayout(["10", "5"], [{ x: 1, depth: 0 }, { x: 0, depth: 1 }]);
    const p = l.at({ x: 1, depth: 0 }), c = l.at({ x: 0, depth: 1 });
    // CE4c M10: the root itself moves one column right to make room (its own slide); the new cell comes out of it
    const la = treeLayout(["10"], [{ x: 0, depth: 0 }]);
    expect(tweensOf(treeStep([bin(1, "10")]), b, cfg())).toEqual([
      { k: "b0:n1", dx: la.at({ x: 0, depth: 0 }).cx - p.cx, dy: 0 },
      { k: "b0:n2", dx: p.cx - c.cx, dy: p.cy - c.cy, kind: "enter" },
      { k: "b0:e2", dx: 0, dy: 0, kind: "fade" },
    ]);
    expect(tweensOf(treeStep([]), treeStep([bin(1, "10", 2), bin(2, "5")]), cfg())).toEqual([]);
  });
  it("a called method's frame comes in on top; a returning one is told with the value it returned", () => {
    const main = at([frame("Main")], []), inF = at([frame("Main"), frame("F")], [], "6");
    expect(tweensOf(main, inF, cfg())).toEqual([{ k: "f1", dx: 0, dy: -14, kind: "enter" }]);
    expect(frameLeft(inF, main)).toEqual({ name: "F", ret: "6" });
    expect(frameLeft(main, inF)).toBeNull();
    expect(frameLeft(at([frame("Main"), frame("G")], []), at([frame("Other")], []))).toBeNull();
  });
});

describe("CE4b — what moved, in words", () => {
  it("says each move once, plainly", () => {
    const q = (items: string[]) => at([frame("Main", [["q", { t: "ref", id: 2 }]])], [{ id: 2, k: "queue", items }]);
    const s = (items: string[]) => at([frame("Main", [["s", { t: "ref", id: 3 }]])], [{ id: 3, k: "stack", items }]);
    expect(motionSentences(arrStep(["5", "2", "9", "4"]), arrStep(["5", "4", "9", "2"]), cfg())).toEqual(["تبادلت الخانتان 1 و3 في a قيمتيهما: 2 ↔ 4."]);
    expect(motionSentences(q(["Ali", "Sara"]), q(["Sara"]), cfg())).toEqual(["خرج Ali من رأس الدور q، فتقدّم ما بعده."]);
    expect(motionSentences(q(["Ali"]), q(["Ali", "Sara"]), cfg())).toEqual(["دخل Sara نهاية الدور q."]);
    expect(motionSentences(s(["1"]), s(["2", "1"]), cfg())).toEqual(["دُفع 2 إلى قمة الراصّة s."]);
    expect(motionSentences(s(["2", "1"]), s(["1"]), cfg())).toEqual(["رُفع 2 عن قمة الراصّة s."]);
    expect(motionSentences(chainStep([node(1, 3), node(3, null)]), chainStep([node(1, 2), node(2, 3), node(3, null)]), cfg()))
      .toEqual(["تحوّل سهم Next في الخلية n1 إلى الخلية n2.", "أُنشئت خلية جديدة قيمتها n2."]);
    expect(motionSentences(chainStep([node(1, 2), node(2, null)], 1), chainStep([node(1, 2), node(2, null)], 2), cfg())).toEqual(["p انتقل إلى الخلية n2."]);
    expect(motionSentences(treeStep([bin(1, "10")]), treeStep([bin(1, "10", null, 2), bin(2, "15")]), cfg())).toEqual(["أُضيفت 15 إلى الشجرة ابنًا أيمن لـ 10."]);
    const marks = (i: string) => at([frame("Main", [["a", { t: "ref", id: 7 }], ["i", { t: "v", s: i }]])], [{ id: 7, k: "array", type: "int[]", items: ["1", "2"] }]);
    expect(motionSentences(marks("0"), marks("1"), cfg([["a", "i"]]))).toEqual(["i انتقل إلى الخانة 1 في a."]);
    expect(motionSentences(at([frame("Main")], []), at([frame("Main"), frame("Fact")], []), cfg())).toEqual(["استُدعيت Fact."]);
    expect(motionSentences(at([frame("Main"), frame("Fact")], [], "6"), at([frame("Main")], []), cfg())).toEqual(["انتهت Fact وأعادت 6."]);
    expect(motionSentences(arrStep(["1"]), arrStep(["1"]), cfg())).toEqual([]);
  });
});

describe("CE4b — every motion ends at the still drawing; the «عرض» speed", () => {
  it("move, arc, grow, enter and fade all end at the part's place, whole and opaque", () => {
    for (const t of [{ k: "a", dx: 5, dy: 1 }, { k: "a", dx: 5, dy: 0, arc: 22 }, { k: "a", dx: 0, dy: 0, kind: "grow" }, { k: "a", dx: 3, dy: 4, kind: "enter" }, { k: "a", dx: 0, dy: 0, kind: "fade" }] as Tween[]) {
      const last = keyframesOf(t).at(-1)!;
      if (last.transform !== undefined) expect(String(last.transform)).toMatch(/^(translate\(0px, 0px\)( scale\(1\))?|scaleX\(1\))$/);
      if (last.opacity !== undefined) expect(last.opacity).toBe(1);
    }
    expect(keyframesOf({ k: "a", dx: 10, dy: 0, arc: 22 })[1]).toEqual({ transform: "translate(5px, -22px)", offset: 0.5 });   // over the top
    expect(keyframesOf({ k: "a", dx: 10, dy: 0, arc: -22 })[1]).toEqual({ transform: "translate(5px, 22px)", offset: 0.5 });  // under
  });
  it("«عرض»: 2.5 s a step, every slide 0.9 s (by hand too); the other speeds as before", () => {
    expect(PLAY_SPEEDS.show).toBe(2500);
    expect([walkMs(true, PLAY_SPEEDS.show), walkMs(false, PLAY_SPEEDS.show)]).toEqual([SHOW_WALK_MS, SHOW_WALK_MS]);
    expect([walkMs(false, PLAY_SPEEDS.normal), walkMs(true, PLAY_SPEEDS.slow), walkMs(true, PLAY_SPEEDS.fast)]).toEqual([WALK_MS, WALK_MS, 210]);
  });
});

describe("CE4b — pins: the new parts are drawn where the layout says; the course writes no key", () => {
  const svg = (el: Parameters<typeof renderToStaticMarkup>[0]) => new DOMParser().parseFromString(renderToStaticMarkup(el), "image/svg+xml");
  const num = (e: Element | null | undefined, a: string) => Number(e?.getAttribute(a));
  it("a cell's value, a chain cell and its end, a tree cell", () => {
    const items = ["5", "long value", "9"], rl = rowLayout("array", items, []);
    const rd = svg(createElement(RowDrawing, { kind: "array", type: "int[]", items, indexed: true, tag: "r" }));
    items.forEach((_, i) => expect(num(rd.querySelector(`[data-tween="r:v${i}"]`), "x")).toBeCloseTo(rowValueAt(rl, i).x));
    const cl = chainLayout(["a", "bbb"]);
    const cd = svg(createElement(ChainDrawing, { cells: [{ key: 1, v: "a" }, { key: 2, v: "bbb" }], tag: "c" }));
    expect(num(cd.querySelector('[data-tween="c:n2"] rect'), "x")).toBeCloseTo(chainCellAt(cl, 1).x);
    expect(num(cd.querySelector('[data-tween="c:end"]'), "x")).toBeCloseTo(chainEndAt(cl).x);
    expect(cd.querySelector('[data-tween="c:e1"] line')).not.toBeNull();
    const cells = [{ key: 1, v: "10", x: 1, depth: 0, parent: null }, { key: 2, v: "5", x: 0, depth: 1, parent: 1 }];
    const td = svg(createElement(TreeDrawing, { cells, tag: "b" }));
    const tl = treeLayout(["10", "5"], cells);
    expect([num(td.querySelector('[data-tween="b:n2"] circle'), "cx"), num(td.querySelector('[data-tween="b:n2"] circle'), "cy")]).toEqual([tl.at(cells[1]).cx, tl.at(cells[1]).cy]);
    expect(td.querySelector('line[data-tween="b:e2"]')).not.toBeNull();
  });
  it("in the player every value is drawn after every cell (a crossing value is never hidden under a cell); the course keeps each in its cell", () => {
    const el = (tag?: string) => svg(createElement(RowDrawing, { kind: "array", type: "int[]", items: ["5", "2", "9"], indexed: true, tag }));
    const order = (d: Document) => [...d.querySelectorAll("rect, text.learning-ds-value")].map(e => e.tagName.toLowerCase());
    expect(order(el("r"))).toEqual(["rect", "rect", "rect", "text", "text", "text"]);
    expect(order(el())).toEqual(["rect", "text", "rect", "text", "rect", "text"]);
  });
  it("without `tag` no chain, tree or row part carries a key", () => {
    for (const el of [
      createElement(ChainDrawing, { cells: [{ key: 1, v: "a" }, { key: 2, v: "b" }] }),
      createElement(TreeDrawing, { cells: [{ key: 1, v: "10", x: 1, depth: 0, parent: null }, { key: 2, v: "5", x: 0, depth: 1, parent: 1 }] }),
      createElement(RowDrawing, { kind: "array", type: "int[]", items: ["1", "2"], indexed: true }),
    ]) expect(renderToStaticMarkup(el)).not.toContain("data-tween");
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DsFrame, DsObj, DsStep, DsTrace } from "./ds";
import { ChainDrawing, QueueDrawing, RowDrawing, StackDrawing } from "./DsDraw";
import { chainLabelAt, chainLayout, queueItemAt, queueLayout, rowArrowAt, rowLayout, rowNameAt, stackItemAt, stackLayout } from "./dsLayout";
import { TWEEN_MAX, tweensOf } from "./dsTransitions";
import { walkMs, WALK_MS } from "./dsMotion";

// CE4a (docs/enterprise-csharp-editor-review-ce.md §4) — «FLIP by data», the pure part:
//   • M2 an index arrow goes to its new cell (whole, or each name alone when the arrow's names changed); M4 a queue's items slide to
//     the head when it leaves, a stack's items slide under a push / over a pop; M7 a name goes to the next chain cell;
//   • nothing is guessed: a replaced value, an enqueue, a duplicated name, a changed number of chains, too many parts → nothing moves;
//   • the geometry the tweens use IS the geometry drawn (a pin: the layout functions against the drawings' own attributes);
//   • a drawing without `tag` (the course) writes no motion key.

const frame = (vars: DsFrame["vars"], name = "Main"): DsFrame => ({ name, vars });
const at = (frames: DsFrame[], objs: DsObj[]): DsStep => ({ line: 1, note: "", frames, objs, out: "", error: false });
const cfg = (steps: DsStep[], pointers?: string[][]): DsTrace => ({ lines: ["x"], steps, ...(pointers ? { pointers } : {}) });

const arr = (items: string[]): DsObj => ({ id: 7, k: "array", type: "int[]", items });
const arrStep = (marks: Record<string, string>) => at([frame([["a", { t: "ref", id: 7 }], ...Object.entries(marks).map(([n, v]): [string, { t: "v"; s: string }] => [n, { t: "v", s: v }])])], [arr(["5", "2", "9"])]);
const queue = (items: string[]): DsObj => ({ id: 2, k: "queue", items });
const stack = (items: string[]): DsObj => ({ id: 1, k: "stack", items });
const boxStep = (o: DsObj) => at([frame([["s", { t: "ref", id: o.id }]])], [o]);
const n = (id: number, next: number | null): DsObj => ({ id, k: "node", v: "n" + id, next });
const CHAIN = [n(1, 2), n(2, 3), n(3, null)];
const chainStep = (p: number, objs: DsObj[] = CHAIN) => at([frame([["head", { t: "ref", id: 1 }], ["p", { t: "ref", id: p }]])], objs);

// CE4c: a move also lets the variables whose value changed rise into their boxes (M14, "f<frame>:x:<name>"); these tests are about the
// structures' parts, so they compare those only (the value motion has its own tests in dsTransitions.ce4c.test.ts)
const parts = (t: ReturnType<typeof tweensOf>) => t.filter(x => !/^f\d+:x:/.test(x.k));

describe("CE4a — M2: index arrows", () => {
  it("an arrow that keeps its names slides whole to its new cell (and back)", () => {
    const a = arrStep({ i: "0" }), b = arrStep({ i: "1" }), c = cfg([a, b], [["a", "i"]]);
    const l = rowLayout("array", ["5", "2", "9"], [{ name: "i", at: 0 }]);
    const dx = rowArrowAt(l, 0).x - rowArrowAt(l, 1).x;
    expect(parts(tweensOf(a, b, c))).toEqual([{ k: "r7:a:i", dx, dy: 0 }]);
    expect(parts(tweensOf(b, a, c))).toEqual([{ k: "r7:a:i", dx: -dx, dy: 0 }]);
    expect(dx).toBeLessThan(0);                                                    // it came from the left
  });
  it("names that part ways go each alone (the arrow they shared is gone): j to the next cell, i up into the free place", () => {
    const a = arrStep({ i: "0", j: "0" }), b = arrStep({ i: "0", j: "1" }), c = cfg([a, b], [["a", "i"], ["a", "j"]]);
    const la = rowLayout("array", ["5", "2", "9"], [{ name: "i", at: 0 }, { name: "j", at: 0 }]);
    const lb = rowLayout("array", ["5", "2", "9"], [{ name: "i", at: 0 }, { name: "j", at: 1 }]);
    const t = parts(tweensOf(a, b, c));
    expect(t).toContainEqual({ k: "r7:n:j", dx: rowNameAt(la, 0, 1).x - rowNameAt(lb, 1, 0).x, dy: rowNameAt(la, 0, 1).y - rowNameAt(lb, 1, 0).y });
    expect(t).toContainEqual({ k: "r7:n:i", dx: 0, dy: rowNameAt(la, 0, 0).y - rowNameAt(lb, 0, 0).y });
    expect(t.map(x => x.k).sort()).toEqual(["r7:n:i", "r7:n:j"]);                  // no whole arrow: neither arrow existed before
  });
  it("an arrow that did not move, a new arrow, a gone arrow: nothing", () => {
    const c = cfg([], [["a", "i"]]);
    expect(tweensOf(arrStep({ i: "1" }), arrStep({ i: "1" }), c)).toEqual([]);
    expect(parts(tweensOf(arrStep({}), arrStep({ i: "1" }), c))).toEqual([]);              // (i itself, just appeared, rises: CE4c M14)
    expect(tweensOf(arrStep({ i: "1" }), arrStep({}), c)).toEqual([]);
  });
});

describe("CE4a — M4: a queue's head leaves, a stack's push / pop", () => {
  it("the items behind a leaving head slide to the head by its width", () => {
    const a = boxStep(queue(["a", "b", "c"])), b = boxStep(queue(["b", "c"]));
    const la = queueLayout(["a", "b", "c"]), lb = queueLayout(["b", "c"]);
    expect(tweensOf(a, b, cfg([a, b]))).toEqual([
      { k: "q2:i0", dx: queueItemAt(la, 1).x - queueItemAt(lb, 0).x, dy: 0 },
      { k: "q2:i1", dx: queueItemAt(la, 2).x - queueItemAt(lb, 1).x, dy: 0 },
    ]);
    expect(queueItemAt(la, 1).x - queueItemAt(lb, 0).x).toBeGreaterThan(0);       // they were to the right
    expect(tweensOf(b, a, cfg([a, b]))).toEqual([                                   // a step back: they go back to the right
      { k: "q2:i1", dx: queueItemAt(lb, 0).x - queueItemAt(la, 1).x, dy: 0 },
      { k: "q2:i2", dx: queueItemAt(lb, 1).x - queueItemAt(la, 2).x, dy: 0 },
    ]);
  });
  it("a push: the items under the new top come down one cell; a pop: they go up", () => {
    const one = boxStep(stack(["1"])), two = boxStep(stack(["2", "1"]));
    const ch = stackLayout(["1"]).ch;
    expect(tweensOf(one, two, cfg([]))).toEqual([{ k: "s1:i1", dx: 0, dy: -ch }]);
    expect(tweensOf(two, one, cfg([]))).toEqual([{ k: "s1:i0", dx: 0, dy: ch }]);
  });
  it("an item put at the tail, a replaced value, two at once: nothing", () => {
    expect(tweensOf(boxStep(queue(["a"])), boxStep(queue(["a", "b"])), cfg([]))).toEqual([]);
    expect(tweensOf(boxStep(queue(["a", "b"])), boxStep(queue(["x", "b"])), cfg([]))).toEqual([]);
    expect(tweensOf(boxStep(stack(["1"])), boxStep(stack(["3", "2", "1"])), cfg([]))).toEqual([]);
  });
});

describe("CE4a — M7: a name goes to the next chain cell", () => {
  it("p = p.GetNext(): p (its arrow with it) slides from cell n1 to cell n2", () => {
    const a = chainStep(1), b = chainStep(2), l = chainLayout(["n1", "n2", "n3"]);
    // under n1: head (k 0) and p (k 1); under n2: p alone (k 0)
    expect(parts(tweensOf(a, b, cfg([a, b])))).toEqual([{ k: "c0:l:p", dx: chainLabelAt(l, 0, 1).x - chainLabelAt(l, 1, 0).x, dy: chainLabelAt(l, 0, 1).y - chainLabelAt(l, 1, 0).y }]);
  });
  it("a name drawn twice in one step (two callers' p) is ambiguous; a new chain drawing: nothing moves", () => {
    const twice = (p: number) => at([frame([["p", { t: "ref", id: 1 }]], "Main"), frame([["p", { t: "ref", id: p }]], "F"), frame([], "G")], CHAIN);
    expect(parts(tweensOf(twice(1), twice(2), cfg([])))).toEqual([]);
    const withOther = at([frame([["head", { t: "ref", id: 1 }], ["p", { t: "ref", id: 2 }], ["o", { t: "ref", id: 9 }]])], [...CHAIN, n(9, null)]);
    expect(parts(tweensOf(chainStep(1), withOther, cfg([])))).toEqual([]);
  });
});

describe("CE4a — limits and timing", () => {
  it("more than TWEEN_MAX parts move nothing (the drawing simply shows the new step)", () => {
    const many = (k: number) => Array.from({ length: k }, (_, i) => "v" + i);
    expect(tweensOf(boxStep(queue(many(TWEEN_MAX + 1))), boxStep(queue(many(TWEEN_MAX + 1).slice(1))), cfg([]))).toHaveLength(TWEEN_MAX);
    expect(tweensOf(boxStep(queue(many(TWEEN_MAX + 2))), boxStep(queue(many(TWEEN_MAX + 2).slice(1))), cfg([]))).toEqual([]);
  });
  it("a slide lasts WALK_MS by hand; in auto-play at most 60% of a step (slow 450, normal 450, fast 210)", () => {
    expect(walkMs(false, 0)).toBe(WALK_MS);
    expect([walkMs(true, 1400), walkMs(true, 800), walkMs(true, 350)]).toEqual([450, 450, 210]);
  });
});

describe("CE4a — pins: the geometry moved is the geometry drawn; the course writes no key", () => {
  const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => new DOMParser().parseFromString(renderToStaticMarkup(el), "image/svg+xml");
  const num = (e: Element | null | undefined, a: string) => Number(e?.getAttribute(a));
  it("queue / stack items, an index arrow and its names, a chain cell's names are drawn where the layout says", () => {
    const q = ["a", "bb", "ccc"];
    const qd = html(createElement(QueueDrawing, { items: q, tag: "q" }));
    q.forEach((_, i) => expect(num(qd.querySelector(`[data-tween="q:i${i}"] rect`), "x")).toBeCloseTo(queueItemAt(queueLayout(q), i).x + 1.5));
    const sd = html(createElement(StackDrawing, { items: ["2", "1"], tag: "s" }));
    [0, 1].forEach(i => expect(num(sd.querySelector(`[data-tween="s:i${i}"] rect`), "y")).toBeCloseTo(stackItemAt(stackLayout(["2", "1"]), i).y));
    const marks = [{ name: "i", at: 1 }, { name: "j", at: 1 }];
    const rd = html(createElement(RowDrawing, { kind: "array", type: "int[]", items: ["5", "2", "9"], indexed: true, marks, tag: "r" }));
    const rl = rowLayout("array", ["5", "2", "9"], marks);
    expect(num(rd.querySelector('[data-tween="r:a:i,j"] line'), "x1")).toBeCloseTo(rowArrowAt(rl, 1).x);
    expect(num(rd.querySelector('[data-tween="r:n:j"]'), "y")).toBeCloseTo(rowNameAt(rl, 1, 1).y);
    const cells = [{ key: 1, v: "n1" }, { key: 2, v: "n2", labels: [{ name: "head" }, { name: "p" }] }];
    const cd = html(createElement(ChainDrawing, { cells, tag: "c" }));
    const p = cd.querySelector('[data-tween="c:l:p"] text');
    expect([num(p, "x"), num(p, "y")]).toEqual([chainLabelAt(chainLayout(["n1", "n2"]), 1, 1).x, chainLabelAt(chainLayout(["n1", "n2"]), 1, 1).y]);
  });
  it("without `tag` (every course drawing) no part carries a motion key", () => {
    const all = [
      createElement(QueueDrawing, { items: ["a"] }), createElement(StackDrawing, { items: ["a"] }),
      createElement(RowDrawing, { kind: "array", type: "int[]", items: ["1"], indexed: true, marks: [{ name: "i", at: 0 }] }),
      createElement(ChainDrawing, { cells: [{ key: 1, v: "a", labels: [{ name: "p" }] }] }),
    ];
    for (const el of all) expect(renderToStaticMarkup(el)).not.toContain("data-tween");
  });
});

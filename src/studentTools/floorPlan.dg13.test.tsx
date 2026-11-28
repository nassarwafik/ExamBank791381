// @vitest-environment happy-dom
// DG13 — the building plan improved (docs/enterprise-diagram-editor-design.md §25):
//   • furniture resized by the learner (a corner to drag), down to its smallest size, without becoming a container;
//   • every piece turned four ways (not only the door and the chair), a quarter turn keeping its shape (width and height swapped);
//   • an interior wall, and a sofa, a printer, stairs, a lift, a toilet and a sink;
//   • the drawing follows the stored size: more chairs round a longer table, more seats in a longer row, more bays of shelves.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { kindSpec } from "./diagramCatalog";
import { addNode, insideOf, parseDiagram, resizeNode, turnNode, type DiagramDoc, type DNode } from "./diagramDoc";
import { layoutNode, nodeAt, type NodeBox } from "./diagramLayout";
import { NodeShape } from "./diagramShapes";
import { checkDiagram } from "./diagramChecks";
import DiagramEditorTool from "./DiagramEditorTool";

afterEach(cleanup);
const spec = (type: string) => kindSpec("floorPlan").nodes.find(n => n.type === type)!;
const node = (id: string, type: string, x: number, y: number, text: Record<string, string> = {}, w?: number, h?: number): DNode =>
  ({ id, type, x, y, w: w ?? spec(type).startW ?? spec(type).minW, h: h ?? spec(type).startH ?? spec(type).minH, text: { ...spec(type).defaults, ...text }, color: "none" });
const plan = (...nodes: DNode[]): DiagramDoc => ({ kind: "floorPlan", nodes, edges: [] });
const svgOf = (d: DiagramDoc, id: string) => renderToStaticMarkup(<svg><NodeShape b={layoutNode(d, d.nodes.find(n => n.id === id)!)!} /></svg>);
const boxesOf = (d: DiagramDoc) => new Map(d.nodes.map(n => [n.id, layoutNode(d, n)!] as [string, NodeBox]));
const count = (svg: string, what: RegExp) => (svg.match(what) ?? []).length;
const file = (n: Record<string, unknown>) => JSON.stringify({ format: "tadris.diagram", version: 1, kind: "floorPlan", nodes: [{ id: "n1", x: 0, y: 0, color: "none", ...n }], edges: [] });

describe("the catalog", () => {
  it("the new pieces, each drawn with no text, no id and no clip path", () => {
    for (const t of ["wall", "sofa", "printer", "stairs", "elevator", "toilet", "sink"]) {
      expect(spec(t).form, t).toBe("furniture");
      const svg = svgOf(plan(node("n1", t, 0, 0)), "n1");
      expect(svg, t).toMatch(/<(path|rect|circle|ellipse)/);
      expect(svg, t).not.toMatch(/<text|id=|clip/);
    }
  });
  it("a resizable piece starts at its usual size and may be made smaller, to its smallest; the door, the chair, the printer and the bathroom's keep theirs", () => {
    const stretch = kindSpec("floorPlan").nodes.filter(n => n.stretch).map(n => n.type);
    expect(stretch).toEqual(["wall", "entrance", "windowH", "windowV", "desk", "reception", "meeting", "waiting", "sofa", "coffee", "cabinet", "shelves", "stairs", "elevator", "bed", "plant", "hedge"]);   // DG17: the bed
    for (const t of stretch) {
      const s = spec(t);
      expect(s.resizable, t).toBeUndefined();
      expect(s.startW! >= s.minW && s.startH! >= s.minH, t).toBe(true);
    }
    const r = addNode(plan(), "desk", { x: 300, y: 300 });
    expect(r.ok && r.doc.nodes[0]).toMatchObject({ w: 110, h: 80 });
  });
});

describe("resizing a piece", () => {
  it("resized on the grid, never below its smallest size nor off the page; a door keeps its size", () => {
    const d = plan(node("n1", "meeting", 100, 100), node("n2", "door", 400, 100));
    expect(resizeNode(d, "n1", 252, 118).nodes[0]).toMatchObject({ w: 250, h: 120 });
    expect(resizeNode(d, "n1", 10, 10).nodes[0]).toMatchObject({ w: 90, h: 70 });
    expect(resizeNode(d, "n1", 5000, 5000).nodes[0]).toMatchObject({ w: 2300, h: 1500 });
    expect(resizeNode(d, "n2", 80, 80)).toBe(d);
  });
  it("a thin piece (a wall, a window) keeps a thickness under one grid step", () => {
    const d = plan(node("n1", "wall", 100, 100));
    expect(resizeNode(d, "n1", 300, 8).nodes[0]).toMatchObject({ w: 300, h: 8 });
  });
  it("a turned piece's smallest size is turned too", () => {
    const d = turnNode(plan(node("n1", "desk", 100, 100)), "n1", "90");
    expect(resizeNode(d, "n1", 10, 10).nodes[0]).toMatchObject({ w: 70, h: 90 });
  });
  it("not a container: it holds nothing, is chosen under the pointer, and a new one goes on top", () => {
    const d = plan(node("n1", "room", 0, 0, {}, 400, 300), node("n2", "meeting", 50, 50, {}, 300, 200), node("n3", "chair", 100, 100));
    expect(insideOf(d, "n2")).toEqual([]);
    expect(insideOf(d, "n1")).toEqual(["n2", "n3"]);
    expect(nodeAt(d, boxesOf(d), 60, 60)).toBe("n2");
    const r = addNode(d, "sofa", { x: 200, y: 200 });
    expect(r.ok && r.doc.nodes.map(n => n.type)).toEqual(["room", "meeting", "chair", "sofa"]);
  });
});

describe("turning a piece", () => {
  it("a quarter turn swaps its width and height round its centre; a half turn keeps them; held on the page", () => {
    const d = plan(node("n1", "desk", 100, 100));
    const q = turnNode(d, "n1", "90").nodes[0];
    expect(q).toMatchObject({ x: 115, y: 85, w: 80, h: 110, text: { turn: "90" } });
    expect(turnNode(turnNode(d, "n1", "90"), "n1", "270").nodes[0]).toMatchObject({ x: 115, y: 85, w: 80, h: 110 });
    expect(turnNode(d, "n1", "180").nodes[0]).toMatchObject({ x: 100, y: 100, w: 110, h: 80 });
    // at the page's edge: turned round its centre (20 px down), and held on the page (not 20 px off its left)
    expect(turnNode(plan(node("n1", "stairs", 0, 0)), "n1", "90").nodes[0]).toMatchObject({ x: 0, y: 20, w: 120, h: 80 });
  });
  it("refused for a piece that does not turn, an unknown turn, and the same turn", () => {
    const d = plan(node("n1", "elevator", 100, 100), node("n2", "desk", 300, 100));
    expect(turnNode(d, "n1", "90")).toBe(d);
    expect(turnNode(d, "n2", "45")).toBe(d);
    expect(turnNode(d, "n2", "0")).toBe(d);
  });
  it("drawn in its own shape, turned round its centre: it fills the box it stands in", () => {
    const d = turnNode(plan(node("n1", "desk", 100, 100)), "n1", "90");
    // the desk's own shape is 110 × 80; its box 80 × 110 at (115, 85): placed 15 px left and 15 px down, turned round (55, 40)
    expect(svgOf(d, "n1")).toContain('transform="translate(100,100) rotate(90,55,40)"');
  });
  it("the strict reader: a turned piece is at least its smallest size turned; unturned, it is not", () => {
    expect(parseDiagram(file({ type: "desk", w: 80, h: 110, text: { turn: "90" } })).ok).toBe(true);
    expect(parseDiagram(file({ type: "desk", w: 80, h: 110, text: { turn: "270" } })).ok).toBe(true);
    expect(parseDiagram(file({ type: "desk", w: 80, h: 110, text: { turn: "0" } })).ok).toBe(false);
    expect(parseDiagram(file({ type: "desk", w: 80, h: 110, text: {} })).ok).toBe(false);
    expect(parseDiagram(file({ type: "elevator", w: 50, h: 50, text: {} })).ok).toBe(true);
    expect(parseDiagram(file({ type: "elevator", w: 40, h: 60, text: { turn: "90" } })).ok).toBe(false);
  });
});

describe("the drawing follows the size", () => {
  it("the stored size, the label under it", () => {
    const d = plan(node("n1", "reception", 0, 0, {}, 200, 90));
    const b = layoutNode(d, d.nodes[0])!;
    expect(b.w).toBe(200);
    expect(b.h).toBeGreaterThan(90);
  });
  it("more chairs round a longer table, more seats in a longer row, more bays of shelves, more bushes", () => {
    const seats = (w: number) => count(svgOf(plan(node("n1", "waiting", 0, 0, {}, w, 44)), "n1"), /fill="#60a5fa"/g);
    expect(seats(110)).toBe(6);    // three seats: a back and a cushion each
    expect(seats(220)).toBe(12);
    const chairs = (w: number) => count(svgOf(plan(node("n1", "meeting", 0, 0, {}, w, 90)), "n1"), /fill="#4b5563"/g);
    expect(chairs(150)).toBe(8);   // three on each side, one at each end
    expect(chairs(310)).toBe(16);
    const posts = (w: number) => count(svgOf(plan(node("n1", "shelves", 0, 0, {}, w, 80)), "n1"), /d="M[\d.]+,2 V80"/g);
    expect(posts(120)).toBe(3);
    expect(posts(240)).toBe(5);
    const bushes = (w: number) => count(svgOf(plan(node("n1", "hedge", 0, 0, {}, w, 34)), "n1"), /fill="#22a34a"/g);
    expect(bushes(240)).toBe(2 * bushes(120));
  });
});

describe("«افحص المخطط»", () => {
  it("the new indoor pieces outside the building are named; a wall is not", () => {
    const b = node("n1", "building", 100, 100, {}, 500, 400), e = node("n2", "entrance", 300, 444);
    for (const t of ["sofa", "printer", "stairs", "elevator", "toilet", "sink"]) {
      expect(checkDiagram(plan(b, e, node("n3", t, 800, 100))).map(f => f.rule), t).toEqual(["plan.outside"]);
      expect(checkDiagram(plan(b, e, node("n3", t, 200, 200))).map(f => f.rule), t).toEqual([]);
    }
    expect(checkDiagram(plan(b, e, node("n3", "wall", 800, 100)))).toEqual([]);
  });
});

describe("the editor", () => {
  const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
  const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
  it("a piece shows the corner to resize it; turning a desk swaps its size; one «تراجع» takes it back", async () => {
    localStorage.clear();
    render(<DiagramEditorTool />);
    fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: "floorPlan" } });
    await tick();
    await click(screen.getByTestId("diagram-add-desk"));
    const canvas = screen.getByTestId("diagram-canvas") as unknown as SVGSVGElement;
    expect(canvas.querySelector('[data-handle="resize"]')).not.toBeNull();
    const size = () => { const r = canvas.querySelector('[data-ui] rect')!; return [r.getAttribute("width"), r.getAttribute("height")]; };
    expect(size()).toEqual(["120", "90"]);   // the selection: the box and 5 px round it
    await click(screen.getByTestId("diagram-turn-90"));
    expect(size()).toEqual(["90", "120"]);
    await click(screen.getByRole("button", { name: /تراجع/ }));
    await click(screen.getByTestId("diagram-add-door"));
    expect(canvas.querySelector('[data-handle="resize"]')).toBeNull();
  });
});

describe("the worked example (DG15 fix)", () => {
  it("a piece the example gives no size is drawn at its usual size, not its smallest (bushes, windows, desks, cabinets)", async () => {
    const { exampleDoc } = await import("./diagramExamples");
    const d = exampleDoc("floorPlan");
    const of = (type: string) => d.nodes.filter(n => n.type === type);
    for (const n of of("hedge")) expect([n.w, n.h], n.id).toEqual([120, 34]);
    for (const n of of("windowH")) expect([n.w, n.h], n.id).toEqual([80, 10]);
    for (const n of of("windowV")) expect([n.w, n.h], n.id).toEqual([10, 80]);
    for (const n of of("desk")) expect([n.w, n.h], n.id).toEqual([110, 80]);
    for (const n of of("cabinet")) expect([n.w, n.h], n.id).toEqual([44, 80]);
  });
});

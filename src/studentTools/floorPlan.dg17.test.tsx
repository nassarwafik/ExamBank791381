// @vitest-environment happy-dom
// DG17 — the building plan's bed (docs/enterprise-diagram-editor-design.md §30): a bed seen from above, its head at the top; a single bed
// has one pillow, a bed wider than 100 px (a double bed) two; it turns and resizes like DG13's pieces; «افحص المخطط» counts it as indoor
// furniture; the hotel's and the clinic's templates use it.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { kindSpec } from "./diagramCatalog";
import type { DiagramDoc, DNode } from "./diagramDoc";
import { layoutNode } from "./diagramLayout";
import { NodeShape } from "./diagramShapes";
import { checkDiagram } from "./diagramChecks";
import { TEMPLATES } from "./diagramTemplates";

const spec = kindSpec("floorPlan").nodes.find(n => n.type === "bed")!;
const bed = (w = 70, h = 110, text: Record<string, string> = {}): DNode => ({ id: "n3", type: "bed", x: 200, y: 200, w, h, text: { ...spec.defaults, ...text }, color: "none" });
const svgOf = (n: DNode) => { const d: DiagramDoc = { kind: "floorPlan", nodes: [n], edges: [] }; return renderToStaticMarkup(<svg><NodeShape b={layoutNode(d, n)!} /></svg>); };
const pillows = (svg: string) => (svg.match(/fill="#f1f5f9"/g) ?? []).length;

describe("the bed", () => {
  it("a piece of the plan, «سرير», 70 × 110 to start, resized down to 50 × 80, turned four ways", () => {
    expect([spec.label, spec.form, spec.piece, spec.startW, spec.startH, spec.minW, spec.minH, spec.stretch]).toEqual(["سرير", "furniture", "bed", 70, 110, 50, 80, true]);
    expect(spec.fields.map(f => f.key)).toEqual(["name", "turn"]);
  });
  it("one pillow for a single bed, two for a double bed; the blanket; no text, no id, no clip path", () => {
    expect(pillows(svgOf(bed()))).toBe(1);
    expect(pillows(svgOf(bed(120, 110)))).toBe(2);
    expect(svgOf(bed())).toContain('fill="#818cf8"');
    expect(svgOf(bed())).not.toMatch(/<text|id=|clip/);
  });
  it("indoor furniture: outside the building «افحص المخطط» names it", () => {
    const b: DNode = { id: "n1", type: "building", x: 0, y: 0, w: 400, h: 300, text: {}, color: "none" };
    const e: DNode = { id: "n2", type: "entrance", x: 150, y: 244, w: 100, h: 56, text: { name: "المدخل الرئيسي", turn: "0" }, color: "none" };
    expect(checkDiagram({ kind: "floorPlan", nodes: [b, e, { ...bed(), x: 600 }], edges: [] }).map(f => f.rule)).toEqual(["plan.outside"]);
    expect(checkDiagram({ kind: "floorPlan", nodes: [b, e, { ...bed(), x: 40, y: 40 }], edges: [] })).toEqual([]);
  });
  it("the hotel's rooms and the clinic's examination rooms use it (no sofa named a bed any more)", () => {
    for (const id of ["hotel.floorPlan", "clinic.floorPlan"]) {
      const d = TEMPLATES.find(t => t.id === id)!.build();
      expect(d.nodes.filter(n => n.type === "bed").length, id).toBeGreaterThanOrEqual(3);
      expect(d.nodes.some(n => n.type === "sofa" && /سرير/.test(n.text.name ?? "")), id).toBe(false);
    }
  });
});

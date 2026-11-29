// @vitest-environment happy-dom
// DG15 — more «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28): the library, the store and the clinic in four more kinds
// (sequence, activity, state, organisation chart), and two new projects — a school and a hotel — in all nine kinds.
//   • the set: (DG17) all fourteen kinds, five projects, every project in every kind, in the projects' order;
//   • the same system across the notations: each project's own actor in its use case, class, ERD, DSD, DFD and sequence diagrams;
//   • each template (all of them, DG14's too): a valid diagram, read back the same, no «افحص المخطط» finding, nothing overlapping,
//     on the page, every arrow drawn; an organisation chart arranged as «رتّب الشجرة» leaves it.
import { describe, it, expect } from "vitest";
import { DIAGRAM_KINDS, type DiagramKind } from "./diagramCatalog";
import { DIAGRAM_LIMITS, parseDiagram, serializeDiagram, type DiagramDoc } from "./diagramDoc";
import { edgePath, layoutNode, type NodeBox } from "./diagramLayout";
import { checkDiagram } from "./diagramChecks";
import { exampleDoc } from "./diagramExamples";
import { treeLayout } from "./orgChart";
import { TEMPLATE_PROJECTS, TEMPLATES, templatesOf } from "./diagramTemplates";

// DG16 added the flowchart and the building plan, at the owner's request
// DG17 added the object, deployment and topology diagrams: every kind has templates
const KINDS: readonly DiagramKind[] = ["useCase", "class", "erd", "dsd", "dfd", "sequence", "activity", "state", "orgChart", "flowchart", "floorPlan", "object", "deployment", "topology"];
const PROJECTS = ["library", "store", "clinic", "school", "hotel"] as const;
const ACTOR: Readonly<Record<(typeof PROJECTS)[number], RegExp>> = {
  library: /العضو|Member/, store: /الزبون|Customer/, clinic: /المريض|Patient/, school: /الطالب|Student/, hotel: /النزيل|Guest/
};
const boxesOf = (d: DiagramDoc) => new Map(d.nodes.map(n => [n.id, layoutNode(d, n)!] as [string, NodeBox]));
const sizesOf = (d: DiagramDoc) => new Map([...boxesOf(d)].map(([id, b]) => [id, { w: b.w, h: b.h }]));
const names = (d: DiagramDoc) => d.nodes.map(n => n.text.name ?? "").filter(Boolean).sort();

describe("the set", () => {
  it("five projects, all fourteen kinds, every project in every kind, in the projects' order", () => {
    expect(Object.keys(TEMPLATE_PROJECTS)).toEqual([...PROJECTS]);
    expect(TEMPLATES).toHaveLength(PROJECTS.length * KINDS.length);
    expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(TEMPLATES.length);
    for (const k of KINDS) expect(templatesOf(k).map(t => t.project), k).toEqual([...PROJECTS]);
    for (const k of DIAGRAM_KINDS.filter(k => !KINDS.includes(k))) expect(templatesOf(k), k).toEqual([]);
  });
  it("the same system across the notations: each project's actor in its use case, class, ERD, DSD, DFD and sequence diagrams", () => {
    for (const t of TEMPLATES) {
      if (!["useCase", "class", "erd", "dsd", "dfd", "sequence"].includes(t.kind)) continue;
      const d = t.build();
      expect(d.nodes.some(n => ACTOR[t.project].test(n.text.name ?? "") || ACTOR[t.project].test(n.text.fields ?? "")), t.id).toBe(true);
    }
  });
});

describe("each template", () => {
  it.each(TEMPLATES.map(t => [t.id, t] as const))("%s: valid, read back the same, no finding, nothing overlapping, on the page, every arrow drawn", (_, t) => {
    const d = t.build();
    expect(d.kind).toBe(t.kind);
    expect(d.nodes.length).toBeGreaterThan(3);
    expect(d.edges.length).toBeGreaterThan(1);
    expect(names(d)).not.toEqual(names(exampleDoc(t.kind)));
    const r = parseDiagram(serializeDiagram(d));
    expect(r.ok && r.doc).toEqual(d);
    expect(checkDiagram(d).map(f => f.rule + ": " + f.message)).toEqual([]);
    const b = [...boxesOf(d).values()];
    for (const p of b) { expect(p.x + p.w, p.node.id).toBeLessThanOrEqual(DIAGRAM_LIMITS.canvasW); expect(p.y + p.h, p.node.id).toBeLessThanOrEqual(DIAGRAM_LIMITS.canvasH); }
    // a sequence diagram's lifelines stand on one line and its frames hold messages: only its heads must not overlap
    const solid = b.filter(p => !p.spec.resizable);
    for (const [i, p] of solid.entries()) for (const q of solid.slice(i + 1)) {
      expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, p.node.id + " / " + q.node.id).toBe(false);
    }
    const boxes = boxesOf(d);
    for (const e of d.edges) expect(edgePath(d, e, boxes), e.id).not.toBeNull();
    // DG16: a sequence diagram's frame (alt / loop / opt) opens between two messages, never on one: its label row (22 px under its top)
    // holds no message, so the label never sits on a message's text
    for (const f of d.nodes.filter(n => n.type === "fragment")) {
      for (const e of d.edges) expect(e.y > f.y && e.y < f.y + 22, f.id + " / " + e.id).toBe(false);
    }
    // an organisation chart as «رتّب الشجرة» leaves it (arranging it again changes nothing)
    if (t.kind === "orgChart") expect(treeLayout(d, sizesOf(d)).doc).toEqual(d);
  });
});

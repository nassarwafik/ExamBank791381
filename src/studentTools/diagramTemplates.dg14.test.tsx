// @vitest-environment happy-dom
// DG14 — «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §26): complete diagrams of three information systems (a library, an
// online store, a clinic), each in the five notations a project document asks for (use case, class, ERD, DSD, DFD).
//   • the set: fifteen, one per project and kind, each of its kind;
//   • each one: a valid diagram, read back the same, no «افحص المخطط» finding, nothing overlapping, all on the page, every arrow drawn;
//   • the editor: «نماذج جاهزة» for those five kinds only; a template opens in place of the drawing, one «تراجع» takes it back; the
//     empty sheet offers them too.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import { DIAGRAM_LIMITS, parseDiagram, serializeDiagram, type DiagramDoc } from "./diagramDoc";
import { edgePath, layoutNode, type NodeBox } from "./diagramLayout";
import { checkDiagram } from "./diagramChecks";
import { exampleDoc } from "./diagramExamples";
import { TEMPLATE_PROJECTS, TEMPLATES, templatesOf } from "./diagramTemplates";
import DiagramEditorTool from "./DiagramEditorTool";

afterEach(cleanup);
const KINDS = ["useCase", "class", "erd", "dsd", "dfd"] as const;
const boxesOf = (d: DiagramDoc) => new Map(d.nodes.map(n => [n.id, layoutNode(d, n)!] as [string, NodeBox]));
const names = (d: DiagramDoc) => d.nodes.map(n => n.text.name ?? "").filter(Boolean).sort();

describe("the set", () => {
  // DG15 added kinds and projects (diagramTemplates.dg15.test.tsx pins the whole set): DG14's fifteen are the first, unchanged
  it("fifteen: each of the three projects in each of the five kinds, first, in the projects' order", () => {
    expect(Object.keys(TEMPLATE_PROJECTS).slice(0, 3)).toEqual(["library", "store", "clinic"]);
    expect(TEMPLATES.slice(0, 15).map(t => t.id)).toEqual(["library", "store", "clinic"].flatMap(p => KINDS.map(k => p + "." + k)));
    for (const k of KINDS) expect(templatesOf(k).map(t => t.project).slice(0, 3), k).toEqual(["library", "store", "clinic"]);
    // (DG17 gave every kind templates: the whole set is pinned in diagramTemplates.dg15.test.tsx)
  });
  it("each project's diagrams are about that project, and none is the worked example", () => {
    for (const t of TEMPLATES) {
      const d = t.build();
      expect(d.kind, t.id).toBe(t.kind);
      expect(names(d), t.id).not.toEqual(names(exampleDoc(t.kind)));
    }
    // the same system across the notations: the library's member, the store's customer, the clinic's patient
    const has = (id: string, word: RegExp) => TEMPLATES.find(t => t.id === id)!.build().nodes.some(n => word.test(n.text.name ?? "") || word.test(n.text.fields ?? ""));
    for (const k of KINDS) {
      expect(has("library." + k, /العضو|Member/), "library." + k).toBe(true);
      expect(has("store." + k, /الزبون|Customer/), "store." + k).toBe(true);
      expect(has("clinic." + k, /المريض|Patient/), "clinic." + k).toBe(true);
    }
  });
});

describe("each template", () => {
  it.each(TEMPLATES.map(t => [t.id, t] as const))("%s: valid, read back the same, no finding, nothing overlapping, on the page, every arrow drawn", (_, t) => {
    const d = t.build();
    expect(d.nodes.length).toBeGreaterThan(3);
    expect(d.edges.length).toBeGreaterThan(1);
    const r = parseDiagram(serializeDiagram(d));
    expect(r.ok && r.doc).toEqual(d);
    expect(checkDiagram(d)).toEqual([]);
    const b = [...boxesOf(d).values()];
    for (const p of b) { expect(p.x + p.w, p.node.id).toBeLessThanOrEqual(DIAGRAM_LIMITS.canvasW); expect(p.y + p.h, p.node.id).toBeLessThanOrEqual(DIAGRAM_LIMITS.canvasH); }
    const solid = b.filter(p => !p.spec.resizable);
    for (const [i, p] of solid.entries()) for (const q of solid.slice(i + 1)) {
      expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, p.node.id + " / " + q.node.id).toBe(false);
    }
    const boxes = boxesOf(d);
    for (const e of d.edges) expect(edgePath(d, e, boxes), e.id).not.toBeNull();
  });
  it("a fresh copy each time (changing one never changes the next)", () => {
    const t = TEMPLATES[0], a = t.build();
    a.nodes[0].text.name = "x";
    expect(t.build().nodes[0].text.name).not.toBe("x");
  });
});

describe("the editor", () => {
  const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
  const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
  const kindTo = async (k: string) => { fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: k } }); await tick(); };
  it("«نماذج جاهزة» only for a kind with templates; a template opens in place of the drawing; one «تراجع» takes it back", async () => {
    localStorage.clear();
    render(<DiagramEditorTool />);
    // DG17: every kind has templates now (the network topology the last), so every kind shows the button
    await kindTo("topology");
    expect(screen.queryByTestId("diagram-templates")).not.toBeNull();
    await kindTo("dsd");
    await click(screen.getByTestId("diagram-example"));
    const canvas = screen.getByTestId("diagram-canvas") as unknown as SVGSVGElement;
    const before = canvas.querySelectorAll("[data-node]").length;
    await click(screen.getByTestId("diagram-templates"));
    const panel = screen.getByTestId("diagram-templates-panel");
    // DG17: each card holds its picture too; its name and description are its text
    expect([...panel.querySelectorAll(".dgm-tpl-card")].map(b => b.querySelector(".dgm-tpl-name")!.textContent + b.querySelector(".dgm-tpl-about")!.textContent)).toEqual(
      templatesOf("dsd").map(t => TEMPLATE_PROJECTS[t.project].label + TEMPLATE_PROJECTS[t.project].about));
    // DG17: each card shows its template drawn, small (the whole diagram: every component), hidden from screen readers
    for (const t of templatesOf("dsd")) {
      const thumb = within(panel).getByTestId("diagram-template-thumb-" + t.id);
      expect(thumb.getAttribute("aria-hidden")).toBe("true");
      expect(thumb.querySelectorAll("[data-node]")).toHaveLength(t.build().nodes.length);
    }
    await click(screen.getByTestId("diagram-template-store.dsd"));
    expect(screen.queryByTestId("diagram-templates-panel")).toBeNull();
    expect(canvas.querySelectorAll("[data-node]")).toHaveLength(TEMPLATES.find(t => t.id === "store.dsd")!.build().nodes.length);
    expect(canvas.textContent).toContain("Customers");
    await click(within(screen.getByTestId("diagram-editor")).getByRole("button", { name: /تراجع/ }));
    expect(canvas.querySelectorAll("[data-node]")).toHaveLength(before);
    expect(canvas.textContent).not.toContain("Customers");
  });
  it("the empty sheet offers the templates of its kind", async () => {
    localStorage.clear();
    render(<DiagramEditorTool />);
    await kindTo("dfd");
    await click(screen.getByRole("button", { name: "ابدأ من نموذج مشروع" }));
    await click(screen.getByTestId("diagram-template-clinic.dfd"));
    expect((screen.getByTestId("diagram-canvas") as unknown as SVGSVGElement).textContent).toContain("حجز موعد");
  });
});

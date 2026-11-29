// «محرّر المخططات» — a diagram drawn on its own: no editor marks (selection, handles, grid), cut to its components, on white. Used by the
// editor (a template's card, DG17; the hidden pages of «المخططات كلها», DG18) and, lazily, by the teacher's choice of a starting template
// for a form question (DG20), so that page shows the template without loading the editor.
// It keeps the SVG default fit and sets no `preserveAspectRatio`: the bundle guard counts that prop as a learning visual.
import { useId, useMemo } from "react";
import type { DiagramDoc } from "./diagramDoc";
import { contentBounds, edgePath, layoutNode, type EdgePath, type NodeBox } from "./diagramLayout";
import { DiagramDrawing, Markers } from "./diagramShapes";

/** A diagram drawn on its own (no editor marks), cut to its components: a template's card (DG17), a page of «المخططات كلها» (DG18). */
export default function DocPicture({ doc, className, testId, svgRef }: { doc: DiagramDoc; className?: string; testId?: string; svgRef?: (el: SVGSVGElement | null) => void }) {
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, "") + "-t-";
  const view = useMemo(() => {
    const boxes = new Map<string, NodeBox>();
    for (const n of doc.nodes) { const b = layoutNode(doc, n); if (b) boxes.set(n.id, b); }
    const paths = new Map<string, EdgePath>();
    for (const e of doc.edges) { const p = edgePath(doc, e, boxes); if (p) paths.set(e.id, p); }
    return { boxes, paths, bounds: contentBounds(doc, boxes, 16) };
  }, [doc]);
  if (!view.bounds) return null;
  const { x, y, w, h } = view.bounds;
  return (
    <svg ref={svgRef} className={className} viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true" focusable="false" data-testid={testId}>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" />
      <Markers prefix={prefix} />
      <DiagramDrawing doc={doc} boxes={view.boxes} paths={view.paths} prefix={prefix} />
    </svg>
  );
}

